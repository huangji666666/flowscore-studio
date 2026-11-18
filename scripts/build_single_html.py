#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Deterministic Single-File Builder for OpenScoreFlow Studio v19.0
Compiles modular files under `src/` into `dist/OpenScoreFlow_Studio.html`.
"""
import os, json, hashlib

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

JS_MODULES = [
    "src/ui/01_boot_and_gp_musicxml_parsers.js",
    "src/omr/02_tri_engine_omr_v16.js",
    "src/ui/03_state_vault_and_pitch_reconciler.js",
    "src/render/04_matte_engraver_standing_and_piano_waterfall.js",
    "src/audio/05_webaudio_synth_and_universal_importers.js",
    "src/video/06_webgl2_lanczos_overlay_studio.js",
    "src/ocr/07_dual_gear_lightweight_ocr_and_controllers.js",
]

def main():
    with open(os.path.join(ROOT, "src/index_shell.html"), "r", encoding="utf-8") as f:
        shell = f.read()
    with open(os.path.join(ROOT, "src/styles/studio_responsive_v19.css"), "r", encoding="utf-8") as f:
        css = f.read()

    bundle_js = "".join(open(os.path.join(ROOT, rel), "r", encoding="utf-8").read() for rel in JS_MODULES)
    out_html = shell.replace("/* {{OSF_STYLES_CSS}} */", css, 1).replace("/* {{OSF_BUNDLE_JS}} */", bundle_js, 1)

    os.makedirs(os.path.join(ROOT, "dist"), exist_ok=True)
    out_path = os.path.join(ROOT, "dist/OpenScoreFlow_Studio.html")
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(out_html)

    sha = hashlib.sha256(out_html.encode("utf-8")).hexdigest()
    ver = {
        "version": "19.0.0",
        "sizeBytes": len(out_html.encode("utf-8")),
        "sha256": sha,
        "notes": "OpenScoreFlow Studio v19.0 — 7-Mode Jianpu/Staff5/TAB Engraving & 2 Standing Sight-Reading Stages, Coupled Pitch/Key Accuracy Engine, Simultaneous 2~6+ Note Per-Note Precision Editor"
    }
    with open(os.path.join(ROOT, "dist/version.json"), "w", encoding="utf-8") as vf:
        json.dump(ver, vf, ensure_ascii=False, indent=2)
    print(f"[OK] Built dist/OpenScoreFlow_Studio.html ({ver['sizeBytes']:,} bytes, sha256={sha[:16]}...)")

if __name__ == "__main__":
    main()
