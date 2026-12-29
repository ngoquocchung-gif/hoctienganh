#!/usr/bin/env python3
import re
import sys
import time

from playwright.sync_api import sync_playwright

import e2e

MOODS = ('happy', 'wow', 'think', 'care')
SAY = [
    ('Great job! ', 'happy'), ('Chính xác rồi em. ', 'happy'), ('Très bien, continue. ', 'happy'), ('すごいですね。', 'happy'), ('ممتاز ', 'happy'),
    ('So close. Say it again. ', 'care'), ('Gần đúng rồi, em thử lại nhé. ', 'care'), ('Almost perfect ', 'care'),
    ('Wow, you have two dogs? ', 'wow'), ('Ồ, vậy à? ', 'wow'),
    ('The dog is eating its food. ', ''), ('Bạn đi greater Boston chưa? ', ''), ('My house is big. ', ''),
]

LIPS_JS = '''async (who) => {
    const ctx = new AudioContext(), sync = new LipSync(ctx), R = 24000, n = R * 2, x = new Float32Array(n);
    for (let i = 0; i < n; i++) {
        const t = i / R; let v = 0;
        if (t < 1) for (let h = 1; h < 40; h++) { const f = 200 * h, g = Math.exp(-(((f - 850) / 260) ** 2)) + 0.6 * Math.exp(-(((f - 1350) / 260) ** 2)) + 0.12 * Math.exp(-(((f - 2700) / 400) ** 2)) + 0.002; v += g * Math.sin(2 * Math.PI * f * t); }
        x[i] = v * 0.18;
    }
    const b = ctx.createBuffer(1, n, R); b.copyToChannel(x, 0);
    const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination);
    await ctx.resume(); const at = ctx.currentTime + 0.1; s.start(at); sync.push(x, at);
    teacherLive = { active: false, mouth: () => sync.now() };
    TeacherRoom.onSpeaking(false); TeacherRoom.onSpeaking(true);
    const wait = (sec) => new Promise((r) => { const f = () => ctx.currentTime >= at + sec ? r() : setTimeout(f, 10); f(); });
    await wait(0.6);
    const loud = sync.now().open, on = document.getElementById('trHalo').classList.contains('lips'), c = document.querySelector('#trHalo .lip-mouth');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) ink++;
    await wait(1.6);
    const q = sync.now(), out = { loud, quiet: q ? q.open : 0, on, ink };
    return out;
}'''


