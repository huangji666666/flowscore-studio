# OpenScoreFlow Studio v21.0.1

离线曲谱导入、校谱和视频叠谱工作台。直接打开 `dist/OpenScoreFlow_Studio.html` 即可使用单文件版。将 `dist/` 的全部文件置于同一 HTTPS 目录可启用安装与断网重开。用户导入的歌曲保存在浏览器本机。

用 Node.js 22 或更新版本执行 `npm run build` 和 `npm test`。构建所需的发布资源已随源码提供。`dist/version.json` 记录实际 HTML 的字节数和 SHA-256。

GP3 至 GP5 直接读取二进制，GPX 和新版 GP 从容器读取数字谱。多份数字谱各自存入本地谱库。图片与 GP 可一起拖入，图片单独走识谱流程。数字谱读取失败会显示文件名。

在谱面上点选单音可手输品数、音名或简谱唱名，调整八度、时值、技巧和扫弦。多声部 GP 的原始声部保存编辑结果。图片与扫描 PDF 采用几何和字模识别，节拍与品数仍需校谱。PDF 单次导入最多 24 页。第三方资源见 `docs/THIRD_PARTY_LICENSES_AND_PROVENANCE.md`。

