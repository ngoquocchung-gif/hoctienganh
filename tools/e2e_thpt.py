#!/usr/bin/env python3
import json
import os
import re
import sys
import tempfile
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

APP = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(APP / 'tools'))
import thpt_fixtures as FX

WEB = APP / 'bot' / 'webapp'
ORIGIN = 'https://app.test'
SHOTS = Path(os.environ.get('THPT_SHOTS') or tempfile.mkdtemp(prefix='thpt_shots_'))
XSS = '<img src=x onerror="window.__xss=1">'
PASS, FAIL = [], []


def check(name, ok, info=''):
    (PASS if ok else FAIL).append(name)
    print(('✓ ' if ok else '✗ ') + name + ('' if ok else ' :: ' + str(info)[:400]))


def catalog(code):
    return json.loads((APP / 'bot' / 'i18n' / code / 'app.json').read_text(encoding='utf-8'))


def init_script(ui):
    cat = json.dumps(catalog(ui), ensure_ascii=False).replace('</', '<\\/')
    return ('(() => {'
            "if (localStorage.getItem('__native') === null) localStorage.setItem('__native', 'vi');"
            "if (localStorage.getItem('__locked') === null) localStorage.setItem('__locked', '0');"
            "localStorage.setItem('english_coach_gemini_keys', JSON.stringify(['AIzaTESTKEY000000000000000000000000']));"
            'const C = ' + cat + ';'
            'window.AppI18n = { t: (k, v) => String(C[k] || k).replace(/\\{(\\w+)\\}/g, (m, n) => (v && n in v ? v[n] : m)), apply() {}, '
            "ui: () => '" + ui + "', support: () => '" + ui + "', dir: () => 'ltr', native: () => localStorage.getItem('__native') || null, "
            "info: () => ({ english: 'Vietnamese', native: 'Tiếng Việt', voice: 'vi-VN' }), onChange() { return () => {}; }, "
            "fmt: { date: (d, o) => new Intl.DateTimeFormat('vi-VN', o).format(new Date(d)) } };"
            'window.__pw = [];'
            "window.AppWebView = { ready() {}, expand() {}, onBack() {}, models: { pick: () => ['gemini-test-model'], report() {} }, usage: { count() {} }, "
            "pro: { locked: () => localStorage.getItem('__locked') === '1', openPaywall: (c) => { window.__pw.push(c); return true; }, onChange() {} } };"
            'const F = window.fetch.bind(window); window.__ai = { n: 0, live: 0, max: 0 };'
            "window.fetch = async (u, o) => { if (!String(u).includes('generativelanguage')) return F(u, o);"
            ' const s = window.__ai; s.n++; s.live++; s.max = Math.max(s.max, s.live);'
            ' try { await new Promise((r) => setTimeout(r, 120)); return await F(u, o); } finally { s.live--; } };'
            '})();')


class Gemini:
    def __init__(self):
        self.fail = set()
        self.seen = []
        self.xss = False

    def handler(self, route):
        body = json.loads(route.request.post_data or '{}')
        prompt = body['contents'][0]['parts'][0]['text']
        m = re.search(r'Create exactly (\d+) questions', prompt) or re.search(r'Insert exactly (\d+) numbered blanks', prompt)
        n = int(m.group(1)) if m else 0
        if 'TASK: arrangement' in prompt:
            kind, mix = 'ordering', ''
        elif 'TASK: cloze passage' in prompt:
            kind, mix = 'cloze', ''
        elif 'TASK: reading comprehension' in prompt:
            kind, mix = 'reading', 'r2' if 'sentence insertion' in prompt else 'r1' if n >= 10 else 'p5'
        elif 'short public text' in prompt:
            kind, mix = 'notice', ''
        elif 'informational text' in prompt:
            kind, mix = 'leaflet', ''
        else:
            kind, mix = 'other', ''
        tag = kind + (':' + mix if mix else '')
        self.seen.append(tag)
        if tag in self.fail or kind == 'other':
            self.fail.discard(tag)
            return route.fulfill(status=400, content_type='application/json', body=json.dumps({'error': {'message': 'Bad request'}}))
        u = FX.unit(kind, n, mix, len(self.seen))
        if self.xss and kind == 'cloze':
            u['title'] = 'Garden ' + XSS
            u['questions'][0]['explanation_vi'] = 'Giải thích ' + XSS + ' cho chỗ trống này.'
        if self.xss and kind == 'reading':
            u['paragraphs'][1] = u['paragraphs'][1] + ' ' + XSS
        route.fulfill(status=200, content_type='application/json', body=json.dumps({'candidates': [{'content': {'parts': [{'text': json.dumps(u, ensure_ascii=False)}]}}]}))