def main():
    e2e.serve()
    results, errors = [], []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, '' if ok else detail)

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for who in ('lily', 'leo'):
            ctx = browser.new_context(viewport={'width': 390, 'height': 844}, locale='vi-VN')
            ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e.route_google)
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
            page.wait_for_selector('#boot', state='hidden', timeout=120000)
            e2e.pick_language(page)
            page.fill('#oName', 'Chung')
            page.evaluate("([k, t]) => { localStorage.setItem('english_coach_gemini_keys', JSON.stringify([k])); localStorage.setItem('english_coach_teacher', JSON.stringify({ t: t, v: {} })); }", ['AIzaSyTEST_KEY_1234567890abcdef', who])
            page.click('#oGo')
            page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
            page.evaluate("AppHost.openWebApp('/webapp/vip?teacher=1')")
            fr, end = None, time.time() + 40
            while time.time() < end:
                el = page.query_selector('#waFrame')
                fr = el.content_frame() if el else None
                try:
                    if fr and fr.evaluate('!!window.TeacherRoom'):
                        break
                except Exception:
                    pass
                page.wait_for_timeout(200)
            page.wait_for_timeout(1200)
            sizes = fr.evaluate("""(ks) => Promise.all(ks.map(k => new Promise(r => { const i = new Image(); i.onload = () => r(i.naturalWidth); i.onerror = () => r(0); i.src = k; })))""", [f'{who}_{k}.webp' for k in MOODS])
            check(f'[{who}] Đủ 4 nét mặt, ảnh mở được', sizes == [440] * 4, str(sizes))
            mood = lambda: fr.evaluate("document.getElementById('trHalo').getAttribute('data-mood') || ''")
            fr.evaluate("TeacherRoom.onButtons('connecting'); TeacherRoom.onButtons('live')")
            check(f'[{who}] Mới vào cuộc gọi: mặt bình thường', mood() == '', mood())
            bad = []
            for text, want in SAY:
                fr.evaluate("t => { TeacherRoom.onButtons('ended'); TeacherRoom.onButtons('connecting'); TeacherRoom.onButtons('live'); TeacherRoom.onSpeaking(true); TeacherRoom.onSubtitle('', t); }", text)
                if mood() != want:
                    bad.append(f'{text!r}: {mood()!r} ≠ {want!r}')
            check(f'[{who}] Nét mặt theo lời giáo viên ({len(SAY)} câu, 5 ngôn ngữ)', not bad, '; '.join(bad))
            fr.evaluate("TeacherRoom.onButtons('ended'); TeacherRoom.onButtons('connecting'); TeacherRoom.onButtons('live'); TeacherRoom.onSpeaking(true); TeacherRoom.onSubtitle('', 'Great job!')")
            page.wait_for_timeout(350)
            st = fr.evaluate("(() => { const i = document.querySelector('#trHalo .ava-mood'); return [i.getAttribute('src'), getComputedStyle(i).opacity]; })()")
            check(f'[{who}] Khen → hiện mặt cười', st == [f'{who}_happy.webp', '1'], str(st))
            page.screenshot(path=str(e2e.SHOTS / f'mood_{who}_happy.png'))
            page.wait_for_timeout(2000)
            check(f'[{who}] Cười xong trở lại mặt đang nói', mood() == '' and fr.evaluate("getComputedStyle(document.querySelector('#trHalo .ava-talk')).opacity") == '1', mood())
            fr.evaluate("TeacherRoom.onSubtitle('', 'Great job! Now repeat')")
            check(f'[{who}] Phụ đề dài thêm không làm cười lại lần nữa', mood() == '', mood())
            fr.evaluate("t => { TeacherRoom.onButtons('ended'); TeacherRoom.onButtons('connecting'); TeacherRoom.onButtons('live'); TeacherRoom.onSpeaking(true); TeacherRoom.onSubtitle('', t); }", 'Good job!')
            page.wait_for_timeout(700)
            lips = fr.evaluate(LIPS_JS, who)
            page.wait_for_timeout(500)
            check(f'[{who}] Khẩu hình: há to khi có tiếng "a", khép lại khi im, chạy trên canvas', lips['loud'] > 0.45 and lips['quiet'] < 0.12 and lips['on'] and lips['ink'] > 100, str(lips))
            page.screenshot(path=str(e2e.SHOTS / f'stop_{who}_0.png'))
            fr.evaluate("TeacherRoom.onSpeaking(false)")
            check(f'[{who}] Ngừng nói → tắt lớp khẩu hình', not fr.evaluate("document.getElementById('trHalo').classList.contains('lips')"))
            fr.evaluate("TeacherRoom.onButtons('ended'); TeacherRoom.onButtons('connecting'); TeacherRoom.onButtons('live')")
            for _ in range(11):
                fr.evaluate("TeacherRoom.onLevel(0.5)"); page.wait_for_timeout(180)
            check(f'[{who}] Người học đang nói → nghiêng đầu lắng nghe', fr.evaluate("document.getElementById('trHalo').classList.contains('hearing')"))
            page.wait_for_timeout(1300)
            check(f'[{who}] Người học nói xong, chờ trả lời → mặt suy nghĩ', mood() == 'think', mood())
            page.screenshot(path=str(e2e.SHOTS / f'mood_{who}_think.png'))
            fr.evaluate("TeacherRoom.onSpeaking(true)")
            check(f'[{who}] Giáo viên bắt đầu nói → hết suy nghĩ', mood() == '', mood())
            fr.evaluate("TeacherRoom.onButtons('ended')")
            page.wait_for_timeout(400)
            check(f'[{who}] Kết thúc cuộc gọi → chào bằng nụ cười', mood() == 'happy', mood())
            page.wait_for_timeout(2700)
            check(f'[{who}] Chào xong trở lại mặt bình thường, mắt mở', mood() == '', mood())
            page.screenshot(path=str(e2e.SHOTS / f'mood_{who}_end.png'))
            faces = fr.evaluate("""() => {
                const d = (score, err) => ({ teacher_message_vi: 'x', task: 'y', task_type: 'text', score: score, result: 'r', correction: { has_error: err, wrong: 'a', correct: 'b' } });
                const src = () => document.querySelector('#teacherLesson .tr-say-ava img').getAttribute('src');
                const out = [];
                TeacherRoom.onLessonStep('start'); out.push(src ? document.querySelector('#teacherLesson .tr-mini-ava img').getAttribute('src') : '');
                TeacherRoom.onLessonData(d('', false), 'start'); out.push(src());
                [[85, false], [100, false], [40, true], [30, false]].forEach(([s, e]) => { TeacherRoom.onLessonStep('answer', 'hi'); TeacherRoom.onLessonData(d(s, e), 'answer'); out.push(src()); });
                return out;
            }""")
            check(f'[{who}] Bài viết: đang soạn suy nghĩ, bài đầu bình thường, đúng cười, 100 điểm ngạc nhiên, sai động viên',
                  faces == [f'{who}_{k}.webp' for k in ('think', 'idle', 'happy', 'wow', 'care', 'care')], str(faces))
            page.wait_for_timeout(300)
            page.screenshot(path=str(e2e.SHOTS / f'mood_{who}_lesson.png'))
            ctx.close()
        browser.close()
    check('Không có lỗi JS', not errors, '; '.join(errors[:3]))
    print(f'\n{sum(results)}/{len(results)} đạt')
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
