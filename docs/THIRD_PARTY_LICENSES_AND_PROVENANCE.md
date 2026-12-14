# 发布资源与许可

rc.4 随包嵌入 `@visioncortex/vtracer@1.0.0-alpha.4` 的 WASM 和 wasm-bindgen 胶水，按 MIT 使用，通过本地 Worker 初始化。来源包地址为 <https://registry.npmjs.org/@visioncortex/vtracer/-/vtracer-1.0.0-alpha.4.tgz>，上游为 <https://github.com/visioncortex/vtracer>。

灰度锐化的可分离 Gaussian 核和限幅曲线移植自 bloc97 的 Anime4K v3.2 Deblur DoG，提供 WebGL2 和纯 JS 两条执行路径。原始着色器与 MIT 许可随源码分发。上游文件见 <https://github.com/bloc97/Anime4K/blob/master/glsl/Deblur/Anime4K_Deblur_DoG.glsl>。精修 SVG 仅写入路径和几何边框。

应用源码使用根目录 MIT 许可证。以下发布依赖的上游许可证随源码位于 `src/vendor/`，构建时也嵌入单 HTML 的 `openSourceLicenses`。用户导入的乐谱、录音和视频各自保留原有权利。

| 发布资源 | 来源 | 许可及用途 |
| --- | --- | --- |
| React 18.3.1 | [npm 官方发行包](https://registry.npmjs.org/react/-/react-18.3.1.tgz) | MIT。液态玻璃导航与对照页组件。 |
| React DOM 18.3.1 | [npm 官方发行包](https://registry.npmjs.org/react-dom/-/react-dom-18.3.1.tgz) | MIT。挂载和卸载组件。 |
| pdfjs-dist 4.10.38 | https://github.com/mozilla/pdf.js | Apache-2.0。发布包的浏览器模块与 worker，按需在本地启动。 |
| JSZip 3.10.1 | https://github.com/Stuk/jszip | MIT/GPL 双授权，本项目选择 MIT。解压 GPIF 与 MXL。保留发行版内嵌声明。 |
| mp4-muxer 5.2.2 | https://github.com/Vanilagy/mp4-muxer | MIT。MP4 封装。 |
| webm-muxer 5.1.4 | https://github.com/Vanilagy/webm-muxer | MIT。WebM 封装。 |
| Tailwind CSS 3.4.17 | https://github.com/tailwindlabs/tailwindcss | MIT。随包提供编译后的样式。 |
| Inter 拉丁字符可变字重 | https://github.com/rsms/inter | SIL OFL 1.1。取自 `@fontsource-variable/inter`。 |
| EB Garamond 拉丁字符 500 | https://github.com/georgd/EB-Garamond | SIL OFL 1.1。取自 `@fontsource/eb-garamond`。 |
| OpenScoreFlow CJK（Noto Sans CJK SC Regular 子集） | https://github.com/notofonts/noto-cjk/tree/Sans2.004 | SIL OFL 1.1。包含 GB2312 一级常用字、应用自有中文标签和常用标点。 |
| OpenScoreFlow Music（Bravura 子集） | https://github.com/steinbergmedia/bravura/tree/bravura-1.392 | SIL OFL 1.1。包含 Unicode 音乐符号，子集使用项目字族名，原始版权及许可证随包提供。 |

`src/vendor/react-18.3.1/runtime.js` 依次内嵌两个发行包中的 `umd/react.production.min.js` 和 `umd/react-dom.production.min.js`。外层函数提供私有 `self`，隔离宿主的 React、CommonJS 和 AMD 全局变量。更新时保留两段原始发行代码的许可头，并将各包的 `LICENSE` 分别保存为同目录的 `react-LICENSE` 和 `react-dom-LICENSE`。

图片识谱采用项目内的几何分类与字模。v20 未随包分发神经网络权重、中文字体文件或第三方曲库。HEIC 解码能力随浏览器而异。

OpenScoreFlow v23 对内置 webm-muxer 5.1.4 增加 VP8 透明通道 BlockAdditional 封装和末帧时长记录，沿用上游 MIT 许可。

v24 的两个 WOFF2 及字形覆盖表由 `scripts/subset_export_fonts.py` 从上述固定版本生成。常规构建读取已生成文件，无需安装 Python。PNG、独立谱层视频及合成视频在绘制前加载这些字体，发现缺字会终止导出并提示具体字符。禁止把非商用数据或权重用于本项目，版权测试谱只用于本机回归，发布仓库与交付压缩包使用可再分发素材。

v27.0 随包内置两份由本项目自有确定性算法脚本 `scripts/build_studio_assets.mjs` 离线数学合成的二进制资源包，全部遵循项目 MIT 许可证且不含第三方受版权保护录音或非商用（NC）权重：

| v27.0 内置合成资源包 | 生成方式 | 许可与用途 |
| --- | --- | --- |
| `studio_soundbank_v27.bin` | Karplus-Strong / 物理建模与脉冲响应算法合成（32kHz IMA-ADPCM） | MIT（项目原创）。钢弦吉他、尼龙弦、清音电吉他、钢琴、贝斯、10 类打击乐与 3 套立体声卷积混响 IR。 |
| `omr_templates_v27.bin` | 程序化多字体风格 44×44 归一化相关性（NCC）符号核库 | MIT（项目原创）。端侧离线吉他品位数字与乐谱符号模板校验增强库。 |

v29.2.0 移除未引用的 `cinema_fx_pack_v27.bin`，并新增全部采用纯 JavaScript / Web Audio API 原创编写（MIT）的混音 DSP 模块：Pro-Q 6–48 dB/oct Butterworth 级联低高切与 12/24 dB 陷波滤波、三段模拟润色 EQ、双包络瞬态塑形器、电子管/磁带/高频空气谐波激励器、以及低频单声道保护立体声合唱加宽器。所有导出画布文字均经 `scoreFillText` 统一锁定至上述 SIL OFL 1.1 内嵌字体，不引入任何额外第三方二进制、版权谱例或 NC 权重。
