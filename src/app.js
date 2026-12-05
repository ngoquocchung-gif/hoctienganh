/* English AI Tutor – Android shell.
 * The bot runs in worker.js (Python). This file renders the bot as an app:
 * home dashboard + tiles, lesson screen (cards + big buttons), library of past lessons,
 * settings, voice recording, WebApp host and the local /api server for the WebApps.
 */
'use strict';
(function () {
  const BUILD = '__BUILD__';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const fold = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
  const Cap = window.Capacitor;
  const isNative = !!(Cap && Cap.isNativePlatform && Cap.isNativePlatform());
  const plugin = (name) => { try { return (Cap && Cap.Plugins && Cap.Plugins[name]) || (Cap && Cap.registerPlugin ? Cap.registerPlugin(name) : null); } catch (_) { return null; } };

  // ------------------------------------------------------------------ toast
  let toastTimer = null;
  function toast(text, ms = 2600) {
    const t = $('toast'); t.textContent = text; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, ms);
  }
  function sheet(html, onMount) {
    const s = $('sheet'); $('sheetCard').innerHTML = html; s.hidden = false;
    if (window.Ads) window.Ads.block('sheet', true);
    s.onclick = (e) => { if (e.target === s) closeSheet(); };
    if (onMount) onMount($('sheetCard'));
  }
  function closeSheet() { $('sheet').hidden = true; $('sheetCard').innerHTML = ''; if (window.Ads) window.Ads.block('sheet', false); }
  function alertBox(text) {
    sheet(`<div class="body" style="white-space:pre-wrap;font-size:16px;margin:6px 0 14px">${esc(text)}</div><button class="btn pri" id="okBtn">OK</button>`, (c) => { c.querySelector('#okBtn').onclick = closeSheet; });
  }

  // ------------------------------------------------------------------- keys
  const LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
  };
  function appKeys() {
    let gemini = [];
    try { gemini = JSON.parse(localStorage.getItem('english_coach_gemini_keys') || '[]'); } catch (_) {}
    if (!Array.isArray(gemini)) gemini = [];
    const single = localStorage.getItem('english_coach_gemini_key');
    if (single && !gemini.includes(single)) gemini.push(single);
    return { gemini, groq: LS.get('app_groq_keys', []), cloudflare: LS.get('app_cloudflare', []), first_name: LS.get('app_name', 'Bạn') };
  }
  let lastKeysJson = '';
  function pushKeys(force) {
    const k = appKeys(); const j = JSON.stringify(k);
    if (!force && j === lastKeysJson) return;
    lastKeysJson = j; Server.send({ type: 'keys', keys: k });
  }
  window.addEventListener('storage', () => pushKeys());
  setInterval(() => pushKeys(), 3000);

  // ----------------------------------------------------------------- server
  const Server = {
    worker: null, ready: false, seq: 0, waits: new Map(),
    start() {
      this.worker = new Worker('worker.js?v=' + BUILD);
      this.worker.onmessage = (e) => this.onMessage(e.data);
      this.worker.onerror = (e) => bootError('Worker: ' + (e.message || e));
      const tz = -new Date().getTimezoneOffset() / 60;
      this.send({ type: 'boot', build: BUILD, keys: appKeys(), tz_offset: LS.get('app_tz_offset', 7) ?? tz });
      lastKeysJson = JSON.stringify(appKeys());
    },
    send(msg, transfer) { this.worker.postMessage(msg, transfer || []); },
    rpc(type, payload, transfer) {
      const id = ++this.seq; payload.type = type; payload.id = id;
      return new Promise((resolve, reject) => { this.waits.set(id, { resolve, reject }); this.send(payload, transfer); });
    },
    update(update, bytes) { return this.rpc('update', { update, bytes: bytes || null }, bytes ? [bytes.buffer] : []); },
    http(req, body) { return this.rpc('http', { req, body: body || null }, body ? [body.buffer] : []); },
    call(fn, bytes, arg) { return this.rpc('call', { fn, bytes: bytes || null, arg: arg || null }, bytes ? [bytes.buffer] : []); },
    onMessage(m) {
      if (m.type === 'progress') { $('bootBar').style.width = (m.step * 18) + '%'; $('bootText').textContent = m.text; if (!Server.ready) UI.status(m.text.toLowerCase()); return; }
      if (m.type === 'ready') { this.ready = true; onReady(m); return; }
      if (m.type === 'fatal') { bootError(m.error); return; }
      if (m.type === 'log') {
        (m.level === 'error' ? console.error : console.log)('[py]', m.text);
        const e = String(m.text || '').match(/ - (?:ERROR|CRITICAL) - (.+)$/);
        if (e) Chat.noteError(e[1]);
        return;
      }
      if (m.type === 'chat') { Chat.fromBot(m); return; }
      if (m.type === 'bridge') { Bridge.handle(m); return; }
      const w = this.waits.get(m.id);
      if (!w) return;
      this.waits.delete(m.id);
      if (m.error) w.reject(new Error(m.error));
      else if (m.type === 'http_res') w.resolve({ meta: m.meta, body: m.body });
      else if (m.type === 'call_res') w.resolve({ result: m.result, bytes: m.bytes });
      else w.resolve(m.result);
    },
  };

  function bootError(err) {
    $('boot').hidden = false; $('bootErr').hidden = false; $('bootErr').textContent = String(err);
    $('bootText').textContent = 'Không khởi động được. Hãy đóng hẳn ứng dụng rồi mở lại.';
  }

  // ----------------------------------------------------------------- store
  const Store = {
    db: null,
    open() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('english_ai_tutor_chat', 1);
        req.onupgradeneeded = () => { const s = req.result.createObjectStore('msgs', { keyPath: 'id' }); s.createIndex('date', 'date'); };
        req.onsuccess = () => { this.db = req.result; resolve(); };
        req.onerror = () => reject(req.error);
      });
    },
    put(m) { return new Promise((res) => { const tx = this.db.transaction('msgs', 'readwrite'); tx.objectStore('msgs').put(m); tx.oncomplete = res; tx.onerror = res; }); },
    del(id) { return new Promise((res) => { const tx = this.db.transaction('msgs', 'readwrite'); tx.objectStore('msgs').delete(id); tx.oncomplete = res; tx.onerror = res; }); },
    get(id) { return new Promise((res) => { const r = this.db.transaction('msgs').objectStore('msgs').get(id); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); },
    all() { return new Promise((res) => { const r = this.db.transaction('msgs').objectStore('msgs').index('date').getAll(); r.onsuccess = () => res(r.result || []); r.onerror = () => res([]); }); },
  };

  // ------------------------------------------------------------- formatting
  const ALLOWED = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', INS: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', PRE: 'pre', A: 'a', BLOCKQUOTE: 'blockquote', SPAN: 'span', BR: 'br' };
  function sanitizeHtml(src) {
    const tpl = document.createElement('template');
    tpl.innerHTML = String(src).replace(/\r/g, '');
    const walk = (node, out) => {
      for (const ch of Array.from(node.childNodes)) {
        if (ch.nodeType === 3) { out.appendChild(document.createTextNode(ch.nodeValue)); continue; }
        if (ch.nodeType !== 1) continue;
        const tag = ALLOWED[ch.tagName];
        if (!tag) { walk(ch, out); continue; }
        const el = document.createElement(tag);
        if (tag === 'a') { const href = ch.getAttribute('href') || ''; if (/^(https?:|mailto:)/i.test(href)) { el.href = href; el.target = '_blank'; el.rel = 'noopener'; } }
        walk(ch, el); out.appendChild(el);
      }
    };
    const frag = document.createDocumentFragment(); walk(tpl.content, frag);
    const div = document.createElement('div'); div.appendChild(frag); return div.innerHTML;
  }
  function markdown(src) {
    // Markdown đơn giản của tin nhắn gia sư (*đậm*, **đậm**, _nghiêng_, `code`, [link](url)).
    let s = esc(src);
    const blocks = [];
    s = s.replace(/```(?:[a-z]*\n)?([\s\S]*?)```/g, (_, c) => { blocks.push('<pre>' + c + '</pre>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    s = s.replace(/`([^`\n]+)`/g, (_, c) => { blocks.push('<code>' + c + '</code>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    s = s.replace(/\[([^\]\n]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\*\*([^*\n][^*]*?)\*\*/g, '<b>$1</b>');
    s = s.replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
    s = s.replace(/(^|[\s(>])_([^_\n]+)_(?=[\s.,!?:;)<]|$)/gm, '$1<i>$2</i>');
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
    return s;
  }
  function formatMsg(text, mode) {
    if (text == null) return '';
    const m = String(mode || '').toLowerCase();
    if (m === 'html') return sanitizeHtml(text);
    if (m === 'markdown' || m === 'markdownv2') return markdown(m === 'markdownv2' ? String(text).replace(/\\([_*\[\]()~`>#+\-=|{}.!])/g, '$1') : text);
    return esc(text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
  }
  const timeOf = (d) => new Date((d || Date.now() / 1000) * 1000).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  const dayOf = (d) => new Date((d || Date.now() / 1000) * 1000).toLocaleDateString('vi-VN', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' });

  // -------------------------------------------------------------- audio
  let currentAudio = null;
  function player(blob, opts = {}) {
    const wrap = document.createElement('div'); wrap.className = 'aplayer' + (opts.mini ? ' mini' : '');
    const url = URL.createObjectURL(blob);
    const a = new Audio(); a.preload = 'metadata'; a.src = url;
    const rates = [1, 0.75, 1.25, 1.5];
    let ri = 0;
    const N = opts.mini ? 18 : 34; let seed = (blob.size || 7) % 9973;
    const bars = Array.from({ length: N }, (_, i) => { seed = (seed * 9301 + 49297) % 233280; const r = seed / 233280; return Math.round(22 + 70 * Math.abs(Math.sin(i * 0.55 + r * 3)) * (0.55 + r * 0.45)); });
    wrap.innerHTML = `${opts.title ? `<div class="atitle"><span>🎧</span>${esc(opts.title)}</div>` : ''}<div class="arow"><button class="pb" aria-label="Phát">▶</button><div class="wave">${bars.map((h) => `<i style="height:${h}%"></i>`).join('')}</div><div class="aside"><span class="t">0:00</span>${opts.mini ? '' : '<button class="spd">1x</button>'}</div></div>`;
    const pb = wrap.querySelector('.pb'), wave = wrap.querySelector('.wave'), ticks = [...wave.children], t = wrap.querySelector('.t'), spd = wrap.querySelector('.spd');
    const fmt = (x) => isFinite(x) ? `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}` : '0:00';
    const upd = () => { const p = a.duration ? a.currentTime / a.duration : 0; const k = Math.round(p * N); ticks.forEach((x, i) => x.classList.toggle('on', i < k)); t.textContent = a.currentTime ? fmt(a.currentTime) : fmt(a.duration); };
    a.onloadedmetadata = upd; a.ontimeupdate = upd;
    a.onplay = () => { pb.textContent = '❚❚'; wrap.classList.add('playing'); }; a.onpause = () => { pb.textContent = '▶'; wrap.classList.remove('playing'); };
    a.onended = () => { pb.textContent = '▶'; wrap.classList.remove('playing'); a.currentTime = 0; upd(); };
    pb.onclick = () => { if (a.paused) { if (currentAudio && currentAudio !== a) currentAudio.pause(); currentAudio = a; a.play().catch((e) => toast('Không phát được audio: ' + e.message)); } else a.pause(); };
    if (spd) spd.onclick = () => { ri = (ri + 1) % rates.length; a.playbackRate = rates[ri]; spd.textContent = rates[ri] + 'x'; };
    wave.onclick = (e) => { const r = wave.getBoundingClientRect(); if (a.duration) a.currentTime = ((e.clientX - r.left) / r.width) * a.duration; };
    return wrap;
  }

  // Buttons that are part of an ongoing activity (answers, audio, flashcard grading):
  // an interstitial must never interrupt them.
  // "Học hôm nay" mở thẳng Bài học AI (trước đây phải qua màn trung gian 👑 VIP).
  const LESSON_URL = '/webapp/hoc-homnay?tab=today';
  const IN_ACTIVITY = /^(quizanswer:|listening:(ans|question|replay|transcript):|rv:(show|ok|hint|no):|vocab:(answer|audio):|grammar:(answer|audio):|v6:(g|show|audio|listaudio|pt|pc)\b|speak:(retry|voicehelp)|chat:tts)/;
  const ads = () => window.Ads;

  // ------------------------------------------------------------- model/feed
  // Every bot message is kept (IndexedDB) for the library. The "Bài học" screen shows the
  // current activity: the messages produced since the learner's last navigation.
  const isMainMenu = (m) => {
    const kb = m && m.reply_markup && m.reply_markup.inline_keyboard; if (!kb) return false;
    const cbs = kb.flat().map((b) => b.callback_data || '');
    return ['menu:vocab', 'menu:grammar', 'menu:listening', 'menu:quiz'].every((c) => cbs.includes(c));
  };
  const plainText = (m) => String((m.kind === 'text' ? m.text : m.caption) || '').replace(/<[^>]+>/g, '').replace(/\*\*|[*_`]/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&');
  const niceTitle = (m) => {
    const raw = (m.kind === 'text' ? m.text : m.caption) || '';
    const first = formatMsg(raw, m.parse_mode).split('\n').find((x) => Pretty.text(x).trim());
    if (!first) return { emo: { audio: '🎧', voice: '🔊', photo: '🖼️', document: '📎' }[m.kind] || '📄', title: titleOf(m) };
    const T = Pretty.parseTitle(first);
    return { emo: T.emo, title: (T.title || titleOf(m)) + (T.sub ? ' · ' + T.sub : '') };
  };
  const titleOf = (m) => {
    const t = (plainText(m).split('\n').find((x) => x.trim()) || '').trim();
    if (t) return t.slice(0, 90);
    return { audio: '🎧 Audio bài học', voice: '🔊 Giọng đọc', photo: '🖼️ Hình ảnh', document: '📎 Tệp' }[m.kind] || 'Tin nhắn';
  };

  const Chat = {
    msgs: [], byId: new Map(), screen: [], awaiting: 0, cbWait: new Map(), unseen: [], edited: new Set(), seq: 0, outputs: 0, errs: [], lastUpdate: null,
    noteError(text) {
      if (!this.awaiting) return;
      this.errs.push(String(text).replace(/^\[[^\]]+\]\s*/, '').replace(/^[\w -]*(callback )?failed[^:]*:\s*/i, ''));
    },
    async load() {
      this.msgs = await Store.all();
      this.msgs.sort((a, b) => (a.date - b.date) || (String(a.id) < String(b.id) ? -1 : 1));
      for (const m of this.msgs) this.byId.set(m.id, m);
      this.screen = LS.get('app_screen', []).filter((id) => this.byId.has(id));
      this.unseen = LS.get('app_unseen', []).filter((id) => this.byId.has(id));
    },
    save() { LS.set('app_screen', this.screen.slice(-40)); LS.set('app_unseen', this.unseen.slice(-10)); },
    async add(m) { this.msgs.push(m); this.byId.set(m.id, m); await Store.put(m); },
    place(msg) {
      if (this.awaiting && (msg.kind === 'audio' || msg.kind === 'voice') && Pretty.isCaptionOnly(msg)) Lesson.autoplay = msg.id;
      if (this.awaiting) {
        if (!this.screen.includes(msg.id)) this.screen.push(msg.id);
        this.save(); Lesson.render(msg.id);
        if (UI.view !== 'lesson' && !WebApp.isOpen()) UI.show('lesson');
      } else if (UI.view === 'lesson' && !WebApp.isOpen()) {
        if (!this.screen.includes(msg.id)) this.screen.push(msg.id);
        this.save(); Lesson.render(msg.id);
      } else {
        // Sent by the bot on its own (daily 6000-word list, review reminder…): goes to the inbox.
        if (!this.unseen.includes(msg.id)) this.unseen.push(msg.id);
        this.save(); $('lessonDot').hidden = false; Home.renderInbox();
      }
    },
    async fromBot(ev) {
      if (ev.op === 'send' || ev.op === 'edit') { this.outputs++; Lesson.error = null; }
      if (ev.op === 'send' || (ev.op === 'edit' && !this.byId.has(ev.msg.id))) {
        const msg = { ...ev.msg, from: 'bot', run: this.awaiting ? this.seq : undefined };
        if (ev.bytes && ev.bytes.length) msg.blob = new Blob([ev.bytes], { type: ev.msg.mime || 'application/octet-stream' });
        await this.add(msg);
        if (ads()) ads().observe(msg);
        if (isMainMenu(msg)) { this.toHome(); return; }
        this.place(msg);
      } else if (ev.op === 'edit') {
        const old = this.byId.get(ev.msg.id) || {};
        const msg = { ...old, ...ev.msg, from: 'bot', blob: old.blob, run: this.awaiting ? this.seq : old.run };
        this.edited.add(msg.id);
        this.byId.set(msg.id, msg); const i = this.msgs.findIndex((x) => x.id === msg.id); if (i >= 0) this.msgs[i] = msg;
        await Store.put(msg);
        if (ads()) ads().observe(msg);
        if (isMainMenu(msg)) { this.screen = this.screen.filter((x) => x !== msg.id); this.save(); this.toHome(); return; }
        if (this.screen.includes(msg.id)) Lesson.replace(msg);
        else this.place(msg);
      } else if (ev.op === 'delete') {
        this.byId.delete(ev.id); this.msgs = this.msgs.filter((x) => x.id !== ev.id); await Store.del(ev.id);
        this.screen = this.screen.filter((x) => x !== ev.id); this.unseen = this.unseen.filter((x) => x !== ev.id); this.save();
        const el = document.querySelector(`[data-id="${ev.id}"]`); if (el) el.remove();
      } else if (ev.op === 'cb_answer') {
        const btn = this.cbWait.get(ev.cb_id); if (btn) btn.classList.remove('busy');
        if (ev.alert && ev.text) this.outputs++;
        if (ev.text) { (window.__cbTexts = window.__cbTexts || []).push(ev.text); if (ev.alert) alertBox(ev.text); else UI.flash(ev.text); }
      }
    },
    toHome() { if (this.awaiting || UI.view === 'lesson') UI.show('home'); Home.refresh(); },
    async run(update, opts = {}) {
      if (!this.awaiting) { this.seq++; this.outputs = 0; this.errs = []; }
      this.lastUpdate = { update, bytes: opts.bytes ? opts.bytes.slice() : null };
      Lesson.error = null;
      this.awaiting++; Lesson.render(); UI.status('Gia sư đang soạn bài…');
      try {
        const r = await Server.update(update, opts.bytes);
        window.__lastRun = r;
        if (r && r.ok === false) this.errs.push(r.error || 'Lỗi xử lý');
      } catch (e) { this.errs.push(e.message || String(e)); }
      finally {
        this.awaiting = Math.max(0, this.awaiting - 1);
        if (!this.awaiting) {
          UI.status('');
          // Gia sư gặp lỗi mà không trả lời gì: hiện thẻ lỗi dễ hiểu + nút Thử lại
          if (!this.outputs && this.errs.length) { Lesson.error = { text: this.errs[this.errs.length - 1], last: this.lastUpdate }; if (UI.view !== 'lesson') UI.show('lesson'); }
          else if (!this.outputs && (update.kind === 'message' || update.kind === 'voice') && !String(update.text || '').startsWith('/')) Lesson.error = { info: true, voice: update.kind === 'voice' };
          if (/lichtu|guitu|v6:p|notif/.test(update.data || update.text || '')) Notify.refresh();
        }
        Lesson.render();
      }
    },
    retry(last) {
      if (!last) return;
      const u = { ...last.update };
      if (u.cb_id) u.cb_id = 'cb' + Date.now();
      return this.run(u, { bytes: last.bytes });
    },
    /** Home tile = the bot's main-menu button. */
    async tile(data) {
      if (ads()) await ads().beforeAction('nav');
      if (data === 'menu:lesson') { WebApp.open(LESSON_URL, '📚 Bài học AI'); return; }
      this.screen = []; this.save(); UI.show('lesson');
      await this.run({ kind: 'tile', data, cb_id: 'cb' + Date.now() });
    },
    async command(cmd) {
      if (ads()) await ads().beforeAction('nav');
      this.screen = []; this.save(); UI.show('lesson');
      await this.run({ kind: 'message', text: cmd });
    },
    async press(m, b, btn) {
      if (b.url) { openExternal(b.url); return; }
      if (b.web_app) { if (ads()) await ads().beforeAction('nav'); WebApp.open(b.web_app, b.text); return; }
      if (b.callback_data == null) return;
      if (ads()) await ads().beforeAction(IN_ACTIVITY.test(b.callback_data) ? 'answer' : 'nav');
      if (b.callback_data === 'menu:lesson') { WebApp.open(LESSON_URL, '📚 Bài học AI'); return; }
      if (b.callback_data === 'menu:home') { UI.show('home'); }
      else {
        const at = this.screen.indexOf(m.id);
        this.screen = at >= 0 ? this.screen.slice(at) : [m.id];
        this.save(); if (UI.view !== 'lesson') UI.show('lesson');
      }
      const cb = 'cb' + Date.now() + Math.random().toString(36).slice(2, 6);
      const nav = !IN_ACTIVITY.test(b.callback_data);
      this.edited.delete(m.id);
      btn.classList.add('busy'); this.cbWait.set(cb, btn);
      await this.run({ kind: 'callback', data: b.callback_data, message_id: m.id, cb_id: cb });
      btn.classList.remove('busy'); this.cbWait.delete(cb);
      // Chuyển sang màn khác: bỏ màn cũ khỏi trang (vẫn còn trong Kho bài)
      if (nav && !this.edited.has(m.id) && this.screen.length > 1 && this.screen[this.screen.length - 1] !== m.id) {
        this.screen = this.screen.filter((x) => x !== m.id); this.save(); Lesson.render();
      }
    },
    async sendText(text) {
      text = String(text || '').trim(); if (!text) return;
      if (ads()) await ads().beforeAction(text.startsWith('/') ? 'nav' : 'answer');
      if (text.startsWith('/')) { await this.command(text); return; }
      const m = { id: 'u' + Date.now(), from: 'me', kind: 'text', text, date: Date.now() / 1000 };
      await this.add(m); this.screen.push(m.id); this.save(); UI.show('lesson'); Lesson.render(m.id);
      await this.run({ kind: 'message', text });
    },
    async sendVoice(wav, seconds) {
      Answer.open = false;
      const m = { id: 'u' + Date.now(), from: 'me', kind: 'voice', blob: new Blob([wav], { type: 'audio/wav' }), date: Date.now() / 1000, duration: seconds };
      await this.add(m); this.screen.push(m.id); this.save(); UI.show('lesson'); Lesson.render(m.id);
      UI.status('Gia sư đang nghe bạn nói…');
      await this.run({ kind: 'voice', duration: Math.round(seconds) }, { bytes: new Uint8Array(wav) });
    },
    openMessage(id) {
      this.screen = [id]; this.unseen = this.unseen.filter((x) => x !== id); this.save();
      $('lessonDot').hidden = !this.unseen.length;
      UI.show('lesson'); Lesson.render(); $('vLesson').scrollTop = 0;
    },
  };

  // --------------------------------------------------------------- lesson view
  // Không hiển thị dạng chat: tin mới nhất của bot thành một màn học (Pretty.full);
  // phần trước thu gọn thành một dòng, audio thành trình phát, câu trả lời của bạn thành nhãn nhỏ.
  const TIPS = ['Mẹo: nói to câu ví dụ giúp nhớ từ lâu hơn.', 'Mẹo: ôn lại đúng lúc sắp quên là cách nhớ nhanh nhất.', 'Mẹo: đừng sợ sai – gia sư sẽ sửa cho bạn.',
    'Mẹo: học 15 phút mỗi ngày tốt hơn 2 giờ mỗi tuần.', 'Mẹo: nghe lại bài 2–3 lần trước khi xem transcript.'];
  const Lesson = {
    ctx: null, wants: false, quiet: false, autoplay: null,
    context() {
      return this.ctx || (this.ctx = { format: formatMsg, press: (m, b, el) => Chat.press(m, b, el), player: (blob, title) => player(blob, { title }), zoom });
    },
    meChip(m) {
      const d = document.createElement('div'); d.className = 'mine'; d.dataset.id = m.id;
      if (m.kind === 'voice' && m.blob) { d.innerHTML = '<span class="ml">🎤 Bạn đã nói</span>'; const p = player(m.blob, { mini: true }); d.appendChild(p); }
      else d.innerHTML = `<span class="ml">Bạn trả lời</span><span class="mt">${esc(m.text)}</span>`;
      return d;
    },
    audioCard(m) {
      const d = document.createElement('div'); d.className = 'pcard-audio'; d.dataset.id = m.id;
      d.appendChild(player(m.blob, { title: Pretty.audioTitle(m) || (m.kind === 'voice' ? 'Nghe mẫu' : 'Audio bài học') }));
      return d;
    },
    collapsed(m) {
      const d = document.createElement('div'); d.className = 'pold'; d.dataset.id = m.id;
      const s = Pretty.summary(m, this.context());
      s.onclick = () => { const f = Pretty.full(m, this.context()); f.el.classList.add('expanded'); d.replaceWith(f.el); f.el.dataset.id = m.id; };
      d.appendChild(s);
      if (m.blob && (m.kind === 'audio' || m.kind === 'voice')) d.appendChild(player(m.blob, { title: Pretty.audioTitle(m) || 'Audio bài học' }));
      return d;
    },
    render(focusId) {
      const box = $('screen'); box.innerHTML = '';
      const items = Chat.screen.map((id) => Chat.byId.get(id)).filter(Boolean);
      let focus = -1;
      items.forEach((m, i) => { if (m.from !== 'me' && !Pretty.isCaptionOnly(m) && ((m.kind === 'text' ? m.text : m.caption) || m.kind === 'photo')) focus = i; });
      let info = null;
      const lastBot = [...items].reverse().find((m) => m.from !== 'me');
      const curRun = lastBot && lastBot.run;
      let title = '';
      items.forEach((m, i) => {
        let node;
        if (i > focus && info && m.from !== 'me' && Pretty.isCaptionOnly(m) && m.blob) {
          // Âm thanh vừa tạo cho màn hiện tại: đặt ngay trong màn, trước các nút
          const a = this.audioCard(m); const at = info.el.querySelector('.choices,.segs,.pacts,.pgrid,.pnav');
          if (at) at.before(a); else info.el.appendChild(a);
          if (this.autoplay === m.id) { this.autoplay = null; const pb = a.querySelector('.pb'); setTimeout(() => pb && pb.click(), 120); }
          return;
        }
        if (m.from === 'me') node = this.meChip(m);
        else if (i === focus) { info = Pretty.full(m, this.context()); node = info.el; node.dataset.id = m.id; node.classList.add('focus'); if (info.title) title = info.title; }
        else if (curRun != null && m.run === curRun && !Pretty.isCaptionOnly(m)) {
          // Cùng một lượt trả lời của gia sư (vd. nội dung bài + câu tự kiểm tra): hiện đầy đủ, không thu gọn
          const f = Pretty.full(m, this.context()); node = f.el; node.dataset.id = m.id; if (f.title) title = f.title;
        }
        else if (Pretty.isCaptionOnly(m) && m.blob) node = this.audioCard(m);
        else node = this.collapsed(m);
        box.appendChild(node);
      });
      if (this.error && !Chat.awaiting) box.appendChild(this.errorCard(this.error));
      if (info && !Chat.awaiting) {
        const rl = document.createElement('button'); rl.className = 'repline'; rl.textContent = '🚩 Báo cáo nội dung AI không phù hợp';
        rl.onclick = () => Report.open('lesson'); box.appendChild(rl);
      }
      if (Chat.awaiting) {
        const sk = document.createElement('div'); sk.className = 'thinking';
        sk.innerHTML = `<div class="orb"><i></i><i></i><i></i></div><b>${esc($('status').textContent || 'Gia sư đang chuẩn bị…')}</b><span class="muted">${esc(TIPS[Math.floor(Date.now() / 7000) % TIPS.length])}</span>`;
        box.appendChild(sk);
      }
      $('empty').hidden = !!(items.length || Chat.awaiting || this.error);
      if (UI.view === 'lesson') {
        $('viewTitle').textContent = title || (this.error ? (this.error.info ? 'Bài học' : 'Chưa làm được') : 'Bài học');
        const pr = $('topProg'); pr.hidden = !(info && info.prog);
        if (info && info.prog) pr.firstElementChild.style.width = Math.round(info.prog.cur / Math.max(1, info.prog.total) * 100) + '%';
      }
      this.wants = !!(info && info.wantsInput) || (!info && !Chat.awaiting && items.length > 0);
      this.quiet = !!(info && (info.menu || info.choices));
      Answer.sync();
      const target = focusId != null ? box.querySelector(`[data-id="${CSS.escape(String(focusId))}"]`) : null;
      const errEl = box.querySelector('.perr');
      const goal = errEl || (info && info.el) || target;
      if (Chat.awaiting && !focusId) requestAnimationFrame(() => { const v = $('vLesson'); v.scrollTo({ top: v.scrollHeight, behavior: 'smooth' }); });
      else if (goal) requestAnimationFrame(() => { const v = $('vLesson'); v.scrollTo({ top: Math.max(0, goal.offsetTop - 8), behavior: 'smooth' }); });
    },
    replace(m) { this.render(m.id); },
    error: null,
    infoCard(err) {
      // Bước hiện tại không nhận câu trả lời gõ/nói: giải thích và chỉ đường
      const focus = document.querySelector('#screen .pscreen.focus');
      const speak = focus && focus.dataset.theme === 'pink';
      const d = document.createElement('div'); d.className = 'perr info';
      d.innerHTML = `<div class="pe-ico">💡</div><b>Gia sư không chấm câu trả lời ở bước này</b>
        <p>${speak && !err.voice ? 'Bài nói được chấm bằng giọng: bấm ✍️ rồi giữ nút 🎙️ để ghi âm câu trả lời.' : 'Hãy chọn một nút trong bài. Muốn trò chuyện tự do bằng tiếng Anh, mở Chat với gia sư hoặc Hội thoại Live.'}</p>
        <div class="pe-act"><button class="pbtn primary pe-chat"><span class="bi">💬</span><span>Chat với gia sư</span></button><button class="pbtn pe-live"><span class="bi">🎙️</span><span class="bl">Hội thoại Live</span></button></div>`;
      d.querySelector('.pe-chat').onclick = () => { this.error = null; Chat.tile('menu:chat'); };
      d.querySelector('.pe-live').onclick = () => { this.error = null; WebApp.open('/webapp/voice', 'Hội thoại Live'); };
      return d;
    },
    errorCard(err) {
      if (err.info) return this.infoCard(err);
      const t = String(err.text || '').replace(/(AIza[0-9A-Za-z_\-]{8,}|AQ\.[0-9A-Za-z_\-.]{8,})/g, '[API key]').replace(/([?&]key=)[^&\s"']+/g, '$1[API key]');
      let why = 'Gia sư gặp lỗi khi xử lý. Bấm Thử lại; nếu vẫn lỗi, hãy chụp màn hình này gửi người phát triển.';
      let key = false;
      if (/429|quota|RESOURCE_EXHAUSTED|rate.?limit|hết lượt/i.test(t)) why = 'API key đã hết lượt miễn phí. Nếu vừa dùng liên tục: đợi khoảng 1 phút rồi thử lại. Nếu đã dùng nhiều trong ngày: lượt được làm mới vào khoảng 14–15 giờ (giờ Việt Nam). Thêm key chỉ có tác dụng khi key đó được tạo ở một dự án (project) khác.';
      else if (/quá tải|overloaded|503|UNAVAILABLE|high demand/i.test(t)) why = 'Máy chủ Gemini đang quá tải (lỗi phía Google, không phải do key). App đã tự chuyển sang model khác nhưng vẫn chưa được, đợi 1–2 phút rồi bấm Thử lại.';
      else if (/api.?key|API_KEY|401|403|PERMISSION|not valid|invalid.*key|chưa có key|thiếu key/i.test(t)) { why = 'Gemini API key chưa đúng hoặc chưa được nhập.'; key = true; }
      else if (/fetch|network|mạng|timed? ?out|timeout|ECONN|offline|connection/i.test(t)) why = 'Không kết nối được tới Google. Kiểm tra Internet rồi thử lại.';
      else if (/không tìm được|no unique|unique|empty|rỗng|json|parse|trùng/i.test(t)) why = 'Gemini trả về nội dung chưa dùng được (có thể trùng bài cũ). Bấm Thử lại để tạo bài khác.';
      const d = document.createElement('div'); d.className = 'perr';
      d.innerHTML = `<div class="pe-ico">😕</div><b>Chưa làm được việc này</b><p>${esc(why)}</p><details><summary>Chi tiết lỗi</summary><code>${esc(t.slice(0, 400))}</code></details>
        <div class="pe-act"><button class="pbtn primary pe-retry"><span class="bi">↻</span><span>Thử lại</span></button>${key ? '<button class="pbtn pe-key"><span class="bi">🔑</span><span class="bl">Nhập API key</span></button><button class="pbtn pe-how"><span class="bi">📖</span><span class="bl">Cách lấy key</span></button>' : ''}</div>`;
      d.querySelector('.pe-retry').onclick = () => { this.error = null; Chat.retry(err.last); };
      const k = d.querySelector('.pe-key'); if (k) k.onclick = () => WebApp.open('/webapp/api-key', '🔑 Gemini API Key');
      const h = d.querySelector('.pe-how'); if (h) h.onclick = () => openGuide('key');
      return d;
    },
  };

  // Ô trả lời: không có thanh chat cố định. Tự mở khi bài cần bạn viết/nói; còn lại là nút nổi.
  const Answer = {
    open: false,
    sync() {
      const inLesson = UI.view === 'lesson';
      const show = inLesson && (this.open || Lesson.wants) && !Chat.awaiting;
      $('composer').hidden = !show;
      $('fab').hidden = !inLesson || show || Chat.awaiting || Lesson.quiet;
      document.body.classList.toggle('answering', show);
      const f = document.querySelector('#screen .pscreen.focus');
      const speak = !!(f && f.dataset.theme === 'pink');
      $('ansLabel').textContent = Lesson.wants ? (speak ? 'Đến lượt bạn nói: giữ 🎙️ để ghi âm câu trả lời' : 'Đến lượt bạn: viết hoặc giữ 🎙️ để nói') : 'Trả lời gia sư, hoặc gõ lệnh như /quiz';
      $('composer').classList.toggle('speak', speak && Lesson.wants);
    },
    show() { this.open = true; this.sync(); setTimeout(() => $('input').focus(), 50); },
    hide() { this.open = false; Lesson.wants = false; $('input').blur(); this.sync(); },
  };

  // ----------------------------------------------------------------- home view
  // Số liệu thật từ CSDL trên máy (Server.call('dashboard') + Server.call('insights')), giữ bản gần nhất cho các màn khác.
  const Data = {
    dash: null, ins: null,
    async load() {
      if (!Server.ready) return this;
      const [d, i] = await Promise.all([Server.call('dashboard').then((r) => r.result).catch(() => null), Server.call('insights').then((r) => r.result).catch(() => null)]);
      if (d) this.dash = d; if (i) this.ins = i;
      return this;
    },
  };
  const nf = (n) => (Number(n) || 0).toLocaleString('vi-VN');
  const firstLetter = (s) => (String(s || 'B').trim()[0] || 'B').toUpperCase();

  const Home = {
    async refresh() {
      const name = appKeys().first_name || 'bạn';
      const h = new Date().getHours();
      $('hello').textContent = `${h < 11 ? 'Chào buổi sáng' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'}, ${name}`;
      $('avatarInitial').textContent = firstLetter(name);
      $('today').textContent = new Date().toLocaleDateString('vi-VN', { weekday: 'long', day: 'numeric', month: 'long' });
      this.renderInbox(); this.renderResume(); this.renderRecent();
      $('keyWarn').hidden = appKeys().gemini.length > 0;
      if (!Server.ready) return;
      try {
        await Data.load();
        const d = Data.dash; if (!d) return;
        const lvl = d.level || 'A1', tgt = d.target_level || 'B1';
        $('levelBadge').textContent = `${lvl} → ${tgt}`;
        $('stLevel').textContent = lvl;
        $('stStreak').textContent = d.streak || 0;
        const v6 = d.v6 || {};
        $('stWords').textContent = nf((d.vocab_count || 0) + (v6.started || 0));
        const due = ((d.due && d.due.total) || 0) + (v6.due || 0);
        $('stDue').textContent = nf(due);
        const quota = v6.quota || v6.goal || 20; const learned = v6.learned_today || 0;
        $('v6Sub').textContent = `Ngày ${v6.plan_day || 1}/300 · hôm nay ${learned}/${quota} từ mới` + (v6.due ? ` · ${v6.due} từ cần ôn` : '');
        $('v6Bar').style.width = Math.min(100, Math.round(learned / Math.max(1, quota) * 100)) + '%';
        const rv = (d.due && d.due.total) || 0;
        $('ctaReview').hidden = !rv; $('reviewTitle').textContent = `Ôn tập ngay · ${rv} mục đến hạn`;
        this.renderPlan(d, Data.ins);
      } catch (e) { console.warn('dashboard', e); }
    },
    // Kế hoạch hôm nay = 3 việc có trạng thái thật: bài học hôm nay (lesson_history), từ mới 6000 từ (quota), ôn tập đến hạn.
    renderPlan(d, ins) {
      $('planTitle').textContent = `Mục tiêu: ${d.goal || 'Giao tiếp tiếng Anh'}`;
      const v6 = d.v6 || {};
      const quota = v6.quota || v6.goal || 20, learned = v6.learned_today || 0;
      const dueAll = ((d.due && d.due.total) || 0) + (v6.due || 0);
      const tl = ins && ins.today_lesson;
      const items = [
        ['pLesson', tl && tl.status === 'completed', tl ? (tl.status === 'completed' ? `Đã hoàn thành · ${tl.title || ''}` : `Đang học · ${tl.title || 'bài hôm nay'}`) : 'Chưa học hôm nay', tl && tl.status !== 'completed' ? 50 : 0],
        ['pWords', learned >= quota, `${learned}/${quota} từ mới hôm nay`, Math.round(learned / Math.max(1, quota) * 100)],
        ['pReview', dueAll === 0, dueAll ? `${nf(dueAll)} mục đang đến hạn` : 'Không còn mục nào đến hạn', 0],
      ];
      let done = 0;
      for (const [id, ok, sub, part] of items) {
        const li = $(id); li.classList.toggle('done', !!ok); li.classList.toggle('part', !ok && part > 0); li.style.setProperty('--p', Math.min(99, part) + '%');
        $(id + 'Sub').textContent = sub; if (ok) done++;
      }
      $('planDone').textContent = done; $('planTotal').textContent = items.length;
      $('planArc').setAttribute('stroke-dasharray', `${Math.round(done / items.length * 100)} 100`);
      $('planRing').setAttribute('aria-label', `Đã hoàn thành ${done} trên ${items.length} việc hôm nay`);
      $('ctaToday').querySelector('span').textContent = done === items.length ? 'HỌC THÊM' : (tl && tl.status !== 'completed' ? 'TIẾP TỤC HỌC' : 'BẮT ĐẦU HỌC');
    },
    renderRecent() {
      const list = $('recentList'); list.innerHTML = '';
      const items = Library.items({ limit: 3 });
      $('recentHead').hidden = !items.length;
      for (const it of items) list.appendChild(Library.row(it));
    },
    renderInbox() {
      const box = $('inbox');
      const items = Chat.unseen.map((id) => Chat.byId.get(id)).filter(Boolean).slice(-3).reverse();
      $('lessonDot').hidden = !Chat.unseen.length;
      if (!items.length) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="inbox"><h4>🔔 Gia sư vừa gửi cho bạn</h4></div>';
      for (const m of items) {
        const it = document.createElement('div'); it.className = 'it';
        const T = niceTitle(m);
        it.innerHTML = `<span>${esc((T.emo ? T.emo + ' ' : '') + T.title)}</span><small class="muted">${esc(timeOf(m.date))}</small>`;
        it.onclick = () => Chat.openMessage(m.id);
        box.firstChild.appendChild(it);
      }
    },
    renderResume() {
      const cards = Chat.screen.map((id) => Chat.byId.get(id)).filter((m) => m && m.from !== 'me');
      const head = cards.find((m) => m.kind === 'text') || cards[0];
      const t = head ? niceTitle(head) : null;
      for (const [btn, sub] of [['ctaResume', 'resumeSub'], ['learnResume', 'learnResumeSub']]) {
        $(btn).hidden = !head;
        if (t) $(sub).textContent = (t.emo ? t.emo + ' ' : '') + t.title;
      }
    },
  };

  // -------------------------------------------------------------- hubs
  const Hubs = {
    async refreshLearn() {
      Home.renderResume();
      const n = Library.items({ limit: 9999 }).length;
      $('libCountSub').textContent = n ? `${nf(n)} màn học đã lưu · tìm, lọc theo kỹ năng và ngày` : 'Mọi màn học đã qua sẽ được lưu ở đây để học lại';
      if (!Server.ready) return;
      await Data.load(); const d = Data.dash; if (!d) return;
      const v6 = d.v6 || {}; const quota = v6.quota || v6.goal || 20; const learned = v6.learned_today || 0;
      $('lv6Day').textContent = v6.plan_day || 1; $('lv6New').textContent = `${learned}/${quota}`; $('lv6Due').textContent = nf(v6.due || 0);
      $('lv6Bar').style.width = Math.min(100, Math.round((v6.plan_day || 1) / 300 * 100)) + '%';
      const lvl = String(d.level || '').slice(0, 2);
      document.querySelectorAll('#vLearn .levels span').forEach((s) => s.classList.toggle('on', s.textContent === lvl));
    },
  };

  // -------------------------------------------------------------- progress view (dữ liệu thật, không tự chế điểm)
  const SKILLS = [['speaking', 'Nói', 'i-mic', '--k-speak'], ['listening', 'Nghe', 'i-headphones', '--k-listen'], ['grammar', 'Ngữ pháp', 'i-grammar', '--k-grammar'],
    ['vocabulary', 'Từ vựng', 'i-brain', '--k-vocab'], ['writing', 'Viết', 'i-pen', '--k-write']];
  const ACT_LABEL = { lessons: 'Bài học', vocabulary: 'Lượt ôn từ vựng', grammar: 'Lượt ôn ngữ pháp', listening: 'Bài nghe hoàn thành', speaking: 'Lượt nói được chấm', writing: 'Bài viết được chấm', mistakes: 'Lỗi mới ghi nhận' };
  const SKILL_VI = { grammar: 'Ngữ pháp', grammar_accuracy: 'Ngữ pháp', vocabulary: 'Từ vựng', pronunciation: 'Phát âm', listening: 'Nghe', speaking: 'Nói', fluency: 'Lưu loát', writing: 'Viết', spelling: 'Chính tả', other: 'Khác' };
  const ico = (id, cls) => `<svg class="ic${cls ? ' ' + cls : ''}"><use href="#${id}"/></svg>`;
  const Progress = {
    async render() {
      const box = $('progressBody');
      if (!Server.ready) { box.innerHTML = `<div class="empty"><div class="empty-ico">${ico('i-progress')}</div><b>Đang khởi động gia sư…</b><div class="muted">Số liệu sẽ hiện sau vài giây.</div></div>`; setTimeout(() => { if (UI.view === 'progress') this.render(); }, 1500); return; }
      await Data.load();
      const d = Data.dash || {}; const ins = Data.ins || {}; const v6 = d.v6 || {};
      const due = ((d.due && d.due.total) || 0) + (v6.due || 0);
      const words = (d.vocab_count || 0) + (v6.started || 0);
      // A. Tổng quan: khối nổi bật với 3 chỉ số chính + trình độ → mục tiêu; các chỉ số phụ ở thẻ dưới
      let html = `<section class="pg-card pg-hero"><h3>${ico('i-trend')}Tổng quan</h3>
        <div class="pg-kpi">
          <div><b>${nf(d.streak)}</b><span>ngày học liên tiếp</span></div>
          <div><b>${nf(words)}</b><span>từ vựng đã học</span></div>
          <div><b>${nf(due)}</b><span>mục cần ôn</span></div>
        </div>
        <div class="lvl-line"><span class="muted small">Trình độ</span><span class="lv">${esc(d.level || 'A1')}</span><span class="arrow"></span><span class="muted small">Mục tiêu</span><span class="lv">${esc(d.target_level || 'B1')}</span></div>
      </section>
      <section class="pg-card"><div class="pg-grid">
          <div><b>${nf(d.sessions)}</b><span>buổi học</span></div>
          <div><b>${nf(ins.week && ins.week.active_days)}</b><span>ngày học / 7 ngày</span></div>
          <div><b>${nf(d.mistakes)}</b><span>lỗi AI ghi nhớ</span></div>
        </div></section>`;
      // B. Năng lực theo kỹ năng (thang 0–10 của gia sư)
      const scored = SKILLS.filter(([k]) => Number(d[k]) > 0);
      let skHtml = `<section class="pg-card"><h3>${ico('i-target')}Năng lực theo kỹ năng</h3>`;
      if (scored.length) {
        skHtml += SKILLS.map(([k, label, ic, kv]) => { const v = Math.max(0, Math.min(10, Number(d[k]) || 0)); return `<div class="skbar" style="--k:var(${kv})"><span class="nm">${ico(ic)}${label}</span><span class="tr"><i style="width:${v * 10}%"></i></span><span class="vl">${v ? v.toFixed(1) : '–'}</span></div>`; }).join('');
        skHtml += `<p class="pg-note">Điểm trên thang 10 do gia sư chấm sau các bài nói, nghe, viết, quiz. Kỹ năng có dấu – chưa có bài nào được chấm.</p>`;
      } else skHtml += `<div class="pg-empty">${ico('i-info')}<span>Chưa có điểm kỹ năng. Làm một bài Luyện nói, Luyện nghe hoặc Luyện viết để gia sư bắt đầu đánh giá.</span></div>`;
      skHtml += `</section>`;
      // C. Báo cáo tuần (đếm hoạt động thật: 7 ngày qua so với 7 ngày trước đó)
      const acts = (ins.week && ins.week.activity) || {};
      const rows = Object.entries(ACT_LABEL).filter(([k]) => acts[k] && (acts[k].this || acts[k].last));
      html += `<section class="pg-card"><h3>${ico('i-calendar')}7 ngày qua</h3>`;
      if (rows.length) {
        html += rows.map(([k, label]) => { const a = acts[k]; const diff = a.this - a.last; const bad = k === 'mistakes'; const cls = !diff ? '' : ((diff > 0) !== bad ? 'up' : 'down');
          return `<div class="wk-row"><span class="nm">${label}</span><b>${nf(a.this)}</b><span class="delta ${cls}" title="So với 7 ngày trước">${diff > 0 ? '+' : ''}${diff || '='}</span></div>`; }).join('');
        const up = rows.filter(([k]) => k !== 'mistakes' && acts[k].this > acts[k].last).map(([k]) => ACT_LABEL[k].toLowerCase());
        const low = SKILLS.filter(([k]) => Number(d[k]) > 0).sort((a, b) => d[a[0]] - d[b[0]])[0];
        html += `<p class="pg-note">${up.length ? `Tăng so với tuần trước: ${esc(up.join(', '))}. ` : ''}${low ? `Kỹ năng điểm thấp nhất: <b>${low[1]}</b> – nên ưu tiên tuần tới.` : ''}</p>`;
      } else html += `<div class="pg-empty">${ico('i-info')}<span>Chưa có hoạt động được ghi nhận trong 14 ngày qua (bài học hôm nay, ôn từ vựng/ngữ pháp, bài nghe, lượt nói, bài viết).</span></div>`;
      html += `<div class="pg-acts"><button class="btn" data-cmd="/tuan">${ico('i-calendar', 'sm')}Báo cáo tuần chi tiết</button><button class="btn" data-tile="menu:progress">${ico('i-progress', 'sm')}Tiến độ của gia sư</button></div></section>`;
      html += skHtml;
      // D. Tiến độ 6000 từ
      let v6Html = '';
      if (!v6.error) {
        const quota = v6.quota || v6.goal || 20;
        v6Html = `<section class="pg-card"><h3>${ico('i-map')}Lộ trình 6000 từ</h3>
          <div class="pg-grid"><div><b>${nf(v6.plan_day || 1)}</b><span>ngày / 300</span></div><div><b>${nf(v6.started)}</b><span>từ đã bắt đầu</span></div><div><b>${nf(v6.learned_today)}/${nf(quota)}</b><span>từ mới hôm nay</span></div></div>
          <div class="pg-acts"><button class="btn btn-soft" data-webapp="/webapp/tu6000/#/analytics">Thống kê chuyên sâu 6000 từ</button></div></section>`;
      }
      // E. Điểm yếu (chỉ hiện khi thật sự có dữ liệu)
      const wk = ins.weak || {};
      const parts = [];
      if ((wk.patterns || []).length) parts.push(`<h4 class="eyebrow" style="margin:4px 0 2px">Lỗi hay lặp lại</h4>` + wk.patterns.map((p) => `<div class="weak-item"><b>${esc(p.label)}</b><span class="tagx">${esc(SKILL_VI[p.skill] || SKILL_VI[p.error_type] || p.skill || '')}</span><span class="tagx">${nf(p.occurrences)} lần</span>${p.example_wrong ? `<span class="ex"><s>${esc(p.example_wrong)}</s> → <ins>${esc(p.example_correct || '')}</ins></span>` : ''}</div>`).join(''));
      if ((wk.vocab || []).length) parts.push(`<h4 class="eyebrow" style="margin:12px 0 2px">Từ hay quên</h4>` + wk.vocab.map((v) => `<div class="weak-item"><b>${esc(v.word)}</b> <span class="wv">${esc(v.meaning || '')}</span><span class="tagx">sai ${nf(v.wrong)} · đúng ${nf(v.correct)}</span></div>`).join(''));
      if ((wk.grammar || []).length) parts.push(`<h4 class="eyebrow" style="margin:12px 0 2px">Ngữ pháp thường sai</h4>` + wk.grammar.map((g) => `<div class="weak-item"><b>${esc(g.title)}</b><span class="tagx">sai ${nf(g.wrong)} · đúng ${nf(g.correct)}</span></div>`).join(''));
      if (!(wk.patterns || []).length && (wk.mistake_categories || []).length) parts.push(`<h4 class="eyebrow" style="margin:12px 0 2px">Nhóm lỗi đã ghi nhận</h4>` + wk.mistake_categories.map((m) => `<div class="weak-item"><b>${esc(SKILL_VI[m.category] || m.category)}</b><span class="tagx">${nf(m.n)} lỗi</span></div>`).join(''));
      html += `<section class="pg-card"><h3>${ico('i-alert')}Điểm cần cải thiện</h3>${parts.length ? parts.join('') + `<div class="pg-acts"><button class="btn btn-primary" data-cmd="/ontap">${ico('i-review', 'sm')}Ôn lỗi và từ đến hạn</button></div>` : `<div class="pg-empty">${ico('i-check')}<span>Chưa có điểm yếu nào được ghi nhận. Gia sư sẽ ghi lại khi bạn làm bài nói, viết, quiz và ôn từ.</span></div>`}</section>`;
      html += v6Html;
      box.innerHTML = html;
    },
  };

  // -------------------------------------------------------------- library view
  const CHIPS = [
    ['all', 'Tất cả', null], ['v6', '🗺️ 6000 từ', /#tu6000|6000 tu|tu vung hom nay|mindmap/], ['vocab', '🧠 Từ vựng', /tu vung|tu moi|vocabulary/],
    ['grammar', '📖 Ngữ pháp', /ngu phap|grammar/], ['listen', '🎧 Nghe', /\bnghe\b|listening/], ['speak', '🎤 Nói', /speaking|luyen noi|phat am/],
    ['write', '✍️ Viết', /bai viet|luyen viet|writing/], ['review', '🔁 Ôn tập', /on tap|review/], ['quiz', '📝 Quiz', /quiz/], ['lesson', '📚 Bài học', /hoc hom nay|bai hoc/],
  ];
  const DAYS = [['all', 'Mọi lúc', 0], ['today', 'Hôm nay', 1], ['7', '7 ngày', 7], ['30', '30 ngày', 30]];
  const Library = {
    chip: 'all', days: 'all',
    setup() {
      const box = $('libChips');
      box.innerHTML = CHIPS.map(([k, label]) => `<button data-k="${k}" class="${k === 'all' ? 'on' : ''}" aria-pressed="${k === 'all'}">${esc(label)}</button>`).join('');
      box.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; this.chip = b.dataset.k; box.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); this.render(); };
      const dbox = $('libDays');
      dbox.innerHTML = DAYS.map(([k, label]) => `<button data-k="${k}" class="${k === 'all' ? 'on' : ''}" aria-pressed="${k === 'all'}">${esc(label)}</button>`).join('');
      dbox.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; this.days = b.dataset.k; dbox.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); }); this.render(); };
      let t = null; $('libSearch').oninput = () => { clearTimeout(t); t = setTimeout(() => this.render(), 160); };
    },
    /** Các bài đã lưu (mới nhất trước), lọc theo chữ / kỹ năng / số ngày. */
    items({ q = '', chip = 'all', days = 'all', limit = 300 } = {}) {
      const rx = (CHIPS.find((c) => c[0] === chip) || [])[2];
      const nDays = (DAYS.find((d) => d[0] === days) || [])[2] || 0;
      const since = nDays ? (new Date().setHours(0, 0, 0, 0) - (nDays - 1) * 86400000) / 1000 : 0;
      const out = [];
      for (let i = Chat.msgs.length - 1; i >= 0 && out.length < limit; i--) {
        const m = Chat.msgs[i];
        if (m.from === 'me' || isMainMenu(m)) continue;
        if (since && (m.date || 0) < since) continue;
        const plain = plainText(m); const f = fold(plain);
        if (!m.blob && plain.trim().length < 30) continue;
        if (rx && !rx.test(f)) continue;
        if (q && !f.includes(q)) continue;
        out.push({ m, plain, f });
      }
      return out;
    },
    row({ m, plain, f }, q = '') {
      const cat = CHIPS.slice(1).find((c) => c[2].test(f));
      const T = niceTitle(m);
      const icon = T.emo || { audio: '🎧', voice: '🔊', photo: '🖼️', document: '📎' }[m.kind] || (cat ? cat[1].split(' ')[0] : '📄');
      const lines = plain.split('\n').filter((x) => x.trim() && !/^[━─═—_=\-]{4,}$|^(#\S+\s*)+$/.test(x.trim())).map((x) => x.replace(/^(?:\p{Extended_Pictographic}️?\s*)+/u, '').trim());
      let snip = lines.slice(1).join(' · ').slice(0, 220);
      if (q) { const at = fold(snip).indexOf(q); snip = esc(snip).replace(new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'i'), '<mark>$1</mark>'); if (at < 0) snip = esc(lines.slice(1).join(' · ').slice(0, 220)); }
      else snip = esc(snip);
      const el = document.createElement('div'); el.className = 'li'; el.setAttribute('role', 'button'); el.tabIndex = 0;
      el.innerHTML = `<div class="ic-b" aria-hidden="true">${icon}</div><div class="tx"><b>${esc(T.title)}</b><span>${snip}</span><small>${esc(dayShort(m.date))} · ${esc(timeOf(m.date))}</small></div>`;
      el.onclick = () => Chat.openMessage(m.id);
      el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click(); } };
      return el;
    },
    render() {
      const q = fold($('libSearch').value.trim());
      const list = $('libList'); list.innerHTML = '';
      const items = this.items({ q, chip: this.chip, days: this.days });
      let lastDay = '';
      for (const it of items) {
        const d = dayOf(it.m.date); if (d !== lastDay) { const h = document.createElement('div'); h.className = 'day'; h.textContent = d; list.appendChild(h); lastDay = d; }
        list.appendChild(this.row(it, q));
      }
      if (!items.length) list.innerHTML = `<div class="empty"><div class="empty-ico"><svg class="ic"><use href="#i-archive"/></svg></div><b>${Chat.msgs.length ? 'Chưa có bài phù hợp' : 'Kho bài đang trống'}</b><div class="muted">${Chat.msgs.length ? 'Thử bỏ bớt bộ lọc hoặc tìm bằng từ khác.' : 'Mọi bài gia sư gửi đều được lưu ở đây để học lại.'}</div></div>`;
    },
  };

  // ------------------------------------------------------------------ views
  // 5 khu vực trên thanh tab + 3 màn con. Màn con nhớ tab đã mở nó (nút ← và nút Back Android quay về đó).
  const TITLES = { home: 'English AI Tutor', learn: 'Học tập', tutor: 'Gia sư AI', progress: 'Tiến độ', settings: 'Cá nhân',
    lesson: 'Bài học', library: 'Kho bài đã học', guide: 'Hướng dẫn sử dụng' };
  const VIEW_IDS = { home: 'vHome', learn: 'vLearn', tutor: 'vTutor', progress: 'vProgress', settings: 'vSettings', lesson: 'vLesson', library: 'vLibrary', guide: 'vGuide' };
  const ROOTS = ['home', 'learn', 'tutor', 'progress', 'settings'];
  const SUB_OF = { lesson: 'learn', library: 'learn', guide: 'settings' };
  const UI = {
    view: 'home', backTo: 'home',
    isRoot(v) { return ROOTS.includes(v); },
    show(view) {
      if (!VIEW_IDS[view]) view = 'home';
      if (!this.isRoot(view) && this.isRoot(this.view)) this.backTo = this.view;
      if (this.isRoot(view)) this.backTo = view;
      const changed = this.view !== view;
      this.view = view;
      for (const [v, id] of Object.entries(VIEW_IDS)) $(id).hidden = v !== view;
      const tab = this.isRoot(view) ? view : (this.backTo || SUB_OF[view]);
      document.querySelectorAll('#tabbar button').forEach((b) => { const on = b.dataset.view === tab; b.classList.toggle('on', on); if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
      $('btnBack').hidden = this.isRoot(view);
      $('appLogo').hidden = view !== 'home';
      $('btnProfile').hidden = view !== 'home';
      $('viewTitle').textContent = TITLES[view];
      if (changed) { const el = $(VIEW_IDS[view]); if (view !== 'lesson') el.scrollTop = 0; }
      if (view === 'home') Home.refresh();
      if (view === 'learn') Hubs.refreshLearn();
      if (view === 'progress') Progress.render();
      if (view === 'lesson') { Chat.unseen = Chat.unseen.filter((id) => !Chat.screen.includes(id)); Chat.save(); $('lessonDot').hidden = !Chat.unseen.length; Lesson.render(); }
      if (view !== 'lesson') $('topProg').hidden = true;
      Answer.sync();
      if (view === 'library') Library.render();
      if (view === 'settings') renderSettings();
      if (view === 'guide') renderGuide();
      if (ads() && ads().onView) ads().onView(view);
    },
    back() { if (this.isRoot(this.view)) { if (this.view !== 'home') this.show('home'); return; } this.show(this.backTo || SUB_OF[this.view] || 'home'); },
    status(t) { $('status').textContent = t || ''; },
    flash(t) { const s = $('status'); s.textContent = t; s.classList.add('flash'); clearTimeout(this._ft); this._ft = setTimeout(() => { if (s.textContent === t) s.textContent = Chat.awaiting ? 'Gia sư đang soạn bài…' : ''; s.classList.remove('flash'); }, 2800); },
  };
  const dayShort = (d) => new Date((d || Date.now() / 1000) * 1000).toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });

  function zoom(src) { const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = `<img src="${src}">`; z.onclick = () => z.remove(); document.body.appendChild(z); }
  function openExternal(url) { if (ads() && ads().noteExternal) ads().noteExternal(); try { window.open(url, '_blank'); } catch (_) { location.href = url; } }

  // ------------------------------------------------------------------ guide
  let guideSection = null;
  function openGuide(section) { guideSection = section || null; if (WebApp.isOpen()) WebApp.close(); UI.show('guide'); }
  window.AppGuide = (section) => openGuide(section);
  async function copyText(t) {
    try { await navigator.clipboard.writeText(t); toast('Đã chép: ' + t); return; } catch (_) {}
    const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select();
    try { document.execCommand('copy'); toast('Đã chép: ' + t); } catch (_) { toast(t); } a.remove();
  }
  function guideAct(act) {
    const [kind, ...rest] = act.split(':'); const arg = rest.join(':');
    if (kind === 'url') openExternal(arg);
    else if (kind === 'copy') copyText(arg);
    else if (kind === 'keys') WebApp.open('/webapp/api-key', '🔑 Gemini API Key');
    else if (kind === 'tile') Chat.tile(arg);
    else if (kind === 'cmd') Chat.command(arg);
    else if (kind === 'webapp') WebApp.open(arg);
    else if (kind === 'settings') UI.show('settings');
  }
  function renderGuide() {
    const open = guideSection; guideSection = null;
    Guide.render($('guideBody'), { open, keyCount: () => appKeys().gemini.length, act: guideAct });
    if (!open) $('vGuide').scrollTop = 0;
  }

  function setupNav() {
    $('tabbar').onclick = (e) => { const b = e.target.closest('button'); if (b) UI.show(b.dataset.view); };
    $('btnBack').onclick = () => UI.back();
    $('btnProfile').onclick = () => UI.show('settings');
    $('emptyHome').onclick = () => UI.show('home');
    // Một bộ event delegation cho mọi màn (Trang chủ, Học tập, Gia sư AI, Tiến độ, Cá nhân…).
    // Nội dung bài học (#screen) do pretty.js vẽ, có handler riêng nên bỏ qua.
    $('views').addEventListener('click', (e) => {
      const el = e.target.closest('[data-tile],[data-cmd],[data-webapp],[data-guide],[data-view]'); if (!el || el.closest('#screen')) return;
      if (el.dataset.guide !== undefined) { openGuide(el.dataset.guide || null); return; }
      if (el.dataset.tile) Chat.tile(el.dataset.tile);
      else if (el.dataset.cmd) Chat.command(el.dataset.cmd);
      else if (el.dataset.webapp) { (async () => { if (ads()) await ads().beforeAction('nav'); WebApp.open(el.dataset.webapp, ((el.querySelector('.rt b, .t-tx b, b, span') || el).textContent || '').trim()); })(); }
      else if (el.dataset.view) UI.show(el.dataset.view);
    });
    $('keyWarn').onclick = () => openGuide('key');
    // Thanh nhảy mục (Học tập, Cá nhân): chạm → cuộn tới nhóm; khi cuộn → sáng nút của nhóm đang xem
    $('views').addEventListener('click', (e) => {
      const b = e.target.closest('[data-jump]'); if (!b) return;
      const el = document.getElementById(b.dataset.jump); if (!el) return;
      const v = b.closest('.view'); v._jumpLock = Date.now() + 900;
      b.parentElement.querySelectorAll('[data-jump]').forEach((x) => x.classList.toggle('on', x === b));
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    for (const id of ['vLearn', 'vSettings']) {
      const v = $(id); let raf = 0;
      v.addEventListener('scroll', () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => syncJump(v)); }, { passive: true });
    }
  }
  function syncJump(view) {
    if (view._jumpLock && Date.now() < view._jumpLock) return;
    const btns = [...view.querySelectorAll('.jump [data-jump]')]; if (!btns.length) return;
    const top = view.getBoundingClientRect().top + 90;
    let cur = null;
    for (const b of btns) { const el = document.getElementById(b.dataset.jump); if (el && el.getBoundingClientRect().top <= top) cur = b; }
    if (view.scrollTop + view.clientHeight >= view.scrollHeight - 4) cur = btns[btns.length - 1];
    btns.forEach((b) => b.classList.toggle('on', b === cur));
  }
  window.AppNav = { show: (v) => UI.show(v), back: () => UI.back(), get view() { return UI.view; } };

  // -------------------------------------------------------------- composer
  function setupComposer() {
    const input = $('input');
    const sync = () => { const has = input.value.trim().length > 0; $('btnSend').hidden = !has; $('btnMic').hidden = has; input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px'; };
    input.oninput = sync;
    input.addEventListener('focus', () => { document.body.classList.add('typing'); if (ads()) ads().block('typing', true); });
    input.addEventListener('blur', () => setTimeout(() => { document.body.classList.remove('typing'); if (ads()) ads().block('typing', false); }, 250));
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !isNative) { e.preventDefault(); send(); } };
    const send = () => { const v = input.value; if (!v.trim()) return; input.value = ''; sync(); input.blur(); Answer.open = false; Chat.sendText(v); };
    $('fab').onclick = () => Answer.show();
    $('ansClose').onclick = () => Answer.hide();
    $('btnSend').onclick = send;
    Recorder.setup();
  }

  // -------------------------------------------------------------- recorder
  async function toWav16k(blob) {
    const buf = await blob.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = new AC();
    let audio;
    try { audio = await ctx.decodeAudioData(buf.slice(0)); } finally { try { ctx.close(); } catch (_) {} }
    const rate = 16000; const len = Math.max(1, Math.ceil(audio.duration * rate));
    const off = new OfflineAudioContext(1, len, rate);
    const src = off.createBufferSource(); src.buffer = audio; src.connect(off.destination); src.start();
    const out = await off.startRendering();
    const ch = out.getChannelData(0);
    const ab = new ArrayBuffer(44 + ch.length * 2); const v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + ch.length * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, ch.length * 2, true);
    for (let i = 0; i < ch.length; i++) { const s = Math.max(-1, Math.min(1, ch[i])); v.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
    return { wav: new Uint8Array(ab), seconds: audio.duration };
  }
  window.__toWav16k = toWav16k;
  window.__chat = Chat;
  window.__answer = { show: () => Answer.show() };

  const Recorder = {
    rec: null, chunks: [], stream: null, t0: 0, timer: null, cancelled: false,
    setup() {
      const mic = $('btnMic');
      let holdTimer = null; let holding = false;
      mic.addEventListener('pointerdown', (e) => { e.preventDefault(); holding = false; holdTimer = setTimeout(() => { holding = true; this.start(); }, 220); });
      mic.addEventListener('pointerup', () => { clearTimeout(holdTimer); if (holding) this.stop(false); else if (this.rec) this.stop(false); else this.start(); });
      mic.addEventListener('pointerleave', () => { clearTimeout(holdTimer); });
      $('recCancel').onclick = () => this.stop(true);
      $('recSend').onclick = () => this.stop(false);
    },
    async start() {
      if (this.rec) return;
      try { this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, channelCount: 1 } }); }
      catch (e) { toast('🎙️ Cần cấp quyền micro để gửi giọng nói.'); return; }
      this.chunks = []; this.cancelled = false;
      this.rec = new MediaRecorder(this.stream);
      this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
      this.rec.onstop = () => this.finish();
      this.rec.start(250); this.t0 = Date.now();
      if (ads()) ads().block('recording', true);
      $('btnMic').classList.add('rec'); $('recBar').hidden = false;
      this.timer = setInterval(() => { const s = Math.floor((Date.now() - this.t0) / 1000); $('recTime').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; if (s >= 300) this.stop(false); }, 250);
    },
    stop(cancel) { if (!this.rec) return; this.cancelled = cancel; try { this.rec.stop(); } catch (_) { this.finish(); } },
    async finish() {
      clearInterval(this.timer); $('btnMic').classList.remove('rec'); $('recBar').hidden = true;
      if (ads()) ads().block('recording', false);
      try { this.stream.getTracks().forEach((t) => t.stop()); } catch (_) {}
      const chunks = this.chunks; const type = (this.rec && this.rec.mimeType) || 'audio/webm';
      this.rec = null;
      if (this.cancelled || !chunks.length) return;
      if (Date.now() - this.t0 < 600) { toast('Giữ nút 🎙️ lâu hơn một chút để ghi âm.'); return; }
      try { const { wav, seconds } = await toWav16k(new Blob(chunks, { type })); Chat.sendVoice(wav, seconds); }
      catch (e) { toast('Không xử lý được bản ghi âm: ' + e.message); }
    },
  };

  // ----------------------------------------------------------------- webapp
  const ROUTES = [
    [/^\/webapp\/api-key\/?$/, '/webapp/api-key.html', '🔑 Gemini API Key'],
    [/^\/webapp\/voice\/?$/, '/webapp/voice.html', '🎙️ Hội thoại AI Live'],
    [/^\/webapp\/translator\/?$/, '/webapp/translator.html', '🌐 Phiên dịch giọng nói Live'],
    [/^\/webapp\/taobai\/?$/, '/webapp/taobai.html', '🖼️ Xưởng tạo bài từng bước'],
    [/^\/webapp\/hoc-homnay\/?$/, '/webapp/hoc_homnay.html', '📚 Bài học AI'],
    [/^\/webapp\/vip(-content)?\/?$/, '/webapp/vip.html', (u) => (u.searchParams.get('teacher') === '1' || u.searchParams.get('mode') === 'teacher') ? '👩‍🏫 Gặp giáo viên' : '🎓 Luyện thi IELTS & SAT'],
    [/^\/webapp\/tu6000\/?(index\.html)?$/, '/webapp/vocab6000/index.html', '📚 Học 6000 từ'],
    [/^\/webapp\/app-settings\/?$/, '/webapp/app_settings.html', '⚙️ Cài đặt ứng dụng'],
    [/^\/webapp\/taobai\.html$/, '/webapp/taobai.html', '🖼️ Xưởng tạo bài từng bước'],
    [/^\/webapp\/hoc_homnay\.html$/, '/webapp/hoc_homnay.html', '📚 Bài học AI'],
  ];
  function mapWebAppUrl(url) {
    let u; try { u = new URL(url, location.href); } catch (_) { return { src: url, title: 'WebApp' }; }
    for (const [rx, file, title] of ROUTES) if (rx.test(u.pathname)) return { src: file + u.search + u.hash, title: typeof title === 'function' ? title(u) : title };
    return { src: u.pathname + u.search + u.hash, title: 'WebApp' };
  }
  const WebApp = {
    open(url, label) {
      const { src, title } = mapWebAppUrl(url);
      $('waTitle').textContent = title !== 'WebApp' ? title : (label || title);
      $('webapp').hidden = false;
      $('waReport').hidden = /privacy|api-key/.test(src);
      if (ads()) ads().onWebApp(true);
      // tham số chống cache phải đứng TRƯỚC #hash (vd. /webapp/tu6000/#/learn)
      const hi = src.indexOf('#'); const base = hi >= 0 ? src.slice(0, hi) : src; const hash = hi >= 0 ? src.slice(hi) : '';
      $('waFrame').src = base + (base.includes('?') ? '&' : '?') + 'v=' + BUILD + hash;
    },
    close() {
      $('webapp').hidden = true; $('waFrame').src = 'about:blank';
      if (ads()) ads().onWebApp(false);
      if (UI.view === 'home') Home.refresh();
      if (UI.view === 'learn') Hubs.refreshLearn();
      if (UI.view === 'progress') Progress.render();
      if (UI.view === 'settings') { pushKeys(); renderSettings(); }
      if (UI.view === 'guide') { pushKeys(); const st = document.querySelector('#guideBody .gstat'); if (st) { const n = appKeys().gemini.length; st.className = 'gstat ' + (n ? 'ok' : 'no'); st.innerHTML = n ? `✅ Bạn đang có <b>${n}</b> key trên máy. Gia sư đã sẵn sàng.` : '⛔ Bạn chưa nhập key nào. Làm theo các bước dưới đây (khoảng 3 phút).'; } }
      Server.call('flush').catch(() => {});
      Notify.refresh();
    },
    isOpen() { return !$('webapp').hidden; },
  };
  $('waClose').onclick = () => WebApp.close();
  $('waReload').onclick = () => { try { $('waFrame').contentWindow.location.reload(); } catch (_) {} };

  // ----------------------------------------------------- local api for iframes
  function b64ToU8(s) { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function u8ToB64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  const AUDIO_FIELDS = ['audio_data', 'audio', 'audio_b64'];
  async function normalizeAudioJson(text) {
    // The bot ran ffmpeg on the server; on device we decode webm/ogg/mp4 with WebAudio -> WAV 16 kHz.
    let data; try { data = JSON.parse(text); } catch (_) { return text; }
    if (!data || typeof data !== 'object') return text;
    let changed = false;
    for (const f of AUDIO_FIELDS) {
      const v = data[f]; if (typeof v !== 'string' || v.length < 64) continue;
      const raw = v.includes(',') && v.startsWith('data:') ? v.split(',', 2)[1] : v;
      let u8; try { u8 = b64ToU8(raw); } catch (_) { continue; }
      const h = String.fromCharCode(...u8.subarray(0, 4));
      if (h === 'RIFF') continue;
      try { const { wav } = await toWav16k(new Blob([u8])); data[f] = u8ToB64(wav); if ('mime' in data || f === 'audio_data') data.mime = 'audio/wav'; changed = true; } catch (_) {}
    }
    return changed ? JSON.stringify(data) : text;
  }
  window.AppHost = {
    build: BUILD,
    userName: () => appKeys().first_name || 'Bạn',
    userId: 1000001,
    async apiFetch(req) {
      // req: {method,url,headers,bodyText|bodyBytes}
      await waitReady();
      let body = null;
      if (req.bodyText != null) {
        let t = req.bodyText;
        if (/json/i.test((req.headers && (req.headers['content-type'] || req.headers['Content-Type'])) || '') || /^\s*[{[]/.test(t)) t = await normalizeAudioJson(t);
        body = new TextEncoder().encode(t);
      } else if (req.bodyBytes) body = new Uint8Array(req.bodyBytes);
      const res = await Server.http({ method: req.method || 'GET', url: req.url, headers: req.headers || {} }, body);
      return { status: res.meta.status, headers: res.meta.headers || {}, body: res.body };
    },
    openWebApp: (u, label) => WebApp.open(u, label), closeWebApp: () => WebApp.close(), openExternal, toast,
    // Nút "bật ảnh minh họa" trong trang Tạo bài / Học hôm nay
    cloudflareHelp(where) {
      if (WebApp.isOpen()) WebApp.close();
      if (where === 'settings') {
        UI.show('settings');
        setTimeout(() => { const bx = $('fCfBox'); if (bx) bx.open = true; const t = $('fCfTok'); if (t) { t.scrollIntoView({ behavior: 'smooth', block: 'center' }); t.focus({ preventScroll: true }); } }, 350);
        return;
      }
      openGuide('key');
      setTimeout(() => { const h = [...document.querySelectorAll('#g-key .gh')].find((x) => /Cloudflare|ảnh minh họa/i.test(x.textContent)) || [...document.querySelectorAll('#g-key .gh')].pop(); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 450);
    },
    plugin,
    isNative,
  };
  let readyResolvers = [];
  function waitReady() { return Server.ready ? Promise.resolve() : new Promise((r) => readyResolvers.push(r)); }

  // ---------------------------------------------------- bridge (worker->main)
  const Bridge = {
    async handle(m) {
      let meta = {}; let bytes = null;
      try {
        if (m.op === 'native_http') meta = await nativeHttp(m.meta);
        else meta = { error: 'unknown bridge op ' + m.op };
      } catch (e) { meta = { error: String(e.message || e) }; }
      Server.send({ type: 'bridge_res', id: m.id, meta, bytes });
    },
  };
  async function nativeHttp(r) {
    const Http = plugin('CapacitorHttp');
    if (isNative && Http) {
      const opts = { url: r.url, method: r.method || 'GET', headers: { ...(r.headers || {}) }, connectTimeout: r.timeout_ms || 60000, readTimeout: r.timeout_ms || 60000, responseType: 'text' };
      if (r.multipart) {
        // Capacitor Android chỉ ghi phần thân khi đã có header Content-Type (không có → gửi yêu cầu RỖNG).
        // Đặt "multipart/form-data" không kèm boundary: Capacitor tự sinh boundary và sửa lại header.
        opts.dataType = 'formData';
        opts.headers['Content-Type'] = 'multipart/form-data';
        opts.data = Object.entries(r.multipart).map(([key, value]) => ({ key, value: String(value), type: 'string' }));
      }
      else if (r.json) { opts.data = r.json; opts.headers['Content-Type'] = 'application/json'; }
      const res = await Http.request(opts);
      return { status: res.status, body: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) };
    }
    const init = { method: r.method || 'GET', headers: r.headers || {} };
    if (r.multipart) { const fd = new FormData(); for (const [k, v] of Object.entries(r.multipart)) fd.append(k, v); init.body = fd; }
    else if (r.json) { init.body = JSON.stringify(r.json); init.headers['Content-Type'] = 'application/json'; }
    const res = await fetch(r.url, init);
    return { status: res.status, body: await res.text() };
  }

  // ------------------------------------------- báo cáo nội dung AI (chính sách AI-Generated Content của Google Play)
  // Người học báo cáo nội dung AI xúc phạm / không phù hợp / sai mà KHÔNG phải rời app. Báo cáo luôn được lưu trên máy;
  // nếu bản build có REPORT_FORM_* thì gửi ngay vào Google Form của nhà phát triển (gửi lại khi có mạng).
  const AppCfg = {
    data: null,
    async get() {
      if (this.data) return this.data;
      try { this.data = await (await fetch('app.config.json?v=' + BUILD)).json(); } catch (_) { this.data = {}; }
      return this.data;
    },
  };
  const redact = (t) => String(t || '').replace(/(AIza[0-9A-Za-z_\-]{8,}|AQ\.[0-9A-Za-z_\-.]{8,})/g, '[API key]').replace(/([?&]key=)[^&\s"']+/g, '$1[API key]');
  const Report = {
    REASONS: [['offensive', '🤬 Xúc phạm, thù ghét, quấy rối'], ['sexual', '🔞 Tình dục hoặc không phù hợp'], ['danger', '⚠️ Bạo lực, nguy hiểm, phạm pháp'],
      ['wrong', '❌ Sai kiến thức nghiêm trọng'], ['other', '💬 Lý do khác']],
    list() { return LS.get('app_reports', []); },
    capture(where) {
      let title = '', text = '';
      if (where === 'webapp') {
        title = $('waTitle').textContent;
        try { const d = $('waFrame').contentDocument; text = d && d.body ? d.body.innerText : ''; } catch (_) {}
      } else {
        title = $('viewTitle').textContent;
        const f = $('screen').querySelector('.focus') || $('screen');
        text = f ? f.innerText : '';
      }
      return { title: title.trim().slice(0, 120), excerpt: redact(text).replace(/\n{3,}/g, '\n\n').trim().slice(0, 1500) };
    },
    open(where) {
      const cap = this.capture(where);
      sheet(`<div class="rep"><h2>🚩 Báo cáo nội dung AI</h2>
        <p class="note">Nội dung trong app do AI (Google Gemini) tạo ra và có thể sai hoặc không phù hợp. Hãy cho chúng tôi biết để cải thiện bộ lọc.</p>
        <div class="rep-reasons">${this.REASONS.map(([k, t], i) => `<label><input type="radio" name="rr" value="${k}"${i ? '' : ' checked'}><span>${esc(t)}</span></label>`).join('')}</div>
        <label class="field"><span>Mô tả thêm (không bắt buộc)</span><textarea id="repNote" rows="3" maxlength="600" placeholder="Ví dụ: câu trả lời có từ ngữ thô tục…"></textarea></label>
        <details class="rep-prev"><summary>Nội dung sẽ được gửi kèm (${esc(cap.title || 'màn hiện tại')})</summary><pre>${esc(cap.excerpt || '(không đọc được nội dung màn hình)')}</pre></details>
        <p class="tiny muted">Không gửi API key, tên hay dữ liệu học tập khác của bạn.</p>
        <div class="rep-act"><button class="btn" id="repCancel">Hủy</button><button class="btn pri" id="repSend">Gửi báo cáo</button></div></div>`, (c) => {
        $('sheet').classList.add('top');
        c.querySelector('#repCancel').onclick = () => { $('sheet').classList.remove('top'); closeSheet(); };
        c.querySelector('#repSend').onclick = async () => {
          const reason = (c.querySelector('input[name=rr]:checked') || {}).value || 'other';
          const rep = { id: Date.now().toString(36), at: new Date().toISOString(), where, reason, note: redact(c.querySelector('#repNote').value.trim()).slice(0, 600), ...cap, build: BUILD, sent: false };
          const all = this.list(); all.unshift(rep); LS.set('app_reports', all.slice(0, 50));
          $('sheet').classList.remove('top'); closeSheet();
          const ok = await this.send(rep);
          const cfg = await AppCfg.get();
          if (ok) toast('✅ Đã gửi báo cáo. Cảm ơn bạn!');
          else if (cfg.reportEmail) sheet(`<h2>🚩 Đã lưu báo cáo</h2><p class="note">Báo cáo đã được ghi lại trong app${cfg.reportForm ? ' và sẽ tự gửi lại khi có mạng' : ''}. Bạn cũng có thể gửi ngay qua email cho nhà phát triển.</p><button class="btn pri" id="repMail">✉️ Gửi qua email</button><button class="btn" id="repOk">Xong</button>`, (c2) => {
            c2.querySelector('#repOk').onclick = closeSheet;
            c2.querySelector('#repMail').onclick = () => { closeSheet(); openExternal(`mailto:${cfg.reportEmail}?subject=${encodeURIComponent('[English AI Tutor] Báo cáo nội dung AI')}&body=${encodeURIComponent(this.format(rep))}`); };
          });
          else toast('✅ Đã ghi nhận báo cáo. Cảm ơn bạn!');
        };
      });
    },
    format(r) {
      const label = (this.REASONS.find(([k]) => k === r.reason) || ['', r.reason])[1];
      return `🚩 Báo cáo nội dung AI\nLý do: ${label}\nMàn: ${r.where} · ${r.title}\nThời gian: ${r.at}\nBản: ${r.build}\n${r.note ? 'Ghi chú: ' + r.note + '\n' : ''}\n--- Nội dung ---\n${r.excerpt}`.slice(0, 3900);
    },
    async send(r) {
      // Gửi vào Google Form của nhà phát triển (địa chỉ gửi công khai, không cần khóa bí mật trong app).
      const cfg = await AppCfg.get(); const f = cfg.reportForm;
      if (!f || !f.id || !f.entry) return false;
      try {
        const body = `${encodeURIComponent(f.entry)}=${encodeURIComponent(this.format(r))}`;
        const url = `https://docs.google.com/forms/d/e/${encodeURIComponent(f.id)}/formResponse`;
        const Http = plugin('CapacitorHttp');
        let status = 0;
        if (isNative && Http) status = (await Http.request({ url, method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, data: body, connectTimeout: 20000, readTimeout: 20000 })).status;
        else { await fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }); status = 200; }
        if (status < 200 || status >= 400) return false;
        const all = this.list(); const it = all.find((x) => x.id === r.id); if (it) { it.sent = true; LS.set('app_reports', all); }
        return true;
      } catch (_) { return false; }
    },
    async retry() { for (const r of this.list().filter((x) => !x.sent).slice(0, 5)) await this.send(r); },
  };
  window.__report = Report;
  $('waReport').onclick = () => Report.open('webapp');

  // ---------------------------------------------------------- notifications
  const Notify = {
    async refresh() {
      const LN = plugin('LocalNotifications');
      if (!isNative || !LN || !Server.ready) return;
      try {
        const { result: plan } = await Server.call('notification_plan');
        const perm = await LN.checkPermissions();
        if (perm.display !== 'granted') { const p = await LN.requestPermissions(); if (p.display !== 'granted') return; }
        await LN.cancel({ notifications: [{ id: 1001 }, { id: 1002 }] }).catch(() => {});
        const deviceOffset = -new Date().getTimezoneOffset() / 60;
        const toLocal = (h, m, tz) => { let mins = (h * 60 + m) - Math.round((tz - deviceOffset) * 60); mins = ((mins % 1440) + 1440) % 1440; return { hour: Math.floor(mins / 60), minute: mins % 60 }; };
        const list = [];
        if (plan && plan.push && plan.push.time) {
          const [h, mm] = String(plan.push.time).split(':').map(Number);
          list.push({ id: 1001, title: '🗺️ Từ mới hôm nay đã sẵn sàng', body: 'Mở English AI Tutor để nhận danh sách 6000 từ của hôm nay.', schedule: { on: toLocal(h, mm || 0, plan.push.tz_offset ?? 7), allowWhileIdle: true }, isExactNotification: false });
        }
        if (plan && plan.review && plan.review.hour != null) {
          list.push({ id: 1002, title: '🔁 Đến giờ ôn tập', body: 'Các lỗi và từ đang đến hạn ôn chờ bạn. Mở app để ôn nhanh 5 phút.', schedule: { on: toLocal(plan.review.hour, 5, plan.review.tz_offset ?? 7), allowWhileIdle: true }, isExactNotification: false });
        }
        if (list.length) await LN.schedule({ notifications: list });
      } catch (e) { console.warn('notifications', e); }
    },
  };

  // ------------------------------------------------------------- cá nhân (hồ sơ + cài đặt)
  const LANG_VI = { vi: 'Tiếng Việt', en: 'Tiếng Anh', both: 'Song ngữ' };
  const SUPPORT_VI = { support: 'Có hỗ trợ tiếng Việt', english: 'Chỉ tiếng Anh', english_only: 'Chỉ tiếng Anh', bilingual: 'Song ngữ', none: 'Không hỗ trợ' };
  const maskKey = (k) => (k && k.length > 8 ? '•••• ' + k.slice(-4) : '••••');
  const setRow = (id, icon, k, title, sub, extra = '') => `<button class="set-row${extra}" id="${id}"><span class="ri" style="--k:${k}">${ico(icon)}</span><span class="rt"><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</span><svg class="ic chev"><use href="#i-chev"/></svg></button>`;
  const helpTile = (id, icon, k, title, sub) => `<button class="help-tile" id="${id}" style="--k:${k}"><span class="ri">${ico(icon)}</span><b>${title}</b><small>${sub}</small></button>`;
  function renderSettings() {
    const k = appKeys();
    const cf = (k.cloudflare && k.cloudflare[0]) || {};
    const A = window.Ads;
    const p = (Data.ins && Data.ins.profile) || {};
    const d = Data.dash || {};
    const val = (v, map) => esc((map && map[v]) || v || '–');
    const lv = val(p.level || d.level), tg = val(p.target_level || d.target_level);
    // Cá nhân: hồ sơ (khối nổi bật) → thanh nhảy mục → 5 nhóm theo mục đích. Giữ nguyên id các nút/ô nhập (test & AppHost dùng).
    $('settingsBody').innerHTML = `
      <div class="prof-head"><span class="prof-ava" aria-hidden="true">${esc(firstLetter(k.first_name))}</span><span class="tx"><b>${esc(k.first_name || 'Bạn')}</b><small>Trình độ ${lv} → mục tiêu ${tg}</small>
        <span class="prof-pills"><span>${val(p.goal || d.goal)}</span>${k.gemini.length ? '<span>AI sẵn sàng</span>' : '<span>Chưa có API key</span>'}</span></span></div>

      <nav class="jump" aria-label="Đi tới nhóm cài đặt">
        <button data-jump="sProfile">${ico('i-user', 'sm')}Hồ sơ</button><button data-jump="sLearn">${ico('i-sliders', 'sm')}Học tập</button>
        <button data-jump="sAi">${ico('i-key', 'sm')}Dịch vụ AI</button><button data-jump="sData">${ico('i-shield', 'sm')}Dữ liệu</button><button data-jump="sHelp">${ico('i-help', 'sm')}Trợ giúp</button>
      </nav>

      <h3 id="sProfile">${ico('i-user')}Hồ sơ học viên</h3>
      <div class="group">
        <div class="name-row"><label class="field"><span>Tên để giáo viên AI gọi bạn</span><input id="fName" value="${esc(k.first_name || '')}" maxlength="40" autocomplete="given-name"></label><button class="btn pri" id="fSave">Lưu tên</button></div>
        <dl class="kvgrid">
          <div><dt>Trình độ</dt><dd>${lv} → ${tg}</dd></div>
          <div><dt>Mục tiêu học</dt><dd>${val(p.goal || d.goal)}</dd></div>
          <div><dt>Phong cách giáo viên</dt><dd>${val(p.teacher_style)}</dd></div>
          <div><dt>Cách sửa lỗi</dt><dd>${val(p.correction_mode)}</dd></div>
          <div><dt>Ngôn ngữ giải thích</dt><dd>${val(p.explanation_language, LANG_VI)}</dd></div>
          <div><dt>Hỗ trợ tiếng Việt</dt><dd>${val(p.language_support, SUPPORT_VI)}</dd></div>
        </dl>
        <div class="btnrow"><button class="btn btn-soft" id="fProfile">${ico('i-sliders', 'sm')}Thay đổi hồ sơ học</button></div>
      </div>

      <h3 id="sLearn">${ico('i-sliders')}Học tập &amp; nhắc học</h3>
      <div class="group">
        ${setRow('fV6Set', 'i-target', 'var(--k-v6)', 'Lộ trình 6000 từ', 'Số từ/ngày, giọng Anh – Mỹ, tốc độ đọc, thuật toán ôn')}
        ${setRow('fTeach', 'i-tutor', 'var(--k-ai)', 'Cách gia sư dạy bạn', 'Trình độ, mục tiêu, cách sửa lỗi, ngôn ngữ giải thích')}
        ${setRow('fRemind', 'i-clock', 'var(--c-warning)', 'Giờ nhận từ mới mỗi ngày', 'Điện thoại báo đúng giờ bạn chọn')}
        ${setRow('fReviewRemind', 'i-review', 'var(--k-listen)', 'Nhắc ôn tập', 'Bật/tắt nhắc ôn lỗi và từ đến hạn')}
        <div class="status-line"><span class="status-dot" id="fNotifDot"></span><span id="fNotif" class="small muted">${isNative ? 'Đang kiểm tra quyền thông báo…' : 'Thông báo hoạt động trong app Android.'}</span></div>
      </div>

      <h3 id="sAi">${ico('i-key')}Dịch vụ AI</h3>
      <div class="group">
        <div class="status-chips">
          <span class="status-chip"><span class="status-dot ${k.gemini.length ? 'ok' : 'no'}"></span>Gemini: ${k.gemini.length ? `<b>${k.gemini.length}</b>&nbsp;key (${esc(maskKey(k.gemini[0]))})` : '<b>chưa có key</b>'}</span>
          <span class="status-chip"><span class="status-dot ${Server.ready ? 'ok' : 'no'}"></span>Gia sư: ${Server.ready ? 'sẵn sàng' : 'đang khởi động…'}</span>
          <span class="status-chip"><span class="status-dot ${cf.token && cf.account ? 'ok' : ''}"></span>Ảnh minh họa: ${cf.token && cf.account ? 'đã bật' : 'chưa bật'}</span>
        </div>
        <div class="btnrow"><button class="btn pri" id="fKeys">${ico('i-key', 'sm')}Quản lý Gemini API key</button><button class="btn" id="fKeyHow">Cách lấy key miễn phí</button></div>
        <details class="subcard cf-box" id="fCfBox"${renderSettings.cfOpen ? ' open' : ''}><summary><span class="ri" style="--k:var(--k-write)">${ico('i-image')}</span><span class="rt"><b>Ảnh minh họa cho bài học AI</b><small>Cloudflare · miễn phí, không bắt buộc · ${cf.token && cf.account ? 'đã bật' : 'chạm để thiết lập'}</small></span><svg class="ic chev"><use href="#i-chev"/></svg></summary>
          <label class="field"><span>Cloudflare API token</span><input id="fCfTok" type="password" autocomplete="off" spellcheck="false" value="${esc(cf.token || '')}"></label>
          <label class="field"><span>Cloudflare Account ID</span><input id="fCfAcc" autocomplete="off" spellcheck="false" value="${esc(cf.account || '')}"></label>
          <div class="btnrow"><button class="btn" id="fCfTest">🩺 Thử tạo ảnh</button><button class="btn pri" id="fCfSave">Lưu Cloudflare</button><button class="btn btn-soft" id="fCfHow">Cách lấy token</button></div>
          <div id="fCfRes"></div>
        </details>
      </div>

      ${A && A.cfg && A.cfg.enabled ? `<h3>${ico('i-megaphone')}Quảng cáo</h3>
      <div class="group"><div class="note">Ứng dụng miễn phí nhờ quảng cáo. Không chen vào giữa bài học, khi ghi âm, phiên Live hay phiên dịch. ${esc(A.adFreeLabel())}</div>
      <div class="btnrow"><button class="btn pri" id="fAdFree">🎁 Xem 1 video → tắt quảng cáo ${esc(String(A.cfg.rewardAdFreeHours || 2))} giờ</button>
      ${A.privacyRequired ? '<button class="btn" id="fPrivacy">Quyền riêng tư quảng cáo</button>' : ''}</div></div>` : ''}

      <h3 id="sData">${ico('i-shield')}Dữ liệu &amp; quyền riêng tư</h3>
      <div class="group">
        ${setRow('fExport', 'i-download', 'var(--k-grammar)', 'Xuất bản sao lưu', 'Tệp .db chứa toàn bộ tiến độ học')}
        ${setRow('fImport', 'i-upload', 'var(--k-grammar)', 'Khôi phục dữ liệu', 'Chọn tệp .db đã sao lưu')}
        <input type="file" id="fFile" hidden>
        ${setRow('fReport', 'i-flag', 'var(--c-warning)', 'Báo cáo nội dung AI', `Gặp nội dung không phù hợp? Bấm 🚩 ngay trên màn đó${Report.list().length ? ` · đã gửi ${Report.list().length}` : ''}`)}
        ${setRow('fPolicy', 'i-lock', 'var(--c-muted)', 'Chính sách quyền riêng tư', 'Dữ liệu học nằm trên máy của bạn')}
        ${setRow('fClearChat', 'i-trash', 'var(--c-danger)', 'Xóa kho bài đã lưu', 'Không xóa tiến độ, từ vựng và lịch ôn', ' danger')}
      </div>

      <h3 id="sHelp">${ico('i-help')}Trợ giúp</h3>
      <div class="help-grid">
        ${helpTile('fStart', 'i-play', 'var(--c-success)', 'Bắt đầu trong 5 phút', 'Việc nên làm lần đầu')}
        ${helpTile('fGuide', 'i-learn', 'var(--c-info)', 'Hướng dẫn sử dụng', 'Toàn bộ chức năng')}
        ${helpTile('fKeyGuide', 'i-key', 'var(--c-warning)', 'Lấy API key', '7 bước, 3 phút')}
        ${helpTile('fFaq', 'i-alert', 'var(--c-danger)', 'Lỗi thường gặp', 'Hết lượt, quá tải, ghi âm…')}
      </div>
      <div class="app-info">English AI Tutor ${esc(BUILD)}<br>Gia sư chạy ngay trên máy · dữ liệu học không rời điện thoại</div>`;
    const c = $('settingsBody');
    c.querySelector('#fCfBox').ontoggle = (e) => { renderSettings.cfOpen = e.target.open; };
    const on = (id, fn) => { const el = c.querySelector('#' + id); if (el) el.onclick = fn; };
    on('fKeys', () => WebApp.open('/webapp/api-key', '🔑 Gemini API Key'));
    on('fKeyHow', () => openGuide('key'));
    on('fKeyGuide', () => openGuide('key'));
    on('fGuide', () => openGuide(null));
    on('fStart', () => openGuide('start'));
    on('fFaq', () => openGuide('faq'));
    c.querySelector('#fCfHow').onclick = (e) => { e.preventDefault(); e.stopPropagation(); openGuide('key'); setTimeout(() => { const h = [...document.querySelectorAll('#g-key .gh')].pop(); if (h) h.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 450); };
    on('fProfile', () => Chat.tile('menu:settings'));
    on('fTeach', () => Chat.tile('menu:settings'));
    on('fReviewRemind', () => Chat.tile('menu:settings'));
    on('fV6Set', () => WebApp.open('/webapp/tu6000/#/settings'));
    on('fRemind', () => Chat.command('/lichtu'));
    const saveCf = () => { const t = c.querySelector('#fCfTok').value.trim(), a = c.querySelector('#fCfAcc').value.trim(); LS.set('app_cloudflare', t && a ? [{ token: t, account: a }] : []); };
    on('fSave', () => { LS.set('app_name', c.querySelector('#fName').value.trim() || 'Bạn'); saveCf(); pushKeys(true); toast('Đã lưu.'); renderSettings(); });
    on('fCfSave', () => { saveCf(); pushKeys(true); toast('Đã lưu cấu hình ảnh minh họa.'); });
    c.querySelector('#fCfTest').onclick = async () => {
      const t = c.querySelector('#fCfTok').value.trim(), a = c.querySelector('#fCfAcc').value.trim();
      const out = c.querySelector('#fCfRes'); const btn = c.querySelector('#fCfTest');
      if (!t || !a) { out.innerHTML = '<div class="cfres no">Hãy nhập cả Cloudflare API token và Account ID.</div>'; return; }
      LS.set('app_cloudflare', [{ token: t, account: a }]); pushKeys(true);
      btn.disabled = true; btn.textContent = '⏳ Đang tạo ảnh thử (10–40 giây)…'; out.innerHTML = '';
      try {
        const { result: r } = await Server.call('test_image', null, { token: t, account: a });
        out.innerHTML = r && r.ok
          ? `<div class="cfres ok">✅ Tạo ảnh được (${r.seconds}s${r.size ? `, ${r.size[0]}×${r.size[1]}` : ''}). Đã lưu, bài học mới sẽ có ảnh minh họa.</div><img class="cfimg" src="${r.thumb}" alt="Ảnh thử">`
          : `<div class="cfres no">❌ ${esc((r && r.error) || 'Không tạo được ảnh.')}</div>`;
      } catch (e) { out.innerHTML = `<div class="cfres no">❌ ${esc(e.message || e)}</div>`; }
      btn.disabled = false; btn.textContent = '🩺 Thử tạo ảnh';
    };
    if (c.querySelector('#fAdFree')) c.querySelector('#fAdFree').onclick = async () => { await A.watchForAdFree(); renderSettings(); };
    if (c.querySelector('#fPrivacy')) c.querySelector('#fPrivacy').onclick = () => A.privacyOptions();
    on('fReport', () => Report.open('lesson'));
    on('fPolicy', () => WebApp.open('privacy.html', '🔒 Chính sách quyền riêng tư'));
    on('fExport', () => { if (ads() && ads().noteExternal) ads().noteExternal(); exportDb(); });
    on('fImport', () => { if (ads() && ads().noteExternal) ads().noteExternal(); c.querySelector('#fFile').click(); });
    c.querySelector('#fFile').onchange = (e) => importDb(e.target.files[0]);
    on('fClearChat', async () => {
      if (!confirm('Xóa toàn bộ bài đã lưu trong Kho bài? Tiến độ học, từ vựng và lịch ôn vẫn giữ nguyên.')) return;
      const tx = Store.db.transaction('msgs', 'readwrite'); tx.objectStore('msgs').clear();
      tx.oncomplete = () => { Chat.msgs = []; Chat.byId.clear(); Chat.screen = []; Chat.unseen = []; Chat.save(); toast('Đã xóa kho bài.'); };
    });
    // Trạng thái quyền thông báo thật của Android
    const LN = plugin('LocalNotifications');
    if (isNative && LN && LN.checkPermissions) LN.checkPermissions().then((pm) => {
      const ok = pm.display === 'granted'; const el = c.querySelector('#fNotif'); if (!el) return;
      c.querySelector('#fNotifDot').className = 'status-dot ' + (ok ? 'ok' : 'no');
      el.textContent = ok ? 'Thông báo Android: đã bật' : 'Thông báo Android: đang tắt – bật trong Cài đặt điện thoại → Ứng dụng → English AI Tutor → Thông báo';
    }).catch(() => {});
    // Hồ sơ đọc từ CSDL: lần đầu mở màn khi chưa có số liệu thì tải rồi vẽ lại một lần
    if (!Data.ins && Server.ready && !renderSettings._loading) { renderSettings._loading = true; Data.load().then(() => { renderSettings._loading = false; if (UI.view === 'settings') renderSettings(); }); }
  }
  async function exportDb() {
    try {
      const { bytes } = await Server.call('export_db');
      const name = `english_ai_tutor_${new Date().toISOString().slice(0, 10)}.db`;
      const FS = plugin('Filesystem'); const Share = plugin('Share');
      if (isNative && FS && Share) {
        const w = await FS.writeFile({ path: name, data: u8ToB64(bytes), directory: 'CACHE' });
        await Share.share({ title: 'Sao lưu English AI Tutor', url: w.uri, dialogTitle: 'Lưu bản sao lưu' });
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes])); a.download = name; a.click();
      }
    } catch (e) { toast('Không xuất được: ' + e.message); }
  }
  async function importDb(file) {
    if (!file) return;
    const data = new Uint8Array(await file.arrayBuffer());
    // Android không nhận đuôi .db trong bộ chọn tệp nên cho chọn mọi tệp, rồi kiểm tra đúng là CSDL SQLite
    if (data.length < 100 || new TextDecoder().decode(data.subarray(0, 15)) !== 'SQLite format 3') { toast('Tệp này không phải bản sao lưu của English AI Tutor (.db).'); $('fFile') && ($('fFile').value = ''); return; }
    if (!confirm('Khôi phục sẽ thay toàn bộ dữ liệu học tập hiện tại bằng bản sao lưu. Tiếp tục?')) return;
    try { await Server.call('import_db', data); toast('Đã khôi phục. Ứng dụng sẽ khởi động lại.'); setTimeout(() => location.reload(), 1200); }
    catch (e) { toast('Không khôi phục được: ' + e.message); }
  }

  // ------------------------------------------------------------- onboarding
  function onboarding() {
    if (LS.get('app_onboarded', false)) return false;
    sheet(`<h2>👋 Chào mừng đến English AI Tutor</h2>
      <div class="note">Gia sư tiếng Anh cá nhân chạy hoàn toàn trên điện thoại: bài học hằng ngày, 6000 từ Mindmap, luyện nghe – nói – viết, giáo viên AI nói chuyện trực tiếp. Tiến độ học lưu trên máy của bạn.</div>
      <label class="field"><span>Bạn muốn giáo viên gọi bạn là gì?</span><input id="oName" placeholder="Ví dụ: Chung" maxlength="40"></label>
      <label class="field"><span>Gemini API key (miễn phí)</span><textarea id="oKey" rows="2" placeholder="Dán key bắt đầu bằng AQ. hoặc AIza…"></textarea></label>
      <button class="btn" id="oHow" style="width:100%">📖 Chưa có key? Xem cách lấy miễn phí (3 phút)</button>
      <div class="note">Key chỉ lưu trên máy này và gọi thẳng tới Google. Có thể bỏ trống và thêm sau ở tab Cá nhân.</div>
      <button class="btn pri" id="oGo" style="width:100%;margin-top:10px">Bắt đầu học</button>`, (c) => {
      c.querySelector('#oHow').onclick = () => { c.querySelector('#oGo').click(); setTimeout(() => openGuide('key'), 50); };
      c.querySelector('#oGo').onclick = () => {
        const name = c.querySelector('#oName').value.trim(); if (name) LS.set('app_name', name);
        const keys = c.querySelector('#oKey').value.split(/[\s,;]+/).map((x) => x.trim()).filter((x) => x.length >= 20);
        if (keys.length) { const cur = appKeys().gemini; localStorage.setItem('english_coach_gemini_keys', JSON.stringify([...new Set(cur.concat(keys))])); }
        LS.set('app_onboarded', true); pushKeys(true); closeSheet();
        Server.update({ kind: 'message', text: '/start' }).then(() => Home.refresh()).catch(() => {});
        Home.refresh();
      };
    });
    return true;
  }

  // ------------------------------------------------------------------ ready
  async function onReady(m) {
    $('boot').hidden = true;
    console.log('runtime ready', m.info, m.ms + 'ms');
    readyResolvers.forEach((r) => r()); readyResolvers = [];
    setTimeout(() => Report.retry().catch(() => {}), 8000);
    UI.status('');
    pushKeys(true);
    if (!onboarding() && !Chat.msgs.length) Server.update({ kind: 'message', text: '/start' }).then(() => Home.refresh()).catch(() => {});
    Home.refresh();
    Notify.refresh();
    if (window.Ads) window.Ads.start({ toast }).catch((e) => console.warn('ads', e));
    const App = plugin('App');
    if (App && App.addListener) {
      App.addListener('backButton', () => {
        if (!$('sheet').hidden) { closeSheet(); return; }
        if (!$('recBar').hidden) { Recorder.stop(true); return; }
        if (!$('composer').hidden && UI.view === 'lesson' && !WebApp.isOpen()) { Answer.hide(); return; }
        if (document.querySelector('.zoom')) { document.querySelector('.zoom').remove(); return; }
        if (WebApp.isOpen()) { WebApp.close(); return; }
        if (UI.view !== 'home') { UI.back(); return; }
        App.minimizeApp ? App.minimizeApp() : App.exitApp();
      });
      App.addListener('pause', () => Server.call('flush').catch(() => {}));
      App.addListener('resume', () => { if (UI.view === 'home') Home.refresh(); else if (UI.view === 'progress') Progress.render(); });
    }
  }

  // ------------------------------------------------------------------- boot
  async function main() {
    setupNav(); setupComposer(); Library.setup();
    const LN = plugin('LocalNotifications');
    if (isNative && LN && LN.addListener) {
      LN.addListener('localNotificationActionPerformed', (a) => {
        const id = a && a.notification && a.notification.id;
        waitReady().then(() => { if (id === 1001) Chat.command('/tumoi'); else if (id === 1002) Chat.command('/ontap'); });
      });
    }
    try { await Store.open(); await Chat.load(); } catch (e) { console.warn('chat store', e); }
    UI.show('home');
    // Returning learner: show the app at once, the Python tutor boots in the background
    // (actions taken meanwhile are queued by the worker).
    if (LS.get('app_onboarded', false)) { $('boot').hidden = true; UI.status('đang khởi động gia sư…'); }
    Server.start();
    window.addEventListener('pagehide', () => Server.call('flush').catch(() => {}));
  }
  main();
})();
