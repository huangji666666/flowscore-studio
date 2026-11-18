# AGENTS.md — OpenScoreFlow Studio (v19.0+) Engineering & Product Guardrails for Codex

> **CRITICAL FOR CODEX**: Read this file completely before modifying any code. Every rule below reflects 19 rounds of real user iteration and product refinement. Do NOT violate any Product, UI/UX, or Build invariant listed here.

---

## 1. Product Soul & What We Are Building (项目核心本质)

**OpenScoreFlow Studio** is an all-in-one, **100% local-first, commercial-safe, cross-device Music Score Recognition, Multi-Notation Conversion, Precision Editing, Interactive Sight-Reading, and 4K Transparent Video Overlay Studio** built specifically for **guitarists, fingerstyle players, vocal-accompaniment (`弹唱`) creators, drummers, pianists, music teachers, and short-video (`B站 / 抖音 / 小红书 / YouTube`) performance creators**.

### Core Pain Points Solved:
1. **Universal Unrestricted Score Ingestion ("来者不拒")**:
   - Real musicians receive scores in messy formats: mobile screenshots with watermarks/red stamps (`JPG/PNG/HEIC/WebP`), multi-page `PDF`s, Guitar Pro (`GP3/GP4/GP5/.gpx/.gp` GP7/GP8 multi-voice), `MusicXML/.mxl`, `MIDI`, and `.zip` bundles — often renamed by WeChat/QQ (e.g. `xxx.pdf.1`).
   - **Hard Invariant**: `<input type="file">` MUST NEVER carry restrictive `accept="..."` attributes that gray out files in mobile WebViews. Always dispatch via magic-byte header sniffing (`sniffUniversalScoreKind`) + browser-native `DecompressionStream('deflate-raw')` offline ZIP fallback.
2. **True Multi-Notation Freedom & Cross-Validation ("一谱多态，全谱互通")**:
   - Every imported or edited score must seamlessly switch across **7 Engraved Modes** (`五+六`, `五+六+简` 三谱同显, `简谱`, `五线谱`, `六+简`, `五+简`, `纯六线`) and **6 Graphical/Standing Sight-Reading Stages** (`吉他立式双卡把位`, `五线动态视奏台`, `简谱动态视奏台`, `钢琴双向瀑布流`, `定格琴键`, `立式8垫鼓组`).
   - **Hard Musical Accuracy Invariants**:
     - Guitar 5-line staff & Jianpu default to **Played-Shape Written Pitch (`选调记谱`)** so `Capo > 0` never pollutes the staff with false sharps, while Jianpu automatically displays compound key headers like `1=D (选调1=C·Capo=2) 4/4` in Movable-Do (`首调`).
     - Jianpu rests MUST render as `0` (never fallback notes), and simultaneous chord tones (`2~6` notes) stack vertically as polyphonic chord Jianpu (`叠音简谱`).
     - Standing fretboard cards MUST always display **real fret numbers (`0, 1, 2, 3, 5...`)** (never sequence indices `1..12`), open-string `0` on the 3D/2D floating neck sits on the Nut/Capo zero-line, and dual-card barline handoffs use the $C^1$-continuous 3-slot smoothstep conveyor (`0.00px` frame jump).
3. **Simultaneous Polyphonic Multi-Note Precision Editing ("同拍 2~6 音逐个精准可改")**:
   - Real guitar/piano/GP8 beats contain **2 to 6 simultaneous notes** (plus multi-voice independent `noteDur` sustain, e.g., bass ringing 2 beats while melody moves in 8ths) and beat/section remarks (`FreeText` like `"开始"`, `Section`).
   - Both `#onScoreQuickPad` (`直点改谱`) and `#tabPanel-editor` (`2. 谱面直改`) MUST let users see ALL simultaneous notes side-by-side and edit/add/mute/delete **each individual note** by String+Fret (`0–24`) OR Jianpu (`1–7`), syncing changes back into `m.mergedEvents` and `m.voiceStreams`.
4. **4K Transparent Video Overlay & Effortless Creator Workflow ("一键抠透叠谱成片")**:
   - Creators shoot `9:16`, `3:4`, `16:9`, or `4:3` performance videos and need **100% background-transparent, giant-scale (`100%–350%`, `1小节巨幅`), decoupled width/height, single-row isolated** animated scores overlaid cleanly onto video (or exported as transparent Alpha WebM / H.264 MP4 covering the **entire full-score duration**, never truncated to 7s!).

---

## 2. Non-Negotiable UI / UX & Aesthetic Redlines (前端审美与交互铁律)

