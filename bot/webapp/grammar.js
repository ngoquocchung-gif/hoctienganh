(function () {
  'use strict';
  const EX = window.EX;
  const { $, esc } = EX;
  const T = EX.t;
  const G = window.TEACHER_GRAMMAR || { levels: [], topics: [] };
  const LV = G.levels.map((l) => l.code);
  const view = $('gView');
  const byId = {}; G.topics.forEach((t) => (byId[t.id] = t));
  const Chat = window.GrammarChat;
  const teacher = Chat.teacher;

  const PKEY = 'grammar_progress_v1', CKEY = 'grammar_cfg_v1';
  const DAYS = [1, 3, 7, 14, 30, 60];
  const prog = () => EX.LS.get(PKEY, {});
  const cfg = () => Object.assign({ level: '', placed: false }, EX.LS.get(CKEY, {}));
  const setCfg = (c) => EX.LS.set(CKEY, Object.assign(cfg(), c));
  function status(id, P) {
    const p = (P || prog())[id];
    if (!p) return { k: 'new', t: T('gr.st.new'), m: 0 };
    if (p.next && p.next <= Date.now()) return { k: 'due', t: T('gr.st.due'), m: p.m };
    if (p.m >= 80) return { k: 'done', t: T('gr.st.done'), m: p.m };
    return { k: 'learn', t: T('gr.st.learn'), m: p.m };
  }
  function record(id, score, label) {
    const P = prog(); const p = P[id] || { m: 0, step: -1, n: 0 };
    p.m = Math.round(p.n ? p.m * 0.5 + score * 0.5 : score);
    p.step = score >= 80 ? Math.min(DAYS.length - 1, p.step + 1) : score >= 50 ? Math.max(0, p.step) : 0;
    p.next = Date.now() + DAYS[Math.max(0, p.step)] * 864e5; p.last = Date.now(); p.n++;
    P[id] = p; EX.LS.set(PKEY, P);
    const t = byId[id];
    try {
      fetch('/api/vip/teacher/progress', { method: 'POST', headers: { 'X-App-Session': EX.session, 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ skill: 'grammar', score, topic: ('Grammar: ' + (t ? t.en : id) + (label ? ' · ' + label : '')).slice(0, 170), source: 'grammar_page', answered: true, correction: {} }) }).catch(() => {});
    } catch (_) {}
    try {
      if (window.LearningEvents) {
        const ref = id + ':' + p.last;
        window.LearningEvents.record({ event_id: 'grammar:' + ref, source_module: 'grammar', source_ref: ref,
          activity_type: label === T('gr.review') ? 'grammar_review_complete' : 'topic_practice_complete', skill: 'grammar',
          target_type: 'grammar_topic', target_key: id, outcome: score >= 80 ? 'correct' : score >= 50 ? 'partial' : 'struggled',
          score: Math.round(score), max_score: 100, level: t ? t.lv : '', occurred_at: p.last,
          metadata: { mastery: p.m, step: p.step, next_review_days: DAYS[Math.max(0, p.step)], label: label || '', topic_level: t ? t.lv : '' } });
      }
    } catch (_) {}
    syncHub();
    return p;
  }
  let hubTimer = 0;
  function syncHub() {
    if (!window.LearningEvents) return;
    clearTimeout(hubTimer);
    hubTimer = setTimeout(() => {
      const P = prog(), c = cfg();
      const items = Object.keys(P).filter((k) => byId[k]).slice(0, 200).map((k) => ({ id: k, title: byId[k].vi, level: byId[k].lv, m: P[k].m || 0,
        next: P[k].next ? Math.round(P[k].next / 1000) : null, last: P[k].last ? Math.round(P[k].last / 1000) : null, n: P[k].n || 0 }));
      window.LearningEvents.snapshot('grammar', { items, cfg: { level: c.level || '', placed: !!c.placed }, total: G.topics.length });
    }, 400);
  }
  const dueList = () => { const P = prog(); return G.topics.filter((t) => P[t.id] && P[t.id].next && P[t.id].next <= Date.now()); };
  function nextTopic() {
    const P = prog(); const start = cfg().level || (EX.profile.level && LV.includes(EX.profile.level) ? EX.profile.level : 'A1');
    const order = LV.slice(LV.indexOf(start)).concat(LV.slice(0, LV.indexOf(start)));
    for (const lv of order) { const t = G.topics.find((x) => x.lv === lv && !(P[x.id] && P[x.id].m >= 80)); if (t) return t; }
    return null;
  }
  const lvInfo = (code) => G.levels.find((l) => l.code === code) || { code, vi: '', color: '#4f46e5' };
  const fmtDay = (t) => { try { return window.AppI18n.fmt.date(t, { day: '2-digit', month: '2-digit', year: 'numeric' }); } catch (_) { return ''; } };
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();

  function setHead(title, sub, back) {
    document.body.classList.remove('in-test');
    $('gTitle').textContent = title; $('gSub').textContent = sub || '';
    document.title = title + ' · Engmio';
    $('gBack').hidden = !back; $('gBack').dataset.to = back || '';
  }
  $('gBack').onclick = () => { EX.stopSpeak(); location.hash = $('gBack').dataset.to || '#/'; };
  view.addEventListener('click', (e) => {
    const s = e.target.closest('[data-say]'); if (s) { e.stopPropagation(); EX.speak(s.dataset.say, 'en-US'); s.classList.add('on'); setTimeout(() => s.classList.remove('on'), 900); }
  });

  let tabLv = '';
  let query = '';
  function home() {
    setHead(T('gr.title'), T('gr.sub', { n: G.topics.length }));
    const P = prog(), c = cfg();
    const done = G.topics.filter((t) => status(t.id, P).k === 'done').length;
    const learned = G.topics.filter((t) => P[t.id]).length;
    const due = dueList(); const nx = nextTopic();
    if (!tabLv) tabLv = (nx && nx.lv) || c.level || 'A1';
    view.innerHTML =
      '<section class="g-hero"><div class="gh-l">' + EX.ring(done, G.topics.length, done + '/' + G.topics.length, T('gr.mastered'), 104) + '</div><div class="gh-r"><b>' + (learned ? T('gr.h.cont') : T('gr.h.begin')) + '</b><small>' + (learned ? T('gr.h.learned', { a: learned, b: due.length }) : T('gr.h.intro')) + '</small>' +
      (c.level ? '<span class="gh-lv">' + T('gr.h.lv') + ' <b>' + esc(c.level) + '</b></span>' : '') + '</div></section>' +
      '<div class="g-cta">' +
      (nx ? '<button class="g-next" data-open="' + nx.id + '"><span class="gn-ico">' + nx.i + '</span><span class="gn-t"><small>' + T('gr.next') + ' ' + nx.lv + '</small><b>' + esc(nx.vi) + '</b></span><span class="gn-go">▶</span></button>' : '<div class="tipcard ok"><b>🏆 ' + T('gr.alldone') + '</b><p>' + T('gr.alldone2') + '</p></div>') +
      '<button class="g-ask" data-chat><img src="' + esc(teacher().img.still) + '" alt=""><span><b>' + esc(T('gr.chat', { t: teacher().lower })) + '</b><small>' + esc(T('gr.c.note')) + '</small></span><i aria-hidden="true">💬</i></button>' +
      '<div class="g-two"><button class="g-mini' + (due.length ? ' due' : '') + '" data-go="#/review"><span>🔁</span><b>' + T('gr.review') + (due.length ? ' (' + due.length + ')' : '') + '</b><small>' + (due.length ? T('gr.due') : T('gr.nodue')) + '</small></button>' +
      '<button class="g-mini" data-go="#/placement"><span>🧭</span><b>' + (c.placed ? T('gr.placeagain') : T('gr.place')) + '</b><small>' + T('gr.place12') + '</small></button></div></div>' +
      '<div class="g-search"><input id="gQ" type="search" placeholder="🔎 ' + esc(T('gr.search')) + '" value="' + esc(query) + '" autocomplete="off"></div>' +
      '<div class="g-tabs" id="gTabs">' + LV.map((l) => { const n = G.topics.filter((t) => t.lv === l).length, d = G.topics.filter((t) => t.lv === l && status(t.id, P).k === 'done').length; return '<button data-lv="' + l + '"' + (l === tabLv ? ' class="on"' : '') + ' style="--lc:' + lvInfo(l).color + '"><b>' + l + '</b><small>' + d + '/' + n + '</small></button>'; }).join('') + '</div>' +
      '<div id="gList"></div>';
    const list = () => {
      const q = fold(query.trim());
      const items = q ? G.topics.filter((t) => fold(t.vi + ' ' + t.en + ' ' + t.d + ' ' + t.f).includes(q)) : G.topics.filter((t) => t.lv === tabLv);
      const li = lvInfo(tabLv);
      $('gList').innerHTML = (q ? '<p class="muted small">' + T('gr.results', { n: items.length }) + '</p>' : '<div class="g-lvh"><b>' + tabLv + ' · ' + esc(li.vi) + '</b>' + EX.bar(items.filter((t) => status(t.id, P).k === 'done').length / (items.length || 1), 'ok') + '</div>') +
        (items.length ? '<div class="g-list">' + items.map((t, i) => { const s = status(t.id, P); return '<button class="g-item ' + s.k + '" data-open="' + t.id + '"><span class="gi-top"><span class="gi-n">' + (q ? t.lv : i + 1) + '</span><em>' + s.t + '</em></span><span class="gi-ic">' + t.i + '</span><span class="gi-t"><b>' + esc(t.vi) + '</b><small>' + esc(t.en) + '</small></span><span class="gi-s">' + (s.k !== 'new' ? EX.bar(s.m / 100, s.k === 'done' ? 'ok' : s.k === 'due' ? 'mid' : '') : '') + '</span></button>'; }).join('') + '</div>' : '<p class="muted center">' + T('gr.none') + '</p>');
    };
    list();
    $('gTabs').onclick = (e) => { const b = e.target.closest('[data-lv]'); if (!b) return; tabLv = b.dataset.lv; query = ''; $('gQ').value = ''; EX.qsa('#gTabs button').forEach((x) => x.classList.toggle('on', x === b)); list(); };
    $('gQ').oninput = () => { query = $('gQ').value; list(); };
    view.querySelector('[data-chat]').onclick = () => Chat.open();
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    view.onclick = null;
    view.addEventListener('click', openHandler);
  }
  function openHandler(e) { const b = e.target.closest('[data-open]'); if (b) { view.removeEventListener('click', openHandler); location.hash = '#/t/' + b.dataset.open; } }

  function chooseItem(t, k) {
    const [wrong, right] = t.m[k];
    const opts = EX.shuffle([right, wrong]);
    return { type: 'choose', topic: t.id, q: T('gr.q.which'), choices: opts, answer: opts.indexOf(right), why: T('gr.q.why', { w: wrong, r: right }) };
  }
  function orderItem(t, k) {
    const [en, vi] = t.p[k];
    const words = en.replace(/[–—]/g, '–').split(/\s+/).filter(Boolean);
    let sh = EX.shuffle(words); let guard = 0; while (sh.join(' ') === words.join(' ') && guard++ < 5) sh = EX.shuffle(words);
    return { type: 'order', topic: t.id, q: T('gr.q.order'), hint: vi, words: sh, answer: en };
  }
  const simple = (s) => String(s || '').toLowerCase().replace(/[.,!?;:"“”]/g, '').replace(/[’‘]/g, "'").replace(/\s+/g, ' ').trim();

  function whyQuestion(it, given) {
    const right = it.choices ? it.choices[it.answer] : it.answer;
    return it.sentence ? T('gr.c.q_in', { s: it.sentence.replace(/_{3,}/g, '___'), w: given, r: right }) : T('gr.c.q_why', { w: given, r: right });
  }
  function runItems(host, items, opts, done) {
    let i = 0; const res = [];
    const draw = () => {
      if (i >= items.length) return done(res);
      const it = items[i];
      let body = '';
      if (it.type === 'choose' || it.type === 'mcq' || it.type === 'error') {
        body = (it.sentence ? '<div class="it-sent">' + esc(it.sentence).replace(/_{3,}/g, '<span class="blank">_____</span>') + '</div>' : '') + '<div class="it-chs">' + it.choices.map((c, j) => '<button class="it-ch" data-j="' + j + '"><span class="ch-k">' + 'ABCD'[j] + '</span><span>' + esc(c) + '</span></button>').join('') + '</div>';
      } else if (it.type === 'order') {
        body = '<p class="it-hint">🌐 ' + esc(it.hint) + '</p><div class="it-line" id="itLine"></div><div class="it-bank" id="itBank">' + it.words.map((w, j) => '<button class="tok" data-w="' + j + '">' + esc(w) + '</button>').join('') + '</div><button class="ex-btn pri wide" data-check disabled>' + T('gr.check') + '</button>';
      } else if (it.type === 'gap') {
        body = '<div class="it-sent">' + esc(it.sentence).replace(/_{3,}/g, '<span class="blank">_____</span>') + '</div><input class="it-in" id="itIn" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="' + esc(T('gr.fill')) + '"><button class="ex-btn pri wide" data-check>' + T('gr.check') + '</button>';
      }
      host.innerHTML = '<div class="it"><div class="it-top"><span>' + T('gr.qn', { i: i + 1, n: items.length }) + '</span>' + EX.bar(i / items.length) + (opts.tag ? '<em>' + esc(opts.tag(it)) + '</em>' : '') + '</div><h3 class="it-q">' + esc(it.q) + '</h3>' + body + '<div class="it-fb" id="itFb"></div></div>';
      const fb = $('itFb');
      const finish = (ok, given, extra) => {
        res.push({ item: it, ok, given });
        EX.qsa('button.it-ch, .tok, [data-check]', host).forEach((b) => (b.disabled = true));
        const inp = $('itIn'); if (inp) inp.disabled = true;
        fb.className = 'it-fb ' + (ok ? 'ok' : 'bad');
        fb.innerHTML = '<b>' + (ok ? EX.pick(['✓ ' + T('gr.ok1'), '✓ ' + T('gr.ok2'), '✓ ' + T('gr.ok3')]) : '✗ ' + T('gr.bad')) + '</b>' + (extra || '') + (it.why ? '<p>' + esc(it.why) + '</p>' : '') + (it.explain ? '<p>' + esc(it.explain) + '</p>' : '') + (!ok && !opts.noAsk ? '<button class="ex-btn ghost wide" data-askwhy>💬 ' + esc(T('gr.c.why')) + '</button>' : '') + '<button class="ex-btn ' + (ok ? 'ok' : 'pri') + ' wide" data-next>' + (i + 1 < items.length ? T('gr.nextq') : T('gr.result')) + '</button>';
        fb.querySelector('[data-next]').onclick = () => { i++; draw(); };
        const ask = fb.querySelector('[data-askwhy]'); if (ask) ask.onclick = () => { ask.remove(); Chat.open(it.topic, whyQuestion(it, given)); };
        fb.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        if (ok) EX.haptic('success');
      };
      if (it.type === 'choose' || it.type === 'mcq' || it.type === 'error') {
        EX.qsa('.it-ch', host).forEach((b) => (b.onclick = () => {
          const j = Number(b.dataset.j), ok = j === it.answer;
          b.classList.add(ok ? 'right' : 'wrong'); if (!ok) host.querySelector('.it-ch[data-j="' + it.answer + '"]').classList.add('right');
          finish(ok, it.choices[j]);
        }));
      } else if (it.type === 'order') {
        const line = [], bank = $('itBank'), ln = $('itLine'), chk = host.querySelector('[data-check]');
        const redraw = () => { ln.innerHTML = line.length ? line.map((j, k) => '<button class="tok in" data-k="' + k + '">' + esc(it.words[j]) + '</button>').join('') : '<span class="muted small">' + T('gr.tap') + '</span>'; EX.qsa('.tok[data-w]', bank).forEach((b) => (b.hidden = line.includes(Number(b.dataset.w)))); chk.disabled = line.length !== it.words.length; };
        bank.onclick = (e) => { const b = e.target.closest('[data-w]'); if (b) { line.push(Number(b.dataset.w)); redraw(); } };
        ln.onclick = (e) => { const b = e.target.closest('[data-k]'); if (b && !chk.disabledByDone) { line.splice(Number(b.dataset.k), 1); redraw(); } };
        redraw();
        chk.onclick = () => { const given = line.map((j) => it.words[j]).join(' '); const ok = simple(given) === simple(it.answer); chk.disabledByDone = true; finish(ok, given, ok ? '' : '<p>' + T('gr.correct') + ' <b>' + esc(it.answer) + '</b> <button class="say" data-say="' + esc(it.answer) + '">🔊</button></p>'); };
      } else if (it.type === 'gap') {
        const inp = $('itIn'); inp.focus();
        const chk = () => { const g = inp.value.trim(); if (!g) return; const ok = [it.answer].concat(it.alts || []).some((a) => simple(a) === simple(g)); finish(ok, g, ok ? '' : '<p>' + T('gr.answer') + ' <b>' + esc(it.answer) + '</b></p>'); };
        host.querySelector('[data-check]').onclick = chk; inp.onkeydown = (e) => { if (e.key === 'Enter') chk(); };
      }
    };
    draw();
  }

  const STEPS = ['gr.s1', 'gr.s2', 'gr.s3', 'gr.s4', 'gr.s5', 'gr.s6', 'gr.s7'].map((k) => T(k));
  function formula(f) {
    return '<div class="fm">' + String(f || '').split('\n').filter(Boolean).map((line) => {
      const m = line.match(/^([^:·]{2,40}):\s*(.+)$/);
      const label = m ? m[1] : '', body = m ? m[2] : line;
      const chips = body.split(/\s+·\s+/).map((c) => '<span class="fm-c">' + esc(c).replace(/(\+|→|=)/g, '<i>$1</i>') + '</span>').join('');
      return '<div class="fm-row">' + (label ? '<span class="fm-l">' + esc(label) + '</span>' : '') + '<span class="fm-b">' + chips + '</span></div>';
    }).join('') + '</div>';
  }
  function lesson(id) {
    const t = byId[id]; if (!t) { location.hash = '#/'; return; }
    document.body.classList.add('in-test');
    const li = lvInfo(t.lv);
    let step = 0; const warm = [];
    view.innerHTML = '<div class="ls"><header class="ls-bar"><button class="tst-x" data-x aria-label="' + esc(T('gr.close')) + '">✕</button><div class="ls-t"><b>' + t.i + ' ' + esc(t.vi) + '</b><small>' + esc(t.en) + '</small></div><button class="ls-ask" data-chat aria-label="' + esc(T('gr.c.topic')) + '">💬 ' + esc(T('gr.c.ask')) + '</button><span class="lv-b" style="--lc:' + li.color + '">' + t.lv + '</span></header>' +
      '<div class="ls-steps" id="lsSteps">' + STEPS.map((s, i) => '<span data-i="' + i + '"><i></i><small>' + s + '</small></span>').join('') + '</div><div class="ls-body" id="lsBody"></div>' +
      '<nav class="ls-nav" id="lsNav"><button class="ex-btn ghost" data-prev>‹</button><button class="ex-btn pri" data-next>' + T('gr.cont') + '</button></nav></div>';
    view.querySelector('[data-x]').onclick = () => { EX.stopSpeak(); location.hash = '#/'; };
    view.querySelector('[data-chat]').onclick = () => Chat.open(t.id);
    const body = $('lsBody'), nav = $('lsNav');
    const go = (n) => { step = Math.max(0, Math.min(STEPS.length - 1, n)); draw(); };
    nav.querySelector('[data-prev]').onclick = () => go(step - 1);
    nav.querySelector('[data-next]').onclick = () => go(step + 1);
    $('lsSteps').onclick = (e) => { const s = e.target.closest('[data-i]'); if (s && Number(s.dataset.i) <= Math.max(step, 4)) go(Number(s.dataset.i)); };
    function draw() {
      EX.stopSpeak();
      EX.qsa('#lsSteps span').forEach((s, i) => { s.className = i < step ? 'done' : i === step ? 'now' : ''; });
      nav.hidden = step === 0 || step === 5 || step === 6; nav.querySelector('[data-prev]').disabled = step <= 1;
      nav.querySelector('[data-next]').textContent = step === 4 ? T('gr.startprac') : T('gr.cont');
      try { window.scrollTo(0, 0); } catch (_) {}
      if (step === 0) {
        body.innerHTML = '<div class="card-s"><span class="kick">① ' + T('gr.k1') + '</span><h2>' + T('gr.warm.h') + '</h2><p class="muted">' + T('gr.warm.p') + '</p><div id="warm"></div></div>';
        runItems($('warm'), EX.shuffle([chooseItem(t, 0), chooseItem(t, 1)]), {}, (r) => { r.forEach((x) => warm.push(x.ok)); const ok = warm.filter(Boolean).length; $('warm').innerHTML = '<div class="tipcard ' + (ok === 2 ? 'ok' : '') + '"><b>' + (ok === 2 ? '👏 ' + T('gr.w2') : ok ? T('gr.w1') : T('gr.w0')) + '</b><p>' + (ok === 2 ? T('gr.w2p') : T('gr.w01p')) + '</p></div><button class="ex-btn pri wide" data-go1>' + T('gr.go1') + '</button>'; $('warm').querySelector('[data-go1]').onclick = () => go(1); });
      } else if (step === 1) {
        body.innerHTML = '<div class="card-s"><span class="kick">② ' + T('gr.k2') + '</span><h2>' + esc(t.vi) + '</h2><p class="lead">' + esc(t.d) + '</p><div class="goal"><b>🎯 ' + T('gr.goal') + '</b><ul>' + t.g.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul></div><div class="ex-mini"><b>' + T('gr.typ') + '</b><p>' + esc(t.p[0][0]) + ' <button class="say" data-say="' + esc(t.p[0][0]) + '">🔊</button></p><small>' + esc(t.p[0][1]) + '</small></div></div>';
      } else if (step === 2) {
        body.innerHTML = '<div class="card-s"><span class="kick">③ ' + T('gr.k3') + '</span><h2>' + T('gr.formula') + '</h2>' + formula(t.f) + '<p class="muted small">💡 ' + T('gr.tip') + '</p></div>';
      } else if (step === 3) {
        body.innerHTML = '<div class="card-s"><span class="kick">④ ' + T('gr.k4') + '</span><h2>' + T('gr.listen') + '</h2><label class="sw"><input type="checkbox" id="hideVi"> ' + T('gr.hide') + '</label><div class="exs" id="exs">' + t.p.map((x) => '<div class="exr"><button class="say big" data-say="' + esc(x[0]) + '" aria-label="' + esc(T('gr.hear')) + '">🔊</button><div><b>' + esc(x[0]) + '</b><small class="vi">' + esc(x[1]) + '</small></div></div>').join('') + '</div></div>';
        $('hideVi').onchange = () => $('exs').classList.toggle('hidevi', $('hideVi').checked);
        $('exs').addEventListener('click', (e) => { const v = e.target.closest('.vi'); if (v) v.classList.toggle('peek'); });
      } else if (step === 4) {
        const whyKey = 'grammar_why_' + t.id + (EX.lang().code === 'vi' ? '' : '@' + EX.lang().code);
        const why = EX.LS.get(whyKey, null);
        body.innerHTML = '<div class="card-s"><span class="kick">⑤ ' + T('gr.k5') + '</span><h2>' + T('gr.cmp') + '</h2>' + t.m.map((x, k) => '<div class="mis"><div class="mis-w"><span>✗</span>' + esc(x[0]) + '</div><div class="mis-r"><span>✓</span>' + esc(x[1]) + ' <button class="say" data-say="' + esc(x[1]) + '">🔊</button></div>' + (why && why[k] ? '<p class="mis-y">' + esc(why[k]) + '</p>' : '') + '</div>').join('') +
          (why ? '' : '<button class="ex-btn soft wide" data-why>🤖 ' + T('gr.why') + '</button>') + '</div>';
        const wb = body.querySelector('[data-why]');
        wb && (wb.onclick = async () => {
          wb.disabled = true; wb.textContent = '⏳ ' + T('gr.whyload');
          try {
            const r = await EX.ai('You are an English grammar teacher (learner level ' + t.lv + '). Grammar point: ' + t.en + '. For each pair of sentences (wrong → right) below, explain briefly (1-2 sentences) in natural ' + EX.lang().en + ' why the first sentence is wrong, linked to the rule of this grammar point. ' + EX.langNote() + '\n' + t.m.map((x, k) => (k + 1) + '. ' + x[0] + ' → ' + x[1]).join('\n') + '\nJSON: {"why":["explanation 1","explanation 2"]}', { json: true, validate: (j) => { if (!Array.isArray(j.why) || !j.why.length) throw EX.invalid('why'); } });
            EX.LS.set(whyKey, r.why); draw();
          } catch (e) { wb.disabled = false; wb.textContent = '🤖 ' + T('gr.why'); EX.toast(EX.friendly(e), 'err'); }
        });
      } else if (step === 5) {
        body.innerHTML = '<div class="card-s"><span class="kick">⑥ ' + T('gr.k6') + '</span><div id="prac"></div></div>';
        const items = EX.shuffle([chooseItem(t, 0), chooseItem(t, 1)].concat(t.p.map((_, k) => orderItem(t, k))));
        runItems($('prac'), items, {}, (r) => summary(r, T('gr.prac')));
      }
    }
    let lastRes = null, lastLabel = '';
    function summary(r, label, skipRecord) {
      lastRes = r; lastLabel = label;
      step = 6; EX.qsa('#lsSteps span').forEach((s, i) => { s.className = i < 6 ? 'done' : 'now'; }); nav.hidden = true;
      const ok = r.filter((x) => x.ok).length, score = Math.round(ok / r.length * 100);
      const p = skipRecord ? (prog()[t.id] || record(t.id, score, label)) : record(t.id, score, label);
      const days = DAYS[Math.max(0, p.step)];
      const idx = G.topics.indexOf(t), nx = G.topics[idx + 1];
      body.innerHTML = '<div class="card-s center"><span class="kick">⑦ ' + T('gr.k7') + '</span>' + EX.ring(score, 100, score + '%', ok + '/' + r.length + ' ' + T('gr.right'), 120) +
        '<h2>' + (score >= 80 ? T('gr.great') + ' 🎉' : score >= 50 ? T('gr.fair') : T('gr.more')) + '</h2>' +
        '<div class="sumrow"><span>' + T('gr.mastery') + '</span>' + EX.bar(p.m / 100, p.m >= 80 ? 'ok' : p.m >= 50 ? 'mid' : 'bad') + '<b>' + p.m + '%</b></div>' +
        '<p class="muted small">📅 ' + T('gr.revin', { d: days, date: fmtDay(p.next) }) + '</p>' +
        (r.some((x) => !x.ok) ? '<div class="sum-wrong"><b>' + T('gr.rev.wrong') + '</b>' + r.filter((x) => !x.ok).map((x) => '<p>' + esc(x.item.type === 'order' ? x.item.answer : x.item.choices ? x.item.choices[x.item.answer] : x.item.answer) + '</p>').join('') + '</div>' : '') +
        '</div>' +
        '<div class="more"><h3>' + T('gr.deeper') + '</h3>' +
        '<button class="more-i" data-ai><span>🤖</span><b>' + T('gr.ai.t') + '</b><small>' + T('gr.ai.d') + '</small></button>' +
        '<button class="more-i" data-write><span>✍️</span><b>' + T('gr.wr.t') + '</b><small>' + T('gr.wr.d') + '</small></button>' +
        '<button class="more-i" data-ask><span>💬</span><b>' + esc(T('gr.c.topic')) + '</b><small>' + esc(T('gr.c.note')) + '</small></button>' +
        '<button class="more-i" data-teacher><span>👩‍🏫</span><b>' + T('gr.te.t') + '</b><small>' + T('gr.te.d') + '</small></button>' +
        '<button class="more-i" data-again><span>↻</span><b>' + T('gr.ag.t') + '</b><small>' + T('gr.ag.d') + '</small></button></div>' +
        '<div class="rv-act"><button class="ex-btn ghost" data-home>' + T('gr.home') + '</button>' + (nx ? '<button class="ex-btn pri" data-nx>' + T('gr.nxt') + '</button>' : '') + '</div>';
      body.querySelector('[data-home]').onclick = () => AppWebView.adBreak(() => { location.hash = '#/'; });
      const nb = body.querySelector('[data-nx]'); nb && (nb.onclick = () => AppWebView.adBreak(() => { location.hash = '#/t/' + nx.id; }));
      body.querySelector('[data-again]').onclick = () => go(5);
      body.querySelector('[data-teacher]').onclick = () => { location.href = '/webapp/vip?teacher=1&grammar=' + encodeURIComponent(t.id); };
      body.querySelector('[data-ask]').onclick = () => Chat.open(t.id);
      body.querySelector('[data-ai]').onclick = () => aiPractice();
      body.querySelector('[data-write]').onclick = () => writePractice();
      try { window.scrollTo(0, 0); } catch (_) {}
    }
    async function aiPractice() {
      if (!EX.keys().length) { EX.toast(T('gr.nokey')); return; }
      body.innerHTML = '<div class="card-s"><span class="kick">' + T('gr.ai_deep') + '</span><div id="aiBox"></div></div>';
      const ld = EX.loading($('aiBox'), T('gr.aiload'), [T('gr.aistep1'), T('gr.aistep2'), T('gr.aistep3')]);
      try {
        const r = await EX.ai('You are an expert English grammar teacher for learners who speak ' + EX.lang().en + '. Topic: ' + t.en + ', CEFR ' + t.lv + '.\nForm:\n' + t.f + '\n' + EX.langNote() + '\nCreate 8 varied ORIGINAL exercises at ' + t.lv + ' level with everyday contexts: 3 "mcq" (a sentence with ______ and 4 options), 3 "gap" (a sentence with ______, the base word in brackets if needed, one correct answer plus acceptable alternatives), 2 "error" (a sentence split into 4 underlined parts A-D in "choices"; the learner picks the wrong part).\n' +
          'JSON: {"items":[{"type":"mcq|gap|error","sentence":"... ______ ... (for error: the full sentence)","choices":["4 options (mcq/error)"],"answer":"for mcq/error: index 0-3 as a number; for gap: the word(s)","alts":["gap alternatives"],"explain_vi":"short reason in ' + EX.lang().en + '"}]}',
          { json: true, validate: (j) => {
            if (!Array.isArray(j.items) || j.items.length < 5) throw EX.invalid('items');
            j.items = j.items.map((x) => {
              const type = /gap/i.test(x.type) ? 'gap' : /err/i.test(x.type) ? 'error' : 'mcq';
              const it = { type, topic: t.id, sentence: String(x.sentence || ''), choices: (x.choices || []).map(String), alts: (x.alts || []).map(String), explain: String(x.explain_vi || '') };
              if (type === 'gap') { it.answer = String(x.answer || '').trim(); if (!it.answer || !/_{3,}/.test(it.sentence)) throw EX.invalid('gap'); it.q = T('gr.t.gap'); }
              else { let a = Number(x.answer); if (isNaN(a)) a = it.choices.findIndex((c) => simple(c) === simple(x.answer)); if (!(a >= 0 && a < it.choices.length) || it.choices.length < 3) throw EX.invalid('mcq'); it.answer = a; it.q = type === 'error' ? T('gr.t.err') : T('gr.t.mcq'); }
              return it;
            });
          } });
        ld.stop();
        runItems($('aiBox'), r.items, { tag: (it) => ({ mcq: T('gr.tag.mcq'), gap: T('gr.tag.gap'), error: T('gr.tag.err') }[it.type]) }, (res) => summary(res, T('gr.prac.ai')));
      } catch (e) { ld.stop(); $('aiBox').innerHTML = '<div class="ex-err"><b>⚠️ ' + T('gr.fail') + '</b><p>' + esc(EX.friendly(e)) + '</p><button class="ex-btn pri" data-r>' + T('gr.retry') + '</button></div>'; $('aiBox').querySelector('[data-r]').onclick = aiPractice; }
    }
    function writePractice() {
      body.innerHTML = '<div class="card-s"><span class="kick">✍️ ' + T('gr.kw') + '</span><h2>' + T('gr.wr.h') + '</h2><p class="muted">' + T('gr.wr.p', { s: esc(t.en) }) + '</p>' + formula(t.f) + '<textarea id="wIn" class="w-text sm" placeholder="' + esc(T('gr.wr.ex')) + ' ' + esc(t.p[1][0]) + '"></textarea><button class="ex-btn pri wide" data-chk>🤖 ' + T('gr.wr.btn') + '</button><div id="wOut"></div></div>';
      body.querySelector('[data-chk]').onclick = async () => {
        const txt = $('wIn').value.trim(); if (EX.words(txt) < 3) { EX.toast(T('gr.wr.min')); return; }
        if (!EX.keys().length) { EX.toast(T('gr.wr.nokey')); return; }
        const out = $('wOut'); out.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div><b>' + T('gr.wr.load') + '</b></div>';
        try {
          const r = await EX.ai('You are an English teacher. The learner has just studied the grammar point "' + t.en + '" (' + t.lv + ') and wrote these sentences:\n"""' + txt.slice(0, 1200) + '"""\nCheck each sentence: grammatically right or wrong (focus on this grammar point), give a natural correction and a short explanation in ' + EX.lang().en + '. Praise what is good. ' + EX.langNote() + '\nJSON: {"sentences":[{"original":"...","ok":true|false,"used_target":true|false,"corrected":"...","explain_vi":"..."}],"overall_vi":"1-2 sentence comment","score":0-100}',
            { json: true, validate: (j) => { if (!Array.isArray(j.sentences)) throw EX.invalid('sent'); } });
          out.innerHTML = '<div class="wfb">' + r.sentences.map((s) => '<div class="wfb-i ' + (s.ok ? 'ok' : 'bad') + '"><p>' + (s.ok ? '✓ ' : '✗ ') + esc(s.original) + '</p>' + (!s.ok || simple(s.corrected) !== simple(s.original) ? '<p class="cor">→ ' + esc(s.corrected) + ' <button class="say" data-say="' + esc(s.corrected) + '">🔊</button></p>' : '') + (s.used_target === false ? '<small class="warnc">' + T('gr.wr.nouse') + '</small>' : '') + '<small>' + esc(s.explain_vi || '') + '</small></div>').join('') + '<div class="tipcard"><b>' + T('gr.wr.note') + '</b><p>' + esc(r.overall_vi || '') + '</p></div></div><button class="ex-btn ghost wide" data-back>‹ ' + T('gr.wr.back') + '</button>';
          const sc = Math.max(0, Math.min(100, Number(r.score) || 0)); if (sc) record(t.id, sc, T('gr.selfw'));
          out.querySelector('[data-back]').onclick = () => summary(lastRes, lastLabel, true);
        } catch (e) { out.innerHTML = '<p class="warnc">' + esc(EX.friendly(e)) + '</p>'; }
      };
    }
    draw();
  }

  function review() {
    document.body.classList.add('in-test');
    const due = dueList();
    const pool = due.length ? due : G.topics.filter((t) => prog()[t.id]).sort((a, b) => (prog()[a.id].m || 0) - (prog()[b.id].m || 0));
    view.innerHTML = '<div class="ls"><header class="ls-bar"><button class="tst-x" data-x aria-label="' + esc(T('gr.close')) + '">✕</button><div class="ls-t"><b>🔁 ' + T('gr.review') + '</b><small>' + (due.length ? T('gr.rv.due', { n: due.length }) : T('gr.rv.weak')) + ' · ' + T('gr.rv.mix') + '</small></div></header><div class="ls-body" id="rvBody"></div></div>';
    view.querySelector('[data-x]').onclick = () => { location.hash = '#/'; };
    const body = $('rvBody');
    if (!pool.length) { body.innerHTML = '<div class="card-s center"><div class="big">📚</div><h2>' + T('gr.rv.empty') + '</h2><p class="muted">' + T('gr.rv.emptyp') + '</p><button class="ex-btn pri" data-h>' + T('gr.home') + '</button></div>'; body.querySelector('[data-h]').onclick = () => { location.hash = '#/'; }; return; }
    const topics = pool.slice(0, 6);
    const items = EX.shuffle(topics.flatMap((t) => [chooseItem(t, Math.floor(Math.random() * t.m.length)), orderItem(t, Math.floor(Math.random() * t.p.length))]));
    body.innerHTML = '<div class="card-s" id="rvBox"></div>';
    runItems($('rvBox'), items, { tag: (it) => byId[it.topic].lv + ' · ' + byId[it.topic].vi.slice(0, 32) }, (res) => {
      const per = {}; res.forEach((r) => { const p = per[r.item.topic] = per[r.item.topic] || { ok: 0, n: 0 }; p.n++; if (r.ok) p.ok++; });
      const rows = Object.keys(per).map((id) => { const s = Math.round(per[id].ok / per[id].n * 100); const p = record(id, s, T('gr.review')); return '<div class="sumrow"><span>' + byId[id].i + ' ' + esc(byId[id].vi) + '</span>' + EX.bar(p.m / 100, p.m >= 80 ? 'ok' : p.m >= 50 ? 'mid' : 'bad') + '<b>' + p.m + '%</b></div>'; }).join('');
      const ok = res.filter((x) => x.ok).length;
      body.innerHTML = '<div class="card-s center">' + EX.ring(ok, res.length, ok + '/' + res.length, T('gr.rightq'), 120) + '<h2>' + T('gr.rv.done') + '</h2><p class="muted small">' + T('gr.rv.donep') + '</p></div><div class="card-s">' + rows + '</div><button class="ex-btn pri wide" data-h>' + T('gr.home') + '</button>';
      body.querySelector('[data-h]').onclick = () => AppWebView.adBreak(() => { location.hash = '#/'; });
    });
  }

  function placement() {
    document.body.classList.add('in-test');
    view.innerHTML = '<div class="ls"><header class="ls-bar"><button class="tst-x" data-x aria-label="' + esc(T('gr.close')) + '">✕</button><div class="ls-t"><b>🧭 ' + T('gr.pl.h') + '</b><small>' + T('gr.pl.sub') + '</small></div></header><div class="ls-body" id="plBody"></div></div>';
    view.querySelector('[data-x]').onclick = () => { location.hash = '#/'; };
    const body = $('plBody');
    body.innerHTML = '<div class="card-s"><h2>' + T('gr.q.which') + '</h2><p class="muted">' + T('gr.pl.p') + '</p><button class="ex-btn pri wide" data-s>' + T('gr.start') + '</button></div>';
    body.querySelector('[data-s]').onclick = () => {
      const items = LV.flatMap((lv) => EX.shuffle(G.topics.filter((t) => t.lv === lv)).slice(0, 2).map((t) => Object.assign(chooseItem(t, Math.floor(Math.random() * 2)), { lv, why: '' })));
      body.innerHTML = '<div class="card-s" id="plBox"></div>';
      runItems($('plBox'), items, { tag: () => '', noAsk: true }, (res) => {
        const per = {}; res.forEach((r) => { const p = per[r.item.lv] = per[r.item.lv] || 0; per[r.item.lv] = p + (r.ok ? 1 : 0); });
        let rec = 'A1'; for (const lv of LV) { if ((per[lv] || 0) === 2) rec = LV[Math.min(LV.length - 1, LV.indexOf(lv) + 1)]; else break; }
        if ((per.C2 || 0) === 2 && LV.every((lv) => per[lv] === 2)) rec = 'C2';
        setCfg({ level: rec, placed: true }); tabLv = rec;
        try {
          if (window.LearningEvents) { const at = Date.now(); window.LearningEvents.record({ event_id: 'grammar:placement:' + at, source_module: 'grammar', source_ref: 'placement:' + at, activity_type: 'placement_complete', skill: 'grammar', target_type: 'topic', target_key: 'placement', outcome: 'completed', score: res.filter((x) => x.ok).length, max_score: res.length, level: rec, occurred_at: at, metadata: { label: T('gr.pl.h') } }); }
        } catch (_) {}
        syncHub();
        body.innerHTML = '<div class="card-s center"><div class="big">🧭</div><h2>' + T('gr.pl.rec', { lv: rec }) + '</h2><p class="muted">' + esc(lvInfo(rec).vi) + ' · ' + res.filter((x) => x.ok).length + '/' + res.length + ' ' + T('gr.rightq') + '</p>' + LV.map((lv) => '<div class="sumrow"><span>' + lv + '</span>' + EX.bar((per[lv] || 0) / 2, per[lv] === 2 ? 'ok' : per[lv] ? 'mid' : 'bad') + '<b>' + (per[lv] || 0) + '/2</b></div>').join('') + '<p class="muted small">' + T('gr.pl.low') + '</p><button class="ex-btn pri wide" data-h>' + T('gr.pl.view', { lv: rec }) + '</button></div>';
        body.querySelector('[data-h]').onclick = () => { location.hash = '#/'; };
      });
    };
  }

  function route() {
    EX.closeSheet(); Chat.close(); EX.cleanup();
    view.removeEventListener('click', openHandler);
    const h = location.hash.replace(/^#\/?/, ''); const [p, arg] = h.split('/');
    try { window.scrollTo(0, 0); } catch (_) {}
    if (p === 't' && arg) return lesson(arg);
    if (p === 'review') return review();
    if (p === 'placement') return placement();
    return home();
  }
  window.addEventListener('hashchange', route);
  if (window.AppWebView && AppWebView.onBack) AppWebView.onBack(() => {
    if (EX.backSheet() || Chat.back()) return true;
    if (document.querySelector('.ex-busy')) return true;
    EX.stopSpeak(); return nav.back();
  });
  const qs = new URLSearchParams(location.search);
  if (!location.hash) {
    if (byId[qs.get('topic')]) location.replace('#/t/' + qs.get('topic'));
    else if (LV.includes(String(qs.get('level') || '').toUpperCase())) tabLv = String(qs.get('level')).toUpperCase();
  }
  const nav = EX.trail(/^#\/./);
  syncHub();
  EX.loadProfile().then(() => { if (!location.hash || location.hash === '#/') { const c = cfg(); if (!c.level && !Object.keys(prog()).length) { tabLv = ''; home(); } } });
  route();
})();
