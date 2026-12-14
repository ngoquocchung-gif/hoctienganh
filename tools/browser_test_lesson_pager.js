#!/usr/bin/env node
'use strict';
const http = require('http'), fs = require('fs'), path = require('path');
let playwright;
try { playwright = require('playwright'); } catch (e) { try { playwright = require(path.join(require('child_process').execSync('npm root -g').toString().trim(), 'playwright')); } catch (x) { console.log('SKIP: chưa cài playwright'); process.exit(0); } }
const WEB = path.join(__dirname, '..', 'bot', 'webapp');
const MAP = { '/webapp/hoc-homnay': 'hoc_homnay.html', '/webapp/vip-lesson-core.js': 'vip_lesson_core.js', '/webapp/lesson-view.js': 'lesson_view.js', '/webapp/lesson-view.css': 'lesson_view.css', '/webapp/community_lib.js': 'community_lib.js' };
const srv = http.createServer((req, res) => {
  const u = req.url.split('?')[0], f = MAP[u];
  if (u === '/blank') { res.writeHead(200, { 'Content-Type': 'text/html' }); return res.end('<!doctype html><title>b</title>'); }
  if (!f) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': f.endsWith('.css') ? 'text/css' : f.endsWith('.js') ? 'application/javascript' : 'text/html; charset=utf-8' });
  fs.createReadStream(path.join(WEB, f)).pipe(res);
});
const sit = (i) => ({ title: 'Scene ' + i, context_vi: 'Tình huống ' + i, dialogue: [{ speaker: 'Barista', text: 'Hi, what can I get you?' }, { speaker: 'You', text: 'A small latte, please.' }, { speaker: 'Barista', text: 'For here or to go?' }, { speaker: 'You', text: 'To go, thanks.' }] });
const LESSON = {
  title: 'Ordering coffee politely at a busy cafe', level: 'A2', estimated_time: 20, introduction_vi: 'Hôm nay bạn học gọi cà phê lịch sự.',
  learning_objectives: ['Order a drink', 'Ask for the bill', 'Say for here or to go'],
  situations: [sit(1), sit(2), sit(3), sit(4)],
  vocabulary: ['latte', 'takeaway', 'cup', 'menu', 'bill', 'sugar', 'milk', 'straw', 'receipt', 'counter', 'queue', 'tip'].map((w) => ({ word: w, meaning_vi: 'nghĩa ' + w, example: 'I would like a ' + w + '.' })),
  grammar_point: { title: 'Polite requests', explanation_vi: 'Dùng would like + please', examples: ['I would like a tea.', 'Could I have the bill?'] },
  pronunciation: { target: 'latte', drill_sentences: ['A latte, please.'] },
  practice: [{ question: 'Order a tea.', answer: 'A tea, please.' }, { question: 'Ask for the bill.', answer: 'Could I have the bill, please?' }],
  speaking: { prompts: ['Order a latte.', 'Ask for the bill.'] },
  writing: { prompt: 'Write 4 sentences about your favourite cafe.', requirements: ['Use 3 new words', 'Use would like'] },
  quiz: { questions: [0, 1, 2, 3].map((i) => ({ question: 'Q' + i + '?', options: ['a', 'b', 'c'], answer: 'a' })) },
  review: { quick_review: ['latte', 'cup'], next_review_focus: ['would like'] },
};
const IMG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAgAAAAGCAIAAABxZ0isAAAAFklEQVR4XmMM6DnBgA0wYRVlYKCLBAD2cgGw2iojrgAAAABJRU5ErkJggg==';
let ok = 0, bad = 0;
const check = (cond, msg, extra) => { if (cond) { ok++; console.log('  ✓ ' + msg); } else { bad++; console.log('  ✗ ' + msg + (extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); } };

(async () => {
  await new Promise((r) => srv.listen(0, r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  const exe = process.argv[2] || ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find((p) => fs.existsSync(p));
  const browser = await playwright.chromium.launch({ executablePath: exe, args: ['--mute-audio'] });
  const cat = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'bot', 'i18n', 'vi', 'app.json'), 'utf8'));
  async function open(viewport, dir) {
    const ctx = await browser.newContext({ viewport, hasTouch: true });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.addInitScript((c) => { window.AppI18n = { t: (k, v) => String(c[k] || k).replace(/\{(\w+)\}/g, (m, n) => (v && n in v ? v[n] : m)), apply() {}, fmt: { date: (d) => String(d) } }; }, cat);
    if (dir) await page.addInitScript((d) => { document.addEventListener('DOMContentLoaded', () => { document.documentElement.dir = d; }); }, dir);
    await page.route('**/api/**', (route) => route.fulfill({ status: 403, json: { ok: false } }));
    await page.goto(base + '/blank');
    await page.evaluate(async (L) => {
      await new Promise((res, rej) => { const r = indexedDB.open('english_coach_vip_audio', 3); r.onupgradeneeded = () => { r.result.createObjectStore('audio', { keyPath: 'jobId' }); r.result.createObjectStore('lessons', { keyPath: 'jobId' }); };
        r.onsuccess = () => { const db = r.result, tx = db.transaction(['lessons'], 'readwrite'); tx.objectStore('lessons').put({ jobId: 'pg1', lesson: L, imageBlob: null, createdAt: 1, title: L.title, level: 'A2' }); tx.oncomplete = () => { db.close(); res(); }; tx.onerror = () => rej(tx.error); }; r.onerror = () => rej(r.error); });
      localStorage.setItem('english_coach_gemini_keys', '[]');
    }, LESSON);
    await page.goto(base + '/webapp/hoc-homnay?tab=mine');
    await page.waitForTimeout(300);
    await page.evaluate(() => openMine('pg1'));
    await page.waitForSelector('#lvPager');
    await page.waitForTimeout(400);
    return { ctx, page, errors };
  }
  const state = (page) => page.evaluate(() => {
    const p = document.getElementById('lvPager'), on = document.querySelectorAll('.lv-slide.on');
    return { pos: document.getElementById('lvPos').textContent, on: on.length, id: on[0] && on[0].id, chip: (document.querySelector('.lv-nav button.on') || {}).dataset?.go,
      left: p.scrollLeft, w: p.clientWidth, prev: document.getElementById('lvPrev').disabled, next: document.getElementById('lvNext').textContent };
  });

  console.log('Điện thoại 390×844');
  let { ctx, page, errors } = await open({ width: 390, height: 844 });
  const shape = await page.evaluate(() => {
    const p = document.getElementById('lvPager'), s = [...p.querySelectorAll(':scope > .lv-slide')], chips = document.querySelectorAll('.lv-nav [data-go]');
    const cs = getComputedStyle(p);
    return { n: s.length, chips: chips.length, sameRow: s.every((x) => x.offsetTop === s[0].offsetTop), widths: s.every((x) => Math.abs(x.getBoundingClientRect().width - p.clientWidth) < 2),
      snap: cs.scrollSnapType, ox: cs.overflowX, align: getComputedStyle(s[0]).scrollSnapAlign, inner: s.every((x) => getComputedStyle(x.querySelector('.lv-slide-in')).overflowY === 'auto') };
  });
  check(shape.n >= 9 && shape.n === shape.chips, 'Mỗi mục học là một trang riêng, số trang = số mục trên thanh điều hướng', shape);
  check(shape.sameRow && shape.widths, 'Các trang nằm trên một hàng ngang, mỗi trang rộng bằng vùng nội dung (không còn danh sách dọc)', shape);
  check(/x\s+mandatory/.test(shape.snap) && shape.ox === 'auto' && shape.align === 'start', 'Dùng CSS Scroll Snap ngang (x mandatory, snap-align start)', shape);
  check(shape.inner, 'Nội dung dài chỉ cuộn dọc bên trong từng trang', shape);
  let st = await state(page);
  check(st.pos === '1/' + shape.n && st.on === 1 && st.chip === 'guide' && st.prev === true, 'Mở bài: trang 1, chỉ báo 1/N, nút Trước bị khóa, mục Hướng dẫn được chọn', st);

  const pagerPt = await page.evaluate(() => { const r = document.getElementById('lvPager').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(pagerPt.x, pagerPt.y);
  await page.mouse.wheel(500, 0);
  await page.waitForTimeout(900);
  st = await state(page);
  check(st.pos === '2/' + shape.n && st.chip === 'dialogue' && Math.abs(st.left - st.w) < 3 && st.prev === false, 'Vuốt/cuộn ngang sang trái → sang đúng mục tiếp theo, đồng bộ số thứ tự, thanh mục và nút Trước', st);
  await page.mouse.wheel(-500, 0);
  await page.waitForTimeout(900);
  st = await state(page);
  check(st.pos === '1/' + shape.n && st.chip === 'guide', 'Vuốt sang phải → quay lại mục trước', st);

  await page.evaluate((u) => LessonView.setImage(u), IMG);
  const where = await page.evaluate(() => ({ n: document.querySelectorAll('#lvMedia').length, inSlide: !!document.querySelector('.lv-slide #lvMedia'), img: !document.getElementById('lvHeroImg').hidden }));
  check(where.n === 1 && !where.inSlide && where.img, 'Ảnh minh họa nằm ngoài các trang (một khung chung cho cả bài), không chỉ ở phần Lộ trình', where);
  const tops = [];
  for (let i = 0; i < shape.n; i++) {
    await page.click('.lv-nav [data-go] >> nth=' + i); await page.waitForTimeout(700);
    tops.push(await page.evaluate(() => { const m = document.getElementById('lvMedia').getBoundingClientRect(), im = document.getElementById('lvHeroImg'); return { top: Math.round(m.top), h: Math.round(m.height), vis: !im.hidden && im.getBoundingClientRect().width > 50 && m.bottom <= innerHeight && m.top >= 0, cap: document.getElementById('lvCapN').textContent, pos: document.getElementById('lvPos').textContent }; }));
  }
  check(tops.every((x) => x.vis && x.h >= 80 && Math.abs(x.top - tops[0].top) <= 1 && x.cap === x.pos), 'Ảnh hiển thị ở cả ' + shape.n + ' phần, cùng một vị trí cố định, chú thích đổi theo phần đang học', tops);
  await page.click('.lv-nav [data-go="guide"]'); await page.waitForTimeout(700);
  const mb = await page.evaluate(() => { const r = document.getElementById('lvMedia').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(mb.x, mb.y); await page.mouse.down(); await page.mouse.move(mb.x - 140, mb.y + 4, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(800);
  st = await state(page);
  const zoomAfterSwipe = await page.evaluate(() => !!document.querySelector('.lv-zoom'));
  check(st.pos === '2/' + shape.n && !zoomAfterSwipe, 'Vuốt ngang trên ảnh → sang phần tiếp theo (không mở nhầm ảnh phóng to)', [st, zoomAfterSwipe]);
  await page.click('#lvZoom'); await page.waitForTimeout(200);
  const zOpen = await page.evaluate(() => { const z = document.querySelector('.lv-zoom img'); return !!z && z.getAttribute('src') === document.getElementById('lvHeroImg').getAttribute('src'); });
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  const zClosed = await page.evaluate(() => !document.querySelector('.lv-zoom'));
  check(zOpen && zClosed, 'Bấm ⤢ mở ảnh toàn màn hình, Esc/bấm ra ngoài để đóng', [zOpen, zClosed]);
  await page.click('.lv-nav [data-go="guide"]'); await page.waitForTimeout(700);

  await page.click('.lv-nav [data-go="quiz"]');
  await page.waitForTimeout(900);
  st = await state(page);
  const chipVis = await page.evaluate(() => { const c = document.querySelector('.lv-nav button.on'), n = c.parentElement.getBoundingClientRect(), r = c.getBoundingClientRect(); return r.left >= n.left - 1 && r.right <= n.right + 1; });
  check(st.id === 'lv-s-quiz' && st.chip === 'quiz', 'Bấm tên mục trên thanh điều hướng → mở đúng trang', st);
  check(chipVis, 'Thanh điều hướng tự cuộn để mục đang chọn luôn nằm trong vùng nhìn thấy');
  await page.click('#lvNext'); await page.waitForTimeout(800);
  const afterNext = await state(page);
  await page.click('#lvPrev'); await page.waitForTimeout(800);
  st = await state(page);
  check(afterNext.id === 'lv-s-review' && st.id === 'lv-s-quiz', 'Nút Tiếp theo / Trước chuyển đúng một trang', [afterNext.id, st.id]);

  await page.click('#lv-s-quiz .lv-q .lv-opt >> nth=0');
  const quiz = await page.evaluate(() => ({ answered: document.querySelectorAll('#lv-s-quiz .lv-q.answered').length, score: document.getElementById('lvScore').textContent }));
  check(quiz.answered === 1 && /1\/4/.test(quiz.score), 'Bài kiểm tra trong trang vẫn chấm điểm và giải thích', quiz);

  await page.click('.lv-nav [data-go="vocab"]'); await page.waitForTimeout(800);
  const vs = await page.evaluate(async () => {
    const inner = document.querySelector('#lv-s-vocab .lv-slide-in'), p = document.getElementById('lvPager'), before = p.scrollLeft;
    inner.scrollTop = 0; await new Promise((r) => setTimeout(r, 50));
    return { tall: inner.scrollHeight > inner.clientHeight + 50, before };
  });
  const vp = await page.evaluate(() => { const r = document.querySelector('#lv-s-vocab .lv-slide-in').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + Math.min(60, r.height / 2) }; });
  await page.mouse.move(vp.x, vp.y);
  await page.mouse.wheel(0, 900);
  await page.waitForTimeout(700);
  const vs2 = await page.evaluate(() => ({ top: document.querySelector('#lv-s-vocab .lv-slide-in').scrollTop, left: document.getElementById('lvPager').scrollLeft, pos: document.getElementById('lvPos').textContent, compact: document.querySelector('.lv-pg').classList.contains('lv-compact'), docY: window.scrollY }));
  check(vs.tall && vs2.top > 100 && Math.abs(vs2.left - vs.before) < 2, 'Cuộn dọc trong trang dài chỉ cuộn nội dung, không chuyển sang mục khác', [vs, vs2]);
  check(vs2.compact, 'Khi cuộn xuống, phần đầu thu gọn để dành chỗ cho nội dung', vs2);
  const keep = await page.evaluate(() => { const m = document.getElementById('lvMedia').getBoundingClientRect(); return { h: Math.round(m.height), top: Math.round(m.top), vis: m.top >= 0 && m.bottom <= innerHeight && !document.getElementById('lvHeroImg').hidden }; });
  check(keep.vis && keep.h >= 60, 'Khi cuộn nội dung dài, ảnh vẫn cố định trên màn hình (chỉ thu gọn), không bị trôi mất', keep);

  await page.click('.lv-nav [data-go="write"]'); await page.waitForTimeout(800);
  await page.fill('#lvWrite', 'I like the cafe near my house because the coffee is good.');
  await page.click('#lv-s-write .lv-done'); await page.waitForTimeout(900);
  st = await state(page);
  const saved = await page.evaluate(() => { const k = Object.keys(localStorage); return { write: k.some((x) => x.startsWith('lv_write_') && localStorage.getItem(x).includes('cafe')), done: k.filter((x) => x.startsWith('lv_done_')).map((x) => Object.keys(JSON.parse(localStorage.getItem(x)))), pct: document.getElementById('lvPct').textContent, chipDone: document.querySelector('.lv-nav [data-go="write"]').classList.contains('done') }; });
  check(saved.write, 'Nhập bài viết trong trang: nội dung được lưu', saved);
  check(st.id === 'lv-s-quiz' && saved.done.flat().includes('write') && saved.pct.startsWith('1/') && saved.chipDone, '“Xong phần này” đánh dấu hoàn thành, cập nhật tiến độ và tự sang trang tiếp theo', [st, saved]);

  const lay = await page.evaluate(() => {
    const f = document.querySelector('.lv-foot').getBoundingClientRect(), d = document.documentElement;
    const btn = [...document.querySelectorAll('.lv-foot .lv-btn')].map((b) => b.getBoundingClientRect().height);
    return { footVisible: f.bottom <= innerHeight + 1 && f.top > 0, overflowX: d.scrollWidth - d.clientWidth, btn };
  });
  check(lay.footVisible && lay.overflowX <= 0 && lay.btn.every((h) => h >= 44), 'Nút Trước/Tiếp theo luôn nằm trong màn hình, dễ chạm (≥ 44 px), không tràn ngang', lay);
  await page.reload(); await page.waitForTimeout(300);
  await page.evaluate(() => openMine('pg1')); await page.waitForSelector('#lvPager'); await page.waitForTimeout(500);
  st = await state(page);
  const restored = await page.evaluate(() => ({ pct: document.getElementById('lvPct').textContent, write: document.getElementById('lvWrite').value }));
  check(st.id === 'lv-s-quiz' && restored.pct.startsWith('1/') && /cafe/.test(restored.write), 'Đóng rồi mở lại bài: khôi phục đúng trang đang học, tiến độ và bài viết', [st, restored]);
  await page.click('.lv-nav [data-go="review"]'); await page.waitForTimeout(800);
  st = await state(page);
  check(/Hoàn thành/.test(st.next), 'Trang cuối: nút Tiếp theo đổi thành Hoàn thành', st);
  check(!errors.length, 'Không có lỗi JS (điện thoại)', errors);
  await ctx.close();

  for (const [name, vp] of [['Điện thoại nhỏ 320×568', { width: 320, height: 568 }], ['Tablet 820×1180', { width: 820, height: 1180 }], ['Desktop 1280×800', { width: 1280, height: 800 }]]) {
    ({ ctx, page, errors } = await open(vp));
    const r = await page.evaluate(() => {
      const p = document.getElementById('lvPager'), s = document.querySelector('.lv-slide.on'), f = document.querySelector('.lv-foot').getBoundingClientRect(), d = document.documentElement;
      const m = document.getElementById('lvMedia').getBoundingClientRect(), pr = p.getBoundingClientRect();
      return { fit: Math.abs(s.getBoundingClientRect().width - p.clientWidth) < 2, foot: f.bottom <= innerHeight + 1, overflowX: d.scrollWidth - d.clientWidth, h: p.clientHeight,
        media: m.height >= 60 && m.top >= 0 && m.bottom <= innerHeight, side: innerWidth >= 720 ? m.right <= pr.left : m.bottom <= pr.top };
    });
    await page.click('#lvNext'); await page.waitForTimeout(800);
    const st2 = await state(page);
    check(r.fit && r.foot && r.overflowX <= 0 && r.h > 150 && st2.pos.startsWith('2/'), name + ': một trang vừa khung, nút điều hướng trong màn hình, không tràn ngang', [r, st2.pos]);
    check(r.media && r.side, name + ': khung ảnh luôn hiển thị, không đè lên nội dung bài (' + (vp.width >= 720 ? 'cột bên trái' : 'dải phía trên') + ')', r);
    check(!errors.length, name + ': không có lỗi JS', errors);
    await ctx.close();
  }

  console.log('Tiếng Ả Rập (RTL)');
  ({ ctx, page, errors } = await open({ width: 390, height: 844 }, 'rtl'));
  await page.click('#lvNext'); await page.waitForTimeout(900);
  await page.click('#lvNext'); await page.waitForTimeout(900);
  st = await state(page);
  check(st.pos.startsWith('3/') && st.id === 'lv-s-vocab' && st.left < 0, 'RTL: chuyển trang đúng chiều, chỉ báo vị trí đồng bộ', st);
  check(!errors.length, 'RTL: không có lỗi JS', errors);
  await ctx.close();

  await browser.close(); srv.close();
  console.log(`\n${ok} passed, ${bad} failed`);
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
