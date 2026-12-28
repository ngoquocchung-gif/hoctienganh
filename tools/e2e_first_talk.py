import sys
from playwright.sync_api import sync_playwright

sys.path.insert(0, __file__.rsplit('/', 1)[0])
import e2e

BAD = []


def check(name, ok, extra=''):
    print(('OK  ' if ok else 'LỖI ') + name, extra)
    if not ok:
        BAD.append(name)


def start(browser, locale, key=False, scheme='light'):
    ctx = browser.new_context(locale=locale, viewport={'width': 360, 'height': 740}, color_scheme=scheme)
    page = ctx.new_page()
    page.on('pageerror', lambda e: BAD.append(str(e)) or print('pageerror', e))
    page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
    page.wait_for_selector('#boot', state='hidden', timeout=120000)
    e2e.pick_language(page, first_talk=True)
    page.wait_for_selector('#oName', timeout=15000)
    if key:
        page.evaluate("localStorage.setItem('english_coach_gemini_keys', JSON.stringify(['AIzaSyTEST_KEY_1234567890abcdef']))")
    page.click('#oGo')
    page.wait_for_selector('.ft-opt', timeout=10000)
    return ctx, page


def fits(page):
    return page.evaluate("document.querySelector('#sheetCard').scrollWidth <= document.querySelector('#sheetCard').clientWidth")


def shot(page, name):
    page.wait_for_timeout(400)
    page.screenshot(path=str(e2e.SHOTS / f'first_talk_{name}.png'))


def main():
    srv = e2e.serve()
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        ctx, page = start(browser, 'vi-VN')
        check('Mở ngay sau màn chào', page.inner_text('.ft-msg b') == 'Hi! How are you today?')
        shot(page, 'q1')
        page.click('[data-opt="1"]')
        check('Câu sai được sửa', page.inner_text('.ft-fb b') == "I'm fine, thanks." and 'to be' in page.inner_text('.ft-fb'))
        shot(page, 'fix')
        page.click('[data-ft=next]')
        page.click('[data-opt="1"]')
        check('Câu đúng được khen', page.query_selector('.ft-fb.ok') is not None)
        page.click('[data-ft=next]')
        page.click('[data-opt="2"]')
        page.click('[data-ft=next]')
        check('Chưa có key: hướng dẫn lấy chìa khóa', bool(page.query_selector('[data-ft=video]') and page.query_selector('[data-ft=key]')) and 'chìa khóa' in page.inner_text('.ft-end') and 'một lần duy nhất' in page.inner_text('.ft-end'))
        shot(page, 'end')
        page.click('[data-ft=key]')
        check('Nút Lấy chìa khóa mở bảng key', page.get_attribute('#sheetCard', 'data-kind') == 'keys')
        page.reload()
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        page.wait_for_timeout(1500)
        check('Mở lại app không hiện lần nữa', page.query_selector('.ft') is None)
        ctx.close()

        ctx, page = start(browser, 'vi-VN')
        page.click('[data-ft=skip]')
        check('Bỏ qua về Trang chủ', page.is_hidden('#sheet') and page.is_visible('#vHome'))
        ctx.close()

        ctx, page = start(browser, 'vi-VN', key=True, scheme='dark')
        for i in range(3):
            page.click('[data-opt="0"]')
            if i == 0:
                shot(page, 'dark')
            page.click('[data-ft=next]')
        page.click('[data-ft=call]')
        page.wait_for_timeout(1500)
        check('Có key: mở Gặp giáo viên', 'vip.html' in (page.get_attribute('#waFrame', 'src') or '') or 'vip.html' in page.evaluate("document.querySelector('#waFrame').contentWindow.location.href"))
        ctx.close()

        for lc in ('de-DE', 'ar', 'th-TH', 'ru-RU'):
            ctx, page = start(browser, lc)
            ok = fits(page)
            page.click('[data-opt="1"]')
            ok = ok and fits(page) and 'app.talk' not in page.inner_text('.ft')
            shot(page, lc[:2])
            check('Không tràn ngang: ' + lc, ok)
            ctx.close()
        browser.close()
    srv.shutdown()
    print('LỖI:' if BAD else 'Đạt tất cả', BAD or '')
    sys.exit(1 if BAD else 0)


if __name__ == '__main__':
    main()
