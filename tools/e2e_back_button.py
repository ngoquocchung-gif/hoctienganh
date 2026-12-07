#!/usr/bin/env python3
"""Test trình duyệt: nút Back của Android trong các trang WebApp (07/12/2026).

    python3 tools/build.py bot && python3 tools/e2e_back_button.py [port]

Giả lập nút Back bằng window.__appHardwareBack() (cùng hàm gắn vào sự kiện backButton của Capacitor).
Mỗi lần bấm phải lùi ĐÚNG MỘT BƯỚC về màn trước; chỉ ở màn đầu tiên của trang mở từ app mới đóng WebApp.
- Luyện thi IELTS & SAT: Digital SAT → Luyện thi → đóng; Lịch sử SAT → Digital SAT; bảng trượt đóng trước.
- Ngữ pháp: bài học chủ điểm → danh sách → đóng.
- Gặp giáo viên: bảng Chọn chủ đề → thẻ chủ đề → đóng từng lớp; tab Hỏi gia sư → quay về tab Buổi học.
- Khung "Chưa có API key": Gặp giáo viên → API Key → Back về Gặp giáo viên; nút "Quay lại" của trang rồi Back → đóng.
- Bài học AI: tab Bài của tôi → tab Thư viện bài → đóng.
- Hội thoại Live → (nút trong trang) Phiên dịch → Back về Hội thoại Live (tiêu đề đổi theo) → đóng.
- Phiên dịch: bảng Cài đặt / Lịch sử đóng từng lớp.
- 6000 từ: Chủ đề → Hôm nay → đóng; nút ‹ trong trang cũng lùi đúng.
- Không lỗi JS/CSP.
"""
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8781


