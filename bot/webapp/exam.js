(function () {
  'use strict';
  const EX = window.EX, I = EX.ielts, S = EX.sat;
  const { $, esc } = EX;
  const view = $('exView');
  const T = EX.t;
  const thptOn = () => { try { return !!(EX.thpt && EX.thpt.allowed()); } catch (_) { return false; } };
  const visible = (list) => list.filter((x) => x.exam !== 'thpt' || thptOn());
  function blockThpt() {
    EX.toast(T('ex.thpt_unavailable'));
    if (location.hash.replace(/^#\/?/, '')) location.replace('#/'); else hub();
  }

  function setHead(title, sub, back) {
    document.body.classList.remove('in-test');
    $('exTitle').textContent = title; $('exSub').textContent = sub || '';
    $('exBack').hidden = !back; $('exBack').dataset.to = back || '';
    document.title = title + ' · English AI Tutor';
  }
  let nav;
  const goBack = (to) => { if (!nav.back()) location.hash = to || '#/'; };
  $('exBack').onclick = () => goBack($('exBack').dataset.to);
  function keyWarn() {
    return EX.keys().length || (window.AppWebView && window.AppWebView.keys) ? '' : '<div class="ex-warn"><b>' + T('ex.nokey_t') + '</b><span>' + T('ex.nokey_d') + '</span><button class="ex-btn pri sm" data-keys>' + T('ex.nokey_btn') + '</button></div>';
  }
  view.addEventListener('click', (e) => {
    const k = e.target.closest('[data-keys]');
    if (!k) return;
    if (window.AppWebView && window.AppWebView.openKeys && window.AppWebView.openKeys(T('ex.title'))) return;
    location.href = '/webapp/api-key.html?back=' + encodeURIComponent('/webapp/exam.html' + location.hash) + '&from=' + encodeURIComponent(T('ex.title'));
  });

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
    const a = EX.active.get(); if (!a || (a.exam === 'thpt' && !thptOn())) return '';
    const kind = a.exam === 'sat' ? 'Digital SAT' : a.exam === 'thpt' ? 'THPT' : 'IELTS';
    return '<div class="ex-resume"><span class="ex-resume-i">⏸️</span><div><b>' + T('ex.resume_t') + '</b><small>' + T('ex.resume_d', { kind: kind, title: esc(a.title || ''), at: EX.fmtDate(a.savedAt) }) + '</small></div><button class="ex-btn pri sm" data-resume>' + T('ex.resume_btn') + '</button><button class="ex-btn ghost sm" data-drop aria-label="' + T('ex.drop_aria') + '">✕</button></div>';
  }
  function bindResume(root) {
    const r = root.querySelector('[data-resume]'); r && (r.onclick = () => { location.hash = '#/test'; });
    const d = root.querySelector('[data-drop]'); d && (d.onclick = async () => { if (await EX.confirm(T('ex.drop_t'), T('ex.drop_d'), T('ex.drop_ok'), true)) { EX.active.clear(); route(); } });
  }
  function recentList(items) {
    if (!items.length) return '<p class="muted center">' + T('ex.no_tests') + '</p>';
    return '<div class="hist">' + items.map((x) => {
      if (x.exam === 'thpt') return '<button class="hist-i" data-rev="' + esc(x.id) + '" lang="vi"><span class="hist-ico thpt">' + (x.kind === 'mock' ? '📝' : '🎯') + '</span><span class="hist-t"><b>' + esc(x.title) + '</b><small>' + EX.fmtDate(x.at) + (x.detail ? ' · ' + esc(x.detail) : '') + '</small></span><span class="hist-s">' + (x.kind === 'mock' ? esc(EX.thpt.fmtScore(x.score)) + '<small>/10</small>' : Math.round((x.accuracy || 0) * 100) + '%<small>✓</small>') + '</span></button>';
      const score = x.exam === 'sat' ? (x.total ? x.total : x.drill ? Math.round(x.drill.correct / x.drill.total * 100) + '%' : '—') : (typeof x.band === 'number' ? x.band.toFixed(1) : '—');
      return '<button class="hist-i" data-rev="' + esc(x.id) + '"' + (x.legacy ? ' data-legacy="1"' : '') + '><span class="hist-ico ' + x.exam + '">' + (x.exam === 'sat' ? '🇺🇸' : (I.SKILLS[x.kind] || { ico: '🏆' }).ico) + '</span><span class="hist-t"><b>' + esc(x.title) + '</b><small>' + EX.fmtDate(x.at) + (x.detail ? ' · ' + esc(x.detail) : '') + '</small></span><span class="hist-s">' + esc(score) + '<small>' + (x.exam === 'sat' ? (x.total ? '/1600' : '') : 'band') + '</small></span></button>';
    }).join('') + '</div>';
  }
  function bindRecent(root) {
    EX.qsa('[data-rev]', root).forEach((b) => (b.onclick = () => { if (b.dataset.legacy) { EX.toast(T('ex.legacy_toast')); return; } location.hash = '#/review/' + b.dataset.rev; }));
  }

  function hub() {
    const th = thptOn();
    setHead(T('ex.title'), th ? 'THPT · IELTS · Digital SAT' : 'IELTS · Digital SAT');
    const is = ieltsStats(), ss = satStats(), cI = I.cfg(), cS = S.cfg();
    view.innerHTML = keyWarn() + resumeCard() + (th ? EX.thpt.hubCard() : '') +
      '<button class="exam-hero ielts" data-go="#/ielts"><div class="eh-top"><span class="eh-ico">🎓</span><span class="eh-tag">' + esc(cI.module) + '</span></div><b>IELTS</b><small>' + T('ex.ielts_sub') + '</small>' +
      '<div class="eh-stats"><span><em>' + (is.overall != null ? is.overall.toFixed(1) : '—') + '</em>' + T('ex.overall_est') + '</span><span><em>' + Number(cI.target).toFixed(1) + '</em>' + T('ex.target') + '</span><span><em>' + is.count + '</em>' + T('ex.done_n') + '</span></div><span class="eh-go">' + T('ex.go') + '</span></button>' +
      '<button class="exam-hero sat" data-go="#/sat"><div class="eh-top"><span class="eh-ico">🇺🇸</span><span class="eh-tag">Bluebook</span></div><b>Digital SAT</b><small>' + T('ex.sat_sub') + '</small>' +
      '<div class="eh-stats"><span><em>' + (ss.lastTotal || '—') + '</em>' + T('ex.last_score') + '</span><span><em>' + cS.target + '</em>' + T('ex.target') + '</span><span><em>' + ss.count + '</em>' + T('ex.done_n') + '</span></div><span class="eh-go">' + T('ex.go') + '</span></button>' +
      '<div class="ex-sec"><h3>' + T('ex.recent') + '</h3><button class="lnk" data-go="#/history/all">' + T('ex.see_all') + '</button></div>' + recentList(visible(EX.history.all()).slice(0, 5)) +
      '<p class="ex-foot">' + T('ex.foot') + '</p>';
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    bindResume(view); bindRecent(view);
  }

  const BANDS = [5, 5.5, 6, 6.5, 7, 7.5, 8, 8.5];
  function ieltsHome() {
    setHead('IELTS', T('ex.ielts_head'), '#/');
    const c = I.cfg(), st = ieltsStats();
    const weakest = ['listening', 'reading', 'writing', 'speaking'].filter((k) => typeof st.latest[k] === 'number').sort((a, b) => st.latest[a] - st.latest[b])[0];
    const missing = ['listening', 'reading', 'writing', 'speaking'].filter((k) => typeof st.latest[k] !== 'number');
    view.innerHTML = keyWarn() + resumeCard() +
      '<section class="ex-hero ielts"><div class="exh-l">' + EX.ring(st.overall || 0, 9, st.overall != null ? st.overall.toFixed(1) : '—', 'Overall', 112) + '</div><div class="exh-r">' +
      '<div class="seg" id="mod">' + ['Academic', 'General Training'].map((m) => '<button' + (c.module === m ? ' class="on"' : '') + ' data-m="' + m + '">' + m + '</button>').join('') + '</div>' +
      '<label class="exh-target">' + T('ex.target_lbl') + ' <select id="tgt">' + BANDS.map((b) => '<option' + (Number(c.target) === b ? ' selected' : '') + '>' + b.toFixed(1) + '</option>').join('') + '</select></label>' +
      '<div class="exh-skills">' + ['listening', 'reading', 'writing', 'speaking'].map((k) => '<span><b>' + (typeof st.latest[k] === 'number' ? st.latest[k].toFixed(1) : '—') + '</b>' + I.SKILLS[k].name.slice(0, 1) + '</span>').join('') + '</div></div></section>' +
      (missing.length && missing.length < 4 ? '<div class="tipcard"><b>' + T('ex.miss_t') + '</b><p>' + T('ex.miss_d', { list: missing.map((k) => I.SKILLS[k].vi).join(', ') }) + '</p></div>' : '') +
      (weakest && st.latest[weakest] < Number(c.target) ? '<div class="tipcard"><b>' + T('ex.prio_t', { name: I.SKILLS[weakest].name }) + '</b><p>' + T('ex.prio_d', { band: st.latest[weakest].toFixed(1) }) + '</p></div>' : '') +
      '<div class="ex-sec"><h3>' + T('ex.by_skill') + '</h3></div><div class="skill-grid">' + Object.keys(I.SKILLS).map((k) => {
        const s = I.SKILLS[k], ser = st.series[k];
        return '<button class="skill-c" data-skill="' + k + '" style="--k:' + s.color + '"><span class="sk-ico">' + s.ico + '</span><b>' + s.name + '</b><small>' + s.fmt + '</small><span class="sk-band">' + (ser.length ? T('ex.latest_n', { n: ser[ser.length - 1].toFixed(1) }) : T('ex.none_yet')) + '</span>' + EX.spark(ser.slice(-6), 0, 9, 120, 28) + '</button>';
      }).join('') + '</div>' +
      '<button class="mock-c" data-mock><span class="mk-ico">🏆</span><span class="mk-t"><b>' + T('ex.mock_t') + '</b><small>' + T('ex.mock_d') + '</small></span><span class="mk-go">›</span></button>' +
      '<div class="ex-links"><button data-go="#/guide/ielts">' + T('ex.guide_link') + '</button><button data-go="#/history/ielts">' + T('ex.hist_link') + '</button></div>' +
      (st.series.overall.length > 1 ? '<div class="ex-card"><h3>' + T('ex.overall_hist') + '</h3>' + EX.spark(st.series.overall.slice(-10), 3, 9) + '</div>' : '');
    $('mod').onclick = (e) => { const b = e.target.closest('[data-m]'); if (b) { I.setCfg({ module: b.dataset.m }); ieltsHome(); } };
    $('tgt').onchange = () => { I.setCfg({ target: Number($('tgt').value) }); ieltsHome(); };
    EX.qsa('[data-skill]', view).forEach((b) => (b.onclick = () => ieltsSetup(b.dataset.skill)));
    view.querySelector('[data-mock]').onclick = () => confirmStart('ielts', { kind: 'mock', mode: 'exam' }, T('ex.mock_cs_t'), T('ex.mock_cs_d'));
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    bindResume(view);
  }
  function modeSeg(def) { return '<div class="opt-h">' + T('ex.mode') + '</div><div class="seg wide" data-group="mode"><button data-v="exam"' + (def !== 'practice' ? ' class="on"' : '') + '>' + T('ex.m_exam') + '</button><button data-v="practice"' + (def === 'practice' ? ' class="on"' : '') + '>' + T('ex.m_prac') + '</button></div>'; }
  function optList(group, items, def) { return '<div class="opts" data-group="' + group + '">' + items.map((x) => '<button class="opt' + (String(x.v) === String(def) ? ' on' : '') + '" data-v="' + x.v + '"><b>' + esc(x.t) + '</b>' + (x.d ? '<small>' + esc(x.d) + '</small>' : '') + '</button>').join('') + '</div>'; }
  function readOpts(root) { const o = {}; EX.qsa('[data-group]', root).forEach((g) => { const on = g.querySelector('.on'); if (on) o[g.dataset.group] = on.dataset.v; }); return o; }
  function bindOpts(root, onChange) { root.addEventListener('click', (e) => { const b = e.target.closest('[data-group] [data-v]'); if (!b) return; EX.qsa('[data-v]', b.parentElement).forEach((x) => x.classList.toggle('on', x === b)); onChange && onChange(readOpts(root)); }); }
  function ieltsSetup(k) {
    const c = I.cfg(); let html = '';
    if (k === 'listening') html = optList('part', [1, 2, 3, 4].map((p) => ({ v: p, t: I.LPARTS[p].t, d: I.LPARTS[p].d })).concat([{ v: 'full', t: T('ex.l_full_t'), d: T('ex.l_full_d') }]), 1) + modeSeg('exam') + '<p class="muted small" id="mHint">' + T('ex.l_hint_exam') + '</p>';
    if (k === 'reading') html = optList('part', [1, 2, 3].map((p) => ({ v: p, t: (c.module === 'Academic' ? '' : 'Section ' + p + ' · ') + I.RPARTS[p].t, d: I.RPARTS[p].d })).concat([{ v: 'full', t: T('ex.r_full_t'), d: T('ex.r_full_d') }]), 1) + modeSeg('exam') + '<p class="muted small" id="mHint">' + T('ex.r_hint') + '</p>';
    if (k === 'writing') html = optList('task', [{ v: 1, t: 'Task 1', d: c.module === 'Academic' ? T('ex.w1_acad') : T('ex.w1_gt') }, { v: 2, t: 'Task 2', d: T('ex.w2_d') }], 2) + '<div id="wSub"></div>' + modeSeg('exam');
    if (k === 'speaking') html = optList('sp', [{ v: 'full', t: T('ex.sp_full_t'), d: T('ex.sp_full_d') }, { v: 1, t: 'Part 1', d: T('ex.sp1_d') }, { v: 2, t: 'Part 2', d: T('ex.sp2_d') }, { v: 3, t: 'Part 3', d: T('ex.sp3_d') }], 'full') + '<p class="muted small">' + T('ex.sp_note') + '</p>';
    const b = EX.sheet(html + '<button class="ex-btn pri wide" data-start>' + T('ex.start') + '</button>', { title: I.SKILLS[k].ico + ' ' + I.SKILLS[k].name + ' · ' + c.module });
    const subW = (o) => { const box = b.querySelector('#wSub'); if (!box) return; const t1 = String(o.task) === '1'; box.innerHTML = t1 && c.module === 'Academic' ? '<div class="opt-h">' + T('ex.chart_type') + '</div>' + chips('sub', I.CHART_VI) : t1 ? '<div class="opt-h">' + T('ex.letter_type') + '</div>' + chips('sub', { random: T('ex.random'), formal: T('ex.l_formal'), 'semi-formal': T('ex.l_semi'), informal: T('ex.l_informal') }) : '<div class="opt-h">' + T('ex.essay_type') + '</div>' + chips('sub', I.ESSAY_VI); };
    let lastTask = null;
    bindOpts(b, (o) => { if (String(o.task) !== lastTask) { lastTask = String(o.task); subW(o); } const hEl = b.querySelector('#mHint'); if (hEl && k === 'listening') hEl.textContent = o.mode === 'practice' ? T('ex.l_hint_prac') : T('ex.l_hint_exam'); });
    lastTask = String(readOpts(b).task); subW(readOpts(b));
    b.querySelector('[data-start]').onclick = () => { const o = readOpts(b); EX.closeSheet(); start('ielts', Object.assign({ kind: k }, o)); };
  }
  function chips(group, map) { return '<div class="chips" data-group="' + group + '">' + Object.keys(map).map((k, i) => '<button data-v="' + k + '"' + (i === 0 ? ' class="on"' : '') + '>' + esc(map[k]) + '</button>').join('') + '</div>'; }

  function satHome() {
    setHead('Digital SAT', T('ex.sat_head'), '#/');
    const c = S.cfg(), st = satStats();
    const doms = Object.keys(st.dom).map((k) => Object.assign({ key: k }, st.dom[k]));
    const weak = doms.filter((d) => d.n >= 3).sort((a, b) => a.ok / a.n - b.ok / b.n)[0];
    view.innerHTML = keyWarn() + resumeCard() +
      '<section class="ex-hero sat"><div class="exh-l">' + EX.ring(st.lastTotal ? st.lastTotal - 400 : 0, 1200, st.lastTotal || '—', T('ex.total_latest'), 112) + '</div><div class="exh-r">' +
      '<label class="exh-target">' + T('ex.target_lbl') + ' <select id="tgt">' + [1000, 1100, 1200, 1300, 1350, 1400, 1450, 1500, 1550].map((v) => '<option' + (Number(c.target) === v ? ' selected' : '') + '>' + v + '</option>').join('') + '</select></label>' +
      '<div class="exh-skills two"><span><b>' + (st.last && st.last.rw ? st.last.rw : '—') + '</b>Reading & Writing</span><span><b>' + (st.last && st.last.math ? st.last.math : '—') + '</b>Math</span></div>' + (st.totals.length > 1 ? EX.spark(st.totals, 400, 1600, 200, 36) : '') + '</div></section>' +
      '<div class="ex-sec"><h3>' + T('ex.mock_h') + '</h3></div>' +
      '<button class="mock-c sat" data-k="sat_full"><span class="mk-ico">🏁</span><span class="mk-t"><b>' + T('ex.sat_full_t') + '</b><small>' + T('ex.sat_full_d') + '</small></span><span class="mk-go">›</span></button>' +
      '<div class="skill-grid two"><button class="skill-c" data-k="sat_rw" style="--k:#2563eb"><span class="sk-ico">📚</span><b>Reading and Writing</b><small>' + T('ex.sat_rw_d') + '</small></button><button class="skill-c" data-k="sat_math" style="--k:#0f766e"><span class="sk-ico">➗</span><b>Math</b><small>' + T('ex.sat_math_d') + '</small></button></div>' +
      '<div class="ex-sec"><h3>' + T('ex.drill_h') + '</h3></div><div class="dom-list">' + ['rw', 'math'].map((s) => S.DOMAINS[s].map((d) => { const x = st.dom[d.key]; return '<button class="dom-i" data-drill="' + s + ':' + d.key + '"><span class="dom-s ' + s + '">' + (s === 'rw' ? 'R&W' : 'Math') + '</span><span class="dom-t"><b>' + esc(d.name) + '</b><small>' + esc(d.vi) + '</small></span>' + (x ? '<span class="dom-p">' + Math.round(x.ok / x.n * 100) + '%</span>' : '<span class="dom-p muted">—</span>') + '</button>'; }).join('')).join('') + '</div>' +
      (weak ? '<div class="tipcard"><b>' + T('ex.weak_t', { name: esc(weak.name), pct: Math.round(weak.ok / weak.n * 100) }) + '</b><p>' + T('ex.weak_d') + '</p></div>' : '') +
      '<div class="ex-links"><button data-go="#/guide/sat">' + T('ex.guide_link') + '</button><button data-go="#/history/sat">' + T('ex.hist_link') + '</button></div>';
    $('tgt').onchange = () => { S.setCfg({ target: Number($('tgt').value) }); satHome(); };
    EX.qsa('[data-k]', view).forEach((b) => (b.onclick = () => satSetup(b.dataset.k)));
    EX.qsa('[data-drill]', view).forEach((b) => (b.onclick = () => { const [s, d] = b.dataset.drill.split(':'); drillSetup(s, d); }));
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    bindResume(view);
  }
  function satSetup(kind) {
    const t = { sat_full: [T('ex.cs_full_t'), T('ex.cs_full_d')], sat_rw: [T('ex.cs_rw_t'), T('ex.cs_rw_d')], sat_math: [T('ex.cs_math_t'), T('ex.cs_math_d')] }[kind];
    const b = EX.sheet('<p class="ex-p">' + esc(t[1]) + '</p><div class="opt-h">' + T('ex.mode') + '</div><div class="seg wide" data-group="timed"><button class="on" data-v="1">' + T('ex.timed_lbl') + '</button><button data-v="0">' + T('ex.untimed') + '</button></div><ul class="ex-ul small"><li>' + T('ex.sat_tip1') + '</li><li>' + T('ex.sat_tip2') + '</li><li>' + T('ex.sat_tip3') + '</li></ul><button class="ex-btn pri wide" data-start>' + T('ex.start') + '</button>', { title: t[0] });
    bindOpts(b);
    b.querySelector('[data-start]').onclick = () => { const o = readOpts(b); EX.closeSheet(); start('sat', { kind, timed: o.timed !== '0' }); };
  }
  function drillSetup(section, domain) {
    const d = S.DOMAINS[section].find((x) => x.key === domain);
    const b = EX.sheet('<p class="ex-p"><b>' + esc(d.vi) + '</b><br><span class="muted small">' + T('ex.q_type', { list: esc(d.skills.join(' · ')) }) + '</span></p><div class="opt-h">' + T('ex.n_q') + '</div><div class="chips" data-group="n"><button data-v="5">5</button><button class="on" data-v="10">10</button><button data-v="15">15</button></div><div class="opt-h">' + T('ex.diff') + '</div><div class="chips" data-group="route"><button class="on" data-v="mixed">' + T('ex.d_mixed') + '</button><button data-v="easy">' + T('ex.d_easy') + '</button><button data-v="hard">' + T('ex.d_hard') + '</button></div><div class="opt-h">' + T('ex.mode') + '</div><div class="seg wide" data-group="timed"><button data-v="1">' + T('ex.timed_short') + '</button><button class="on" data-v="0">' + T('ex.untimed') + '</button></div><button class="ex-btn pri wide" data-start>' + T('ex.start_drill') + '</button>', { title: '⚡ ' + d.name });
    bindOpts(b);
    b.querySelector('[data-start]').onclick = () => { const o = readOpts(b); EX.closeSheet(); start('sat', { kind: 'sat_drill', section, domain, n: Number(o.n) || 10, route: o.route || 'mixed', timed: o.timed === '1' }); };
  }

  async function confirmStart(exam, opt, title, msg) { if (await EX.confirm(title, msg, T('ex.start'))) start(exam, opt); }
  async function start(exam, opt) {
    const th = exam === 'thpt';
    if (th && !thptOn()) { blockThpt(); return; }
    if (!EX.keys().length) { EX.toast(th ? EX.thpt.TXT.needKey : T('ex.need_key')); return; }
    let cur = EX.active.get();
    if (cur && cur.exam === 'thpt' && !th && !thptOn()) { EX.active.hold(cur); EX.active.clear(); cur = null; }
    if (cur && !(await (th ? EX.thpt.confirm(EX.thpt.TXT.replaceT, EX.thpt.TXT.replaceD(cur.title || ''), EX.thpt.TXT.replaceOk, true) : EX.confirm(T('ex.replace_t'), T('ex.replace_d', { title: cur.title || '' }), T('ex.replace_ok'), true)))) return;
    if (!th) EX.active.clear();
    const back = exam === 'sat' ? '#/sat' : th ? '#/thpt' : '#/ielts';
    setHead(T('ex.preparing'), '', back);
    document.body.classList.add('in-test');
    view.innerHTML = '<div class="tst"' + (th ? ' lang="vi"' : '') + '><header class="tst-bar"><button class="tst-x" data-cancel aria-label="' + (th ? EX.thpt.TXT.cancel : T('ex.cancel')) + '">✕</button><div class="tst-t"><b>' + (exam === 'sat' ? 'Digital SAT' : th ? 'THPT' : 'IELTS') + '</b><small>' + (th ? EX.thpt.TXT.preparing : T('ex.preparing_t')) + '</small></div></header><div class="tst-load" id="tLoad"></div></div>';
    let cancelled = false; const startHash = location.hash;
    view.querySelector('[data-cancel]').onclick = () => { cancelled = true; route(); };
    try {
      const A = exam === 'sat' ? await S.create(opt, $('tLoad')) : th ? await EX.thpt.create(opt, $('tLoad'), { retry: () => start(exam, opt) }) : await I.create(opt, $('tLoad'));
      if (cancelled) { if (!th) EX.active.clear(); return; }
      if (th && !thptOn()) return;
      A.opt = opt; EX.active.save(A);
      if (location.hash !== startHash) { EX.toast(th ? EX.thpt.TXT.ready : T('ex.ready_toast')); route(); return; }
      if (location.hash === '#/test') runTest(); else location.hash = '#/test';
    } catch (e) {
      if (cancelled || location.hash !== startHash || (e && e.shown)) return;
      EX.errorBox($('tLoad'), e, () => start(exam, opt));
    }
  }
  EX.start = start;
  let busyEl = null;
  function ctxFor(A) {
    return {
      exit() { EX.active.save(A); EX.cleanup(); EX.toast(A.exam === 'thpt' && EX.thpt ? EX.thpt.TXT.saved : T('ex.saved_toast')); goBack(A.exam === 'sat' ? '#/sat' : A.exam === 'thpt' ? '#/thpt' : '#/ielts'); },
      busy(title, steps) { busyEl = document.createElement('div'); busyEl.className = 'ex-busy'; document.body.appendChild(busyEl); busyEl._ld = EX.loading(busyEl, title, steps); },
      unbusy() { if (busyEl) { busyEl._ld && busyEl._ld.stop(); busyEl.remove(); busyEl = null; } },
      finishSection(res) {
        this.unbusy();
        if (A.finished || ((EX.active.get() || {}).id !== A.id)) return;
        const sec = A.sections[A.cur]; sec.result = res; sec.done = true;
        if (A.cur + 1 < A.sections.length) {
          A.cur++; EX.active.save(A);
          const nx = A.sections[A.cur];
          view.innerHTML = '<div class="tst"><header class="tst-bar"><button class="tst-x" data-x aria-label="' + T('ex.exit_aria') + '">✕</button><div class="tst-t"><b>' + esc(A.title) + '</b><small>' + T('ex.part_of', { n: A.cur + 1, total: A.sections.length }) + '</small></div></header><div class="bb-inter"><div class="bb-break"><div class="big">' + I.SKILLS[nx.kind].ico + '</div><h2>' + T('ex.next_up', { name: I.SKILLS[nx.kind].name }) + '</h2><p class="muted">' + (typeof res.band === 'number' ? T('ex.done_skill_b', { name: I.SKILLS[sec.kind].name, band: res.band.toFixed(1) }) : T('ex.done_skill', { name: I.SKILLS[sec.kind].name })) + '</p><button class="ex-btn pri wide" data-go>' + T('ex.start_skill', { name: I.SKILLS[nx.kind].name }) + '</button></div></div></div>';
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
            detail: satRes.total ? 'R&W ' + satRes.sections.rw.score + ' · Math ' + satRes.sections.math.score : satRes.drill ? T('ex.correct_n', { n: satRes.drill.correct, total: satRes.drill.total }) : '' });
        } else if (A.exam === 'thpt') {
          const g = EX.thpt.grade(A); A.result = g; A.locked = true;
          Object.assign(rec, EX.thpt.record(A, g));
        } else {
          const sm = I.summary(A); Object.assign(rec, sm);
          A.sections.forEach((s) => { delete s.clips; });
        }
        EX.history.add(rec);
        await EX.reviews.put({ id: A.id, at: rec.at, attempt: A, summary: rec });
        A.finished = true; EX.active.clear(); EX.haptic('success');
        EX.learning(A, rec);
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
      if (A.exam === 'thpt') { if (!thptOn()) return blockThpt(); return EX.thpt.render(A, view, ctx); }
      if (A.exam === 'sat') return S.render(A, view, ctx);
      const sec = A.sections[A.cur];
      if (!sec) return ctx.finishExam(null);
      if (sec.kind === 'listening' || sec.kind === 'reading') return I.renderObjective(A, view, ctx);
      if (sec.kind === 'writing') return I.renderWriting(A, view, ctx);
      if (sec.kind === 'speaking') return I.renderSpeaking(A, view, ctx);
    } catch (e) {
      console.error(e);
      view.innerHTML = '<div class="ex-err"><b>' + T('ex.open_fail') + '</b><p>' + esc(EX.friendly(e)) + '</p><button class="ex-btn danger" data-drop>' + T('ex.drop_this') + '</button></div>';
      view.querySelector('[data-drop]').onclick = () => { EX.active.clear(); location.hash = '#/'; };
    }
  }

  async function review(id) {
    setHead(T('ex.result'), '', '#/');
    view.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div><b>' + T('ex.opening') + '</b></div>';
    const R = await EX.reviews.get(id);
    if (!R) { view.innerHTML = '<div class="ex-err"><b>' + T('ex.nf_t') + '</b><p>' + T('ex.nf_d') + '</p><button class="ex-btn pri" data-home>' + T('ex.back_exam') + '</button></div>'; view.querySelector('[data-home]').onclick = () => { location.hash = '#/'; }; return; }
    const A = R.attempt, back = A.exam === 'sat' ? '#/sat' : '#/ielts';
    if (A.exam === 'thpt') { if (!thptOn()) return blockThpt(); return EX.thpt.reviewPage(A, R, view, { setHead, start }); }
    setHead(A.title, T('ex.result_at', { at: EX.fmtDate(R.at) }), back);
    const actions = '<div class="rv-act"><button class="ex-btn pri" data-again>' + T('ex.again') + '</button><button class="ex-btn ghost" data-back>' + (A.exam === 'sat' ? T('ex.back_sat') : T('ex.back_ielts')) + '</button></div>';
    const ctx = { start: (e, o) => start(e, o) };
    if (A.exam === 'sat') {
      const r = S.review(A, A.result);
      view.innerHTML = '<div class="rv">' + r.html + actions + '</div>';
      r.after(view, ctx);
    } else if (A.sections.length > 1) {
      const sm = R.summary, b = sm.bands || {};
      let h = '<div class="rv-score">' + EX.ring(sm.band || 0, 9, sm.band != null ? sm.band.toFixed(1) : '—', 'Overall', 108) + '<div class="rv-sc-t"><b>' + T('ex.overall_t') + '</b><div class="mock-bands">' + ['listening', 'reading', 'writing', 'speaking'].map((k) => '<span><b>' + (typeof b[k] === 'number' ? b[k].toFixed(1) : '—') + '</b>' + I.SKILLS[k].vi + '</span>').join('') + '</div><small class="muted">' + T('ex.overall_note') + '</small></div></div>';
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

  function history(exam) {
    if (exam === 'thpt') { if (!thptOn()) return blockThpt(); return EX.thpt.historyPage(view, { setHead }); }
    setHead(T('ex.hist_t'), exam === 'all' ? T('ex.all') : exam === 'sat' ? 'Digital SAT' : 'IELTS', exam === 'all' ? '#/' : '#/' + exam);
    const list = exam === 'all' ? visible(EX.history.all()) : EX.history.of(exam);
    let chart = '';
    if (exam === 'ielts') {
      const st = ieltsStats();
      chart = '<div class="ex-card"><h3>' + T('ex.band_by_skill') + '</h3>' + ['listening', 'reading', 'writing', 'speaking'].map((k) => '<div class="hc-row"><span>' + I.SKILLS[k].ico + ' ' + I.SKILLS[k].name + '</span>' + (st.series[k].length > 1 ? EX.spark(st.series[k].slice(-10), 3, 9, 160, 30) : '<small class="muted">' + (st.series[k].length ? T('ex.only_one') : T('ex.none')) + '</small>') + '<b>' + (st.series[k].length ? st.series[k][st.series[k].length - 1].toFixed(1) : '—') + '</b></div>').join('') + '</div>';
    } else if (exam === 'sat') {
      const st = satStats();
      chart = (st.totals.length > 1 ? '<div class="ex-card"><h3>' + T('ex.total_hist') + '</h3>' + EX.spark(st.totals, 400, 1600) + '</div>' : '') +
        (Object.keys(st.dom).length ? '<div class="ex-card"><h3>' + T('ex.acc_dom') + '</h3>' + Object.keys(st.dom).map((k) => { const d = st.dom[k]; return '<div class="ty-row"><span>' + esc(d.name) + '</span>' + EX.bar(d.ok / d.n, d.ok / d.n >= 0.75 ? 'ok' : d.ok / d.n >= 0.5 ? 'mid' : 'bad') + '<b>' + Math.round(d.ok / d.n * 100) + '%</b></div>'; }).join('') + '</div>' : '');
    }
    view.innerHTML = chart + '<div class="ex-sec"><h3>' + T('ex.n_tests', { n: list.length }) + '</h3></div>' + recentList(list);
    bindRecent(view);
  }

  function guide(exam) {
    if (exam === 'sat') {
      setHead(T('ex.g_sat_t'), T('ex.g_sub'), '#/sat');
      view.innerHTML = '<div class="guide">' +
        '<div class="ex-card"><h3>' + T('ex.g_overview') + '</h3><table class="g-tbl"><tr><th></th><th>Reading and Writing</th><th>Math</th></tr><tr><td>' + T('ex.g_nq') + '</td><td>54 (2 × 27)</td><td>44 (2 × 22)</td></tr><tr><td>' + T('ex.g_time') + '</td><td>' + T('ex.g_64') + '</td><td>' + T('ex.g_70') + '</td></tr><tr><td>' + T('ex.g_score') + '</td><td>200–800</td><td>200–800</td></tr></table><p>' + T('ex.g_total') + '</p></div>' +
        '<div class="ex-card"><h3>' + T('ex.g_adapt_t') + '</h3><p>' + T('ex.g_adapt_d') + '</p></div>' +
        '<div class="ex-card"><h3>' + T('ex.g_rw_t') + '</h3>' + S.DOMAINS.rw.map((d) => '<p><b>' + esc(d.name) + '</b> – ' + esc(d.vi) + '<br><small class="muted">' + esc(d.skills.join(' · ')) + '</small></p>').join('') + '<p class="muted small">' + T('ex.g_rw_d') + '</p></div>' +
        '<div class="ex-card"><h3>' + T('ex.g_m_t') + '</h3>' + S.DOMAINS.math.map((d) => '<p><b>' + esc(d.name) + '</b> – ' + esc(d.vi) + '<br><small class="muted">' + esc(d.skills.join(' · ')) + '</small></p>').join('') + '<p class="muted small">' + T('ex.g_m_d') + '</p></div>' +
        '<div class="ex-card"><h3>' + T('ex.g_strat') + '</h3><ul class="ex-ul">' + T('ex.g_strat_ul') + '</ul></div></div>';
      return;
    }
    setHead(T('ex.g_ielts_t'), T('ex.g_sub'), '#/ielts');
    view.innerHTML = '<div class="guide">' +
      '<div class="ex-card"><h3>' + T('ex.g_overview') + '</h3>' + T('ex.g_i_over') + '</div>' +
      '<div class="ex-card"><h3>🎧 Listening</h3><ul class="ex-ul">' + [1, 2, 3, 4].map((p) => '<li><b>' + esc(I.LPARTS[p].t) + ':</b> ' + esc(I.LPARTS[p].d) + '</li>').join('') + '</ul>' + T('ex.g_i_list') + '</div>' +
      '<div class="ex-card"><h3>📖 Reading</h3>' + T('ex.g_i_read') + '</div>' +
      '<div class="ex-card"><h3>✍️ Writing</h3>' + T('ex.g_i_write') + '</div>' +
      '<div class="ex-card"><h3>🎤 Speaking</h3>' + T('ex.g_i_speak') + '</div></div>';
  }

  function proLocked() { try { return !!(window.AppWebView && AppWebView.pro && AppWebView.pro.locked('exam')); } catch (_) { return false; } }
  function lockScreen(th) {
    setHead(th ? EX.thpt.TXT.title : T('ex.title'), th ? 'PRO' : T('ex.lock_head'));
    view.innerHTML = th ? EX.thpt.lockHtml() : '<section class="ex-lock" role="alert"><span class="exl-ico" aria-hidden="true">🔒</span><h2>' + T('ex.lock_t') + '</h2>' +
      '<p>' + T('ex.lock_d') + '</p>' +
      '<button class="ex-btn pri wide" data-pro-open>' + T('ex.lock_open') + '</button><button class="ex-btn ghost wide" data-pro-close>' + T('ex.close') + '</button></section>';
    const o = view.querySelector('[data-pro-open]'); if (o) o.onclick = () => { if (!AppWebView.pro.openPaywall({ feature: 'exam', reason: 'locked', source: th ? 'thpt' : 'exam-page' })) EX.toast(T('ex.pro_toast')); };
    const c = view.querySelector('[data-pro-close]'); if (c) c.onclick = () => { try { if (window.AppWebView && AppWebView.close) { AppWebView.close(); return; } } catch (_) {} try { history.back(); } catch (_) {} };
  }
  if (window.AppWebView && AppWebView.pro && AppWebView.pro.onChange) AppWebView.pro.onChange(() => { if (!proLocked() && view.querySelector('.ex-lock')) route(); });

  function route() {
    EX.closeSheet(); EX.cleanup();
    const h = location.hash.replace(/^#\/?/, '');
    const [p, arg] = h.split('/');
    const thRoute = p === 'thpt' || (p === 'history' && arg === 'thpt');
    if (thRoute && !thptOn()) return blockThpt();
    if (proLocked()) return lockScreen(thRoute);
    try { window.scrollTo(0, 0); } catch (_) {}
    if (p === 'thpt') return EX.thpt.home(view, { setHead });
    if (p === 'test') return runTest();
    if (p === 'ielts') return ieltsHome();
    if (p === 'sat') return satHome();
    if (p === 'review' && arg) return review(arg);
    if (p === 'history') return history(arg || 'all');
    if (p === 'guide') return guide(arg || 'ielts');
    return hub();
  }
  window.addEventListener('hashchange', route);
  if (window.AppWebView && AppWebView.onBack) AppWebView.onBack(() => {
    if (EX.backSheet()) return true;
    if (document.querySelector('.ex-busy')) { EX.toast(T('wp.busy_note')); return true; }
    return AppBack.click('#exView [data-exit]', '#exView [data-cancel]') || nav.back();
  });
  EX.loadProfile();
  const qs = new URLSearchParams(location.search);
  if (!location.hash && /^(ielts|sat|thpt)$/.test(qs.get('exam') || '')) location.replace('#/' + qs.get('exam'));
  nav = EX.trail(/^#\/test$/);
  let thptWas = thptOn();
  window.addEventListener('app-lang', () => {
    const now = (() => { try { return !!(window.AppI18n && AppI18n.native && AppI18n.native() === 'vi'); } catch (_) { return false; } })();
    if (now === thptWas) return;
    thptWas = now;
    if (now && !EX.thpt) { location.reload(); return; }
    route();
  });
  route();
})();
