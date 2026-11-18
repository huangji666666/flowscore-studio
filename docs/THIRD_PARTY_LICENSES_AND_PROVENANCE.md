# OpenScoreFlow Studio v19.0 — 第三方开源依赖、字库与协议出处清单

本项目原创源码按根目录 `LICENSE` (**MIT License**) 授权自由修改、二次开发与商业发布。以下列出项目运行时引用的全部第三方开源库、开源可商用字体与端侧轻量模型参考出处：

## 1. 前端运行时开源库（100% MIT / Apache-2.0 可商用协议）

| 组件名称 | 版本 | 许可证 | 用途说明 | 官方仓库与 CDN 出处链接 |
| :--- | :--- | :--- | :--- | :--- |
| **Tailwind CSS** | `3.4.17` | MIT License | 响应式样式工具类（内置完整离线 CSS 回退表） | [github.com/tailwindlabs/tailwindcss](https://github.com/tailwindlabs/tailwindcss) · [cdn.tailwindcss.com/3.4.17](https://cdn.tailwindcss.com/3.4.17) |
| **Mozilla PDF.js** | `3.11.174` | Apache-2.0 License | 本地解析并超清矢量光栅化多页 PDF 曲谱（含无 Worker 本地回退） | [github.com/mozilla/pdf.js](https://github.com/mozilla/pdf.js) · [cdnjs PDF.js 3.11.174](https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js) |
| **JSZip** | `3.10.1` | MIT License (MIT/GPLv3 双协议，按 MIT 选用) | 本地解压 `.gp` (GP7/GP8)、`.mxl` 与 `.zip` 曲谱包（另内置浏览器原生 `DecompressionStream` 离线回退） | [github.com/Stuk/jszip](https://github.com/Stuk/jszip) · [cdnjs JSZip 3.10.1](https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js) |
| **mp4-muxer** | `5.2.2` | MIT License | WebCodecs 硬件编码 H.264 `.mp4` 本地封装器 | [github.com/Vanilagy/mp4-muxer](https://github.com/Vanilagy/mp4-muxer) · [jsDelivr mp4-muxer 5.2.2](https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.2/build/mp4-muxer.min.js) |
| **webm-muxer** | `5.1.4` | MIT License | WebCodecs VP9 Alpha 透明通道 `.webm` 本地封装器 | [github.com/Vanilagy/webm-muxer](https://github.com/Vanilagy/webm-muxer) · [jsDelivr webm-muxer 5.1.4](https://cdn.jsdelivr.net/npm/webm-muxer@5.1.4/build/webm-muxer.min.js) |
| **heic2any** | `0.0.4` | MIT License | iOS `.heic` / `.heif` 实拍照片端侧解码 | [github.com/alexcorvi/heic2any](https://github.com/alexcorvi/heic2any) · [jsDelivr heic2any 0.0.4](https://cdn.jsdelivr.net/npm/heic2any@0.0.4/dist/heic2any.min.js) |

## 2. 谱面与 UI 开源可商用字体（100% SIL Open Font License 1.1）

全部采用 [SIL Open Font License 1.1](https://openfontlicense.org/)：
- **EB Garamond**: [fonts.google.com/specimen/EB+Garamond](https://fonts.google.com/specimen/EB+Garamond)
- **Inter**: [github.com/rsms/inter](https://github.com/rsms/inter)
- **JetBrains Mono**: [github.com/JetBrains/JetBrainsMono](https://github.com/JetBrains/JetBrainsMono)
- **Space Grotesk**: [github.com/floriankarsten/space-grotesk](https://github.com/floriankarsten/space-grotesk)
- **Noto Sans SC / Noto Serif SC**: [github.com/notofonts/noto-cjk](https://github.com/notofonts/noto-cjk)

## 3. 轻量端侧 OCR 二档扩展参考与免费云部署配额文档

- **RapidOCR (Apache-2.0)**: [github.com/RapidAI/RapidOCR](https://github.com/RapidAI/RapidOCR)
- **eSearch-OCR (Apache-2.0)**: [github.com/xushengfeng/eSearch-OCR](https://github.com/xushengfeng/eSearch-OCR)
- **rusto-rs & rten-models (MIT)**: [github.com/byrizki/rusto-rs](https://github.com/byrizki/rusto-rs) · [huggingface.co/byrizki/rten-models](https://huggingface.co/byrizki/rten-models)
- **Cloudflare Pages Limits**: [developers.cloudflare.com/pages/platform/limits](https://developers.cloudflare.com/pages/platform/limits/)
- **GitHub Pages Limits**: [docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits)
