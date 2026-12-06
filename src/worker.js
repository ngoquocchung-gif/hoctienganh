/* English AI Tutor – Python runtime worker.
 * Runs the bot (Pyodide + SQLite) off the UI thread. Messages:
 *   in : {type:'boot'|'keys'|'update'|'http'|'call'|'bridge_res', ...}
 *   out: {type:'progress'|'ready'|'chat'|'http_res'|'update_res'|'call_res'|'bridge'|'log'|'fatal'|'models', ...}
 *   ('models' = bản sao lựa chọn model Gemini mỗi khi bộ chọn model đổi; thêm 05/12/2026, không đổi type cũ)
 *   appbridge.post('dirty', …) từ Python chỉ đánh dấu cần lưu, không gửi sang giao diện.
 *   'fatal' sau khi đã ready (Pyodide hỏng hẳn) → giao diện tự khởi động lại worker.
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
let bootT0 = 0;
// ms: thời gian (ms) từ lúc bắt đầu boot tới bước này — trường thêm mới, giữ nguyên step/text.
function progress(step, text) { post({ type: 'progress', step, text, ms: bootT0 ? Date.now() - bootT0 : 0 }); }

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
// Chữ ký thư mục dữ liệu (số file + tổng mtime/size trong MEMFS): đổi nghĩa là có ghi mà chưa lưu.
// Rẻ hơn nhiều so với syncfs (phải quét cả IndexedDB) nên kiểm tra mỗi 15 giây thay cho việc ép lưu.
const DATA_DIR = '/app/bot/data';
let lastSig = '';
function dataSignature() {
  if (!py) return '';
  let n = 0, sum = 0;
  const walk = (dir) => {
    for (const name of py.FS.readdir(dir)) {
      if (name === '.' || name === '..') continue;
      const p = dir + '/' + name; const st = py.FS.stat(p);
      if (py.FS.isDir(st.mode)) walk(p);
      else { n++; sum += (+st.mtime || 0) % 1e9 + st.size; }
    }
  };
  try { walk(DATA_DIR); } catch (e) { return 'err:' + Date.now(); }
  return n + ':' + sum;
}
async function flush() {
  if (!dirty || syncing || !py) return;
  syncing = true; dirty = false;
  const sig = dataSignature();
  try { await syncfs(false); lastSig = sig; } finally { syncing = false; }
  if (dirty) setTimeout(flush, 300);
}
function markDirty() { dirty = true; setTimeout(flush, 400); }
// Chỉ lưu khi có thay đổi: đường ghi đã markDirty, hoặc vòng nền Python ghi CSDL mà không báo (bắt bằng chữ ký mtime).
setInterval(() => {
  if (!ready) return;
  if (!dirty && dataSignature() !== lastSig) dirty = true;
  if (dirty) flush();
}, 15000);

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

// Hết giờ (meta.timeout_ms + 15 s, mặc định 180 s): trả {error:'timeout'} để Python không chờ mãi.
function mainThreadRequest(op, meta, bytes) {
  return new Promise((resolve) => {
    const id = ++seq;
    const ms = (Number(meta && meta.timeout_ms) > 0 ? Number(meta.timeout_ms) + 15000 : 180000);
    const timer = setTimeout(() => {
      if (!pending.delete(id)) return;
      post({ type: 'log', level: 'warn', text: `bridge ${op} timeout sau ${Math.round(ms / 1000)} s` });
      resolve({ json: JSON.stringify({ error: 'timeout' }), bytes: null });
    }, ms);
    pending.set(id, (v) => { clearTimeout(timer); resolve(v); });
    post({ type: 'bridge', id, op, meta, bytes }, bytes ? [bytes.buffer] : []);
  });
}

const appbridge = {
  post(kind, json, bytes) {
    if (kind === 'dirty') { markDirty(); return; }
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
// Boot song song (GĐ4): tải bot.zip ngay từ đầu cùng lúc nạp Pyodide; nạp gói Python cùng lúc mở dữ liệu (IDBFS).
// Thứ tự bắt buộc giữ nguyên: mount IDBFS → syncfs(true) xong rồi mới import app_runtime. Pillow không nạp lúc boot
// (app_runtime.ensure_pillow() nạp khi cần ảnh). Vòng nền chạy sau ready ~8 s để màn hình đầu mượt.
const BACKGROUND_DELAY_MS = 8000;
async function boot(opts) {
  const t0 = Date.now(); bootT0 = t0;
  progress(1, 'Đang nạp Python…');
  const zipP = fetch('bot.zip?v=' + encodeURIComponent(opts.build || ''), { cache: 'no-cache' })
    .then((res) => { if (!res.ok) throw new Error('bot.zip HTTP ' + res.status); return res.arrayBuffer(); });
  zipP.catch(() => {});   // lỗi được ném lại ở chỗ await bên dưới
  py = await loadPyodide({ indexURL: new URL('vendor/pyodide/', self.location.href).href, stdout: (s) => post({ type: 'log', level: 'info', text: s }), stderr: (s) => post({ type: 'log', level: 'warn', text: s }) });
  progress(2, 'Đang nạp SQLite và thư viện…');
  // GĐ10: không nạp 'ssl' (+ libopenssl, ~1,5 MB): requests/urllib3 trên Pyodide gửi HTTPS qua fetch/XHR của trình duyệt (backend emscripten),
  // không dùng mô-đun ssl của Python; hashlib dùng _sha1/_sha2 có sẵn. Đã đo: boot + import toàn bộ bot + test Pyodide/e2e chạy đủ khi không có ssl.
  const pkgP = py.loadPackage(['sqlite3', 'requests'], { messageCallback: () => {} });
  progress(3, 'Đang mở dữ liệu học tập…');
  py.FS.mkdirTree('/app/bot/data');
  py.FS.mount(py.FS.filesystems.IDBFS, {}, '/app/bot/data');
  await Promise.all([syncfs(true), pkgP]);
  progress(4, 'Đang nạp gia sư…');
  py.unpackArchive(await zipP, 'zip', { extractDir: '/app' });
  py.registerJsModule('appbridge', appbridge);
  py.runPython("import sys; sys.path[:0]=['/app/shims','/app/bot']");
  rt = py.pyimport('app_runtime');
  progress(5, 'Đang khởi tạo cơ sở dữ liệu…');
  const info = JSON.parse(rt.boot(JSON.stringify({ tz_offset: opts.tz_offset ?? 7, build: opts.build || '', www: new URL('./', self.location.href).href })));
  if (opts.keys) rt.set_keys(JSON.stringify(opts.keys));
  await syncfs(false);
  lastSig = dataSignature();
  ready = true;
  post({ type: 'ready', info, ms: Date.now() - t0 });
  setTimeout(() => { try { rt.start_background(); } catch (e) { post({ type: 'log', level: 'error', text: 'start_background ' + e }); } }, BACKGROUND_DELAY_MS);
  while (queue.length) handle(queue.shift());
}

// Lỗi Python tới giao diện: chỉ lấy dòng cuối của traceback, bỏ tên lớp lỗi (ValueError: …). Log vẫn giữ bản đầy đủ.
function pyErrorText(full) {
  if (!/Traceback \(most recent call last\)/.test(full)) return full;
  const lines = full.trim().split('\n').map((l) => l.trim()).filter(Boolean);
  const last = lines[lines.length - 1] || full;
  return last.replace(/^[A-Za-z_][\w.]*(?:Error|Exception):\s*/, '') || last;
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
      else if (msg.fn === 'import_db') { try { result = rt.import_db(msg.bytes); } finally { dirty = false; await syncfs(false); lastSig = dataSignature(); } }
      else if (msg.fn === 'flush') { dirty = true; await flush(); result = 'ok'; }
      else if (msg.fn === 'test_image') result = JSON.parse(await rt.test_image(JSON.stringify(msg.arg || {})));
      // Bộ chọn model Gemini (model_registry): bản sao / làm mới (chỉ ListModels + tối đa 1 Search/24 giờ) / WebApp báo lỗi model
      else if (msg.fn === 'models') result = JSON.parse(rt.models_snapshot());
      else if (msg.fn === 'models_refresh') { result = JSON.parse(await rt.models_refresh(JSON.stringify(msg.arg || {}))); markDirty(); }
      else if (msg.fn === 'models_report') result = JSON.parse(rt.models_report(JSON.stringify(msg.arg || {})));
      else if (msg.fn === 'ai_usage') result = JSON.parse(rt.ai_usage(JSON.stringify(msg.arg || {})));   // GĐ6: thống kê lượt gọi AI
      else if (msg.fn === 'storage_info') result = JSON.parse(rt.storage_info(JSON.stringify(msg.arg || {})));   // GĐ9: dung lượng dữ liệu
      else if (msg.fn === 'profile_settings') result = JSON.parse(rt.profile_settings('{}'));   // Cá nhân: đọc hồ sơ học
      else if (msg.fn === 'set_profile') { result = JSON.parse(rt.set_profile(JSON.stringify(msg.arg || {}))); markDirty(); }   // Cá nhân: đổi hồ sơ học ngay trong tab
      post({ type: 'call_res', id: msg.id, result, bytes }, bytes ? [bytes.buffer] : []);
    }
  } catch (e) {
    const full = String((e && e.message) || e);
    post({ type: 'log', level: 'error', text: full });
    if (/fatally failed|can no longer be used/i.test(full)) post({ type: 'fatal', error: full.slice(-400) });
    const err = pyErrorText(full);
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
