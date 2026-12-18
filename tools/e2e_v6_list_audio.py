#!/usr/bin/env python3
import base64
import json
import math
import random
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e
from playwright.sync_api import sync_playwright

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8793
RATE = 24000
LIST_TTS = []


def speech_pcm(words, gap_ms=650, seed=11):
    rnd = random.Random(seed)
    out = [0] * int(RATE * 0.3)
    for i, word in enumerate(words):
        n = int(RATE * (0.22 + 0.055 * len(word)))
        out += [int(9000 * math.sin(j / 7.0) * (0.6 + 0.4 * rnd.random())) for j in range(n)]
        if i < len(words) - 1:
            out += [rnd.randint(-30, 30) for _ in range(int(RATE * gap_ms / 1000))]
    out += [0] * int(RATE * 0.4)
    return b''.join(int(x).to_bytes(2, 'little', signed=True) for x in out)


def route_google(route):
    req = route.request
    if ':generateContent' in req.url and '-tts:' in req.url:
        try:
            text = '\n'.join(p.get('text', '') for p in req.post_data_json['contents'][0]['parts'])
        except Exception:
            text = ''
        if '<long pause>' in text:
            words = [x.strip(' .') for x in text.split('<long pause>')]
            LIST_TTS.append(words)
            pcm = speech_pcm(words)
            return route.fulfill(status=200, content_type='application/json', body=json.dumps({'candidates': [{'content': {'parts': [{'inlineData': {'mimeType': 'audio/L16;codec=pcm;rate=24000', 'data': base64.b64encode(pcm).decode()}}]}}]}))
    return e2e.route_google(route)


