"""Generate English AI Tutor launcher icons + brand logo.
Nguồn duy nhất: tools/brand/lily-tutor.png (gia sư Lily, nền trong suốt, 1254x1254).
Sinh ra:
  - src/assets/ai-tutor-logo.png  (logo màn khởi động: Lily cả người, nền sáng; CSS tự bo góc)
  - src/assets/ai-tutor-mark.png  (logo nhỏ trên app bar: chân dung Lily, nền vàng)
  - mipmap-*/ic_launcher, ic_launcher_round, ic_launcher_foreground (WebP lossless): chân dung Lily, nền vàng
  - docs/play/assets/icon_512.png (biểu tượng CH Play)
  - bot/webapp/lily_avatar.webp   (ảnh đại diện tĩnh cô Lily: avatar nhỏ trong vip.html, tiêu đề WebApp, thẻ giáo viên ở Trang chủ/Gia sư AI)
  - bot/webapp/lily_talk.webp     (ảnh động miệng mấp máy: màn hình cuộc gọi khi giáo viên đang nói, .tr-halo.speaking)
  Avatar lấy từ tools/brand/lily-bust.png (Lily chính diện, 1024x1024); ảnh động lấy từ tools/brand/lily-talk.webp
  (bản gốc cùng khung hình, 30 khung ~12 hình/giây). Thiếu bản gốc ảnh động thì giữ nguyên file đã sinh.
Icon chỉ dùng phần đầu: ở cỡ 48dp, hình cả người (sách, bảng tên) chỉ còn là đám chi tiết; khuôn mặt to mới dễ nhận ra.
GĐ10: icon ghi dạng WebP lossless (giữ nguyên tên resource, xóa .png cùng tên để không trùng resource);
màn khởi động dùng core-splashscreen (styles.xml: windowSplashScreenBackground = @color/splash_background,
windowSplashScreenAnimatedIcon = @mipmap/ic_launcher_foreground) nên foreground để nền đặc (vàng) cho splash đẹp.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / 'android' / 'app' / 'src' / 'main' / 'res'
SOURCE = ROOT / 'tools' / 'brand' / 'lily-tutor.png'
ASSETS = ROOT / 'src' / 'assets'
PLAY_ICON = ROOT / 'docs' / 'play' / 'assets' / 'icon_512.png'
AVATAR = ROOT / 'bot' / 'webapp' / 'lily_avatar.webp'
BUST = ROOT / 'tools' / 'brand' / 'lily-bust.png'
ANIMS = {'lily_talk.webp': ROOT / 'tools' / 'brand' / 'lily-talk.webp'}
AVATAR_VIEW = (512, 440, 800)   # khung chân dung trên ảnh 1024x1024 (lily-bust.png / lily-talk.webp cùng khung)
SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

# Bảng màu: vàng (icon) và trắng -> xanh nhạt (logo lớn). Hợp với áo xanh + bảng tên vàng của Lily.
YELLOW = {'top': (255, 220, 102), 'bottom': (255, 170, 28), 'glow': (255, 247, 214), 'shadow': (176, 88, 0)}
LIGHT = {'top': (255, 255, 255), 'bottom': (196, 221, 255), 'glow': (255, 255, 255), 'shadow': (20, 60, 150)}
YELLOW_HEX = '#FFC23D'

# Khung nhìn trên ảnh nguồn (toạ độ px của ảnh 1254x1254): tâm (cx, cy) và cạnh `side`.
PORTRAIT = (520, 390, 920)    # đầu + tai nghe + ngón cái lấp đầy khung, bảng tên nằm ngoài khung
FULL = (634, 575, 1170)       # cả người, đỉnh tóc sát mép trên, ít khoảng trống

character = Image.open(SOURCE).convert('RGBA')


def background(size, pal):
    im = Image.new('RGBA', (size, size))
    d = ImageDraw.Draw(im)
    for y in range(size):
        t = y / max(1, size - 1)
        d.line([(0, y), (size, y)], fill=tuple(int(pal['top'][i] + (pal['bottom'][i] - pal['top'][i]) * t) for i in range(3)) + (255,))
    # Quầng sáng mềm phía sau đầu
    glow = Image.new('L', (size, size), 0)
    r = size * 0.42
    cx, cy = size * 0.52, size * 0.40
    ImageDraw.Draw(glow).ellipse((cx - r, cy - r, cx + r, cy + r), fill=80)
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.12))
    im.paste(Image.new('RGBA', (size, size), pal['glow'] + (255,)), (0, 0), glow)
    return im


def render(size, view, pal, margin=1.0, src=None):
    """Vẽ Lily theo khung nhìn `view` lên nền `pal`. margin > 1 = khung rộng hơn (vd. canvas 108dp của adaptive icon).
    `src`: ảnh RGBA khác (mặc định ảnh nguồn icon) – dùng cho từng khung hình của ảnh động."""
    src = character if src is None else src
    cx, cy, side = view
    side *= margin
    k = size / side
    out = background(size, pal)
    ch = src.resize((max(1, round(src.width * k)), max(1, round(src.height * k))), Image.Resampling.LANCZOS)
    pos = (round(size / 2 - cx * k), round(size / 2 - cy * k))
    # Bóng đổ mềm để nhân vật tách khỏi nền
    sh = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    a = Image.new('L', (size, size), 0)
    off = round(size * 0.012)
    a.paste(ch.split()[3], (pos[0], pos[1] + off))
    a = a.filter(ImageFilter.GaussianBlur(max(1, size * 0.018))).point(lambda v: int(v * 0.32))
    sh.paste(Image.new('RGBA', (size, size), pal['shadow'] + (255,)), (0, 0), a)
    out.alpha_composite(sh)
    out.alpha_composite(ch, pos)
    return out


def circle(im):
    s = im.width
    big = s * 4
    m = Image.new('L', (big, big), 0)
    ImageDraw.Draw(m).ellipse((0, 0, big - 1, big - 1), fill=255)
    out = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    out.paste(im, (0, 0), m.resize((s, s), Image.Resampling.LANCZOS))
    return out


def rounded(im, ratio):
    s = im.width
    big = s * 4
    m = Image.new('L', (big, big), 0)
    ImageDraw.Draw(m).rounded_rectangle((0, 0, big - 1, big - 1), int(big * ratio), fill=255)
    out = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    out.paste(im, (0, 0), m.resize((s, s), Image.Resampling.LANCZOS))
    return out


def save_icon(im, path):
    """WebP lossless (exact: giữ cả điểm ảnh trong suốt) — Android minSdk 24 hỗ trợ; xóa bản .png cũ cùng tên."""
    im.save(path.with_suffix('.webp'), 'WEBP', lossless=True, quality=100, method=6, exact=True)
    old = path.with_suffix('.png')
    if old.exists():
        old.unlink()


def play_icon(size=512):
    """Biểu tượng CH Play: ô vuông đầy (CH Play tự bo góc)."""
    return render(size, PORTRAIT, YELLOW)


if __name__ == '__main__':
    ASSETS.mkdir(parents=True, exist_ok=True)
    render(576, FULL, LIGHT).convert('RGB').save(ASSETS / 'ai-tutor-logo.png', optimize=True)
    render(136, PORTRAIT, YELLOW).convert('RGB').save(ASSETS / 'ai-tutor-mark.png', optimize=True)

    for dpi, px in SIZES.items():
        folder = RES / f'mipmap-{dpi}'
        folder.mkdir(parents=True, exist_ok=True)
        save_icon(rounded(render(px, PORTRAIT, YELLOW), 0.22), folder / 'ic_launcher.png')
        save_icon(circle(render(px, PORTRAIT, YELLOW)), folder / 'ic_launcher_round.png')
        # Adaptive icon: canvas 108dp, vùng hiển thị ~72dp => khung nhìn rộng gấp 108/72.
        fg = int(px * 108 / 48)
        save_icon(render(fg, PORTRAIT, YELLOW, 108 / 72), folder / 'ic_launcher_foreground.png')

    (RES / 'values').mkdir(parents=True, exist_ok=True)
    (RES / 'values' / 'ic_launcher_background.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">'
        + YELLOW_HEX + '</color>\n</resources>\n', encoding='utf-8')

    PLAY_ICON.parent.mkdir(parents=True, exist_ok=True)
    play_icon().convert('RGB').save(PLAY_ICON, optimize=True)

    # Ảnh đại diện cô Lily (vuông, nền vàng như icon; CSS tự cắt tròn)
    bust = Image.open(BUST).convert('RGBA')
    render(440, AVATAR_VIEW, YELLOW, src=bust).convert('RGB').save(AVATAR, 'WEBP', quality=90, method=6)
    # Ảnh động 440px (đủ nét cho vòng tròn 152px của màn hình cuộc gọi), giữ nhịp khung của bản gốc
    for name, path in ANIMS.items():
        if not path.exists():
            print('bỏ qua', name, '(thiếu', path.relative_to(ROOT), ')')
            continue
        anim = Image.open(path)
        frames, durs = [], []
        for i in range(getattr(anim, 'n_frames', 1)):
            anim.seek(i)
            durs.append(anim.info.get('duration') or 83)
            frames.append(render(440, AVATAR_VIEW, YELLOW, src=anim.convert('RGBA')).convert('RGB'))
        frames[0].save(ROOT / 'bot' / 'webapp' / name, 'WEBP', save_all=True, append_images=frames[1:],
                       duration=durs, loop=0, quality=75, method=6)
    print('English AI Tutor icons generated from tools/brand/lily-tutor.png')
