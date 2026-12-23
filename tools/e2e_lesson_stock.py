#!/usr/bin/env python3
import hashlib
import json
import os
import re
import secrets
import subprocess
import sys
import time
import types
import urllib.request
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(APP / 'tools'), str(APP / 'bot'), str(APP / 'pyshims')]
sys.modules.setdefault('appbridge', types.ModuleType('appbridge'))
import logging
logging.disable(logging.CRITICAL)
import e2e
import e2e_community
from system import community_library as cl
from playwright.sync_api import sync_playwright

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8793
LIB = json.loads((APP / 'www' / 'app.config.json').read_text(encoding='utf-8')).get('community', {}).get('url', '')
VI = json.loads((APP / 'bot' / 'i18n' / 'vi' / 'app.json').read_text(encoding='utf-8'))
TOPICS = [('The {} desk', w) for w in ('hotel', 'museum', 'library', 'bank', 'airport', 'clinic', 'bakery', 'cinema', 'garage', 'market', 'school', 'theatre', 'harbour', 'stadium')]
WORDS = {'hotel': 'pillow blanket lobby suitcase', 'museum': 'painting statue gallery guide', 'library': 'novel shelf borrow quiet', 'bank': 'account cash coin loan', 'airport': 'runway boarding luggage pilot',
         'clinic': 'nurse bandage fever doctor', 'bakery': 'bread flour oven cake', 'cinema': 'screen popcorn trailer seat', 'garage': 'engine tyre brake mechanic', 'market': 'onion carrot basket vendor',
         'school': 'pencil teacher homework desk', 'theatre': 'stage actor curtain applause', 'harbour': 'ship anchor sailor wave', 'stadium': 'referee goal whistle crowd'}


