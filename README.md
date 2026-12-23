# Starlit — WebGL Particle Morphing & Hand-Gesture Interactive Showcase

[中文文档](README.zh-CN.md)

A zero-build interactive web experience combining a custom **WebGL point-sprite particle morphing engine** (with Canvas 2D fallback), **MediaPipe Hand Landmarker** webcam gesture recognition with One-Euro filtering & state-machine debouncing, a procedural **Web Audio API** music synthesizer, and an interactive demo card gallery — running 100% locally in the browser with no external CDN or cloud API calls.

![Starlit Interactive Particle Showcase](docs/screenshots/starlit-tree.png)

## Key Features

- **Custom WebGL Point-Sprite Engine + Canvas 2D Fallback**: Smooth real-time morphing across 5 procedural 3D particle formations (**Tree**, **Nebula**, **Star**, **Heart**, and **Gallery**), dual-pass glow rendering, and starfield background (`src/forms.js`, `src/renderer.js`, `src/sky.js`).
- **On-Device Webcam Hand-Gesture Control**: Uses locally bundled `@mediapipe/tasks-vision` (WASM + `hand_landmarker.task`) with One-Euro smoothing and a deterministic state machine (`src/filter.js`, `src/gestures.js`):
  - **Fist** → Tree formation
  - **Open Palm** → Rotating Nebula (hand movement steers rotation)
  - **Victory Sign** → Five-Pointed Star
  - **Crossed Thumb & Index** → Heart
  - **Pinch** → Open Demo Gallery; swipe left/right to navigate cards
- **Procedural Web Audio Synthesizer**: Original synthesized background melody (`src/music.js`) with automatic pause on tab backgrounding and camera release on disable.
- **Zero-Build Static Distribution**: Pure ES/browser JavaScript with a tiny Node.js concatenator (`tools/build.mjs`) and automated state-machine unit tests (`tests/logic.mjs`).
- **Privacy-Cleaned Public Edition**: All personal photos from the private prototype were removed and replaced with 6 synthetic SVG geometric constellation cards (`site/demo-cards/`).

## Tech Architecture

```text
starlit-gesture-particles/
├── site/                    # Runnable static site (no bundler required)
│   ├── index.html           # Entry page
│   ├── starlit.js           # Concatenated browser script
│   ├── style.css            # Responsive dark-sky styling
│   ├── album.js             # Demo gallery manifest (6 synthetic SVG cards)
│   ├── demo-cards/          # Synthetic SVG constellation art cards
│   ├── hands/               # Local MediaPipe Tasks Vision WASM + hand_landmarker.task
│   └── licenses/            # Apache-2.0, Aurora MIT, Great Vibes SIL OFL
├── src/                     # Modular source files (settings, forms, renderer, sky, filter, gestures, music, app)
├── tools/build.mjs          # Zero-dependency Node script to rebuild site/starlit.js
├── tests/logic.mjs          # Automated gesture state-machine unit tests
└── preview.mjs              # Local static preview server with strict CSP headers
```

## Quick Start

### Run with Local Server (Recommended — Required for Webcam Gestures)
```bash
node preview.mjs
```
Or with Python:
```bash
python -m http.server 8080 --directory site
```
Then open `http://127.0.0.1:8080/` in Chrome, Edge, or Safari. (Mouse, touch, and keyboard arrow controls also work if opening `site/index.html` directly, though webcam access requires `localhost` or HTTPS.)

### Rebuild & Run Logic Tests (Requires Node.js)
```bash
node tools/build.mjs
node tests/logic.mjs
```

## Third-Party Attributions

- **One-Euro Filter & Gesture State Machine (`src/filter.js`)**: Adapted from MIT-licensed `Aurora Tree Studio` (`site/licenses/Aurora-MIT.txt`).
- **MediaPipe Tasks Vision (`@mediapipe/tasks-vision` & `hand_landmarker.task`)**: Google MediaPipe, **Apache-2.0** (`site/licenses/Apache-2.0.txt`).
- **Great Vibes WOFF2 Font (`site/assets/title.woff2`)**: **SIL Open Font License 1.1** (`site/licenses/Great-Vibes-OFL.txt`).

## Known Limitations

- Webcam hand-gesture recognition requires `localhost` or HTTPS and user camera permission; static gestures should be held for ~0.5 s for debouncing.
- The "Heart" (crossed thumb/index) gesture can occasionally be confused with "Fist" under poor lighting; on-screen buttons and keyboard arrows remain available at all times.
- Bundled MediaPipe WASM & model files (`site/hands/`) add ~30 MB to the repository to guarantee 100% offline execution without external CDNs.

## License

Original code is licensed under the **MIT License** — see [LICENSE](LICENSE).
