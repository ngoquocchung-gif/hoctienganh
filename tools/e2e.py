#!/usr/bin/env python3
"""End-to-end test of the built app (www/) in headless Chromium with a mocked Gemini.

    python3 tools/e2e.py
"""
import base64
import functools
import http.server
import io
import json
import re
import struct
import sys
import threading
import time
import wave
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent
WWW = APP / 'www'
PORT = 8765
SHOTS = APP / 'test-shots'
SHOTS.mkdir(exist_ok=True)
CALLS = []


def serve():
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def end_headers(self):
            self.send_header('Cache-Control', 'no-store')
            super().end_headers()
    H.extensions_map.update({'.wasm': 'application/wasm', '.js': 'text/javascript', '.mjs': 'text/javascript'})
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(H, directory=str(WWW)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv


def wav_bytes(seconds=0.6, rate=24000):
    bio = io.BytesIO()
    with wave.open(bio, 'wb') as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate)
        import math
        w.writeframes(b''.join(struct.pack('<h', int(3000 * math.sin(i / 8))) for i in range(int(seconds * rate))))
    return bio.getvalue()


def text_reply(obj):
    txt = obj if isinstance(obj, str) else json.dumps(obj, ensure_ascii=False)
    return {'candidates': [{'content': {'parts': [{'text': txt}], 'role': 'model'}, 'finishReason': 'STOP'}]}


def fake_gemini(prompt):
    p = prompt
    if 'vocabulary learning set' in p:
        return text_reply({'candidates': [{'word': 'reservation', 'meaning_vi': 'sự đặt chỗ', 'pronunciation_hint': '/ˌrezəˈveɪʃn/', 'example': 'I have a reservation for two.', 'mini_quiz': 'What do you need before visiting a busy restaurant?'}]})
    if 'grammar learning material' in p:
        return text_reply({'candidates': [{'topic_key': 'present perfect for experience', 'title': 'Present perfect – kinh nghiệm', 'explanation': 'Dùng để nói trải nghiệm.', 'structure': 'have/has + V3', 'examples': 'I have been to Hanoi.\nShe has tried pho.', 'common_mistake': 'I have went → I have gone', 'quiz': 'Have you ever ___ (see) snow?'}]})
    if 'multiple-choice questions' in p:
        qs = [{'question': f'Question {i}: choose the correct word', 'options': ['go', 'goes', 'went', 'gone'], 'answer': i % 4, 'explanation': 'Giải thích.'} for i in range(24)]
        return text_reply(qs)
    if 'listening comprehension lesson' in p:
        return text_reply({'title': 'At the bakery', 'topic': 'shopping', 'situation': 'buying bread',
                           'transcript': 'Good morning. I would like two loaves of brown bread and one croissant please. How much is that? That is five dollars. Here you are. Thank you, have a nice day. You too, see you tomorrow morning.',
                           'questions': [{'question': f'Q{i}?', 'options': ['A1', 'B1', 'C1', 'D1'], 'answer': 'ABCD'[i], 'explanation': 'Vì...'} for i in range(4)],
                           'vocabulary': [{'word': 'loaf', 'meaning': 'ổ bánh'}]})
    if 'writing challenge' in p:
        return text_reply({'title': 'Email to a friend', 'prompt_en': 'Write an email inviting a friend to dinner.', 'prompt_vi': 'Viết email mời bạn ăn tối.', 'requirements': ['60-80 words'], 'vocabulary': ['invite'], 'grammar_focus': 'would like'})
    if 'writing coach' in p:
        return text_reply({'corrected': 'I would like to invite you.', 'natural_version': "I'd love to invite you.", 'grammar_feedback': 'Tốt.', 'vocabulary_feedback': 'Ổn.', 'structure_feedback': 'Rõ.', 'style_feedback': 'Thân thiện.', 'spelling_feedback': 'Không lỗi.', 'strengths': 'Rõ ràng', 'improvements': 'Thêm chi tiết', 'model_answer': 'Hi Tom, ...', 'next_task': 'Viết lại', 'score_10': 7.5})
    if 'speaking challenge' in p:
        return text_reply({'title': 'Weekend plans', 'a_prompt_en': 'Tell me about your plans for this weekend.', 'prompt_vi': 'Kể về kế hoạch cuối tuần.', 'followups': ['Who with?'], 'vocabulary': ['plan'], 'grammar_focus': 'going to'})
    if 'speaking coach' in p:
        return text_reply({'transcript': 'I go to beach yesterday', 'corrected': 'I went to the beach yesterday', 'natural_version': 'I went to the beach yesterday.', 'grammar_feedback': 'Dùng quá khứ.', 'vocabulary_feedback': 'Ổn', 'pronunciation_feedback': 'Rõ', 'fluency_feedback': 'Khá', 'encouragement': 'Tốt lắm!', 'retry_sentence': 'I went to the beach yesterday.', 'score_10': 6, 'cefr_estimate': 'A2', 'mistakes': [{'learner_said': 'I go to beach yesterday', 'corrected': 'I went to the beach yesterday', 'error_type': 'tense', 'pattern': 'past simple', 'explanation': 'Quá khứ', 'impact': 'noticeable'}], 'pronunciation_issues': []})
    if 'sentence' in p.lower() and 'verdict' in p.lower():
        return text_reply({'grammar_ok': True, 'meaning_ok': True, 'naturalness': 4, 'context_ok': True, 'corrected': '', 'better': '', 'errors': [], 'feedback_vi': 'Tốt'})
    return text_reply({'ok': True, 'text': 'Hello!'})


