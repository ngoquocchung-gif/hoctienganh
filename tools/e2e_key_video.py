#!/usr/bin/env python3
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e
from playwright.sync_api import sync_playwright

e2e.PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8793
VIDEO_ID = '6M6V8qOvMVM'
YT_STUB = """<!doctype html><title>yt</title><body style="margin:0;background:#111;color:#fff">player
<script>addEventListener('message', function (e) { var d = {}; try { d = JSON.parse(e.data); } catch (x) {}
if (d.event === 'listening') parent.postMessage(JSON.stringify(window.__MODE__ === 'error' ? { event: 'onError', info: 153 } : { event: 'onReady', info: null }), '*'); });</script>"""


def main():
    srv = e2e.serve()
    results = []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, detail)

    mode = {'v': 'ready', 'hits': []}

    def yt(route):
        mode['hits'].append(route.request.url)
        body = YT_STUB.replace('window.__MODE__', repr(mode['v']))
        route.fulfill(status=200, content_type='text/html', body=body)

    with sync_playwright() as pw:
        b = pw.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, locale='vi-VN')
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e.route_google)
        ctx.route(re.compile(r'https://www\.youtube\.com/.*'), yt)
        ctx.add_init_script("window.__opened = []; window.open = function (u) { window.__opened.push(String(u)); return null; };")
        p = ctx.new_page()
        errs = []
        p.on('pageerror', lambda e: errs.append(str(e)))
        p.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        p.wait_for_selector('#boot', state='hidden', timeout=120000)
        e2e.pick_language(p)
        p.fill('#oName', 'Chung'); p.evaluate("k => localStorage.setItem('english_coach_gemini_keys', JSON.stringify([k]))", 'AIzaSyTEST_KEY_1234567890abcdef'); p.click('#oGo')
        p.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        p.wait_for_timeout(800)
        ev = p.evaluate
        kind = lambda: ev("document.getElementById('sheet').hidden ? '' : document.getElementById('sheetCard').dataset.kind")
        yt_frames = lambda: ev("document.querySelectorAll('iframe[src*=\"youtube.com\"]').length")

        ev("localStorage.setItem('english_coach_gemini_keys', '[]'); AppHost.openKeys({ from: 'test' })"); p.wait_for_timeout(500)
        check('Màn chưa có API key: có nút “Xem video hướng dẫn” dễ thấy', p.locator('#sheetCard .ks-video').is_visible() and 'video hướng dẫn' in p.inner_text('#sheetCard .ks-video'))
        check('Chưa bấm xem: chưa tạo iframe YouTube nào', yt_frames() == 0 and not mode['hits'])
        p.click('#sheetCard .ks-video'); p.wait_for_timeout(1200)
        info = ev("""(() => { const f = document.querySelector('#kvFrame iframe'), box = document.getElementById('kvFrame').getBoundingClientRect(), x = document.querySelector('#sheetCard .sh-x').getBoundingClientRect();
          return { src: f.src, title: f.title, ref: f.referrerPolicy, allow: f.getAttribute('allow'), ratio: box.width / box.height, inView: box.top >= 0 && box.bottom <= innerHeight, w: box.width, closeVis: x.top >= 0 && x.bottom <= innerHeight }; })()""")
        check('Bấm nút → mở bảng video ngay trong ứng dụng', kind() == 'key-video')
        check(f'Đúng video {VIDEO_ID}, nhúng youtube.com/embed với playsinline=1&rel=0', info['src'].startswith(f'https://www.youtube.com/embed/{VIDEO_ID}?playsinline=1&rel=0'), info['src'])
        check('Không tự phát (không có autoplay), có title và chính sách referrer', 'autoplay' not in info['src'] and info['title'] and info['ref'] == 'strict-origin-when-cross-origin', info)
        check('Khung dọc 9:16, vừa màn hình điện thoại, không che nút đóng', abs(info['ratio'] - 9 / 16) < 0.02 and info['inView'] and info['closeVis'], info)
        check('YouTube sẵn sàng → không hiện thông báo lỗi', ev("document.getElementById('kvErr').hidden"))
        p.keyboard.press('Escape'); p.wait_for_timeout(500)
        check('Escape đóng video, gỡ iframe (dừng phát ngay)', yt_frames() == 0 and kind() == 'keys', kind())
        check('Đóng video → quay lại bảng nhập API key', p.locator('#sheetCard .ks-video').is_visible())
        p.click('#sheetCard .ks-video'); p.wait_for_timeout(800)
        src2 = ev("document.querySelector('#kvFrame iframe').src")
        r = ev("window.__appHardwareBack()"); p.wait_for_timeout(400)
        check('Nút Back của Android đóng video, iframe bị gỡ', r == 'sheet' and yt_frames() == 0, r)
        check('Mở lại: phát lại từ đầu (nguồn không có tham số thời gian)', src2 == info['src'] and 'start=' not in src2 and 't=' not in src2.split('?', 1)[1].replace('rel=', '').replace('playsinline=', ''))

        mode['v'] = 'error'
        p.click('#sheetCard .ks-video'); p.wait_for_timeout(1500)
        check('WebView không phát được (YouTube báo lỗi) → hiện thông báo dễ hiểu', ev("!document.getElementById('kvErr').hidden") and 'YouTube' in p.inner_text('#kvErr'))
        p.click('#sheetCard [data-kv="yt"]'); p.wait_for_timeout(600)
        check('Nút “Mở trên YouTube” mở đúng https://youtube.com/shorts/' + VIDEO_ID, ev('window.__opened').count(f'https://youtube.com/shorts/{VIDEO_ID}') == 1 and yt_frames() == 0, ev('window.__opened'))
        p.keyboard.press('Escape'); p.wait_for_timeout(300)
        if kind():
            ev("window.__appHardwareBack()")
        mode['v'] = 'ready'

        ev("AppHost.openWebApp('/webapp/api-key')")
        end = time.time() + 20
        fr = None
        while time.time() < end:
            el = p.query_selector('#waFrame'); fr = el.content_frame() if el else None
            try:
                if fr and 'api-key' in fr.url and fr.evaluate("!!document.getElementById('openVideo')"):
                    break
            except Exception:
                pass
            p.wait_for_timeout(200)
        pos = fr.evaluate("""(() => { const a = document.getElementById('openStudio').getBoundingClientRect(), v = document.getElementById('openVideo').getBoundingClientRect(); return { gap: v.top - a.bottom, txt: document.getElementById('openVideo').textContent, img: !!document.querySelector('.mock') }; })()""")
        check('api-key.html: nút “Xem video hướng dẫn” ngay dưới nút mở Google AI Studio, giữ hướng dẫn bằng hình', 0 <= pos['gap'] < 30 and 'video' in pos['txt'].lower() and pos['img'], pos)
        fr.click('#openVideo'); p.wait_for_timeout(1000)
        check('api-key.html: bấm nút mở video trong ứng dụng (bảng của app, không rời app)', kind() == 'key-video' and yt_frames() == 1 and not ev('window.__opened').count('https://www.youtube.com/'))
        p.keyboard.press('Escape'); p.wait_for_timeout(400)
        check('Đóng video → vẫn ở trang API key', yt_frames() == 0 and 'api-key' in fr.url and not ev("document.getElementById('webapp').hidden"))
        check('Không có lỗi JS', not errs, ' | '.join(errs[:3]))
        b.close()
    srv.shutdown()
    print(f'\n{sum(results)}/{len(results)} passed')
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
