import re
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e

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
        for scheme in ('light', 'dark'):
            ctx = b.new_context(viewport={'width': 360, 'height': 780}, color_scheme=scheme, locale='vi-VN')
            ctx.route(re.compile(r'https://generativelanguage.*'), e2e.route_google)
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
            page.wait_for_selector('#boot', state='hidden', timeout=120000)
            e2e.pick_language(page)
            page.fill('#oName', 'Chung')
            page.evaluate("localStorage.setItem('english_coach_gemini_keys', JSON.stringify(['AIzaSyTEST_KEY_1234567890abcdef']))")
            page.click('#oGo')
            page.wait_for_selector('#todayCard:not([hidden]) .td-go', timeout=60000)
            links = page.locator('#todayCard .td-row').count()
            text = page.inner_text('#todayCard')
            check(f'[{scheme}] Trang chủ có thẻ Bài hôm nay với nhiều loại bài', links >= 3 and 'Bài hôm nay' in text and 'từ mới' in text and 'Ngữ pháp' in text and ('Lily' in text or 'Luyện nói' in text), text)
            check(f'[{scheme}] Có nút Bắt đầu lớn', page.locator('#todayCard .td-go').bounding_box()['height'] >= 48 and 'Bắt đầu' in page.inner_text('#todayCard .td-go'))
            over = page.evaluate("document.querySelector('#todayCard').scrollWidth - document.querySelector('#todayCard').clientWidth")
            check(f'[{scheme}] Không tràn ngang ở 360 px', over <= 1, str(over))
            page.screenshot(path=str(e2e.SHOTS / f'today_{scheme}_1.png'))
            row = page.locator('#todayCard .td-row', has_text='Ngữ pháp').first
            row.click()
            page.wait_for_timeout(3500)
            check(f'[{scheme}] Bấm dòng Ngữ pháp mở thẳng Ngữ pháp', 'grammar' in page.evaluate("document.getElementById('waFrame').src"))
            page.evaluate("AppHost.closeWebApp()")
            page.wait_for_timeout(1500)
            check(f'[{scheme}] Đóng bài về lại Trang chủ, thẻ vẫn còn', page.locator('#todayCard .td-go').is_visible())
            n = page.locator('#todayCard .td-row').count()
            for i in range(n):
                page.click('#todayCard [data-lp=plan]')
                page.wait_for_selector('#sheetCard .lp-task [data-lpt=menu]', timeout=30000)
                page.locator('#sheetCard [data-lpt=menu]').first.click()
                page.locator('#sheetCard button', has_text='Đã làm xong').click()
                page.wait_for_selector('#sheetCard #lpClose', timeout=30000)
                page.wait_for_timeout(700)
                page.click('#sheetCard #lpClose')
                page.wait_for_timeout(700)
                if i == 0:
                    check(f'[{scheme}] Xong một việc: có dấu ✓, nút đổi thành Học tiếp', page.locator('#todayCard .td-row.ok').count() == 1 and 'Học tiếp' in page.inner_text('#todayCard .td-go'))
                    page.screenshot(path=str(e2e.SHOTS / f'today_{scheme}_2.png'))
            done = page.inner_text('#todayCard')
            check(f'[{scheme}] Xong hết: chúc mừng, không còn nút ép học', 'Xong bài hôm nay' in done and page.locator('#todayCard .td-go').count() == 0, done)
            page.screenshot(path=str(e2e.SHOTS / f'today_{scheme}_3.png'))
            ctx.close()
        b.close()
    check('Không có lỗi JS', not errors, '; '.join(errors[:4]))
    print(f'\n{sum(results)}/{len(results)} đạt')
    return 0 if all(results) else 1


if __name__ == '__main__':
    sys.exit(main())
