#!/usr/bin/env python3
"""Test trình duyệt: chọn giáo viên & giọng đọc ở Gặp giáo viên (07/12/2026 – đợt 18).

    python3 tools/build.py bot && python3 tools/e2e_teacher_voice.py [port]

- Khung "Lựa chọn trình độ khi nói chuyện" gọn lại: không còn 2 dòng mô tả trình độ, có dòng "Cô Lily · giọng Aoede · Đổi".
- Bảng trượt Giáo viên & giọng đọc: Cô Lily (14 giọng nữ) / Thầy Leo (16 giọng nam), chọn giọng lưu ngay, ▶ nghe thử (TTS giả lập).
- Chọn Thầy Leo + Puck → đóng bảng, trang tải lại: ảnh động leo_idle / leo_talk ở mọi chỗ, chữ "Thầy Leo" thay "Cô Lily".
- Yêu cầu /api/ của trang mang header X-App-Teacher = leo:Puck (máy chủ dùng cho Live + bài học chữ).
- Vỏ app: thẻ giáo viên Trang chủ đổi ảnh + tên; chọn lại Cô Lily thì đổi về. Không lỗi JS.
- (đợt 19) Hai nút "Trò chuyện với cô Lily theo chủ đề" / "Học ngữ pháp với cô Lily" → chọn Leo thì thành "thầy Leo".
- (đợt 19) ▶ Nghe thử = lời chào 2 thứ tiếng. Đường chính là Gemini Live (WebSocket GIẢ trong test: ok / fail / chatty / hang): đúng model + giọng,
  gửi 2 câu en + vi, không gọi TTS. Live lỗi hoặc đọc lạc đề → chỉ báo lỗi, TUYỆT ĐỐI KHÔNG dùng TTS (giữ lượt TTS miễn phí của app); nghe lại → dùng bản đã lưu.
"""
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8785


