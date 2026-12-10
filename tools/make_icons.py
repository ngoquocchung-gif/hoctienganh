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
MOUTH = (428, 462, 614, 578)
TRACK = (330, 415, 700, 600)
AVATAR_VIEW = (512, 440, 800)
SIZES = {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}

YELLOW = {'top': (255, 220, 102), 'bottom': (255, 170, 28), 'glow': (255, 247, 214), 'shadow': (176, 88, 0)}
LIGHT = {'top': (255, 255, 255), 'bottom': (196, 221, 255), 'glow': (255, 255, 255), 'shadow': (20, 60, 150)}
YELLOW_HEX = '#FFC23D'

PORTRAIT = (520, 390, 920)
FULL = (634, 575, 1170)

character = Image.open(SOURCE).convert('RGBA')


def background(size, pal):
    im = Image.new('RGBA', (size, size))
    d = ImageDraw.Draw(im)
    for y in range(size):
        t = y / max(1, size - 1)
        d.line([(0, y), (size, y)], fill=tuple(int(pal['top'][i] + (pal['bottom'][i] - pal['top'][i]) * t) for i in range(3)) + (255,))
    glow = Image.new('L', (size, size), 0)
    r = size * 0.42
    cx, cy = size * 0.52, size * 0.40
    ImageDraw.Draw(glow).ellipse((cx - r, cy - r, cx + r, cy + r), fill=80)
    glow = glow.filter(ImageFilter.GaussianBlur(size * 0.12))
    im.paste(Image.new('RGBA', (size, size), pal['glow'] + (255,)), (0, 0), glow)
    return im


def render(size, view, pal, margin=1.0, src=None):
    src = character if src is None else src
    cx, cy, side = view
    side *= margin
    k = size / side
    out = background(size, pal)
    ch = src.resize((max(1, round(src.width * k)), max(1, round(src.height * k))), Image.Resampling.LANCZOS)
    pos = (round(size / 2 - cx * k), round(size / 2 - cy * k))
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
    im.save(path.with_suffix('.webp'), 'WEBP', lossless=True, quality=100, method=6, exact=True)
    old = path.with_suffix('.png')
    if old.exists():
        old.unlink()


def lock_mouth(frames, MOUTH=MOUTH, TRACK=TRACK):
    import numpy as np

    def gray(im):
        g = np.asarray(im.convert('L').crop(TRACK), np.float32)
        mx0, my0, mx1, my1 = MOUTH[0] - TRACK[0], MOUTH[1] - TRACK[1], MOUTH[2] - TRACK[0], MOUTH[3] - TRACK[1]
        g[my0:my1, mx0:mx1] = g.mean()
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
    return render(size, PORTRAIT, YELLOW)


LEO_BUST = ROOT / 'tools' / 'brand' / 'leo-bust.png'
LEO_TALK_SRC = ROOT / 'tools' / 'brand' / 'leo-talk.webp'
LEO_MOUTH = (440, 470, 600, 560)
LEO_TRACK = (330, 330, 700, 600)
LEO_VIEW = (512, 440, 800)
MINT = {'top': (196, 242, 230), 'bottom': (78, 201, 174), 'glow': (240, 255, 250), 'shadow': (0, 96, 84)}


def make_teacher_anim(prefix, src_path, pal, view, mouth, track, still_from_first=False):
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
    if sys.argv[1:] == ['leo']:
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
        fg = int(px * 108 / 48)
        save_icon(render(fg, PORTRAIT, YELLOW, 108 / 72), folder / 'ic_launcher_foreground.png')

    (RES / 'values').mkdir(parents=True, exist_ok=True)
    (RES / 'values' / 'ic_launcher_background.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">'
        + YELLOW_HEX + '</color>\n</resources>\n', encoding='utf-8')

    PLAY_ICON.parent.mkdir(parents=True, exist_ok=True)
    play_icon().convert('RGB').save(PLAY_ICON, optimize=True)

    bust = Image.open(BUST).convert('RGBA')
    render(440, AVATAR_VIEW, YELLOW, src=bust).convert('RGB').save(AVATAR, 'WEBP', quality=90, method=6)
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
