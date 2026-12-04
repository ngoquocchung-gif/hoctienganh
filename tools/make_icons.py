"""Generate English AI Tutor Android launcher icons from the approved master logo.

Run from any directory: python tools/make_icons.py
Requires Pillow. Does not generate or overwrite splash screens.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
MASTER = ROOT / "docs" / "play" / "assets" / "icon_512.png"
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}

if not MASTER.is_file():
    raise SystemExit(f"Missing master app icon: {MASTER}")

with Image.open(MASTER) as im:
    master = im.convert("RGBA")
    w, h = master.size
    side = min(w, h)
    left, top = (w - side) // 2, (h - side) // 2
    master = master.crop((left, top, left + side, top + side)).resize((512, 512), Image.Resampling.LANCZOS)

for density, px in SIZES.items():
    out_dir = RES / f"mipmap-{density}"
    out_dir.mkdir(parents=True, exist_ok=True)
    icon = master.resize((px, px), Image.Resampling.LANCZOS)
    icon.save(out_dir / "ic_launcher.png", optimize=True)

    round_icon = icon.copy()
    circle = Image.new("L", (px, px), 0)
    ImageDraw.Draw(circle).ellipse((0, 0, px - 1, px - 1), fill=255)
    round_icon.putalpha(circle)
    round_icon.save(out_dir / "ic_launcher_round.png", optimize=True)

    fg_px = px * 108 // 48
    foreground = Image.new("RGBA", (fg_px, fg_px), (0, 0, 0, 0))
    mark_px = int(fg_px * 0.70)
    mark = master.resize((mark_px, mark_px), Image.Resampling.LANCZOS)
    mark_mask = Image.new("L", (mark_px, mark_px), 0)
    ImageDraw.Draw(mark_mask).ellipse((0, 0, mark_px - 1, mark_px - 1), fill=255)
    mark.putalpha(mark_mask)
    foreground.alpha_composite(mark, ((fg_px - mark_px) // 2, (fg_px - mark_px) // 2))
    foreground.save(out_dir / "ic_launcher_foreground.png", optimize=True)

values = RES / "values"
values.mkdir(parents=True, exist_ok=True)
(values / "ic_launcher_background.xml").write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n'
    '<resources>\n    <color name="ic_launcher_background">#F3F6FA</color>\n</resources>\n',
    encoding="utf-8",
)
print("English AI Tutor launcher icons generated from docs/play/assets/icon_512.png")
