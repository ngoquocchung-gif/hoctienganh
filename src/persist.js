(function (root) {
  'use strict';
  const DIR = 'eat_persist';
  const NAME = { keys: 'keys.json', quota: 'quota.json', content: 'content.eatbackup' };
  const QUOTA_LS = 'app_pro_quota_v1';
  const LAST_LS = 'app_persist_at_v1';
  const MAX_PACK = 18 * 1048576;
  const MIN_GAP = 20 * 60000;
  const CHUNK = 3 * 1048576;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  let armed = false;
  let lastKeys = '';
  let queue = Promise.resolve();

  function plugin() {
    const C = root.Capacitor;
    try {
      if (!(C && C.isNativePlatform && C.isNativePlatform())) return null;
      return (C.Plugins && C.Plugins.Filesystem) || (C.registerPlugin ? C.registerPlugin('Filesystem') : null);
    } catch (_) { return null; }
  }
  const available = () => !!plugin();
  const ready = () => armed && available();

  function u8ToB64(u8) {
    let s = '';
    for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64ToU8(b64) {
    const bin = atob(b64);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u;
  }
  const serial = (fn) => { const run = queue.then(fn, fn); queue = run.catch(() => {}); return run; };

  async function writeBytes(name, u8) {
    const FS = plugin();
    if (!FS) return false;
    const tmp = `${DIR}/${name}.tmp`;
    const dst = `${DIR}/${name}`;
    for (let i = 0; i === 0 || i < u8.length; i += CHUNK) {
      const data = u8ToB64(u8.subarray(i, i + CHUNK));
      if (i === 0) await FS.writeFile({ path: tmp, data, directory: 'DATA', recursive: true });
      else await FS.appendFile({ path: tmp, data, directory: 'DATA' });
    }
    try { await FS.deleteFile({ path: dst, directory: 'DATA' }); } catch (_) {}
    await FS.rename({ from: tmp, to: dst, directory: 'DATA', toDirectory: 'DATA' });
    return true;
  }
  async function readBytes(name) {
    const FS = plugin();
    if (!FS) return null;
    try {
      const r = await FS.readFile({ path: `${DIR}/${name}`, directory: 'DATA' });
      const d = r && r.data;
      if (typeof d !== 'string' || !d) return null;
      return b64ToU8(d);
    } catch (_) { return null; }
  }
  async function readJson(name) {
    const u8 = await readBytes(name);
    if (!u8) return null;
    try { const o = JSON.parse(dec.decode(u8)); return o && typeof o === 'object' ? o : null; } catch (_) { return null; }
  }

  function arm() { armed = true; }

  function saveKeys(k) {
    if (!ready()) return Promise.resolve(false);
    const list = (v) => (Array.isArray(v) ? v : []);
    const body = { v: 1, gemini: list(k && k.gemini).slice(0, 3), groq: list(k && k.groq), cloudflare: list(k && k.cloudflare) };
    const sig = JSON.stringify(body);
    if (sig === lastKeys) return Promise.resolve(false);
    lastKeys = sig;
    return serial(() => writeBytes(NAME.keys, enc.encode(JSON.stringify(Object.assign({ at: Date.now() }, body))))).catch(() => { lastKeys = ''; return false; });
  }
  function loadKeys() { return readJson(NAME.keys); }

  function saveQuota() {
    if (!ready()) return Promise.resolve(false);
    let raw = '';
    try { raw = localStorage.getItem(QUOTA_LS) || ''; } catch (_) {}
    if (!raw) return Promise.resolve(false);
    return serial(() => writeBytes(NAME.quota, enc.encode(raw))).catch(() => false);
  }
  function loadQuota() { return readJson(NAME.quota); }

  function due() {
    let at = 0;
    try { at = Number(localStorage.getItem(LAST_LS)) || 0; } catch (_) {}
    return Math.abs(Date.now() - at) >= MIN_GAP;
  }
  async function saveContent(bytes) {
    if (!ready()) return { ok: false, reason: 'unavailable' };
    if (!bytes || !bytes.length) return { ok: false, reason: 'empty' };
    if (bytes.length > MAX_PACK) return { ok: false, reason: 'too_big', size: bytes.length };
    try {
      await serial(() => writeBytes(NAME.content, bytes));
      try { localStorage.setItem(LAST_LS, String(Date.now())); } catch (_) {}
      return { ok: true, size: bytes.length };
    } catch (e) { return { ok: false, reason: 'write_failed' }; }
  }
  function loadContent() { return readBytes(NAME.content); }

  root.AppPersist = { DIR, NAME, MAX_PACK, MIN_GAP, available, ready, arm, saveKeys, loadKeys, saveQuota, loadQuota, due, saveContent, loadContent };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.AppPersist;
})(typeof self !== 'undefined' ? self : globalThis);
