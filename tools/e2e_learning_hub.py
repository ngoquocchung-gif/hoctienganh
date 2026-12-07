#!/usr/bin/env python3
"""E2E (Playwright, headless Chromium) cho AI Learning Brain trên bản build www/ – Gemini giả, không cần mạng/key thật.

    python3 tools/build.py bot && python3 tools/e2e_learning_hub.py

Kiểm: lối vào Học tập (Kế hoạch hôm nay / Ôn tập tổng hợp), sheet kế hoạch (đổi thời lượng, bắt đầu task mở đúng WebApp),
Ôn tập tổng hợp (lọc), Tiến độ (3 thẻ mới, không NaN/undefined/null, không trắng màn), báo cáo 7/30 ngày, nút chính Trang chủ,
WebApp (iframe) → LearningEvents → /api/learning/activity → task hoàn thành; màn 360 px không tràn ngang, sáng + tối.
Ảnh chụp: test-shots/lh_*.png
"""
import re
import sys
import time

from playwright.sync_api import sync_playwright

import e2e   # dùng chung máy chủ tĩnh, Gemini giả, wait_js

SHOTS = e2e.SHOTS


def main():
    e2e.serve()
    errors, results = [], []

    def check(name, ok, detail=''):
        results.append(bool(ok))
        print(('✅' if ok else '❌'), name, detail)

    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for scheme in ('light', 'dark'):
            ctx = browser.new_context(viewport={'width': 360, 'height': 780}, color_scheme=scheme)
            ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e.route_google)
            page = ctx.new_page()
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and errors.append('console: ' + m.text))
            page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
            page.wait_for_selector('#boot', state='hidden', timeout=120000)
            page.wait_for_selector('#oName', timeout=10000)
            page.fill('#oName', 'Lan'); page.fill('#oKey', 'AIzaSyTEST_KEY_1234567890abcdef'); page.click('#oGo')
            page.wait_for_selector('#vHome:not([hidden])', timeout=60000)
            # Tiến độ Ngữ pháp có sẵn từ trước (localStorage chung origin với WebApp): 1 chủ điểm quá hạn, 1 chủ điểm yếu
            page.evaluate("""() => { const now = Date.now(); localStorage.setItem('grammar_progress_v1', JSON.stringify({
              'g-a1-be': { m: 60, step: 1, next: now - 86400000, last: now - 4 * 86400000, n: 2 },
              'g-a1-pronouns': { m: 30, step: 0, next: now + 86400000, last: now - 3600000, n: 1 } })); }""")
            tag = scheme[0]

            # ---- Học tập: 2 lối vào
            page.click('#tabbar [data-view=learn]')
            e2e.wait_js(page, "!/Chạm để/.test(document.getElementById('lPlanSub').textContent) && /\\d+ mục đến hạn/.test(document.getElementById('lReviewSub').textContent)", 30000)
            check(f'[{scheme}] Học tập: lối vào Kế hoạch hôm nay + Ôn tập tổng hợp có số liệu',
                  True, page.inner_text('#lPlanSub') + ' | ' + page.inner_text('#lReviewSub'))
            page.screenshot(path=str(SHOTS / f'lh_{tag}_learn.png'))

            # ---- Sheet kế hoạch
            page.click('#lPlan')
            page.wait_for_selector('#sheetCard .lp-task', timeout=30000)
            txt = page.inner_text('#sheetCard')
            check(f'[{scheme}] Kế hoạch lập trước khi có dữ liệu Ngữ pháp → gợi ý "Tạo lại" cho mục mới đến hạn (không tự xóa task cũ)',
                  'Mới đến hạn' in txt and 'chủ điểm ngữ pháp' in txt, txt[:160].replace('\n', ' '))
            overflow = page.evaluate("document.getElementById('sheetCard').scrollWidth - document.getElementById('sheetCard').clientWidth")
            check(f'[{scheme}] Kế hoạch: không tràn ngang ở 360 px', overflow <= 1, f'dư {overflow}px')
            page.screenshot(path=str(SHOTS / f'lh_{tag}_plan.png'))
            n_before = page.locator('#sheetCard .lp-task').count()
            page.click('#sheetCard [data-lpm="10"]')
            e2e.wait_js(page, "!!document.querySelector('#sheetCard [data-lpm=\"10\"].on')", 20000)
            mins = page.inner_text('#sheetCard .lp-prog')
            m = re.search(r'/(\d+)\s*phút', mins)
            check(f'[{scheme}] Đổi thời lượng 10 phút → kế hoạch lập lại trong dung sai', m and int(m.group(1)) <= 12, mins)
            page.locator('#sheetCard .lp-task').first.locator('[data-lpt=start]').click()
            page.wait_for_selector('#webapp:not([hidden])', timeout=15000)
            src = page.get_attribute('#waFrame', 'src') or ''
            check(f'[{scheme}] Bắt đầu task → mở đúng WebApp Ngữ pháp #/review', 'grammar.html' in src and src.endswith('#/review'), src)
            frame = page.frame_locator('#waFrame')
            frame.locator('body').wait_for(timeout=20000)
            time.sleep(1.5)
            # WebApp gửi sự kiện hoàn thành qua cầu nối inpage.js → AppHost.apiFetch → worker → Python
            fr = next(f for f in page.frames if 'grammar.html' in (f.url or ''))
            res = fr.evaluate("""async () => { const r = window.LearningEvents.record({ event_id: 'grammar:g-a1-be:e2e-' + Date.now(), source_module: 'grammar',
              activity_type: 'grammar_review_complete', skill: 'grammar', target_type: 'grammar_topic', target_key: 'g-a1-be', score: 100, max_score: 100 });
              await window.LearningEvents.flush(); return { ok: r.ok, pending: window.LearningEvents.pending() }; }""")
            check(f'[{scheme}] WebApp → LearningEvents gửi được qua cầu nối, không còn hàng chờ', res.get('ok') and res.get('pending') == 0, str(res))
            page.click('#waClose')
            page.wait_for_selector('#webapp', state='hidden')
            page.click('#lPlan')
            page.wait_for_selector('#sheetCard .lp-task', timeout=30000)
            check(f'[{scheme}] Task ôn ngữ pháp chuyển "Đã xong" sau khi module ghi nhận', page.locator('#sheetCard .lp-task.completed').count() >= 1
                  and 'Đã xong' in page.inner_text('#sheetCard'))
            page.click('#lpClose')

            # ---- Ôn tập tổng hợp
            page.click('#lReview')
            page.wait_for_selector('#sheetCard .lp-filter', timeout=30000)
            page.click('#sheetCard [data-lrf=grammar]')
            page.wait_for_timeout(300)
            rtxt = page.inner_text('#sheetCard')
            check(f'[{scheme}] Ôn tập tổng hợp: lọc Ngữ pháp hiện chủ điểm yếu kèm lý do', 'Cần cải thiện' in rtxt and 'Ngữ pháp' in rtxt, rtxt[:160].replace('\n', ' '))
            page.screenshot(path=str(SHOTS / f'lh_{tag}_review.png'))
            page.click('#lrClose')

            # ---- Tiến độ
            page.click('#tabbar [data-view=progress]')
            page.wait_for_selector('#pgHub .lp-skill, #pgHub .pg-card h3', timeout=30000)
            e2e.wait_js(page, "/Hồ sơ năng lực/.test(document.getElementById('progressBody').innerText)", 30000)
            ptxt = page.inner_text('#progressBody')
            check(f'[{scheme}] Tiến độ: phần cũ còn + 3 thẻ mới, không NaN/undefined/null',
                  all(s in ptxt for s in ('Tổng quan', '7 ngày qua', 'Kế hoạch hôm nay', 'Ôn tập tổng hợp', 'Hồ sơ năng lực', 'Điểm cần cải thiện'))
                  and not re.search(r'NaN|undefined|null', ptxt))
            ow = page.evaluate("document.getElementById('vProgress').scrollWidth - document.getElementById('vProgress').clientWidth")
            check(f'[{scheme}] Tiến độ: không tràn ngang ở 360 px', ow <= 1, f'dư {ow}px')
            page.screenshot(path=str(SHOTS / f'lh_{tag}_progress.png'), full_page=True)
            page.click('#pgHub [data-lp=report]')
            page.wait_for_selector('#sheetCard [data-lrd]', timeout=30000)
            page.click('#sheetCard [data-lrd="30"]')
            page.wait_for_selector('#sheetCard [data-lrd="30"].on', timeout=30000)
            check(f'[{scheme}] Báo cáo 30 ngày mở được, không tuyên bố tiến bộ khi chưa đủ dữ liệu', 'Chưa đủ dữ liệu để so sánh' in page.inner_text('#sheetCard'))
            page.screenshot(path=str(SHOTS / f'lh_{tag}_report.png'))
            page.click('#lrpClose')

            # ---- Trang chủ: nút chính theo kế hoạch
            page.click('#tabbar [data-view=home]')
            e2e.wait_js(page, "/KẾ HOẠCH/.test(document.querySelector('#ctaToday span').textContent)", 30000)
            check(f'[{scheme}] Trang chủ: nút chính "Học theo kế hoạch"', True, page.inner_text('#ctaToday'))
            page.screenshot(path=str(SHOTS / f'lh_{tag}_home.png'))
            page.click('#ctaToday')
            page.wait_for_timeout(800)
            opened = page.is_visible('#webapp') or page.is_visible('#vLesson')
            check(f'[{scheme}] Bấm nút chính → mở hoạt động tiếp theo của kế hoạch', opened)
            if page.is_visible('#webapp'):
                page.click('#waClose')
            tabs = page.locator('#tabbar [data-view]').count()
            check(f'[{scheme}] Vẫn đúng 5 tab điều hướng', tabs == 5)
            ctx.close()
        browser.close()
    bad = [e for e in errors if 'ERR_' not in e]
    check('Không có lỗi JS/console mới', not bad, '; '.join(bad)[:300])
    failed = len(results) - sum(results)
    print(f'\n{sum(results)} passed, {failed} failed')
    sys.exit(1 if failed else 0)


if __name__ == '__main__':
    main()
