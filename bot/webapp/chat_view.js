(function () {
  'use strict';
  const EX = window.EX;
  const { esc } = EX;
  const T = EX.t;
  const MAX_MSGS = 40, MAX_THREADS = 20, MAX_LEN = 1000, CONTEXT = 12;

  const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
  const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<b>$1</b>').replace(/\*\*/g, '');
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const teacher = () => { try { return window.AppWebView.teacher.get(); } catch (_) { return { name: 'Lily', title: 'Lily', lower: 'Lily', img: { still: 'lily_avatar.webp' } }; } };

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

  function parseAnswer(j) {
    j = j || {};
    const m = { r: 'a', t: str(j.answer_vi, 4000), at: Date.now() };
    const say = str(j.say, 1500);
    if (say) { m.say = say; const tr = str(j.say_vi, 1500); if (tr && tr !== say) m.tr = tr; }
    if (!m.t && !m.say) throw EX.invalid('answer');
    const ex = (Array.isArray(j.examples) ? j.examples : []).map((x) => [str(x && x.en, 300), str(x && x.mean_vi, 300)]).filter((x) => x[0]).slice(0, 4);
    if (ex.length) m.ex = ex;
    const wrong = str(j.fix && j.fix.wrong, 300), right = str(j.fix && j.fix.right, 300);
    if (wrong && right && wrong !== right) m.fix = [wrong, right];
    const next = (Array.isArray(j.next) ? j.next : []).map((x) => str(x, 120)).filter(Boolean).slice(0, 3);
    if (next.length) m.next = next;
    return m;
  }
  const asTurn = (m) => (m.r === 'u' ? { role: 'user', text: m.t } : { role: 'model', text: JSON.stringify({ answer_vi: m.t, say: m.say || '', say_vi: m.tr || '', examples: (m.ex || []).map((x) => ({ en: x[0], mean_vi: x[1] })), fix: m.fix ? { wrong: m.fix[0], right: m.fix[1] } : null, next: [] }) });

  function saveFix(topic, question, fix) {
    if (!fix) return;
    fetch('/api/vip/teacher/progress', { method: 'POST', headers: { 'X-App-Session': EX.session, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ skill: 'grammar', record_score: false, source: 'tutor', answered: true, learner_input: question, topic, correction: { has_error: true, wrong: fix[0], correct: fix[1], explanation: '', error_type: '', pattern: '' } }) }).catch(() => {});
  }

  const ICON = {
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    fresh: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-6M18.5 3.5a2.1 2.1 0 0 1 3 3L13 15l-4 1 1-4z"/></svg>',
    send: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    stop: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" class="fill"/></svg>',
  };

  function create(cfg) {
    const read = () => { const d = EX.LS.get(cfg.key, null); return d && typeof d.threads === 'object' && d.threads ? d : { threads: {} }; };
    const messages = (id) => { const t = read().threads[id]; return t && Array.isArray(t.msgs) ? t.msgs : []; };
    function save(id, msgs) {
      const d = read();
      if (msgs.length) d.threads[id] = { at: Date.now(), msgs: msgs.slice(-MAX_MSGS) }; else delete d.threads[id];
      Object.keys(d.threads).sort((a, b) => d.threads[b].at - d.threads[a].at).slice(MAX_THREADS).forEach((k) => delete d.threads[k]);
      EX.LS.set(cfg.key, d);
    }
    const push = (id, msg) => save(id, messages(id).concat(msg));
    const recent = () => { const th = read().threads; return Object.keys(th).filter((k) => cfg.room(k)).sort((a, b) => th[b].at - th[a].at); };
    const roomId = (id) => (cfg.room(id) ? id : cfg.home);

    const busy = {}, failed = {};
    let box = null, sheet = null, cur = cfg.home;
    const ui = (k) => box.querySelector('[data-c="' + k + '"]');

    const chips = (list) => '<div class="gc-chips">' + list.map((q) => '<button data-q="' + esc(q) + '" dir="auto">' + esc(q) + '</button>').join('') + '</div>';
    function bubble(m, last) {
      if (m.h) return '';
      if (m.r === 'u') return '<div class="gc-m gc-me"><div class="gc-b" dir="auto">' + esc(m.t).replace(/\n/g, '<br>') + '</div></div>';
      return '<div class="gc-m gc-ai"><div class="gc-b">' + format(m.t) +
        (m.say ? '<div class="gc-say"><button class="gc-hear" data-say="' + esc(m.say) + '" aria-label="' + esc(T('gr.hear')) + '">🔊</button><div dir="auto">' + format(m.say) + (m.tr ? '<details><summary>' + esc(T('wp.see_tr')) + '</summary><small>' + inline(m.tr) + '</small></details>' : '') + '</div></div>' : '') +
        (m.fix ? '<div class="gc-fix"><p class="w"><span>✗</span><bdi>' + esc(m.fix[0]) + '</bdi></p><p class="r"><span>✓</span><bdi>' + esc(m.fix[1]) + '</bdi></p></div>' : '') +
        (m.ex ? '<div class="gc-exs">' + m.ex.map((x) => '<div class="gc-ex"><button class="gc-hear" data-say="' + esc(x[0]) + '" aria-label="' + esc(T('gr.hear')) + '">🔊</button><div><b dir="auto">' + inline(x[0]) + '</b>' + (x[1] ? '<small>' + inline(x[1]) + '</small>' : '') + '</div></div>').join('') + '</div>' : '') +
        '</div></div>' + (last && m.next ? chips(m.next) : '');
    }
    function welcome() {
      const w = cfg.welcome(cur);
      return '<div class="gc-hi"><img src="' + esc(teacher().img.still) + '" alt=""><h2>' + esc(w.title) + '</h2><p>' + esc(w.note) + '</p></div>' + (w.begin ? '<button class="gc-btn pri wide" data-a="begin">' + esc(w.begin) + '</button>' : '') + (w.chips ? chips(w.chips) : '');
    }
    function render() {
      if (!box) return;
      const list = ui('list'), msgs = messages(cur), wait = !!busy[cur], lastMsg = msgs[msgs.length - 1];
      ui('topic').textContent = cfg.room(cur).name;
      ui('fresh').hidden = !msgs.length || wait;
      let html = msgs.length ? msgs.map((m, i) => bubble(m, i === msgs.length - 1)).join('') : welcome();
      if (wait) html += '<div class="gc-m gc-ai"><div class="gc-b gc-wait" role="status"><i></i><i></i><i></i><span>' + esc(T('gr.c.typing', { t: teacher().title })) + '</span></div></div>';
      else if (lastMsg && lastMsg.r === 'u') {
        const noKey = !EX.keys().length;
        html += '<div class="gc-err" role="alert"><p>' + esc(noKey ? T('gr.c.nokey') : failed[cur] || T('gr.c.unanswered')) + '</p><button class="gc-btn" data-a="' + (noKey ? 'key' : 'retry') + '">' + esc(T(noKey ? 'app.key_sheet.get' : 'gr.retry')) + '</button></div>';
      }
      list.innerHTML = html;
      syncSend();
      const mine = list.querySelectorAll('.gc-m.gc-me');
      list.scrollTop = mine.length ? mine[mine.length - 1].offsetTop - 12 : 0;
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
      const asked = msgs[msgs.length - 1];
      try {
        const m = parseAnswer(await EX.ai(asked.t, { system: cfg.system(id), history: msgs.slice(first, -1).map(asTurn), json: true, maxTokens: 4096, signal: ctrl.signal, validate: parseAnswer }));
        push(id, m);
        if (cfg.keepFixes) saveFix(cfg.room(id).en, asked.t, m.fix);
      } catch (e) {
        failed[id] = ctrl.signal.aborted ? T('gr.c.stopped') : EX.friendly(e);
      } finally {
        delete busy[id];
        if (cur === id) render();
      }
    }
    function send(text, hidden) {
      text = str(text, MAX_LEN);
      if (!text || busy[cur]) return;
      EX.stopSpeak();
      push(cur, Object.assign({ r: 'u', t: text, at: Date.now() }, hidden ? { h: 1 } : {}));
      answer(cur);
    }

    function closeSheet() { if (!sheet) return false; sheet.remove(); sheet = null; return true; }
    function pick() {
      closeSheet();
      const row = (id) => { const r = cfg.room(id); return '<button class="gc-row' + (id === cur ? ' on' : '') + '" data-t="' + esc(id) + '"><span>' + r.icon + '</span><b>' + esc(r.name) + '</b><small>' + esc(r.sub) + '</small></button>'; };
      sheet = document.createElement('div');
      sheet.className = 'gc-pop';
      sheet.innerHTML = '<div class="gc-panel" role="dialog" aria-modal="true"><div class="gc-ph"><b>' + esc(cfg.pickTitle()) + '</b><button class="gc-ic" data-a="nopick" aria-label="' + esc(T('wp.close')) + '">' + ICON.close + '</button></div><input type="search" autocomplete="off" placeholder="🔎 ' + esc(cfg.searchHint()) + '"><div class="gc-rows"></div></div>';
      const list = sheet.querySelector('.gc-rows'), input = sheet.querySelector('input');
      const draw = () => {
        const q = fold(input.value.trim()), rest = cfg.list();
        if (q) { list.innerHTML = cfg.pinned.concat(rest).filter((id) => { const r = cfg.room(id); return fold(r.name + ' ' + r.sub + ' ' + r.en).includes(q); }).map(row).join('') || '<p class="gc-none">' + esc(T('gr.none')) + '</p>'; return; }
        const used = recent().filter((id) => !cfg.pinned.includes(id)).slice(0, 5);
        list.innerHTML = cfg.pinned.map(row).join('') + (used.length ? '<h3>' + esc(T('gr.c.recent')) + '</h3>' + used.map(row).join('') : '') + '<h3>' + esc(cfg.allTitle()) + '</h3>' + rest.filter((id) => !used.includes(id)).map(row).join('');
      };
      draw();
      input.oninput = draw;
      sheet.onclick = (e) => { const r = e.target.closest('[data-t]'); if (r) { closeSheet(); show(r.dataset.t); } else if (e.target === sheet) closeSheet(); };
      box.appendChild(sheet);
    }
    function show(id) { EX.stopSpeak(); cur = roomId(id); render(); }

    function build() {
      const P = teacher();
      box = document.createElement('section');
      box.className = 'gc'; box.id = 'gChat';
      box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', cfg.label());
      box.innerHTML = '<header class="gc-top"><img src="' + esc(P.img.still) + '" alt=""><button class="gc-pick" data-a="pick"><small>' + esc(P.title) + (cfg.about ? ' · ' + esc(cfg.about()) : '') + '</small><span><b data-c="topic"></b><i aria-hidden="true">▾</i></span></button>' +
        '<button class="gc-ic" data-c="fresh" data-a="fresh" aria-label="' + esc(T('gr.c.fresh')) + '">' + ICON.fresh + '</button><button class="gc-ic" data-a="close" aria-label="' + esc(T('wp.close')) + '">' + ICON.close + '</button></header>' +
        '<div class="gc-list" data-c="list" aria-live="polite" data-no-swap></div>' +
        '<form class="gc-form" data-c="form"><textarea data-c="in" dir="auto" rows="1" maxlength="' + MAX_LEN + '" enterkeyhint="send" placeholder="' + esc(cfg.hint()) + '" aria-label="' + esc(cfg.hint()) + '"></textarea><button class="gc-send" type="submit" data-c="send"></button></form>';
      document.body.appendChild(box);
      const input = ui('in');
      const submit = () => { if (busy[cur]) return; const v = input.value; if (!v.trim()) return; input.value = ''; grow(); send(v); };
      input.oninput = grow;
      input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); } };
      ui('form').onsubmit = (e) => { e.preventDefault(); if (busy[cur]) busy[cur].abort(); else submit(); };
      box.addEventListener('click', (e) => {
        const say = e.target.closest('[data-say]'); if (say) { EX.speak(EX.speakable(say.dataset.say), 'en-US'); return; }
        const q = e.target.closest('[data-q]'); if (q) { send(q.dataset.q); return; }
        const a = e.target.closest('[data-a]'); if (!a) return;
        const act = a.dataset.a;
        if (act === 'close') close();
        else if (act === 'pick') pick();
        else if (act === 'nopick') closeSheet();
        else if (act === 'retry') answer(cur);
        else if (act === 'begin') send(cfg.begin, true);
        else if (act === 'key') window.AppWebView.getKey(teacher().title);
        else if (act === 'fresh') { const id = cur; window.AppWebView.showConfirm(T('gr.c.fresh_q'), (ok) => { if (!ok) return; save(id, []); delete failed[id]; render(); }); }
      });
    }
    function open(id, question) {
      close();
      EX.stopSpeak();
      build();
      document.body.classList.add('gc-open');
      cur = roomId(id);
      render();
      if (question) send(question);
    }
    function close() {
      if (!box) return false;
      EX.stopSpeak(); closeSheet();
      box.remove(); box = null;
      document.body.classList.remove('gc-open');
      return true;
    }
    const back = () => closeSheet() || close();
    return { open, close, back, pick, teacher };
  }
  window.ChatView = { create, teacher, format, parseAnswer };
})();