def files(route):
    path = route.request.url.split(ORIGIN, 1)[1].split('?', 1)[0].split('#', 1)[0]
    f = (APP / 'src' / 'tokens.css') if path == '/tokens.css' else (WEB / path[len('/webapp/'):]) if path.startswith('/webapp/') else None
    if not f or not f.is_file():
        return route.fulfill(status=404, body='')
    ct = ('application/javascript' if f.suffix == '.js' else 'text/css' if f.suffix == '.css' else 'text/html') + '; charset=utf-8'
    route.fulfill(status=200, content_type=ct, body=f.read_bytes())


NAV = [0]


def open_page(page, tail):
    NAV[0] += 1
    sep = '&' if '?' in tail else '?'
    i = tail.find('#')
    path, frag = (tail, '') if i < 0 else (tail[:i], tail[i:])
    page.goto(ORIGIN + '/webapp/exam.html' + path + sep + 'nav=' + str(NAV[0]) + frag)


def active(page):
    return page.evaluate("() => JSON.parse(localStorage.getItem('exam_active_v1') || 'null')")


def wait_hash(page, rx, t=15000):
    page.wait_for_function('(rx) => new RegExp(rx).test(location.hash)', arg=rx, timeout=t)


def text(page, sel='#exView'):
    return page.inner_text(sel)


def no_overflow(page):
    return page.evaluate('() => document.scrollingElement.scrollWidth <= window.innerWidth + 1')


def confirm_sheet(page, yes=True):
    page.wait_for_selector('#exSheet [data-yes]', timeout=5000)
    page.click('#exSheet [data-yes]' if yes else '#exSheet [data-no]')


def answer_current(page, letter):
    page.click('#thQ [data-c="%s"]' % letter)


def go_q(page, n):
    page.click('[data-grid]')
    page.wait_for_selector('#exSheet .thpt-grid')
    page.click('#exSheet [data-goq="%d"]' % n)
    page.wait_for_function('(n) => (document.querySelector("#thPos") || {}).textContent === n + "/" + 40 || (document.querySelector("#thPos") || {}).textContent.startsWith(n + "/")', arg=n)


