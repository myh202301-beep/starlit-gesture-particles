(()=>{
'use strict';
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

const words={
  title:'Starlit Particles',
  subtitle:'Interactive WebGL Particle Morphing & Hand-Gesture Showcase',
  greeting:'Swipe or use hand gestures to explore the synthetic demo gallery.',
  ending:'End of demo gallery. Return to the particle tree anytime.',
  labels:{tree:'Fist · Tree',heart:'Crossed · Heart',star:'Victory · Star',galaxy:'Open Palm · Nebula',album:'Pinch · Gallery',none:'Waiting for gesture'}
};
const $=selector=>document.querySelector(selector);
const PI=Math.PI, TAU=2*PI, {sin,cos,pow,hypot,min,max,abs,sqrt}=Math;
const clamp=(v,l=0,h=1)=>min(h,max(l,v));
const mix=(a,b,t)=>a+(b-a)*t;
const ease=x=>x*x*(3-2*x);
const randomStream=seed=>()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
const photos=window.ALBUM||[];
const params=new URLSearchParams(location.search);
const viewport={w:0,h:0,x:0,y:0,side:1,photoW:0,photoH:0};
const stage=$('#stage');
let current='tree',page=0,stamp=0;
let toastTimer;
function toast(text,ms=3600){
 const m=$('#message');m.textContent=text;m.classList.add('visible');
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>m.classList.remove('visible'),ms);
}

// One packed row per light: x,y,z, sprite diameter, red, green, blue, sparkle.
const stride=8;
function createForm(name,n){
 const out=new Float32Array(n*stride),r=randomStream(31927),rand=()=>r()-.5,noise=()=>rand()+rand()+rand();
 const amber=[1,.52,.137],pearl=[1,.925,.73],gold=[1,.737,.326],pine=[.19,.61,.4],ice=[.55,.81,.79];
 const star=Array.from({length:10},(_,i)=>[sin(i*PI/5)*(i%2?.215:.47),-cos(i*PI/5)*(i%2?.215:.47)]);
 for(let i=0;i<n;i++){
  const k=i*stride,u=r(),v=r(),a=r()*TAU,t=r(),seed=r();
  let x,y,z,c=seed>.85?pearl:seed<.45?amber:gold,s=1.1+pow(r(),3)*2.5,b=.45+r()*.65,f=r();
  if(name==='scatter'){
   const rad=.5+pow(u,.62)*1.57;x=cos(a)*rad;y=sin(a)*rad;z=rand();b*=.52;
  }else if(name==='tree'){
   // Drooping tiers of boughs, with tips gathered into narrow radial sprays.
   const h=pow(u,.702);
   const tier=h*10,base=Math.floor(tier),edge=tier-base;
   const phi=TAU*Math.floor(v*(14+base*3))/(14+base*3)+base*2.4+rand()*.16;
   let radius=(.028+.355*(base+1)/10)*(.32+.68*pow(edge,.48))*(.87+.12*r());
   x=cos(phi)*radius;z=sin(phi)*radius;
   y=-.401+.818*(base+pow(edge,1.52))/10+.019*noise()+z*.145;
   if(t<.46){
    c=r()<.65?pine:ice;s=1.3+r()*2.1;b*=.23+.29*edge;
   }else if(t<.665){
    s=1+r()*2.25;b*=.55+.56*edge;
   }else if(t<.916){
    // The gold garland is a helix, with a bright core and translucent outskirts.
    const q=pow(u,.8),p=q*TAU*5.18+1.83;
    const spread=t<.835?.004:.021;
    radius=(.017+.363*q)*(.998+.046*sin(3*p)) +spread*noise();
    x=cos(p)*radius;z=sin(p)*radius;
    y=-.409+q*.823+.016*sin(p+.5)+.133*z+noise()*spread+.003*cos(p*8);
    c=seed<.32?pearl:seed<.82?gold:amber;
    b*=.57+.51*(sin(p)*.5+.5);s=1.2+r()*2.51;
   }else if(t<.966){
    const q=pow(u,.7),p=a,rad=(.024+.342*q)*(.8+r()*.21);
    x=cos(p)*rad;z=sin(p)*rad;y=-.395+.801*q+.132*z;
    c=r()<.55?gold:pearl;s=2.5+r()*4;b=1.2;
   }else{
    const rad=.055+.472*h+.12*r();x=cos(a)*rad;z=sin(a)*rad;
    y=-.41+h*.83+noise()*.11;b*=.5;
   }
  }else if(name==='heart'){
   const edge=t<.45?.992+noise()*.022:pow(v,.5);
   x=.443*pow(sin(a),3)*edge;
   y=-.028*(13*cos(a)-5*cos(2*a)-2*cos(3*a)-cos(4*a))*edge-.064;
   z=.14*sqrt(max(0,1-edge*edge))*(u>.5?1:-1)+noise()*.02;
   if(t<.2){x*=1.055;y*=1.055}
   c=seed<.45?[1,.42,.245]:seed<.73?[1,.764,.548]:gold;
   if(t>.9){x+=noise()*.15;y+=noise()*.15;b*=.6}
  }else if(name==='star'){
   const j=Math.floor(t*10),p=star[j],q=star[(j+1)%10];
   const edge=u<.28?1+noise()*.014:u<.46?.91+noise()*.013:sqrt(r());
   x=mix(p[0],q[0],v)*edge;y=mix(p[1],q[1],v)*edge+.033;
   z=.142*(1-edge)*(seed>.5?1:-1);
   if(u>.915){x+=noise()*.17;y+=noise()*.17;b*=.66}
   else if(u>.79){x=p[0]*v+noise()*.004;y=p[1]*v+.033+noise()*.004}
  }else if(name==='galaxy'){
   const rad=.004+.55*pow(u,1.33),p=TAU*Math.floor(v*4)/4+rad*10+noise()*(t<.7?.28:1.7);
   const fit=min(1,viewport.w/(1.17*viewport.side));
   x=cos(p)*rad*fit;y=sin(p)*rad*fit;z=noise()*(.012+.09*expFall(rad*14));
   c=seed<.22?ice:seed<.49?pearl:seed<.78?gold:amber;
   s=1.09+r()*2.77;b*=1.06-rad*.29;
  }else if(name==='gift'){
   if(t<.78){
    const lid=t<.18,half=lid?.346:.321;
    const axis=r()<.5?1:-1,side=r()<.5;
    let m=(u-.5)*2*half;
    let level=lid?-.132+v*.095:-.029+v*.408;
    if(r()<.2)level=lid?(r()<.5?-.132:-.037):.379;
    if(r()<.11)m=signOf(m)*half;
    else if(r()<.32)m=rand()*.081;
    x=side?m:axis*half;z=side?axis*half:m;y=level;
    if(lid && r()<.22){x=rand()*.68;z=rand()*.68;y=-.132}
    const band=min(abs(x),abs(z))<.052;
    if(!band&&v>.035&&v<.97&&abs(m)<half-.003&&level!==.379){
     c=lid?amber:seed<.78?pine:gold;b*=lid?.85:.72;
    }else{c=seed>.6?pearl:gold;s+=1.12}
   }else{
    const side=u<.5?1:-1,angle=v*TAU;
    x=side*(.14+.142*cos(angle))+noise()*.012;
    y=-.156-.142*(1+cos(angle))*.61+.083*sin(angle)+noise()*.013;z=rand()*.128;
    c=r()<.43?pearl:gold;
   }
   y+=z*.033;
  }else{
   const w=(viewport.photoW+19)/viewport.side,h=(viewport.photoH+19)/viewport.side;
   const d=r()>.5?1:-1,dist=t<.20?.005:t<.56?.03:.23;
   let off=abs(noise())*dist;
   if(u<w/(w+h)){x=(v-.5)*(w+off);y=d*(h*.5+off)}
   else{x=d*(w*.5+off);y=(v-.5)*(h+off)}
   y+=(viewport.photoY-viewport.y)/viewport.side;z=0;b*=t<.2?.42:t<.56?.21:.38;s*=.66;
  }
  if(name!=='album' && name!=='scatter' && i%36===0){s+=2.6;b*=1.5}
  out[k]=x;out[k+1]=y;out[k+2]=z;out[k+3]=s;
  out[k+4]=c[0]*b;out[k+5]=c[1]*b;out[k+6]=c[2]*b;out[k+7]=f;
 }
 return out;
}
const signOf=x=>x<0?-1:1,expFall=x=>Math.exp(-x);


const vertex=`
attribute vec4 start, target, tintA, tintB;
uniform vec4 frame; // center and normalized axes
uniform vec4 spin; // yaw, pitch
uniform vec4 flow; // progress, time, scale, force
uniform vec3 galaxy;
uniform float halo;
varying vec3 color;
varying float sparkle;
void main(){
 float id=tintB.a*6.283185;
 float p=smoothstep(0.,1.,clamp((flow.x-.1*tintB.a)/.9,0.,1.));
 vec4 v=mix(start,target,p);
 float spread=4.*p*(1.-p)*flow.w;
 v.xyz+=spread*vec3(cos(id+flow.x*2.),sin(id+flow.x*2.),sin(id*7.))*(.18+.94*fract(id*31.73));
 vec2 xy=vec2(v.x*galaxy.x-v.y*galaxy.y,v.x*galaxy.y+v.y*galaxy.x);
 float x=spin.x*xy.x-spin.y*v.z;
 float z=spin.y*xy.x+spin.x*v.z;
 float y=spin.z*xy.y+spin.w*z;
 z=z*spin.z-xy.y*spin.w;
 float depth=1.+.13*z;
 vec2 pos=vec2(x,y)*depth;
 pos+=vec2(sin(flow.y*.54+id),cos(flow.y*.71+id))*galaxy.z;
 gl_Position=vec4(frame.xy+pos*frame.zw,0.,1.);
 float pulse=.83+.17*sin(id*8.+flow.y*(.7+fract(id*71.)*1.65));
 gl_PointSize=max(1.25,v.w*flow.z*(.99+.21*z)*pulse*(1.+5.7*halo));
 color=(1.-.929*halo)*mix(tintA.rgb,tintB.rgb,p)*pulse*clamp(.85+1.36*z,.27,1.55);
 sparkle=step(.967,tintB.a);
}`;
const fragment=`
precision mediump float;
varying vec3 color;
varying float sparkle;
void main(){
 vec2 p=abs(gl_PointCoord-.5)*2.;
 float d=dot(p,p);
 float b=1.24*exp(-d*6.)+.19*max(0.,1.-d);
 b+=sparkle*.22*exp(-min(p.x,p.y)*24.)*(1.-max(p.x,p.y));
 gl_FragColor=vec4(color*b,1.);
}`;

function gpu(canvas){
 const gl=canvas.getContext('webgl',{alpha:true,antialias:false,depth:false,powerPreference:'low-power',premultipliedAlpha:true});
 if(!gl)throw Error('WebGL');
 const program=gl.createProgram();
 for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
  const shader=gl.createShader(type);
  gl.shaderSource(shader,source);gl.compileShader(shader);
  if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
  gl.attachShader(program,shader);
 }
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);
 const buffers=['start','target'].map((attr,j)=>{
  const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  for(const [i,field] of [attr,j?'tintB':'tintA'].entries()){
   const loc=gl.getAttribLocation(program,field);
   gl.enableVertexAttribArray(loc);
   gl.vertexAttribPointer(loc,4,gl.FLOAT,false,32,i*16);
  }
  return buf;
 });
 const uniform=name=>gl.getUniformLocation(program,name);
 const frame=uniform('frame'),spin=uniform('spin'),flow=uniform('flow'),galaxy=uniform('galaxy'),halo=uniform('halo');
 gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
 gl.clearColor(0,0,0,0);
 // Add to the illuminated sky with screen blending, retaining true transparent pixels.
 canvas.style.mixBlendMode='screen';
 return {
  upload(a,b){
   [a,b].forEach((data,i)=>{gl.bindBuffer(gl.ARRAY_BUFFER,buffers[i]);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW)});
  },
  draw(q){
   const {x,y,w,h,side}=viewport;
   gl.viewport(0,0,canvas.width,canvas.height);gl.clear(gl.COLOR_BUFFER_BIT);
   gl.uniform4f(frame,2*x/w-1,1-2*y/h,side*2/w,-side*2/h);
   gl.uniform4f(spin,cos(q.yaw),sin(q.yaw),cos(q.pitch),sin(q.pitch));
   gl.uniform4f(flow,q.p,q.time,q.scale*q.dpr,q.force);
   gl.uniform3f(galaxy,cos(q.roll),sin(q.roll),q.jitter);
   gl.uniform1f(halo,1);
   gl.drawArrays(gl.POINTS,0,Math.floor(q.count/5));
   gl.uniform1f(halo,0);
   gl.drawArrays(gl.POINTS,0,q.count);
  }
 };
}
// The same interpolation is used for the software fallback and to freeze an interrupted morph.
function sample(a,b,k,q,dest){
 const id=b[k+7]*TAU,p=ease(clamp((q.p-.1*b[k+7])/.9));
 const f=id*31.73;
 const spread=4*p*(1-p)*q.force*(.18+.94*(f-Math.floor(f)));
 for(let j=0;j<8;j++)dest[k+j]=mix(a[k+j],b[k+j],p);
 dest[k]+=spread*cos(id+q.p*2);dest[k+1]+=spread*sin(id+q.p*2);dest[k+2]+=spread*sin(id*7);
}
function cpu(canvas){
 const ctx=canvas.getContext('2d');
 let a,b,data;
 return {
  upload(x,y){a=x;b=y;data=new Float32Array(x.length)},
  draw(q){
   const {x,y,w,h,side}=viewport;
   ctx.setTransform(q.dpr,0,0,q.dpr,0,0);ctx.clearRect(0,0,w,h);
   ctx.globalCompositeOperation='lighter';
   const cx=cos(q.yaw),sx=sin(q.yaw),cy=cos(q.pitch),sy=sin(q.pitch),cr=cos(q.roll),sr=sin(q.roll);
   for(let k=0;k<q.count*stride;k+=stride){
    if(q.p!==1)sample(a,b,k,q,data);
    const d=q.p===1?b:data;
    const u=d[k]*cr-d[k+1]*sr,v=d[k]*sr+d[k+1]*cr;
    const px=u*cx-d[k+2]*sx,z=u*sx+d[k+2]*cx,py=v*cy+z*sy;
    const depth=1+.13*(z*cy-v*sy);
    const sz=d[k+3]*q.scale*.54;
    ctx.globalAlpha=clamp((.7+z)*(.87+.13*sin(q.time+k)));
    ctx.fillStyle='rgb('+[4,5,6].map(j=>Math.round(255*d[k+j])).join(',')+')';
    ctx.fillRect(x+px*side*depth-sz*.5,y+py*side*depth-sz*.5,sz,sz);
   }
   ctx.globalAlpha=1;
  }
 };
}

