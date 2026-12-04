"""Generate English AI Tutor launcher icons and native splash screens.
Uses src/assets/ai-tutor-logo.png as the single brand source.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
BRAND = ROOT / 'src' / 'assets' / 'ai-tutor-logo.png'

logo = Image.open(BRAND).convert('RGBA')
SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

def contain(im, size, scale=0.90):
    box = int(size * scale)
    im = im.copy()
    im.thumbnail((box, box), Image.Resampling.LANCZOS)
    out = Image.new('RGBA', (size, size), (43, 108, 176, 255))
    out.alpha_composite(im, ((size-im.width)//2, (size-im.height)//2))
    return out

for dpi, px in SIZES.items():
    folder = RES / f'mipmap-{dpi}'
    folder.mkdir(parents=True, exist_ok=True)
    square = contain(logo, px, 0.96)
    square.save(folder / 'ic_launcher.png')
    mask = Image.new('L', (px, px), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, px-1, px-1), fill=255)
    rounded = Image.new('RGBA', (px, px), (0,0,0,0))
    rounded.paste(square, (0,0), mask)
    rounded.save(folder / 'ic_launcher_round.png')
    fg_size = int(px * 108 / 48)
    contain(logo, fg_size, 0.78).save(folder / 'ic_launcher_foreground.png')

(RES / 'values').mkdir(parents=True, exist_ok=True)
(RES / 'values' / 'ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1769D2</color>\n</resources>\n', encoding='utf-8')

# Native Android splash drawables: purple gradient + centered brand image + app name.
for path in RES.glob('drawable*/splash.png'):
    w, h = Image.open(path).size
    bg = Image.new('RGB', (w, h))
    pix = bg.load()
    top = (67, 56, 202)
    bottom = (124, 58, 237)
    for y in range(h):
        t = y / max(1, h-1)
        c = tuple(round(top[i]*(1-t)+bottom[i]*t) for i in range(3))
        for x in range(w): pix[x,y] = c
    canvas = bg.convert('RGBA')
    side = int(min(w, h) * 0.40)
    mark = logo.copy()
    mark.thumbnail((side, side), Image.Resampling.LANCZOS)
    # Keep the complete square artwork visible and centered slightly above midpoint.
    x = (w-mark.width)//2
    y = int(h*0.34 - mark.height/2)
    canvas.alpha_composite(mark, (x, max(0,y)))
    path.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert('RGB').save(path, quality=95)
print('English AI Tutor launcher icons and splash screens generated from ai-tutor-logo.png')
