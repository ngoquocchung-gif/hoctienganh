#!/usr/bin/env python3
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e
from playwright.sync_api import sync_playwright

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8794


def main():
    e2e.serve()
    results = []
    asked = []

    def check(name, ok, detail=''):
        results.append((name, bool(ok)))
        print(('✅' if ok else '❌'), name, '' if ok else detail, flush=True)

    def google(route):
        body = route.request.post_data_json if route.request.method == 'POST' else None
        system = ((body or {}).get('systemInstruction') or {}).get('parts', [{}])[0].get('text', '')
        if 'a warm personal English teacher, texting' not in system:
            return e2e.route_google(route)
        asked.append({'system': system, 'contents': body['contents']})
        if 'Text role-play' in system:
            out = {'answer_vi': '', 'say': 'Good evening! Do you have a reservation?', 'say_vi': 'Chào buổi tối! Bạn đã đặt chỗ chưa?', 'examples': [], 'fix': None, 'next': ['Yes, under the name Chung.', 'No, I do not.']}
        elif 'You cannot hear the learner' in system:
            out = {'answer_vi': '- Trọng âm rơi vào âm tiết đầu', 'say': 'comfortable', 'say_vi': 'thoải mái', 'examples': [{'en': 'comfortable', 'mean_vi': '/ˈkʌmftəbl/'}], 'fix': None, 'next': ['vegetable']}
        else:
            out = {'answer_vi': '', 'say': 'That sounds fun! What did you buy?', 'say_vi': 'Nghe vui đấy! Bạn đã mua gì?', 'examples': [], 'fix': {'wrong': 'I go to market yesterday', 'right': 'I went to the market yesterday'}, 'next': ['I bought some fruit.']}
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(e2e.text_reply(out)))

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(locale='vi-VN', viewport={'width': 400, 'height': 820})
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), google)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e.stack or e)[:400]))
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        e2e.pick_language(page)
        page.wait_for_selector('#oName', timeout=15000)
        page.fill('#oName', 'Chung')
        page.evaluate("k => localStorage.setItem('english_coach_gemini_keys', JSON.stringify([k]))", 'AIzaSyTEST_KEY_1234567890abcdef')
        page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)

        def frame():
            page.wait_for_selector('#webapp:not([hidden])', timeout=10000)
            end = time.time() + 20
            while time.time() < end:
                fr = page.query_selector('#waFrame').content_frame()
                try:
                    if fr and fr.evaluate('!!window.TeacherChat && !!window.TeacherRoom && !!document.querySelector("#tmTitle").textContent'):
                        page.wait_for_timeout(600)
                        return fr
                except Exception:
                    pass
                page.wait_for_timeout(150)
            raise TimeoutError('trang Gặp giáo viên')

        def back():
            page.evaluate('window.__appHardwareBack()')
            page.wait_for_timeout(350)

        shot = lambda name: page.screenshot(path=str(e2e.SHOTS / f'teacher_chat_{name}.png'))
        count = lambda sel: fr.locator('#gChat ' + sel).count()
        is_open = lambda: page.evaluate("!document.getElementById('webapp').hidden")
        done = lambda n: fr.wait_for_function(f"document.querySelectorAll('#gChat .gc-m.gc-ai').length === {n} && !document.querySelector('#gChat .gc-wait')", timeout=30000)

        page.click('.teacher-card')
        fr = frame()
        shot('home')
        check('Phòng giáo viên có 3 lối nhắn tin, không còn thanh tab cũ', all(fr.is_visible(x) for x in ('#tmTalk', '#tmRole', '#tmPron')) and fr.locator('#teacherNav').count() == 0)

        fr.click('#tmTalk')
        page.wait_for_timeout(300)
        shot('talk')
        check('Trò chuyện: có 4 câu gợi ý và ô nhập', count('.gc-chips button') == 4 and fr.is_visible('#gChat textarea'))
        fr.fill('#gChat textarea', 'I go to market yesterday')
        fr.click('#gChat .gc-send')
        done(1)
        shot('fix')
        check('Trả lời bằng tiếng Anh kèm nút nghe, bản dịch và câu sửa', count('.gc-say .gc-hear') == 1 and count('.gc-say details') == 1 and count('.gc-fix') == 1)
        fr.click('#gChat .gc-chips button >> nth=0')
        done(2)
        check('Lượt sau gửi kèm lịch sử', [x['role'] for x in asked[-1]['contents']] == ['user', 'model', 'user'], str([x['role'] for x in asked[-1]['contents']]))
        saved = fr.evaluate("""async () => { for (let i = 0; i < 40; i++) { const r = await fetch('/api/vip/teacher/instruction', { method: 'POST', body: '{}', headers: { 'Content-Type': 'application/json', 'X-App-Session': (window.AppWebView && AppWebView.initData) || 'app-local' } });
          const t = await r.text(); if (t.includes('I go to market yesterday')) return true; await new Promise((x) => setTimeout(x, 250)); } return false; }""")
        check('Câu sửa được ghi vào danh sách lỗi của người học', saved)
        back()
        check('Back → đóng khung chat, còn ở phòng giáo viên', is_open() and fr.locator('#gChat').count() == 0)

        fr.click('#tmRole')
        fr.wait_for_selector('#gChat .gc-row')
        page.wait_for_timeout(350)
        shot('roles')
        fr.fill('#gChat .gc-panel input', 'nha hang')
        n = fr.locator('#gChat .gc-row').count()
        check('Đóng vai: tìm tình huống không dấu', 0 < n < 20, str(n))
        name = fr.locator('#gChat .gc-row b').first.inner_text()
        fr.locator('#gChat .gc-row').first.click()
        page.wait_for_timeout(300)
        shot('role')
        check('Mở tình huống: đúng tên, có nút Bắt đầu', fr.inner_text('#gChat [data-c=topic]') == name and count('[data-a=begin]') == 1)
        fr.click('#gChat [data-a=begin]')
        done(1)
        shot('role_begin')
        check('AI vào vai mở lời trước, không hiện câu lệnh ẩn', count('.gc-m.gc-me') == 0 and count('.gc-say') == 1 and count('.gc-chips button') == 2)
        check('Lời nhắc có cảnh và vai cụ thể', 'Scene: ' in asked[-1]['system'] and 'undefined' not in asked[-1]['system'], asked[-1]['system'][:300])
        back()

        fr.click('#tmPron')
        page.wait_for_timeout(300)
        check('Phân tích phát âm là cuộc riêng, chưa có tin nhắn', count('.gc-m') == 0 and count('.gc-chips button') == 3)
        fr.click('#gChat .gc-chips button >> nth=0')
        done(1)
        shot('pron')
        check('Phát âm: có phiên âm và nút nghe', '/ˈkʌmftəbl/' in fr.inner_text('#gChat') and count('.gc-hear') == 2)
        back()
        back()
        check('Back ở phòng giáo viên → đóng trang', not is_open())

        page.evaluate("AppHost.openTile('menu:chat')")
        fr = frame()
        fr.wait_for_selector('#gChat .gc-m.gc-ai', timeout=10000)
        check('Lối vào cũ của phần Chat mở thẳng cuộc trò chuyện, tin nhắn cũ còn đủ', count('.gc-m.gc-me') == 2 and count('.gc-m.gc-ai') == 2)
        fr.click('#gChat [data-a=fresh]')
        page.wait_for_selector('#sheetCard .btn.pri')
        shot('fresh')
        page.click('#sheetCard .btn.pri')
        page.wait_for_timeout(300)
        check('Trò chuyện lại từ đầu chỉ xóa cuộc đang mở', count('.gc-m') == 0 and len(fr.evaluate("Object.keys(JSON.parse(localStorage.teacher_chat_v1).threads)")) == 2)
        check('Không có lỗi JavaScript', not errs, str(errs[:2]))
        b.close()
    bad = [n for n, ok in results if not ok]
    print(f'\n{len(results) - len(bad)}/{len(results)} đạt')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
