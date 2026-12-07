#!/usr/bin/env python3
"""Kiểm tra độ tương phản chữ (WCAG) trong các trang WebApp khi app ở chế độ SÁNG và TỐI:
Học hôm nay (sau khi tạo bài mới), Tạo bài, API key, Gặp giáo viên, Hội thoại Live, Phiên dịch Live, Luyện thi, Ngữ pháp, 6000 từ. Báo lỗi nếu có chữ tương phản < 3:1 (gần như không đọc được). Bỏ qua nút đang vô hiệu hóa (WCAG 1.4.3 miễn cho thành phần không hoạt động);
nền gradient có màu đầu trong suốt được trộn lên nền của phần tử cha (07/12/2026 – đợt 17).

    python3 tools/e2e_contrast.py
"""
import sys, re
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import e2e, e2e_lesson
from playwright.sync_api import sync_playwright

CONTRAST_JS = r"""() => {
  // màu tính từ color-mix() có dạng color(srgb r g b / a) với r,g,b trong 0..1 (đợt 17: các trang dùng color-mix theo chế độ màu)
  const parse = c => { let m = c.match(/rgba?\(([^)]+)\)/); if (m) { const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
    m = c.match(/color\(srgb\s+([^)]+)\)/); if (m) { const p = m[1].split(/[ \/]+/).filter(Boolean).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p.length > 3 ? p[3] : 1]; } return null; };
  const lum = ([r, g, b]) => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const blend = (top, bot) => { const a = top[3]; return [top[0] * a + bot[0] * (1 - a), top[1] * a + bot[1] * (1 - a), top[2] * a + bot[2] * (1 - a), 1]; };
  const bgOf = el => { const stack = []; for (let e = el; e; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.backgroundImage && cs.backgroundImage !== 'none' && /gradient/.test(cs.backgroundImage)) { const m = cs.backgroundImage.match(/rgba?\([^)]+\)|color\(srgb[^)]+\)/); const g = m && parse(m[0]); if (g) { stack.push(g); if (g[3] >= 1) break; } } const c = parse(cs.backgroundColor); if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } } let bg = [255, 255, 255, 1]; if (stack.length && stack[stack.length - 1][3] >= 1) bg = stack.pop(); while (stack.length) bg = blend(stack.pop(), bg); return bg; };
  const out = []; const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode; const txt = t.textContent.trim(); if (txt.length < 2) continue;
    const el = t.parentElement; if (!el || seen.has(el)) continue; seen.add(el);
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (!r.width || !r.height || cs.visibility === 'hidden' || +cs.opacity === 0 || el.closest('[hidden],.hide,script,style,option,:disabled,[aria-disabled="true"]')) continue;
    let hiddenAnc = false; for (let e = el; e; e = e.parentElement) if (getComputedStyle(e).display === 'none') { hiddenAnc = true; break; } if (hiddenAnc) continue;
    let op = 1; for (let e = el; e; e = e.parentElement) op *= +getComputedStyle(e).opacity;
    const fg0 = parse(cs.color) || [0, 0, 0, 1]; const bg = bgOf(el); const fg = blend([fg0[0], fg0[1], fg0[2], fg0[3] * op], bg);
    const L1 = lum(fg), L2 = lum(bg); const ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    out.push({ txt: txt.slice(0, 40), ratio: Math.round(ratio * 100) / 100, tag: el.tagName, cls: el.className && el.className.baseVal === undefined ? el.className : '', fg: cs.color, bg: 'rgb(' + bg.slice(0, 3).map(Math.round).join(',') + ')' });
  }
  return out;
}"""


def check(fr, label, results):
    items = fr.evaluate(CONTRAST_JS)
    bad = [i for i in items if i['ratio'] < 3]
    weak = [i for i in items if 3 <= i['ratio'] < 4.5]
    mn = min((i['ratio'] for i in items), default=0)
    ok = items and not bad
    print(('✅' if ok else '❌'), f'{label}: {len(items)} đoạn chữ, tương phản thấp nhất {mn}:1, <3:1 = {len(bad)}, 3–4.5:1 = {len(weak)}')
    for i in bad[:8]:
        print('    ✗', i)
    results.append(bool(ok))


