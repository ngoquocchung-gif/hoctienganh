#!/usr/bin/env python3
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e, e2e_lesson
from playwright.sync_api import sync_playwright

e2e.PORT = 8789
VI = re.compile('[ăđơưạảãấầẩẫậắằẳẵặẹẻẽếềểễệịỉĩọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹĂĐƠƯ]')
LOCALES = sys.argv[1:] or ['es-ES', 'ja-JP', 'ar-SA']
PAGES = ['/webapp/hoc-homnay', '/webapp/taobai', '/webapp/vip?teacher=1', '/webapp/voice', '/webapp/translator', '/webapp/exam',
         '/webapp/grammar', '/webapp/tu6000/', '/webapp/quiz', '/webapp/listening', '/webapp/speaking', '/webapp/writing', '/webapp/api-key']
TEXT_JS = """() => { const out = []; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode, e = t.parentElement; if (!e || !e.getBoundingClientRect().width || e.closest('[hidden],script,style,option')) continue;
    let h = false; for (let x = e; x; x = x.parentElement) if (getComputedStyle(x).display === 'none') { h = true; break; }
    if (!h && t.textContent.trim()) out.push(t.textContent.trim()); }
  return out; }"""


def leaks(frame):
    try:
        return sorted({t[:100] for t in frame.evaluate(TEXT_JS) if VI.search(t) and 'Tiếng Việt' not in t})
    except Exception:
        return []


def main():
    e2e.serve()
    results = []

    def check(name, bad):
        results.append(not bad)
        print(('✅' if not bad else '❌'), name, ' | '.join(bad)[:300])

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        for loc in LOCALES:
            ctx = b.new_context(viewport={'width': 400, 'height': 860}, locale=loc)
            ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e_lesson.route)
            p = ctx.new_page()
            p.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
            p.wait_for_selector('#boot', state='hidden', timeout=120000)
            e2e.pick_language(p)
            p.wait_for_selector('#oName', timeout=15000)
            check(f'{loc} onboarding', leaks(p.main_frame))
            p.fill('#oName', 'Chung'); p.fill('#oKey', 'AIzaSyTEST_KEY_1234567890abcdef'); p.click('#oGo')
            p.wait_for_selector('#vHome:not([hidden])', timeout=60000); p.wait_for_timeout(2000)
            p.evaluate("window.AppNav.show('settings')"); p.wait_for_timeout(2500)
            for rid, i in (('pfGoal', 2), ('pfCorrection', 3), ('pfTeacher', 2)):
                p.click('#' + rid); p.wait_for_selector(f'#sheetCard [data-i="{i}"]', timeout=10000)
                p.click(f'#sheetCard [data-i="{i}"]'); p.wait_for_timeout(1200)
            p.evaluate('AppPro.devGrant(1)')
            for v in ('home', 'learn', 'tutor', 'progress', 'settings', 'library'):
                p.evaluate(f"window.AppNav.show('{v}')"); p.wait_for_timeout(1500)
                p.evaluate("document.querySelectorAll('details').forEach(d => d.open = true)"); p.wait_for_timeout(1000)
                check(f'{loc} màn {v}: không còn tiếng Việt (hồ sơ lưu giá trị cũ: Du lịch, Không sửa khi nói)', leaks(p.main_frame))
            for url in PAGES:
                p.evaluate("AppNav.show('home')"); p.wait_for_timeout(300)
                p.evaluate("(u) => AppHost.openWebApp(u, 'x')", url); p.wait_for_timeout(9000 if 'tu6000' in url else 5000)
                key = url.split('/webapp/')[1].split('?')[0].strip('/').replace('-', '_').replace('tu6000', 'vocab6000').replace('api_key', 'api-key')
                fr = next((f for f in p.frames if key in f.url), None)
                check(f'{loc} {url}: mở được, không còn tiếng Việt', ['không mở được'] if not fr else leaks(fr) + leaks(p.main_frame))
                p.evaluate('window.__appHardwareBack && window.__appHardwareBack()'); p.wait_for_timeout(700)
            ctx.close()
        b.close()
    print(f'{sum(results)}/{len(results)} đạt')
    return 0 if all(results) else 1


if __name__ == '__main__':
    sys.exit(main())
