/* English AI Tutor – gói sao lưu đầy đủ ".eatbackup" (thêm 05/12/2026, GĐ2).
 * Thực chất là file ZIP chuẩn (mở được bằng mọi trình giải nén), viết bằng JS thuần, không thêm thư viện:
 *   manifest.json                 phiên bản định dạng, build, thời gian, số bản ghi từng phần
 *   englishbot.db                 CSDL SQLite (export_db)
 *   idb/<tên DB>.json             dump IndexedDB (mỗi store: keyPath, autoIncrement, index, bản ghi)
 *   blobs/<tên DB>/<n>.bin        Blob/ArrayBuffer trong bản ghi (audio bài học…), JSON chỉ giữ tham chiếu
 *   localStorage.json             localStorage TRỪ mọi key chứa API key/token/mật khẩu
 * Nén deflate-raw bằng CompressionStream nếu WebView hỗ trợ, không thì lưu nguyên (store). Không ZIP64 (< 4 GB).
 * Dùng chung cho trình duyệt (window.EatBackup) và Node (module.exports) để test đơn vị. */
(function (root) {
  'use strict';
  const FORMAT = 'eatbackup';
  const FORMAT_VERSION = 1;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  // ------------------------------------------------------------ bí mật: không bao giờ vào file sao lưu
  const SECRET_KEYS = new Set(['english_coach_gemini_key', 'english_coach_gemini_keys', 'app_groq_keys', 'app_cloudflare']);
  const SECRET_RE = /key|token|secret|password|passwd|credential/i;
  // app_pro_*: lượt miễn phí và trạng thái gói PRO (src/premium.js) – không xuất/nhập để khôi phục bản cũ không làm mới lượt.
  function isSecretKey(k) { return SECRET_KEYS.has(String(k)) || SECRET_RE.test(String(k)) || /^app_pro_/.test(String(k)); }
  function filterLocalStorage(storage) {
    const out = {};
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (k == null || isSecretKey(k)) continue;
      out[k] = storage.getItem(k);
    }
    return out;
  }

  // ------------------------------------------------------------------------- CRC32
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_TABLE[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  async function streamBytes(u8, stream) {
    const out = new Blob([u8]).stream().pipeThrough(stream);
    return new Uint8Array(await new Response(out).arrayBuffer());
  }
  function canDeflate() { try { return typeof CompressionStream === 'function' && !!new CompressionStream('deflate-raw'); } catch (e) { return false; } }
  function canInflate() { try { return typeof DecompressionStream === 'function' && !!new DecompressionStream('deflate-raw'); } catch (e) { return false; } }

  function toU8(x) {
    if (x instanceof Uint8Array) return x;
    if (typeof x === 'string') return enc.encode(x);
    if (x instanceof ArrayBuffer) return new Uint8Array(x);
    if (ArrayBuffer.isView(x)) return new Uint8Array(x.buffer, x.byteOffset, x.byteLength);
    throw new Error('Dữ liệu không hợp lệ cho ZIP');
  }
  function dosTime(d) {
    return {
      time: ((d.getHours() & 31) << 11) | ((d.getMinutes() & 63) << 5) | ((d.getSeconds() / 2) & 31),
      date: (((d.getFullYear() - 1980) & 127) << 9) | (((d.getMonth() + 1) & 15) << 5) | (d.getDate() & 31),
    };
  }

  // ------------------------------------------------------------------------- ZIP ghi
  /** entries: [{name, data}] → Uint8Array (file ZIP). opts.compress=false để lưu nguyên. */
  async function zip(entries, opts = {}) {
    const useDeflate = opts.compress !== false && canDeflate();
    const now = dosTime(opts.date || new Date());
    const parts = []; const central = []; let offset = 0;
    for (const e of entries) {
      const name = enc.encode(String(e.name));
      const raw = toU8(e.data);
      const crc = crc32(raw);
      let method = 0; let body = raw;
      if (useDeflate && raw.length > 64) {
        const z = await streamBytes(raw, new CompressionStream('deflate-raw'));
        if (z.length < raw.length) { method = 8; body = z; }
      }
      if (offset + body.length > 0xFFFFFFF0) throw new Error('Bản sao lưu quá lớn (> 4 GB)');
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, method, true);
      lh.setUint16(10, now.time, true); lh.setUint16(12, now.date, true); lh.setUint32(14, crc, true);
      lh.setUint32(18, body.length, true); lh.setUint32(22, raw.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
      parts.push(new Uint8Array(lh.buffer), name, body);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, method, true);
      ch.setUint16(12, now.time, true); ch.setUint16(14, now.date, true); ch.setUint32(16, crc, true);
      ch.setUint32(20, body.length, true); ch.setUint32(24, raw.length, true); ch.setUint16(28, name.length, true);
      ch.setUint32(42, offset, true);
      central.push(new Uint8Array(ch.buffer), name);
      offset += 30 + name.length + body.length;
    }
    const cdSize = central.reduce((n, p) => n + p.length, 0);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true);
    end.setUint32(12, cdSize, true); end.setUint32(16, offset, true);
    const all = parts.concat(central, [new Uint8Array(end.buffer)]);
    const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
    let pos = 0; for (const p of all) { out.set(p, pos); pos += p.length; }
    return out;
  }

  // ------------------------------------------------------------------------- ZIP đọc
  /** Uint8Array (ZIP) → Map(name → Uint8Array). Kiểm tra CRC từng file. */
  async function unzip(u8) {
    u8 = toU8(u8);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 22 - 65535); i--) { if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error('File sao lưu hỏng hoặc không phải ZIP');
    const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    const files = new Map();
    for (let i = 0; i < count; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Mục lục ZIP hỏng');
      const method = dv.getUint16(p + 10, true); const crc = dv.getUint32(p + 16, true);
      const csize = dv.getUint32(p + 20, true); const usize = dv.getUint32(p + 24, true);
      const nlen = dv.getUint16(p + 28, true); const xlen = dv.getUint16(p + 30, true); const clen = dv.getUint16(p + 32, true);
      const lho = dv.getUint32(p + 42, true);
      const name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      p += 46 + nlen + xlen + clen;
      if (dv.getUint32(lho, true) !== 0x04034b50) throw new Error('Mục ZIP hỏng: ' + name);
      const start = lho + 30 + dv.getUint16(lho + 26, true) + dv.getUint16(lho + 28, true);
      const body = u8.subarray(start, start + csize);
      let raw;
      if (method === 0) raw = body.slice();
      else if (method === 8) { if (!canInflate()) throw new Error('Máy này không giải nén được bản sao lưu (thiếu DecompressionStream)'); raw = await streamBytes(body, new DecompressionStream('deflate-raw')); }
      else throw new Error('Kiểu nén ZIP không hỗ trợ: ' + method);
      if (raw.length !== usize || crc32(raw) !== crc) throw new Error('Dữ liệu hỏng (sai CRC): ' + name);
      files.set(name, raw);
    }
    return files;
  }
  function isZip(u8) { return u8 && u8.length > 4 && u8[0] === 0x50 && u8[1] === 0x4b && u8[2] === 0x03 && u8[3] === 0x04; }
  function isSqlite(u8) { return u8 && u8.length >= 100 && dec.decode(u8.subarray(0, 15)) === 'SQLite format 3'; }

  // ------------------------------------------------- mã hóa bản ghi IndexedDB (Blob/bytes → file riêng)
  function isBlob(v) { return typeof Blob !== 'undefined' && v instanceof Blob; }
  async function encodeValue(v, addBin) {
    if (v === null || typeof v !== 'object') return v;
    if (isBlob(v)) return { __eat: 'blob', p: addBin(new Uint8Array(await v.arrayBuffer())), t: v.type || '' };
    if (v instanceof ArrayBuffer) return { __eat: 'ab', p: addBin(new Uint8Array(v.slice(0))) };
    if (ArrayBuffer.isView(v)) return { __eat: 'view', p: addBin(new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength))), k: v.constructor.name };
    if (v instanceof Date) return { __eat: 'date', v: v.toISOString() };
    if (Array.isArray(v)) { const a = []; for (const x of v) a.push(await encodeValue(x, addBin)); return a; }
    const o = {};
    for (const k of Object.keys(v)) o[k] = await encodeValue(v[k], addBin);
    return Object.prototype.hasOwnProperty.call(v, '__eat') ? { __eat: 'obj', v: o } : o;
  }
  const VIEWS = { Uint8Array, Int8Array, Uint8ClampedArray, Int16Array, Uint16Array, Int32Array, Uint32Array, Float32Array, Float64Array };
  function decodeValue(v, getBin) {
    if (v === null || typeof v !== 'object') return v;
    if (Array.isArray(v)) return v.map((x) => decodeValue(x, getBin));
    switch (v.__eat) {
      case 'blob': return new Blob([getBin(v.p)], { type: v.t || '' });
      case 'ab': return getBin(v.p).slice().buffer;
      case 'view': { const b = getBin(v.p).slice().buffer; const C = VIEWS[v.k] || Uint8Array; return new C(b); }
      case 'date': return new Date(v.v);
      case 'obj': { const o = {}; for (const k of Object.keys(v.v)) o[k] = decodeValue(v.v[k], getBin); return o; }
      default: { const o = {}; for (const k of Object.keys(v)) o[k] = decodeValue(v[k], getBin); return o; }
    }
  }

  // --------------------------------------------------------------------- IndexedDB (chỉ trình duyệt)
  function req2p(r) { return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }); }
  function openExisting(name) {
    // Không tạo DB mới: nếu DB chưa có (oldVersion 0) thì hủy nâng cấp → coi như rỗng.
    return new Promise((resolve, reject) => {
      let created = false;
      const r = indexedDB.open(name);
      r.onupgradeneeded = (e) => { if (e.oldVersion === 0) { created = true; r.transaction.abort(); } };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => { if (created) resolve(null); else reject(r.error); };
      r.onblocked = () => reject(new Error('IndexedDB ' + name + ' đang bị khóa'));
    });
  }
  /** Dump một DB → {json, bins: [{name, data}], count}. skipStores: tên store bỏ qua (vd. audio khi không kèm audio). */
  async function dumpDb(name, opts = {}) {
    const db = await openExisting(name);
    const bins = []; const skip = new Set(opts.skipStores || []);
    const out = { name, version: db ? db.version : 0, stores: {} }; let count = 0;
    if (!db) return { json: out, bins, count };
    try {
      for (const sn of Array.from(db.objectStoreNames)) {
        const tx = db.transaction(sn, 'readonly'); const st = tx.objectStore(sn);
        const meta = { keyPath: st.keyPath, autoIncrement: st.autoIncrement, indexes: [], records: [], skipped: skip.has(sn) };
        for (const ix of Array.from(st.indexNames)) { const i = st.index(ix); meta.indexes.push({ name: i.name, keyPath: i.keyPath, unique: i.unique, multiEntry: i.multiEntry }); }
        if (!skip.has(sn)) {
          const [keys, vals] = await Promise.all([req2p(st.getAllKeys()), req2p(st.getAll())]);
          for (let i = 0; i < vals.length; i++) {
            const addBin = (u8) => { const p = `blobs/${name}/${sn}/${bins.length}.bin`; bins.push({ name: p, data: u8 }); return p; };
            const rec = { v: await encodeValue(vals[i], addBin) };
            if (st.keyPath == null) rec.k = await encodeValue(keys[i], addBin);
            meta.records.push(rec);
          }
          count += vals.length;
        }
        out.stores[sn] = meta;
      }
    } finally { db.close(); }
    return { json: out, bins, count };
  }
  /** Khôi phục dump: put (gộp) — không xóa bản ghi đang có. DB chưa có thì tạo đúng lược đồ trong file.
   *  DB trên máy cũ hơn bản trong file → bỏ qua phần này (để app tự nâng cấp DB trước), không tự nâng cấp hộ. */
  async function restoreDb(dump, getBin) {
    const stores = Object.entries(dump.stores || {}).filter(([, m]) => !m.skipped);
    if (!stores.length) return { name: dump.name, count: 0 };
    const db = await new Promise((resolve, reject) => {
      let refused = '';
      const r = indexedDB.open(dump.name, Math.max(1, dump.version || 1));
      r.onupgradeneeded = (e) => {
        if (e.oldVersion > 0) { refused = `DB ${dump.name} trên máy là bản ${e.oldVersion}, cũ hơn bản sao lưu (${dump.version}). Mở tính năng tương ứng một lần rồi nhập lại.`; r.transaction.abort(); return; }
        for (const [sn, m] of Object.entries(dump.stores)) {
          if (r.result.objectStoreNames.contains(sn)) continue;
          const o = {}; if (m.keyPath != null) o.keyPath = m.keyPath; if (m.autoIncrement) o.autoIncrement = true;
          const st = r.result.createObjectStore(sn, o);
          for (const ix of m.indexes || []) st.createIndex(ix.name, ix.keyPath, { unique: !!ix.unique, multiEntry: !!ix.multiEntry });
        }
      };
      r.onsuccess = () => resolve(r.result);
      r.onerror = (ev) => {
        const err = r.error;
        if (!refused && err && err.name === 'VersionError') {   // DB trên máy mới hơn bản sao lưu → mở bản hiện có, gộp vào store sẵn có
          if (ev && ev.preventDefault) ev.preventDefault();
          const r2 = indexedDB.open(dump.name); r2.onsuccess = () => resolve(r2.result); r2.onerror = () => reject(r2.error);
          return;
        }
        reject(new Error(refused || String(err)));
      };
      r.onblocked = () => reject(new Error('IndexedDB ' + dump.name + ' đang bị khóa (đóng các trang đang mở rồi thử lại)'));
    });
    let count = 0;
    try {
      for (const [sn, m] of stores) {
        if (!db.objectStoreNames.contains(sn)) continue;
        await new Promise((resolve, reject) => {
          const tx = db.transaction(sn, 'readwrite'); const st = tx.objectStore(sn);
          for (const rec of m.records || []) {
            const v = decodeValue(rec.v, getBin);
            if (st.keyPath == null) st.put(v, decodeValue(rec.k, getBin)); else st.put(v);
            count++;
          }
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('abort'));
        });
      }
    } finally { db.close(); }
    return { name: dump.name, count };
  }

  // ------------------------------------------------------------------ gói / mở gói ở mức cao
  /** parts: {db: Uint8Array|null, idb: [{json, bins, count}], localStorage: {}, build, includeAudio} → Uint8Array */
  async function pack(parts, opts = {}) {
    const entries = []; const counts = {};
    if (parts.db) { entries.push({ name: 'englishbot.db', data: parts.db }); counts['englishbot.db'] = parts.db.length; }
    for (const d of parts.idb || []) {
      entries.push({ name: `idb/${d.json.name}.json`, data: JSON.stringify(d.json) });
      for (const b of d.bins) entries.push(b);
      counts['idb/' + d.json.name] = d.count;
    }
    if (parts.localStorage) { entries.push({ name: 'localStorage.json', data: JSON.stringify(parts.localStorage) }); counts.localStorage = Object.keys(parts.localStorage).length; }
    const manifest = { format: FORMAT, format_version: FORMAT_VERSION, app: 'English AI Tutor', build: parts.build || '', created_at: new Date().toISOString(), include_audio: !!parts.includeAudio, counts };
    entries.unshift({ name: 'manifest.json', data: JSON.stringify(manifest, null, 1) });
    return zip(entries, opts);
  }
  /** Uint8Array → {manifest, db, idb: [dump], localStorage, getBin} (kiểm tra định dạng + phiên bản). */
  async function unpack(u8) {
    const files = await unzip(u8);
    const mf = files.get('manifest.json');
    if (!mf) throw new Error('Thiếu manifest.json — không phải bản sao lưu của English AI Tutor');
    const manifest = JSON.parse(dec.decode(mf));
    if (manifest.format !== FORMAT) throw new Error('Không phải bản sao lưu English AI Tutor (.eatbackup)');
    if (Number(manifest.format_version) > FORMAT_VERSION) throw new Error('Bản sao lưu tạo từ phiên bản app mới hơn. Hãy cập nhật app rồi nhập lại.');
    const idb = [];
    for (const [name, data] of files) if (/^idb\/[^/]+\.json$/.test(name)) idb.push(JSON.parse(dec.decode(data)));
    let ls = null;
    if (files.has('localStorage.json')) { ls = JSON.parse(dec.decode(files.get('localStorage.json'))); for (const k of Object.keys(ls)) if (isSecretKey(k)) delete ls[k]; }
    const getBin = (p) => { const b = files.get(p); if (!b) throw new Error('Thiếu dữ liệu: ' + p); return b; };
    return { manifest, db: files.get('englishbot.db') || null, idb, localStorage: ls, getBin, files };
  }

  // ------------------------------------------------ GĐ9: dung lượng IndexedDB + dọn audio bài cũ
  /** Kích thước ước tính của một giá trị (Blob/ArrayBuffer theo byte thật, phần còn lại theo độ dài JSON). */
  function valueBytes(v, depth = 0) {
    if (v == null || depth > 6) return 0;
    if (typeof Blob !== 'undefined' && v instanceof Blob) return v.size;
    if (v instanceof ArrayBuffer) return v.byteLength;
    if (ArrayBuffer.isView(v)) return v.byteLength;
    if (typeof v === 'string') return v.length * 2;
    if (typeof v !== 'object') return 8;
    let n = 0;
    for (const k of Object.keys(v)) n += k.length * 2 + valueBytes(v[k], depth + 1);
    return n;
  }
  /** {exists, stores: {tên: {count, bytes}}, bytes} — không tạo DB nếu chưa có. */
  async function idbUsage(name) {
    const db = await openExisting(name);
    const out = { name, exists: !!db, stores: {}, bytes: 0 };
    if (!db) return out;
    try {
      for (const sn of Array.from(db.objectStoreNames)) {
        const vals = await req2p(db.transaction(sn, 'readonly').objectStore(sn).getAll());
        const bytes = vals.reduce((n, v) => n + valueBytes(v), 0);
        out.stores[sn] = { count: vals.length, bytes }; out.bytes += bytes;
      }
    } finally { db.close(); }
    return out;
  }
  const AUDIO_FIELDS = ['audioBlob', 'viBlob', 'enBlob'];
  const hasAudio = (r) => !!r && AUDIO_FIELDS.some((f) => r[f] && (r[f].size || r[f].byteLength));
  /** Bản ghi audio (store "audio", keyPath jobId) cũ hơn `days` ngày theo createdAt; thiếu createdAt thì lấy createdAt của bài (store "lessons"). */
  async function oldAudio(name, days, now = Date.now()) {
    const db = await openExisting(name);
    if (!db) return { db: null, items: [] };
    if (!db.objectStoreNames.contains('audio')) { db.close(); return { db: null, items: [] }; }
    const cut = now - Math.max(1, Number(days) || 0) * 86400000;
    const audio = await req2p(db.transaction('audio', 'readonly').objectStore('audio').getAll());
    const lessons = db.objectStoreNames.contains('lessons') ? await req2p(db.transaction('lessons', 'readonly').objectStore('lessons').getAll()) : [];
    const born = new Map(lessons.map((l) => [l.jobId, l.createdAt]));
    const items = audio.filter(hasAudio).map((r) => ({ jobId: r.jobId, at: r.createdAt || born.get(r.jobId) || 0, bytes: valueBytes(r) }))
      .filter((x) => x.at && x.at < cut);
    return { db, items };
  }
  /** Xem trước: {count, bytes}. */
  async function previewPruneAudio(name, days, now) {
    const { db, items } = await oldAudio(name, days, now);
    if (db) db.close();
    return { count: items.length, bytes: items.reduce((n, x) => n + x.bytes, 0) };
  }
  /** Xóa CHỈ bản ghi audio (file audio + timeline) của bài cũ; nội dung bài (store "lessons") giữ nguyên.
   *  Mở lại bài sẽ hiện nút "Tạo lại audio" (người dùng tự quyết). */
  async function pruneAudio(name, days, now) {
    const { db, items } = await oldAudio(name, days, now);
    if (!db) return { deleted: 0, bytes: 0 };
    try {
      if (items.length) await new Promise((resolve, reject) => {
        const tx = db.transaction('audio', 'readwrite'); const st = tx.objectStore('audio');
        for (const it of items) st.delete(it.jobId);
        tx.oncomplete = resolve; tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error || new Error('IndexedDB aborted'));
      });
    } finally { db.close(); }
    return { deleted: items.length, bytes: items.reduce((n, x) => n + x.bytes, 0), jobIds: items.map((x) => x.jobId) };
  }

  const api = { FORMAT, FORMAT_VERSION, zip, unzip, isZip, isSqlite, crc32, encodeValue, decodeValue, isSecretKey, filterLocalStorage, dumpDb, restoreDb, pack, unpack,
    valueBytes, idbUsage, previewPruneAudio, pruneAudio };
  root.EatBackup = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
