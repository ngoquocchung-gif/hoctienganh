"""Generate Android launcher icons from the approved English AI Tutor logo.

Run from any directory: python tools/make_icons.py
The Play Store 512px master is docs/play/assets/icon_512.png.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
MASTER_PATH = ROOT / "docs" / "play" / "assets" / "icon_512.png"
SIZES = {"mdpi": 48, "hdpi": 72, "xhdpi": 96, "xxhdpi": 144, "xxxhdpi": 192}


def main():
    master = Image.open(MASTER_PATH).convert("RGBA")
    for dpi, px in SIZES.items():
        folder = RES / f"mipmap-{dpi}"
        folder.mkdir(parents=True, exist_ok=True)
        icon = master.resize((px, px), Image.Resampling.LANCZOS)
        icon.save(folder / "ic_launcher.png", optimize=True)

        round_mask = Image.new("L", (px, px), 0)
        ImageDraw.Draw(round_mask).ellipse((0, 0, px - 1, px - 1), fill=255)
        round_icon = icon.copy()
        round_icon.putalpha(round_mask)
        round_icon.save(folder / "ic_launcher_round.png", optimize=True)

        fg_px = px * 108 // 48
        foreground = master.resize((fg_px, fg_px), Image.Resampling.LANCZOS)
        fg_mask = Image.new("L", (fg_px, fg_px), 0)
        ImageDraw.Draw(fg_mask).rounded_rectangle(
            (0, 0, fg_px - 1, fg_px - 1), radius=int(fg_px * 0.20), fill=255
        )
        foreground.putalpha(fg_mask)
        foreground.save(folder / "ic_launcher_foreground.png", optimize=True)

    values = RES / "values"
    values.mkdir(parents=True, exist_ok=True)
    (values / "ic_launcher_background.xml").write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<resources>\n    <color name="ic_launcher_background">#0758D9</color>\n</resources>\n',
        encoding="utf-8",
    )
    print("English AI Tutor launcher icons generated.")


if __name__ == "__main__":
    main()