def main():
    srv = e2e.serve()
    results = []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, detail if not ok else '')

    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 400, 'height': 860}, locale='vi-VN')
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), route_google)
        p = ctx.new_page()
        errs = []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        p.wait_for_selector('#boot', state='hidden', timeout=120000)
        e2e.pick_language(p)
        p.fill('#oName', 'Chung')
        p.evaluate("localStorage.setItem('english_coach_gemini_keys', JSON.stringify(['AIzaSyTEST_KEY_1234567890abcdef']))")
        p.click('#oGo')
        p.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        p.wait_for_timeout(800)

        p.evaluate("window.AppNav.show('lesson')"); p.evaluate('window.__answer.show()')
        p.locator('#input').fill('/tuhomnay'); p.click('#btnSend')
        p.wait_for_selector('#screen button:has-text("Nghe cả danh sách")', timeout=60000)
        p.locator('#screen button', has_text='Nghe cả danh sách').last.click()
        p.wait_for_selector('#screen .v6grid button.v6w', timeout=90000)
        chips = p.locator('#screen .v6grid').last.locator('button.v6w')
        words = [re.sub(r'^\d+', '', chips.nth(i).inner_text()).strip() for i in range(chips.count())]
        check('"Nghe cả danh sách": 1 audio cho 20 từ của ngày lộ trình, mỗi từ là một nút bấm', chips.count() == 20 and words[:3] == ['people', 'man', 'someone'], words[:4])
        check('Chỉ 1 lần gọi giọng đọc AI, các từ ngăn bằng khoảng nghỉ dài', len(LIST_TTS) == 1 and LIST_TTS[0][:2] == ['people', 'man'], len(LIST_TTS))
        check('Có dòng hướng dẫn "Bấm vào từ để nghe riêng từ đó"', 'Bấm vào từ' in p.inner_text('#screen .v6words'))
        st = p.evaluate("""(() => new Promise((res) => {
            const pl = [...document.querySelectorAll('#screen .aplayer')].pop();
            const chip = [...document.querySelectorAll('#screen .v6grid')].pop().querySelectorAll('button.v6w')[4];
            const a = pl.audio; const log = [];
            const t0 = performance.now();
            a.addEventListener('playing', () => log.push(['play', Math.round(a.currentTime * 1000)]));
            a.addEventListener('pause', () => { log.push(['pause', Math.round(a.currentTime * 1000), Math.round(performance.now() - t0)]); res({ log, on: chip.classList.contains('on'), dur: Math.round(a.duration * 1000) }); });
            chip.click();
            setTimeout(() => res({ log, timeout: true }), 6000);
        }))()""")
        log = st.get('log') or []
        start = next((x[1] for x in log if x[0] == 'play'), None)
        stop = next((x for x in log if x[0] == 'pause'), None)
        check('Bấm từ thứ 5 → phát từ giữa audio (không phải từ đầu bài)', start is not None and start > 2000, st)
        check('… và tự dừng sau đúng một từ (≤ 1,6 s)', stop is not None and 300 <= stop[2] <= 1600 and stop[1] - start <= 1600, st)
        p.screenshot(path=str(e2e.SHOTS / 'v6_list_audio.png'))
        before = len(LIST_TTS)
        n0 = p.locator('#screen .v6grid').count()
        p.evaluate('window.__answer.show()')
        p.locator('#input').fill('/tuhomnay'); p.click('#btnSend')
        p.wait_for_selector('#screen button:has-text("Nghe cả danh sách")', timeout=60000)
        p.locator('#screen button', has_text='Nghe cả danh sách').last.click()
        p.wait_for_timeout(5000)
        check('Bấm "Nghe cả danh sách" lần nữa → dùng lại audio đã có, không gọi giọng đọc AI', len(LIST_TTS) == before, len(LIST_TTS))

        p.evaluate("AppHost.openWebApp('/webapp/tu6000/', '6000')")
        fr = None
        end = time.time() + 40
        while time.time() < end:
            el = p.query_selector('#waFrame')
            fr = el.content_frame() if el else None
            try:
                if fr and 'vocab6000' in fr.url and fr.evaluate("document.readyState") == 'complete':
                    break
            except Exception:
                pass
            p.wait_for_timeout(300)
        res = fr.evaluate("""(async () => {
            const { Pron, Clips } = await import('./modules/pronunciation.js');
            const { Vocab } = await import('./modules/vocabulary.js');
            if (!Vocab.byId.size) await Vocab.init();
            await Clips.load(true);
            const said = [];
            const real = speechSynthesis.speak.bind(speechSynthesis);
            speechSynthesis.speak = (u) => { said.push(u.text); try { real(u); } catch (_) {} setTimeout(() => u.onend && u.onend(), 30); };
            const play = (w, o) => new Promise((res) => { const t = performance.now(); Pron.speak(w, { ...(o || {}), onend: (ok) => res({ ok, ms: Math.round(performance.now() - t) }) }); setTimeout(() => res({ timeout: true }), 5000); });
            const a = await play('people', { clip: true });
            const ttsAfterA = said.length;
            const clipSrc = Clips.audio ? String(Clips.audio.src).slice(0, 5) : '';
            const b = await play('people', { accent: 'uk', clip: true });
            const c = await play('reservation', { clip: true });
            const first = said.slice();
            said.length = 0;
            const d = await play('people');
            const other = said.slice();
            const e = Clips.find('woman');
            Clips.byWord.set('woman', { us: { key: 'd999us000000000000', s: 0, e: 500 } });
            said.length = 0;
            const f = await play('woman', { clip: true });
            const broken = said.slice();
            if (e) Clips.byWord.set('woman', { us: e });
            return { a, b, c, d, f, said: first, other, broken, ttsAfterA, clipSrc, has: !!Clips.find('nationality') };
        })()""")
        check('Thẻ học từng từ: từ đã có audio → phát đoạn của từ đó, không dùng giọng máy', res['a'].get('ok') and res['ttsAfterA'] == 0 and res['clipSrc'] == 'blob:' and 300 <= res['a']['ms'] <= 1600, res)
        check('Chọn Anh-Anh khi audio là Anh-Mỹ → dùng giọng máy Anh-Anh', res['said'][:1] == ['people'], res['said'])
        check('Từ chưa có audio (ngoài 20 từ) → vẫn dùng giọng máy', 'reservation' in res['said'], res['said'])
        check('Các màn khác (không phải học từng từ) vẫn dùng giọng máy luân phiên, kể cả từ đã có audio', res['other'] == ['people'], res['other'])
        check('Audio hỏng/không tải được → tự quay về giọng máy, không im lặng', res['broken'] == ['woman'] and res['f'] is not None and not res['f'].get('timeout'), res)
        check('Cả 20 từ đều có đoạn audio cho thẻ học', res['has'])
        check('Không có lỗi JS', not errs, ' | '.join(errs[:3]))
        b.close()
    srv.shutdown()
    print(f'\n{sum(results)}/{len(results)} passed')
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
