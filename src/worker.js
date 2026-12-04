/* English AI Tutor – Python runtime worker.
 * Runs the bot (Pyodide + SQLite) off the UI thread. Messages:
 *   in : {type:'boot'|'keys'|'update'|'http'|'call'|'bridge_res', ...}
 *   out: {type:'progress'|'ready'|'chat'|'http_res'|'update_res'|'call_res'|'bridge'|'log'|'fatal', ...}
 */
/* global loadPyodide, IDBFS */
'use strict';
importScripts('vendor/pyodide/pyodide.js');

let py = null;
let rt = null;
let ready = false;
const queue = [];
const pending = new Map();
let seq = 0;
let dirty = false;
let syncing = false;

function post(msg, transfer) { self.postMessage(msg, transfer || []); }
function progress(step, text) { post({ type: 'progress', step, text }); }

function toU8(x) {
  if (x == null) return null;
  if (x instanceof Uint8Array) return x;
  if (typeof x.toJs === 'function') { const v = x.toJs(); return v instanceof Uint8Array ? v.slice() : new Uint8Array(v); }
  if (x instanceof ArrayBuffer) return new Uint8Array(x);
  return new Uint8Array(x);
}

// ---------------------------------------------------------------- persistence
function syncfs(populate) {
  return new Promise((resolve) => py.FS.syncfs(populate, (err) => { if (err) post({ type: 'log', level: 'warn', text: 'syncfs ' + err }); resolve(); }));
}
async function flush() {
  if (!dirty || syncing || !py) return;
  syncing = true; dirty = false;
  try { await syncfs(false); } finally { syncing = false; }
  if (dirty) setTimeout(flush, 300);
}
function markDirty() { dirty = true; setTimeout(flush, 400); }
setInterval(() => { if (ready) { dirty = true; flush(); } }, 15000);

// ------------------------------------------------------------------- bridges
function b64(u8) {
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  return btoa(s);
}
function unb64(str) {
  const bin = atob(str); const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Gemini Live one-shot: send the learner's PCM16k clip, collect the spoken answer (PCM24k). */
function liveOneShot(meta, pcm) {
  return new Promise((resolve) => {
    const url = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=' + encodeURIComponent(meta.key);
    let ws;
    const chunks = []; let total = 0; const inT = []; const outT = []; const texts = [];
    let rate = 24000; let done = false; let setupOk = false; let idleTimer = null;
    const finish = (error) => {
      if (done) return; done = true;
      clearTimeout(hard); clearTimeout(idleTimer);
      try { ws && ws.close(); } catch (_) {}
      const audio = new Uint8Array(total); let o = 0; for (const c of chunks) { audio.set(c, o); o += c.length; }
      if (error && !total && !outT.length && !texts.length) { resolve({ json: JSON.stringify({ error }), bytes: null }); return; }
      resolve({ json: JSON.stringify({ rate, input_text: inT.join(''), output_text: outT.join(''), text: texts.join('') }), bytes: audio.length ? audio : null });
    };
    const hard = setTimeout(() => finish('Gemini Live timeout'), (meta.timeout_ms || 12000) + 4000);
    try { ws = new WebSocket(url); } catch (e) { finish(String(e)); return; }
    ws.binaryType = 'arraybuffer';
    ws.onopen = () => ws.send(JSON.stringify(meta.setup));
    ws.onerror = () => finish('Gemini Live connection error');
    ws.onclose = (ev) => finish(setupOk ? null : ('Gemini Live closed ' + ev.code + ' ' + (ev.reason || '')));
    ws.onmessage = (ev) => {
      let msg;
      try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : new TextDecoder().decode(ev.data)); } catch (_) { return; }
      if (msg.setupComplete !== undefined && !setupOk) {
        setupOk = true;
        const CH = 32000; // 1 s of 16 kHz PCM16
        for (let i = 0; i < pcm.length; i += CH) {
          ws.send(JSON.stringify({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: b64(pcm.subarray(i, i + CH)) } } }));
        }
        ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
        return;
      }
      if (msg.error) { finish(msg.error.message || 'Gemini Live error'); return; }
      const sc = msg.serverContent;
      if (!sc) return;
      if (sc.inputTranscription && sc.inputTranscription.text) inT.push(sc.inputTranscription.text);
      if (sc.outputTranscription && sc.outputTranscription.text) outT.push(sc.outputTranscription.text);
      for (const p of (sc.modelTurn && sc.modelTurn.parts) || []) {
        if (p.inlineData && p.inlineData.data) {
          const m = /rate=(\d+)/.exec(p.inlineData.mimeType || ''); if (m) rate = Number(m[1]);
          const u = unb64(p.inlineData.data); chunks.push(u); total += u.length;
        }
        if (p.text) texts.push(p.text);
      }
      clearTimeout(idleTimer);
      if (total) idleTimer = setTimeout(() => finish(null), 2500);
      if (sc.turnComplete) finish(null);
    };
  });
}

function mainThreadRequest(op, meta, bytes) {
  return new Promise((resolve) => {
    const id = ++seq;
    pending.set(id, resolve);
    post({ type: 'bridge', id, op, meta, bytes }, bytes ? [bytes.buffer] : []);
  });
}

