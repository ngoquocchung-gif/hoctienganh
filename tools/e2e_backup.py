#!/usr/bin/env python3
"""GĐ2 — test khứ hồi "Sao lưu đầy đủ" (.eatbackup) và .db kiểu cũ trên bản build www/ (Chromium headless).

    python3 tools/build.py bot && python3 tools/e2e_backup.py

Máy A: tạo dữ liệu (SQLite: 5 từ yêu thích 6000 từ; IndexedDB: tin chat, 6000 từ, bài VIP + audio Blob; localStorage)
→ Xuất .eatbackup (kèm audio) và .db. Máy B (hồ sơ trình duyệt mới = đã xóa IndexedDB/IDBFS) → Nhập .eatbackup
→ so khớp số bản ghi từng phần. Máy C → Nhập .db cũ → tiến độ SQLite về đủ. Không gọi mạng thật (chặn Google).
"""
import functools
import http.server
import json
import re
import sys
import threading
import zipfile
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent
WWW = APP / 'www'
PORT = 8772
SHOTS = APP / 'test-shots'
SHOTS.mkdir(exist_ok=True)
FAKE_KEY = 'AIzaSyTEST_BACKUP_KEY_0000000000000'
WORDS = ['V01001', 'V01002', 'V01003', 'V01004', 'V01005']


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


SEED_IDB = r"""async () => {
  const open = (name, ver, up) => new Promise((res, rej) => { const r = indexedDB.open(name, ver); r.onupgradeneeded = () => up(r.result); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const done = (tx) => new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  const v6 = await open('vocab6000', 1, (db) => db.createObjectStore('kv'));
  let tx = v6.transaction('kv', 'readwrite');
  for (let i = 0; i < 3; i++) tx.objectStore('kv').put({ i, note: 'ghi chú ' + i }, 'test_kv_' + i);
  await done(tx); v6.close();
  const vip = await open('english_coach_vip_audio', 3, (db) => { if (!db.objectStoreNames.contains('audio')) db.createObjectStore('audio', { keyPath: 'jobId' }); if (!db.objectStoreNames.contains('lessons')) db.createObjectStore('lessons', { keyPath: 'jobId' }); });
  tx = vip.transaction(['audio', 'lessons'], 'readwrite');
  for (let i = 0; i < 2; i++) {
    const pcm = new Uint8Array(30000 + i); for (let j = 0; j < pcm.length; j++) pcm[j] = (j * 7 + i) & 255;
    tx.objectStore('audio').put({ jobId: 'job' + i, viBlob: new Blob([pcm], { type: 'audio/wav' }), enBlob: new Blob([pcm.slice(0, 1000)], { type: 'audio/wav' }), at: Date.now() });
    tx.objectStore('lessons').put({ jobId: 'job' + i, title: 'Bài thử ' + i, content: { words: ['a', 'b'] } });
  }
  await done(tx); vip.close();
  localStorage.setItem('test_marker', '42');
}"""

COUNT_IDB = r"""async () => {
  const out = {};
  const openX = (name) => new Promise((res) => { let created = false; const r = indexedDB.open(name); r.onupgradeneeded = (e) => { if (e.oldVersion === 0) { created = true; r.transaction.abort(); } }; r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
  for (const [name, stores] of [['english_ai_tutor_chat', ['msgs']], ['vocab6000', ['kv']], ['english_coach_vip_audio', ['audio', 'lessons']]]) {
    const db = await openX(name);
    for (const s of stores) {
      if (!db || !db.objectStoreNames.contains(s)) { out[name + '/' + s] = 0; continue; }
      out[name + '/' + s] = await new Promise((res) => { const r = db.transaction(s).objectStore(s).count(); r.onsuccess = () => res(r.result); r.onerror = () => res(-1); });
    }
    if (name === 'english_coach_vip_audio' && db && db.objectStoreNames.contains('audio')) {
      const rec = await new Promise((res) => { const r = db.transaction('audio').objectStore('audio').get('job1'); r.onsuccess = () => res(r.result); r.onerror = () => res(null); });
      out.audio_job1 = rec && rec.viBlob instanceof Blob ? [rec.viBlob.size, rec.viBlob.type, Array.from(new Uint8Array(await rec.viBlob.slice(0, 4).arrayBuffer()))] : null;
    }
    db && db.close();
  }
  const st = await AppHost.apiFetch({ method: 'GET', url: '/api/v6/state', headers: {} });
  const j = JSON.parse(new TextDecoder().decode(st.body));
  out.favorites = (j.progress || []).filter((r) => r[10] === 1).length;
  out.test_marker = localStorage.getItem('test_marker');
  out.has_key = !!localStorage.getItem('english_coach_gemini_keys') && localStorage.getItem('english_coach_gemini_keys').includes('TEST_BACKUP');
  return out;
}"""