def route_google(route):
    req = route.request
    url = req.url
    CALLS.append(url.split('?')[0].split('/')[-1])
    try:
        body = req.post_data_json if req.method == 'POST' else None
    except Exception:
        body = None
    if '/interactions' in url:
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'output_audio': {'data': base64.b64encode(wav_bytes()).decode()}}))
    if ':generateContent' in url:
        prompt = ''
        try:
            prompt = '\n'.join(pp.get('text', '') for pp in body['contents'][0]['parts'])
        except Exception:
            pass
        return route.fulfill(status=200, content_type='application/json', body=json.dumps(fake_gemini(prompt)))
    if '/models' in url:
        return route.fulfill(status=200, content_type='application/json', body=json.dumps({'models': [{'name': 'models/x'}]}))
    return route.fulfill(status=404, body='{}')


def main():
    srv = serve()
    errors = []
    results = []

    def check(name, ok, detail=''):
        results.append((name, bool(ok), detail))
        print(('✅' if ok else '❌'), name, detail)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        ctx = browser.new_context(viewport={'width': 400, 'height': 860}, permissions=['microphone'])
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), route_google)
        page = ctx.new_page()
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: m.type == 'error' and errors.append('console: ' + m.text))
        t0 = time.time()
        page.goto(f'http://127.0.0.1:{PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        check('Khởi động runtime Python', True, f'{time.time() - t0:.1f}s')
        page.wait_for_selector('#oName', timeout=10000)
        page.fill('#oName', 'Chung')
        page.fill('#oKey', 'AIzaSyTEST_KEY_1234567890abcdef')
        page.click('#oGo')
        page.wait_for_selector('text=ENGLISH COACH AI', timeout=60000)
        check('Onboarding → /start hiện trang chính của bot', True)
        page.screenshot(path=str(SHOTS / '01_home.png'))

        def last_bot_text():
            return page.locator('.row.bot .body').last.inner_text()

        def tap(label, wait_text=None, timeout=60000):
            page.locator('.kb button', has_text=label).last.click()
            if wait_text:
                page.wait_for_selector(f'text={wait_text}', timeout=timeout)

        tap('🧠 Từ vựng', 'Học từ mới')
        tap('📚 Học từ mới', 'text=✨ TỪ MỚI'.split('=',1)[1])
        check('Từ vựng: Gemini tạo từ mới và lưu kho', page.locator('.row.bot .body', has_text='reservation').count() >= 1)
        tap('🔊 Nghe phát âm')
        page.wait_for_selector('.row.bot .player', timeout=60000)
        check('TTS Gemini → tin audio trong chat', page.locator('.row.bot .player').count() >= 1)
        page.screenshot(path=str(SHOTS / '02_vocab.png'))

        page.locator('#input').fill('/grammar')
        page.click('#btnSend')
        page.wait_for_selector('text=CHỦ ĐIỂM MỚI', timeout=60000)
        check('Ngữ pháp /grammar', 'Present perfect' in page.content())

        page.locator('#input').fill('/quiz')
        page.click('#btnSend')
        page.wait_for_selector('text=QUIZ', timeout=60000)
        page.locator('.kb button', has_text='A. go').last.click()
        page.wait_for_selector('text=Điểm hiện tại', timeout=30000)
        check('Quiz: trả lời và chấm', True)

        page.locator('#input').fill('/writing')
        page.click('#btnSend')
        tap('📧 Email', 'Writing task')
        page.locator('#input').fill('Hi Tom, I want invite you to dinner on Saturday at my house. We can cook together.')
        page.click('#btnSend')
        page.wait_for_selector('text=KẾT QUẢ BÀI VIẾT', timeout=60000)
        check('Luyện viết: chấm bài', '7.5/10' in page.content())

        page.locator('#input').fill('/listening')
        page.click('#btnSend')
        tap('▶️ Bài nghe mới')
        page.wait_for_selector('text=At the bakery', timeout=90000)
        tap('📝 Bắt đầu câu hỏi', 'CÂU 1/4')
        check('Luyện nghe: bài nghe + câu hỏi', True)
        page.screenshot(path=str(SHOTS / '03_listening.png'))

        page.locator('#input').fill('/tu6000')
        page.click('#btnSend')
        page.wait_for_selector('text=6000 TỪ VỰNG GIAO TIẾP', timeout=30000)
        tap('📨 Từ của hôm nay')
        page.wait_for_timeout(2500)
        check('6000 từ: danh sách từ hôm nay', '#tu6000' in page.content())

        # WebApp: Mindmap in server mode backed by the on-device bot DB
        page.locator('.kb button', has_text='Mở Mindmap 6000 từ').last.click()
        page.wait_for_selector('#webapp:not([hidden])', timeout=10000)
        frame = page.frame_locator('#waFrame')
        frame.locator('body').wait_for(timeout=20000)
        page.wait_for_timeout(6000)
        page.screenshot(path=str(SHOTS / '04_mindmap.png'))
        fr = page.frame(url=re.compile(r'vocab6000'))
        mode = fr.evaluate('import("./modules/storage.js").then(m=>m.Store.mode)') if fr else None
        check('Mindmap 6000 từ mở trong app (chế độ đồng bộ với DB trên máy)', mode == 'server', f'mode={mode}')
        page.click('#waClose')

        # VIP area (IELTS/SAT, teacher) uses /api/vip/* on device
        page.locator('#input').fill('/start')
        page.click('#btnSend')
        page.wait_for_timeout(1500)
        page.locator('.kb button', has_text='IELTS & SAT').last.click()
        page.wait_for_timeout(5000)
        fr = page.frame(url=re.compile(r'vip\.html'))
        page.screenshot(path=str(SHOTS / '05_vip.png'))
        txt = fr.inner_text('body') if fr else ''
        check('Khu VIP IELTS & SAT mở được, xác thực VIP trên máy', fr is not None and 'không thể' not in txt.lower()[:400], txt[:120].replace('\n', ' '))
        page.click('#waClose')

        # Voice message -> bot speaking coach (Gemini audio feedback; Live reply optional)
        page.locator('#input').fill('/start')
        page.click('#btnSend')
        page.wait_for_timeout(1000)
        page.click('#btnMic')
        page.wait_for_selector('#recBar:not([hidden])', timeout=10000)
        page.wait_for_timeout(2500)
        page.click('#recSend')
        page.wait_for_selector('text=SPEAKING FEEDBACK', timeout=90000)
        fb = page.locator('.row.bot .body', has_text='SPEAKING FEEDBACK').last.inner_text()
        check('Gửi voice → bot chấm nói (transcript, sửa lỗi, điểm)', 'I went to the beach' in fb and '6/10' in fb)
        page.wait_for_timeout(3000)
        page.screenshot(path=str(SHOTS / '05b_voice.png'))

        # Persistence: reload app, chat history + learner DB survive
        n_before = page.locator('.row').count()
        page.reload()
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        page.wait_for_timeout(800)
        n_after = page.locator('.row').count()
        check('Lịch sử chat còn nguyên sau khi mở lại app', n_after >= n_before and n_before > 5, f'{n_before}→{n_after}')
        page.locator('#input').fill('/vocab')
        page.locator('#btnCommands')
        page.evaluate("document.querySelector('#input').value=''")
        page.locator('.kb button', has_text='📊 Kho từ vựng').last.click() if page.locator('.kb button', has_text='📊 Kho từ vựng').count() else None
        page.locator('#input').fill('/start')
        page.click('#btnSend')
        page.wait_for_timeout(1200)
        tap('🧠 Từ vựng', 'Học từ mới')
        tap('📊 Kho từ vựng', 'KHO TỪ VỰNG CÁ NHÂN')
        check('CSDL SQLite bền vững sau khi mở lại (kho từ còn từ đã học)', 'Tổng số: 1' in page.locator('.row.bot .body').last.inner_text() or 'Tổng số: 2' in page.locator('.row.bot .body').last.inner_text(), page.locator('.row.bot .body').last.inner_text()[:80].replace('\n', ' '))

        # Search old lessons like Telegram search
        page.click('#btnSearch')
        page.fill('#searchInput', 'reservation')
        page.wait_for_timeout(500)
        check('Tìm lại bài cũ trong khung chat', page.locator('#searchResults .r').count() >= 1)
        page.screenshot(path=str(SHOTS / '06_search.png'))
        browser.close()
    srv.shutdown()
    real_err = [e for e in errors if 'favicon' not in e]
    print('\nGemini calls:', len(CALLS), sorted(set(CALLS)))
    if real_err:
        print('JS errors:', *real_err[:15], sep='\n  ')
    failed = [r for r in results if not r[1]]
    print(f'\n{len(results) - len(failed)}/{len(results)} passed')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