class Constellation{
 constructor(){
  this.canvas=$('#lights');this.low=params.get('quality')==='low';
  try{if(params.get('renderer')==='canvas')throw Error();this.driver=gpu(this.canvas);this.webgl=true}
  catch{this.fallback()}
  this.canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault();this.fallback();this.setQuality(0);this.driver.upload(this.from,this.to);this.size();
  });
  this.max=this.webgl?27000:4600;
  this.setQuality(this.low||!this.webgl||navigator.hardwareConcurrency<=4?0:innerWidth<700?1:2);
  this.from=this.to=createForm('scatter',this.max);
  this.q={yaw:0,pitch:0,roll:0,time:0,p:1,force:0,jitter:0};
  this.yaw=0;this.tilt=0;this.hand=0;this.frames=0;this.lastTest=0;
  this.name='scatter';this.drag=false;
 }
 fallback(){
  const fresh=document.createElement('canvas');fresh.id='lights';fresh.setAttribute('aria-hidden','true');
  this.canvas.replaceWith(fresh);this.canvas=fresh;this.webgl=false;this.driver=cpu(fresh);
 }
 setQuality(level){
  this.level=level;this.count=this.webgl?[8500,17000,27000][level]:4600;
  this.canvas.dataset.quality=['low','medium','high'][level];
  this.canvas.dataset.particles=this.count;this.canvas.dataset.renderer=this.webgl?'webgl':'canvas';
 }
 size(){
  const {w,h}=viewport;
  this.dpr=min(devicePixelRatio||1,[1,1.55,2][this.level],sqrt(3200000/(w*h)));
  this.canvas.width=Math.round(w*this.dpr);this.canvas.height=Math.round(h*this.dpr);
 }
 morph(name,ms=1550){
  const q=this.q,opening=this.name==='scatter',frameChange=this.name==='album'&&name==='album';
  if(q.p===1)this.from=this.to;
  else{
   const frozen=new Float32Array(this.max*stride);
   for(let k=0;k<frozen.length;k+=stride)sample(this.from,this.to,k,q,frozen);
   this.from=frozen;
  }
  this.to=createForm(name,this.max);this.driver.upload(this.from,this.to);
  this.oldAngles=[q.yaw%TAU,q.pitch,q.roll%TAU];this.oldStar=this.star||0;
  this.yaw=0;this.tilt=0;this.hand=0;
  q.force=frameChange?.022:opening?.23:name==='album'?.65:.38;
  q.p=0;this.name=name;this.elapsed=0;this.duration=reduced?380:ms;
 }
 frame(dt,now){
  const q=this.q;
  q.time+=dt*.001*(reduced?.15:1);
  this.elapsed+=dt;q.p=clamp(this.elapsed/this.duration);
  const progress=ease(q.p);
  this.star=mix(this.oldStar,this.name==='tree'?1:0,ease(clamp(this.name==='tree'?(q.p-.58)/.42:q.p*2.8)));
  if(!this.drag&&this.name!=='album'){
   this.yaw+=dt*.001*((this.name==='tree'?.125:this.name==='gift'?.183:0)*(reduced?0:1)+this.hand);
   this.tilt*=Math.exp(-dt*.0017);
  }
  const galaxy=this.name==='galaxy',flat=this.name==='star'||this.name==='heart';
  q.pitch=mix(this.oldAngles[1],this.tilt+(galaxy?-.88:this.name==='gift'?.205:0),progress);
  q.yaw=mix(this.oldAngles[0],this.yaw+(flat?.20*sin(q.time*.53):this.name==='gift'?.35:0),progress);
  q.roll=mix(this.oldAngles[2],galaxy?this.elapsed*.000146*(reduced?.1:1):0,progress);
  q.jitter=reduced?0:.00175;
  q.dpr=this.dpr;q.scale=clamp(viewport.side/417,.9,1.95)*[1.32,1.1,1][this.level]*(this.webgl?1:1.25);
  q.count=this.count;
  this.driver.draw(q);
  this.canvas.renderedFrames=(this.canvas.renderedFrames||0)+1;
  if(!this.lastTest)this.lastTest=now;
  this.frames++;
  if(now-this.lastTest>2400){
   const fps=this.frames*1000/(now-this.lastTest);
   this.frames=0;this.lastTest=now;
   if(this.webgl&&!this.low){
    const level=fps<27?max(0,this.level-1):fps>53&&this.level<1?1:this.level;
    if(level!==this.level){this.setQuality(level);this.size()}
   }
  }
 }
}


