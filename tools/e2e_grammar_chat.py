#!/usr/bin/env python3
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e
from playwright.sync_api import sync_playwright

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8793


def main():
    e2e.serve()
    results = []
    asked = []
    held = []
    mode = {'fail': 0, 'hold': 0}

    def check(name, ok, detail=''):
        results.append((name, bool(ok)))
        print(('✅' if ok else '❌'), name, '' if ok else detail, flush=True)

    def google(route):
        body = route.request.post_data_json if route.request.method == 'POST' else None
        system = ((body or {}).get('systemInstruction') or {}).get('parts', [{}])[0].get('text', '')
        if 'English grammar teacher, chatting by text' not in system:
            return e2e.route_google(route)
        asked.append({'system': system, 'contents': body['contents']})
        if mode['fail']:
            return route.fulfill(status=400, content_type='application/json', body=json.dumps({'error': {'message': 'bad request'}}))
        n = len(asked)
        reply = json.dumps(e2e.text_reply({
            'answer_vi': f'Trả lời số {n}: dùng **have/has + V3** khi:\n- việc xảy ra trong quá khứ\n- còn liên quan đến hiện tại <img src=x onerror="window.__xss=1">',
            'examples': [{'en': 'I have lived here for ten years.', 'mean_vi': 'Tôi đã sống ở đây mười năm.'}, {'en': 'She has just left.', 'mean_vi': 'Cô ấy vừa rời đi.'}],
            'fix': {'wrong': "She don't like coffee.", 'right': "She doesn't like coffee."} if n == 1 else None,
            'next': ['Cho tôi ví dụ khác', 'Đố tôi một câu']}))
        if mode['hold']:
            held.append((route, reply))
            return None
        return route.fulfill(status=200, content_type='application/json', body=reply)

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(locale='vi-VN', viewport={'width': 400, 'height': 820}, color_scheme='dark')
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
        page.click('#tabbar [data-view=learn]')

        def frame():
            page.wait_for_selector('#webapp:not([hidden])', timeout=10000)
            end = time.time() + 20
            while time.time() < end:
                fr = page.query_selector('#waFrame').content_frame()
                try:
                    if fr and fr.evaluate('!!window.GrammarChat && !!document.querySelector("#gView > *")'):
                        return fr
                except Exception:
                    pass
                page.wait_for_timeout(150)
            raise TimeoutError('trang Ngữ pháp')

        def back():
            page.evaluate('window.__appHardwareBack()')
            page.wait_for_timeout(350)

        def ask(text, wait=True):
            fr.fill('#gChat textarea', text)
            fr.click('#gChat .gc-send')
            if wait:
                fr.wait_for_selector('#gChat .gc-wait', state='detached', timeout=30000)

        shot = lambda name: page.screenshot(path=str(e2e.SHOTS / f'grammar_chat_{name}.png'))
        count = lambda sel: fr.locator('#gChat ' + sel).count()
        is_open = lambda: page.evaluate("!document.getElementById('webapp').hidden")

        page.click('[data-webapp="/webapp/grammar"]')
        fr = frame()
        shot('home')
        fr.click('#gView [data-chat]')
        page.wait_for_timeout(350)
        shot('welcome')
        check('Hỏi gia sư mở khung chat ngay trong trang Ngữ pháp, có ô nhập', is_open() and fr.is_visible('#gChat textarea') and count('.gc-chips button') == 4)
        ask("She don't like coffee đúng không?")
        shot('answer')
        check('Trả lời có danh sách, câu sửa, ví dụ kèm nút nghe, gợi ý hỏi tiếp', count('.gc-m.gc-ai') == 1 and count('.gc-b li') == 2 and count('.gc-fix') == 1 and count('.gc-ex .gc-hear') == 2 and count('.gc-chips button') == 2)
        check('Nội dung AI được escape', not fr.evaluate('window.__xss') and count('.gc-b img') == 0)
        ask('Cho ví dụ khác')
        fr.click('#gChat .gc-chips button >> nth=0')
        fr.wait_for_selector('#gChat .gc-wait', state='detached', timeout=30000)
        c = asked[-1]['contents']
        check('Hỏi được nhiều lượt, AI nhận đủ lịch sử theo đúng thứ tự', count('.gc-m.gc-me') == 3 and count('.gc-m.gc-ai') == 3 and [x['role'] for x in c] == ['user', 'model', 'user', 'model', 'user'], str([x['role'] for x in c]))
        check('Câu vừa hỏi nằm trong màn hình', fr.evaluate("(() => { const l = document.querySelector('#gChat .gc-list').getBoundingClientRect(), m = [...document.querySelectorAll('#gChat .gc-m.gc-me')].pop().getBoundingClientRect(); return m.top >= l.top - 1 && m.bottom <= l.bottom; })()"))
        back()
        check('Back → đóng khung chat, vẫn ở trang Ngữ pháp', is_open() and fr.locator('#gChat').count() == 0)

        fr.evaluate("location.hash = '#/t/g-a2-past'") if fr.evaluate("TEACHER_GRAMMAR.topics.some((t) => t.id === 'g-a2-past')") else fr.evaluate("location.hash = '#/t/' + TEACHER_GRAMMAR.topics[20].id")
        fr.wait_for_selector('.ls-ask')
        tid = fr.evaluate("location.hash.split('/')[2]")
        name = fr.evaluate('id => TEACHER_GRAMMAR.topics.find((t) => t.id === id).vi', tid)
        en = fr.evaluate('id => TEACHER_GRAMMAR.topics.find((t) => t.id === id).en', tid)
        shot('lesson')
        fr.click('.ls-ask')
        page.wait_for_timeout(300)
        shot('topic')
        check('Chủ điểm khác mở cuộc trò chuyện riêng, trống, đúng tên', count('.gc-m') == 0 and fr.inner_text('#gChat [data-c=topic]') == name)
        ask('Khi nào dùng?')
        check('AI được cho biết đúng chủ điểm, không lẫn lịch sử của cuộc khác', en in asked[-1]['system'] and len(asked[-1]['contents']) == 1)
        back()
        check('Đóng khung chat → bài học còn nguyên', fr.is_visible('#warm .it'))

        fr.evaluate("""() => { const t = TEACHER_GRAMMAR.topics.find((x) => x.id === location.hash.split('/')[2]); const wrong = t.m.map((x) => x[0]);
          [...document.querySelectorAll('.it-ch')].find((b) => wrong.includes(b.lastChild.textContent)).click(); }""")
        fr.wait_for_selector('[data-askwhy]')
        page.wait_for_timeout(400)
        shot('wrong')
        fr.click('[data-askwhy]')
        fr.wait_for_selector('#gChat .gc-m.gc-ai .gc-ex', timeout=30000)
        fr.wait_for_selector('#gChat .gc-wait', state='detached', timeout=30000)
        check('Làm sai → Hỏi vì sao sai: gửi sẵn câu hỏi vào đúng chủ điểm', count('.gc-m.gc-me') == 2 and 'Vì sao' in fr.locator('#gChat .gc-m.gc-me').last.inner_text())
        back()
        check('Đóng khung chat → vẫn ở câu đang làm', fr.is_visible('[data-next]') and fr.locator('#itFb.bad').count() == 1)

        fr.click('.ls-ask')
        fr.click('#gChat .gc-pick')
        fr.wait_for_selector('#gChat .gc-row')
        page.wait_for_timeout(350)
        shot('pick')
        fr.fill('#gChat .gc-panel input', 'bi dong')
        found = fr.locator('#gChat .gc-row').count()
        fr.fill('#gChat .gc-panel input', '')
        fr.click('#gChat [data-t=general]')
        check('Đổi chủ điểm trong khung chat: tìm không dấu, quay lại cuộc cũ còn đủ', 0 < found < 64 and count('.gc-m.gc-me') == 3, str(found))

        mode['hold'] = 1
        ask('Câu hỏi chờ', wait=False)
        fr.wait_for_selector('#gChat .gc-wait')
        shot('wait')
        fr.click('#gChat .gc-pick')
        fr.click(f'#gChat [data-t="{tid}"]')
        other = count('.gc-wait')
        route, reply = held.pop()
        route.fulfill(status=200, content_type='application/json', body=reply)
        page.wait_for_timeout(500)
        n_topic = count('.gc-m.gc-me')
        fr.click('#gChat .gc-pick')
        fr.click('#gChat [data-t=general]')
        check('Đổi chủ điểm khi đang chờ: câu trả lời về đúng cuộc trò chuyện', other == 0 and n_topic == 2 and count('.gc-m.gc-ai') == 4 and count('.gc-err') == 0)
        ask('Câu bị dừng', wait=False)
        fr.wait_for_selector('#gChat .gc-send.stop')
        fr.click('#gChat .gc-send')
        fr.wait_for_selector('#gChat .gc-err', timeout=8000)
        mode['hold'] = 0
        fr.click('#gChat [data-a=retry]')
        fr.wait_for_selector('#gChat .gc-err', state='detached', timeout=30000)
        fr.wait_for_selector('#gChat .gc-wait', state='detached', timeout=30000)
        check('Dừng rồi Thử lại: không gửi trùng câu hỏi', count('.gc-m.gc-me') == 5 and count('.gc-m.gc-ai') == 5)
        mode['fail'] = 1
        ask('Câu lỗi')
        shot('error')
        check('AI lỗi → báo lỗi có nút Thử lại, câu hỏi còn nguyên', count('.gc-err [data-a=retry]') == 1 and count('.gc-m.gc-me') == 6)
        mode['fail'] = 0
        back()
        back()
        back()
        check('Back lần lượt → về Học tập', not is_open() and page.evaluate('window.AppNav.view') == 'learn')

        page.click('[data-webapp="/webapp/grammar"]')
        fr = frame()
        fr.click('#gView [data-chat]')
        check('Mở lại trang: cuộc trò chuyện cũ còn nguyên, câu lỗi vẫn thử lại được', count('.gc-m.gc-ai') == 5 and count('.gc-err [data-a=retry]') == 1)
        fr.click('#gChat [data-a=fresh]')
        page.click('#sheetCard .btn.pri')
        page.wait_for_timeout(200)
        check('Trò chuyện lại từ đầu chỉ xóa cuộc đang mở', count('.gc-m') == 0 and fr.evaluate("Object.keys(JSON.parse(localStorage.grammar_chat_v1).threads)") == [tid])
        page.evaluate('AppKeys.clear()')
        ask('Chưa có key')
        shot('nokey')
        check('Chưa có key → có nút nhập key', count('.gc-err [data-a=key]') == 1)
        back()
        back()
        page.evaluate("window.__chat.tile('menu:grammar')")
        fr = frame()
        check('Lối vào Ngữ pháp cũ của gia sư mở trang Ngữ pháp', is_open() and fr.is_visible('#gView [data-chat]'))
        check('Không có lỗi JavaScript', not errs, str(errs[:2]))
        b.close()
    bad = [n for n, ok in results if not ok]
    print(f'\n{len(results) - len(bad)}/{len(results)} đạt')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