def run_scheme(pw, scheme, results):
    b = pw.chromium.launch()
    ctx = b.new_context(viewport={'width': 400, 'height': 860}, color_scheme=scheme)
    ctx.route(re.compile(r'https://generativelanguage\.googleapis\.com/.*'), e2e_lesson.route)
    page = ctx.new_page()
    page.goto(f'http://127.0.0.1:{e2e.PORT}/index.html')
    page.wait_for_selector('#boot', state='hidden', timeout=120000)
    page.wait_for_selector('#oName', timeout=10000)
    page.fill('#oName', 'Chung'); page.fill('#oKey', 'AIzaSyTEST_KEY_1234567890abcdef'); page.click('#oGo')
    page.wait_for_selector('#vHome:not([hidden])', timeout=60000); page.wait_for_timeout(1500)
    # Giao diện chính của app: 5 khu vực + Kho bài (cùng Design System, sáng/tối)
    for v, vid in [('home', 'vHome'), ('learn', 'vLearn'), ('tutor', 'vTutor'), ('progress', 'vProgress'), ('settings', 'vSettings'), ('library', 'vLibrary')]:
        page.evaluate(f"window.AppNav.show('{v}')"); page.wait_for_timeout(900)
        check(page.main_frame, f'[{scheme}] App – {v}', results)
        small = page.evaluate(f"""() => [...document.querySelectorAll('#{vid} button, #{vid} a, #tabbar button')].filter(e => {{ const r = e.getBoundingClientRect(); return r.width && r.height && (r.height < 40 || r.width < 40); }}).map(e => (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 30))""")
        print(('✅' if not small else '❌'), f'[{scheme}] App – {v}: nút bấm đủ lớn (≥40px; nút chính ≥44px)', small[:5])
        results.append(not small)
    page.evaluate("window.AppNav.show('home')")
    fr = e2e_lesson.create_lesson(page)
    shown = fr.evaluate("!!document.querySelector('.lesson.show')")
    print(('✅' if shown else '❌'), f'[{scheme}] Học hôm nay: bài mới hiển thị')
    results.append(shown)
    check(fr, f'[{scheme}] Học hôm nay – bài vừa tạo', results)
    fr.evaluate("document.querySelector('.lesson.show')&&document.querySelector('.lesson.show').scrollIntoView()")
    page.wait_for_timeout(400)
    page.screenshot(path=str(e2e.SHOTS / f'contrast_lesson_{scheme}.png'))
    fr.evaluate("window.scrollBy(0, 900)"); page.wait_for_timeout(300)
    page.screenshot(path=str(e2e.SHOTS / f'contrast_lesson2_{scheme}.png'))
    page.evaluate("AppPro.devGrant(1)")   # đợt 22: Luyện thi IELTS & SAT chỉ dành cho PRO → kiểm tra màu của trang Luyện thi cần tài khoản PRO
    # 07/12/2026 (đợt 17): ba trang Live hết ép nền tối → kiểm tra cả sáng lẫn tối; thêm Luyện thi, Ngữ pháp, 6000 từ
    for url, key, name in [('/webapp/taobai', 'taobai', 'Tạo bài'), ('/webapp/api-key', 'api-key', 'API key'),
                           ('/webapp/vip?teacher=1', 'vip', 'Gặp giáo viên'), ('/webapp/voice', 'voice', 'Hội thoại Live'),
                           ('/webapp/translator', 'translator', 'Phiên dịch Live'), ('/webapp/exam', 'exam', 'Luyện thi'),
                           ('/webapp/grammar', 'grammar', 'Ngữ pháp'), ('/webapp/tu6000/', 'vocab6000', 'Học 6000 từ')]:
        page.evaluate("(u)=>{const b=document.createElement('button');b.dataset.webapp=u;b.innerHTML='<b>x</b>';document.getElementById('vHome').appendChild(b);b.click();b.remove();}", url)
        page.wait_for_timeout(4000)
        f2 = next((f for f in page.frames if key in f.url), None)
        if not f2:
            print('❌', f'[{scheme}] không mở được {name}'); results.append(False); continue
        check(f2, f'[{scheme}] {name}', results)
        page.screenshot(path=str(e2e.SHOTS / f'contrast_{key}_{scheme}.png'))
    b.close()


def main():
    e2e.PORT = 8770
    e2e.serve()
    results = []
    with sync_playwright() as pw:
        for scheme in ('light', 'dark'):
            run_scheme(pw, scheme, results)
    print(f'\n{sum(results)}/{len(results)} kiểm tra đạt')
    sys.exit(0 if all(results) else 1)


if __name__ == '__main__':
    main()
