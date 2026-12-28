#!/usr/bin/env python3
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e
import e2e_community
import e2e_practice
from playwright.sync_api import sync_playwright

e2e.PORT = 8794
STUDY = 200


def main():
    e2e.serve()
    results = []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, '' if ok else detail)

    with sync_playwright() as pw:
        b = pw.chromium.launch(args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
        ctx = b.new_context(locale='vi-VN', viewport={'width': 400, 'height': 860}, permissions=['microphone'])
        ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e.route_google)
        ctx.add_init_script("window.__ADS_MOCK__ = true; window.__ADS_CFG__ = {bannerDelaySec: 0, firstInterstitialAfterSec: 0, interstitialMinGapSec: 60, maxInterstitialsPerDay: 99};")
        page = ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
        page.wait_for_selector('#boot', state='hidden', timeout=120000)
        e2e.pick_language(page)
        page.evaluate("k => localStorage.setItem('english_coach_gemini_keys', JSON.stringify([k]))", 'AIzaSyTEST_KEY_1234567890abcdef')
        page.click('#oGo')
        page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
        page.wait_for_timeout(1500)
        shown = lambda: page.evaluate("(window.__adsLog || []).filter((x) => x === 'interstitial:show').length")
        ad = '.mock-ad[data-kind="interstitial"]'

        def reset():
            page.evaluate("() => { for (const k of ['ads_last_inter', 'ads_last_appopen', 'ads_last_fs_end']) localStorage.removeItem(k); Ads.lastFullscreenEnd = 0; Ads.pendingBreak = null; Ads.webappOpenedAt = Date.now(); }")
            e2e.wait_js(page, 'Ads.interReady', 10000)

        def web(url, name, ready):
            page.evaluate("(u) => AppHost.openWebApp(u, '')", url)
            for _ in range(120):
                fr = next((f for f in page.frames if name in f.url), None)
                try:
                    if fr and fr.evaluate(ready):
                        return fr
                except Exception:
                    pass
                page.wait_for_timeout(200)
            raise RuntimeError('không mở được ' + url)

        def shut():
            page.evaluate('AppHost.closeWebApp()')
            page.wait_for_timeout(300)

        def tap(fr, name, sel, after):
            reset()
            n = shown()
            fr.evaluate("(s) => document.querySelector(s).click()", sel)
            try:
                page.wait_for_selector(ad, timeout=6000)
            except Exception:
                pass
            check(f'{name}: xem xong kết quả rồi bấm tiếp → quảng cáo hiện, màn mới chờ đóng quảng cáo', shown() == n + 1 and not fr.evaluate(after))
            check(f'{name}: nút Back không làm gì trong lúc quảng cáo', page.evaluate('window.__appHardwareBack()') is not None and page.is_visible('#webapp'))
            page.click(ad)
            try:
                e2e.wait_js(fr, after, 60000)
                ok = True
            except Exception:
                ok = False
            check(f'{name}: đóng quảng cáo → vào đúng việc đã bấm', ok)

        def do_quiz(fr):
            for _ in range(5):
                fr.wait_for_selector('.px-opt:not([disabled])', timeout=90000)
                fr.click('.px-opt >> nth=0')
                fr.wait_for_selector('#nextBar:not([hidden])', timeout=8000)
                fr.click('#next')
                page.wait_for_timeout(200)
            fr.wait_for_selector('#again', timeout=15000)

        fr = web('/webapp/quiz', '/quiz', "!!document.querySelector('[data-t]')")
        reset()
        fr.click('[data-n="5"]')
        fr.click('[data-t="grammar"]')
        do_quiz(fr)
        check('Kiểm tra: lúc bắt đầu, đang làm và đang đọc kết quả đều không có quảng cáo', shown() == 0)
        tap(fr, 'Kiểm tra', '#again', "PX.cur === 'run'")
        do_quiz(fr)
        n = shown()
        fr.evaluate("document.querySelector('#again').click()")
        page.wait_for_timeout(1500)
        check('Làm tiếp bộ nữa khi chưa đủ khoảng cách → không quảng cáo, vào bài ngay', shown() == n and fr.evaluate("PX.cur === 'run'"))
        shut()

        fr = web('/webapp/listening', '/listening', "!!document.getElementById('go')")
        fr.click('#go')
        fr.wait_for_selector('#ans', timeout=90000)
        fr.click('#ans')
        for _ in range(4):
            fr.wait_for_selector('.px-opt:not([disabled])', timeout=8000)
            fr.click('.px-opt >> nth=1')
            fr.wait_for_selector('#nextBar:not([hidden])', timeout=60000)
            fr.click('#next')
            page.wait_for_timeout(300)
        fr.wait_for_selector('#again', timeout=10000)
        tap(fr, 'Luyện nghe', '#again', "PX.cur === 'run'")
        shut()

        fr = web('/webapp/writing', '/writing', "!!document.querySelector('[data-mode]')")
        fr.click('[data-mode="email"]')
        fr.wait_for_selector('#ta', timeout=60000)
        fr.fill('#ta', e2e_practice.ESSAY)
        fr.click('#send')
        fr.wait_for_selector('#next', timeout=90000)
        fr.click('body', position={'x': 5, 'y': 5})
        page.wait_for_timeout(500)
        tap(fr, 'Luyện viết', '#next', "PX.cur === 'run'")
        shut()

        fr = web('/webapp/speaking', '/speaking', "!!document.querySelector('.px-mode')")
        fr.click('[data-mode="task"]')
        fr.wait_for_selector('#mic', timeout=60000)
        fr.click('#mic')
        fr.wait_for_selector('#recDone', timeout=8000)
        page.wait_for_timeout(3800)
        fr.click('#recDone')
        fr.wait_for_selector('#send', timeout=8000)
        fr.click('#send')
        fr.wait_for_selector('.px-res', timeout=90000)
        tap(fr, 'Luyện nói', '#toHome', "PX.cur === 'home'")
        shut()

        def grammar(fr):
            for _ in range(60):
                if fr.query_selector('.rv-act [data-home]'):
                    return
                fr.evaluate("""() => { const q = (s) => [...document.querySelectorAll(s)].find((x) => !x.disabled && x.offsetParent);
                  const n = q('.it-fb [data-next]'); if (n) return n.click();
                  const c = q('.it-ch'); if (c) return c.click();
                  const w = document.querySelectorAll('#itBank [data-w]'); if (w.length) { w.forEach((x) => { if (!x.hidden) document.querySelector('#itBank [data-w="' + x.dataset.w + '"]').click(); }); const k = q('[data-check]'); if (k) k.click(); } }""")
                page.wait_for_timeout(80)
            raise RuntimeError('không làm xong bài ngữ pháp')
        fr = web('/webapp/grammar?level=A1', '/grammar', "!!document.querySelector('#gTabs')")
        tid = fr.evaluate("TEACHER_GRAMMAR.topics[0].id")
        fr.evaluate("(t) => { location.hash = '#/t/' + t; }", tid)
        fr.wait_for_selector('#lsSteps', timeout=10000)
        page.wait_for_timeout(500)
        for _ in range(6):
            if fr.evaluate("[...document.querySelectorAll('#lsSteps span')].findIndex((x) => x.className === 'now')") >= 5:
                break
            fr.evaluate("document.querySelector('.ls [data-next]:not(.it-fb [data-next])').click()")
            page.wait_for_timeout(250)
        grammar(fr)
        tap(fr, 'Ngữ pháp', '[data-nx]', f"location.hash !== '#/t/{tid}'")
        shut()

        fr = web('/webapp/tu6000/', 'vocab6000', "!!document.querySelector('#view') && document.querySelector('#view').children.length > 0")
        page.wait_for_timeout(1500)
        fr.evaluate("location.hash = '#/learn?set=new&topic=T01'")
        fr.wait_for_selector('.gradebar', timeout=20000)
        for _ in range(60):
            if fr.query_selector('.donebox'):
                break
            fr.evaluate("() => { const r = document.querySelector('.reveal-btn') || document.querySelector('.gradebar button'); if (r) r.click(); }")
            page.wait_for_timeout(250)
        check('6000 từ: học hết một lượt → màn hoàn thành', bool(fr.query_selector('.donebox')))
        page.wait_for_timeout(500)
        tap(fr, '6000 từ', '.donebox button', "!document.querySelector('.donebox')")
        shut()

        doc = e2e_community.lesson('The hotel desk', 'hotel', ['pillow', 'blanket', 'lobby', 'suitcase'])
        doc['level'] = 'A1'
        fr = web('/webapp/hoc-homnay?tab=mine', 'hoc_homnay', "!!document.querySelector('#lessonLibrary')")
        job = 'cl_master_test0001_vi'
        fr.evaluate("async ([jobId, lesson]) => { const db = await new Promise((r) => { const q = indexedDB.open('english_coach_vip_audio'); q.onsuccess = () => r(q.result); }); await new Promise((r) => { const t = db.transaction('lessons', 'readwrite'); t.objectStore('lessons').put({ jobId, lesson, imageBlob: null, createdAt: Date.now(), title: lesson.title, level: 'A1' }); t.oncomplete = r; }); db.close(); }", [job, doc])
        reading = "!document.getElementById('lessonCard').classList.contains('hide')"
        n = shown()
        reset()
        fr.evaluate('(j) => openMine(j)', job)
        e2e.wait_js(fr, reading, 10000)
        page.wait_for_timeout(900)
        check('Bài tải từ cộng đồng: mở bài không có quảng cáo', shown() == n)
        page.evaluate('window.__appHardwareBack()')
        page.wait_for_timeout(1200)
        check('Bài tải từ cộng đồng: mới xem chưa tới 3 phút đã thoát → không quảng cáo', shown() == n)
        fr.evaluate('(j) => openMine(j)', job)
        e2e.wait_js(fr, reading, 10000)
        fr.evaluate(f'readerSince = Date.now() - {STUDY}000')
        page.evaluate('window.__appHardwareBack()')
        try:
            page.wait_for_selector(ad, timeout=6000)
        except Exception:
            pass
        check('Bài tải từ cộng đồng: học từ 3 phút rồi thoát → có quảng cáo', shown() == n + 1)
        if page.query_selector(ad):
            page.click(ad)
        shut()

        page.evaluate('Ads.setPremium(true)')
        fr = web('/webapp/quiz', '/quiz', "!!document.querySelector('[data-t]')")
        n = shown()
        fr.evaluate("new Promise((r) => AppWebView.adBreak(() => { window.__went = 1; r(); }))")
        check('Người dùng PRO: không quảng cáo, đi tiếp ngay', shown() == n and fr.evaluate('window.__went') == 1)
        check('Không có lỗi JavaScript', not errs, errs[:3])
        b.close()
    print(f'\n{sum(results)}/{len(results)} đạt')
    sys.exit(0 if all(results) else 1)


main()