def main():
    e2e.serve()
    results = []

    def check(name, ok, detail=''):
        results.append((name, bool(ok)))
        print(('✅' if ok else '❌'), name, detail)

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 400, 'height': 860})
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e.route_google)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errs.append('console: ' + m.text))
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        page.wait_for_selector('#oName', timeout=15000)
        page.fill('#oName', 'Chung'); page.fill('#oKey', 'AIzaSyTEST_KEY_1234567890abcdef'); page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        page.wait_for_function('typeof window.__appHardwareBack === "function"', timeout=60000)

        def frame():
            el = page.query_selector('#waFrame')
            return el.content_frame() if el else None

        def wait_frame(expr, timeout=20000):
            end = time.time() + timeout / 1000
            while True:
                fr = frame()
                try:
                    if fr and fr.url != 'about:blank' and fr.evaluate('document.readyState') == 'complete' and fr.evaluate(expr):
                        return fr
                except Exception:  # noqa: BLE001 – khung đang nạp lại
                    pass
                if time.time() > end:
                    raise TimeoutError('wait_frame hết giờ: ' + expr[:90])
                page.wait_for_timeout(150)

        def open_webapp(url, ready):
            page.evaluate("""(u) => { const b = document.createElement('button'); b.dataset.webapp = u; b.innerHTML = '<b>x</b>';
              document.getElementById('vHome').appendChild(b); b.click(); b.remove(); }""", url)
            page.wait_for_selector('#webapp:not([hidden])', timeout=10000)
            return wait_frame(ready)

        def back(wait=450):
            r = page.evaluate('window.__appHardwareBack()')
            page.wait_for_timeout(wait)
            return r

        is_open = lambda: page.evaluate("!document.getElementById('webapp').hidden")  # noqa: E731
        title = lambda: page.inner_text('#waTitle').strip()  # noqa: E731

        # ------------------------------------------------------------ Luyện thi IELTS & SAT
        page.evaluate("AppPro.devGrant(1)")   # đợt 22: Luyện thi IELTS & SAT chỉ dành cho PRO
        fr = open_webapp('/webapp/exam', "!!document.querySelector('[data-go=\"#/sat\"]')")
        fr.click('[data-go="#/sat"]'); fr.wait_for_selector('#exBack:not([hidden])', timeout=5000)
        check('Luyện thi → Digital SAT', fr.evaluate('location.hash') == '#/sat')
        r = back()
        fr = frame()
        check('Back ở Digital SAT → về "Luyện thi IELTS & SAT" (không đóng trang)', is_open() and fr.evaluate('location.hash') in ('#/', '') and fr.evaluate("document.getElementById('exBack').hidden"), r)
        fr.click('[data-go="#/sat"]'); fr.wait_for_selector('[data-go="#/history/sat"]', timeout=5000)
        fr.click('[data-go="#/history/sat"]'); page.wait_for_timeout(400)
        back()
        check('Back ở Lịch sử SAT → về Digital SAT', frame().evaluate('location.hash') == '#/sat')
        frame().evaluate("EX.sheet('<p>Thử bảng</p>', { title: 'Bảng thử' })"); page.wait_for_timeout(200)
        back()
        check('Back khi đang mở bảng trượt → chỉ đóng bảng, vẫn ở Digital SAT', not frame().evaluate("!!document.getElementById('exSheet')") and frame().evaluate('location.hash') == '#/sat')
        back(); back()
        check('Back ở màn đầu "Luyện thi" → đóng trang, về màn hình chính', not is_open())

        # ------------------------------------------------------------ Ngữ pháp
        fr = open_webapp('/webapp/grammar', "!!document.querySelector('#gView [data-t], #gView [data-id], #gView .g-topic, #gView button')")
        fr.evaluate("location.hash = '#/t/' + window.TEACHER_GRAMMAR.topics[0].id"); page.wait_for_timeout(500)
        check('Ngữ pháp → mở bài học chủ điểm', frame().evaluate("location.hash.startsWith('#/t/')"))
        back()
        check('Back ở bài học → về danh sách Ngữ pháp', is_open() and not frame().evaluate("location.hash.startsWith('#/t/')"))
        back()
        check('Back ở danh sách Ngữ pháp → đóng trang', not is_open())

        # ------------------------------------------------------------ Gặp giáo viên
        fr = open_webapp('/webapp/vip?teacher=1', '!!(window.TeacherRoom && window.TEACHER_GRAMMAR)')
        page.wait_for_timeout(600)
        fr.click('#trOpenTopics'); fr.wait_for_selector('#trPicker:not([hidden])', timeout=5000)
        fr.click('#trPicker .tr-tcard'); fr.wait_for_selector('#trDetail:not([hidden])', timeout=5000)
        back()
        check('Gặp giáo viên: Back ở thẻ chủ đề → về bảng Chọn chủ đề', frame().evaluate("document.getElementById('trDetail').hidden && !document.getElementById('trPicker').hidden"))
        back()
        check('Back ở bảng Chọn chủ đề → về phòng giáo viên (không đóng trang)', is_open() and frame().evaluate("document.getElementById('trPicker').hidden"))
        frame().click('#teacherNav [data-tab="tutor"]'); page.wait_for_timeout(300)
        back()
        check('Back ở tab "Hỏi gia sư" → quay về tab "Buổi học"', frame().evaluate("document.querySelector('#teacherNav button.active').dataset.tab") == 'teacher')
        frame().evaluate("TeacherRoom.show('lesson')"); page.wait_for_timeout(200)
        back()
        check('Back ở màn Buổi học 1–1 → về trang chính phòng giáo viên', frame().evaluate("!document.getElementById('trHome').classList.contains('hide')"))
        back()
        check('Back ở trang chính phòng giáo viên → đóng trang', not is_open())

        # ------------------------------------------------------------ khung "Chưa có API key" → trang API Key → quay lại
        fr = open_webapp('/webapp/vip?teacher=1', '!!window.TeacherRoom')
        fr.evaluate("location.href = '/webapp/api-key.html?back=' + encodeURIComponent('/webapp/vip.html?teacher=1') + '&from=' + encodeURIComponent('Gặp giáo viên')")
        fr = wait_frame("!!document.getElementById('back')")
        back(900)
        fr = wait_frame('!!window.TeacherRoom')
        check('Trang API Key (mở từ khung vàng) → Back về lại Gặp giáo viên', is_open() and '/vip' in fr.url)
        fr.evaluate("location.href = '/webapp/api-key.html?back=' + encodeURIComponent('/webapp/vip.html?teacher=1') + '&from=' + encodeURIComponent('Gặp giáo viên')")
        fr = wait_frame("!!document.getElementById('back')")
        fr.click('#back')
        fr = wait_frame('!!window.TeacherRoom')
        back(600)
        check('Bấm "◀️ Quay lại" của trang API Key rồi Back → đóng trang (không quay vòng về API Key)', not is_open())

        # ------------------------------------------------------------ Bài học AI
        fr = open_webapp('/webapp/hoc-homnay?tab=today', "!!document.querySelector('.tab[data-view=\"mine\"]')")
        page.wait_for_timeout(400)
        fr.click('.tab[data-view="mine"]'); page.wait_for_timeout(300)
        back()
        check('Bài học AI: Back ở tab "Bài của tôi" → về tab "Thư viện bài"', frame().evaluate("!document.getElementById('view-today').classList.contains('hide')"))
        back()
        check('Back ở tab đầu → đóng trang', not is_open())

        # ------------------------------------------------------------ Hội thoại Live → Phiên dịch (chuyển trang trong khung)
        fr = open_webapp('/webapp/voice', "!!document.getElementById('lvlSeg')")
        t_voice = title()
        fr.evaluate("location.href = '/webapp/translator.html'")
        fr = wait_frame("!!document.getElementById('setSheet')")
        page.wait_for_timeout(300)
        t_tr = title()
        check('Hội thoại Live → Phiên dịch: tiêu đề đổi theo trang', 'Phiên dịch' in t_tr, f'{t_voice} → {t_tr}')
        fr.click('#more'); page.wait_for_timeout(250)
        fr.evaluate("document.getElementById('histSheet').classList.add('on')"); page.wait_for_timeout(150)
        back()
        check('Phiên dịch: Back đóng bảng Lịch sử trước (bảng Cài đặt vẫn mở)', not frame().evaluate("document.getElementById('histSheet').classList.contains('on')") and frame().evaluate("document.getElementById('setSheet').classList.contains('on')"))
        back()
        check('Back lần nữa đóng bảng Cài đặt, vẫn ở Phiên dịch', not frame().evaluate("document.querySelector('.sheet.on')") and '/translator' in frame().url)
        back(900)
        fr = wait_frame("!!document.getElementById('lvlSeg')")
        check('Back ở Phiên dịch → về Hội thoại Live (không đóng trang), tiêu đề trả lại', is_open() and '/voice' in fr.url and title() == t_voice, title())
        back()
        check('Back ở Hội thoại Live → đóng trang', not is_open())

        # ------------------------------------------------------------ 6000 từ
        fr = open_webapp('/webapp/tu6000/#/dashboard', "!!document.querySelector('.bottom [data-k=\"topics\"]')")
        page.wait_for_timeout(500)
        fr.click('.bottom [data-k="topics"]'); page.wait_for_timeout(500)
        fr.evaluate("location.hash = '#/analytics'"); page.wait_for_timeout(500)
        fr.click('.top .icon-btn[aria-label="Quay lại"]') if fr.evaluate("!document.querySelector('.top .icon-btn[aria-label=\"Quay lại\"]').hidden") else None
        page.wait_for_timeout(400)
        h1 = frame().evaluate('location.hash')
        back()
        h2 = frame().evaluate('location.hash')
        check('6000 từ: lùi từng màn đã mở (Tiến độ → Chủ đề → Hôm nay)', h1 in ('#/topics', '#/analytics') and h2 in ('#/dashboard', '#/topics') and is_open(), f'{h1} → {h2}')
        while is_open() and frame().evaluate("location.hash") != '#/dashboard':
            back()
        back()
        check('Back ở "Hôm nay" (màn đầu) → đóng trang', not is_open())

        check('Không có lỗi JS/CSP', not errs, ' | '.join(errs[:3]))
        b.close()

    ok = sum(1 for _, x in results if x)
    print(f'\n{ok}/{len(results)} đạt')
    sys.exit(0 if ok == len(results) else 1)


if __name__ == '__main__':
    main()