def run_mock_flow(page, G):
    open_page(page, '?exam=thpt')
    wait_hash(page, '^#/thpt$')
    page.wait_for_selector('.thpt-mode.mock [data-mock]')
    home = text(page)
    check('Trang THPT: có "THI THỬ ĐỀ THI TỐT NGHIỆP THPT" + nút "BẮT ĐẦU THI"', 'THI THỬ ĐỀ THI TỐT NGHIỆP THPT' in home and page.inner_text('[data-mock]') == 'BẮT ĐẦU THI', home[:300])
    check('Trang THPT: có "LUYỆN TẬP THEO DẠNG CÂU HỎI" với 8 dạng', 'LUYỆN TẬP THEO DẠNG CÂU HỎI' in home and page.locator('.thpt-type').count() == 8)
    check('Trang THPT: có nhãn "nội dung do AI tạo, không phải đề chính thức"', 'không phải đề thi chính thức của Bộ GD&ĐT' in home)
    check('Trang THPT: không tràn ngang trên điện thoại', no_overflow(page))
    page.screenshot(path=str(SHOTS / 'thpt_home.png'), full_page=True)
    G.fail.add('reading:r2')
    page.click('[data-mock]')
    page.wait_for_selector('.thpt-err [data-retry]', timeout=20000)
    ai = page.evaluate('() => window.__ai')
    check('Tạo đề: 6 lệnh gọi AI riêng cho 6 phần, tối đa 2 lệnh cùng lúc', ai['n'] == 6 and ai['max'] == 2, ai)
    check('Một phần lỗi → không mở đề, chỉ báo phần cần tạo lại', page.locator('.thpt-err li.fail').count() == 1 and page.locator('.thpt-err li.done').count() == 5 and active(page) is None)
    page.screenshot(path=str(SHOTS / 'thpt_gen_fail.png'))
    page.click('.thpt-err [data-retry]')
    page.wait_for_selector('[data-begin]', timeout=20000)
    ai = page.evaluate('() => window.__ai')
    check('Bấm "Tạo lại phần lỗi" → chỉ gọi AI thêm 1 lần cho đúng phần lỗi', ai['n'] == 7 and G.seen[-1] == 'reading:r2', (ai, G.seen))
    ready = text(page)
    A = active(page)
    check('Màn sẵn sàng: 40 câu · 50 phút · thang 10 · chưa tính giờ', all(x in ready for x in ('40 câu hỏi', '50 phút', 'Thang điểm 10', 'Bắt đầu tính giờ 50 phút')) and A['startedAt'] == 0 and A['endsAt'] == 0, ready[:300])
    check('Màn sẵn sàng: có nhãn AI + mã đề tham chiếu ' + A['ref'], 'không phải đề thi chính thức' in ready and A['ref'] in ready)
    page.click('[data-begin]')
    page.wait_for_selector('#thQ .thpt-opt')
    A = active(page)
    left = (A['endsAt'] - A['startedAt']) / 60000
    check('Bắt đầu → đồng hồ 50 phút theo giờ thật (endsAt tuyệt đối)', abs(left - 50) < 0.01, left)
    page.wait_for_function('() => /^(49|50):\\d\\d$/.test(document.querySelector("#thClock").textContent)')
    first = A['sections'][0]
    check('Phòng thi: câu đầu là "Question 1." thuộc phần ' + first['id'], 'Question 1.' in page.inner_text('#thQ') and first['label'] in page.inner_text('#thGh'))
    if first['type'] in ('cloze', 'notice', 'leaflet'):
        check('Phòng thi: văn bản có chỗ trống bấm được, đánh số theo toàn đề', page.locator('#thStim [data-goq]').count() == len(first['questions']))
    page.screenshot(path=str(SHOTS / 'thpt_room_q1.png'), full_page=True)
    answer_current(page, 'B')
    check('Chọn đáp án → lưu ngay, không tự chuyển câu', active(page)['answers'].get('1') == 'B' and 'Question 1.' in page.inner_text('#thQ') and page.inner_text('#thDone') == '1')
    page.click('#thQ [data-flag]')
    check('Đánh dấu câu → 🔖 hiện số câu đánh dấu', page.inner_text('#thFl') == '1' and active(page)['flags'].get('1') is True)
    page.click('#thQ [data-clear]')
    check('Xóa đáp án đã chọn', '1' not in active(page)['answers'] and page.inner_text('#thDone') == '0')
    page.click('[data-next]')
    check('Nút "Câu sau" chuyển sang câu 2', 'Question 2.' in page.inner_text('#thQ'))
    page.click('[data-grid]')
    page.wait_for_selector('#exSheet .thpt-grid')
    check('Bảng câu hỏi: 40 ô theo 6 phần, ô câu 1 có 🔖', page.locator('#exSheet .thpt-grid button').count() == 40 and page.locator('#exSheet .thpt-gsec').count() == 6 and 'fl' in page.get_attribute('#exSheet [data-goq="1"]', 'class'))
    page.screenshot(path=str(SHOTS / 'thpt_grid.png'))
    page.click('#exSheet [data-goq="40"]')
    check('Bảng câu hỏi: bấm 40 → tới câu 40', 'Question 40.' in page.inner_text('#thQ'))
    A = active(page)
    flat = [(s, q) for s in A['sections'] for q in s['questions']]
    plan = {}
    for i, (s, q) in enumerate(flat):
        if i < 30:
            plan[q['n']] = q['correct']
        elif i < 35:
            plan[q['n']] = 'ABCD'[('ABCD'.index(q['correct']) + 1) % 4]
    go_q(page, 1)
    for i in range(40):
        n = i + 1
        if n in plan:
            page.keyboard.press(plan[n].lower())
        if n == 12:
            page.reload()
            page.wait_for_selector('#thQ .thpt-opt')
            B = active(page)
            check('Tải lại trang giữa giờ → giữ đáp án, câu đang làm, không reset giờ', B['endsAt'] == A['endsAt'] and len(B['answers']) == 12 and 'Question 12.' in page.inner_text('#thQ'), (len(B['answers']), page.inner_text('#thQ')[:40]))
        if n < 40:
            page.keyboard.press('ArrowRight')
    check('Phím tắt A–D / ← → hoạt động; 35 câu đã trả lời', len(active(page)['answers']) == 35, len(active(page)['answers']))
    snap = active(page)
    page.click('header [data-submit]')
    page.wait_for_selector('#exSheet [data-yes]')
    msg = page.inner_text('#exSheet')
    check('Nộp bài khi còn câu trống → hỏi xác nhận "còn 5 câu chưa trả lời"', 'còn 5 câu chưa trả lời' in msg, msg)
    confirm_sheet(page, False)
    check('Hủy nộp → vẫn ở phòng thi', page.locator('#thQ').count() == 1 and active(page) is not None)
    page.click('header [data-submit]')
    confirm_sheet(page, True)
    wait_hash(page, '^#/review/')
    page.wait_for_selector('.rv-score')
    rv = text(page)
    check('Kết quả: 30 đúng · 5 sai · 5 bỏ trống → 7,5 điểm', '7,5 điểm' in rv and '30 đúng · 5 sai · 5 bỏ trống' in rv, rv[:300])
    check('Kết quả: có thời gian làm bài, tỷ lệ đúng, kết quả theo nhóm câu hỏi', 'Tỷ lệ chính xác 75%' in rv and 'Kết quả theo nhóm câu hỏi' in rv and page.locator('.ty-row').count() == 6)
    check('Chữa bài: 40 câu, có giải thích tiếng Việt, lý do phương án sai, bằng chứng bài đọc', page.locator('.thpt-rv-q').count() == 40 and 'Vì sao các phương án khác sai' in rv and 'Bằng chứng trong bài đọc' in rv and 'Từ vựng & ngữ pháp quan trọng' in rv)
    check('Chữa bài: câu hỏi và phương án giữ tiếng Anh (lang="en")', page.locator('.thpt-rv-q .rv-chs span[lang="en"]').count() == 160)
    check('Chữa bài: có nhãn AI', 'không phải đề thi chính thức của Bộ GD&ĐT' in rv)
    page.click('#rvF [data-f="bad"]')
    check('Lọc "Sai" → 5 câu', page.locator('.thpt-rv-q:not([hidden])').count() == 5)
    page.click('#rvF [data-f="blank"]')
    check('Lọc "Bỏ trống" → 5 câu', page.locator('.thpt-rv-q:not([hidden])').count() == 5)
    page.click('#rvF [data-f="all"]')
    page.screenshot(path=str(SHOTS / 'thpt_review.png'), full_page=False)
    check('Chữa bài: không tràn ngang', no_overflow(page))
    hist = page.evaluate("() => JSON.parse(localStorage.getItem('exam_history_v1') || '[]').filter((x) => x.exam === 'thpt')")
    check('Lịch sử thi thử được lưu (score 7,5, layout)', len(hist) == 1 and hist[0]['score'] == 7.5 and hist[0]['kind'] == 'mock' and hist[0]['layout'] == snap['layout'], hist)
    n0 = page.evaluate('() => window.__ai.n')
    page.click('.rv-act [data-retry] >> nth=0')
    wait_hash(page, '^#/test$')
    page.wait_for_selector('#thQ .thpt-opt')
    R = active(page)
    check('"Làm lại 10 câu sai" → bài luyện 10 câu, không gọi AI', R['total'] == 10 and R['kind'] == 'practice' and page.evaluate('() => window.__ai.n') == n0)
    q = R['sections'][0]['questions'][0]
    answer_current(page, q['correct'])
    page.click('#thQ [data-check]')
    check('Luyện tập: "Kiểm tra đáp án" → báo đúng + giải thích ngay', 'Chính xác' in page.inner_text('#thQ') and 'Giải thích' in page.inner_text('#thQ'))
    page.click('header [data-submit]')
    confirm_sheet(page, True)
    page.wait_for_selector('.rv-score')
    check('Kết thúc luyện tập → kết quả theo % đúng (không quy ra điểm 10)', '1/10 câu đúng' in text(page))
    return snap


