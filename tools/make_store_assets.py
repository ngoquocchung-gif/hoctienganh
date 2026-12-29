#!/usr/bin/env python3
import base64, json, os, re, sys, tempfile
from pathlib import Path
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parent))
import make_icons, e2e, e2e_lesson

OUT = Path(__file__).resolve().parent.parent / 'docs' / 'play' / 'assets'
TZ = {'vi-VN': 'Asia/Ho_Chi_Minh'}
FONTS = {'ja-JP': 'Noto Sans CJK JP', 'ko-KR': 'Noto Sans CJK KR', 'zh-CN': 'Noto Sans CJK SC', 'zh-TW': 'Noto Sans CJK TC',
         'th': 'Noto Sans Thai', 'ar': 'Noto Sans Arabic', 'hi-IN': 'Noto Sans Devanagari'}
SCREENS = ('0_call', '1_home', '2_teacher', '3_v6home', '4_learn', '5_speaking', '6_grammar')
CALL = """() => {
  const now = Date.now.bind(Date); let ahead = 0; Date.now = () => now() + ahead;
  const topic = TEACHER_TOPICS.topics.find((t) => t.id === 'weekend');
  teacherLive = { active: false, mouth: () => null };
  TeacherRoom.onButtons('connecting'); TeacherRoom.onButtons('live'); ahead = 83000;
  document.getElementById('trCallTopic').textContent = topic.i + ' ' + topic.vi;
  TeacherRoom.onSubtitle('Last weekend I go to the beach with my family.', 'Nice! We say: I went to the beach. What did you do there?');
  TeacherRoom.onSpeaking(true); TeacherRoom.onSpeaking(false);
}"""
TEXT = json.loads((Path(__file__).resolve().parent / 'store_captions.json').read_text(encoding='utf-8'))

CSS = """*{box-sizing:border-box;margin:0}html{overflow:hidden}body{overflow:clip;color:#fff;font-family:Inter,'%s','Noto Sans',sans-serif;
background:linear-gradient(90deg,#4F46E5,#7C3AED)}"""
FRAME = """<!doctype html><html lang="%(lang)s" dir="%(dir)s"><style>%(css)s
body{width:1080px;height:1920px;position:relative;text-align:center}
.cap{position:absolute;inset:0 60px auto;height:290px;display:flex;flex-direction:column;justify-content:center;gap:14px}
h1{font-weight:700;font-size:66px;line-height:1.2;white-space:nowrap}p{font-weight:500;font-size:38px;line-height:1.35;color:#EBE9FF;white-space:nowrap}
h1 span,p span{display:inline-block}
.sc{position:absolute;left:99px;top:290px;width:882px;height:1700px;border-radius:44px;overflow:hidden;box-shadow:0 14px 50px rgba(0,0,0,.42)}
.sc img{width:100%%;display:block}</style><div class="cap"><h1><span>%(title)s</span></h1><p><span>%(sub)s</span></p></div>
<div class="sc"><img src="%(img)s"></div></html>"""
FEATURE = """<!doctype html><html lang="%(lang)s" dir="%(dir)s"><style>%(css)s
body{width:1024px;height:500px;position:relative}
i{position:absolute;border-radius:50%%;background:rgba(255,255,255,.1)}
img{position:absolute;inset-inline-start:70px;top:135px;width:230px;height:230px;border-radius:52px;box-shadow:0 12px 34px rgba(0,0,0,.35)}
.t{position:absolute;inset-inline:340px 40px;top:0;height:500px;display:flex;flex-direction:column;justify-content:center;gap:16px}
h1{font-weight:700;font-size:88px;line-height:1.1;font-family:Inter}p{font-weight:500;font-size:34px;line-height:1.35;color:#EBE9FF;white-space:nowrap}
div.c{display:flex;gap:10px;white-space:nowrap;width:max-content;font-weight:500;font-size:22px;line-height:1.3;margin-top:10px}
.c b{font-weight:500;padding:10px 16px;border-radius:25px;background:rgba(255,255,255,.18);border:2px solid rgba(255,255,255,.55)}
p span{display:inline-block}</style>
<i style="left:680px;top:-160px;width:440px;height:440px"></i><i style="left:820px;top:310px;width:320px;height:320px;opacity:.8"></i><i style="left:-80px;top:320px;width:400px;height:400px;opacity:.7"></i>
<img src="%(img)s"><div class="t"><h1>Engmio</h1><p><span>%(tag)s</span></p><div class="c">%(chips)s</div></div></html>"""
FIT = """() => document.fonts.ready.then(() => { let ok = true;
  for (const el of document.querySelectorAll('h1,p')) { const s = el.firstElementChild; if (!s) continue; let z = parseFloat(getComputedStyle(el).fontSize);
    while (s.getBoundingClientRect().width > el.clientWidth && z > 24) { z -= 1; el.style.fontSize = z + 'px'; } if (z <= 24) ok = false; }
  const c = document.querySelector('.c'); if (c) { const max = c.parentElement.clientWidth; let z = 22; while (c.getBoundingClientRect().width > max && z > 14) { z -= .5; c.style.fontSize = z + 'px'; } if (z <= 14) ok = false; }
  return ok; })"""


