#!/usr/bin/env python3
"""Tạo hình ảnh cho trang CH Play: biểu tượng 512×512, ảnh nổi bật 1024×500 và ảnh chụp màn hình điện thoại 1080×1920 có chú thích.
Chạy sau `python3 tools/build.py bot`:  python3 tools/make_store_assets.py  → docs/play/assets/
"""
import sys, re, glob
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_icons, e2e, e2e_lesson

OUT = Path(__file__).resolve().parent.parent / 'docs' / 'play' / 'assets'
OUT.mkdir(parents=True, exist_ok=True)
F_BOLD = (glob.glob('/usr/share/fonts/**/Inter-Bold.otf', recursive=True) or ['/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'])[0]
F_REG = (glob.glob('/usr/share/fonts/**/Inter-Medium.otf', recursive=True) or ['/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'])[0]
C1, C2 = (79, 70, 229), (124, 58, 237)


def grad(w, h, a=C1, b=C2):
    im = Image.new('RGB', (w, h)); d = ImageDraw.Draw(im)
    for x in range(w):
        t = x / max(1, w - 1)
        d.line([(x, 0), (x, h)], fill=tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3)))
    return im


def icon512():
    im = make_icons.play_icon(512)
    im.convert('RGB').save(OUT / 'icon_512.png')
    return im


def feature(icon):
    W, H = 1024, 500
    im = grad(W, H).convert('RGBA')
    ov = Image.new('RGBA', (W, H), (0, 0, 0, 0)); o = ImageDraw.Draw(ov)
    for cx, cy, r, a in ((900, 60, 220, 28), (980, 470, 160, 22), (120, 520, 200, 18)):
        o.ellipse([cx - r, cy - r, cx + r, cy + r], fill=(255, 255, 255, a))
    im.alpha_composite(ov)
    ic = icon.resize((230, 230), Image.LANCZOS)
    mask = Image.new('L', ic.size, 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, 229, 229], 52, fill=255)
    sh = Image.new('RGBA', (290, 290), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([30, 40, 260, 270], 52, fill=(0, 0, 0, 90))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)), (40, 105))
    im.paste(ic, (70, 135), mask)
    d = ImageDraw.Draw(im)
    d.text((340, 120), 'English AI Tutor', font=ImageFont.truetype(F_BOLD, 64), fill='white')
    d.text((342, 205), 'Gia sư tiếng Anh AI cho người Việt', font=ImageFont.truetype(F_REG, 34), fill=(235, 233, 255))
    ch = Image.new('RGBA', (W, H), (0, 0, 0, 0)); c = ImageDraw.Draw(ch)
    x, y = 342, 275; f = ImageFont.truetype(F_REG, 22); pos = []
    for t in ('6.000 từ Mindmap', 'Luyện nói Live', 'Bài học mỗi ngày'):
        w = c.textlength(t, font=f) + 30
        c.rounded_rectangle([x, y, x + w, y + 50], 25, fill=(255, 255, 255, 46), outline=(255, 255, 255, 140), width=2)
        pos.append((x + 15, y + 12, t)); x += w + 10
    im.alpha_composite(ch); d = ImageDraw.Draw(im)
    for tx, ty, t in pos:
        d.text((tx, ty), t, font=f, fill='white')
    im.convert('RGB').save(OUT / 'feature_1024x500.png')