def run_timeouts(page, snap):
    a = dict(snap)
    a['id'] = 'exp1'
    a['answers'] = {'1': snap['sections'][0]['questions'][0]['correct']}
    a['startedAt'] = int(time.time() * 1000) - 51 * 60000
    a['endsAt'] = a['startedAt'] + 50 * 60000
    page.evaluate("(a) => { localStorage.setItem('exam_active_v1', JSON.stringify(a)); location.hash = '#/test'; }", a)
    wait_hash(page, '^#/review/exp1$')
    page.wait_for_selector('.rv-score')
    rv = text(page)
    check('Mở lại sau khi hết giờ → tự nộp, chấm 1 câu = 0,25 điểm, thời gian tối đa 50 phút', '0,25 điểm' in rv and '50 phút / 50 phút' in rv, rv[:250])
    b = dict(snap)
    b['id'] = 'exp2'
    b['answers'] = {}
    b['startedAt'] = int(time.time() * 1000) - 50 * 60000 + 2500
    b['endsAt'] = b['startedAt'] + 50 * 60000
    page.evaluate("(a) => { localStorage.setItem('exam_active_v1', JSON.stringify(a)); location.hash = '#/test'; }", b)
    page.wait_for_selector('#thQ .thpt-opt')
    check('Còn vài giây: đồng hồ đỏ (≤ 5 phút)', 'low' in page.get_attribute('#thClock', 'class'))
    wait_hash(page, '^#/review/exp2$', 12000)
    page.wait_for_selector('.rv-score')
    check('Hết giờ khi đang làm → tự nộp bài, sang trang kết quả', '0 điểm' in text(page) and '40 bỏ trống' in text(page))