function glow(ctx,x,y,rad,rgb,alpha=1){
 const g=ctx.createRadialGradient(x,y,0,x,y,rad);
 const rgba=a=>'rgba('+rgb+','+a*alpha+')';
 g.addColorStop(0,rgba(1));g.addColorStop(.15,rgba(.53));g.addColorStop(.42,rgba(.18));g.addColorStop(1,rgba(0));
 ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
}
function flare(ctx,x,y,s,alpha=1){
 ctx.save();ctx.translate(x,y);ctx.globalAlpha*=clamp(alpha);
 glow(ctx,0,0,s*1.34,'255,157,52',.5);
 ctx.fillStyle='#fff5cd';
 ctx.beginPath();ctx.moveTo(0,-s);
 for(let j=0;j<4;j++){
  ctx.quadraticCurveTo(s*.048,-s*.042,s,0);ctx.rotate(PI*.5);
 }
 ctx.fill();ctx.restore();
}
function starTop(ctx,x,y,h,t){
 ctx.save();ctx.translate(x,y);
 const s=h*.055;
 glow(ctx,0,0,s*5.4,'255,150,44',.38+.08*sin(t*1.5));
 glow(ctx,0,0,s*2.4,'255,185,49',.77);
 for(let i=0;i<30;i++){
  ctx.rotate(2.3999);
  ctx.fillStyle='rgba(255,207,106,'+(.14+.08*sin(i))+')';
  ctx.beginPath();ctx.moveTo(-s*.06,0);ctx.lineTo(0,-s*(1.3+.81*sin(i*7.1)));ctx.lineTo(s*.06,0);ctx.fill();
 }
 ctx.restore();ctx.save();ctx.translate(x,y);
 const pts=Array.from({length:10},(_,i)=>[sin(i*PI/5)*s*(i%2?.45:1),-cos(i*PI/5)*s*(i%2?.45:1)]);
 ctx.shadowBlur=s*.38;ctx.shadowColor='#ffc252';ctx.beginPath();pts.forEach(p=>ctx.lineTo(...p));ctx.closePath();
 ctx.fillStyle='#fff3b5';ctx.fill();ctx.strokeStyle='#fff9db';ctx.lineWidth=1.25;ctx.stroke();ctx.shadowBlur=0;
 for(let i=0;i<10;i++){
  ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(...pts[i]);ctx.lineTo(...pts[(i+1)%10]);ctx.closePath();
  ctx.fillStyle=i%2?'#fffbd2':i===2?'#f2ae38':'#ffd45f';ctx.fill();
 }
 glow(ctx,0,0,s*.95,'255,255,220',.89);flare(ctx,0,0,s*.69);ctx.restore();
}
function sphere(ctx,x,y,r,type){
 const colors=[['#fffde5','#ffde85','#a5570f','#602e0a','#ffd889'],['#fff','#a6d2bc','#125247','#022822','#e7bf73'],['#fff','#fff2d7','#c89e67','#77552f','#fff9df']][type];
 const g=ctx.createRadialGradient(x-r*.31,y-r*.43,0,x,y,r);
 [0,.29,.7,.9,1].forEach((s,i)=>g.addColorStop(s,colors[i]));
 ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fill();
 ctx.fillStyle='#fffceb';ctx.beginPath();ctx.arc(x-r*.32,y-r*.44,r*.18,0,TAU);ctx.fill();
}
class Sky{
 constructor(){
  this.static=$('#sky');this.moving=$('#accents');this.c=this.moving.getContext('2d');
  const r=randomStream(831);
  this.snow=Array.from({length:195},()=>[r(),r(),r(),r()]);
  this.balls=Array.from({length:86},(_,i)=>{
   const h=pow((i+1)/87,.78);
   return [h,i*2.399+.36*r(),r(),r()];
  });
 }
 paint(){
  const {w,h,x,y,side:S}=viewport,r=randomStream(7125);
  const dpr=min(1.75,devicePixelRatio||1,sqrt(2700000/(w*h)));
  const ctx=this.static.getContext('2d');
  this.dpr=dpr;
  for(const canvas of [this.static,this.moving]){canvas.width=w*dpr;canvas.height=h*dpr}
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle='#030508';ctx.fillRect(0,0,w,h);
  ctx.globalCompositeOperation='lighter';
  glow(ctx,x,y,S*1.02,'28,42,33',.96);
  glow(ctx,x,y+S*.38,S*.7,'73,41,15',.5);
  glow(ctx,x,h*.11,S*.6,'42,27,11',.44);
  // Granulated amber and blue-green dust clouds, generated once per layout.
  const fog=document.createElement('canvas');fog.width=320;fog.height=192;
  const fc=fog.getContext('2d'),map=fc.createImageData(320,192),grit=map.data;
  const grain=Array.from({length:256*256},r);
  function noise(x,y){
   const ix=Math.floor(x),iy=Math.floor(y),fx=ease(x-ix),fy=ease(y-iy);
   const at=(a,b)=>grain[(a&255)+256*(b&255)];
   return mix(mix(at(ix,iy),at(ix+1,iy),fx),mix(at(ix,iy+1),at(ix+1,iy+1),fx),fy);
  }
  for(let i=0;i<320*192;i++){
   const u=i%320/320,v=Math.floor(i/320)/192;
   let n=0;for(let j=1;j<=16;j*=2)n+=noise(6*u*j,4*v*j)/pow(j,.72);
   const distance=v-.54-.21*sin(5.7*u+.44);
   const f=pow(n,2)*Math.exp(-9*distance*distance)*.61;
   const a=5*pow(n,2)*Math.exp(-23*(v-.78)**2);
   grit[i*4]=3*f+a;grit[i*4+1]=12*f+.6*a;grit[i*4+2]=16*f+.21*a;grit[i*4+3]=255;
  }
  fc.putImageData(map,0,0);ctx.drawImage(fog,0,0,w,h);
  for(let i=0;i<Math.min(4800,w*h/248);i++){
   const u=r(),v=r(),g=r(),p=.25+.83*pow(g,5);
   ctx.globalAlpha=.14+.68*r();ctx.fillStyle=r()<.45?'#ffdfac':'#bcd9f7';
   ctx.beginPath();ctx.arc(u*w,v*h,p,0,TAU);ctx.fill();
   if(g>.95)glow(ctx,u*w,v*h,p*6,'255,188,83',.3);
  }
  ctx.globalAlpha=1;
  for(let i=0;i<w*h/17800;i++){
   const u=r(),v=r();
   if(abs(u-.5)<.24&&v<.22)continue;
   flare(ctx,u*w,v*h,1.4+pow(r(),2)*6,.26+r()*.63);
  }
  // Soft, out-of-focus lights near the lens.
  for(let i=0;i<145;i++){
   const u=r()<.5?pow(r(),2)*.32:1-pow(r(),2)*.32,v=r(),sz=(1+pow(r(),5)*24)*clamp(w/900,.62,1.35);
   const tint=r()<.87?'255,176,72':'195,230,251';
   glow(ctx,w*u,h*v,sz*2.3,tint,.055+.24*r());
   if(sz>7){
    ctx.fillStyle='rgba('+tint+','+(.012+r()*.043)+')';ctx.beginPath();ctx.arc(w*u,h*v,sz*.78,0,TAU);ctx.fill();
   }
  }
  const bottom=y+.477*S;
  ctx.save();ctx.translate(x,bottom);ctx.scale(1,.116);
  glow(ctx,0,0,S*.87,'198,105,26',.49);
  ctx.restore();
  for(let i=0;i<3200;i++){
   const a=r()*TAU,rad=(.17+pow(r(),1.4)*.99)*S;
   const px=x+cos(a)*rad,py=bottom+(sin(a)*rad*.087)+(r()+r()-1)*.038*S;
   ctx.globalAlpha=(1-min(1,rad/S*.84))*(.1+r()*.77);
   ctx.fillStyle=r()<.5?'#efa337':'#fff0be';ctx.fillRect(px,py,r()*2+.3,r()*1.28+.2);
  }
  ctx.globalAlpha=1;
  for(let j=0;j<6;j++){
   const rad=S*(.34+j*.045);
   ctx.beginPath();ctx.ellipse(x,bottom,rad,rad*.126,0,.28+j*2.15,1.44+j*2.15);
   ctx.strokeStyle='rgba(255,197,87,'+(.12+r()*.3)+')';ctx.lineWidth=.6;ctx.stroke();
  }
 }
 draw(engine){
  const {x,y,w,h,side:S}=viewport,c=this.c,q=engine.q,t=q.time,d=this.dpr;
  c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);
  c.globalCompositeOperation='source-over';
  const density=(w<600?.56:1)*(engine.level===0?.64:1);
  for(let i=0;i<this.snow.length*density;i++){
   const [a,b,v,f]=this.snow[i],u=a*w+sin(t*.46+i)*14,py=((b+t*(.009+.029*f))%1.06-.03)*h;
   c.globalAlpha=(.26+.58*v)*(.8+.2*sin(t*.84+i));
   if(i%13===0)flare(c,u,py,3+v*6,.81);
   else{
    const rad=.48+pow(f,4)*2.12;
    c.fillStyle=i%3?'#e3e8ed':'#ffe7ac';c.beginPath();c.arc(u,py,rad,0,TAU);c.fill();
    if(f>.92)glow(c,u,py,rad*4,'255,231,199',.27);
   }
  }
  c.globalAlpha=1;
  if(engine.star>.001){
   c.save();c.globalAlpha=engine.star;
   for(const [v,angle,f,a] of this.balls){
    const phi=angle+q.yaw,rad=.018+v*.347,z=sin(phi)*rad;
    if(sin(phi)<-.08)continue;
    const dy=-.385+.791*v+.14*z,depth=1+.13*(z*cos(q.pitch)-dy*sin(q.pitch));
    const u=x+cos(phi)*rad*S*depth,py=y+(dy*cos(q.pitch)+z*sin(q.pitch))*S*depth;
    c.globalAlpha=engine.star*clamp((sin(phi)+.08)*3);
    const size=S*(.0065+.0105*f)*(.69+.53*v);
    if(a<.66){
     glow(c,u,py,size*3.2,'255,161,39',.24);
     sphere(c,u,py,size,a<.19?1:a<.32?2:0);
    }else{
     glow(c,u,py,size*3.75,'255,159,31',.54);
     flare(c,u,py,size*(1+.54*sin(t*1.51+angle)));
    }
   }
   c.globalAlpha=engine.star;
   starTop(c,x,y-.435*S*cos(q.pitch),S,t);c.restore();
  }
 }
}


