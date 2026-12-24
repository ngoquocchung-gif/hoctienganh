(function () {
  'use strict';
  const EX = window.EX = window.EX || {};
  const tg = window.AppWebView;
  if (tg) { try { tg.ready(); tg.expand(); } catch (_) {} }
  EX.session = (tg && tg.initData) || 'app-local';

  EX.$ = (id) => document.getElementById(id);
  EX.qs = (sel, root) => (root || document).querySelector(sel);
  EX.qsa = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  EX.esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  EX.nl = (v) => EX.esc(v).replace(/\n/g, '<br>');
  EX.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  EX.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  EX.shuffle = (a) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  EX.pick = (a) => a[Math.floor(Math.random() * a.length)];
  const Lx = (k, v) => window.AppI18n.t(k, v);
  EX.t = Lx;
  EX.fmtTime = (sec) => { sec = Math.max(0, Math.round(sec)); const m = Math.floor(sec / 60), s = sec % 60; return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0'); };
  EX.fmtDate = (t) => { try { return window.AppI18n.fmt.date(t, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (_) { return ''; } };
  EX.words = (t) => String(t || '').trim().split(/\s+/).filter(Boolean).length;
  EX.haptic = (k) => { try { tg && tg.HapticFeedback && tg.HapticFeedback.notificationOccurred(k || 'success'); } catch (_) {} };

  EX.LS = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (_) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; } },
    del(k) { try { localStorage.removeItem(k); } catch (_) {} },
  };
  const IDB_NAME = 'english_coach_exam', IDB_STORE = 'reviews';
  function idb() {
    return new Promise((res, rej) => {
      if (!window.indexedDB) return rej(new Error('no idb'));
      const r = indexedDB.open(IDB_NAME, 1);
      r.onupgradeneeded = () => { const db = r.result; if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE, { keyPath: 'id' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
  }
  EX.reviews = {
    async put(rec) {
      try {
        const db = await idb();
        await new Promise((res, rej) => { const tx = db.transaction(IDB_STORE, 'readwrite'); tx.objectStore(IDB_STORE).put(rec); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
        const all = await EX.reviews.keys();
        const old = [];
        [[all.filter((x) => x.exam !== 'thpt'), 30], [all.filter((x) => x.exam === 'thpt'), 40]].forEach(([g, max]) => {
          if (g.length > max) old.push(...g.sort((a, b) => (a.at || 0) - (b.at || 0)).slice(0, g.length - max));
        });
        if (old.length) await new Promise((res) => { const tx = db.transaction(IDB_STORE, 'readwrite'); old.forEach((o) => tx.objectStore(IDB_STORE).delete(o.id)); tx.oncomplete = res; tx.onerror = res; });
        db.close();
      } catch (_) {}
    },
    async get(id) {
      try { const db = await idb(); const v = await new Promise((res) => { const q = db.transaction(IDB_STORE).objectStore(IDB_STORE).get(id); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); }); db.close(); return v; } catch (_) { return null; }
    },
    async keys() {
      try { const db = await idb(); const v = await new Promise((res) => { const out = []; const c = db.transaction(IDB_STORE).objectStore(IDB_STORE).openCursor(); c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ id: cur.value.id, at: cur.value.at, exam: (cur.value.attempt && cur.value.attempt.exam) || '' }); cur.continue(); } else res(out); }; c.onerror = () => res(out); }); db.close(); return v; } catch (_) { return []; }
    },
  };

  EX.profile = { level: '', goal: '', target_level: '' };
  EX.loadProfile = async function () {
    try {
      const r = await fetch('/api/vip/access', { headers: { 'X-App-Session': EX.session, Accept: 'application/json' } });
      const d = await r.json().catch(() => ({}));
      if (r.ok && d.ok && d.profile) EX.profile = Object.assign({}, EX.profile, d.profile);
    } catch (_) {}
    return EX.profile;
  };

  EX.keys = function () {
    let k = [];
    try { k = JSON.parse(localStorage.getItem('english_coach_gemini_keys') || '[]'); } catch (_) {}
    return (Array.isArray(k) ? k : []).map((x) => String(x).trim()).filter(Boolean).slice(0, 1);
  };
  const MODELS = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
  const TTS_MODELS = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts'];
  const APP_MODELS = (tg && tg.models) || null;
  function pickModels(cat, profile, fallback) {
    const out = [];
    const add = (l) => (l || []).forEach((m) => { if (m && !out.includes(m)) out.push(m); });
    try { if (APP_MODELS) { add(APP_MODELS.pick(cat, profile)); if (profile !== 'lite') add(APP_MODELS.pick(cat, 'lite')); } } catch (_) {}
    add(fallback);
    return out;
  }
  function usage(f, m, ok) { try { tg && tg.usage && tg.usage.count(f, m, ok); } catch (_) {} }
  function report(m, ok, st, cat, msg) { try { APP_MODELS && APP_MODELS.report(m, ok, st, cat, msg); } catch (_) {} }
  const TECH_RX = /HTTP\s*\d{3}|gemini|googleapis|\bmodels?\/|\bAPI\b|JSON|\btoken|undefined|\bnull\b|(?:Type|Reference|Syntax|Range)Error|Unexpected|Failed to|AIza/i;
  const RETRY_RX = /401|403|429|quota|rate.?limit|resource_exhausted|overloaded|unavailable|503|500|502|504|deadline|JSON|AI_NO/i;

  function parseJson(text) {
    let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    try { return JSON.parse(t); } catch (_) {}
    const a = t.indexOf('{'), b = t.lastIndexOf('}');
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (_) {} }
    throw new Error('AI_BAD_JSON');
  }
  EX.parseJson = parseJson;

  EX.friendly = function (e) {
    const m = String((e && e.message) || e || '');
    if (/no key/i.test(m)) return Lx('wp.no_key');
    if (/^AI_/.test(m)) return Lx('wp.ai_fail');
    if (/429|quota|rate.?limit|resource_exhausted/i.test(m)) return Lx('wp.rate');
    if (/401|403|api.?key|permission/i.test(m)) return Lx('wp.bad_key');
    if (/Failed to fetch|NetworkError|network|offline/i.test(m)) return Lx('wp.offline');
    if (/503|overloaded|unavailable/i.test(m)) return Lx('wp.overload');
    return !m || (e && e.invalid) || TECH_RX.test(m) ? Lx('wp.error') : m.slice(0, 260);
  };

  EX.ai = async function (prompt, opt) {
    opt = opt || {};
    const keys = EX.keys();
    if (!keys.length) throw new Error('no key');
    const models = pickModels('text', opt.profile || 'lite', MODELS);
    let last = null;
    for (let round = 0; round < 2; round++) {
      for (const model of models) {
        for (const key of EX.shuffle(keys)) {
          try {
            const parts = [{ text: String(prompt) }];
            (opt.audio || []).forEach((a) => { if (a && a.data) { if (a.label) parts.push({ text: a.label }); parts.push({ inline_data: { mime_type: a.mime, data: a.data } }); } });
            const body = { contents: (opt.history || []).map((h) => ({ role: h.role, parts: [{ text: String(h.text) }] })).concat({ role: 'user', parts }), generationConfig: { temperature: opt.temperature != null ? opt.temperature : (opt.json ? 0.4 : 0.7), maxOutputTokens: opt.maxTokens || (opt.json ? 16384 : 4096) } };
            if (opt.json) body.generationConfig.responseMimeType = 'application/json';
            if (opt.system) body.systemInstruction = { parts: [{ text: String(opt.system) }] };
            const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
              method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: opt.signal,
            });
            const d = await r.json().catch(() => ({}));
            usage('webapp_text', model, r.ok);
            if (!r.ok) { report(model, false, r.status, 'text', d && d.error && d.error.message); throw new Error('Gemini HTTP ' + r.status + ': ' + String((d && d.error && d.error.message) || 'API error').slice(0, 200)); }
            const out = ((d && d.candidates) || []).flatMap((c) => (c && c.content && c.content.parts) || []).map((p) => (p && p.text) || '').filter(Boolean).join('\n').trim();
            if (!out) throw new Error('AI_NO_CONTENT');
            if (!opt.json) return out;
            const j = parseJson(out);
            if (opt.validate) opt.validate(j);
            return j;
          } catch (e) {
            last = e;
            if (opt.signal && opt.signal.aborted) throw e;
            if (!RETRY_RX.test(String(e.message)) && !(e && e.invalid)) throw e;
          }
        }
      }
      if (last && /429|quota|rate.?limit|resource_exhausted/i.test(String(last.message))) await EX.sleep(2500);
    }
    throw last || new Error('AI_NO_ANSWER');
  };
  EX.invalid = function (msg) { const e = new Error(msg); e.invalid = true; return e; };

  function pcmToWav(bytes, rate, ch) {
    rate = rate || 24000; ch = ch || 1;
    const buf = new ArrayBuffer(44 + bytes.length), v = new DataView(buf);
    const wr = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    wr(0, 'RIFF'); v.setUint32(4, 36 + bytes.length, true); wr(8, 'WAVE'); wr(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); wr(36, 'data'); v.setUint32(40, bytes.length, true);
    new Uint8Array(buf, 44).set(bytes);
    return new Blob([buf], { type: 'audio/wav' });
  }
  async function mergeAudio(blobs) {
    if (blobs.length === 1) return blobs[0];
    const C = window.AudioContext || window.webkitAudioContext;
    if (!C) return blobs[0];
    const ctx = new C(); const dec = [];
    for (const b of blobs) dec.push(await ctx.decodeAudioData(await b.arrayBuffer()));
    const rate = dec[0].sampleRate, gap = Math.round(rate * 0.35);
    const total = dec.reduce((n, x) => n + x.length + gap, 0);
    const pcm = new Int16Array(total); let off = 0;
    for (const a of dec) { const src = a.getChannelData(0); for (let i = 0; i < src.length; i++) { const x = Math.max(-1, Math.min(1, src[i])); pcm[off + i] = x < 0 ? x * 0x8000 : x * 0x7fff; } off += a.length + gap; }
    try { await ctx.close(); } catch (_) {}
    return pcmToWav(new Uint8Array(pcm.buffer), rate, 1);
  }
  EX.mergeAudio = mergeAudio;
  function splitText(text, max) {
    const lines = String(text || '').split(/\n+/).map((x) => x.trim()).filter(Boolean);
    const out = []; let cur = '';
    for (const l of lines) {
      if ((cur + '\n' + l).length > max && cur) { out.push(cur); cur = l; } else cur = cur ? cur + '\n' + l : l;
      while (cur.length > max) { let cut = cur.lastIndexOf('. ', max); if (cut < max * 0.5) cut = cur.lastIndexOf(' ', max); if (cut < 1) cut = max; out.push(cur.slice(0, cut + 1).trim()); cur = cur.slice(cut + 1).trim(); }
    }
    if (cur) out.push(cur);
    return out;
  }
  const richModel = (m) => { const x = /gemini-(\d+)(?:\.(\d+))?/.exec(String(m).toLowerCase()); return !!x && (+x[1] > 3 || (+x[1] === 3 && +(x[2] || 0) >= 8)); };
  function ttsParts(turns, style, rich) {
    if (rich) return turns.map((t) => { const meta = {}; if (t.s) meta.speaker = t.s; if (style) meta.style = style; const p = { text: t.t }; if (Object.keys(meta).length) p.speech_metadata = meta; return p; });
    const tags = [...new Set(turns.map((t) => t.s).filter(Boolean))];
    if (tags.length < 2) return [{ text: turns.map((t) => t.t).join('\n') }];
    return [{ text: 'TTS the following conversation between ' + tags.join(' and ') + ':\n' + turns.map((t) => t.s + ': ' + t.t).join('\n') }];
  }
  EX.ttsParts = ttsParts;
  async function ttsCall(turns, speechConfig, style) {
    const keys = EX.keys();
    if (!keys.length) throw new Error('no key');
    const models = pickModels('tts', 'lite', TTS_MODELS);
    let last = null;
    for (const model of models) {
      for (const key of EX.shuffle(keys)) {
        for (const rich of richModel(model) ? [true, false] : [false]) {
          try {
            const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent', {
              method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
              body: JSON.stringify({ contents: [{ role: 'user', parts: ttsParts(turns, style, rich) }], generationConfig: { responseModalities: ['AUDIO'], speechConfig } }),
            });
            const d = await r.json().catch(() => ({}));
            usage('webapp_tts', model, r.ok);
            if (!r.ok) throw new Error('Gemini TTS HTTP ' + r.status + ': ' + String((d && d.error && d.error.message) || '').slice(0, 160));
            const p = ((d && d.candidates && d.candidates[0] && d.candidates[0].content && d.candidates[0].content.parts) || []).find((x) => x && x.inlineData && x.inlineData.data);
            if (!p) throw new Error('AI_NO_AUDIO');
            const b = Uint8Array.from(atob(p.inlineData.data), (c) => c.charCodeAt(0));
            const mt = p.inlineData.mimeType || 'audio/wav';
            return /audio\/(l16|pcm|linear16)/i.test(mt) ? pcmToWav(b, Number((mt.match(/rate=(\d+)/) || [])[1]) || 24000, 1) : new Blob([b], { type: mt });
          } catch (e) { last = e; if (!(rich && /HTTP 400/.test(String(e.message)))) break; }
        }
      }
    }
    throw last || new Error('AI_NO_AUDIO');
  }
  EX.VOICES = { male: ['Puck', 'Charon', 'Orus', 'Fenrir'], female: ['Kore', 'Aoede', 'Leda', 'Achernar'] };
  EX.tts = async function (text, opt) {
    opt = opt || {};
    const voice = opt.voice || EX.pick(EX.VOICES.female);
    const parts = splitText(text, 2400);
    const blobs = [];
    for (const t of parts) blobs.push(await ttsCall([{ s: '', t }], { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } }, languageCode: opt.lang || 'en-GB' }, opt.style || ''));
    return mergeAudio(blobs);
  };
  EX.ttsDialogue = async function (script, speakers, style) {
    const raw = String(script || '').trim();
    const rx = /^\s*\[(S\d)\]\s*:?\s*/i;
    const turns = raw.split(/\n+/).map((l) => l.trim()).filter(Boolean).map((l) => { const m = l.match(rx); return m ? { s: m[1].toUpperCase(), t: l.replace(rx, '').trim() } : { s: '', t: l }; }).filter((x) => x.t);
    const tags = [...new Set(turns.map((x) => x.s).filter(Boolean))];
    const sp = {}; const used = { male: 0, female: 0 };
    tags.forEach((t, i) => {
      const info = (speakers || []).find((x) => String(x.tag || '').toUpperCase() === t) || {};
      const g = /^f/i.test(info.gender || '') ? 'female' : /^m/i.test(info.gender || '') ? 'male' : (i % 2 ? 'female' : 'male');
      sp[t] = EX.VOICES[g][used[g]++ % EX.VOICES[g].length];
    });
    const baseStyle = style || 'natural, clear, moderately slow (about 0.9x)';
    if (tags.length < 2) return EX.tts(turns.map((x) => x.t).join('\n'), { voice: EX.VOICES.female[0], style: baseStyle });
    if (tags.length === 2) {
      try {
        const conf = { multiSpeakerVoiceConfig: { speakerVoiceConfigs: tags.map((t) => ({ speaker: t, voiceConfig: { prebuiltVoiceConfig: { voiceName: sp[t] } } })) } };
        const chunks = []; let cur = [], size = 0;
        for (const x of turns) { const y = { s: x.s || tags[0], t: x.t }; if (size + y.t.length > 2400 && cur.length) { chunks.push(cur); cur = []; size = 0; } cur.push(y); size += y.t.length + 4; }
        if (cur.length) chunks.push(cur);
        const blobs = [];
        for (const c of chunks) blobs.push(await ttsCall(c, conf, baseStyle));
        return mergeAudio(blobs);
      } catch (_) {  }
    }
    const blobs = [];
    let cur = null, buf = [];
    const flush = async () => { if (buf.length) blobs.push(await ttsCall([{ s: '', t: buf.join('\n') }], { voiceConfig: { prebuiltVoiceConfig: { voiceName: sp[cur] || EX.VOICES.female[0] } }, languageCode: 'en-GB' }, baseStyle)); buf = []; };
    for (const x of turns) { const s = x.s || cur || tags[0]; if (s !== cur) { await flush(); cur = s; } buf.push(x.t); }
    await flush();
    return mergeAudio(blobs);
  };
  EX.canSpeak = () => !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
  EX.speak = function (text, lang, gender) {
    return new Promise((res) => {
      if (!EX.canSpeak()) return res(false);
      try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance(String(text || ''));
        u.lang = lang || 'en-GB'; u.rate = 0.95; u.gender = gender || '';
        const v = speechSynthesis.getVoices().find((x) => /^en(-|_)GB/i.test(x.lang)) || speechSynthesis.getVoices().find((x) => /^en/i.test(x.lang));
        if (v) u.voice = v;
        u.onend = () => res(true); u.onerror = () => res(false);
        speechSynthesis.speak(u);
        setTimeout(() => res(true), Math.min(20000, 1500 + String(text || '').length * 90));
      } catch (_) { res(false); }
    });
  };
  EX.stopSpeak = () => { try { window.speechSynthesis && speechSynthesis.cancel(); } catch (_) {} };

  EX.b64 = async function (blob) {
    const bytes = new Uint8Array(await blob.arrayBuffer()); let out = '';
    for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(out);
  };
  EX.recorder = async function () {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const rec = new MediaRecorder(stream); const chunks = []; const t0 = Date.now();
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.start(1000);
    return {
      t0,
      stop() {
        return new Promise((res) => {
          rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); const mime = (rec.mimeType || 'audio/webm').split(';')[0]; res({ blob: new Blob(chunks, { type: mime }), mime, seconds: (Date.now() - t0) / 1000 }); };
          try { rec.state !== 'inactive' ? rec.stop() : rec.onstop(); } catch (_) { rec.onstop(); }
        });
      },
      cancel() { try { rec.state !== 'inactive' && rec.stop(); } catch (_) {} stream.getTracks().forEach((t) => t.stop()); },
    };
  };

  let toastT = null;
  EX.toast = function (msg, kind) {
    let el = EX.$('exToast');
    if (!el) { el = document.createElement('div'); el.id = 'exToast'; el.className = 'ex-toast'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.className = 'ex-toast show ' + (kind || ''); el.textContent = msg;
    clearTimeout(toastT); toastT = setTimeout(() => { el.className = 'ex-toast'; }, 3200);
  };
  EX.sheet = function (html, opt) {
    opt = opt || {};
    EX.closeSheet();
    const wrap = document.createElement('div');
    wrap.className = 'ex-sheet-wrap'; wrap.id = 'exSheet';
    wrap.innerHTML = '<div class="ex-sheet' + (opt.wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + (opt.title ? '<div class="ex-sheet-h"><b>' + EX.esc(opt.title) + '</b><button class="ex-x" data-close aria-label="' + EX.esc(Lx('wp.close')) + '">✕</button></div>' : '') + '<div class="ex-sheet-b">' + html + '</div></div>';
    wrap.addEventListener('click', (e) => { if (e.target === wrap || e.target.closest('[data-close]')) { EX.closeSheet(); opt.onClose && opt.onClose(); } });
    document.body.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));
    return wrap.querySelector('.ex-sheet-b');
  };
  EX.closeSheet = function () { const w = EX.$('exSheet'); if (w) w.remove(); };
  EX.backSheet = function () {
    const w = EX.$('exSheet'); if (!w) return false;
    const no = w.querySelector('[data-no]');
    if (no) no.click(); else w.click();
    if (EX.$('exSheet') === w) EX.closeSheet();
    return true;
  };
  EX.go = (to) => { if ((location.hash || '#/') === to) window.dispatchEvent(new Event('hashchange')); else location.hash = to; };
  EX.trail = function (skip) {
    const list = []; let at = location.hash || '#/';
    window.addEventListener('hashchange', () => {
      const to = location.hash || '#/'; if (to === at) return;
      if (to === '#/') list.length = 0;
      else if (list[list.length - 1] === to) list.pop();
      else if (!skip.test(at)) list.push(at);
      at = to;
    });
    return { back() { if (!list.length) return false; location.hash = list[list.length - 1]; return true; } };
  };
  EX.confirm = function (title, msg, okText, danger) {
    return new Promise((res) => {
      const b = EX.sheet('<p class="ex-p">' + EX.nl(msg) + '</p><div class="ex-row end"><button class="ex-btn ghost" data-no>' + EX.esc(Lx('wp.cancel')) + '</button><button class="ex-btn ' + (danger ? 'danger' : 'pri') + '" data-yes>' + EX.esc(okText || Lx('wp.ok')) + '</button></div>', { title, onClose: () => res(false) });
      b.querySelector('[data-no]').onclick = () => { EX.closeSheet(); res(false); };
      b.querySelector('[data-yes]').onclick = () => { EX.closeSheet(); res(true); };
    });
  };
  EX.ring = function (value, max, label, sub, size) {
    size = size || 132; const r = size / 2 - 9, c = 2 * Math.PI * r, p = Math.max(0, Math.min(1, (Number(value) || 0) / max));
    return '<div class="ex-ring" style="width:' + size + 'px;height:' + size + 'px"><svg viewBox="0 0 ' + size + ' ' + size + '" aria-hidden="true"><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" class="trk"/><circle cx="' + size / 2 + '" cy="' + size / 2 + '" r="' + r + '" class="val" stroke-dasharray="' + (c * p).toFixed(1) + ' ' + c.toFixed(1) + '" transform="rotate(-90 ' + size / 2 + ' ' + size / 2 + ')"/></svg><div class="ex-ring-t"><b>' + EX.esc(label) + '</b>' + (sub ? '<small>' + EX.esc(sub) + '</small>' : '') + '</div></div>';
  };
  EX.spark = function (vals, min, max, w, h) {
    vals = (vals || []).filter((v) => v != null && !isNaN(v)); w = w || 260; h = h || 56;
    if (vals.length < 2) return '';
    const sx = (i) => 6 + i * (w - 12) / (vals.length - 1), sy = (v) => h - 6 - ((v - min) / ((max - min) || 1)) * (h - 12);
    const pts = vals.map((v, i) => sx(i).toFixed(1) + ',' + sy(v).toFixed(1)).join(' ');
    return '<svg class="ex-spark" viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><polyline points="' + pts + '"/>' + vals.map((v, i) => '<circle cx="' + sx(i).toFixed(1) + '" cy="' + sy(v).toFixed(1) + '" r="3"/>').join('') + '</svg>';
  };
  EX.bar = function (p, cls) { return '<span class="ex-bar ' + (cls || '') + '"><i style="width:' + Math.round(Math.max(0, Math.min(1, p)) * 100) + '%"></i></span>'; };
  EX.loading = function (host, title, steps) {
    host.innerHTML = '<div class="ex-load"><div class="ex-spin" aria-hidden="true"></div><b>' + EX.esc(title) + '</b><ol>' + (steps || []).map((s, i) => '<li data-i="' + i + '">' + EX.esc(s) + '</li>').join('') + '</ol><small class="muted">' + EX.esc(Lx('wp.gen_note')) + '</small></div>';
    let i = 0; const lis = EX.qsa('li', host);
    const mark = () => lis.forEach((li, j) => { li.className = j < i ? 'done' : j === i ? 'now' : ''; });
    mark();
    const t = setInterval(() => { if (i < lis.length - 1) { i++; mark(); } }, 6500);
    return { step(n) { i = Math.min(n, lis.length - 1); mark(); }, stop() { clearInterval(t); } };
  };
  EX.errorBox = function (host, e, retry) {
    host.innerHTML = '<div class="ex-err"><b>' + EX.esc(Lx('wp.gen_fail')) + '</b><p>' + EX.esc(EX.friendly(e)) + '</p><div class="ex-row"><button class="ex-btn pri" data-retry>' + EX.esc(Lx('wp.retry')) + '</button><button class="ex-btn ghost" data-home>' + EX.esc(Lx('wp.exam_home')) + '</button></div></div>';
    const r = host.querySelector('[data-retry]'); if (r) r.onclick = retry;
    host.querySelector('[data-home]').onclick = () => EX.go('#/');
  };

  const live = new Set();
  EX.onCleanup = (fn) => { live.add(fn); return fn; };
  EX.cleanup = () => { live.forEach((fn) => { try { fn(); } catch (_) {} }); live.clear(); try { EX.qsa('audio').forEach((a) => a.pause()); } catch (_) {} EX.stopSpeak(); };
  EX.countdown = function (endsAt, onTick, onEnd) {
    let done = false;
    const stop = () => { done = true; clearInterval(t); live.delete(stop); };
    const tick = () => { if (done) return; const s = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000)); onTick && onTick(s); if (s <= 0 && !done) { stop(); onEnd && onEnd(); } };
    const t = setInterval(tick, 500); live.add(stop); tick();
    return { stop };
  };

  EX.norm = function (v) {
    return String(v == null ? '' : v).toLowerCase().replace(/[‘’`]/g, "'").replace(/[“”]/g, '"').replace(/[.,!?;:"()]/g, ' ').replace(/\s+/g, ' ').trim();
  };
  const TFNG = { t: 'true', true: 'true', f: 'false', false: 'false', ng: 'not given', 'not given': 'not given', notgiven: 'not given', y: 'yes', yes: 'yes', n: 'no', no: 'no' };
  EX.sameAnswer = function (given, q) {
    const g = EX.norm(given); if (!g) return false;
    const list = [q.answer].concat(Array.isArray(q.alts) ? q.alts : []).map(EX.norm).filter(Boolean);
    if (q.type === 'tfng' || q.type === 'ynng') return list.some((a) => (TFNG[a] || a) === (TFNG[g] || g));
    if (list.includes(g)) return true;
    const strip = (s) => s.replace(/^(the|a|an) /, '').replace(/(\d),(\d)/g, '$1$2');
    return list.some((a) => strip(a) === strip(g));
  };
  const BAND_TABLE = {
    listening: [[39, 9], [37, 8.5], [35, 8], [32, 7.5], [30, 7], [26, 6.5], [23, 6], [18, 5.5], [16, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]],
    reading_ac: [[39, 9], [37, 8.5], [35, 8], [33, 7.5], [30, 7], [27, 6.5], [23, 6], [19, 5.5], [15, 5], [13, 4.5], [10, 4], [8, 3.5], [6, 3], [4, 2.5]],
    reading_gt: [[40, 9], [39, 8.5], [37, 8], [36, 7.5], [34, 7], [32, 6.5], [30, 6], [27, 5.5], [23, 5], [19, 4.5], [15, 4], [12, 3.5], [9, 3], [6, 2.5]],
  };
  EX.bandFromRaw = function (correct, total, kind) {
    if (!total) return 0;
    const raw40 = Math.round(correct / total * 40);
    for (const [min, band] of BAND_TABLE[kind] || BAND_TABLE.listening) if (raw40 >= min) return band;
    return raw40 > 0 ? 2 : 0;
  };
  EX.overallBand = function (bands) {
    const v = bands.filter((x) => typeof x === 'number' && !isNaN(x)); if (!v.length) return null;
    return Math.round(v.reduce((a, b) => a + b, 0) / v.length * 2) / 2;
  };
  EX.halfBand = (x) => { x = Number(x) || 0; return Math.max(0, Math.min(9, Math.round(x * 2) / 2)); };

  EX.lang = function () {
    try {
      const I = window.AppI18n; const c = (I && I.support && I.support()) || 'en'; const i = I && I.info ? I.info(c) : null;
      return { code: c, en: (i && i.english) || (c === 'en' ? 'English' : c), native: (i && i.native) || c };
    } catch (_) { return { code: 'en', en: 'English', native: 'English' }; }
  };
  EX.langNote = function () {
    const L = EX.lang();
    return 'Explanation language: ' + L.en + (L.code === 'en' ? ' (simple, level-appropriate English)' : ' (' + L.native + ')') +
      '. Every JSON field whose name ends in _vi is a historical name: write it directly in natural ' + L.en +
      ', as a native-speaking teacher would, never translated from another language. Keep English quotes, answers, transcripts, model answers and corrected sentences in English.';
  };
  EX.explainVoice = function () {
    const L = EX.lang(); const I = window.AppI18n; const info = I && I.info ? I.info(L.code) : null;
    return { vi: L.code === 'vi', lang: (info && info.voice) || 'en-US', style: 'warm, friendly teacher; clear, moderate pace' };
  };
  EX.speakable = function (value) {
    const w = (x) => /^[\w.,]+$/.test(x.trim()) ? x.trim() : '(' + x.trim() + ')';
    let t = String(value || '');
    for (let k = 0; k < 3; k++) t = t.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a, b) => w(a) + '/' + w(b));
    for (let k = 0; k < 2; k++) t = t.replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a) => '√' + w(a));
    t = t.replace(/\\text\s*\{([^{}]*)\}/g, '$1').replace(/\^\{?2\}?(?!\d)/g, '²').replace(/\^\{?3\}?(?!\d)/g, '³').replace(/\^\{([^{}]*)\}/g, '^$1')
      .replace(/\\(cdot|times)\b/g, '×').replace(/\\div\b/g, '÷').replace(/\\(le|leq)\b/g, '≤').replace(/\\(ge|geq)\b/g, '≥').replace(/\\(ne|neq)\b/g, '≠')
      .replace(/\\pi\b/g, 'π').replace(/\\pm\b/g, '±').replace(/\\(left|right)\b/g, '').replace(/\\[a-zA-Z]+/g, ' ').replace(/\\/g, ' ')
      .replace(/[{}$`]/g, '').replace(/\*+/g, '').replace(/^\s*(#+|>|[-•]\s)\s*/gm, '').replace(/[ \t]+/g, ' ');
    return t.split('\n').map((x) => x.trim()).filter(Boolean).join('\n');
  };
  EX.levelGuide = function (lv) {
    lv = String(lv || EX.profile.level || 'B1').toUpperCase();
    const S = EX.lang().en;
    const g = {
      A1: 'Learner CEFR A1: every explanation_vi must be very simple ' + S + ', 4-6 short sentences: what the question asks, the key words and their meaning, where the clue is, why the answer is right and why the tempting option is wrong.',
      A2: 'Learner CEFR A2: explanation_vi in simple ' + S + ', 3-5 sentences: key words with meaning, the clue, why right, the main trap.',
      B1: 'Learner CEFR B1: explanation_vi in clear ' + S + ', 2-4 sentences: the clue (quote a few words), the reasoning and the trap.',
      B2: 'Learner CEFR B2: explanation_vi in concise ' + S + ', 2-3 sentences focusing on paraphrase, inference and distractors.',
      C1: 'Learner CEFR C1: explanation_vi concise ' + S + ', 1-2 sentences of high-value insight (nuance, paraphrase, logic).',
      C2: 'Learner CEFR C2: explanation_vi very concise ' + S + ', only the subtle point.',
    };
    return (g[lv] || g.B1) + ' ' + EX.langNote();
  };
  EX.freshTopic = function (key, pool) {
    const k = 'exam_recent_' + key; let recent = EX.LS.get(k, []);
    const avail = pool.filter((x) => !recent.includes(x));
    const t = EX.pick(avail.length ? avail : pool);
    recent = [t].concat(recent.filter((x) => x !== t)).slice(0, 6); EX.LS.set(k, recent);
    return { topic: t, avoid: recent.slice(1, 5), seed: Math.random().toString(36).slice(2, 8) };
  };

  const HIST = 'exam_history_v1';
  EX.history = {
    all() { return EX.LS.get(HIST, []); },
    add(rec) {
      const h = EX.history.all(); h.unshift(rec);
      let a = 0, b = 0;
      EX.LS.set(HIST, h.filter((x) => (x && x.exam === 'thpt' ? ++b <= 120 : ++a <= 120)));
    },
    of(exam) { return EX.history.all().filter((x) => x.exam === exam); },
  };
  (function migrateOld() {
    if (EX.LS.get('exam_migrated_v1', false)) return;
    const out = EX.history.all();
    const toTs = (s) => { const t = Date.parse(s); return isNaN(t) ? Date.now() : t; };
    EX.LS.get('english_coach_ielts_history_v2', []).forEach((x) => {
      const kind = String(x.type || '').toLowerCase().replace(/\s+/g, '');
      const k = /listening/.test(kind) ? 'listening' : /reading/.test(kind) ? 'reading' : /writing/.test(kind) ? 'writing' : /speaking/.test(kind) ? 'speaking' : 'mock';
      out.push({ id: 'old-' + EX.uid(), exam: 'ielts', kind: k, title: 'IELTS ' + (x.type || ''), at: toTs(x.time), band: Number(x.score) || 0, detail: x.detail || '', legacy: true });
    });
    EX.LS.get('english_coach_sat_history_v1', []).forEach((x) => {
      out.push({ id: 'old-' + EX.uid(), exam: 'sat', kind: 'sat_full', title: Lx('ex.legacy_sat'), at: toTs(x.at), total: Number(x.total) || 0, rw: Number(x.rw) || 0, math: Number(x.math) || 0, detail: x.note || '', legacy: true });
    });
    out.sort((a, b) => (b.at || 0) - (a.at || 0));
    EX.LS.set(HIST, out.slice(0, 120)); EX.LS.set('exam_migrated_v1', true);
  })();

  EX.learning = function (A, rec) {
    try {
      const LE = window.LearningEvents;
      if (!LE || !A || !A.id || !rec) return 0;
      const at = rec.at || Date.now();
      const module = A.exam === 'sat' ? 'exam_sat' : A.exam === 'thpt' ? 'exam_thpt' : 'exam_ielts';
      const evs = [];
      const add = (part, o) => evs.push(Object.assign({ event_id: 'exam:' + A.id + ':' + part, source_module: module, source_ref: A.id + ':' + part,
        target_type: 'exam_section', target_key: String(A.kind || A.exam) + ':' + part, outcome: 'completed', occurred_at: at }, o));
      const num = (v) => (typeof v === 'number' && isFinite(v) ? v : null);
      if (A.exam === 'thpt') {
        const by = rec.bySkill || {}, mock = A.kind === 'mock';
        const MAP = { reading: 'reading', inference: 'reading', vocabulary: 'vocabulary', grammar: 'grammar', ordering: 'writing' };
        const sum = {};
        Object.keys(MAP).forEach((k) => { if (by[k] && num(by[k].n)) { const t = sum[MAP[k]] = sum[MAP[k]] || { ok: 0, n: 0 }; t.ok += by[k].ok || 0; t.n += by[k].n; } });
        Object.keys(sum).forEach((sk) => add(sk, { activity_type: mock ? 'exam_section_complete' : 'drill_complete', target_type: mock ? 'exam_section' : 'drill', skill: sk, score: sum[sk].ok, max_score: sum[sk].n,
          metadata: { exam: 'thpt', kind: A.kind, section: sk, correct_count: sum[sk].ok, question_count: sum[sk].n } }));
        if (mock && num(rec.score) != null) add('overall', { activity_type: 'exam_complete', target_type: 'exam', skill: 'general', score: rec.score, max_score: 10,
          duration_seconds: num(rec.duration) != null ? Math.min(rec.duration, 6 * 3600) : undefined, metadata: { exam: 'thpt', kind: 'mock', mode: A.layout || '', correct_count: rec.correct || 0, question_count: rec.total || 0 } });
      } else if (A.exam === 'sat') {
        const r = A.result || {};
        const sec = r.sections || {};
        if (sec.rw && num(sec.rw.score) != null) add('rw', { activity_type: 'exam_section_complete', skill: 'reading', score: sec.rw.score, max_score: 800, metadata: { exam: 'sat', section: 'rw', kind: A.kind } });
        if (sec.math && num(sec.math.score) != null) add('math', { activity_type: 'exam_section_complete', skill: 'math', score: sec.math.score, max_score: 800, metadata: { exam: 'sat', section: 'math', kind: A.kind } });
        if (r.drill && num(r.drill.total)) {
          const dm = (A.modules || []).find((m) => m.drill); const part = dm && dm.section === 'math' ? 'math' : 'rw';
          add('drill', { activity_type: 'drill_complete', skill: part === 'math' ? 'math' : 'reading', score: r.drill.correct || 0, max_score: r.drill.total, metadata: { exam: 'sat', section: part, domain: String(r.drill.domain || ''), kind: A.kind } });
        }
      } else {
        (A.sections || []).forEach((s) => {
          const r = s && s.result; if (!r || num(r.band) == null || !['listening', 'reading', 'writing', 'speaking'].includes(s.kind)) return;
          const meta = { exam: 'ielts', section: s.kind, kind: A.kind, band: r.band };
          if (num(r.correct) != null && num(r.total)) { meta.correct_count = r.correct; meta.question_count = r.total; }
          add(s.kind, { activity_type: 'exam_section_complete', skill: s.kind, score: r.band, max_score: 9, metadata: meta });
        });
        if (A.kind === 'mock' && num(rec.band) != null) add('overall', { activity_type: 'exam_complete', skill: 'general', score: rec.band, max_score: 9, metadata: { exam: 'ielts', kind: 'mock', bands: rec.bands || {} } });
      }
      evs.forEach((e) => LE.record(e));
      return evs.length;
    } catch (_) { return 0; }
  };

  const ACTIVE = 'exam_active_v1', HOLD = 'exam_active_hold_v1';
  EX.active = {
    get() { return EX.LS.get(ACTIVE, null); },
    save(a) { if (!a || a.finished) return; a.savedAt = Date.now(); if (!EX.LS.set(ACTIVE, a)) {  } },
    clear() { EX.LS.del(ACTIVE); },
    held() { return EX.LS.get(HOLD, null); },
    hold(a) { if (a && !a.finished) EX.LS.set(HOLD, a); },
    release() { const h = EX.LS.get(HOLD, null); EX.LS.del(HOLD); return h; },
  };
})();