def main():
    if not LIB:
        print('Cần build với COMMUNITY_LIBRARY_URL=https://lib.e2e.workers.dev')
        sys.exit(2)
    port = e2e_community.free_port()
    env = dict(os.environ, INSTALL_SALT=secrets.token_hex(16), ADMIN_TOKEN=secrets.token_hex(16))
    srv = subprocess.Popen(['node', '--no-warnings', str(APP / 'tools' / 'community-library-worker' / 'dev_server.mjs'), str(port)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.STDOUT)
    base = f'http://127.0.0.1:{port}'
    results, hits, net = [], [], {'on': True}

    def check(ok, msg, extra=''):
        results.append(bool(ok))
        print(('✅ ' if ok else '❌ ') + msg, '' if ok else extra)

    def http(method, path, body=None, mime='application/json', who='seed-install-000001'):
        data = body if isinstance(body, bytes) else (json.dumps(body).encode() if body is not None else None)
        req = urllib.request.Request(base + path if path.startswith('/') else path, data=data, method=method, headers={'content-type': mime, 'x-install-id': who})
        return json.loads(urllib.request.urlopen(req, timeout=15).read())

    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(base + '/health', timeout=1).read()
                break
            except Exception:
                time.sleep(0.2)
        mids = []
        for i, (title, place) in enumerate(TOPICS):
            w = WORDS[place].split()
            doc = e2e_community.lesson(title.format(place), place, w)
            doc['situations'][0]['dialogue'] += [{'speaker': 'Guest', 'gender': 'male', 'text': f'The {a} beside the {b} looks wonderful in this {place}.'} for a, b in zip(w, w[1:])]
            r = http('POST', '/v1/library/master/publish', cl.master_payload('lesson', doc, 'A1' if i < 12 else 'A2', 'vi')[0], who=f'seed-install-{i:06d}')
            mids.append(r.get('master_lesson_id', ''))
        check(len(set(mids)) == 14 and all(mids), 'máy chủ thư viện cục bộ có 12 bài A1, 2 bài A2', mids)
        wav = e2e.wav_bytes(1.0, 16000)
        for i, mid in enumerate(mids[:12]):
            who = f'seed-install-{i:06d}'
            tl = {'segments': [{'id': 's1', 'start_ms': 0, 'end_ms': 900}]}
            res = http('POST', f'/v1/library/vi/lessons/{mid}/audio/reserve', {'audio_script_hash': hashlib.sha256(mid.encode()).hexdigest(), 'voice_profile': {}, 'tts_model_version': 't', 'mime_type': 'audio/wav', 'size_bytes': len(wav), 'sha256': hashlib.sha256(wav).hexdigest(), 'duration_ms': 1000, 'timeline_bytes': len(json.dumps(tl)), 'learning_lang': 'en'}, who=who)
            http('PUT', res['upload_url'], wav, 'audio/wav', who)
            http('POST', f'/v1/library/vi/lessons/{mid}/audio/publish', {'reservation_id': res['reservation_id'], 'timeline': tl}, who=who)

        def route_lib(route):
            url = route.request.url
            hits.append((route.request.method, url[len(LIB):]))
            if not net['on']:
                return route.abort()
            route.fulfill(response=route.fetch(url=base + url[len(LIB):]))

        e2e.serve()
        with sync_playwright() as pw:
            b = pw.chromium.launch()
            ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='vi-VN')
            ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e.route_google)
            ctx.route(re.compile(re.escape(LIB) + '/.*'), route_lib)
            ctx.add_init_script("window.__net = localStorage.getItem('t_net') || 'cellular'; Object.defineProperty(navigator, 'connection', { get: () => ({ type: window.__net, saveData: false }) });")
            page = ctx.new_page()
            errs = []
            page.on('pageerror', lambda e: errs.append(str(e)))
            page.on('console', lambda m: 'lesson-stock' in m.text and errs.append(m.text))
            page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
            page.wait_for_selector('#boot', state='hidden', timeout=120000)
            e2e.pick_language(page)
            page.wait_for_selector('#oName', timeout=15000)
            page.wait_for_timeout(9500)
            check(not [h for h in hits if 'type=lesson' in h[1]], 'còn ở màn chào mừng → chưa tải bài nào')
            page.click('#oGo')
            page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
            page.evaluate("AppHost.openWebApp('/webapp/hoc-homnay?tab=mine')")
            fr = None
            for _ in range(100):
                fr = next((f for f in page.frames if 'hoc_homnay' in f.url), None)
                if fr and fr.query_selector('#lessonLibrary'):
                    break
                page.wait_for_timeout(100)
            fr.wait_for_selector('#lessonLibrary [data-open]', timeout=40000)
            for _ in range(80):
                if fr.locator('#lessonLibrary [data-open]').count() == 10 and not page.evaluate('AppLessonStock.filling()'):
                    break
                page.wait_for_timeout(250)
            n = fr.locator('#lessonLibrary [data-open]').count()
            check(n == 10, 'cài mới, chưa có API key, không bấm gì → "Bài học của tôi" tự có 10 bài', n)
            check(set(fr.locator('#lessonLibrary .lvl').all_inner_texts()) == {'A1'} and fr.locator('#lessonLibrary .cl-badge').first.inner_text() == VI['cl.downloaded_tag'], 'đúng trình độ của người học, có nhãn "Từ cộng đồng"')
            page.wait_for_timeout(500)
            page.screenshot(path=str(e2e.SHOTS / 'lesson_stock.png'))
            check(not [h for h in hits if '/blob/audio' in h[1]] and not [h for h in hits if h[1].endswith('/download')], 'mạng di động: chưa tải audio; không tính vào lượt tải của cộng đồng')
            fr.click('#lessonLibrary [data-open] >> nth=0')
            fr.wait_for_selector('#lessonContent .lv', timeout=15000)
            fr.wait_for_function("!!document.querySelector('#lessonContent audio[src^=\"blob:\"]') || Object.keys(urls).includes('audio-main')", timeout=15000)
            check(True, 'mở một bài → học được ngay, audio tự tải khi mở')
            fr.click('#lvBack')
            page.evaluate("window.__net = 'wifi'; AppLessonStock.run()")
            page.wait_for_function("!AppLessonStock.filling()")
            got = page.evaluate("""async () => { await AppLessonStock.run(); await AppLessonStock.run(); const db = await new Promise((r) => { const q = indexedDB.open('english_coach_vip_audio'); q.onsuccess = () => r(q.result); });
              const all = (s) => new Promise((r) => { const q = db.transaction(s).objectStore(s).getAll(); q.onsuccess = () => r(q.result); }); const [l, a] = [await all('lessons'), await all('audio')]; db.close(); return [l.length, a.filter((x) => x.audioBlob && x.audioTimeline).length]; }""")
            check(got == [11, 11], 'đã mở 1 bài → tự bù 1 bài mới; có Wi-Fi → đủ audio', got)
            net['on'] = False
            ctx.set_offline(True)
            fr.evaluate('renderMine()')
            page.wait_for_timeout(600)
            fr.click('#lessonLibrary [data-open] >> nth=2')
            fr.wait_for_function("!document.getElementById('lessonCard').classList.contains('hide') && Object.keys(urls).includes('audio-main')", timeout=15000)
            check(True, 'mất mạng: bài tải sẵn vẫn mở và nghe được')
            ctx.set_offline(False)
            check(not errs, 'không có lỗi', errs[:3])
            b.close()
    finally:
        srv.terminate()
    print(f'\n{sum(results)} passed, {len(results) - sum(results)} failed')
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