// Use palm-normalized distances; the camera image is mirrored only for display.
function classify(lm,aspect=4/3){
 const p=lm.map(pt=>[pt.x*aspect,pt.y]);
 const d=(a,b)=>hypot(p[a][0]-p[b][0],p[a][1]-p[b][1]);
 const width=max(d(5,17),.7*d(0,9),.001);
 const fingers=[8,12,16,20].map(i=>d(i,0)>1.13*d(i-2,0)&&d(i,i-3)>.68*width);
 const [index,middle,ring,little]=fingers;
 const pinch=d(4,8)/width,others=+middle+ring+little;
 const raised=d(8,0)>1.08*d(5,0)&&d(4,0)>width*1.01;
 let label='none';
 if(pinch<.33&&others>=2)label='album';
 else if(!others&&pinch<.47&&raised&&d(8,5)>.33*width)label='heart';
 else if(index&&middle&&!ring&&!little&&d(8,12)>.30*width)label='star';
 else if(index&&others===3&&pinch>.53)label='galaxy';
 else if(!index&&!others&&!raised)label='tree';
 return {label,conf:label==='none'?0:.93,pinchD:pinch,palm:width,
 cx:1-(lm[5].x+lm[17].x+lm[9].x)/3,cy:(lm[5].y+lm[17].y+lm[9].y)/3};
}
class Interaction{
 constructor(){this.filter=new GestureController({enterHoldMs:325,exitHoldMs:145,cooldownMs:290,lostResetMs:260});this.reset()}
 reset(){
  this.filter.reset();this.path=[];this.nextAction=0;this.acted='';this.previous=null;
 }
 update(sample,t,reading){
  if(!sample){
   this.filter.lost(t);this.path=[];this.previous=null;this.acted='';
   return {text:'等待手势',velocity:0};
  }
  const out=this.filter.update({...sample,t});
  const result={text:words.labels[out.label]||'等待手势',velocity:0};
  if(!out.committed)this.acted='';
  if(reading){
   result.text='挥手翻页';
   if(sample.label==='galaxy'&&t>=this.nextAction){
    this.path.push([t,out.cx,out.cy]);
    this.path=this.path.filter(a=>t-a[0]<=550);
    const [start,x,y]=this.path[0],delta=out.cx-x;
    if(t-start>=115&&abs(delta)>.178&&abs(out.cy-y)<.18){
     result.page=delta<0?1:-1;result.text=delta<0?'下一张':'上一张';this.path=[];this.nextAction=t+990;
    }
   }else this.path=[];
   if(out.label!=='tree')return result;
  }else if(this.previous!==null&&t-this.previous[0]<240){
   const d=out.cx-this.previous[1];result.velocity=abs(d)>.003?clamp(42*d,-1.65,1.65):0;
  }
  this.previous=[t,out.cx];
  if(out.committed&&out.label===sample.label&&this.acted!==out.label&&t>=this.nextAction){
   this.acted=out.label;this.nextAction=t+960;result.shape=out.label;
  }
  return result;
 }
}
const hands={
 token:0,stream:null,task:null,active:false,raf:0,last:0,previous:-1,control:new Interaction(),
 reset(){this.control.reset();this.last=0;this.previous=-1;engine.hand=0},
 status(s){if($('#signal').textContent!==s)$('#signal').textContent=s},
 button(active){
  const b=$('#camera'),name=active?'关闭手势':'开启手势互动';
  b.setAttribute('aria-pressed',active);b.setAttribute('aria-label',name);$('#camera span').textContent=name;
  $('#panel').hidden=!active;
 },
 async start(){
  const embedded=/MicroMessenger|\bQQ\//i.test(navigator.userAgent);
  const explain=embedded?'请用右上角菜单在手机浏览器打开。':'请使用 Chrome、Edge 或 Safari 打开本机预览或 HTTPS 页面。';
  if(!window.isSecureContext||!navigator.mediaDevices?.getUserMedia||location.protocol==='file:'){
   toast('手势需要安全的浏览器环境。'+explain+' 触屏仍可使用。',6200);return;
  }
  const token=++this.token;this.active=true;this.button(true);this.status('等待授权');
  this.preview(true);
  try{
   const stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user',width:{ideal:640},height:{ideal:480},frameRate:{ideal:20}},audio:false});
   if(this.token!==token){stream.getTracks().forEach(t=>t.stop());return}
   this.stream=stream;
   stream.getTracks().forEach(track=>track.onended=()=>{if(this.token===token){this.stop();toast('摄像头已断开，仍可触控操作。')}});
   const video=$('video');video.srcObject=stream;await video.play();
   if(this.token!==token)return;
   this.status('加载识别模型');
   const {FilesetResolver,HandLandmarker}=await import('./hands/vision_bundle.mjs');
   const base=new URL('hands/',document.baseURI).href;
   const files=await FilesetResolver.forVisionTasks(base.slice(0,-1));
   if(this.token!==token)return;
   const task=await HandLandmarker.createFromOptions(files,{
    baseOptions:{modelAssetPath:base+'hand_landmarker.task',delegate:'CPU'},
    runningMode:'VIDEO',numHands:1,minHandDetectionConfidence:.58,minHandPresenceConfidence:.58,minTrackingConfidence:.53
   });
   if(this.token!==token){task.close();return}
   this.task=task;this.reset();this.status('等待手势');this.tick(token);
   toast('保持手势片刻即可切换，点「?」查看动作。');
  }catch(e){
   if(token!==this.token)return;
   const text=e.name==='NotAllowedError'?'摄像头未获授权。':this.stream?'手势模型或视频加载失败。':'无法使用摄像头。';
   this.stop();toast(text+(embedded?explain:'')+'可继续点击、拖动和翻页。',5500);
  }
 },
 tick(token){
  if(token!==this.token||!this.task)return;
  const v=$('video'),t=performance.now();
  if(!document.hidden&&$('#help').hidden&&$('#zoom').hidden&&v.readyState>=2&&t-this.last>=(engine.level?70:105)&&v.currentTime!==this.previous){
   try{
    this.previous=v.currentTime;this.last=t;
    const lm=this.task.detectForVideo(v,t).landmarks[0];
    const action=this.control.update(lm?classify(lm,v.videoWidth/v.videoHeight):null,t,current==='album');
    engine.hand=action.velocity;this.status(action.text);
    if(action.shape&&current!==action.shape)change(action.shape);
    if(action.page)turn(action.page);
   }catch{this.stop();toast('手势识别中断，仍可点击操作。');return}
  }
  this.raf=requestAnimationFrame(()=>this.tick(token));
 },
 preview(show){$('.feed').hidden=!show;$('#showVideo').hidden=show},
 stop(){
  ++this.token;cancelAnimationFrame(this.raf);this.active=false;
  if(this.stream)this.stream.getTracks().forEach(t=>{t.onended=null;t.stop()});
  this.stream=null;$('video').srcObject=null;
  try{this.task?.close()}catch{}this.task=null;
  this.button(false);this.reset();$('#help').hidden=true;
 }
};
$('#camera').onclick=()=>hands.active?hands.stop():hands.start();
$('#guide').onclick=()=>{$('#help').hidden=false;engine.hand=0};
$('#dismiss').onclick=()=>$('#help').hidden=true;
$('#hideVideo').onclick=()=>hands.preview(false);
$('#showVideo').onclick=()=>hands.preview(true);

