# v20 发布资源与许可

应用源码使用根目录 MIT 许可证。以下发布依赖的上游许可证随源码位于 `src/vendor/`，构建时也嵌入单 HTML 的 `openSourceLicenses`。浏览器自带字体与编解码器由用户系统提供。用户导入的乐谱、录音和视频各自保留原有权利。

| 发布资源 | 来源 | 许可及用途 |
| --- | --- | --- |
| pdfjs-dist 4.10.38 | https://github.com/mozilla/pdf.js | Apache-2.0。发布包的浏览器模块与 worker，按需在本地启动。 |
| JSZip 3.10.1 | https://github.com/Stuk/jszip | MIT/GPL 双授权，本项目选择 MIT。解压 GPIF 与 MXL。保留发行版内嵌声明。 |
| mp4-muxer 5.2.2 | https://github.com/Vanilagy/mp4-muxer | MIT。MP4 封装。 |
| webm-muxer 5.1.4 | https://github.com/Vanilagy/webm-muxer | MIT。WebM 封装。 |
| Tailwind CSS 3.4.17 | https://github.com/tailwindlabs/tailwindcss | MIT。随包提供编译后的样式。 |
| Inter 拉丁字符可变字重 | https://github.com/rsms/inter | SIL OFL 1.1。取自 `@fontsource-variable/inter`。 |
| EB Garamond 拉丁字符 500 | https://github.com/georgd/EB-Garamond | SIL OFL 1.1。取自 `@fontsource/eb-garamond`。 |

图片识谱采用项目内的几何分类与字模。v20 未随包分发神经网络权重、中文字体文件或第三方曲库。HEIC 解码能力随浏览器而异。

OpenScoreFlow v23 对内置 webm-muxer 5.1.4 增加 VP8 透明通道 BlockAdditional 封装和末帧时长记录，沿用上游 MIT 许可。
