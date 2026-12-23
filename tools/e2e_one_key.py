#!/usr/bin/env python3
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e
from playwright.sync_api import sync_playwright

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8791
A, B, C = ('AIzaSyTEST' + str(n) * 30 for n in (1, 2, 3))
QUOTA = json.dumps({'error': {'code': 429, 'message': 'Quota exceeded', 'status': 'RESOURCE_EXHAUSTED'}})
used = []


def route(r):
    key = (r.request.headers or {}).get('x-goog-api-key', '')
    used.append(key)
    if key == A and ':generateContent' in r.request.url:
        return r.fulfill(status=429, content_type='application/json', body=QUOTA)
    return e2e.route_google(r)


def main():
    e2e.serve()
    results = []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, detail)

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='vi-VN')
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), route)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.add_init_script("if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('english_coach_gemini_keys', JSON.stringify(%s)); localStorage.setItem('english_coach_gemini_key', %s); }"
                             % (json.dumps([A, B]), json.dumps(C)))
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        e2e.pick_language(page)
        page.wait_for_selector('#oName', timeout=15000)
        page.fill('#oName', 'Chung'); page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        e2e.wait_js(page, '!!(window.AppHost && AppHost.build)', 10000)
        check('Cập nhật từ bản cũ có 3 key → giữ đủ 3, chỉ dùng key đầu',
              page.evaluate('AppKeys.saved()') == [A, B, C] and page.evaluate("localStorage.getItem('english_coach_gemini_keys')") == json.dumps([A], separators=(',', ':')))

        api = """async (u) => { const r = await AppHost.apiFetch({ method: 'POST', url: u, headers: { 'content-type': 'application/json' }, bodyText: '{}' }); return { status: r.status, body: new TextDecoder().decode(r.body) }; }"""
        used.clear()
        r = page.evaluate(api, '/api/practice/speaking/new')
        check('Phần Python: key hết lượt (429) → báo lỗi, không đụng tới key khác', A in used and set(used) == {A} and '"ok": true' not in r['body'].replace('":true', '": true'), f"{len(used)} lượt gọi · {r['status']} {r['body'][:120]}")

        page.evaluate('AppPro.devGrant(1)')
        page.evaluate("AppHost.openWebApp('/webapp/exam')")
        fr = None
        for _ in range(100):
            fr = next((f for f in page.frames if '/webapp/exam.html' in f.url), None)
            if fr and fr.evaluate('!!(window.EX && EX.ai)'):
                break
            page.wait_for_timeout(200)
        used.clear()
        err = fr.evaluate("EX.ai('hi').then(() => '', (e) => String(e && e.message || e))")
        check('Trang Luyện thi: key hết lượt → báo lỗi, không đụng tới key khác', err and set(used) == {A}, f'{len(used)} lượt gọi')
        page.evaluate('AppHost.closeWebApp()'); page.wait_for_timeout(400)

        page.click('#tabbar [data-view="settings"]'); page.wait_for_selector('#vSettings:not([hidden]) #fKeys', timeout=10000)
        page.evaluate("document.querySelector('#setTabs [data-slide=sAi]').click()"); page.wait_for_timeout(600)
        page.click('#fKeys'); page.wait_for_timeout(600)
        page.screenshot(path=str(e2e.SHOTS / 'one_key_sheet.png'))
        used.clear()
        page.click('#sheetCard .ks-key:nth-child(2) [data-k="use"]')
        page.wait_for_selector('#sheetCard .ks-msg.ok', timeout=15000)
        check('Người dùng tự chọn key 2 → chỉ kiểm tra key 2', B in used and C not in used, str(len(used)))
        page.click('#sheetCard .sh-x'); page.wait_for_timeout(1500)
        used.clear()
        r = page.evaluate(api, '/api/practice/speaking/new')
        check('Sau khi chọn: Python dùng key mới ngay, không còn gọi key cũ', set(used) == {B} and r['status'] == 200, f"{len(used)} lượt gọi · {r['status']}")
        page.reload(); page.wait_for_selector('#boot', state='hidden', timeout=120000)
        check('Mở lại app: vẫn nhớ key đã chọn và đủ 3 key', page.evaluate('AppKeys.active()') == B and len(page.evaluate('AppKeys.saved()')) == 3)
        check('Không có lỗi JavaScript', not errs, str(errs[:2]))
        b.close()
    print(f'\n{sum(results)}/{len(results)} đạt')
    return 0 if all(results) else 1


if __name__ == '__main__':
    sys.exit(main())
