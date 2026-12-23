// Adapted from Aurora Tree Studio, Copyright (c) 2026 Christmas Tree contributors.
// MIT, see licenses/Aurora-MIT.txt. Removed types and module wrappers.
const TWO_PI = Math.PI * 2;
function smoothingAlpha(cutoff, dt) {
    if (!(cutoff > 0) || !(dt > 0)) return 1;
    const tau = 1 / (TWO_PI * cutoff);
    return 1 / (1 + tau / dt);
}
class OneEuroFilter {
    minCutoff;
    beta;
    dCutoff;
    xPrev = 0;
    dxPrev = 0;
    tPrev = 0;
    started = false;
    constructor(opts = {}){
        this.minCutoff = opts.minCutoff ?? 1.0;
        this.beta = opts.beta ?? 1.5;
        this.dCutoff = opts.dCutoff ?? 1.0;
    }
    reset() {
        this.xPrev = 0;
        this.dxPrev = 0;
        this.tPrev = 0;
        this.started = false;
    }
    get initialized() {
        return this.started;
    }
    filter(x, t) {
        if (!Number.isFinite(x)) return this.started ? this.xPrev : 0;
        if (!this.started) {
            this.xPrev = x;
            this.tPrev = t;
            this.dxPrev = 0;
            this.started = true;
            return x;
        }
        const dt = t - this.tPrev;
        if (!(dt > 0)) return this.xPrev;
        const dx = (x - this.xPrev) / dt;
        const aD = smoothingAlpha(this.dCutoff, dt);
        this.dxPrev += aD * (dx - this.dxPrev);
        const cutoff = this.minCutoff + this.beta * Math.abs(this.dxPrev);
        const a = smoothingAlpha(cutoff, dt);
        this.xPrev += a * (x - this.xPrev);
        this.tPrev = t;
        return this.xPrev;
    }
    get velocity() {
        return this.dxPrev;
    }
}

