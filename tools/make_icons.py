"""Generate English AI Tutor launcher icons + brand logo.
Nguồn duy nhất: tools/brand/lily-tutor.png (gia sư Lily, nền trong suốt, 1254x1254).
Sinh ra:
  - src/assets/ai-tutor-logo.png  (logo màn khởi động: Lily cả người, nền sáng; CSS tự bo góc)
  - src/assets/ai-tutor-mark.png  (logo nhỏ trên app bar: chân dung Lily, nền vàng)
  - mipmap-*/ic_launcher, ic_launcher_round, ic_launcher_foreground (WebP lossless): chân dung Lily, nền vàng
  - docs/play/assets/icon_512.png (biểu tượng CH Play)
  - bot/webapp/lily_avatar.webp   (ảnh tĩnh cô Lily: icon nhỏ ở tab "Buổi học"/tiêu đề vip.html/tiêu đề WebApp; dự phòng khi bật giảm chuyển động)
  - bot/webapp/lily_idle.webp     (ảnh động CHỈ chớp mắt, miệng giữ yên: cô Lily đang nghe/đứng chờ – thẻ Trang chủ/Gia sư AI,
                                   mọi [data-ava] của phòng giáo viên, màn cuộc gọi khi giáo viên không nói)
  - bot/webapp/lily_talk.webp     (ảnh động gốc chớp mắt + mấp máy: màn cuộc gọi khi giáo viên đang nói, .tr-halo.speaking)
  lily_idle = chính các khung của lily_talk, vùng miệng thay bằng miệng khép của khung đầu (dò độ lệch đầu từng khung).
  Avatar lấy từ tools/brand/lily-bust.png (Lily chính diện, 1024x1024); ảnh động lấy từ tools/brand/lily-talk.webp
  (bản gốc "Lily_talking_loop_1024_alpha.webp": cùng khung hình, 40 khung 16 hình/giây, có chớp mắt; ~9 MB nên KHÔNG lưu
  trong repo – muốn sinh lại thì chép bản gốc vào đường dẫn trên). Thiếu bản gốc ảnh động thì giữ nguyên file đã sinh.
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
TALK_SRC = ROOT / 'tools' / 'brand' / 'lily-talk.webp'
MOUTH = (428, 462, 614, 578)     # vùng miệng trên ảnh 1024x1024 (giữ yên ở bản "đang nghe")
TRACK = (330, 415, 700, 600)     # vùng mặt để dò độ lệch đầu giữa các khung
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


def lock_mouth(frames, MOUTH=MOUTH, TRACK=TRACK):
    """Bản "đang nghe": giữ nguyên mắt/đầu của từng khung, vùng miệng lấy miệng khép của khung đầu (dịch theo độ lệch đầu).
    MOUTH/TRACK: vùng miệng / vùng mặt của nhân vật (mặc định của Lily; Thầy Leo truyền LEO_MOUTH/LEO_TRACK)."""
    import numpy as np

    def gray(im):
        g = np.asarray(im.convert('L').crop(TRACK), np.float32)
        mx0, my0, mx1, my1 = MOUTH[0] - TRACK[0], MOUTH[1] - TRACK[1], MOUTH[2] - TRACK[0], MOUTH[3] - TRACK[1]
        g[my0:my1, mx0:mx1] = g.mean()      # bỏ miệng khỏi phép dò để môi cử động không làm lệch kết quả
        return g - g.mean()

    ref = frames[0]
    A = np.fft.fft2(gray(ref))
    mask = Image.new('L', ref.size, 0)
    ImageDraw.Draw(mask).ellipse(MOUTH, fill=255)
    mask = mask.filter(ImageFilter.GaussianBlur(7))
    out = []
    for f in frames:
        R = A * np.conj(np.fft.fft2(gray(f)))
        r = np.fft.ifft2(R / (np.abs(R) + 1e-6)).real
        y, x = np.unravel_index(np.argmax(r), r.shape)
        y = y - r.shape[0] if y > r.shape[0] // 2 else y
        x = x - r.shape[1] if x > r.shape[1] // 2 else x
        moved = Image.new('RGBA', f.size, (0, 0, 0, 0)); moved.paste(ref, (-int(x), -int(y)))
        m = Image.new('L', f.size, 0); m.paste(mask, (-int(x), -int(y)))
        g = f.copy(); g.paste(moved, (0, 0), m); g.putalpha(f.split()[3])
        out.append(g)
    return out


def play_icon(size=512):
    """Biểu tượng CH Play: ô vuông đầy (CH Play tự bo góc)."""
    return render(size, PORTRAIT, YELLOW)


# ---- Thầy Leo (07/12/2026 – đợt 18): giáo viên nam người học chọn được ở Gặp giáo viên ----
# Nguồn (giống cặp lily-bust.png / lily-talk.webp của cô Lily):
#   tools/brand/leo-bust.png  – Thầy Leo chính diện, 1024x1024 nền trong suốt (07/12/2026 đợt 19, có trong repo) → ảnh tĩnh leo_avatar.webp
#   tools/brand/leo-talk.webp – bản gốc "Leo_talking_loop_1024_alpha.webp": 1024x1024 nền trong suốt, 40 khung, có chớp mắt;
#                               ~6 MB nên KHÔNG lưu trong repo giống ảnh gốc của Lily – muốn sinh lại ảnh động thì chép vào đường dẫn này.
# Sinh: bot/webapp/leo_avatar.webp (tĩnh – từ leo-bust.png; thiếu file này thì lấy khung đầu của leo-talk.webp, miệng khép),
#       leo_idle.webp (chỉ chớp mắt), leo_talk.webp (chớp mắt + mấp máy) – hai ảnh động cần leo-talk.webp, thiếu thì giữ nguyên file đã sinh.
# Nền xanh ngọc nhạt (Lily nền vàng) để người học phân biệt ngay hai giáo viên.
LEO_BUST = ROOT / 'tools' / 'brand' / 'leo-bust.png'
LEO_TALK_SRC = ROOT / 'tools' / 'brand' / 'leo-talk.webp'
LEO_MOUTH = (440, 470, 600, 560)
LEO_TRACK = (330, 330, 700, 600)
LEO_VIEW = (512, 440, 800)
MINT = {'top': (196, 242, 230), 'bottom': (78, 201, 174), 'glow': (240, 255, 250), 'shadow': (0, 96, 84)}


def make_teacher_anim(prefix, src_path, pal, view, mouth, track, still_from_first=False):
    """Ảnh động 440px (avatar tròn 152px ở màn cuộc gọi vẫn nét): <prefix>_talk / <prefix>_idle (+ <prefix>_avatar nếu still_from_first)."""
    anim = Image.open(src_path)
    raw, durs = [], []
    for i in range(getattr(anim, 'n_frames', 1)):
        anim.seek(i)
        durs.append(anim.info.get('duration') or 63)
        raw.append(anim.convert('RGBA').copy())
    idle = lock_mouth(raw, mouth, track)
    out = ROOT / 'bot' / 'webapp'
    if still_from_first:
        render(440, view, pal, src=idle[0]).convert('RGB').save(out / f'{prefix}_avatar.webp', 'WEBP', quality=90, method=6)
    for name, seq in ((f'{prefix}_talk.webp', raw), (f'{prefix}_idle.webp', idle)):
        frames = [render(440, view, pal, src=f).convert('RGB') for f in seq]
        frames[0].save(out / name, 'WEBP', save_all=True, append_images=frames[1:], duration=durs, loop=0, quality=75, method=6)


def make_leo():
    out = ROOT / 'bot' / 'webapp'
    if LEO_BUST.exists():
        bust = Image.open(LEO_BUST).convert('RGBA')
        render(440, LEO_VIEW, MINT, src=bust).convert('RGB').save(out / 'leo_avatar.webp', 'WEBP', quality=90, method=6)
        print('Thầy Leo: bot/webapp/leo_avatar.webp (từ', LEO_BUST.relative_to(ROOT), ')')
    else:
        print('thiếu', LEO_BUST.relative_to(ROOT), '→ ảnh tĩnh lấy từ khung đầu của ảnh động (nếu có)')
    if LEO_TALK_SRC.exists():
        make_teacher_anim('leo', LEO_TALK_SRC, MINT, LEO_VIEW, LEO_MOUTH, LEO_TRACK, still_from_first=not LEO_BUST.exists())
        print('Thầy Leo: bot/webapp/leo_idle.webp, leo_talk.webp')
    else:
        print('bỏ qua leo_idle.webp / leo_talk.webp (thiếu', LEO_TALK_SRC.relative_to(ROOT), ')')


if __name__ == '__main__':
    import sys
    if sys.argv[1:] == ['leo']:          # python3 tools/make_icons.py leo → chỉ sinh ảnh Thầy Leo
        make_leo()
        sys.exit(0)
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
    if TALK_SRC.exists():
        anim = Image.open(TALK_SRC)
        raw, durs = [], []
        for i in range(getattr(anim, 'n_frames', 1)):
            anim.seek(i)
            durs.append(anim.info.get('duration') or 63)
            raw.append(anim.convert('RGBA').copy())
        for name, seq in (('lily_talk.webp', raw), ('lily_idle.webp', lock_mouth(raw))):
            frames = [render(440, AVATAR_VIEW, YELLOW, src=f).convert('RGB') for f in seq]
            frames[0].save(ROOT / 'bot' / 'webapp' / name, 'WEBP', save_all=True, append_images=frames[1:],
                           duration=durs, loop=0, quality=75, method=6)
    else:
        print('bỏ qua lily_talk.webp / lily_idle.webp (thiếu', TALK_SRC.relative_to(ROOT), ')')
    make_leo()

    print('English AI Tutor icons generated from tools/brand/lily-tutor.png')
