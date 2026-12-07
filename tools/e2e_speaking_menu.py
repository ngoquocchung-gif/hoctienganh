#!/usr/bin/env python3
"""E2E (Playwright, headless Chromium) – Trang chủ / Học tập gọn + trang Luyện nói (đợt 23, cập nhật đợt 24).
Gemini giả, không cần mạng/key thật.

    python3 tools/build.py bot && python3 tools/e2e_speaking_menu.py

Kiểm:
  - Trang chủ không còn "Học gần đây"; Học tập chỉ còn 3 nhóm Kỹ năng · Bài học AI · Kho bài (thanh nhảy mục khớp).
  - Đợt 24: Luyện nói là TRANG RIÊNG (không còn menu chat): chỉ 2 kiểu Bài nói mới · Mô tả hình ảnh, kèm lối sang
    Gặp giáo viên và IELTS & SAT (không còn Tự do, Phát âm, Đóng vai, Hướng dẫn bằng tiếng Việt).
  - Nút "Gặp giáo viên" là ảnh (không emoji 👩‍🏫), đúng Lily / Leo theo lựa chọn, ảnh tải được, nằm gọn khung 40 px;
    chạm vào mở trang Gặp giáo viên, Back quay lại trang Luyện nói.
  - Luyện nghe là trang riêng: chọn trình độ A1–C2 + nút Nghe bài mới.
Sáng + tối. Ảnh chụp: test-shots/sm_*.png
"""
import re
import sys
import time

from playwright.sync_api import sync_playwright

import e2e   # dùng chung máy chủ tĩnh, Gemini giả, wait_js

SHOTS = e2e.SHOTS
REMOVED = ('Tự do', 'Phát âm', 'Đóng vai', 'Hướng dẫn bằng tiếng Việt')
EXPECTED_LINKS = ['Gặp giáo viên', 'Luyện nói IELTS & SAT']