const DEFAULTS = {
    enterConf: 0.55,
    exitConf: 0.34,
    enterHoldMs: 170,
    exitHoldMs: 150,
    cooldownMs: 260,
    lostResetMs: 220
};
const clamp01 = (v)=>Math.min(1, Math.max(0, v));
class GestureController {
    cfg;
    cxF;
    cyF;
    pinchF;
    palmF;
    committed = 'none';
    committedAt = 0;
    candidate = 'none';
    candidateAt = 0;
    state = 'IDLE';
    lostAt = null;
    cooldownUntil = 0;
    confEma = 0;
    outCx = 0;
    outCy = 0;
    outPinch = 0;
    outPalm = 0;
    hasSample = false;
    constructor(opts = {}){
        const enabled = opts.enabled ?? true;
        this.cfg = {
            enabled,
            enterConf: opts.enterConf ?? DEFAULTS.enterConf,
            exitConf: opts.exitConf ?? DEFAULTS.exitConf,
            enterHoldMs: enabled ? opts.enterHoldMs ?? DEFAULTS.enterHoldMs : 40,
            exitHoldMs: enabled ? opts.exitHoldMs ?? DEFAULTS.exitHoldMs : 40,
            cooldownMs: enabled ? opts.cooldownMs ?? DEFAULTS.cooldownMs : 0,
            lostResetMs: enabled ? opts.lostResetMs ?? DEFAULTS.lostResetMs : 40
        };
        this.cxF = new OneEuroFilter({
            minCutoff: 1.2,
            beta: 2.0,
            dCutoff: 1.2,
            ...opts.cx || {}
        });
        this.cyF = new OneEuroFilter({
            minCutoff: 1.2,
            beta: 2.0,
            dCutoff: 1.2,
            ...opts.cy || {}
        });
        this.pinchF = new OneEuroFilter({
            minCutoff: 0.9,
            beta: 0.45,
            dCutoff: 1.0,
            ...opts.pinchD || {}
        });
        this.palmF = new OneEuroFilter({
            minCutoff: 0.6,
            beta: 0.3,
            dCutoff: 1.0,
            ...opts.palm || {}
        });
    }
    reset() {
        this.resetFilters();
        this.committed = 'none';
        this.committedAt = 0;
        this.candidate = 'none';
        this.candidateAt = 0;
        this.state = 'IDLE';
        this.lostAt = null;
        this.cooldownUntil = 0;
        this.confEma = 0;
        this.outCx = 0;
        this.outCy = 0;
        this.outPinch = 0;
        this.outPalm = 0;
        this.hasSample = false;
    }
    resetFilters() {
        this.cxF.reset();
        this.cyF.reset();
        this.pinchF.reset();
        this.palmF.reset();
    }
    computeState(t) {
        if (this.committed !== 'none') return 'ACTIVE';
        if (this.candidate !== 'none') return 'CANDIDATE';
        return t < this.cooldownUntil ? 'COOLDOWN' : 'IDLE';
    }
    snapshotOutput(t, dropped) {
        this.state = this.computeState(t);
        const active = this.committed !== 'none';
        return {
            state: this.state,
            label: this.committed,
            conf: active ? clamp01(this.confEma) : 0,
            cx: this.outCx,
            cy: this.outCy,
            pinchD: this.outPinch,
            palm: this.outPalm,
            since: active ? this.committedAt : 0,
            committed: active,
            dropped
        };
    }
    update(s) {
        const t = s.t;
        if (this.lostAt !== null) {
            if (t - this.lostAt >= this.cfg.lostResetMs) this.resetFilters();
            this.lostAt = null;
            this.candidate = 'none';
            this.candidateAt = t;
        }
        if (this.cfg.enabled) {
            const sec = t / 1000;
            this.outCx = this.cxF.filter(s.cx, sec);
            this.outCy = this.cyF.filter(s.cy, sec);
            this.outPinch = this.pinchF.filter(s.pinchD, sec);
            this.outPalm = this.palmF.filter(s.palm, sec);
        } else {
            this.outCx = s.cx;
            this.outCy = s.cy;
            this.outPinch = s.pinchD;
            this.outPalm = s.palm;
        }
        this.hasSample = true;
        const confTarget = s.label === 'none' ? 0 : clamp01(s.conf);
        this.confEma = this.confEma === 0 ? confTarget : this.confEma + 0.25 * (confTarget - this.confEma);
        let target;
        if (s.label === 'none') target = 'none';
        else if (s.conf < this.cfg.exitConf) target = this.committed;
        else if (s.conf < this.cfg.enterConf) target = 'none';
        else target = s.label;
        let dropped = false;
        if (target === this.committed) {
            this.candidate = target;
            this.candidateAt = t;
        } else {
            if (target !== this.candidate) {
                this.candidate = target;
                this.candidateAt = t;
            }
            const hold = target === 'none' ? this.cfg.exitHoldMs : this.cfg.enterHoldMs;
            const cooling = t < this.cooldownUntil;
            if (!cooling && t - this.candidateAt >= hold) {
                const was = this.committed;
                this.committed = target;
                this.committedAt = t;
                this.candidate = target;
                this.candidateAt = t;
                if (target === 'none') {
                    this.cooldownUntil = t + this.cfg.cooldownMs;
                    dropped = was !== 'none';
                }
            }
        }
        return this.snapshotOutput(t, dropped);
    }
    lost(t) {
        if (this.lostAt === null) this.lostAt = t;
        const gone = t - this.lostAt;
        let dropped = false;
        if (gone >= this.cfg.exitHoldMs && this.committed !== 'none') {
            this.committed = 'none';
            this.committedAt = t;
            this.candidate = 'none';
            this.candidateAt = t;
            this.cooldownUntil = t + this.cfg.cooldownMs;
            dropped = true;
        }
        if (gone >= this.cfg.lostResetMs) this.resetFilters();
        this.confEma += 0.25 * (0 - this.confEma);
        return this.snapshotOutput(t, dropped);
    }
    debug() {
        return {
            state: this.state,
            committed: this.committed,
            candidate: this.candidate,
            confEma: Number(this.confEma.toFixed(3)),
            filtersLive: this.cxF.initialized,
            cooldownLeftMs: Math.max(0, Math.round(this.cooldownUntil - performance.now())),
            hasSample: this.hasSample,
            config: {
                ...this.cfg
            }
        };
    }
}