const appbridge = {
  post(kind, json, bytes) {
    const data = toU8(bytes);
    const msg = JSON.parse(json);
    post({ type: kind, ...msg, bytes: data }, data ? [data.buffer] : []);
    markDirty();
  },
  request(op, json, bytes) {
    const meta = JSON.parse(json);
    const data = toU8(bytes);
    if (op === 'live_oneshot') return liveOneShot(meta, data || new Uint8Array(0));
    return mainThreadRequest(op, meta, data);
  },
};

// ---------------------------------------------------------------------- boot
async function boot(opts) {
  const t0 = Date.now();
  progress(1, 'Đang nạp Python…');
  py = await loadPyodide({ indexURL: new URL('vendor/pyodide/', self.location.href).href, stdout: (s) => post({ type: 'log', level: 'info', text: s }), stderr: (s) => post({ type: 'log', level: 'warn', text: s }) });
  progress(2, 'Đang nạp SQLite và thư viện…');
  await py.loadPackage(['sqlite3', 'ssl', 'requests', 'pillow'], { messageCallback: () => {} });
  progress(3, 'Đang mở dữ liệu học tập…');
  py.FS.mkdirTree('/app/bot/data');
  py.FS.mount(py.FS.filesystems.IDBFS, {}, '/app/bot/data');
  await syncfs(true);
  progress(4, 'Đang nạp gia sư…');
  const res = await fetch('bot.zip?v=' + encodeURIComponent(opts.build || ''), { cache: 'no-cache' });
  if (!res.ok) throw new Error('bot.zip HTTP ' + res.status);
  py.unpackArchive(await res.arrayBuffer(), 'zip', { extractDir: '/app' });
  py.registerJsModule('appbridge', appbridge);
  py.runPython("import sys; sys.path[:0]=['/app/shims','/app/bot']");
  rt = py.pyimport('app_runtime');
  progress(5, 'Đang khởi tạo cơ sở dữ liệu…');
  const info = JSON.parse(rt.boot(JSON.stringify({ tz_offset: opts.tz_offset ?? 7 })));
  if (opts.keys) rt.set_keys(JSON.stringify(opts.keys));
  await syncfs(false);
  ready = true;
  rt.start_background();
  post({ type: 'ready', info, ms: Date.now() - t0 });
  while (queue.length) handle(queue.shift());
}

async function handle(msg) {
  try {
    if (msg.type === 'update') {
      const r = await rt.handle_update(JSON.stringify(msg.update), msg.bytes || null);
      post({ type: 'update_res', id: msg.id, result: JSON.parse(r) });
      markDirty();
    } else if (msg.type === 'http') {
      const out = await rt.handle_http(JSON.stringify(msg.req), msg.body || null);
      const meta = JSON.parse(out[0]);
      const body = out[1] instanceof Uint8Array ? out[1] : new Uint8Array(out[1] || []);
      post({ type: 'http_res', id: msg.id, meta, body }, [body.buffer]);
      if (msg.req.method !== 'GET') markDirty();
    } else if (msg.type === 'keys') {
      rt.set_keys(JSON.stringify(msg.keys));
    } else if (msg.type === 'call') {
      let result = null; let bytes = null;
      if (msg.fn === 'notification_plan') result = JSON.parse(rt.notification_plan());
      else if (msg.fn === 'dashboard') result = JSON.parse(rt.dashboard());
      else if (msg.fn === 'insights') result = JSON.parse(rt.insights());
      else if (msg.fn === 'export_db') bytes = toU8(rt.export_db());
      else if (msg.fn === 'import_db') { result = rt.import_db(msg.bytes); await syncfs(false); }
      else if (msg.fn === 'flush') { dirty = true; await flush(); result = 'ok'; }
      else if (msg.fn === 'test_image') result = JSON.parse(await rt.test_image(JSON.stringify(msg.arg || {})));
      post({ type: 'call_res', id: msg.id, result, bytes }, bytes ? [bytes.buffer] : []);
    }
  } catch (e) {
    const err = String((e && e.message) || e);
    post({ type: 'log', level: 'error', text: err });
    if (msg.type === 'http') {
      const body = new TextEncoder().encode(JSON.stringify({ ok: false, message: 'Lỗi xử lý trên máy: ' + err.slice(-300) }));
      post({ type: 'http_res', id: msg.id, meta: { status: 500, headers: { 'Content-Type': 'application/json' } }, body }, [body.buffer]);
    } else if (msg.id) post({ type: msg.type + '_res', id: msg.id, error: err });
  }
}

self.onmessage = (ev) => {
  const msg = ev.data || {};
  if (msg.type === 'boot') {
    boot(msg).catch((e) => post({ type: 'fatal', error: String((e && e.stack) || e) }));
    return;
  }
  if (msg.type === 'bridge_res') {
    const fn = pending.get(msg.id); pending.delete(msg.id);
    if (fn) fn({ json: JSON.stringify(msg.meta || {}), bytes: msg.bytes || null });
    return;
  }
  if (!ready) { queue.push(msg); return; }
  handle(msg);
};
