"""Generate launcher icons + splash for the Android project (no network needed)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import glob

RES = Path(__file__).resolve().parent.parent / 'android' / 'app' / 'src' / 'main' / 'res'
FONT = (glob.glob('/usr/share/fonts/**/DejaVuSans-Bold.ttf', recursive=True) + glob.glob('/usr/share/fonts/**/*Bold*.ttf', recursive=True))[0]
TOP, BOT = (74, 163, 223), (30, 78, 140)


def gradient(size):
    img = Image.new('RGB', (size, size))
    d = ImageDraw.Draw(img)
    for y in range(size):
        t = y / max(1, size - 1)
        d.line([(0, y), (size, y)], fill=tuple(int(TOP[i] + (BOT[i] - TOP[i]) * t) for i in range(3)))
    return img


def glyph(size, scale=1.0):
    """White speech bubble with 'EN' and a small 'AI' badge, transparent background."""
    im = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    s = size * scale
    cx, cy = size / 2, size / 2
    w, h = s * 0.62, s * 0.46
    x0, y0 = cx - w / 2, cy - h / 2 - s * 0.04
    d.rounded_rectangle([x0, y0, x0 + w, y0 + h], radius=s * 0.12, fill='white')
    d.polygon([(x0 + w * 0.22, y0 + h - 2), (x0 + w * 0.16, y0 + h + s * 0.13), (x0 + w * 0.42, y0 + h - 2)], fill='white')
    f = ImageFont.truetype(FONT, int(s * 0.25))
    tw = d.textlength('EN', font=f)
    d.text((cx - tw / 2, y0 + h * 0.18), 'EN', font=f, fill=(30, 78, 140))
    bf = ImageFont.truetype(FONT, int(s * 0.11))
    bx, by, br = x0 + w - s * 0.02, y0 - s * 0.02, s * 0.12
    d.ellipse([bx - br, by - br, bx + br, by + br], fill=(255, 196, 61))
    aw = d.textlength('AI', font=bf)
    d.text((bx - aw / 2, by - s * 0.065), 'AI', font=bf, fill=(40, 40, 40))
    return im


SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}
for dpi, px in SIZES.items():
    d = RES / f'mipmap-{dpi}'
    base = gradient(px).convert('RGBA')
    sq = base.copy(); sq.alpha_composite(glyph(px, 0.95))
    mask = Image.new('L', (px, px), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, px - 1, px - 1], radius=px * 0.22, fill=255)
    out = Image.new('RGBA', (px, px), (0, 0, 0, 0)); out.paste(sq, (0, 0), mask); out.save(d / 'ic_launcher.png')
    rmask = Image.new('L', (px, px), 0); ImageDraw.Draw(rmask).ellipse([0, 0, px - 1, px - 1], fill=255)
    rnd = Image.new('RGBA', (px, px), (0, 0, 0, 0)); rnd.paste(sq, (0, 0), rmask); rnd.save(d / 'ic_launcher_round.png')
    fg_px = int(px * 108 / 48)
    glyph(fg_px, 0.62).save(d / 'ic_launcher_foreground.png')
(RES / 'values' / 'ic_launcher_background.xml').write_text('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#2B6CB0</color>\n</resources>\n')
# splash screens (Capacitor template drawables)
for p in RES.glob('drawable*/splash.png'):
    w, h = Image.open(p).size
    img = Image.new('RGBA', (w, h), (14, 22, 33, 255))
    g = glyph(int(min(w, h) * 0.42), 1.0)
    img.alpha_composite(g, ((w - g.width) // 2, (h - g.height) // 2 - int(h * 0.04)))
    f = ImageFont.truetype(FONT, max(14, int(min(w, h) * 0.06)))
    d = ImageDraw.Draw(img); t = 'English AI Tutor'; tw = d.textlength(t, font=f)
    d.text(((w - tw) / 2, (h + g.height) // 2), t, font=f, fill=(230, 238, 248))
    img.convert('RGB').save(p)
print('icons + splash generated')