1. **Apple-Minimalist Frosted Glass Aesthetic & Zero Emojis**:
   - Crisp `#F5F5F7` / `#FFFFFF` surfaces, `#1D1D1F` primary ink, `#0071E3` accent blue, pure inline SVG icons. **NEVER put Unicode emojis or dingbats in UI labels** (musical symbols `𝄞 𝄢 𝄽 ♯ ♭` are fine).
2. **Zero Horizontal Page Overflow & Zero Hidden Scroll-Strip Toolbars across ALL Aspect Ratios**:
   - Must fit `390×844` (`9:16`), `844×390` (`16:9` mobile), `768×1024` (`3:4`), `1024×768` (`4:3`), `1440×900`, and `1920×1080` with `0px` horizontal overflow. Toolbars wrap cleanly (`flex-wrap`); never hide controls in off-screen horizontal swipe strips.
3. **Non-Compressing Translucent Floating Secondary Menus + Smart Auto-Dodge + Free X/Y Window Drag**:
   - Secondary drawers (`#inspectorDrawer`, `#vidInspectorAside`, `#onScoreQuickPad`) MUST remain `position: fixed` translucent frosted glass (`70%` standard / `34%` `透视` sheer / `46px` `折小条` mini-bar) and **NEVER shrink `#canvasFrame` or `#vidStageFrame` by 1 pixel**.
   - When a secondary drawer opens over a horizontal frame (`16:9` / `4:3`) that has vertical/horizontal slack, `applySmartStageAndVideoTransform()` glides the frame into unobstructed space (`translate3d`), while `移画面` / `拖移视频窗` + `归位` allow manual X/Y dragging anywhere.
4. **Dual-Deliverable Build Discipline**:
   - Edit modular files inside `src/`, then ALWAYS run:
     ```bash
     npm run build   # Runs python3 scripts/build_single_html.py -> dist/OpenScoreFlow_Studio.html + dist/version.json
     npm test        # Runs OMR + GP8/Jianpu/Multi-Note regression suite
     ```
   - Keep `dist/OpenScoreFlow_Studio.html` self-contained and offline-capable (preserve offline CSS fallback rules & native `DecompressionStream` ZIP reader), using only MIT / Apache-2.0 / SIL OFL 1.1 commercial-safe dependencies documented in `docs/THIRD_PARTY_LICENSES_AND_PROVENANCE.md`.

---

## 3. Codebase Module Map (`src/`)

- `src/index_shell.html`: DOM structure for Header, 3 Workspaces (`1.识谱校对`, `2.谱面直改`, `3.视频叠谱`), Floating QuickPad & Translucent Inspector Drawers.
- `src/styles/studio_responsive_v19.css`: Multi-posture responsive grid, `position: fixed` glass drawers, smart-dodge transitions, offline Tailwind fallback classes.
- `src/ui/01_boot_and_gp_musicxml_parsers.js`: Boot constants & glyph template tables.
- `src/omr/02_tri_engine_omr_v16.js`: Tri-engine coupled OMR (`coupled_5_6`, `tab_only`, `staff5_only`, `drum_5`, `ukulele_4`, `jianpu`, `jianpu_grand`), 2-layer 5+6 pitch cross-validation, anatomical 14×18 Jianpu digit classifier.
- `src/ui/03_state_vault_and_pitch_reconciler.js`: Central `state`, `TUNING_PRESETS`, IndexedDB vault, staff5->tab6 pitch reconciler.
- `src/render/04_matte_engraver_standing_and_piano_waterfall.js`: Adaptive any-color matte background remover, 7-mode engraver, polyphonic Jianpu engine, `staff5_stage` & `jianpu_stage` & `guitar_grid` C1 conveyor & bidirectional `piano_waterfall`, 3D Capo fretboard.
- `src/audio/05_webaudio_synth_and_universal_importers.js`: WebAudio synthesizer, magic-byte file router, offline native ZIP extractor, GP3–5 / GPX / GP8 multi-voice & remarks parser, MusicXML & MIDI importers.
- `src/video/06_webgl2_lanczos_overlay_studio.js`: WebGL2 2-pass Lanczos/zscale 4K supersampling compositor, decoupled X/Y/W/H crop box, full-duration MP4/WebM muxing.
- `src/ocr/07_dual_gear_lightweight_ocr_and_controllers.js`: Lightweight `<5MB` printed title/lyric OCR, 7-mode notation & 5-mode voice controllers, simultaneous 2–6 note editor controllers, smart auto-dodge & free X/Y window drag.