def frame(shot_path, title, sub, idx):
    W, H = 1080, 1920
    im = grad(W, H).convert('RGBA'); d = ImageDraw.Draw(im)
    d.text((W / 2, 120), title, font=ImageFont.truetype(F_BOLD, 66), fill='white', anchor='mm')
    d.text((W / 2, 205), sub, font=ImageFont.truetype(F_REG, 38), fill=(235, 233, 255), anchor='mm')
    sc = Image.open(shot_path).convert('RGB')
    tw = 900; th = int(sc.height * tw / sc.width)
    sc = sc.resize((tw, th), Image.LANCZOS)
    top = 290; vis = min(th, H - top + 40)
    sc = sc.crop((0, 0, tw, vis))
    sh = Image.new('RGBA', (tw + 80, vis + 80), (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle([40, 50, tw + 40, vis + 60], 48, fill=(0, 0, 0, 110))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(22)), ((W - tw) // 2 - 40, top - 40))
    mask = Image.new('L', (tw, vis), 0); ImageDraw.Draw(mask).rounded_rectangle([0, 0, tw - 1, vis + 60], 44, fill=255)
    im.paste(sc, ((W - tw) // 2, top), mask)
    im.convert('RGB').save(OUT / f'screenshot_{idx}.png')


def shots():
    from playwright.sync_api import sync_playwright
    e2e.PORT = 8774; e2e.serve()
    raw = OUT / 'raw'; raw.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 400, 'height': 780}, device_scale_factor=2.7, color_scheme='light')
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e_lesson.route)
        p = ctx.new_page()
        p.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        p.wait_for_selector('#boot', state='hidden', timeout=120000)
        p.fill('#oName', 'Minh'); p.fill('#oKey', 'AIzaSyTEST_KEY_1234567890abcdef'); p.click('#oGo')
        p.wait_for_selector('#vHome:not([hidden])', timeout=60000); p.wait_for_timeout(2500)
        p.screenshot(path=str(raw / '1_home.png'))
        fr = e2e_lesson.create_lesson(p)
        fr.evaluate("document.querySelector('.lesson.show')&&document.querySelector('.lesson.show').scrollIntoView()"); p.wait_for_timeout(500)
        p.screenshot(path=str(raw / '2_lesson.png'))
        p.click('#waClose'); p.wait_for_timeout(800)
        p.evaluate("(u)=>window.AppHost.openWebApp(u)", '/webapp/tu6000/'); p.wait_for_timeout(6000)
        f6 = next(f for f in p.frames if 'vocab6000' in f.url)
        f6.evaluate("localStorage.setItem('v6_method_seen','1');location.hash='#/topics'"); p.wait_for_timeout(300)
        f6.evaluate("location.hash='#/dashboard'"); p.wait_for_timeout(1500)
        p.screenshot(path=str(raw / '3_v6home.png'))
        f6.evaluate("location.hash='#/mindmap'"); p.wait_for_timeout(3500)
        p.screenshot(path=str(raw / '4_mindmap.png'))
        f6.evaluate("location.hash='#/learn'"); p.wait_for_timeout(2500)
        p.screenshot(path=str(raw / '5_learn.png'))
        f6.evaluate("location.hash='#/method'"); p.wait_for_timeout(1500)
        f6.evaluate("window.scrollTo(0,640)"); p.wait_for_timeout(400)
        p.screenshot(path=str(raw / '6_method.png'))
        b.close()
    caps = [('1_home', 'Gia sư tiếng Anh AI', 'Học, luyện nói, ôn từ — ngay trên điện thoại'),
            ('2_lesson', 'Bài học mới mỗi ngày', 'Từ vựng, hội thoại, audio giọng chuẩn'),
            ('3_v6home', 'Lộ trình 6.000 từ', '20 từ mỗi ngày, A1 → C1, 300 ngày'),
            ('4_mindmap', 'Học bằng Mindmap', '30 chủ đề · 305 nhánh · nhớ theo nhóm'),
            ('5_learn', 'Ôn đúng lúc sắp quên', 'Lặp lại ngắt quãng, tự nhớ lại'),
            ('6_method', 'Học khoa học, nhớ lâu', 'Phương pháp rõ ràng, dễ theo')]
    for i, (k, t, s) in enumerate(caps, 1):
        frame(raw / f'{k}.png', t, s, i)


if __name__ == '__main__':
    ic = icon512(); feature(ic)
    if '--no-shots' not in sys.argv:
        shots()
    print('written to', OUT, sorted(p.name for p in OUT.glob('*.png')))
