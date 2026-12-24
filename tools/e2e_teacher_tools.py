#!/usr/bin/env python3
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e
import e2e_teacher_lesson as lesson
from playwright.sync_api import sync_playwright

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8797

STATE = {'mode': 'ok', 'answers': 0}
_base = e2e.fake_gemini


def fake(prompt):
    if 'Request type: answer' in prompt:
        STATE['answers'] += 1
    return _base(prompt)


def route(r):
    if STATE['mode'] == 'offline':
        r.abort()
        return
    e2e.route_google(r)


e2e.fake_gemini = fake
RAW = re.compile(r'\[object|undefined|is not a function|Failed to fetch|Unexpected token|TypeError|SyntaxError|HTTP|TTS', re.I)
VOICE_STATES = ['queued', 'running', 'failed', 'error', 'timeout', 'done']


def frame(page, path):
    for _ in range(150):
        f = next((x for x in page.frames if x != page.main_frame and path in x.url), None)
        if f:
            try:
                if f.evaluate("document.readyState === 'complete' && !!window.AppI18n"):
                    return f
            except Exception:
                pass
        page.wait_for_timeout(200)
    raise TimeoutError(path)


def main():
    e2e.serve()
    results = []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, detail)

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 400, 'height': 860}, locale='fr-FR')
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), route)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        e2e.pick_language(page)
        page.wait_for_selector('#oName', timeout=15000)
        page.fill('#oName', 'Lan')
        page.evaluate("k => localStorage.setItem('english_coach_gemini_keys', JSON.stringify([k]))", 'AIzaSyTEST_KEY_1234567890abcdef')
        page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)

        page.evaluate("AppHost.openWebApp('/webapp/vip?teacher=1', 'x')")
        fr = frame(page, '/webapp/vip')
        page.wait_for_timeout(800)
        fr.click('#teacherStart')
        if fr.query_selector('#trIntroGo'):
            fr.wait_for_selector('#trIntroGo', timeout=5000)
            fr.click('#trIntroGo')
        lesson.wait_js(fr, "!!(teacherState.lesson && teacherState.lesson.task)")
        fr.fill('#teacherAnswer', 'I is Lan.')
        fr.click('#teacherSubmit')
        lesson.wait_js(fr, "document.querySelectorAll('#teacherChoices button').length === 2 && !document.getElementById('teacherSubmit').disabled")
        n = STATE['answers']
        fr.click('#teacherChoices button >> nth=1')
        lesson.wait_js(fr, "!document.getElementById('teacherSubmit').disabled")
        page.wait_for_timeout(500)
        check('Bài chọn đáp án: bấm B là gửi câu trả lời cho giáo viên chấm', STATE['answers'] == n + 1 and "I'm Chung." in fr.evaluate("teacherState.history.slice(-1)[0].learner"), str((n, STATE['answers'])))
        fr.click('[data-tr-home]')

        STATE['mode'] = 'offline'
        for room, btn in (('trò chuyện', '#tmTalk'), ('phát âm', '#tmPron')):
            fr.click(btn)
            fr.fill('#gChat textarea', 'Hello there')
            fr.click('#gChat .gc-send')
            fr.wait_for_selector('#gChat .gc-err', timeout=60000)
            t = fr.inner_text('#gChat .gc-err')
            check(f'Mất mạng ở khung {room}: báo dễ hiểu, không lộ lỗi kỹ thuật, có nút thử lại', not RAW.search(t) and fr.is_visible('#gChat .gc-err [data-a=retry]'), json.dumps(t, ensure_ascii=False)[:140])
            fr.click('#gChat [data-a=close]')
        STATE['mode'] = 'ok'
        page.evaluate('AppHost.closeWebApp()')

        page.evaluate("AppHost.openWebApp('/webapp/voice', 'x')")
        fr = frame(page, '/webapp/voice')
        page.wait_for_timeout(500)
        for st in VOICE_STATES:
            out = fr.evaluate("(s) => { try { return analysisText({ status: s, result: {} }) } catch (e) { return 'ERR ' + e.message } }", st)
            check(f'Hội thoại Live: dòng phân tích sau cuộc gọi ({st}) hiện đúng', bool(out) and not out.startswith('ERR') and 'vl.' not in out, out)
        check('Không có lỗi JavaScript', not errs, str(errs[:3]))
        b.close()
    print(f'\n{sum(results)}/{len(results)} kiểm tra đạt')
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
