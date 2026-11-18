# OpenScoreFlow Studio v19.0 — Full Modular Engineering Repository

本目录包含 **OpenScoreFlow Studio v19.0** 的完整模块化源码 (`src/`)、单文件确定性构建脚本 (`scripts/build_single_html.py`)、Node.js OMR 自动化测试 (`scripts/benchmark_omr_v16.mjs`)、Codex 架构交接白皮书 (`docs/CODEX_HANDOFF_ARCHITECTURE.md`)、MIT 开源许可证与第三方开源出处清单 (`LICENSE` + `docs/THIRD_PARTY_LICENSES_AND_PROVENANCE.md`) 以及编译好的单文件成品 (`dist/OpenScoreFlow_Studio.html`)。

```bash
# 1. 运行纯 Node.js OMR 核心冒烟与节拍守恒测试
node scripts/benchmark_omr_v16.mjs

# 2. 从 src/ 重新构建字节级一致的单文件 dist/OpenScoreFlow_Studio.html
python3 scripts/build_single_html.py
```
