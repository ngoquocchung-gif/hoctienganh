/* English AI Tutor – Android shell.
 * The bot runs in worker.js (Python). This file is the "Telegram client":
 * chat UI, inline keyboards, voice notes, WebApp host and the local /api server
 * used by the WebApp pages loaded in the iframe.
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
    call(fn, bytes) { return this.rpc('call', { fn, bytes: bytes || null }, bytes ? [bytes.buffer] : []); },
    onMessage(m) {
      if (m.type === 'progress') { $('bootBar').style.width = (m.step * 18) + '%'; $('bootText').textContent = m.text; $('status').textContent = m.text.toLowerCase(); return; }
      if (m.type === 'ready') { this.ready = true; onReady(m); return; }
      if (m.type === 'fatal') { bootError(m.error); return; }
      if (m.type === 'log') { (m.level === 'error' ? console.error : console.log)('[py]', m.text); return; }
      if (m.type === 'tg') { Chat.fromBot(m); return; }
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
  const ALLOWED = { B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', INS: 'u', S: 's', STRIKE: 's', DEL: 's', CODE: 'code', PRE: 'pre', A: 'a', BLOCKQUOTE: 'blockquote', 'TG-SPOILER': 'span', SPAN: 'span', BR: 'br' };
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
        if (tag === 'a') { const href = ch.getAttribute('href') || ''; if (/^(https?:|tg:|mailto:)/i.test(href)) { el.href = href; el.target = '_blank'; el.rel = 'noopener'; } }
        if (ch.tagName === 'TG-SPOILER' || (tag === 'span' && /tg-spoiler/.test(ch.className))) el.className = 'spoiler';
        walk(ch, el); out.appendChild(el);
      }
    };
    const frag = document.createDocumentFragment(); walk(tpl.content, frag);
    const div = document.createElement('div'); div.appendChild(frag); return div.innerHTML;
  }
  function markdown(src) {
    // Telegram legacy Markdown (+ the **bold** the bot authors use).
    let s = esc(src);
    const blocks = [];
    s = s.replace(/```(?:[a-z]*\n)?([\s\S]*?)```/g, (_, c) => { blocks.push('<pre>' + c + '</pre>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    s = s.replace(/`([^`\n]+)`/g, (_, c) => { blocks.push('<code>' + c + '</code>'); return '\u0000' + (blocks.length - 1) + '\u0000'; });
    s = s.replace(/\[([^\]\n]+)\]\(((?:https?:|tg:)[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
    s = s.replace(/\*\*([^*\n][^*]*?)\*\*/g, '<b>$1</b>');
    s = s.replace(/\*([^*\n]+)\*/g, '<b>$1</b>');
    s = s.replace(/(^|[\s(>])_([^_\n]+)_(?=[\s.,!?:;)<]|$)/gm, '$1<i>$2</i>');
    s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
    return s;
  }
  function formatTg(text, mode) {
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
    const wrap = document.createElement('div');
    const url = URL.createObjectURL(blob);
    const a = new Audio(); a.preload = 'metadata'; a.src = url;
    const rates = [1, 1.25, 1.5, 0.75];
    let ri = 0;
    wrap.innerHTML = `${opts.title ? `<div class="ptitle">🎵 ${esc(opts.title)}</div>` : ''}<div class="player"><button class="pb">▶</button><div class="track"><i></i><b></b></div><span class="t">0:00</span><button class="spd">1x</button></div>`;
    const pb = wrap.querySelector('.pb'), bar = wrap.querySelector('.track b'), t = wrap.querySelector('.t'), spd = wrap.querySelector('.spd');
    const fmt = (x) => isFinite(x) ? `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}` : '0:00';
    const upd = () => { bar.style.width = (a.duration ? (a.currentTime / a.duration) * 100 : 0) + '%'; t.textContent = `${fmt(a.currentTime)} / ${fmt(a.duration)}`; };
    a.onloadedmetadata = upd; a.ontimeupdate = upd;
    a.onplay = () => { pb.textContent = '❚❚'; }; a.onpause = () => { pb.textContent = '▶'; }; a.onended = () => { pb.textContent = '▶'; a.currentTime = 0; };
    pb.onclick = () => { if (a.paused) { if (currentAudio && currentAudio !== a) currentAudio.pause(); currentAudio = a; a.play().catch((e) => toast('Không phát được audio: ' + e.message)); } else a.pause(); };
    spd.onclick = () => { ri = (ri + 1) % rates.length; a.playbackRate = rates[ri]; spd.textContent = rates[ri] + 'x'; };
    wrap.querySelector('.track').onclick = (e) => { const r = e.currentTarget.getBoundingClientRect(); if (a.duration) a.currentTime = ((e.clientX - r.left) / r.width) * a.duration; };
    return wrap;
  }

  // Buttons that are part of an ongoing activity (answers, audio, flashcard grading):
  // an interstitial must never interrupt them.
  const IN_ACTIVITY = /^(quizanswer:|listening:(ans|question|replay|transcript):|rv:(show|ok|hint|no):|vocab:(answer|audio):|grammar:(answer|audio):|v6:(g|show|audio|listaudio|pt|pc)\b|speak:(retry|voicehelp)|chat:tts)/;
  const ads = () => window.Ads;

  // ------------------------------------------------------------------ chat
  const Chat = {
    msgs: [], byId: new Map(), rendered: 0, PAGE: 120, cbWait: new Map(),
    async load() {
      this.msgs = await Store.all();
      this.msgs.sort((a, b) => (a.date - b.date) || (String(a.id) < String(b.id) ? -1 : 1));
      for (const m of this.msgs) this.byId.set(m.id, m);
      this.renderTail();
    },
    renderTail() {
      const list = $('list'); list.innerHTML = '';
      const start = Math.max(0, this.msgs.length - this.PAGE);
      this.rendered = this.msgs.length - start;
      let lastDay = '';
      for (const m of this.msgs.slice(start)) { const d = dayOf(m.date); if (d !== lastDay) { list.appendChild(this.dayNode(d)); lastDay = d; } list.appendChild(this.node(m)); }
      $('older').hidden = start === 0;
      this.scrollBottom(true);
    },
    showOlder() {
      const chat = $('chat'); const before = chat.scrollHeight;
      this.PAGE += 150; const keep = chat.scrollTop; this.renderTail(); chat.scrollTop = chat.scrollHeight - before + keep;
    },
    dayNode(d) { const e = document.createElement('div'); e.className = 'day'; e.innerHTML = `<span>${esc(d)}</span>`; return e; },
    scrollBottom(force) {
      const c = $('chat');
      if (force || c.scrollHeight - c.scrollTop - c.clientHeight < 260) requestAnimationFrame(() => { c.scrollTop = c.scrollHeight; });
    },
    node(m) {
      const row = document.createElement('div');
      row.className = 'row ' + (m.from === 'me' ? 'me' : 'bot');
      row.dataset.id = m.id;
      const bubble = document.createElement('div'); bubble.className = 'msg';
      if (m.blob && (m.kind === 'voice' || m.kind === 'audio')) bubble.appendChild(player(m.blob, { title: m.kind === 'audio' ? (m.title || m.filename || 'Audio') : '' }));
      if (m.blob && m.kind === 'photo') { const img = document.createElement('img'); img.className = 'photo'; img.src = URL.createObjectURL(m.blob); img.onclick = () => zoom(img.src); bubble.appendChild(img); }
      if (m.blob && m.kind === 'document') { const a = document.createElement('a'); a.href = URL.createObjectURL(m.blob); a.download = m.filename || 'file'; a.textContent = '📎 ' + (m.filename || 'Tệp đính kèm'); bubble.appendChild(a); }
      const text = m.kind === 'text' ? m.text : m.caption;
      if (text) { const b = document.createElement('div'); b.className = 'body'; b.innerHTML = formatTg(text, m.parse_mode); bubble.appendChild(b); }
      const meta = document.createElement('span'); meta.className = 'meta'; meta.textContent = (m.edited ? 'đã sửa · ' : '') + timeOf(m.date); bubble.appendChild(meta);
      bubble.querySelectorAll('.spoiler').forEach((s) => { s.onclick = () => s.classList.toggle('open'); });
      row.appendChild(bubble);
      const kb = m.reply_markup && m.reply_markup.inline_keyboard;
      if (kb && kb.length) row.appendChild(this.keyboard(m, kb));
      return row;
    },
    keyboard(m, rows) {
      const box = document.createElement('div'); box.className = 'kb';
      for (const r of rows) {
        const line = document.createElement('div'); line.className = 'krow';
        for (const b of r) {
          const btn = document.createElement('button'); btn.textContent = b.text;
          if (b.web_app) btn.className = 'wa';
          btn.onclick = () => this.press(m, b, btn);
          line.appendChild(btn);
        }
        box.appendChild(line);
      }
      return box;
    },
    async press(m, b, btn) {
      if (b.url) { openExternal(b.url); return; }
      if (b.web_app) { if (ads()) await ads().beforeAction('nav'); WebApp.open(b.web_app, b.text); return; }
      if (b.callback_data == null) return;
      if (ads()) await ads().beforeAction(IN_ACTIVITY.test(b.callback_data) ? 'answer' : 'nav');
      const cb = 'cb' + Date.now() + Math.random().toString(36).slice(2, 6);
      btn.classList.add('busy'); this.cbWait.set(cb, btn);
      const watchdog = setTimeout(() => { btn.classList.remove('busy'); }, 120000);
      try {
        const r = await Server.update({ kind: 'callback', data: b.callback_data, message_id: m.id, cb_id: cb });
        if (r && r.ok === false) toast('⚠️ ' + (r.error || 'Lỗi xử lý'));
      } catch (e) { toast('⚠️ ' + e.message); }
      finally { clearTimeout(watchdog); btn.classList.remove('busy'); this.cbWait.delete(cb); }
    },
    async add(m) {
      this.msgs.push(m); this.byId.set(m.id, m); await Store.put(m);
      const list = $('list');
      const prev = this.msgs[this.msgs.length - 2];
      if (!prev || dayOf(prev.date) !== dayOf(m.date)) list.appendChild(this.dayNode(dayOf(m.date)));
      list.appendChild(this.node(m)); this.rendered++;
      this.scrollBottom(m.from === 'me');
    },
    replace(m) {
      const el = document.querySelector(`.row[data-id="${CSS.escape(String(m.id))}"]`);
      if (el) el.replaceWith(this.node(m));
    },
    async fromBot(ev) {
      if (ev.op === 'send') {
        const msg = { ...ev.msg, from: 'bot' };
        if (ev.bytes && ev.bytes.length) msg.blob = new Blob([ev.bytes], { type: ev.msg.mime || 'application/octet-stream' });
        await this.add(msg);
        if (ads()) ads().observe(msg);
        Typing.off();
      } else if (ev.op === 'edit') {
        const old = this.byId.get(ev.msg.id) || {};
        const msg = { ...old, ...ev.msg, from: 'bot', blob: old.blob };
        this.byId.set(msg.id, msg); const i = this.msgs.findIndex((x) => x.id === msg.id); if (i >= 0) this.msgs[i] = msg;
        await Store.put(msg); this.replace(msg);
        if (ads()) ads().observe(msg);
      } else if (ev.op === 'delete') {
        this.byId.delete(ev.id); this.msgs = this.msgs.filter((x) => x.id !== ev.id); await Store.del(ev.id);
        const el = document.querySelector(`.row[data-id="${ev.id}"]`); if (el) el.remove();
      } else if (ev.op === 'cb_answer') {
        const btn = this.cbWait.get(ev.cb_id); if (btn) btn.classList.remove('busy');
        if (ev.text) { if (ev.alert) alertBox(ev.text); else toast(ev.text); }
      }
    },
    async sendText(text) {
      text = String(text || '').trim(); if (!text) return;
      // Commands are navigation; free text may be an answer (writing task, chat) → no ad.
      if (ads()) await ads().beforeAction(text.startsWith('/') ? 'nav' : 'answer');
      const m = { id: 'u' + Date.now(), from: 'me', kind: 'text', text, parse_mode: null, date: Date.now() / 1000 };
      await this.add(m); Typing.on();
      try { const r = await Server.update({ kind: 'message', text }); if (r && r.ok === false) toast('⚠️ ' + r.error); if (r && !r.handled) Typing.off(); }
      catch (e) { toast('⚠️ ' + e.message); }
      finally { Typing.off(800); }
    },
    async sendVoice(wav, seconds) {
      const m = { id: 'u' + Date.now(), from: 'me', kind: 'voice', blob: new Blob([wav], { type: 'audio/wav' }), date: Date.now() / 1000, duration: seconds };
      await this.add(m); Typing.on('đang nghe giọng nói của bạn…');
      try { const r = await Server.update({ kind: 'voice', duration: Math.round(seconds) }, new Uint8Array(wav)); if (r && r.ok === false) toast('⚠️ ' + r.error); }
      catch (e) { toast('⚠️ ' + e.message); }
      finally { Typing.off(800); }
    },
    jumpTo(id) {
      const idx = this.msgs.findIndex((x) => x.id === id); if (idx < 0) return;
      const need = this.msgs.length - idx; if (need > this.PAGE) { this.PAGE = need + 20; this.renderTail(); }
      const el = document.querySelector(`.row[data-id="${CSS.escape(String(id))}"] .msg`);
      if (el) { el.scrollIntoView({ block: 'center' }); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
    },
  };

  const Typing = {
    timer: null,
    on(text) { $('status').textContent = text || 'đang soạn tin…'; },
    off(delay) { clearTimeout(this.timer); this.timer = setTimeout(() => { $('status').textContent = 'gia sư cá nhân · chạy trên máy'; }, delay || 0); },
  };

  function zoom(src) { const z = document.createElement('div'); z.className = 'zoom'; z.innerHTML = `<img src="${src}">`; z.onclick = () => z.remove(); document.body.appendChild(z); }
  function openExternal(url) { try { window.open(url, '_blank'); } catch (_) { location.href = url; } }

  // ---------------------------------------------------------------- search
  function setupSearch() {
    $('btnSearch').onclick = () => { $('searchBar').hidden = false; $('searchInput').focus(); };
    $('searchClose').onclick = () => { $('searchBar').hidden = true; $('searchResults').innerHTML = ''; $('searchInput').value = ''; };
    let t = null;
    $('searchInput').oninput = () => { clearTimeout(t); t = setTimeout(run, 180); };
    function run() {
      const q = fold($('searchInput').value.trim()); const box = $('searchResults');
      if (q.length < 2) { box.innerHTML = ''; return; }
      const hits = [];
      for (let i = Chat.msgs.length - 1; i >= 0 && hits.length < 80; i--) {
        const m = Chat.msgs[i]; const raw = (m.kind === 'text' ? m.text : m.caption) || '';
        const plain = raw.replace(/<[^>]+>/g, '').replace(/[*_`]/g, '');
        const f = fold(plain); const at = f.indexOf(q);
        if (at >= 0) hits.push({ m, snip: plain.slice(Math.max(0, at - 40), at + q.length + 70), at });
      }
      box.innerHTML = hits.length ? '' : '<div class="r muted">Không tìm thấy.</div>';
      for (const h of hits) {
        const d = document.createElement('div'); d.className = 'r';
        d.innerHTML = `<small>${esc(dayOf(h.m.date))} ${esc(timeOf(h.m.date))}</small><div>${esc(h.snip)}</div>`;
        d.onclick = () => { $('searchBar').hidden = true; Chat.jumpTo(h.m.id); };
        box.appendChild(d);
      }
    }
  }

  // -------------------------------------------------------------- composer
  const COMMANDS = [
    ['/start', 'Mở trang chính'], ['/help', 'Hướng dẫn sử dụng'], ['/learn', 'Bài học hôm nay'], ['/tu6000', '6000 từ Mindmap'],
    ['/tumoi', 'Danh sách từ mới hôm nay'], ['/ngay', 'Xem lại bài của một ngày'], ['/lichtu', 'Hẹn giờ gửi từ hằng ngày'], ['/tuan', 'Báo cáo tuần'],
    ['/ontap', 'Ôn lỗi & từ đến hạn'], ['/vocab', 'Học từ mới'], ['/grammar', 'Ngữ pháp'], ['/listening', 'Luyện nghe'], ['/speak', 'Luyện nói'],
    ['/writing', 'Luyện viết'], ['/quiz', 'Quiz'], ['/hoithoai', 'Hội thoại AI Live'], ['/phiendich', 'Phiên dịch giọng nói Live'], ['/taobai', 'Tạo bài & hình ảnh'],
    ['/profile', 'Hồ sơ học viên'], ['/progress', 'Tiến độ'], ['/vip', 'Mở khóa & API key'],
  ];
  function setupComposer() {
    const input = $('input');
    const sync = () => { const has = input.value.trim().length > 0; $('btnSend').hidden = !has; $('btnMic').hidden = has; input.style.height = 'auto'; input.style.height = Math.min(140, input.scrollHeight) + 'px'; };
    input.oninput = sync;
    input.addEventListener('focus', () => ads() && ads().block('typing', true));
    input.addEventListener('blur', () => setTimeout(() => ads() && ads().block('typing', false), 250));
    input.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !isNative) { e.preventDefault(); send(); } };
    const send = () => { const v = input.value; input.value = ''; sync(); Chat.sendText(v); };
    $('btnSend').onclick = send;
    $('btnCommands').onclick = () => sheet('<h2>Lệnh của gia sư</h2>' + COMMANDS.map(([c, d]) => `<div class="cmd" data-c="${c}"><b>${c}</b><span>${esc(d)}</span></div>`).join(''), (card) => {
      card.querySelectorAll('.cmd').forEach((el) => { el.onclick = () => { closeSheet(); Chat.sendText(el.dataset.c); }; });
    });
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
    [/^\/webapp\/taobai\/?$/, '/webapp/taobai.html', '📝 Tạo bài & hình ảnh'],
    [/^\/webapp\/hoc-homnay\/?$/, '/webapp/hoc_homnay.html', '📚 Học hôm nay'],
    [/^\/webapp\/vip(-content)?\/?$/, '/webapp/vip.html', '🎓 IELTS & SAT · Giáo viên'],
    [/^\/webapp\/tu6000\/?(index\.html)?$/, '/webapp/vocab6000/index.html', '🗺️ 6000 từ Mindmap'],
    [/^\/webapp\/app-settings\/?$/, '/webapp/app_settings.html', '⚙️ Cài đặt ứng dụng'],
  ];
  function mapWebAppUrl(url) {
    let u; try { u = new URL(url, location.href); } catch (_) { return { src: url, title: 'WebApp' }; }
    for (const [rx, file, title] of ROUTES) if (rx.test(u.pathname)) return { src: file + u.search + u.hash, title };
    return { src: u.pathname + u.search + u.hash, title: 'WebApp' };
  }
  const WebApp = {
    open(url, label) {
      const { src, title } = mapWebAppUrl(url);
      $('waTitle').textContent = title !== 'WebApp' ? title : (label || title);
      $('webapp').hidden = false;
      if (ads()) ads().onWebApp(true);
      $('waFrame').src = src + (src.includes('?') ? '&' : '?') + 'v=' + BUILD;
    },
    close() {
      $('webapp').hidden = true; $('waFrame').src = 'about:blank';
      if (ads()) ads().onWebApp(false);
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
    openWebApp: (u) => WebApp.open(u), closeWebApp: () => WebApp.close(), openExternal, toast,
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
      if (r.multipart) { opts.dataType = 'formData'; opts.data = Object.entries(r.multipart).map(([key, value]) => ({ key, value: String(value), type: 'string' })); }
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
          list.push({ id: 1001, title: '🗺️ Từ mới hôm nay đã sẵn sàng', body: 'Mở English AI Tutor để nhận danh sách 6000 từ của hôm nay.', schedule: { on: toLocal(h, mm || 0, plan.push.tz_offset ?? 7), allowWhileIdle: true } });
        }
        if (plan && plan.review && plan.review.hour != null) {
          list.push({ id: 1002, title: '🔁 Đến giờ ôn tập', body: 'Các lỗi và từ đang đến hạn ôn chờ bạn. Mở app để ôn nhanh 5 phút.', schedule: { on: toLocal(plan.review.hour, 5, plan.review.tz_offset ?? 7), allowWhileIdle: true } });
        }
        if (list.length) await LN.schedule({ notifications: list });
      } catch (e) { console.warn('notifications', e); }
    },
  };

  // ------------------------------------------------------------- app menu
  function appMenu() {
    const k = appKeys();
    const cf = (k.cloudflare && k.cloudflare[0]) || {};
    sheet(`<h2>⚙️ Cài đặt ứng dụng</h2>
      <label class="field"><span>Tên của bạn (giáo viên AI sẽ gọi bạn bằng tên này)</span><input id="fName" value="${esc(k.first_name || '')}" maxlength="40"></label>
      <h3>🔑 Gemini API key</h3>
      <div class="note">Đang lưu <b>${k.gemini.length}</b> key trên máy. Mọi tính năng AI dùng key này, gọi thẳng tới Google, không qua máy chủ nào khác. Lấy key miễn phí tại <a href="https://aistudio.google.com/apikey" target="_blank">aistudio.google.com/apikey</a>.</div>
      <button class="btn pri" id="fKeys">Quản lý Gemini API key</button>
      <h3>⚡ Groq (dự phòng, không bắt buộc)</h3>
      <label class="field"><span>Groq API key</span><input id="fGroq" value="${esc((k.groq || [])[0] || '')}" placeholder="gsk_…"></label>
      <h3>🖼️ Ảnh minh họa (Cloudflare FLUX, không bắt buộc)</h3>
      <div class="note">Dùng cho "Tạo bài & hình ảnh" và mô tả tranh. Không có thì bài học vẫn tạo bình thường, chỉ thiếu ảnh.</div>
      <label class="field"><span>Cloudflare API token</span><input id="fCfTok" value="${esc(cf.token || '')}"></label>
      <label class="field"><span>Cloudflare Account ID</span><input id="fCfAcc" value="${esc(cf.account || '')}"></label>
      <button class="btn pri" id="fSave">💾 Lưu</button>
      <h3>📣 Quảng cáo</h3>
      <div class="note">Ứng dụng miễn phí nhờ quảng cáo. Quảng cáo không bao giờ chen vào giữa bài học, phiên Live hay phiên dịch. ${esc(window.Ads ? window.Ads.adFreeLabel() : '')}</div>
      <button class="btn pri" id="fAdFree">🎁 Xem 1 video → tắt quảng cáo ${esc(String((window.Ads && window.Ads.cfg.rewardAdFreeHours) || 2))} giờ</button>
      ${window.Ads && window.Ads.privacyRequired ? '<button class="btn" id="fPrivacy">🔒 Tùy chọn quyền riêng tư quảng cáo</button>' : ''}
      <h3>💾 Dữ liệu học tập</h3>
      <div class="note">Toàn bộ tiến độ, từ vựng, lỗi, lịch ôn, bài đã tạo nằm trong CSDL SQLite trên máy. Sao lưu để chuyển sang máy khác.</div>
      <button class="btn" id="fExport">⬇️ Xuất bản sao lưu</button><button class="btn" id="fImport">⬆️ Khôi phục</button>
      <input type="file" id="fFile" accept=".db,.sqlite,application/octet-stream" hidden>
      <h3>ℹ️ Phiên bản</h3><div class="note">English AI Tutor ${esc(BUILD)} · chạy mã bot V15 SMART MINDMAP ngay trên máy (Python/WebAssembly).</div>
      <button class="btn danger" id="fClearChat">🧹 Xóa lịch sử khung chat (không xóa tiến độ học)</button>`, (c) => {
      c.querySelector('#fKeys').onclick = () => { closeSheet(); WebApp.open('/webapp/api-key'); };
      c.querySelector('#fSave').onclick = () => {
        LS.set('app_name', c.querySelector('#fName').value.trim() || 'Bạn');
        const g = c.querySelector('#fGroq').value.trim(); LS.set('app_groq_keys', g ? [g] : []);
        const t = c.querySelector('#fCfTok').value.trim(), a = c.querySelector('#fCfAcc').value.trim();
        LS.set('app_cloudflare', t && a ? [{ token: t, account: a }] : []);
        pushKeys(true); closeSheet(); toast('Đã lưu cài đặt.');
      };
      c.querySelector('#fExport').onclick = exportDb;
      c.querySelector('#fAdFree').onclick = async () => { closeSheet(); if (window.Ads) await window.Ads.watchForAdFree(); };
      if (c.querySelector('#fPrivacy')) c.querySelector('#fPrivacy').onclick = () => { closeSheet(); window.Ads.privacyOptions(); };
      c.querySelector('#fImport').onclick = () => c.querySelector('#fFile').click();
      c.querySelector('#fFile').onchange = (e) => importDb(e.target.files[0]);
      c.querySelector('#fClearChat').onclick = async () => {
        if (!confirm('Xóa toàn bộ tin nhắn trong khung chat? Tiến độ học, từ vựng và lịch ôn vẫn giữ nguyên.')) return;
        const tx = Store.db.transaction('msgs', 'readwrite'); tx.objectStore('msgs').clear(); tx.oncomplete = () => { Chat.msgs = []; Chat.byId.clear(); Chat.renderTail(); closeSheet(); };
      };
    });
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
    if (!confirm('Khôi phục sẽ thay toàn bộ dữ liệu học tập hiện tại bằng bản sao lưu. Tiếp tục?')) return;
    try { await Server.call('import_db', new Uint8Array(await file.arrayBuffer())); toast('Đã khôi phục. Ứng dụng sẽ khởi động lại.'); setTimeout(() => location.reload(), 1200); }
    catch (e) { toast('Không khôi phục được: ' + e.message); }
  }

  // ------------------------------------------------------------- onboarding
  function onboarding() {
    if (LS.get('app_onboarded', false)) return false;
    sheet(`<h2>👋 Chào mừng đến English AI Tutor</h2>
      <div class="note">Ứng dụng là bản đầy đủ của gia sư English Coach AI: chạy hoàn toàn trên điện thoại, không cần máy chủ. Tiến độ học lưu trên máy.</div>
      <label class="field"><span>Bạn muốn giáo viên gọi bạn là gì?</span><input id="oName" placeholder="Ví dụ: Chung" maxlength="40"></label>
      <label class="field"><span>Gemini API key (miễn phí tại aistudio.google.com/apikey)</span><textarea id="oKey" rows="2" placeholder="AIza…"></textarea></label>
      <div class="note">Key chỉ lưu trên máy này và dùng để gọi trực tiếp tới Google. Có thể thêm sau trong ⋮ → Cài đặt.</div>
      <button class="btn pri" id="oGo">Bắt đầu học</button>`, (c) => {
      c.querySelector('#oGo').onclick = () => {
        const name = c.querySelector('#oName').value.trim(); if (name) LS.set('app_name', name);
        const keys = c.querySelector('#oKey').value.split(/[\s,;]+/).map((x) => x.trim()).filter((x) => x.length >= 20);
        if (keys.length) { const cur = appKeys().gemini; localStorage.setItem('english_coach_gemini_keys', JSON.stringify([...new Set(cur.concat(keys))])); }
        LS.set('app_onboarded', true); pushKeys(true); closeSheet();
        Chat.sendText('/start');
      };
    });
    return true;
  }

  // ------------------------------------------------------------------ ready
  async function onReady(m) {
    $('boot').hidden = true;
    Typing.off();
    console.log('runtime ready', m.info, m.ms + 'ms');
    readyResolvers.forEach((r) => r()); readyResolvers = [];
    pushKeys(true);
    const first = !Chat.msgs.length;
    if (!onboarding() && first) Chat.sendText('/start');
    Notify.refresh();
    if (window.Ads) window.Ads.start({ toast }).catch((e) => console.warn('ads', e));
    const App = plugin('App');
    if (App && App.addListener) {
      App.addListener('backButton', () => {
        if (!$('sheet').hidden) { closeSheet(); return; }
        if (WebApp.isOpen()) {
          try { const w = $('waFrame').contentWindow; if (w && w.history.length > 1 && !/\/webapp\/(vip|voice|translator|taobai|hoc_homnay|api-key)\.html/.test(w.location.pathname) && w.location.hash) { w.history.back(); return; } } catch (_) {}
          WebApp.close(); return;
        }
        if (!$('searchBar').hidden) { $('searchClose').click(); return; }
        App.minimizeApp ? App.minimizeApp() : App.exitApp();
      });
      App.addListener('pause', () => Server.call('flush').catch(() => {}));
    }
  }

  // ------------------------------------------------------------------- boot
  async function main() {
    $('btnMenu').onclick = appMenu;
    $('btnOlder').onclick = () => Chat.showOlder();
    setupSearch(); setupComposer();
    try { await Store.open(); await Chat.load(); } catch (e) { console.warn('chat store', e); }
    // Returning learner: show the chat history at once, Python boots in the background
    // (messages typed meanwhile are queued by the worker).
    if (Chat.msgs.length) $('boot').hidden = true;
    Server.start();
    window.addEventListener('pagehide', () => Server.call('flush').catch(() => {}));
  }
  main();
})();
