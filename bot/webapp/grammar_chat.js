(function () {
  'use strict';
  const EX = window.EX;
  const { esc } = EX;
  const T = EX.t;
  const G = window.TEACHER_GRAMMAR || { levels: [], topics: [] };
  const byId = {}; G.topics.forEach((t) => (byId[t.id] = t));

  const KEY = 'grammar_chat_v1', GENERAL = 'general';
  const MAX_MSGS = 40, MAX_THREADS = 20, MAX_LEN = 1000, CONTEXT = 12;
  const read = () => { const d = EX.LS.get(KEY, null); return d && typeof d.threads === 'object' && d.threads ? d : { threads: {} }; };
  const messages = (id) => { const t = read().threads[id]; return t && Array.isArray(t.msgs) ? t.msgs : []; };
  function save(id, msgs) {
    const d = read();
    if (msgs.length) d.threads[id] = { at: Date.now(), msgs: msgs.slice(-MAX_MSGS) }; else delete d.threads[id];
    Object.keys(d.threads).sort((a, b) => d.threads[b].at - d.threads[a].at).slice(MAX_THREADS).forEach((k) => delete d.threads[k]);
    EX.LS.set(KEY, d);
  }
  const push = (id, msg) => save(id, messages(id).concat(msg));
  const recent = () => { const th = read().threads; return Object.keys(th).filter((k) => k === GENERAL || byId[k]).sort((a, b) => th[b].at - th[a].at); };

  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<b>$1</b>').replace(/\*\*/g, '');
  function format(text) {
    const out = []; let list = null;
    const flush = () => { if (list) { out.push('<' + list.tag + '>' + list.items.join('') + '</' + list.tag + '>'); list = null; } };
    String(text || '').split('\n').forEach((raw) => {
      const line = raw.trim().replace(/^#+\s*/, '');
      const ul = /^[-•*]\s+(.+)$/.exec(line), ol = /^\d+[.)]\s+(.+)$/.exec(line);
      if (ul || ol) {
        const tag = ul ? 'ul' : 'ol';
        if (!list || list.tag !== tag) { flush(); list = { tag, items: [] }; }
        list.items.push('<li>' + inline((ul || ol)[1]) + '</li>');
      } else if (line) { flush(); out.push('<p>' + inline(line) + '</p>'); }
    });
    flush();
    return out.join('');
  }

  const teacher = () => { try { return window.AppWebView.teacher.get(); } catch (_) { return { name: 'Lily', title: 'Lily', lower: 'Lily', img: { still: 'lily_avatar.webp' } }; } };
  const topicName = (id) => (byId[id] ? byId[id].vi : T('gr.c.general'));

  function systemPrompt(id) {
    const t = byId[id], L = EX.lang(), me = teacher(), level = EX.profile.level || (t && t.lv) || 'A2';
    return 'You are ' + me.name + ', a warm and very clear English grammar teacher, chatting by text with a learner who speaks ' + L.en + '. Learner level: CEFR ' + level + '.' + (me.self ? ' When you mention yourself in ' + L.en + ', say "' + me.self + '".' : '') + '\n' +
      (t ? 'Current grammar topic: ' + t.en + ' (' + t.lv + ').\nForm:\n' + t.f + '\nTypical mistakes: ' + t.m.map((x) => x[0] + ' → ' + x[1]).join('; ') + '\n' : 'The learner may ask about any English grammar point.\n') +
      'How to answer:\n' +
      '- Answer the latest question directly in the first sentence, then explain briefly. Use the earlier messages: words like "it", "that sentence" or "another one" refer to them.\n' +
      '- Keep it short enough for a phone: about 40-120 words, short paragraphs, or a list with "- ". Put **bold** only around key English forms. No headings, no tables.\n' +
      '- If the learner writes an English sentence with a mistake, fill "fix". Otherwise leave "fix" null.\n' +
      '- If the learner asks to be tested, ask exactly ONE question and do not reveal its answer anywhere. When the learner answers your question, first say whether it is right, then explain why.\n' +
      '- A question about another grammar point is fine: answer it. If the message is not about English at all, say so kindly in one sentence and bring the learner back to grammar.\n' +
      '- Give examples only when they help: at most 3, everyday, at the learner level. Never invent a rule; mention real exceptions.\n' +
      '- "next": 2-3 very short follow-up messages the learner could send next, written from the learner\'s side in ' + L.en + ', at most 45 characters each. Use an empty list right after you ask a test question.\n' +
      EX.langNote() + '\n' +
      'Reply with JSON only: {"answer_vi":"...","examples":[{"en":"English sentence","mean_vi":"its meaning"}],"fix":{"wrong":"...","right":"..."},"next":["..."]}';
  }
  const asTurn = (m) => (m.r === 'u' ? { role: 'user', text: m.t } : { role: 'model', text: JSON.stringify({ answer_vi: m.t, examples: (m.ex || []).map((x) => ({ en: x[0], mean_vi: x[1] })), fix: m.fix ? { wrong: m.fix[0], right: m.fix[1] } : null, next: [] }) });
  const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  function parseAnswer(j) {
    const m = { r: 'a', t: str(j && j.answer_vi, 4000), at: Date.now() };
    if (!m.t) throw EX.invalid('answer');
    const ex = (Array.isArray(j.examples) ? j.examples : []).map((x) => [str(x && x.en, 300), str(x && x.mean_vi, 300)]).filter((x) => x[0]).slice(0, 3);
    if (ex.length) m.ex = ex;
    if (j.fix && str(j.fix.wrong, 300) && str(j.fix.right, 300) && str(j.fix.wrong, 300) !== str(j.fix.right, 300)) m.fix = [str(j.fix.wrong, 300), str(j.fix.right, 300)];
    const next = (Array.isArray(j.next) ? j.next : []).map((x) => str(x, 90)).filter(Boolean).slice(0, 3);
    if (next.length) m.next = next;
    return m;
  }

  const busy = {}, failed = {};
  let box = null, cur = GENERAL;
  const ui = (k) => box.querySelector('[data-c="' + k + '"]');
  const ICON = {
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    fresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6M18.5 3.5a2.1 2.1 0 0 1 3 3L13 15l-4 1 1-4z"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" class="fill"/></svg>',
  };

  function bubble(m, last) {
    if (m.r === 'u') return '<div class="gc-m me"><div class="gc-b" dir="auto">' + esc(m.t).replace(/\n/g, '<br>') + '</div></div>';
    return '<div class="gc-m ai"><div class="gc-b">' + format(m.t) +
      (m.fix ? '<div class="gc-fix"><p class="w"><span>✗</span><bdi>' + esc(m.fix[0]) + '</bdi></p><p class="r"><span>✓</span><bdi>' + esc(m.fix[1]) + '</bdi></p></div>' : '') +
      (m.ex ? '<div class="gc-exs">' + m.ex.map((x) => '<div class="gc-ex"><button class="say" data-say="' + esc(x[0]) + '" aria-label="' + esc(T('gr.hear')) + '">🔊</button><div><b dir="auto">' + inline(x[0]) + '</b>' + (x[1] ? '<small>' + inline(x[1]) + '</small>' : '') + '</div></div>').join('') + '</div>' : '') +
      '</div></div>' + (last && m.next ? chips(m.next) : '');
  }
  const chips = (list) => '<div class="gc-chips">' + list.map((q) => '<button data-q="' + esc(q) + '">' + esc(q) + '</button>').join('') + '</div>';
  function welcome() {
    const t = byId[cur];
    const list = t ? ['gr.c.s1', 'gr.c.s2', 'gr.c.s3', 'gr.c.quiz'] : ['gr.c.g1', 'gr.c.g2', 'gr.c.g3', 'gr.c.quiz'];
    return '<div class="gc-hi"><img src="' + esc(teacher().img.still) + '" alt=""><h2>' + esc(t ? T('gr.c.hi_topic', { s: t.vi }) : T('gr.c.hi')) + '</h2><p>' + esc(T('gr.c.hi_note')) + '</p></div>' + chips(list.map((k) => T(k)));
  }
  function render(jump) {
    if (!box) return;
    const list = ui('list'), msgs = messages(cur), wait = !!busy[cur], lastMsg = msgs[msgs.length - 1];
    ui('topic').textContent = topicName(cur);
    ui('fresh').hidden = !msgs.length || wait;
    let html = msgs.length ? msgs.map((m, i) => bubble(m, i === msgs.length - 1)).join('') : welcome();
    if (wait) html += '<div class="gc-m ai"><div class="gc-b gc-wait" role="status"><i></i><i></i><i></i><span>' + esc(T('gr.c.typing', { t: teacher().title })) + '</span></div></div>';
    else if (lastMsg && lastMsg.r === 'u') {
      const noKey = !EX.keys().length;
      html += '<div class="gc-err" role="alert"><p>' + esc(noKey ? T('gr.c.nokey') : failed[cur] || T('gr.c.unanswered')) + '</p><button class="ex-btn soft sm" data-a="' + (noKey ? 'key' : 'retry') + '">' + esc(T(noKey ? 'wp.key_btn' : 'gr.retry')) + '</button></div>';
    }
    list.innerHTML = html;
    syncSend();
    if (jump === 'keep') return;
    const mine = list.querySelectorAll('.gc-m.me');
    const from = mine.length ? mine[mine.length - 1].offsetTop - 12 : 0;
    list.scrollTop = msgs.length ? Math.min(from, list.scrollHeight) : 0;
  }
  function syncSend() {
    const b = ui('send'), wait = !!busy[cur];
    b.innerHTML = wait ? ICON.stop : ICON.send;
    b.setAttribute('aria-label', T(wait ? 'gr.c.stop' : 'gr.c.send'));
    b.classList.toggle('stop', wait);
    b.disabled = !wait && !ui('in').value.trim();
  }
  function grow() { const i = ui('in'); i.style.height = 'auto'; i.style.height = Math.min(i.scrollHeight, 132) + 'px'; syncSend(); }

  async function answer(id) {
    if (busy[id]) return;
    delete failed[id];
    const msgs = messages(id);
    if (!EX.keys().length) { if (cur === id) render(); return; }
    const ctrl = new AbortController();
    busy[id] = ctrl;
    if (cur === id) render();
    let first = Math.max(0, msgs.length - 1 - CONTEXT);
    while (first < msgs.length - 1 && msgs[first].r !== 'u') first++;
    try {
      const r = await EX.ai(msgs[msgs.length - 1].t, { system: systemPrompt(id), history: msgs.slice(first, -1).map(asTurn), json: true, maxTokens: 4096, signal: ctrl.signal, validate: parseAnswer });
      push(id, parseAnswer(r));
    } catch (e) {
      failed[id] = ctrl.signal.aborted ? T('gr.c.stopped') : EX.friendly(e);
    } finally {
      delete busy[id];
      if (cur === id) render();
    }
  }
  function send(text) {
    text = str(text, MAX_LEN);
    if (!text || busy[cur]) return;
    EX.stopSpeak();
    push(cur, { r: 'u', t: text, at: Date.now() });
    answer(cur);
  }

  function pickTopic() {
    const row = (id, i, name, sub) => '<button class="gc-row' + (id === cur ? ' on' : '') + '" data-t="' + id + '"><span>' + i + '</span><b>' + esc(name) + '</b><small>' + esc(sub) + '</small></button>';
    const topicRow = (t) => row(t.id, t.i, t.vi, t.lv + ' · ' + t.en);
    const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
    const general = row(GENERAL, '💬', T('gr.c.general'), T('gr.c.general_d'));
    const b = EX.sheet('<div class="g-search"><input type="search" data-f autocomplete="off" placeholder="🔎 ' + esc(T('gr.search')) + '"></div><div data-l></div>', { title: T('gr.c.pick') });
    const list = b.querySelector('[data-l]'), input = b.querySelector('[data-f]');
    const draw = () => {
      const q = fold(input.value.trim());
      if (q) { list.innerHTML = G.topics.filter((t) => fold(t.vi + ' ' + t.en + ' ' + t.d).includes(q)).map(topicRow).join('') || '<p class="muted center">' + esc(T('gr.none')) + '</p>'; return; }
      const used = recent().filter((id) => id !== GENERAL).slice(0, 5);
      list.innerHTML = general + (used.length ? '<h3>' + esc(T('gr.c.recent')) + '</h3>' + used.map((id) => topicRow(byId[id])).join('') : '') + '<h3>' + esc(T('gr.c.all')) + '</h3>' + G.topics.filter((t) => !used.includes(t.id)).map(topicRow).join('');
    };
    draw();
    input.oninput = draw;
    list.onclick = (e) => { const r = e.target.closest('[data-t]'); if (!r) return; EX.closeSheet(); show(r.dataset.t); };
  }
  function show(id) { EX.stopSpeak(); cur = byId[id] ? id : GENERAL; render(); }

  function build() {
    const P = teacher();
    box = document.createElement('section');
    box.className = 'gc'; box.id = 'gChat';
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', T('gr.chat', { t: P.lower }));
    box.innerHTML = '<header class="gc-top"><img src="' + esc(P.img.still) + '" alt=""><button class="gc-pick" data-a="pick"><small>' + esc(P.title) + ' · ' + esc(T('gr.c.about')) + '</small><span><b data-c="topic"></b><i aria-hidden="true">▾</i></span></button>' +
      '<button class="gc-ic" data-c="fresh" data-a="fresh" aria-label="' + esc(T('gr.c.fresh')) + '">' + ICON.fresh + '</button><button class="gc-ic" data-a="close" aria-label="' + esc(T('wp.close')) + '">' + ICON.close + '</button></header>' +
      '<div class="gc-list" data-c="list" aria-live="polite" data-no-swap></div>' +
      '<form class="gc-form" data-c="form"><textarea data-c="in" dir="auto" rows="1" maxlength="' + MAX_LEN + '" enterkeyhint="send" placeholder="' + esc(T('gr.c.ph')) + '" aria-label="' + esc(T('gr.c.ph')) + '"></textarea><button class="gc-send" type="submit" data-c="send"></button></form>';
    document.body.appendChild(box);
    const input = ui('in');
    const submit = () => { if (busy[cur]) return; const v = input.value; if (!v.trim()) return; input.value = ''; grow(); send(v); };
    input.oninput = grow;
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } };
    ui('form').onsubmit = (e) => { e.preventDefault(); if (busy[cur]) busy[cur].abort(); else submit(); };
    box.addEventListener('click', async (e) => {
      const say = e.target.closest('[data-say]'); if (say) { EX.speak(say.dataset.say, 'en-US'); return; }
      const q = e.target.closest('[data-q]'); if (q) { send(q.dataset.q); return; }
      const a = e.target.closest('[data-a]'); if (!a) return;
      const act = a.dataset.a;
      if (act === 'close') close();
      else if (act === 'pick') pickTopic();
      else if (act === 'retry') answer(cur);
      else if (act === 'key') { let ok = false; try { ok = window.AppWebView.openKeys(T('gr.title')); } catch (_) {} if (!ok) EX.toast(T('wp.key_hint')); }
      else if (act === 'fresh') { const id = cur; if (await EX.confirm(T('gr.c.fresh'), T('gr.c.fresh_q'), T('app.dialog.xoa'), true)) { save(id, []); delete failed[id]; render(); } }
    });
  }
  function open(id, question) {
    if (box) close();
    EX.stopSpeak();
    build();
    document.body.classList.add('gc-open');
    cur = byId[id] ? id : GENERAL;
    render();
    if (question) send(question);
  }
  function close() {
    if (!box) return false;
    EX.stopSpeak(); EX.closeSheet();
    box.remove(); box = null;
    document.body.classList.remove('gc-open');
    return true;
  }
  window.GrammarChat = { open, close, teacher, format, parseAnswer };
})();
