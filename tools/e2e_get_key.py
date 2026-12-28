import json
import re
import sys
from playwright.sync_api import sync_playwright

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import e2e

BAD = []
KEY = 'AQ.TEST_KEY_1234567890abcdefXYZ'


def check(name, ok, extra=''):
    print(('OK  ' if ok else 'LỖI ') + name, extra)
    if not ok:
        BAD.append(name)


def main():
    srv = e2e.serve()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx = browser.new_context(locale='vi-VN', viewport={'width': 360, 'height': 740})
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'models': [{'name': 'models/gemini-3.5-flash-lite', 'supportedGenerationMethods': ['generateContent']}]})))
        ctx.add_init_script("window.__clip = ''; window.__opened = []; window.open = (u) => { window.__opened.push(String(u)); return null; }; Object.defineProperty(navigator, 'clipboard', { value: { readText: async () => window.__clip } });")
        page = ctx.new_page()
        page.on('pageerror', lambda e: BAD.append(str(e)) or print('pageerror', e))

        def boot():
            page.wait_for_selector('#boot', state='hidden', timeout=120000)

        def back():
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")

        kind = lambda: page.evaluate("document.getElementById('sheet').hidden ? '' : document.getElementById('sheetCard').dataset.kind")
        saved = lambda: page.evaluate('AppKeys.saved()')
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        boot()
        e2e.pick_language(page)
        page.click('#oGo')
        page.wait_for_timeout(2500)
        page.evaluate(f"window.__clip = '{KEY}'")
        back()
        page.wait_for_timeout(2200)
        check('Chưa bấm Lấy key thì app không tự đọc key trong bộ nhớ tạm', saved() == [] and kind() == '')
        page.evaluate("window.__clip = 'xin chào'")
        page.click('#keyWarn .kb-head')
        page.wait_for_timeout(300)
        page.screenshot(path=str(e2e.SHOTS / 'get_key_banner.png'))
        page.click('#keyWarn [data-kb=studio]')
        page.wait_for_timeout(500)
        check('Một nút: mở trang Google và bảng key', kind() == 'keys' and page.evaluate('window.__opened') == ['https://aistudio.google.com/apikey'])
        page.screenshot(path=str(e2e.SHOTS / 'get_key_sheet.png'))
        back()
        page.wait_for_selector('.ks-msg.hint', timeout=8000)
        check('Quay lại mà chưa sao chép: nhắc sao chép', 'Chưa thấy chìa khóa' in page.inner_text('.ks-msg') and saved() == [])
        page.evaluate(f"window.__clip = 'key: {KEY} '")
        back()
        page.wait_for_selector('.ks-got', timeout=10000)
        check('Quay lại sau khi sao chép: tự nhận, chỉ hiện "App đã nhận được chìa khóa!"', saved() == [KEY] and 'App đã nhận được chìa khóa!' in page.inner_text('.ks-got') and page.locator('#sheetCard button').count() == 1)
        page.screenshot(path=str(e2e.SHOTS / 'get_key_done.png'))
        page.click('.ks-done-btn')
        page.wait_for_timeout(500)
        check('Xong: đóng bảng, hết hộp báo thiếu key', kind() == '' and page.is_hidden('#keyWarn'))

        page.evaluate("AppKeys.clear(); localStorage.setItem('app_key_wait', String(Date.now()))")
        page.add_init_script(f"window.__clip = '{KEY}'")
        page.reload()
        boot()
        page.wait_for_selector('.ks-got', timeout=15000)
        check('App bị Android đóng khi đang ở trang Google: mở lại vẫn tự dán', saved() == [KEY])
        browser.close()
    srv.shutdown()
    print('LỖI:' if BAD else 'Đạt tất cả', BAD or '')
    sys.exit(1 if BAD else 0)


if __name__ == '__main__':
    main()