def run_practice(page, G):
    open_page(page, '#/thpt')
    page.wait_for_selector('.thpt-type')
    page.click('.thpt-type[data-pt="cloze"]')
    page.wait_for_selector('#exSheet [data-start]')
    page.click('#exSheet [data-group="n"] [data-v="5"]')
    n0 = page.evaluate('() => window.__ai.n')
    page.click('#exSheet [data-start]')
    page.wait_for_selector('#thQ .thpt-opt', timeout=15000)
    P = active(page)
    check('Luyện "Đọc điền từ" 5 câu → 1 lệnh AI, vào thẳng phòng làm bài (không chờ màn bắt đầu)', page.evaluate('() => window.__ai.n') - n0 == 1 and P['total'] == 5 and P['feedback'] == 'instant' and P['startedAt'] > 0)
    check('Luyện tập: đồng hồ đếm lên, không giới hạn', 'up' in page.get_attribute('#thClock', 'class'))
    page.click('#thStim [data-goq="3"]')
    check('Bấm chỗ trống (3) trong đoạn văn → tới câu 3', 'Question 3.' in page.inner_text('#thQ'))
    page.screenshot(path=str(SHOTS / 'thpt_practice.png'), full_page=True)
    for qq in P['sections'][0]['questions']:
        page.click('[data-grid]')
        page.click('#exSheet [data-goq="%d"]' % qq['n'])
        answer_current(page, qq['correct'])
    page.click('header [data-submit]')
    confirm_sheet(page, True)
    page.wait_for_selector('.rv-score')
    check('Hoàn thành luyện tập 5/5 → 100%, nút "Luyện tiếp"', '5/5 câu đúng' in text(page) and page.locator('[data-again]').count() >= 1)
    hist = page.evaluate("() => JSON.parse(localStorage.getItem('exam_history_v1') || '[]').filter((x) => x.exam === 'thpt' && x.kind === 'practice')")
    check('Kết quả luyện tập lưu riêng (kind=practice)', len(hist) >= 2)
    G.xss = True
    open_page(page, '#/thpt')
    page.wait_for_selector('.thpt-type')
    page.click('.thpt-type[data-pt="mixed"]')
    page.click('#exSheet [data-group="fb"] [data-v="end"]')
    page.click('#exSheet [data-start]')
    page.wait_for_selector('#thQ .thpt-opt', timeout=15000)
    Q = active(page)
    check('Luyện tổng hợp 10 câu: chọn "xem cuối bài" → không có nút Kiểm tra', Q['total'] == 10 and Q['feedback'] == 'end' and page.locator('#thQ [data-check]').count() == 0)
    for s in Q['sections']:
        for qq in s['questions']:
            page.click('[data-grid]')
            page.click('#exSheet [data-goq="%d"]' % qq['n'])
    page.click('header [data-submit]')
    confirm_sheet(page, True)
    page.wait_for_selector('.rv-score')
    for d in page.locator('details.thpt-rv-stim').all():
        d.evaluate('(e) => { e.open = true; }')
    page.wait_for_timeout(300)
    G.xss = False
    check('Nội dung AI chứa HTML/script → hiển thị dạng chữ, không chạy (chống XSS)', page.evaluate('() => !window.__xss && !document.querySelector("#exView img")'))


