"""Generate English AI Tutor launcher icons.
Uses src/assets/ai-tutor-logo.png as the single brand source.
GĐ10: icon ghi dạng WebP lossless (giữ nguyên tên resource, xóa .png cùng tên để không trùng resource);
màn khởi động dùng core-splashscreen (styles.xml: windowSplashScreenBackground = @color/splash_background,
windowSplashScreenAnimatedIcon = @mipmap/ic_launcher_foreground) nên không còn tạo drawable*/splash.png.
"""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
BRAND = ROOT / 'src' / 'assets' / 'ai-tutor-logo.png'

logo = Image.open(BRAND).convert('RGBA')
SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

def save_icon(im, path):
    """WebP lossless (exact: giữ cả điểm ảnh trong suốt) — Android minSdk 24 hỗ trợ; xóa bản .png cũ cùng tên."""
    im.save(path.with_suffix('.webp'), 'WEBP', lossless=True, quality=100, method=6, exact=True)
    old = path.with_suffix('.png')
    if old.exists():
        old.unlink()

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
    save_icon(square, folder / 'ic_launcher.png')
    mask = Image.new('L', (px, px), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, px-1, px-1), fill=255)
    rounded = Image.new('RGBA', (px, px), (0,0,0,0))
    rounded.paste(square, (0,0), mask)
    save_icon(rounded, folder / 'ic_launcher_round.png')
    fg_size = int(px * 108 / 48)
    save_icon(contain(logo, fg_size, 0.78), folder / 'ic_launcher_foreground.png')

(RES / 'values').mkdir(parents=True, exist_ok=True)
(RES / 'values' / 'ic_launcher_background.xml').write_text(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#1769D2</color>\n</resources>\n', encoding='utf-8')

print('English AI Tutor launcher icons (WebP) generated from ai-tutor-logo.png')