// Original 6/8 music-box miniature. All notes synthesized locally.
const music={
 ctx:null,playing:false,timer:0,step:0,next:0,
 async toggle(){
  if(this.playing){this.pause();return}
  try{
   if(!this.ctx){
    this.ctx=new (window.AudioContext||window.webkitAudioContext)();
    this.gain=this.ctx.createGain();this.gain.gain.value=.22;this.gain.connect(this.ctx.destination);
   }
   await this.ctx.resume();
   this.next=this.ctx.currentTime+.04;this.playing=true;
   this.tick();this.timer=setInterval(()=>this.tick(),250);this.status();
  }catch{toast('此浏览器暂时无法播放音乐。')}
 },
 status(){
  const btn=$('#music');btn.setAttribute('aria-pressed',this.playing);
  btn.title=this.playing?'暂停音乐':'开启音乐';btn.setAttribute('aria-label',btn.title);
 },
 pause(){
  if(!this.playing)return;
  this.playing=false;this.ctx.suspend().catch(()=>{});clearInterval(this.timer);this.status();
 },
 note(midi,at,level,length){
  const freq=440*2**((midi-69)/12);
  for(const [ratio,g] of [[1,1],[2.004,.19],[3.007,.047]]){
   const o=this.ctx.createOscillator(),amp=this.ctx.createGain();
   o.frequency.value=freq*ratio;o.connect(amp);amp.connect(this.gain);
   amp.gain.setValueAtTime(.00001,at);
   amp.gain.exponentialRampToValueAtTime(level*g,at+.025);
   amp.gain.exponentialRampToValueAtTime(.00001,at+length/Math.sqrt(ratio));
   o.start(at);o.stop(at+length+.05);o.onended=()=>{o.disconnect();amp.disconnect()};
  }
 },
 tick(){
  const chords=[[50,57,66],[47,54,62],[43,50,59],[45,52,61],[50,57,66],[42,49,57],[43,50,59],[45,52,61]];
  const tune=[[78,0,76,74,0,69],[71,0,0,74,0,78],[79,0,78,76,0,74],[73,0,0,69,0,0],[76,0,78,81,0,85],[83,0,81,78,0,74],[76,0,0,79,78,76],[74,0,0,0,0,0]];
  let now=this.ctx.currentTime;if(this.next<now)this.next=now+.04;
  while(this.next<now+.58){
   const bar=Math.floor(this.step/6)%8,k=this.step%6,note=tune[bar][k];
   this.note(chords[bar][[0,1,2,1,2,1][k]],this.next,k?.113:.18,2.7);
   if(note)this.note(note,this.next+.022,.135,2.32);
   this.step++;this.next+=.347;
  }
 }
};
$('#music').onclick=()=>music.toggle();