def main():
    srv = serve()
    results = []

    def check(name, ok, detail=''):
        results.append((name, bool(ok)))
        print(('✅' if ok else '❌'), name, detail)

    def fresh(browser, label, key=''):
        ctx = browser.new_context(viewport={'width': 400, 'height': 860}, accept_downloads=True)
        ctx.route(re.compile(r'https://.*\.googleapis\.com/.*'), lambda r: r.fulfill(status=503, body='{}'))
        page = ctx.new_page()
        page.on('dialog', lambda d: d.accept())
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(f'http://127.0.0.1:{PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        page.wait_for_selector('#oName', timeout=15000)
        page.fill('#oName', label)
        if key:
            page.fill('#oKey', key)
        page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        page.wait_for_timeout(2500)
        return ctx, page, errs

    def api_fav(page, wid):
        return page.evaluate("""async (wid) => { const r = await AppHost.apiFetch({ method: 'POST', url: '/api/v6/favorite', headers: { 'content-type': 'application/json' }, bodyText: JSON.stringify({ word_id: wid, favorite: true }) }); return r.status || (r.meta && r.meta.status) || 200; }""", wid)

    def open_settings(page):
        page.click('#tabbar [data-view=settings]')
        page.wait_for_selector('#fExport', timeout=10000)

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        # ------------------------------------------------------------------ máy A: tạo dữ liệu + xuất
        ctxA, A, errsA = fresh(browser, 'Tester', FAKE_KEY)
        for w in WORDS:
            api_fav(A, w)
        A.evaluate(SEED_IDB)
        before = A.evaluate(COUNT_IDB)
        print('   máy A:', json.dumps(before, ensure_ascii=False))
        check('Máy A có dữ liệu thử ở mọi phần', before['favorites'] == 5 and before['english_ai_tutor_chat/msgs'] > 0 and before['vocab6000/kv'] >= 3
              and before['english_coach_vip_audio/audio'] == 2 and before['english_coach_vip_audio/lessons'] == 2 and before['has_key'], json.dumps(before, ensure_ascii=False))
        open_settings(A)
        A.click('#fExport')
        A.wait_for_selector('#bkFull', timeout=5000)
        A.check('#bkAudio')
        with A.expect_download(timeout=60000) as dl:
            A.click('#bkFull')
        full = SHOTS / 'backup_test.eatbackup'
        dl.value.save_as(str(full))
        data = full.read_bytes()
        check('Xuất .eatbackup: tải về được, là file ZIP', data[:4] == b'PK\x03\x04', f'{len(data)} byte, tên {dl.value.suggested_filename}')
        check('File sao lưu KHÔNG chứa API key', FAKE_KEY.encode() not in data and b'english_coach_gemini_keys' not in data)
        with zipfile.ZipFile(full) as z:
            names = z.namelist()
            mf = json.loads(z.read('manifest.json'))
            check('ZIP chuẩn (python zipfile testzip OK) + đủ phần', z.testzip() is None and 'englishbot.db' in names and 'localStorage.json' in names
                  and all(f'idb/{n}.json' in names for n in ('english_ai_tutor_chat', 'vocab6000', 'english_coach_vip_audio')), ', '.join(sorted(n for n in names if not n.startswith('blobs/'))))
            check('manifest có phiên bản định dạng, build, số bản ghi', mf.get('format') == 'eatbackup' and mf.get('format_version') == 1 and mf.get('build') and mf.get('include_audio') is True, json.dumps(mf.get('counts'), ensure_ascii=False))
            check('Có audio Blob khi chọn "kèm audio"', sum(1 for n in names if n.startswith('blobs/english_coach_vip_audio/audio/')) == 4)
        A.click('#fExport')
        A.wait_for_selector('#bkDb', timeout=5000)
        with A.expect_download(timeout=60000) as dl2:
            A.click('#bkDb')
        dbfile = SHOTS / 'backup_test.db'
        dl2.value.save_as(str(dbfile))
        check('Xuất .db kiểu cũ vẫn chạy', dbfile.read_bytes()[:15] == b'SQLite format 3')
        ctxA.close()

        # ------------------------------------------------------------------ máy B: nhập .eatbackup
        ctxB, B, errsB = fresh(browser, 'Other')
        empty = B.evaluate(COUNT_IDB)
        check('Máy B trước khi nhập: chưa có dữ liệu của A', empty['favorites'] == 0 and empty['vocab6000/kv'] == 0 and empty['english_coach_vip_audio/audio'] == 0, json.dumps(empty, ensure_ascii=False))
        open_settings(B)
        with B.expect_file_chooser() as fc:
            B.click('#fImport')
        with B.expect_navigation(timeout=60000):
            fc.value.set_files(str(full))
        B.wait_for_selector('#boot', state='hidden', timeout=120000)
        B.wait_for_timeout(2500)
        after = B.evaluate(COUNT_IDB)
        print('   máy B sau nhập:', json.dumps(after, ensure_ascii=False))
        check('SQLite về đủ (5 từ yêu thích)', after['favorites'] == 5)
        check('IndexedDB gộp đủ: tin chat ≥ máy A, 6000 từ, bài VIP, audio', after['english_ai_tutor_chat/msgs'] >= before['english_ai_tutor_chat/msgs'] and after['vocab6000/kv'] >= 3
              and after['english_coach_vip_audio/audio'] == 2 and after['english_coach_vip_audio/lessons'] == 2)
        check('Audio Blob khôi phục đúng kích thước, kiểu, nội dung', after['audio_job1'] == before['audio_job1'], f"{after['audio_job1']}")
        check('localStorage khôi phục, API key KHÔNG bị chép sang máy mới', after['test_marker'] == '42' and not after['has_key'])
        ctxB.close()

        # ------------------------------------------------------------------ máy C: nhập .db cũ
        ctxC, C, errsC = fresh(browser, 'Third')
        open_settings(C)
        with C.expect_file_chooser() as fc:
            C.click('#fImport')
        with C.expect_navigation(timeout=60000):
            fc.value.set_files(str(dbfile))
        C.wait_for_selector('#boot', state='hidden', timeout=120000)
        C.wait_for_timeout(2000)
        c_after = C.evaluate(COUNT_IDB)
        check('Nhập .db kiểu cũ: tiến độ SQLite về đủ', c_after['favorites'] == 5, json.dumps(c_after, ensure_ascii=False))
        # file hỏng → báo lỗi, không khởi động lại
        bad = SHOTS / 'backup_bad.eatbackup'
        b = bytearray(data); b[len(b) // 2] ^= 0xFF; b[len(b) // 3] ^= 0xFF
        bad.write_bytes(bytes(b))
        open_settings(C)
        with C.expect_file_chooser() as fc:
            C.click('#fImport')
        fc.value.set_files(str(bad))
        C.wait_for_timeout(2500)
        toast = C.inner_text('#toast') if C.is_visible('#toast') else ''
        check('File .eatbackup hỏng → báo lỗi tiếng Việt, dữ liệu giữ nguyên', ('hỏng' in toast or 'Không' in toast) and C.evaluate(COUNT_IDB)['favorites'] == 5, toast)
        ctxC.close()
        for label, errs in (('A', errsA), ('B', errsB), ('C', errsC)):
            check(f'Không có lỗi JS trên máy {label}', not errs, '; '.join(errs)[:300])
        browser.close()
    srv.shutdown()
    ok = sum(1 for _, x in results if x)
    print(f'\n{ok}/{len(results)} passed')
    sys.exit(0 if ok == len(results) else 1)


if __name__ == '__main__':
    main()