def run_language(page):
    open_page(page, '#/')
    page.wait_for_selector('.exam-hero.thpt')
    check('Mục Luyện thi (native=vi): có thẻ "Tốt nghiệp THPT"', 'Tốt nghiệp THPT' in text(page))
    page.evaluate("() => { localStorage.setItem('exam_active_v1', JSON.stringify({ id: 'keep1', exam: 'thpt', kind: 'mock', title: 'Thi thử tốt nghiệp THPT', startedAt: Date.now(), endsAt: Date.now() + 40 * 60000, total: 40, sections: [], answers: { '1': 'A' } })); }")
    page.evaluate("() => { localStorage.setItem('__native', 'en'); window.dispatchEvent(new CustomEvent('app-lang')); }")
    page.wait_for_function('() => !document.querySelector(".exam-hero.thpt")')
    hub = text(page)
    check('Đổi native → en: thẻ THPT biến mất ngay, không còn chữ THPT', 'THPT' not in hub and 'Tốt nghiệp' not in hub, hub[:200])
    n0 = page.evaluate('() => window.__ai.n')
    for h in ('#/thpt', '#/history/thpt', '#/review/exp1', '#/test'):
        page.evaluate('(h) => { location.hash = h; }', h)
        page.wait_for_function('() => location.hash === "#/" || location.hash === ""')
    page.wait_for_selector('#exToast.show')
    toast = page.inner_text('#exToast')
    check('native ≠ vi: mở trực tiếp #/thpt, #/history/thpt, #/review/<THPT>, #/test → báo không khả dụng (theo ngôn ngữ giao diện) và về trang chính', toast == catalog('vi')['ex.thpt_unavailable'], toast)
    check('native ≠ vi: không gọi AI, không tạo dữ liệu', page.evaluate('() => window.__ai.n') == n0)
    keep = active(page)
    check('native ≠ vi: bài THPT đang làm vẫn được giữ nguyên (không xóa, không reset giờ)', keep and keep['id'] == 'keep1' and keep['answers'] == {'1': 'A'})
    open_page(page, '?exam=thpt')
    page.wait_for_function('() => location.hash === "#/" || location.hash === ""')
    n0 = page.evaluate('() => window.__ai.n')
    check('native ≠ vi: tải lại với ?exam=thpt → không nạp module THPT, về trang chính', page.evaluate('() => !EX.thpt') and 'THPT' not in text(page))
    check('native ≠ vi: lịch sử ở trang chính không hiện bài THPT', page.locator('[data-rev="exp1"]').count() == 0)
    page.evaluate("() => EX.start('thpt', { kind: 'mock' })")
    page.wait_for_timeout(300)
    check('native ≠ vi: gọi EX.start("thpt") trực tiếp cũng bị chặn', page.evaluate('() => window.__ai.n') == n0 and active(page)['id'] == 'keep1')
    page.evaluate("() => EX.start('ielts', { kind: 'reading' })")
    page.wait_for_timeout(1500)
    held = page.evaluate("() => JSON.parse(localStorage.getItem('exam_active_hold_v1') || 'null')")
    check('native ≠ vi: bắt đầu IELTS khi có bài THPT dở → bài THPT được cất giữ, không mất', held and held['id'] == 'keep1')
    page.evaluate("() => { localStorage.removeItem('exam_active_v1'); localStorage.setItem('__native', 'vi'); window.dispatchEvent(new CustomEvent('app-lang')); }")
    page.wait_for_function('() => !!window.EX && !!EX.thpt', timeout=10000)
    open_page(page, '#/thpt')
    page.wait_for_selector('[data-th-resume]')
    back = active(page)
    check('Đổi lại native = vi → THPT hiện lại, bài đang giữ được trả về đúng, giờ không reset', back and back['id'] == 'keep1' and back['endsAt'] == keep['endsAt'])
    page.evaluate("() => { localStorage.removeItem('exam_active_v1'); localStorage.removeItem('exam_active_hold_v1'); }")


