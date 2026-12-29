import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e

PAGES = [('teacher', '/webapp/vip?teacher=1'), ('voice', '/webapp/voice'), ('interp', '/webapp/translator')]
results = []


def check(name, ok, detail=''):
    results.append(bool(ok))
    print('✅' if ok else '❌', name, '' if ok else detail)


def main():
    e2e.serve()
    e2e.SHOTS.mkdir(parents=True, exist_ok=True)
    errors = []
    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 800}, locale='vi-VN')
        ctx.route(re.compile(r'https://generativelanguage.*'), e2e.route_google)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        e2e.pick_language(page)
        page.fill('#oName', 'Chung')
        page.evaluate("localStorage.setItem('english_coach_gemini_keys', JSON.stringify(['AIzaSyTEST_KEY_1234567890abcdef']))")
        page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        for feature, url in PAGES:
            page.evaluate('u => AppHost.openWebApp(u)', url)
            page.wait_for_timeout(4000)
            fr = page.query_selector('#waFrame').content_frame()
            box = fr.locator('[data-pro-invite]')
            check(f'[{feature}] Chưa hết giờ: không có lời mời', not box.is_visible())
            if feature == 'teacher':
                fr.evaluate("TeacherRoom.onButtons('connecting'); TeacherRoom.onButtons('live'); TeacherRoom.onButtons('ended')")
                fr.evaluate("document.getElementById('trCall') && document.getElementById('trCall').classList.remove('hide')")
            page.evaluate("f => document.getElementById('waFrame').contentWindow.postMessage({ type: 'app-pro-timeup', session: 's', feature: f }, '*')", feature)
            page.wait_for_timeout(3200)
            check(f'[{feature}] Hết giờ: không tự mở trang PRO', not page.evaluate('AppPro.paywallOpen'))
            shown = fr.evaluate("(() => { const b = document.querySelector('[data-pro-invite]'); return [b.hidden, b.textContent, b.scrollWidth <= b.clientWidth + 1]; })()")
            check(f'[{feature}] Hết giờ: có dòng mời, không tràn ngang', not shown[0] and 'PRO' in shown[1] and shown[2], str(shown))
            if box.is_visible():
                box.scroll_into_view_if_needed()
            page.screenshot(path=str(e2e.SHOTS / f'pro_invite_{feature}.png'))
            fr.evaluate("document.querySelector('[data-pro-invite] button').click()")
            page.wait_for_timeout(500)
            check(f'[{feature}] Bấm Xem gói mới mở trang PRO', page.evaluate('AppPro.paywallOpen') is True)
            page.evaluate('AppPro.closePaywall()')
            fr.evaluate("AppWebView.proInvite('')")
            check(f'[{feature}] Gọi lại thì lời mời ẩn đi', not box.is_visible())
            page.evaluate('AppHost.closeWebApp()')
            page.wait_for_timeout(600)
        check('Không có lỗi JS', not errors, '; '.join(errors[:5]))
        b.close()
    print(f'\n{sum(results)}/{len(results)} đạt')
    return 0 if all(results) else 1


if __name__ == '__main__':
    sys.exit(main())
