"""Build the local export WOFF2 assets from the pinned upstream OTF files."""
import json
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont


def decode_pairs(codec, leads, tails):
    result = set()
    for lead in leads:
        for tail in tails:
            text = bytes([lead, tail]).decode(codec, errors="ignore")
            if len(text) == 1:
                result.add(ord(text))
    return result


vendor = Path(__file__).resolve().parent.parent / "src" / "vendor"
cjk = decode_pairs("gb2312", [*range(0xA1, 0xAA), *range(0xB0, 0xD8)], range(0xA1, 0xFF))
cjk |= set(range(0x20, 0x250)) | set(range(0x2000, 0x2700)) | set(range(0xFF00, 0xFFF0))
for source in vendor.parent.glob("*/*.js"):
    if source.parent != vendor:
        cjk.update(ord(ch) for ch in source.read_text(encoding="utf8") if "\u3400" <= ch <= "\u9fff")
music = set(range(0x2669, 0x2670)) | set(range(0x1D100, 0x1D200))
coverage = {}
for path, stem, family, chars in [
    (sys.argv[1], "osf-cjk", "OpenScoreFlow CJK", cjk),
    (sys.argv[2], "osf-music", "OpenScoreFlow Music", music),
]:
    font = TTFont(path, recalcTimestamp=False)
    layout = subset.Options()
    layout.name_IDs = [0, 1, 2, 3, 4, 5, 6, 13, 14]
    worker = subset.Subsetter(options=layout)
    worker.populate(unicodes=chars)
    worker.subset(font)
    names = font["name"].names
    posts = family.replace(" ", "")
    for name in names:
        if name.nameID in (1, 3, 4, 6):
            name.string = posts if name.nameID == 6 else family
    if "CFF " in font:
        cff = font["CFF "].cff
        cff.fontNames[0] = posts
        cff[0].FamilyName = family
        cff[0].FullName = family
    font.flavor = "woff2"
    font.save(vendor / f"{stem}.woff2")
    coverage[family] = [chr(code) for code in sorted(font.getBestCmap())]
for family, path in [("Inter", "inter-latin-wght-normal.woff2"), ("EB Garamond", "eb-garamond-latin-500-normal.woff2")]:
    coverage[family] = [chr(code) for code in sorted(TTFont(vendor / path).getBestCmap())]
(vendor / "export-font-cmap.json").write_text(
    json.dumps({key: "".join(value) for key, value in coverage.items()}, ensure_ascii=True) + "\n",
    encoding="utf8",
)
