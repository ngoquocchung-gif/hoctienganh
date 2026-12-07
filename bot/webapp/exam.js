/* English AI Tutor – Luyện thi: điều hướng, trang chủ IELTS/SAT, lịch sử, xem lại (07/12/2026)
 *
 * Định tuyến bằng hash:  #/ (chọn kỳ thi) · #/ielts · #/sat · #/test (bài đang làm) · #/review/<id> · #/history/<exam>
 *                        · #/guide/<exam>. Mở thẳng: exam.html?exam=ielts|sat
 * Phụ thuộc exam_core.js, exam_ielts.js, exam_sat.js.
 */
(function () {
  'use strict';
  const EX = window.EX, I = EX.ielts, S = EX.sat;
  const { $, esc } = EX;
  const view = $('exView');

  // ------------------------------------------------------------------ khung trang
  function setHead(title, sub, back) {
    document.body.classList.remove('in-test');
    $('exTitle').textContent = title; $('exSub').textContent = sub || '';
    $('exBack').hidden = !back; $('exBack').dataset.to = back || '';
    document.title = title + ' · English AI Tutor';
  }
  $('exBack').onclick = () => { location.hash = $('exBack').dataset.to || '#/'; };
  // Thông báo chưa có key: trong app do inpage.js vẽ (banner chung); chỉ tự vẽ khi chạy ngoài app.
  function keyWarn() {
    return EX.keys().length || (window.AppWebView && window.AppWebView.keys) ? '' : '<div class="ex-warn"><b>🔑 Chưa có API key</b><span>Luyện thi cần API key để AI soạn đề và chấm bài. Hãy nạp key (nên đủ 3 key) rồi quay lại.</span><button class="ex-btn pri sm" data-keys>Nhập API key</button></div>';
  }
  view.addEventListener('click', (e) => {
    const k = e.target.closest('[data-keys]');
    if (!k) return;
    // 07/12/2026 (đợt 16): trong app mở bảng API key của app ngay trên trang; ngoài app mới chuyển sang trang api-key
    if (window.AppWebView && window.AppWebView.openKeys && window.AppWebView.openKeys('Luyện thi')) return;
    location.href = '/webapp/api-key.html?back=' + encodeURIComponent('/webapp/exam.html' + location.hash) + '&from=' + encodeURIComponent('Luyện thi');
  });

  // ------------------------------------------------------------------ dữ liệu tổng hợp
  function ieltsStats() {
    const h = EX.history.of('ielts');
    const latest = {}, series = { listening: [], reading: [], writing: [], speaking: [], overall: [] };
    h.slice().reverse().forEach((x) => {
      const b = x.bands || (x.kind !== 'mock' ? { [x.kind]: x.band } : {});
      Object.keys(b).forEach((k) => { if (series[k] && typeof b[k] === 'number') { series[k].push(b[k]); latest[k] = b[k]; } });
      if (x.kind === 'mock' && typeof x.band === 'number') series.overall.push(x.band);
    });
    const four = ['listening', 'reading', 'writing', 'speaking'];
    const overall = four.every((k) => typeof latest[k] === 'number') ? EX.overallBand(four.map((k) => latest[k])) : null;
    return { latest, series, overall, count: h.length };
  }
  function satStats() {
    const h = EX.history.of('sat');
    const full = h.filter((x) => x.total);
    const dom = {};
    h.forEach((x) => Object.keys(x.byDomain || {}).forEach((k) => { const d = dom[k] = dom[k] || { ok: 0, n: 0, section: x.byDomain[k].section, name: x.byDomain[k].name }; d.ok += x.byDomain[k].ok; d.n += x.byDomain[k].n; }));
    const last = h.find((x) => x.rw || x.math) || null;
    return { last, lastTotal: full[0] ? full[0].total : null, totals: full.slice(0, 10).reverse().map((x) => x.total), dom, count: h.length };
  }
  function resumeCard() {
    const a = EX.active.get(); if (!a) return '';
    const kind = a.exam === 'sat' ? 'Digital SAT' : 'IELTS';
    return '<div class="ex-resume"><span class="ex-resume-i">⏸️</span><div><b>Bài đang làm dở</b><small>' + kind + ' · ' + esc(a.title || '') + ' · lưu lúc ' + EX.fmtDate(a.savedAt) + '</small></div><button class="ex-btn pri sm" data-resume>Làm tiếp</button><button class="ex-btn ghost sm" data-drop aria-label="Bỏ bài">✕</button></div>';
  }
  function bindResume(root) {
    const r = root.querySelector('[data-resume]'); r && (r.onclick = () => { location.hash = '#/test'; });
    const d = root.querySelector('[data-drop]'); d && (d.onclick = async () => { if (await EX.confirm('Bỏ bài đang làm?', 'Bài làm dở sẽ bị xóa và không lưu kết quả.', 'Bỏ bài', true)) { EX.active.clear(); route(); } });
  }
  function recentList(items) {
    if (!items.length) return '<p class="muted center">Chưa có bài nào. Hãy bắt đầu bài đầu tiên!</p>';
    return '<div class="hist">' + items.map((x) => {
      const score = x.exam === 'sat' ? (x.total ? x.total : x.drill ? Math.round(x.drill.correct / x.drill.total * 100) + '%' : '—') : (typeof x.band === 'number' ? x.band.toFixed(1) : '—');
      return '<button class="hist-i" data-rev="' + esc(x.id) + '"' + (x.legacy ? ' data-legacy="1"' : '') + '><span class="hist-ico ' + x.exam + '">' + (x.exam === 'sat' ? '🇺🇸' : (I.SKILLS[x.kind] || { ico: '🏆' }).ico) + '</span><span class="hist-t"><b>' + esc(x.title) + '</b><small>' + EX.fmtDate(x.at) + (x.detail ? ' · ' + esc(x.detail) : '') + '</small></span><span class="hist-s">' + esc(score) + '<small>' + (x.exam === 'sat' ? (x.total ? '/1600' : '') : 'band') + '</small></span></button>';
    }).join('') + '</div>';
  }
  function bindRecent(root) {
    EX.qsa('[data-rev]', root).forEach((b) => (b.onclick = () => { if (b.dataset.legacy) { EX.toast('Bài từ phiên bản cũ chỉ lưu điểm, không có chi tiết để xem lại.'); return; } location.hash = '#/review/' + b.dataset.rev; }));
  }

  // ------------------------------------------------------------------ #/ chọn kỳ thi
  function hub() {
    setHead('Luyện thi', 'IELTS · Digital SAT');
    const is = ieltsStats(), ss = satStats(), cI = I.cfg(), cS = S.cfg();
    view.innerHTML = keyWarn() + resumeCard() +
      '<button class="exam-hero ielts" data-go="#/ielts"><div class="eh-top"><span class="eh-ico">🎓</span><span class="eh-tag">' + esc(cI.module) + '</span></div><b>IELTS</b><small>Listening · Reading · Writing · Speaking · Thi thử 4 kỹ năng</small>' +
      '<div class="eh-stats"><span><em>' + (is.overall != null ? is.overall.toFixed(1) : '—') + '</em>Overall ước tính</span><span><em>' + Number(cI.target).toFixed(1) + '</em>Mục tiêu</span><span><em>' + is.count + '</em>Bài đã làm</span></div><span class="eh-go">Vào luyện ›</span></button>' +
      '<button class="exam-hero sat" data-go="#/sat"><div class="eh-top"><span class="eh-ico">🇺🇸</span><span class="eh-tag">Bluebook</span></div><b>Digital SAT</b><small>Reading and Writing · Math · module thích ứng · luyện theo mảng kiến thức</small>' +
      '<div class="eh-stats"><span><em>' + (ss.lastTotal || '—') + '</em>Điểm gần nhất</span><span><em>' + cS.target + '</em>Mục tiêu</span><span><em>' + ss.count + '</em>Bài đã làm</span></div><span class="eh-go">Vào luyện ›</span></button>' +
      '<div class="ex-sec"><h3>Hoạt động gần đây</h3><button class="lnk" data-go="#/history/all">Xem tất cả</button></div>' + recentList(EX.history.all().slice(0, 5)) +
      '<p class="ex-foot">Đề do AI soạn mới mỗi lần theo cấu trúc đề thi hiện hành. Band/điểm là <b>ước tính luyện tập</b>, không phải điểm chính thức. Kết quả lưu trên thiết bị này.</p>';
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    bindResume(view); bindRecent(view);
  }

  // ------------------------------------------------------------------ #/ielts
  const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5];
  function ieltsHome() {
    setHead('IELTS', 'Luyện từng kỹ năng hoặc thi thử', '#/');
    const c = I.cfg(), st = ieltsStats();
    const weakest = ['listening', 'reading', 'writing', 'speaking'].filter((k) => typeof st.latest[k] === 'number').sort((a, b) => st.latest[a] - st.latest[b])[0];
    const missing = ['listening', 'reading', 'writing', 'speaking'].filter((k) => typeof st.latest[k] !== 'number');
    view.innerHTML = keyWarn() + resumeCard() +
      '<section class="ex-hero ielts"><div class="exh-l">' + EX.ring(st.overall || 0, 9, st.overall != null ? st.overall.toFixed(1) : '—', 'Overall', 112) + '</div><div class="exh-r">' +
      '<div class="seg" id="mod">' + ['Academic', 'General Training'].map((m) => '<button' + (c.module === m ? ' class="on"' : '') + ' data-m="' + m + '">' + m + '</button>').join('') + '</div>' +
      '<label class="exh-target">🎯 Mục tiêu <select id="tgt">' + BANDS.map((b) => '<option' + (Number(c.target) === b ? ' selected' : '') + '>' + b.toFixed(1) + '</option>').join('') + '</select></label>' +
      '<div class="exh-skills">' + ['listening', 'reading', 'writing', 'speaking'].map((k) => '<span><b>' + (typeof st.latest[k] === 'number' ? st.latest[k].toFixed(1) : '—') + '</b>' + I.SKILLS[k].name.slice(0, 1) + '</span>').join('') + '</div></div></section>' +
      (missing.length && missing.length < 4 ? '<div class="tipcard"><b>📊 Overall cần đủ 4 kỹ năng</b><p>Còn thiếu: ' + missing.map((k) => I.SKILLS[k].vi).join(', ') + '. Làm mỗi kỹ năng một bài hoặc thi thử rút gọn để có Overall.</p></div>' : '') +
      (weakest && st.latest[weakest] < Number(c.target) ? '<div class="tipcard"><b>💡 Ưu tiên luyện ' + I.SKILLS[weakest].name + '</b><p>Kỹ năng thấp nhất của bạn (' + st.latest[weakest].toFixed(1) + ') – nâng kỹ năng yếu nhất giúp Overall tăng nhanh nhất.</p></div>' : '') +
      '<div class="ex-sec"><h3>Luyện từng kỹ năng</h3></div><div class="skill-grid">' + Object.keys(I.SKILLS).map((k) => {
        const s = I.SKILLS[k], ser = st.series[k];
        return '<button class="skill-c" data-skill="' + k + '" style="--k:' + s.color + '"><span class="sk-ico">' + s.ico + '</span><b>' + s.name + '</b><small>' + s.fmt + '</small><span class="sk-band">' + (ser.length ? 'Gần nhất <b>' + ser[ser.length - 1].toFixed(1) + '</b>' : 'Chưa làm') + '</span>' + EX.spark(ser.slice(-6), 0, 9, 120, 28) + '</button>';
      }).join('') + '</div>' +
      '<button class="mock-c" data-mock><span class="mk-ico">🏆</span><span class="mk-t"><b>Thi thử rút gọn 4 kỹ năng</b><small>Listening 1 phần · Reading 1 bài · Writing Task 2 · Speaking Part 1–2 · khoảng 80 phút · ra Overall Band</small></span><span class="mk-go">›</span></button>' +
      '<div class="ex-links"><button data-go="#/guide/ielts">📘 Cấu trúc đề & chiến lược</button><button data-go="#/history/ielts">📈 Lịch sử & tiến độ</button></div>' +
      (st.series.overall.length > 1 ? '<div class="ex-card"><h3>Overall các lần thi thử</h3>' + EX.spark(st.series.overall.slice(-10), 3, 9) + '</div>' : '');
    $('mod').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { I.setCfg({ module: b.dataset.m }); ieltsHome(); } };
    $('tgt').onchange = () => { I.setCfg({ target: Number($('tgt').value) }); ieltsHome(); };
    EX.qsa('[data-skill]', view).forEach((b) => (b.onclick = () => ieltsSetup(b.dataset.skill)));
    view.querySelector('[data-mock]').onclick = () => confirmStart('ielts', { kind: 'mock', mode: 'exam' }, 'Thi thử rút gọn', 'Bài thi gồm 4 phần liên tiếp, khoảng 80 phút, tính giờ như thi thật. Bạn có thể thoát giữa chừng và làm tiếp sau.');
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    bindResume(view);
  }
  function modeSeg(def) { return '<div class="opt-h">Chế độ</div><div class="seg wide" data-group="mode"><button data-v="exam"' + (def !== 'practice' ? ' class="on"' : '') + '>⏱️ Thi thật</button><button data-v="practice"' + (def === 'practice' ? ' class="on"' : '') + '>🧘 Luyện tập</button></div>'; }
  function optList(group, items, def) { return '<div class="opts" data-group="' + group + '">' + items.map((x) => '<button class="opt' + (String(x.v) === String(def) ? ' on' : '') + '" data-v="' + x.v + '"><b>' + esc(x.t) + '</b>' + (x.d ? '<small>' + esc(x.d) + '</small>' : '') + '</button>').join('') + '</div>'; }
  function readOpts(root) { const o = {}; EX.qsa('[data-group]', root).forEach((g) => { const on = g.querySelector('.on'); if (on) o[g.dataset.group] = on.dataset.v; }); return o; }
  function bindOpts(root, onChange) { root.addEventListener('click', (e) => { const b = e.target.closest('[data-group] [data-v]'); if (!b) return; EX.qsa('[data-v]', b.parentElement).forEach((x) => x.classList.toggle('on', x === b)); onChange && onChange(readOpts(root)); }); }
  function ieltsSetup(k) {
    const c = I.cfg(); let html = '';
    if (k === 'listening') html = optList('part', [1, 2, 3, 4].map((p) => ({ v: p, t: I.LPARTS[p].t, d: I.LPARTS[p].d })).concat([{ v: 'full', t: 'Đủ 4 phần · 40 câu', d: 'Như bài thi thật, khoảng 30 phút nghe + 2 phút kiểm tra.' }]), 1) + modeSeg('exam') + '<p class="muted small" id="mHint">Thi thật: có thời gian đọc trước câu hỏi, audio chỉ phát một lần, không tua.</p>';
    if (k === 'reading') html = optList('part', [1, 2, 3].map((p) => ({ v: p, t: (c.module === 'Academic' ? '' : 'Section ' + p + ' · ') + I.RPARTS[p].t, d: I.RPARTS[p].d })).concat([{ v: 'full', t: 'Đủ 3 bài · 40 câu · 60 phút', d: 'Như bài thi thật.' }]), 1) + modeSeg('exam') + '<p class="muted small" id="mHint">Thi thật: đếm ngược, hết giờ tự nộp. Luyện tập: không giới hạn thời gian.</p>';
    if (k === 'writing') html = optList('task', [{ v: 1, t: 'Task 1', d: c.module === 'Academic' ? 'Mô tả biểu đồ/bảng số liệu · ≥150 từ · 20 phút' : 'Viết thư · ≥150 từ · 20 phút' }, { v: 2, t: 'Task 2', d: 'Bài luận nghị luận · ≥250 từ · 40 phút · chiếm 2/3 điểm Writing' }], 2) + '<div id="wSub"></div>' + modeSeg('exam');
    if (k === 'speaking') html = optList('sp', [{ v: 'full', t: 'Đủ 3 phần', d: 'Part 1 → Part 2 (1 phút chuẩn bị, nói 2 phút) → Part 3 · 11–14 phút' }, { v: 1, t: 'Part 1', d: '5 câu hỏi về chủ đề quen thuộc' }, { v: 2, t: 'Part 2', d: 'Thẻ đề, 1 phút chuẩn bị, nói 1–2 phút' }, { v: 3, t: 'Part 3', d: '5 câu thảo luận chuyên sâu' }], 'full') + '<p class="muted small">Cần quyền micro. Câu hỏi được đọc bằng giọng máy của điện thoại; bạn trả lời bằng giọng nói.</p>';
    const b = EX.sheet(html + '<button class="ex-btn pri wide" data-start>Bắt đầu</button>', { title: I.SKILLS[k].ico + ' ' + I.SKILLS[k].name + ' · ' + c.module });
    const subW = (o) => { const box = b.querySelector('#wSub'); if (!box) return; const t1 = String(o.task) === '1'; box.innerHTML = t1 && c.module === 'Academic' ? '<div class="opt-h">Loại biểu đồ</div>' + chips('sub', I.CHART_VI) : t1 ? '<div class="opt-h">Loại thư</div>' + chips('sub', { random: 'Ngẫu nhiên', formal: 'Trang trọng', 'semi-formal': 'Bán trang trọng', informal: 'Thân mật' }) : '<div class="opt-h">Dạng đề</div>' + chips('sub', I.ESSAY_VI); };
    let lastTask = null;
    bindOpts(b, (o) => { if (String(o.task) !== lastTask) { lastTask = String(o.task); subW(o); } const hEl = b.querySelector('#mHint'); if (hEl && k === 'listening') hEl.textContent = o.mode === 'practice' ? 'Luyện tập: nghe lại, tua, chỉnh tốc độ thoải mái. Không giới hạn thời gian.' : 'Thi thật: có thời gian đọc trước câu hỏi, audio chỉ phát một lần, không tua.'; });
    lastTask = String(readOpts(b).task); subW(readOpts(b));
    b.querySelector('[data-start]').onclick = () => { const o = readOpts(b); EX.closeSheet(); start('ielts', Object.assign({ kind: k }, o)); };
  }
  function chips(group, map) { return '<div class="chips" data-group="' + group + '">' + Object.keys(map).map((k, i) => '<button data-v="' + k + '"' + (i === 0 ? ' class="on"' : '') + '>' + esc(map[k]) + '</button>').join('') + '</div>'; }

  // ------------------------------------------------------------------ #/sat
  function satHome() {
    setHead('Digital SAT', 'Mô phỏng phòng thi Bluebook', '#/');
    const c = S.cfg(), st = satStats();
    const doms = Object.keys(st.dom).map((k) => Object.assign({ key: k }, st.dom[k]));
    const weak = doms.filter((d) => d.n >= 3).sort((a, b) => a.ok / a.n - b.ok / b.n)[0];
    view.innerHTML = keyWarn() + resumeCard() +
      '<section class="ex-hero sat"><div class="exh-l">' + EX.ring(st.lastTotal ? st.lastTotal - 400 : 0, 1200, st.lastTotal || '—', 'Tổng gần nhất', 112) + '</div><div class="exh-r">' +
      '<label class="exh-target">🎯 Mục tiêu <select id="tgt">' + [1000, 1100, 1200, 1300, 1350, 1400, 1450, 1500, 1550].map((v) => '<option' + (Number(c.target) === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
      '<div class="exh-skills two"><span><b>' + (st.last && st.last.rw ? st.last.rw : '—') + '</b>Reading & Writing</span><span><b>' + (st.last && st.last.math ? st.last.math : '—') + '</b>Math</span></div>' + (st.totals.length > 1 ? EX.spark(st.totals, 400, 1600, 200, 36) : '') + '</div></section>' +
      '<div class="ex-sec"><h3>Thi thử</h3></div>' +
      '<button class="mock-c sat" data-k="sat_full"><span class="mk-ico">🏁</span><span class="mk-t"><b>Thi thử đầy đủ</b><small>98 câu · 2 giờ 14 phút + 10 phút nghỉ · 4 module thích ứng · điểm 400–1600</small></span><span class="mk-go">›</span></button>' +
      '<div class="skill-grid two"><button class="skill-c" data-k="sat_rw" style="--k:#2563eb"><span class="sk-ico">📚</span><b>Reading and Writing</b><small>54 câu · 64 phút · 2 module</small></button><button class="skill-c" data-k="sat_math" style="--k:#0f766e"><span class="sk-ico">➗</span><b>Math</b><small>44 câu · 70 phút · 2 module · máy tính</small></button></div>' +
      '<div class="ex-sec"><h3>Luyện nhanh theo mảng kiến thức</h3></div><div class="dom-list">' + ['rw', 'math'].map((s) => S.DOMAINS[s].map((d) => { const x = st.dom[d.key]; return '<button class="dom-i" data-drill="' + s + ':' + d.key + '"><span class="dom-s ' + s + '">' + (s === 'rw' ? 'R&W' : 'Math') + '</span><span class="dom-t"><b>' + esc(d.name) + '</b><small>' + esc(d.vi) + '</small></span>' + (x ? '<span class="dom-p">' + Math.round(x.ok / x.n * 100) + '%</span>' : '<span class="dom-p muted">—</span>') + '</button>'; }).join('')).join('') + '</div>' +
      (weak ? '<div class="tipcard"><b>💡 Mảng yếu nhất: ' + esc(weak.name) + ' (' + Math.round(weak.ok / weak.n * 100) + '%)</b><p>Luyện nhanh 10 câu mảng này mỗi ngày là cách tăng điểm hiệu quả nhất.</p></div>' : '') +
      '<div class="ex-links"><button data-go="#/guide/sat">📘 Cấu trúc đề & chiến lược</button><button data-go="#/history/sat">📈 Lịch sử & tiến độ</button></div>';
    $('tgt').onchange = () => { S.setCfg({ target: Number($('tgt').value) }); satHome(); };
    EX.qsa('[data-k]', view).forEach((b) => (b.onclick = () => satSetup(b.dataset.k)));
    EX.qsa('[data-drill]', view).forEach((b) => (b.onclick = () => { const [s, d] = b.dataset.drill.split(':'); drillSetup(s, d); }));
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    bindResume(view);
  }
  function satSetup(kind) {
    const t = { sat_full: ['🏁 Thi thử Digital SAT đầy đủ', 'Reading and Writing (2 module × 27 câu × 32 phút) → nghỉ 10 phút → Math (2 module × 22 câu × 35 phút). Module 2 khó hay dễ tùy kết quả Module 1. Mỗi module được AI soạn khi bạn tới nơi (20–60 giây).'], sat_rw: ['📚 Section Reading and Writing', '2 module × 27 câu, mỗi module 32 phút. Mỗi câu một đoạn văn ngắn.'], sat_math: ['➗ Section Math', '2 module × 22 câu, mỗi module 35 phút. Có máy tính và bảng công thức.'] }[kind];
    const b = EX.sheet('<p class="ex-p">' + esc(t[1]) + '</p><div class="opt-h">Chế độ</div><div class="seg wide" data-group="timed"><button class="on" data-v="1">⏱️ Tính giờ như thi thật</button><button data-v="0">🧘 Không tính giờ</button></div><ul class="ex-ul small"><li>🔖 Đánh dấu câu để xem lại · A̶B̶C̶ gạch bỏ phương án</li><li>SAT không trừ điểm câu sai – đừng bỏ trống</li><li>Có thể thoát giữa chừng, bài được lưu để làm tiếp</li></ul><button class="ex-btn pri wide" data-start>Bắt đầu</button>', { title: t[0] });
    bindOpts(b);
    b.querySelector('[data-start]').onclick = () => { const o = readOpts(b); EX.closeSheet(); start('sat', { kind, timed: o.timed !== '0' }); };
  }
  function drillSetup(section, domain) {
    const d = S.DOMAINS[section].find((x) => x.key === domain);
    const b = EX.sheet('<p class="ex-p"><b>' + esc(d.vi) + '</b><br><span class="muted small">Dạng câu: ' + esc(d.skills.join(' · ')) + '</span></p><div class="opt-h">Số câu</div><div class="chips" data-group="n"><button data-v="5">5</button><button class="on" data-v="10">10</button><button data-v="15">15</button></div><div class="opt-h">Độ khó</div><div class="chips" data-group="route"><button class="on" data-v="mixed">Hỗn hợp</button><button data-v="easy">Dễ – vừa</button><button data-v="hard">Vừa – khó</button></div><div class="opt-h">Chế độ</div><div class="seg wide" data-group="timed"><button data-v="1">⏱️ Tính giờ</button><button class="on" data-v="0">🧘 Không tính giờ</button></div><button class="ex-btn pri wide" data-start>Bắt đầu luyện</button>', { title: '⚡ ' + d.name });
    bindOpts(b);
    b.querySelector('[data-start]').onclick = () => { const o = readOpts(b); EX.closeSheet(); start('sat', { kind: 'sat_drill', section, domain, n: Number(o.n) || 10, route: o.route || 'mixed', timed: o.timed === '1' }); };
  }

  // ------------------------------------------------------------------ bắt đầu / làm bài
  async function confirmStart(exam, opt, title, msg) { if (await EX.confirm(title, msg, 'Bắt đầu')) start(exam, opt); }
  async function start(exam, opt) {
    if (!EX.keys().length) { EX.toast('Cần API key để AI soạn đề. Hãy nạp key trước.'); return; }
    const cur = EX.active.get();
    if (cur && !(await EX.confirm('Thay bài đang làm dở?', 'Bạn đang có bài "' + (cur.title || '') + '" chưa xong. Bắt đầu bài mới sẽ xóa bài đó.', 'Bắt đầu bài mới', true))) return;
    EX.active.clear();
    setHead('Đang soạn đề…', '', exam === 'sat' ? '#/sat' : '#/ielts');
    document.body.classList.add('in-test');
    view.innerHTML = '<div class="tst"><header class="tst-bar"><button class="tst-x" data-cancel aria-label="Hủy">✕</button><div class="tst-t"><b>' + (exam === 'sat' ? 'Digital SAT' : 'IELTS') + '</b><small>Đang chuẩn bị bài thi</small></div></header><div class="tst-load" id="tLoad"></div></div>';
    let cancelled = false; const startHash = location.hash;
    view.querySelector('[data-cancel]').onclick = () => { cancelled = true; location.hash = exam === 'sat' ? '#/sat' : '#/ielts'; };
    try {
      const A = exam === 'sat' ? await S.create(opt, $('tLoad')) : await I.create(opt, $('tLoad'));
      if (cancelled) { EX.active.clear(); return; }
      A.opt = opt; EX.active.save(A);
      if (location.hash !== startHash) { EX.toast('Đề đã sẵn sàng. Bấm "Làm tiếp" để vào phòng thi.'); route(); return; }
      if (location.hash === '#/test') runTest(); else location.hash = '#/test';
    } catch (e) {
      if (cancelled || location.hash !== startHash) return;
      EX.errorBox($('tLoad'), e, () => start(exam, opt));
    }
  }
  EX.start = start;
  let busyEl = null;
  function ctxFor(A) {
    return {
      exit() { EX.active.save(A); EX.cleanup(); EX.toast('Đã lưu bài. Bạn có thể làm tiếp bất cứ lúc nào.'); location.hash = A.exam === 'sat' ? '#/sat' : '#/ielts'; },
      busy(title, steps) { busyEl = document.createElement('div'); busyEl.className = 'ex-busy'; document.body.appendChild(busyEl); busyEl._ld = EX.loading(busyEl, title, steps); },
      unbusy() { if (busyEl) { busyEl._ld && busyEl._ld.stop(); busyEl.remove(); busyEl = null; } },
      finishSection(res) {
        this.unbusy();
        if (A.finished || ((EX.active.get() || {}).id !== A.id)) return; // đồng hồ/sự kiện của bài đã bỏ
        const sec = A.sections[A.cur]; sec.result = res; sec.done = true;
        if (A.cur + 1 < A.sections.length) {
          A.cur++; EX.active.save(A);
          const nx = A.sections[A.cur];
          view.innerHTML = '<div class="tst"><header class="tst-bar"><button class="tst-x" data-x aria-label="Thoát">✕</button><div class="tst-t"><b>' + esc(A.title) + '</b><small>Phần ' + (A.cur + 1) + '/' + A.sections.length + '</small></div></header><div class="bb-inter"><div class="bb-break"><div class="big">' + I.SKILLS[nx.kind].ico + '</div><h2>Tiếp theo: ' + I.SKILLS[nx.kind].name + '</h2><p class="muted">Đã xong ' + I.SKILLS[sec.kind].name + (typeof res.band === 'number' ? ' (Band ước tính ' + res.band.toFixed(1) + ')' : '') + '. Nghỉ một chút nếu cần rồi bắt đầu phần tiếp theo.</p><button class="ex-btn pri wide" data-go>Bắt đầu ' + I.SKILLS[nx.kind].name + '</button></div></div></div>';
            view.querySelector('[data-go]').onclick = () => runTest();
          view.querySelector('[data-x]').onclick = () => this.exit();
          return;
        }
        this.finishExam(null);
      },
      async finishExam(satRes) {
        this.unbusy();
        if (A.finished || ((EX.active.get() || {}).id !== A.id)) return;
        const rec = { id: A.id, exam: A.exam, kind: A.kind, title: A.title, at: Date.now() };
        if (A.exam === 'sat') {
          A.result = satRes;
          Object.assign(rec, { total: satRes.total || null, rw: satRes.sections.rw ? satRes.sections.rw.score : null, math: satRes.sections.math ? satRes.sections.math.score : null, drill: satRes.drill || null, byDomain: satRes.byDomain,
            detail: satRes.total ? 'R&W ' + satRes.sections.rw.score + ' · Math ' + satRes.sections.math.score : satRes.drill ? satRes.drill.correct + '/' + satRes.drill.total + ' câu đúng' : '' });
        } else {
          const sm = I.summary(A); Object.assign(rec, sm);
          A.sections.forEach((s) => { delete s.clips; });
        }
        EX.history.add(rec);
        await EX.reviews.put({ id: A.id, at: rec.at, attempt: A, summary: rec });
        A.finished = true; EX.active.clear(); EX.haptic('success');
        EX.learning(A, rec);   // Learning Hub: chỉ khi bài đã hoàn thành và đã lưu (autosave/thoát tạm/đổi phần không gửi)
        location.hash = '#/review/' + A.id;
      },
      start(exam, opt) { start(exam, opt); },
    };
  }
  function runTest() {
    EX.cleanup();
    const A = EX.active.get();
    if (!A) { location.hash = '#/'; return; }
    view.innerHTML = '';
    const ctx = ctxFor(A);
    try {
      if (A.exam === 'sat') return S.render(A, view, ctx);
      const sec = A.sections[A.cur];
      if (!sec) return ctx.finishExam(null);
      if (sec.kind === 'listening' || sec.kind === 'reading') return I.renderObjective(A, view, ctx);
      if (sec.kind === 'writing') return I.renderWriting(A, view, ctx);
      if (sec.kind === 'speaking') return I.renderSpeaking(A, view, ctx);
    } catch (e) {
      console.error(e);
      view.innerHTML = '<div class="ex-err"><b>⚠️ Không mở được bài</b><p>' + esc(EX.friendly(e)) + '</p><button class="ex-btn danger" data-drop>Bỏ bài này</button></div>';
      view.querySelector('[data-drop]').onclick = () => { EX.active.clear(); location.hash = '#/'; };
    }
  }

  // ------------------------------------------------------------------ #/review/<id>
  async function review(id) {
    setHead('Kết quả', '', '#/');
    view.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div><b>Đang mở kết quả…</b></div>';
    const R = await EX.reviews.get(id);
    if (!R) { view.innerHTML = '<div class="ex-err"><b>Không tìm thấy bài</b><p>Có thể bài đã cũ và được dọn khỏi máy.</p><button class="ex-btn pri" data-home>Về Luyện thi</button></div>'; view.querySelector('[data-home]').onclick = () => { location.hash = '#/'; }; return; }
    const A = R.attempt, back = A.exam === 'sat' ? '#/sat' : '#/ielts';
    setHead(A.title, 'Kết quả · ' + EX.fmtDate(R.at), back);
    const actions = '<div class="rv-act"><button class="ex-btn pri" data-again>↻ Làm đề mới cùng dạng</button><button class="ex-btn ghost" data-back>' + (A.exam === 'sat' ? 'Về Digital SAT' : 'Về IELTS') + '</button></div>';
    const ctx = { start: (e, o) => start(e, o) };
    if (A.exam === 'sat') {
      const r = S.review(A, A.result);
      view.innerHTML = '<div class="rv">' + r.html + actions + '</div>';
      r.after(view, ctx);
    } else if (A.sections.length > 1) {
      const sm = R.summary, b = sm.bands || {};
      let h = '<div class="rv-score">' + EX.ring(sm.band || 0, 9, sm.band != null ? sm.band.toFixed(1) : '—', 'Overall', 108) + '<div class="rv-sc-t"><b>Overall Band ước tính</b><div class="mock-bands">' + ['listening', 'reading', 'writing', 'speaking'].map((k) => '<span><b>' + (typeof b[k] === 'number' ? b[k].toFixed(1) : '—') + '</b>' + I.SKILLS[k].vi + '</span>').join('') + '</div><small class="muted">Overall = trung bình 4 kỹ năng, làm tròn theo quy tắc IELTS.</small></div></div>';
      h += '<div class="rv-tabs" id="rvTabs">' + A.sections.map((s, i) => '<button data-i="' + i + '"' + (i === 0 ? ' class="on"' : '') + '>' + I.SKILLS[s.kind].ico + ' ' + I.SKILLS[s.kind].name + '</button>').join('') + '</div><div id="rvBody"></div>';
      view.innerHTML = '<div class="rv">' + h + actions + '</div>';
      const show = (i) => { const s = A.sections[i]; const r = I.reviewSection(A, s, s.result); $('rvBody').innerHTML = r.html; r.after($('rvBody'), ctx); EX.qsa('#rvTabs button').forEach((x) => x.classList.toggle('on', Number(x.dataset.i) === i)); };
      $('rvTabs').onclick = (e) => { const t = e.target.closest('[data-i]'); if (t) show(Number(t.dataset.i)); };
      show(0);
    } else {
      const s = A.sections[0]; const r = I.reviewSection(A, s, s.result);
      view.innerHTML = '<div class="rv">' + r.html + actions + '</div>';
      r.after(view, ctx);
    }
    view.querySelector('[data-again]').onclick = () => start(A.exam, A.opt || { kind: A.kind });
    view.querySelector('[data-back]').onclick = () => { location.hash = back; };
    try { window.scrollTo(0, 0); } catch (_) {}
  }

  // ------------------------------------------------------------------ #/history/<exam>
  function history(exam) {
    setHead('Lịch sử luyện thi', exam === 'all' ? 'Tất cả' : exam === 'sat' ? 'Digital SAT' : 'IELTS', exam === 'all' ? '#/' : '#/' + exam);
    const list = exam === 'all' ? EX.history.all() : EX.history.of(exam);
    let chart = '';
    if (exam === 'ielts') {
      const st = ieltsStats();
      chart = '<div class="ex-card"><h3>Band theo kỹ năng</h3>' + ['listening', 'reading', 'writing', 'speaking'].map((k) => '<div class="hc-row"><span>' + I.SKILLS[k].ico + ' ' + I.SKILLS[k].name + '</span>' + (st.series[k].length > 1 ? EX.spark(st.series[k].slice(-10), 3, 9, 160, 30) : '<small class="muted">' + (st.series[k].length ? 'mới 1 bài' : 'chưa có') + '</small>') + '<b>' + (st.series[k].length ? st.series[k][st.series[k].length - 1].toFixed(1) : '—') + '</b></div>').join('') + '</div>';
    } else if (exam === 'sat') {
      const st = satStats();
      chart = (st.totals.length > 1 ? '<div class="ex-card"><h3>Tổng điểm các lần thi thử</h3>' + EX.spark(st.totals, 400, 1600) + '</div>' : '') +
        (Object.keys(st.dom).length ? '<div class="ex-card"><h3>Độ chính xác theo mảng (cộng dồn)</h3>' + Object.keys(st.dom).map((k) => { const d = st.dom[k]; return '<div class="ty-row"><span>' + esc(d.name) + '</span>' + EX.bar(d.ok / d.n, d.ok / d.n >= 0.75 ? 'ok' : d.ok / d.n >= 0.5 ? 'mid' : 'bad') + '<b>' + Math.round(d.ok / d.n * 100) + '%</b></div>'; }).join('') + '</div>' : '');
    }
    view.innerHTML = chart + '<div class="ex-sec"><h3>' + list.length + ' bài</h3></div>' + recentList(list);
    bindRecent(view);
  }

  // ------------------------------------------------------------------ #/guide/<exam>
  function guide(exam) {
    if (exam === 'sat') {
      setHead('Cấu trúc Digital SAT', 'Hiểu đề trước khi luyện', '#/sat');
      view.innerHTML = '<div class="guide">' +
        '<div class="ex-card"><h3>Tổng quan</h3><table class="g-tbl"><tr><th></th><th>Reading and Writing</th><th>Math</th></tr><tr><td>Số câu</td><td>54 (2 × 27)</td><td>44 (2 × 22)</td></tr><tr><td>Thời gian</td><td>64 phút (2 × 32)</td><td>70 phút (2 × 35)</td></tr><tr><td>Điểm</td><td>200–800</td><td>200–800</td></tr></table><p>Tổng 2 giờ 14 phút, nghỉ 10 phút giữa 2 section. Tổng điểm 400–1600. Thi trên máy bằng ứng dụng Bluebook.</p></div>' +
        '<div class="ex-card"><h3>Thích ứng theo module</h3><p>Mỗi section có 2 module. Module 1 gồm câu dễ, vừa, khó. Làm tốt Module 1 thì Module 2 khó hơn và điểm tối đa cao hơn; làm chưa tốt thì Module 2 dễ hơn nhưng điểm bị giới hạn. <b>Module 1 quyết định trần điểm của bạn.</b></p></div>' +
        '<div class="ex-card"><h3>Reading and Writing – 4 mảng</h3>' + S.DOMAINS.rw.map((d) => '<p><b>' + esc(d.name) + '</b> – ' + esc(d.vi) + '<br><small class="muted">' + esc(d.skills.join(' · ')) + '</small></p>').join('') + '<p class="muted small">Mỗi câu chỉ có một đoạn văn ngắn (25–150 từ), câu hỏi xếp theo nhóm dạng.</p></div>' +
        '<div class="ex-card"><h3>Math – 4 mảng</h3>' + S.DOMAINS.math.map((d) => '<p><b>' + esc(d.name) + '</b> – ' + esc(d.vi) + '<br><small class="muted">' + esc(d.skills.join(' · ')) + '</small></p>').join('') + '<p class="muted small">Khoảng 75% trắc nghiệm, 25% tự điền đáp án. Được dùng máy tính cho mọi câu; có bảng công thức.</p></div>' +
        '<div class="ex-card"><h3>Chiến lược</h3><ul class="ex-ul"><li><b>Không bỏ trống:</b> câu sai không bị trừ điểm.</li><li><b>Chia thời gian:</b> trung bình ~71 giây/câu R&W, ~95 giây/câu Math. Câu khó quá 2 phút → đánh dấu 🔖, làm tiếp, quay lại sau.</li><li><b>Words in Context:</b> tự nghĩ từ cần điền trước khi đọc đáp án.</li><li><b>Standard English Conventions:</b> xác định câu có mấy mệnh đề độc lập để chọn dấu câu (. ; : ,).</li><li><b>Math:</b> thay số thử đáp án, đọc kỹ đơn vị và câu hỏi cuối ("giá trị của 2x" khác "x").</li><li><b>Luyện theo mảng yếu</b> rồi mới thi thử đầy đủ để kiểm tra tiến bộ.</li></ul></div></div>';
      return;
    }
    setHead('Cấu trúc đề IELTS', 'Hiểu đề trước khi luyện', '#/ielts');
    view.innerHTML = '<div class="guide">' +
      '<div class="ex-card"><h3>Tổng quan</h3><table class="g-tbl"><tr><th>Kỹ năng</th><th>Thời gian</th><th>Nội dung</th></tr><tr><td>🎧 Listening</td><td>~30 phút</td><td>4 phần · 40 câu</td></tr><tr><td>📖 Reading</td><td>60 phút</td><td>3 bài · 40 câu</td></tr><tr><td>✍️ Writing</td><td>60 phút</td><td>Task 1 + Task 2</td></tr><tr><td>🎤 Speaking</td><td>11–14 phút</td><td>3 phần với giám khảo</td></tr></table><p>Mỗi kỹ năng chấm 0–9 (bước 0,5). Overall = trung bình 4 kỹ năng: lẻ .25 làm tròn lên .5, lẻ .75 làm tròn lên số nguyên kế tiếp.</p><p class="muted small">Academic dành cho du học/nghề nghiệp chuyên môn; General Training cho định cư/làm việc. Listening và Speaking giống nhau, Reading và Writing khác.</p></div>' +
      '<div class="ex-card"><h3>🎧 Listening</h3><ul class="ex-ul">' + [1, 2, 3, 4].map((p) => '<li><b>' + esc(I.LPARTS[p].t) + ':</b> ' + esc(I.LPARTS[p].d) + '</li>').join('') + '</ul><p><b>Chiến lược:</b> đọc trước câu hỏi, đoán loại thông tin cần điền; chú ý từ đổi ý ("actually", "sorry, I mean"); đáp án đi theo thứ tự bài nghe; kiểm tra chính tả và số ít/số nhiều.</p></div>' +
      '<div class="ex-card"><h3>📖 Reading</h3><p>Dạng câu chính: TRUE/FALSE/NOT GIVEN, YES/NO/NOT GIVEN, nối tiêu đề, nối thông tin, trắc nghiệm, điền câu/tóm tắt.</p><p><b>Chiến lược:</b> đọc lướt lấy ý mỗi đoạn (skimming), dò từ khóa – tên riêng, số (scanning); nhận diện paraphrase; mỗi bài ~20 phút; không để trống – không bị trừ điểm.</p></div>' +
      '<div class="ex-card"><h3>✍️ Writing</h3><p><b>Task 1</b> (≥150 từ, ~20 phút): Academic mô tả biểu đồ/bảng/quy trình – bắt buộc có <b>overview</b>; General viết thư theo 3 ý gợi ý. <b>Task 2</b> (≥250 từ, ~40 phút) chiếm gấp đôi Task 1.</p><p>Tiêu chí: Task Achievement/Response · Coherence and Cohesion · Lexical Resource · Grammatical Range and Accuracy (mỗi tiêu chí 25%).</p></div>' +
      '<div class="ex-card"><h3>🎤 Speaking</h3><p><b>Part 1</b> (4–5 phút): câu hỏi về bản thân, chủ đề quen thuộc. <b>Part 2</b> (3–4 phút): thẻ đề, 1 phút chuẩn bị, nói tối đa 2 phút. <b>Part 3</b> (4–5 phút): thảo luận trừu tượng hơn.</p><p>Tiêu chí: Fluency and Coherence · Lexical Resource · Grammatical Range and Accuracy · Pronunciation.</p><p><b>Chiến lược:</b> trả lời mở rộng (ý chính → lý do → ví dụ), dùng từ nối tự nhiên, tự sửa lỗi nhẹ nhàng, đừng học thuộc câu trả lời.</p></div></div>';
  }

  // ------------------------------------------------------------------ khóa PRO (07/12/2026, đợt 22)
  // Luyện thi IELTS & SAT CHỈ DÀNH CHO PRO – không dùng thử. Vỏ app (src/app.js) đã chặn mọi đường mở trang này; đây là lớp khóa thứ hai
  // khi trang được tải thẳng vào khung (liên kết cũ, chuyển trang…) hoặc gói hết hạn giữa chừng. Ngoài app (không có AppPro) → không khóa.
  function proLocked() { try { return !!(window.AppWebView && AppWebView.pro && AppWebView.pro.locked('exam')); } catch (_) { return false; } }
  function lockScreen() {
    setHead('Luyện thi', 'Chỉ dành cho gói PRO');
    view.innerHTML = '<section class="ex-lock" role="alert"><span class="exl-ico" aria-hidden="true">🔒</span><h2>Luyện thi IELTS &amp; SAT chỉ dành cho gói PRO</h2>' +
      '<p>Thi thử IELTS 4 kỹ năng, Digital SAT kiểu Bluebook, AI soạn đề và chấm bài, phân tích lỗi, theo dõi Band/điểm – mở khóa khi nâng cấp PRO. Tính năng này không có lượt dùng thử.</p>' +
      '<button class="ex-btn pri wide" data-pro-open>👑 Xem gói PRO</button><button class="ex-btn ghost wide" data-pro-close>Đóng</button></section>';
    const o = view.querySelector('[data-pro-open]'); if (o) o.onclick = () => { if (!AppWebView.pro.openPaywall({ feature: 'exam', reason: 'locked', source: 'exam-page' })) EX.toast('Gói PRO có trong app Android.'); };
    const c = view.querySelector('[data-pro-close]'); if (c) c.onclick = () => { try { if (window.AppWebView && AppWebView.close) { AppWebView.close(); return; } } catch (_) {} try { history.back(); } catch (_) {} };
  }
  if (window.AppWebView && AppWebView.pro && AppWebView.pro.onChange) AppWebView.pro.onChange(() => { if (!proLocked() && view.querySelector('.ex-lock')) route(); });   // mua PRO xong → vào thẳng

  // ------------------------------------------------------------------ định tuyến
  function route() {
    EX.closeSheet(); EX.cleanup();
    if (proLocked()) return lockScreen();
    const h = location.hash.replace(/^#\/?/, '');
    const [p, arg] = h.split('/');
    try { window.scrollTo(0, 0); } catch (_) {}
    if (p === 'test') return runTest();
    if (p === 'ielts') return ieltsHome();
    if (p === 'sat') return satHome();
    if (p === 'review' && arg) return review(arg);
    if (p === 'history') return history(arg || 'all');
    if (p === 'guide') return guide(arg || 'ielts');
    return hub();
  }
  window.addEventListener('hashchange', route);
  // 07/12/2026: nút Back của điện thoại (AppBack trong inpage.js) – lùi đúng một bước như nút ‹ / ✕ của trang:
  // bảng trượt → thoát bài đang làm (bài được lưu) / hủy tải đề → màn cha (vd. Digital SAT → Luyện thi). Ở Luyện thi → đóng trang.
  if (window.AppWebView && AppWebView.onBack) AppWebView.onBack(() => {
    if (EX.backSheet()) return true;
    if (document.querySelector('.ex-busy')) return true;   // đang chờ AI chấm bài: giữ nguyên, tránh mất kết quả
    return AppBack.click('#exView [data-exit]', '#exView [data-cancel]', '#exBack');
  });
  EX.loadProfile();
  const qs = new URLSearchParams(location.search);
  if (!location.hash && /^(ielts|sat)$/.test(qs.get('exam') || '')) location.replace('#/' + qs.get('exam'));
  route();
})();