def main():
    e2e.serve()
    results = []

    def check(name, ok, detail=''):
        results.append((name, bool(ok)))
        print(('✅' if ok else '❌'), name, detail)

    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(viewport={'width': 400, 'height': 860})
        # Gemini Live GIẢ (WebSocket): chế độ lấy từ localStorage.__fake_live = ok | fail | chatty | hang (mặc định fail)
        ctx.add_init_script("""(() => {
          const Real = window.WebSocket;
          const b64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
          function Fake(url) {
            if (!/generativelanguage/.test(String(url))) return new Real(url);
            const self = this, mode = localStorage.getItem('__fake_live') || 'fail';
            self.readyState = 0; self.sent = []; self.mode = mode;
            (window.__fakeLive = window.__fakeLive || []).push({ url: String(url).replace(/key=.*/, 'key=…'), mode, sent: self.sent });
            setTimeout(() => {
              if (mode === 'fail') { self.readyState = 3; self.onclose && self.onclose({ code: 1008, reason: 'API key not valid' }); return; }
              self.readyState = 1; self.onopen && self.onopen({});
            }, 10);
          }
          const emit = (ws, o) => setTimeout(() => ws.onmessage && ws.onmessage({ data: JSON.stringify(o) }), 5);
          Fake.prototype.send = function (d) {
            const m = JSON.parse(d); this.sent.push(m);
            if (this.mode === 'hang') return;
            if (m.setup) { emit(this, { setupComplete: {} }); return; }
            if (m.clientContent) {
              const t = m.clientContent.turns[0].parts[0].text, q = (t.match(/"([\\s\\S]*)"\\s*$/) || [])[1] || '';
              const said = this.mode === 'chatty' ? 'Sure! Here is a long unrelated answer about the weather in another city that you never asked for at all' : q;
              const pcm = new Uint8Array(24000 * 2 * 0.8); for (let i = 0; i < pcm.length; i += 2) { const v = Math.round(Math.sin(i / 40) * 6000); pcm[i] = v & 255; pcm[i + 1] = (v >> 8) & 255; }
              emit(this, { serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: b64(pcm) } }] }, outputTranscription: { text: said } } });
              setTimeout(() => emit(this, { serverContent: { turnComplete: true } }), 20);
            }
          };
          Fake.prototype.close = function () { this.readyState = 3; };
          Fake.CONNECTING = 0; Fake.OPEN = 1; Fake.CLOSING = 2; Fake.CLOSED = 3;
          window.WebSocket = Fake;
        })();""")
        tts_req = []

        def route(r):
            q = r.request
            if ':generateContent' in q.url and '-tts:' in q.url:
                try:
                    b = q.post_data_json
                    sc = b['generationConfig']['speechConfig']
                    tts_req.append({'lang': sc.get('languageCode'), 'voice': sc['voiceConfig']['prebuiltVoiceConfig']['voiceName'], 'text': b['contents'][0]['parts'][0]['text']})
                except Exception:  # noqa: BLE001
                    pass
            return e2e.route_google(r)

        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), route)
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errs.append('console: ' + m.text))
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        page.wait_for_selector('#oName', timeout=15000)
        page.fill('#oName', 'Chung'); page.fill('#oKey', 'AIzaSyTEST' + '1' * 30); page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        e2e.wait_js(page, '!!(window.AppHost && AppHost.build)', 20000)
        page.wait_for_timeout(1500)

        def frame():
            el = page.query_selector('#waFrame')
            return el.content_frame() if el else None

        def wait_frame(expr, timeout=25000):
            end = time.time() + timeout / 1000
            while True:
                fr = frame()
                try:
                    if fr and fr.url != 'about:blank' and fr.evaluate('document.readyState') == 'complete' and fr.evaluate(expr):
                        return fr
                except Exception:  # noqa: BLE001
                    pass
                if time.time() > end:
                    raise TimeoutError('wait_frame: ' + expr[:80])
                page.wait_for_timeout(200)

        page.evaluate("AppHost.openWebApp('/webapp/vip?teacher=1')")
        fr = wait_frame('!!window.TeacherRoom')
        page.wait_for_timeout(800)
        lab = fr.evaluate("({ t: document.querySelector('#trOpenTopics > b').textContent, g: document.querySelector('#trOpenGrammar > b').textContent })")
        check('Đang là Cô Lily: nút "Trò chuyện với cô Lily theo chủ đề" và "Học ngữ pháp với cô Lily"',
              lab['t'] == 'Trò chuyện với cô Lily theo chủ đề' and lab['g'] == 'Học ngữ pháp với cô Lily', str(lab))
        fr.evaluate("TeacherRoom.openGrammar()"); page.wait_for_timeout(600)
        gl = fr.evaluate("document.getElementById('trGrammar').getAttribute('aria-label')")
        check('Bảng ngữ pháp có tên "Học ngữ pháp với cô Lily"', gl == 'Học ngữ pháp với cô Lily', gl)
        box = fr.evaluate("""(() => { const b = document.querySelector('#trGrammar .tr-lvl'); return b ? { hint: !!b.querySelector('.tr-lvl-hint'), src: !!b.querySelector('.tr-lvl-src'),
            teach: (b.querySelector('.tr-teach') || {}).textContent || '', img: (b.querySelector('.tr-teach img') || {}).src || '', h: Math.round(b.getBoundingClientRect().height) } : null; })()""")
        check('Khung trình độ gọn: bỏ 2 dòng mô tả, thay bằng dòng "Cô Lily · giọng Aoede · Đổi" có ảnh Lily',
              box and not box['hint'] and not box['src'] and 'Cô Lily · giọng Aoede' in box['teach'] and 'Đổi' in box['teach'] and 'lily_' in box['img'], str(box))
        page.wait_for_timeout(300); page.screenshot(path=str(e2e.SHOTS / 'teacher_voice_row.png'))

        fr.click('#trGrammar .tr-teach'); page.wait_for_timeout(500)
        st = fr.evaluate("""(() => ({ open: !document.getElementById('trVoiceSheet').hidden, who: [...document.querySelectorAll('#trVoiceSheet .tr-who')].map(x => x.dataset.who),
            on: (document.querySelector('#trVoiceSheet .tr-who.on') || {}).dataset?.who, n: document.querySelectorAll('#trVoiceSheet .tr-voice').length,
            cur: (document.querySelector('#trVoiceSheet .tr-voice.on [data-voice]') || {}).dataset?.voice }))()""")
        check('Bảng Giáo viên & giọng đọc: Cô Lily / Thầy Leo, đang chọn Lily, 14 giọng nữ, đang dùng Aoede',
              st['open'] and st['who'] == ['lily', 'leo'] and st['on'] == 'lily' and st['n'] == 14 and st['cur'] == 'Aoede', str(st))
        page.wait_for_timeout(300); page.screenshot(path=str(e2e.SHOTS / 'teacher_voice_sheet_lily.png'))
        fr.click('#trVoiceSheet [data-voice="Kore"]'); page.wait_for_timeout(200)
        saved = fr.evaluate("JSON.parse(localStorage.getItem('english_coach_teacher'))")
        check('Chọn giọng Kore → lưu ngay', saved == {'t': 'lily', 'v': {'lily': 'Kore'}} and fr.evaluate("document.querySelector('#trVoiceSheet .tr-voice.on [data-voice]').dataset.voice") == 'Kore', str(saved))
        # Live GIẢ đang ở chế độ "fail" (key bị từ chối): ▶ chỉ được báo lỗi, TUYỆT ĐỐI không gọi TTS
        fr.click('#trVoiceSheet [data-play="Kore"]')
        end = time.time() + 15
        while time.time() < end and fr.evaluate("!!document.querySelector('#trVoiceSheet .tr-v-play.busy')"):
            page.wait_for_timeout(200)
        page.wait_for_timeout(500)
        tip = fr.inner_text('#trVoiceTip')
        check('Live lỗi (key bị từ chối) → CHỈ báo lỗi + gợi ý bấm lại, KHÔNG gọi TTS (0 yêu cầu TTS)',
              len(tts_req) == 0 and '⚠️ Chưa nghe thử được bằng Gemini Live' in tip and 'thử lại' in tip and 'TTS' not in tip, f'TTS={len(tts_req)} | {tip[:110]}'.replace('\n', ' '))
        check('Sau khi lỗi nút ▶ không bị kẹt ở trạng thái đang tải', fr.evaluate("!document.querySelector('#trVoiceSheet .tr-v-play.busy')"))

        def play_voice(frm, voice):
            frm.click('#trVoiceSheet [data-play="%s"]' % voice)
            end_t = time.time() + 15
            while time.time() < end_t and frm.evaluate("!!document.querySelector('#trVoiceSheet .tr-v-play.busy')"):
                page.wait_for_timeout(150)
            page.wait_for_timeout(400)
            return frm.inner_text('#trVoiceTip')

        def live_log(frm):
            return frm.evaluate("(window.__fakeLive || []).map(x => ({ mode: x.mode, url: x.url, sent: x.sent }))")

        # ---- Gemini Live (giả): đường chính của ▶ Nghe thử
        page.evaluate("localStorage.setItem('__fake_live', 'ok')")
        n_before = len(tts_req); fr.evaluate("window.__fakeLive = []")
        tip = play_voice(fr, 'Leda')
        lg = live_log(fr); one = lg[0] if lg else {}
        setup = next((m['setup'] for m in one.get('sent', []) if 'setup' in m), {}); turns = [m['clientContent']['turns'][0]['parts'][0]['text'] for m in one.get('sent', []) if 'clientContent' in m]
        check('Live ▶ Leda: mở 1 phiên Live, đúng giọng Leda, phản hồi AUDIO, model Live, không gọi TTS',
              len(lg) == 1 and setup.get('generationConfig', {}).get('speechConfig', {}).get('voiceConfig', {}).get('prebuiltVoiceConfig', {}).get('voiceName') == 'Leda'
              and setup.get('generationConfig', {}).get('responseModalities') == ['AUDIO'] and 'live' in setup.get('model', '') and len(tts_req) == n_before,
              f"{len(lg)} phiên | {setup.get('model')} | TTS {n_before}→{len(tts_req)}")
        check('Live gửi lần lượt 2 câu: tiếng Anh ("I\'m Lily") rồi tiếng Việt ("Cô là Lily"), có dặn "đọc nguyên văn"',
              len(turns) == 2 and "I'm Lily" in turns[0] and 'Cô là Lily' in turns[1] and 'exactly as written' in turns[0] and 'voice sampler' in str(setup.get('systemInstruction')),
              ' || '.join(t[:60] for t in turns))
        check('Bảng hiện "🎙️ Giọng Gemini Live" + 2 dòng 🇬🇧/🇻🇳, không báo lỗi', 'Giọng Gemini Live' in tip and '🇬🇧' in tip and '🇻🇳' in tip and '⚠️' not in tip, tip[:90].replace('\n', ' '))
        n_live = len(live_log(fr)); tip2 = play_voice(fr, 'Leda')
        check('Live: nghe lại cùng giọng → dùng bản đã lưu, không mở thêm phiên', len(live_log(fr)) == n_live and 'Giọng Gemini Live' in tip2, f'{n_live} → {len(live_log(fr))}')

        page.evaluate("localStorage.setItem('__fake_live', 'chatty')")
        n_before = len(tts_req); fr.evaluate("window.__fakeLive = []")
        tip = play_voice(fr, 'Zephyr')
        check('Live nói lạc đề (thêm lời, không đọc nguyên văn) → loại bỏ, báo lỗi và KHÔNG dùng TTS',
              len(tts_req) == n_before and 'không đúng' in tip and '⚠️' in tip and 'Giọng Gemini Live' not in tip,
              f"TTS {n_before}→{len(tts_req)} | {tip[:100]}".replace('\n', ' '))
        page.evaluate("localStorage.setItem('__fake_live', 'hang')")
        t0 = time.time()
        res = fr.evaluate("""(async () => { try { await LiveTeacherClient.speakPreview({ keys: ['AIzaSyTEST'], models: ['gemini-3.8-live'], voice: 'Kore', texts: ['Hello there'], timeoutMs: 3500 }); return 'resolved'; } catch (e) { return String(e.message); } })()""")
        dt = time.time() - t0
        check('Live treo (không trả lời setup) → quá hạn ~3,5 giây rồi báo lỗi (không dùng TTS), không treo mãi', 'quá chậm' in res and dt < 9, f'{dt:.1f}s | {res[:60]}')
        page.evaluate("localStorage.setItem('__fake_live', 'fail')")

        fr.click('#trVoiceSheet [data-who="leo"]'); page.wait_for_timeout(300)
        st = fr.evaluate("""(() => ({ on: (document.querySelector('#trVoiceSheet .tr-who.on') || {}).dataset?.who, n: document.querySelectorAll('#trVoiceSheet .tr-voice').length,
            cur: (document.querySelector('#trVoiceSheet .tr-voice.on [data-voice]') || {}).dataset?.voice, names: [...document.querySelectorAll('#trVoiceSheet [data-voice]')].map(x => x.dataset.voice) }))()""")
        check('Chọn Thầy Leo → 16 giọng nam, mặc định Charon', st['on'] == 'leo' and st['n'] == 16 and st['cur'] == 'Charon' and 'Aoede' not in st['names'] and 'Puck' in st['names'], str(st))
        fr.click('#trVoiceSheet [data-voice="Puck"]'); page.wait_for_timeout(200)
        n_before = len(tts_req)
        tip = play_voice(fr, 'Puck')   # Live giả đang "fail"
        check('Thầy Leo ▶ Puck khi Live lỗi: báo lỗi, không dùng TTS', len(tts_req) == n_before and '⚠️' in tip, tip[:80].replace('\n', ' '))
        page.evaluate("localStorage.setItem('__fake_live', 'ok')")
        fr.evaluate("window.__fakeLive = []"); n_before = len(tts_req)
        fr.click('#trVoiceSheet [data-voice="Fenrir"]'); page.wait_for_timeout(200)
        tip = play_voice(fr, 'Fenrir')
        lg = live_log(fr); one = lg[0] if lg else {}
        setup = next((m['setup'] for m in one.get('sent', []) if 'setup' in m), {}); turns = [m['clientContent']['turns'][0]['parts'][0]['text'] for m in one.get('sent', []) if 'clientContent' in m]
        check('Thầy Leo ▶ Fenrir bằng Live: đúng giọng Fenrir, "I\'m Leo" + "Thầy là Leo", không gọi TTS',
              setup.get('generationConfig', {}).get('speechConfig', {}).get('voiceConfig', {}).get('prebuiltVoiceConfig', {}).get('voiceName') == 'Fenrir'
              and len(turns) == 2 and "I'm Leo" in turns[0] and 'Thầy là Leo' in turns[1] and len(tts_req) == n_before and 'Giọng Gemini Live' in tip,
              ' || '.join(t[:50] for t in turns))
        page.evaluate("localStorage.setItem('__fake_live', 'fail')")
        fr.click('#trVoiceSheet [data-voice="Puck"]'); page.wait_for_timeout(200)
        page.wait_for_timeout(300); page.screenshot(path=str(e2e.SHOTS / 'teacher_voice_sheet_leo.png'))
        fr.click('#trVoiceSheet .tr-start')
        page.wait_for_timeout(1500)
        fr = wait_frame('!!window.TeacherRoom')
        page.wait_for_timeout(1000)
        info = fr.evaluate("""(() => ({ ava: [...document.querySelectorAll('[data-ava] img')].map(i => i.getAttribute('src')),
            imgs: [...document.querySelectorAll('img')].map(i => i.getAttribute('src') || '').filter(s => /lily_|leo_/.test(s)),
            lily: /Lily/.test(document.body.innerText), leo: /Thầy Leo/.test(document.body.innerText), hero: (document.querySelector('#trHome .tr-hero') || {}).innerText || '' }))()""")
        check('Đóng bảng → trang tải lại với Thầy Leo: ảnh động leo_idle ở mọi chỗ, không còn ảnh Lily',
              info['ava'] and all(s.startswith('leo_') for s in info['ava']) and info['imgs'] and not any('lily_' in s for s in info['imgs']), str(info['imgs'][:6]))
        check('Chữ trong phòng giáo viên: "Thầy Leo", không còn "Lily"', info['leo'] and not info['lily'], info['hero'][:80].replace('\n', ' '))
        lab = fr.evaluate("({ t: document.querySelector('#trOpenTopics > b').textContent, g: document.querySelector('#trOpenGrammar > b').textContent })")
        check('Đang là Thầy Leo: nút "Trò chuyện với thầy Leo theo chủ đề" và "Học ngữ pháp với thầy Leo"',
              lab['t'] == 'Trò chuyện với thầy Leo theo chủ đề' and lab['g'] == 'Học ngữ pháp với thầy Leo', str(lab))
        page.wait_for_timeout(300); page.screenshot(path=str(e2e.SHOTS / 'teacher_leo_home.png'))
        fr.evaluate("TeacherRoom.openGrammar()"); page.wait_for_timeout(500)
        fr.click('#trGrammar .tr-teach'); page.wait_for_timeout(400)
        names = fr.evaluate("[...document.querySelectorAll('#trVoiceSheet .tr-who b')].map(b => b.textContent)")
        row = fr.evaluate("(document.querySelector('#trGrammar .tr-teach') || {}).textContent || ''")
        check('Mở lại bảng khi đang là Leo: vẫn hiện đúng "Cô Lily" và "Thầy Leo" (không bị đổi chữ), dòng ghi "Thầy Leo · giọng Puck"',
              names == ['Cô Lily', 'Thầy Leo'] and 'Thầy Leo · giọng Puck' in row, f'{names} | {row[:40]}')
        fr.evaluate("document.querySelector('#trVoiceSheet [data-close]').click()"); page.wait_for_timeout(400)
        fr.evaluate("document.querySelectorAll('.tr-sheet').forEach(s => s.hidden = true)")
        fr.evaluate("TeacherRoom.show('call')"); page.wait_for_timeout(500)
        call = fr.evaluate("[...document.querySelectorAll('#trHalo img')].map(i => i.getAttribute('src'))")
        check('Màn cuộc gọi: leo_idle (đang nghe) + leo_talk (đang nói) chồng nhau', call == ['leo_idle.webp', 'leo_talk.webp'], str(call))
        fr.evaluate("document.getElementById('trHalo').classList.add('speaking')"); page.wait_for_timeout(300)
        op = fr.evaluate("getComputedStyle(document.querySelector('#trHalo .ava-talk')).opacity")
        check('Khi giáo viên nói (.speaking) → hiện leo_talk (mấp máy môi)', op == '1', op)
        page.screenshot(path=str(e2e.SHOTS / 'teacher_leo_call.png'))
        fr.evaluate("document.getElementById('trHalo').classList.remove('speaking'); TeacherRoom.show('home')")

        # header gửi lên máy chủ trong app
        page.evaluate("""window.__hdr = null; (() => { const f = AppHost.apiFetch; AppHost.apiFetch = (req) => { if (/\\/api\\/vip\\/access/.test(req.url)) window.__hdr = req.headers['x-app-teacher']; return f(req); }; })()""")
        fr.evaluate("fetch('/api/vip/access').catch(() => {})"); page.wait_for_timeout(800)
        check('Yêu cầu /api/ của trang mang header X-App-Teacher = leo:Puck', page.evaluate('window.__hdr') == 'leo:Puck', str(page.evaluate('window.__hdr')))
        title_img = page.evaluate("(document.querySelector('#waTitle img') || {}).getAttribute?.('src') || ''")
        page.click('#waClose'); page.wait_for_timeout(500)
        card = page.evaluate("({ src: document.querySelector('.teacher-card img.t-ava').getAttribute('src'), txt: document.querySelector('.teacher-card').innerText })")
        check('Vỏ app: thẻ giáo viên Trang chủ đổi sang ảnh Leo + "Nói chuyện với thầy Leo"; tiêu đề trang dùng ảnh Leo',
              'leo_idle' in card['src'] and 'thầy Leo' in card['txt'] and 'leo_avatar' in title_img, f"title_img={title_img!r}")
        page.screenshot(path=str(e2e.SHOTS / 'teacher_leo_shell.png'))
        page.evaluate("AppGuide('tutor')"); page.wait_for_timeout(800)
        g = page.evaluate("document.getElementById('guideBody').textContent")
        check('Hướng dẫn (nói về cả hai giáo viên) không bị đổi chữ khi đang là Leo', 'Cô Lily (14 giọng nữ) hoặc Thầy Leo (16 giọng nam)' in g, g[g.find('Chọn giáo viên'):][:90].replace('\n', ' '))
        page.evaluate("AppNav.show('home')"); page.wait_for_timeout(300)
        page.evaluate("localStorage.setItem('english_coach_teacher', JSON.stringify({ t: 'lily', v: { lily: 'Kore', leo: 'Puck' } })); AppHost.teacherChanged()")
        page.wait_for_timeout(300)
        card = page.evaluate("({ src: document.querySelector('.teacher-card img.t-ava').getAttribute('src'), txt: document.querySelector('.teacher-card').innerText })")
        check('Chọn lại Cô Lily → vỏ app đổi về ảnh + tên Lily (giọng Leo vẫn nhớ Puck)', 'lily_idle' in card['src'] and 'cô Lily' in card['txt'], str(card))

        check('Cả bộ test nghe thử (Lily + Leo, Live ok/lỗi/lạc đề/treo): tổng 0 yêu cầu TTS', len(tts_req) == 0, f'{len(tts_req)} yêu cầu TTS')
        bad = [e for e in errs if 'favicon' not in e]
        check('Không lỗi JS', not bad, '; '.join(bad)[:300])
        b.close()

    ok = sum(1 for _, x in results if x)
    print(f'\n{ok}/{len(results)} kiểm tra đạt')
    sys.exit(0 if ok == len(results) else 1)


if __name__ == '__main__':
    main()