def run_pro(page):
    page.evaluate("() => localStorage.setItem('__locked', '1')")
    open_page(page, '#/thpt')
    page.wait_for_selector('.ex-lock')
    lock = text(page)
    check('FREE + native=vi: #/thpt → màn khóa PRO tiếng Việt cho THPT', 'Luyện thi tốt nghiệp THPT dành cho gói PRO' in lock)
    page.click('.ex-lock [data-pro-open]')
    pw = page.evaluate('() => window.__pw')
    check('Nút "Xem gói PRO" mở Paywall với nguồn thpt', pw and pw[-1].get('source') == 'thpt' and pw[-1].get('feature') == 'exam', pw)
    n0 = page.evaluate('() => window.__ai.n')
    page.evaluate("() => EX.thpt && location.hash !== '#/test' && (location.hash = '#/test')")
    page.wait_for_timeout(200)
    check('FREE: không tạo được đề (không gọi AI)', page.evaluate('() => window.__ai.n') == n0)
    page.evaluate("() => localStorage.setItem('__native', 'en')")
    open_page(page, '#/thpt')
    page.wait_for_function('() => location.hash === "#/" || location.hash === ""')
    page.wait_for_selector('.ex-lock')
    check('FREE + native=en: #/thpt → không lộ màn khóa THPT (báo không khả dụng, về khóa chung)', 'THPT' not in text(page))
    page.evaluate("() => { localStorage.setItem('__native', 'vi'); localStorage.setItem('__locked', '0'); }")


def run_ui_en(browser, G):
    ctx = browser.new_context(viewport={'width': 1280, 'height': 860}, color_scheme='dark')
    ctx.add_init_script(init_script('en'))
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.route('https://generativelanguage.googleapis.com/**', G.handler)
    page.route(ORIGIN + '/**', files)
    open_page(page, '#/thpt')
    page.wait_for_selector('[data-mock]')
    t = text(page)
    check('Giao diện English + native=vi: trang THPT vẫn hoàn toàn tiếng Việt', 'THI THỬ ĐỀ THI TỐT NGHIỆP THPT' in t and page.get_attribute('.thpt', 'lang') == 'vi')
    page.screenshot(path=str(SHOTS / 'thpt_home_dark_desktop.png'), full_page=True)
    page.click('[data-mock]')
    page.wait_for_selector('[data-begin]', timeout=20000)
    page.click('[data-begin]')
    page.wait_for_selector('#thQ .thpt-opt')
    page.click('[data-grid]')
    page.click('#exSheet [data-goq="%d"]' % next(s['from'] for s in active(page)['sections'] if s['type'] == 'reading'))
    cols = page.evaluate('() => getComputedStyle(document.querySelector("#thCols")).display')
    check('Máy tính (≥900px): bài đọc và câu hỏi chia 2 cột', cols == 'grid', cols)
    check('Máy tính, chế độ tối: không tràn ngang', no_overflow(page))
    page.screenshot(path=str(SHOTS / 'thpt_room_dark_desktop.png'))
    check('Giao diện English: không lỗi JavaScript', not errors, errors)
    ctx.close()


def main():
    G = Gemini()
    with sync_playwright() as p:
        b = p.chromium.launch()
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, color_scheme='light')
        ctx.add_init_script(init_script('vi'))
        page = ctx.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('https://generativelanguage.googleapis.com/**', G.handler)
        page.route(ORIGIN + '/**', files)
        snap = run_mock_flow(page, G)
        run_timeouts(page, snap)
        run_practice(page, G)
        run_language(page)
        run_pro(page)
        check('Không lỗi JavaScript trong toàn bộ luồng', not errors, errors)
        ctx.close()
        run_ui_en(b, G)
        b.close()
    print(f'\nẢnh chụp: {SHOTS}')
    print(f'{"✅" if not FAIL else "❌"} e2e_thpt: {len(PASS)} đạt, {len(FAIL)} lỗi')
    sys.exit(1 if FAIL else 0)


if __name__ == '__main__':
    main()
