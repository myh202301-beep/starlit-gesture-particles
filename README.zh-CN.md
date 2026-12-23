# Starlit — WebGL 粒子变形与 MediaPipe 手势交互展示页（公开示例版）

[English README](README.md)

一款零构建依赖的交互式网页作品，结合自研 **WebGL 点精灵粒子变形引擎**（带 Canvas 2D 回退）、本地离线 **MediaPipe Hand Landmarker** 摄像头手势识别（含 One-Euro 滤波与状态机防抖）、**Web Audio API** 程序化合成配乐以及交互式示例画廊，全程在浏览器本地运行，无需外部 CDN 或云端 API。

![Starlit 粒子交互展示](docs/screenshots/starlit-tree.png)

## 核心功能

- **自研 WebGL 点精灵渲染 + Canvas 2D 回退**：同一批粒子在**圣诞树 / 旋转星云 / 五角星 / 爱心 / 画廊**五种三维形态间平滑插值变形，支持双通道发光与星空背景（`src/forms.js`、`src/renderer.js`、`src/sky.js`）。
- **浏览器端离线手势识别**：内嵌 `@mediapipe/tasks-vision` WASM 与 `hand_landmarker.task` 模型，配合 One-Euro 平滑滤波与状态机防抖（`src/filter.js`、`src/gestures.js`）：
  - **握拳** → 圣诞树造型
  - **张掌** → 旋转星云（手掌移动控制旋转方向）
  - **比耶** → 五角星
  - **拇指食指交叉** → 爱心
  - **捏合** → 打开示例画廊；左右挥手翻页
- **Web Audio 程序化配乐**：纯代码合成原创旋律（`src/music.js`），切到后台自动暂停并释放摄像头资源。
- **隐私清理公开版**：原私有原型中的个人照片与文案已全部移除，替换为 6 张程序生成的 SVG 几何星座示例卡片（`site/demo-cards/`）。

## 运行方式

### 方式一：本地服务器运行（推荐，启用摄像头手势必需）
```bash
node preview.mjs
```
或使用 Python：
```bash
python -m http.server 8080 --directory site
```
随后访问 `http://127.0.0.1:8080/`。

### 重新构建与逻辑单元测试（需 Node.js）
```bash
node tools/build.mjs
node tests/logic.mjs
```

## 已知局限

- 摄像头手势模式需在 `localhost` 或 HTTPS 环境下授权摄像头；静态手势需保持约 0.5 秒触发防抖。
- 暗光环境下“爱心”手势易与“握拳”混淆，页面底部图标与键盘方向键始终可用。
- 为确保完全离线运行，仓库内保留了约 30 MB 的 MediaPipe WASM 与手部模型文件（Apache-2.0）。

## 许可证

原创代码采用 **MIT License**（详见 [LICENSE](LICENSE)）；第三方依赖许可见 `site/licenses/`。