def main():
    e2e.serve()
    errors, results = [], []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, detail)

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for scheme in ('light', 'dark'):
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, color_scheme=scheme)
            ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e.route_google)
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errors.append('console: ' + m.text))
            page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
            page.wait_for_selector('#boot', state='hidden', timeout=120000)
            page.wait_for_selector('#oName', timeout=10000)
            page.fill('#oName', 'Chung'); page.fill('#oKey', 'AIzaSyTEST_KEY_1234567890abcdef'); page.click('#oGo')
            page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
            page.wait_for_timeout(1500)
            tag = scheme[0]

            # ---- Trang chủ
            check(f'[{scheme}] Trang chủ: không còn "Học gần đây"',
                  page.locator('#recentHead, #recentList').count() == 0 and 'Học gần đây' not in page.inner_text('#vHome'))

            # ---- Học tập
            page.click('#tabbar [data-view=learn]')
            page.wait_for_timeout(600)
            groups = page.evaluate("[...document.querySelectorAll('#vLearn .block')].map(b => b.id + ':' + b.querySelector('.sec-no').textContent)")
            jumps = page.evaluate("[...document.querySelectorAll('#vLearn .jump [data-jump]')].map(b => b.dataset.jump)")
            check(f'[{scheme}] Học tập: 3 nhóm đánh số 1-2-3, thanh nhảy mục khớp', groups == ['lSkills:1', 'lAi:2', 'lLib:3'] and jumps == ['lSkills', 'lAi', 'lLib'], f'{groups} | {jumps}')
            check(f'[{scheme}] Học tập: không còn Lộ trình mỗi ngày / Kế hoạch / Ôn tập / Từ vựng mỗi ngày',
                  page.locator('#lPath, #lPlan, #lReview, #lVocab, .lp-duo, .vocab-card').count() == 0
                  and 'Lộ trình mỗi ngày' not in page.inner_text('#vLearn'))
            ov = page.evaluate("document.getElementById('vLearn').scrollWidth - document.getElementById('vLearn').clientWidth")
            check(f'[{scheme}] Học tập: không tràn ngang', ov <= 1, f'dư {ov}px')
            page.screenshot(path=str(SHOTS / f'sm_{tag}_learn.png'))

            # ---- Luyện nói (trang riêng, đợt 24)
            def frame():
                el = page.query_selector('#waFrame')
                return el.content_frame() if el else None

            def wait_frame(expr, timeout=30000):
                end = time.time() + timeout / 1000
                while True:
                    fr = frame()
                    try:
                        if fr and fr.url != 'about:blank' and fr.evaluate('document.readyState') == 'complete' and fr.evaluate(expr):
                            return fr
                    except Exception:  # noqa: BLE001 – khung đang nạp lại
                        pass
                    if time.time() > end:
                        raise TimeoutError('wait_frame hết giờ: ' + expr[:80])
                    page.wait_for_timeout(150)

            def open_speaking():
                page.click('#tabbar [data-view=learn]')
                page.locator('#vLearn .skill', has_text='Luyện nói').click()
                page.wait_for_selector('#webapp:not([hidden])', timeout=15000)
                return wait_frame("!!document.querySelector('.px-mode') && !!document.querySelector('.px-link img')")

            fr = open_speaking()
            modes = fr.evaluate("[...document.querySelectorAll('.px-mode b')].map(b => b.textContent.trim())")
            check(f'[{scheme}] Luyện nói (trang riêng): 2 kiểu Bài nói mới · Mô tả hình ảnh', modes == ['Bài nói mới', 'Mô tả hình ảnh'], str(modes))
            links = fr.evaluate("[...document.querySelectorAll('.px-link b')].map(b => b.textContent.trim())")
            check(f'[{scheme}] Luyện nói: còn lối Gặp giáo viên + Luyện nói IELTS & SAT', links == EXPECTED_LINKS, str(links))
            body = fr.evaluate("document.getElementById('exView').innerText")
            check(f'[{scheme}] Luyện nói: không còn Tự do / Phát âm / Đóng vai / Hướng dẫn bằng tiếng Việt',
                  not any(re.search(r'(^|\n)\s*' + re.escape(x) + r'\s*(\n|$)', body) for x in REMOVED), '')
            link = fr.locator('.px-link', has_text='Gặp giáo viên').first
            check(f'[{scheme}] Gặp giáo viên: là ảnh, không còn emoji 👩‍🏫', link.locator('img.t-ico').count() == 1 and '👩‍🏫' not in link.inner_text())
            src = lambda: frame().evaluate("[...document.querySelectorAll('img.t-ico')].map(i => i.getAttribute('src'))")  # noqa: E731
            check(f'[{scheme}] Gặp giáo viên: mặc định ảnh cô Lily', src() == ['lily_avatar.webp'], str(src()))
            nw = frame().evaluate("[...document.querySelectorAll('img.t-ico')].map(i => i.naturalWidth)")
            check(f'[{scheme}] Ảnh giáo viên tải được (không vỡ)', all(n > 0 for n in nw), str(nw))
            box = link.locator('.li').bounding_box()
            check(f'[{scheme}] Ảnh nằm gọn trong khung 40 px', box and 36 <= box['width'] <= 48 and 36 <= box['height'] <= 48, str(box))
            page.screenshot(path=str(SHOTS / f'sm_{tag}_speaking_lily.png'))

            # người học đổi sang thầy Leo ở Gặp giáo viên (localStorage chung origin) → mở lại trang Luyện nói thì ảnh là thầy Leo
            page.evaluate("localStorage.setItem('english_coach_teacher', JSON.stringify({t: 'leo', v: {lily: 'Aoede', leo: 'Charon'}}))")
            page.click('#waClose'); page.wait_for_selector('#webapp', state='hidden')
            fr = open_speaking()
            check(f'[{scheme}] Đổi sang thầy Leo: mở lại trang Luyện nói → ảnh thầy Leo', src() == ['leo_avatar.webp'], str(src()))
            page.screenshot(path=str(SHOTS / f'sm_{tag}_speaking_leo.png'))

            # chạm vào mở trang Gặp giáo viên; Back quay lại trang Luyện nói (không thoát ra ngoài)
            fr.locator('.px-link', has_text='Gặp giáo viên').first.click()
            fr = wait_frame("!!window.TeacherRoom")
            fsrc = frame().url   # trang đổi bằng location.href nên thuộc tính src của iframe không đổi: đọc URL thật
            check(f'[{scheme}] Chạm Gặp giáo viên → mở trang giáo viên', 'vip.html' in fsrc and 'teacher=1' in fsrc, fsrc)
            page.evaluate('window.__appHardwareBack()'); page.wait_for_timeout(300)
            fr = wait_frame("!!document.querySelector('.px-mode')")
            check(f'[{scheme}] Back từ Gặp giáo viên → quay lại trang Luyện nói', 'Luyện nói' in page.inner_text('#waTitle'))
            page.click('#waClose')
            page.wait_for_selector('#webapp', state='hidden')
            page.evaluate("localStorage.removeItem('english_coach_teacher')")

            # ---- Luyện nghe: trang riêng
            page.click('#tabbar [data-view=learn]')
            page.locator('#vLearn .skill', has_text='Luyện nghe').click()
            page.wait_for_selector('#webapp:not([hidden])', timeout=15000)
            fr = wait_frame("!!document.getElementById('go')")
            lv = fr.evaluate("[...document.querySelectorAll('#lvPick button')].map(b => b.textContent.trim())")
            check(f'[{scheme}] Luyện nghe: chọn trình độ A1–C2 + nút Nghe bài mới', lv == ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'] and 'Nghe bài mới' in fr.inner_text('#go'), str(lv))
            page.screenshot(path=str(SHOTS / f'sm_{tag}_listening.png'))
            page.click('#waClose'); page.wait_for_selector('#webapp', state='hidden')
            ctx.close()
        browser.close()

    real = [e for e in errors if 'favicon' not in e]
    check('Không có lỗi JS/console mới', not real, '; '.join(real[:3]))
    ok = sum(results)
    print(f'\n{ok} passed, {len(results) - ok} failed')
    sys.exit(0 if ok == len(results) else 1)


if __name__ == '__main__':
    main()