def data_uri(path):
    return 'data:image/png;base64,' + base64.b64encode(Path(path).read_bytes()).decode()


def folder(loc):
    d = OUT if loc == 'vi-VN' else OUT / loc
    d.mkdir(parents=True, exist_ok=True)
    return d


def reply(t):
    def handle(rt):
        try:
            txt = '\n'.join(x.get('text', '') for x in rt.request.post_data_json['contents'][0]['parts'])
        except Exception:
            txt = ''
        m = re.search(r'^Items:\n(\[.*\])$', txt, re.M)
        if not m:
            return e2e_lesson.route(rt)
        out = []
        for it in json.loads(m.group(1)):
            if it.get('word') in t.get('words', {}):
                gloss, example = t['words'][it['word']]
                out.append({'id': it['id'], 'meaning': gloss, 'other': [], 'note': '', 'example': example})
            elif str(it.get('en', '')).lower() == 'personal information':
                out.append({'i': it['i'], 'out': t['topic']})
        return rt.fulfill(status=200, content_type='application/json', body=json.dumps(e2e.text_reply({'items': out})))
    return handle


def capture(browser, loc, raw):
    ctx = browser.new_context(viewport={'width': 400, 'height': 736}, device_scale_factor=2.7, color_scheme='light', locale=loc, timezone_id=TZ.get(loc, 'UTC'))
    ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), reply(TEXT[loc]))
    p = ctx.new_page()
    p.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
    p.wait_for_selector('#boot', state='hidden', timeout=120000)
    e2e.pick_language(p)
    p.wait_for_selector('#oName', timeout=10000)
    p.fill('#oName', TEXT[loc]['name']); p.evaluate("k => localStorage.setItem('english_coach_gemini_keys', JSON.stringify([k]))", 'AIzaSyTEST_KEY_1234567890abcdef'); p.click('#oGo')
    p.wait_for_selector('#vHome:not([hidden])', timeout=60000); p.wait_for_timeout(3500)
    p.screenshot(path=str(raw / '1_home.png'))
    for url, name in (('/webapp/vip?teacher=1', '2_teacher'), ('/webapp/speaking', '5_speaking'), ('/webapp/grammar', '6_grammar')):
        p.evaluate("(u)=>window.AppHost.openWebApp(u)", url); p.wait_for_timeout(6000)
        p.screenshot(path=str(raw / f'{name}.png'))
    p.evaluate("(u)=>window.AppHost.openWebApp(u)", '/webapp/vip?teacher=1&call=1'); p.wait_for_timeout(5000)
    p.query_selector('#waFrame').content_frame().evaluate(CALL); p.wait_for_timeout(3500)
    p.screenshot(path=str(raw / '0_call.png'))
    p.evaluate("(u)=>window.AppHost.openWebApp(u)", '/webapp/tu6000/'); p.wait_for_timeout(6000)
    p.screenshot(path=str(raw / '3_v6home.png'))
    f6 = next(f for f in p.frames if 'vocab6000' in f.url)
    f6.evaluate("location.hash='#/learn'"); p.wait_for_timeout(3500)
    p.screenshot(path=str(raw / '4_learn.png'))
    ctx.close()


def compose(browser, loc, raw=None):
    t = TEXT[loc]
    base = {'lang': loc, 'dir': 'rtl' if loc == 'ar' else 'ltr', 'css': CSS % FONTS.get(loc, 'Noto Sans')}
    jobs = [('feature_1024x500.png', (1024, 500), FEATURE % {**base, 'img': data_uri(OUT / 'icon_512.png'), 'tag': t['tag'], 'chips': ''.join(f'<b>{c}</b>' for c in t['chips'])})]
    for i, k in enumerate(SCREENS if raw else (), 1):
        title, sub = t['shots'][i - 1]
        jobs.append((f'screenshot_{i}.png', (1080, 1920), FRAME % {**base, 'title': title, 'sub': sub, 'img': data_uri(raw / f'{k}.png')}))
    for name, (w, h), html in jobs:
        pg = browser.new_page(viewport={'width': w, 'height': h})
        pg.set_content(html, wait_until='load')
        if not pg.evaluate(FIT):
            print('CHỮ QUÁ DÀI', loc, name)
        out = folder(loc) / name
        pg.screenshot(path=str(out)); pg.close()
        Image.open(out).convert('RGB').save(out, optimize=True)


if __name__ == '__main__':
    from playwright.sync_api import sync_playwright
    langs = [a for a in sys.argv[1:] if not a.startswith('--')] or list(TEXT)
    OUT.mkdir(parents=True, exist_ok=True)
    make_icons.play_icon(512).convert('RGB').save(OUT / 'icon_512.png')
    if '--no-shots' not in sys.argv:
        e2e.PORT = 8774; e2e.serve()
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for loc in langs:
            with tempfile.TemporaryDirectory() as tmp:
                raw = Path(os.environ.get('STORE_RAW') or tmp) / loc
                raw.mkdir(parents=True, exist_ok=True)
                if '--no-shots' not in sys.argv and not (raw / '4_learn.png').exists():
                    capture(b, loc, raw)
                compose(b, loc, None if '--no-shots' in sys.argv else raw)
            print('xong', loc, flush=True)
        b.close()