const engine=new Constellation(),sky=new Sky();
const world=$('#world'),album=$('#album'),photo=$('#photo'),zoom=$('#zoom'),big=$('#zoom img');
const buttons=Array.from(document.querySelectorAll('nav button'));
$('h1').textContent=words.title;$('.sub span').textContent=words.subtitle;
let revealTimer,lastTime=0,loop=0,photoTicket=0,finishTimer;
function layout(){
 const rect=stage.getBoundingClientRect(),v=viewport;
 const changed=v.w!==world.clientWidth||v.h!==world.clientHeight||v.y!==rect.top+rect.height/2;
 v.w=world.clientWidth;v.h=world.clientHeight;v.x=v.w/2;v.y=rect.top+rect.height/2;
 v.side=max(1,min(v.w*1.02,rect.height*.973));
 if(current==='album'&&photos[page]){
  const item=photos[page],mat=$('#mat').getBoundingClientRect();
  v.photoY=mat.top+mat.height/2;
  const scale=min((v.w-min(114,v.w*.16))/item.w,max(24,mat.height-30)/item.h,max(1,300/max(item.w,item.h)));
  v.photoW=item.w*scale;v.photoH=item.h*scale;
  Object.assign(photo.style,{left:v.x+'px',top:v.photoY+'px',width:v.photoW+'px',height:v.photoH+'px'});
 }
 if(changed){engine.size();sky.paint()}
}
let resizeId;
addEventListener('resize',()=>{
 cancelAnimationFrame(resizeId);
 resizeId=requestAnimationFrame(()=>{layout();if(current==='album')engine.morph('album',460);if(!zoom.hidden)zoomTo(1)});
});
function animate(now){
 const dt=lastTime?min(80,now-lastTime):16;
 if(!lastTime||dt>=(reduced||(!engine.webgl)?31:14)){
  engine.frame(dt,now);sky.draw(engine);
  if(engine.name!=='scatter'&&engine.q.p>=.87)world.classList.add('ready');
  lastTime=now;stamp=now;
 }
 loop=requestAnimationFrame(animate);
}
function restoreButton(){
 $('#previous').disabled=page===0;$('#next').disabled=page===photos.length-1;
 $('#number').innerHTML=String(page+1).padStart(2,'0')+' <span>/ '+photos.length+'</span>';
 $('#greeting').textContent=words.greeting;
 clearTimeout(finishTimer);
 if(page===photos.length-1)finishTimer=setTimeout(()=>{
  $('#greeting').animate?.([{opacity:.15},{opacity:1}],{duration:800});
  $('#greeting').textContent=words.ending;
 },1250);
}
function loadPhoto(enter=false){
 const item=photos[page],ticket=++photoTicket;
 restoreButton();layout();
 engine.morph('album',enter?2120:590);
 const im=new Image();im.alt=page===0?'集体合照':'回忆照片 '+(page+1);
 let ready=false,arrived=!enter;
 function show(){
  if(ticket!==photoTicket||!arrived||!ready)return;
  photo.querySelectorAll('img').forEach(prev=>{
   prev.classList.remove('active');
   setTimeout(()=>prev.remove(),550);
  });
  photo.append(im);photo.classList.add('show');
  im.getBoundingClientRect();im.classList.add('active');
 }
 clearTimeout(revealTimer);
 if(enter)revealTimer=setTimeout(()=>{arrived=true;show()},reduced?280:1740);
 im.onload=()=>{ready=true;show()};
 im.onerror=()=>{
  if(ticket!==photoTicket)return;
  photo.querySelectorAll('img').forEach(prev=>prev.remove());
  photo.classList.add('show');toast('这张照片暂时无法加载，可继续翻页或返回。');
 };
 im.src=item.src;
}
function change(name){
 if(name===current&&current==='album')return;
 clearTimeout(toastTimer);$('#message').classList.remove('visible');
 if(!zoom.hidden)closeZoom();
 if(name==='album'&&!photos.length){toast('相册清单无法读取，仍可体验星光造型。');return}
 const wasAlbum=current==='album';
 current=name;world.dataset.mode=name;world.classList.add('ready');
 buttons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.shape===name));
 if(name==='album'){
  page=0;world.classList.add('reading');album.hidden=false;
  hands.reset();loadPhoto(true);
 }else{
  if(wasAlbum){
   hands.reset();photoTicket++;clearTimeout(revealTimer);clearTimeout(finishTimer);
   photo.classList.remove('show');world.classList.remove('reading');
   setTimeout(()=>{if(current!=='album'){album.hidden=true;photo.querySelectorAll('img').forEach(im=>im.remove())}},580);
   layout();
  }
  engine.morph(name,wasAlbum?1950:1550);
 }
}
function turn(delta){
 if(!zoom.hidden||current!=='album'||!photo.classList.contains('show'))return;
 const next=clamp(page+delta,0,photos.length-1);
 if(page!==next){page=next;loadPhoto()}
}
buttons.forEach(b=>b.onclick=()=>change(b.dataset.shape));
$('#open').onclick=()=>change('album');
$('#return').onclick=()=>change('tree');
$('#previous').onclick=()=>turn(-1);$('#next').onclick=()=>turn(1);
const touch=$('#touch');
let dragId,px,py,swipe,blockClick=0;
touch.onpointerdown=e=>{
 if(current==='album')return;
 touch.setPointerCapture(e.pointerId);dragId=e.pointerId;px=e.clientX;py=e.clientY;engine.drag=true;
};
touch.onpointermove=e=>{
 if(e.pointerId!==dragId)return;
 engine.yaw+=(e.clientX-px)*4.6/viewport.side;
 engine.tilt=clamp(engine.tilt+(e.clientY-py)*2.4/viewport.side,-.63,.63);
 px=e.clientX;py=e.clientY;
};
touch.onlostpointercapture=()=>{engine.drag=false;dragId=null};
album.onpointerdown=e=>{
 if(e.target.closest('.bookmark'))return;
 swipe={id:e.pointerId,x:e.clientX,y:e.clientY};
};
album.onpointerup=e=>{
 if(!swipe||swipe.id!==e.pointerId)return;
 const dx=e.clientX-swipe.x;
 if(abs(dx)>36&&abs(dx)>1.2*abs(e.clientY-swipe.y)){
  blockClick=performance.now()+350;turn(dx<0?1:-1);
 }
 swipe=null;
};
album.onpointercancel=()=>{swipe=null};
let scale=1,tx=0,ty=0,gap=0,points=new Map(),prevFocus;
function zoomTo(value,x=innerWidth/2,y=innerHeight/2){
 const prior=scale;scale=clamp(value,1,5);
 const dx=x-innerWidth/2,dy=y-innerHeight/2;
 const fit=min(innerWidth/big.naturalWidth,innerHeight/big.naturalHeight);
 const limitX=max(0,(fit*big.naturalWidth*scale-innerWidth)/2)||0;
 const limitY=max(0,(fit*big.naturalHeight*scale-innerHeight)/2)||0;
 tx=clamp(dx+(tx-dx)*scale/prior,-limitX,limitX);ty=clamp(dy+(ty-dy)*scale/prior,-limitY,limitY);
 big.style.transform='translate('+tx+'px,'+ty+'px) scale('+scale+')';
 $('#percent').textContent=Math.round(scale*100)+'%';
}
function openZoom(){
 if(performance.now()<blockClick||!photo.querySelector('img.active'))return;
 prevFocus=document.activeElement;big.src=photo.querySelector('img.active').src;big.alt=photo.querySelector('img.active').alt;
 zoom.hidden=false;tx=ty=0;zoomTo(1);$('#exitZoom').focus();
 for(const el of [$('header'),album,$('#panel')])el.inert=true;
}
function closeZoom(){
 zoom.hidden=true;points.clear();gap=0;big.removeAttribute('src');
 for(const el of [$('header'),album,$('#panel')])el.inert=false;
 prevFocus?.focus();
}
photo.onclick=openZoom;
$('#exitZoom').onclick=closeZoom;
$('#plus').onclick=()=>zoomTo(scale+.5);$('#minus').onclick=()=>zoomTo(scale-.5);
zoom.onwheel=e=>{e.preventDefault();zoomTo(scale*Math.exp(-e.deltaY*.002),e.clientX,e.clientY)};
zoom.ondblclick=e=>{if(!e.target.closest('button'))zoomTo(scale>1?1:2.4,e.clientX,e.clientY)};
zoom.onpointerdown=e=>{
 if(e.target.closest('button'))return;
 zoom.setPointerCapture(e.pointerId);points.set(e.pointerId,[e.clientX,e.clientY]);gap=0;
};
zoom.onpointermove=e=>{
 if(!points.has(e.pointerId))return;
 const old=points.get(e.pointerId);
 points.set(e.pointerId,[e.clientX,e.clientY]);
 if(points.size===2){
  const [a,b]=Array.from(points.values()),distance=hypot(a[0]-b[0],a[1]-b[1]);
  if(gap)zoomTo(scale*(distance/gap),(a[0]+b[0])/2,(a[1]+b[1])/2);
  gap=distance;
 }else if(points.size===1){
  tx+=e.clientX-old[0];ty+=e.clientY-old[1];zoomTo(scale);
 }
};
zoom.onlostpointercapture=e=>{points.delete(e.pointerId);gap=0};
photo.addEventListener('touchstart',e=>{
 if(e.touches.length===2){
  openZoom();const [a,b]=e.touches;gap=hypot(a.clientX-b.clientX,a.clientY-b.clientY);
 }
},{passive:true});
photo.addEventListener('touchmove',e=>{
 if(!zoom.hidden&&e.touches.length===2&&gap){
  const [a,b]=e.touches,d=hypot(a.clientX-b.clientX,a.clientY-b.clientY);
  zoomTo(scale*d/gap,(a.clientX+b.clientX)/2,(a.clientY+b.clientY)/2);gap=d;
 }
},{passive:true});
addEventListener('keydown',e=>{
 if(e.key==='Escape'){
  if(!$('#help').hidden)$('#help').hidden=true;
  else if(!zoom.hidden)closeZoom();else change('tree');
 }
 if(!zoom.hidden||!$('#help').hidden)return;
 const d=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
 if(d){if(current==='album')turn(d);else buttons[(buttons.findIndex(b=>b.dataset.shape===current)+5+d)%5].click()}
});
function pause(){
 cancelAnimationFrame(loop);lastTime=0;engine.lastTest=0;engine.frames=0;
 hands.stop();music.pause();
}
function resume(){
 cancelAnimationFrame(loop);loop=requestAnimationFrame(animate);
}
document.addEventListener('visibilitychange',()=>document.hidden?pause():resume());
addEventListener('pagehide',pause);addEventListener('pageshow',resume);
layout();engine.morph('tree',2340);world.dataset.mode='tree';resume();


})();
