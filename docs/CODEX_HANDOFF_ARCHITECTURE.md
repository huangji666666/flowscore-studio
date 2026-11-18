# OpenScoreFlow Studio v19.0 — Codex / GPT 深度接力开发架构与算法白皮书

本文档完整记录 **OpenScoreFlow Studio v19.0** 的模块化源码结构、简谱与五线谱全形态表达引擎、多引擎识谱与首调音高精度校准算法、同拍 2～6+ 音逐个独立精准编辑器，以及 GP8 多声部与悬浮避让架构。

## 1. 模块化源码目录树（100% 字节级无损重编译为单文件 HTML）

```text
OpenScoreFlow_Codex_Full_Project/
├── LICENSE                             # MIT 开源商业友好许可证
├── package.json                        # ESM 项目清单 (npm test / npm run build)
├── README.md                           # 快速启动与 Codex 协作指令
├── src/
│   ├── index_shell.html                # HTML5 骨架 + 顶栏7谱式直切胶囊 + 同拍多音逐个编辑器 DOM
│   ├── styles/
│   │   └── studio_responsive_v19.css   # 零隐藏多行工具栏 + 半透明悬浮二级菜单 + 智能避让平滑过渡样式
│   ├── ui/
│   │   ├── 01_boot_and_gp_musicxml_parsers.js       # 基础常量、字模库与硬件自适应检测
│   │   └── 03_state_vault_and_pitch_reconciler.js   # 全局 state、首调/固定调与弱起和弦推导器、IndexedDB 缓存库
│   ├── omr/
│   │   ├── 02_tri_engine_omr_v16.js                 # 三引擎耦合识谱核心 (导入自动五六线音高互校 + 4~6音同拍和弦保护)
│   │   └── omr_node_bridge.mjs                      # Node.js 命令行评测与单测桥接模块
│   ├── render/
│   │   └── 04_matte_engraver_standing_and_piano_waterfall.js # 7种谱面组合(含叠音简谱/三谱同显) + 五线/简谱动态视奏台 + 立式双卡 + 3D指板
│   ├── audio/
│   │   └── 05_webaudio_synth_and_universal_importers.js # 延音不重拨合成器 + 原生离线 ZIP 解压 + GP8多声部/备注全量解析引擎
│   ├── video/
│   │   └── 06_webgl2_lanczos_overlay_studio.js      # WebGL2 双通道 Lanczos/zscale 4K 超采合成与成片导出
│   └── ocr/
│       └── 07_dual_gear_lightweight_ocr_and_controllers.js # 同拍2~6音逐音精修控制器 + 7谱式切换 + 窗口自由拖动与智能避让
├── scripts/
│   ├── build_single_html.py            # 一键将 src/ 编译为 dist/OpenScoreFlow_Studio.html 与 dist/version.json
│   └── benchmark_omr_v16.mjs           # 纯 Node.js OMR 冒烟与双层节拍守恒校验脚本
├── docs/
│   ├── CODEX_HANDOFF_ARCHITECTURE.md   # 本架构文档
│   └── THIRD_PARTY_LICENSES_AND_PROVENANCE.md # 第三方开源依赖、SIL OFL 字体与许可证完整出处链接
└── dist/
    ├── OpenScoreFlow_Studio.html       # 独立可分发 / 可部署 Cloudflare & GitHub Pages 的单文件成品
    └── version.json                    # 云端版本热更新描述文件
```

## 2. v19.0 三大核心工程升级说明

### 2.1 简谱 + 五线谱 + 六线谱 7 种排版组合与 2 种立式动态视奏形态 (`04_matte_engraver_standing_and_piano_waterfall.js`)
- **主舞台顶栏 7 种谱式一键直切**：`五+六` (`both`)、`五+六+简` (`all3` 三谱同显)、`简谱` (`jianpu`)、`五线谱` (`standard`)、`六+简` (`tab_jianpu`)、`五+简` (`std_jianpu`)、`纯六线` (`tab`)。
- **标准多音叠音简谱引擎 (`drawSingleJianpuTrackRow` + `resolveScoreJianpuKeyInfo`)**：
  - 完整支持休止符 **`0`**（含八分/十六分下划线与多拍 `0 0 0`）、同拍 2～6 个音垂直叠音和弦简谱、自动首调识别与变调夹复合调号头（如 `1=D (选调1=C·Capo=2) 4/4`）、手动选调 (`1=C..B` / 固定调)、跨拍延音弧线 `⌒`、附点与增时线 `-`。
- **五线谱音头助记与双展示形态 (`staff5_stage` + `jianpu_stage`)**：
  - 五线谱支持可选音头旁标唱名 (`1..7`) 或音名 (`C..B`)；在「立式/图形谱」形态中新增 **五线谱动态视奏台 (`staff5_stage`)** 与 **简谱动态视奏台 (`jianpu_stage`)**，实时高亮当前同拍全部发音音名与简谱唱名，并支持纯透明通道视频叠谱导出。

### 2.2 多引擎识谱与转译准确度升级 (`02_tri_engine_omr_v16.js` + `03_state_vault_and_pitch_reconciler.js`)
- **变调夹选调记谱基准修正**：五线谱与简谱默认采用标准选调把位记谱（可切实音移调记谱），彻底消除 `Capo > 0` 曲谱在五线谱上产生满屏错误升号的问题。
- **OMR 导入双层音高自动互校**：在五线+六线共行谱 (`coupled_5_6`) 导入阶段自动以五线谱音头纵坐标反推校验六线谱易混单数字 (`0/6/8/9`、`3/5`、`1/7`、`2/3`)；在纯五线谱多音和弦 (`staff5_only`) 中按音高分配独立弦号并完整保留 `.midi`；在纯六线琶音过滤中保护真实 4～6 音同拍和弦不被误删。
- **弱起小节与低音根音和弦推导修正**：自动识别弱起不完全小节（避免将单音弱起误判为大横按和弦），平衡低音根音与高频重复旋律音权重。

### 2.3 同拍多音（2～6+ 个同时出现的音）全弦/全音逐个独立精准编辑器
- **谱面逐音点击命中 (`mainCanvas._hitNotes`)**：无论在六线谱、五线谱音头还是叠音简谱上，点击同拍和弦中的任意单个音符即可直接选中该音 (`edSelectedNoteIdx` + `edSelectedStr`)。
- **悬浮直点改谱栏 (`#onScoreQuickPad`)**：顶部新增 **同拍多音并排槽**（同拍全部发音弦品与对应简谱唱名一目了然，点选任意槽位即可单独改品、切闷音 `×`、单删该音，或点 `＋同拍叠音` 叠加新音），并支持 **按弦品 `0–24` 改** 与 **按简谱 `1–7`（含升降号与高低八度）改** 双模式。
- **专业精修面板 (`#tabPanel-editor` -> `#edSimultaneousNotesList`)**：逐行展开同拍全部 `1..6+` 个音符，每行独立调节弦号、品格 (`-`/`+`)、独立延音时长 (`noteDur`)、单音独立试听与单音删除，配合下方全六弦同步矩阵与 `C/G/Am/Em/F/Dm/D` 和弦多音一键填入，所有修改实时同步至 `mergedEvents` 多声部流。
