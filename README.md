<p align="center">
  <img src="src/pwa/icon.svg" width="96" height="96" alt="流动谱面工作箱图标" />
</p>

<h1 align="center">流动谱面工作箱 · FlowScore Studio v29.5.0</h1>

<p align="center">
  纯开源、可商用安全的离线 <strong>动态曲谱、音画对轨与多轨混音工作站</strong><br/>
  浏览器端 100% 本地运行 · 零服务端上传 · 单文件离线 / PWA 双形态
</p>

---

## 核心六步工作流

1. **导入**：直读 GP3–GP8、GPX、MusicXML、MXL、MIDI、PDF 及曲谱图片，内置公版示范谱与本机 IndexedDB 曲库分离管理。
2. **画幅**：独立调节画幅比例与透明谱面叠加框（支持「谱面示例」八向拖拽缩放与中心吸附），支持横屏与竖屏短视频安全区参考。
3. **谱面**：图片透明底抠图、双声部/多轨并行旋钮、实时视频叠加预览、WCAG 自适应透明棋盘格、多选节拍器叠加、动态谱面变色、自由多选「叠加舞台」（上下堆叠 / 画中画）与 4 模式 3D 纵深节奏游戏引擎（经典公路 / 把位指板 / 弧面星环 / 侧飞弹幕）。
4. **剪辑**：实拍视频 / 伴奏与曲谱双轨时长裁切、波形对拍校准、5 模式降采样视频背景模糊、谱面墨色快切 / 对比度 / 反差描边、滚轮切小节密度与短按单击快捷条。
5. **混音**：立式五轨 DAW 调音台（原片 / 伴奏 / 合成 / 节拍器 + 母带总线），按需通过「+ 添加插件」挂载 10 款纯开源 DSP 插件：
   - **均衡 EQ**：Pro-Q 参量均衡（6–48 dB/oct 低高切、钟形、12/24 dB 黑洞深切陷波、高低架、倾斜、带通，支持键鼠/滚轮/长按浮窗）、模拟润色 EQ。
   - **动态控制**：噪音门 & 谱减降噪、瞬态塑形器、防翻车压缩、16 段动态/静态伴奏频谱避让。
   - **谐波与宽度**：电子管/磁带/空气谐波激励、立体声合唱 & 低频保护声场加宽。
   - **空间效果**：5 种算法立体声混响、BPM 同步乒乓延迟，配合母带 -14 LUFS 响度对齐与 -1 dBTP 防爆限幅。
6. **导出**：首行主推「谱面与视频同步导出」（支持常规 / Lanczos / ZScale 超采样），次行「仅导出谱面（透明 WebM / 绿幕 / 白底 / 黑底 / 静图 / A4 分页 PDF）」，末行「曲谱工程导出（GP / MusicXML / MIDI / JSON）」。

## 6 套明暗外观主题

顶栏一键切换（默认顺序）：**简约亮白** · **深空暗夜** · 暖纸护眼 · 冷雾银灰 · 清润松绿 · 黑金演播，覆盖全工作流与导出高亮控件。

## 商用安全与版权边界

- 仓库源码采用 **MIT** 许可证；所有内嵌依赖、WASM、合成音色与字体均为 MIT / Apache-2.0 / Unlicense / SIL OFL 1.1，**不含任何 CC-BY-NC 非商用权重、GPL 代码或受版权保护的流行曲谱**。
- 所有导出画面与视频文字均锁定至随包内嵌的 SIL OFL 1.1 字体子集（Inter / EB Garamond / Noto Sans CJK SC 子集 / Bravura 音乐符号子集），断网离线也不会回退到系统字体。详细清单见 [`docs/THIRD_PARTY_LICENSES_AND_PROVENANCE.md`](docs/THIRD_PARTY_LICENSES_AND_PROVENANCE.md)。

## 本地构建与验证

使用 Node.js 20+（推荐 Node.js 22+）执行：

```bash
npm run build
npm test
```

- 单文件离线版直接双击打开 `dist/index.html` 即可运行（约 15 MB，严格低于 Cloudflare Pages 25 MiB 单文件上限）。
- `dist/OpenScoreFlow_Studio.html` 作为旧入口轻量跳转页，保证老书签无缝迁移至 `./`。
- `dist/version.json` 记录产品名、版本号、构建日期、`buildHash`、字节数与 SHA-256。

## GitHub Pages 与 Cloudflare Pages 一键发布

### GitHub Pages（已内置自动化工作流）
1. 将本仓库推送至 GitHub 的 `main` 分支。
2. 在 GitHub 仓库打开 **Settings → Pages → Build and deployment → Source**，选择 **GitHub Actions**。
3. 仓库内已配置 [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml)，每次推送 `main` 将自动运行 `npm run build` 与 `npm test`，全部通过后自动发布 `dist/`（含完整 PWA 离线缓存与 `./repair.html` 一键缓存修复页）。

### Cloudflare Pages（推荐国内加速与全球边缘分发）
1. 登录 Cloudflare Dashboard → **Workers & Pages → Create → Pages → Connect to Git**，选择你的 GitHub 仓库。
2. 构建配置填写：
   - **Framework preset**：`None`
   - **Build command**：`npm run build`
   - **Build output directory**：`dist`
   - 环境变量（可选）：`NODE_VERSION=22`
3. `dist/_headers` 已自动配置 `sw.js` 与 `version.json` 禁用缓存及安全响应头；Service Worker 通过页面内 `<meta name="osf-build-hash">` 校验版本完整性，完全兼容 Cloudflare 边缘注入。

