#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
let pass = 0, failN = 0;
const check = (ok, msg, extra) => { ok ? pass++ : failN++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (!ok && extra !== undefined ? '  → ' + JSON.stringify(extra).slice(0, 300) : '')); };

function fakeIdb() {
  const stores = { lessons: new Map(), audio: new Map() };
  const later = (o, k, v) => setTimeout(() => { o.result = v; if (o[k]) o[k](); }, 0);
  const os = (m) => ({
    getAllKeys: () => ({ result: [...m.keys()] }), get: (k) => ({ result: m.get(k) }), count: (k) => ({ result: m.has(k) ? 1 : 0 }),
    put: (v) => { m.set(v.jobId, v); return { result: v.jobId }; },
  });
  const db = { close() {}, transaction(n) { const tx = { objectStore: () => os(stores[n]) }; setTimeout(() => tx.oncomplete(), 0); return tx; } };
  return { stores, api: { open() { const r = {}; later(r, 'onsuccess', db); return r; } } };
}

function lib(spec) {
  const rows = [];
  let n = 0;
  for (const [cefr, count] of Object.entries(spec)) for (let i = 0; i < count; i++) { n++; rows.push({ master_lesson_id: `master_${cefr.toLowerCase()}_travel_${String(n).padStart(6, '0')}`, cefr, title: `L${n}`, image_count: i % 2, audio_status: i % 3 ? 'complete' : 'missing_audio' }); }
  return rows;
}

function app(rows, o = {}) {
  const idb = fakeIdb(), ls = new Map(), calls = { search: [], lesson: [], blob: [], py: [], count: 0, changed: 0 };
  const st = Object.assign({ level: 'A2', locale: 'vi', allowed: true, wifi: false, fail: '', free: 5e9, items: [], enabled: true, badAudio: false }, o);
  const nav = { onLine: true, get connection() { return { type: st.wifi ? 'wifi' : 'cellular', saveData: false }; }, storage: { estimate: async () => ({ quota: st.free, usage: 0 }) } };
  const master = (r) => ({ ...r, content_type: 'lesson', content_version: 1, asset_manifest_version: 2 });
  const man = (r) => ({ ok: true, master: master(r), assets: r.image_count ? [{ asset_slot: 'cover_image', url: '/img/' + r.title }] : [], audio: r.audio_status === 'complete' ? [{ audio_id: 'au_' + r.title, url: '/au/' + r.title, timeline_url: '/tl/' + r.title, duration_ms: 9 }] : [] });
  const api = {
    async search(p) { calls.search.push(p); if (st.fail) return { ok: false, error: st.fail }; const all = rows.filter((r) => r.cefr === p.cefr), at = Number(p.cursor) || 0; return { ok: true, items: all.slice(at, at + p.limit), next_cursor: at + p.limit < all.length ? String(at + p.limit) : null }; },
    async lesson(loc, id) { calls.lesson.push(id); const r = rows.find((x) => x.master_lesson_id === id); return r.gone ? { ok: false, error: 'not_found' } : { ok: true, content: { vocabulary: [] }, manifest: man(r) }; },
    async manifest(id) { return man(rows.find((x) => x.master_lesson_id === id)); },
    async blob(u) { calls.blob.push(u); if (st.badAudio && u.startsWith('/au/')) throw new Error('x'); return new Blob([u.startsWith('/tl/') ? '{"segments":[]}' : 'data']); },
    async countDownload() { calls.count++; return { ok: true }; },
  };
  const window = { AppCommunity: { ready: Promise.resolve(), enabled: () => st.enabled, api }, addEventListener() {} };
  const clock = { t: 1e12 };
  const D = class extends Date { static now() { return clock.t; } };
  vm.runInContext(read('src/lesson_stock.js'), vm.createContext({ window, navigator: nav, indexedDB: idb.api, console: { warn() {} }, setTimeout: (f, ms) => (ms ? 0 : setTimeout(f, 0)), clearTimeout() {}, Blob, Date: D,
    localStorage: { getItem: (k) => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)) } }));
  window.AppLessonStock.attach({ http: async (m, u, b) => { calls.py.push([m, u, b]); return { ok: true, items: st.items }; }, allowed: () => st.allowed, locale: () => st.locale, level: async () => st.level, changed: () => { calls.changed++; } });
  const ids = () => [...idb.stores.lessons.keys()];
  return { S: window.AppLessonStock, st, calls, ls, clock, nav, idb, ids, open: (k) => ls.set('lv_prog_job:' + k, '{"d":0,"n":5}'), levels: () => ids().reduce((a, k) => { const l = k.slice(10, 12); a[l] = (a[l] || 0) + 1; return a; }, {}) };
}

console.log('Kho bài sẵn có tự tải từ thư viện cộng đồng');
{
  const a = app(lib({ A1: 20, A2: 40, B1: 20 }), { allowed: false });
  await a.S.run();
  check(a.ids().length === 0 && !a.calls.search.length, 'chưa qua màn chào mừng → chưa tải gì');
  a.st.allowed = true;
  await a.S.run();
  check(JSON.stringify(a.levels()) === '{"a2":10}', 'sau màn chào mừng → 10 bài đúng trình độ', a.levels());
  const row = a.idb.stores.lessons.get(a.ids()[0]);
  check(row.imageBlob && row.lesson.level === 'A2' && row.lesson.community.master_lesson_id === a.calls.lesson[0] && row.lesson.community.locale === 'vi', 'bài lưu đúng dạng bài cộng đồng, bài có audio + ảnh được chọn trước', row);
  check(a.calls.count === 0, 'không tính vào lượt tải của cộng đồng');
  check(a.idb.stores.audio.size === 0 && !a.calls.blob.some((u) => u.startsWith('/au/')), 'mạng di động: chưa tải audio');
  check(a.calls.changed >= 2 && !a.S.filling(), 'báo trang Bài học của tôi vẽ lại');
  const n = a.calls.search.length;
  await a.S.run();
  check(a.calls.search.length === n, 'đủ bài rồi → không gọi máy chủ nữa');
  a.st.wifi = true;
  await a.S.run();
  check(a.idb.stores.audio.size === 10 && [...a.idb.stores.audio.values()].every((r) => r.audioBlob && r.audioTimeline && r.communityAudioId), 'có Wi-Fi → tải audio kèm mốc thời gian', a.idb.stores.audio.size);
  a.idb.stores.audio.clear();
  await a.S.run();
  check(a.idb.stores.audio.size === 0, 'người dùng dọn audio → không tự tải lại');
  const gone = a.ids().slice(0, 3); a.open(a.ids()[5]);
  gone.forEach((k) => a.idb.stores.lessons.delete(k));
  await a.S.run();
  check(a.ids().length === 11 && !a.ids().some((k) => gone.includes(k)), 'đã mở 1 bài và xóa 3 bài → bù 4 bài khác, bài đã xóa không quay lại', a.ids().length);
  a.st.level = 'B1';
  await a.S.run();
  check(a.levels().b1 === 10, 'đổi trình độ → có thêm bài đúng trình độ mới', a.levels());
}
{
  const a = app(lib({ A1: 3, A2: 4, B1: 2, B2: 1, C1: 9 }));
  await a.S.run();
  check(JSON.stringify(a.levels()) === '{"a2":4,"a1":3,"b1":2,"b2":1}', 'trình độ của mình ít bài → lấy thêm trình độ gần nhất, không lấy quá 2 bậc', a.levels());
  const n = a.calls.search.length;
  await a.S.run();
  check(a.calls.search.length === n, 'thư viện hết bài → nghỉ 6 giờ mới hỏi lại');
  a.clock.t += 7 * 3600000;
  await a.S.run();
  check(a.calls.search.length > n, 'sau 6 giờ → hỏi lại xem có bài mới');
}
{
  const rows = lib({ A2: 14 }); rows[1].gone = true;
  const a = app(rows, { items: [{ cloud_master_id: rows[2].master_lesson_id }], fail: 'network_error' });
  await a.S.run();
  a.st.fail = '';
  await a.S.run();
  check(a.ids().length === 0, 'lỗi mạng → chờ rồi mới thử lại');
  a.clock.t += 3 * 60000;
  await a.S.run();
  check(a.ids().length === 10 && !a.ids().some((k) => k.includes(rows[2].master_lesson_id) || k.includes(rows[1].master_lesson_id)), 'thử lại thành công; bỏ qua bài do chính mình tạo và bài đã bị gỡ', a.ids().length);
}
for (const [o, msg] of [[{ enabled: false }, 'bản cài không bật thư viện → không làm gì'], [{ free: 1e8 }, 'máy gần đầy bộ nhớ → không tải']]) {
  const a = app(lib({ A2: 20 }), o);
  await a.S.run();
  check(!a.ids().length && !a.calls.search.length, msg);
}
{
  const a = app(lib({ A2: 20 }), { wifi: true, badAudio: true });
  for (let i = 0; i < 60; i++) { await a.S.run(); a.clock.t += 3 * 60000; }
  check(a.calls.blob.filter((u) => u.startsWith('/au/')).length <= 30 && a.ids().length === 10, 'audio hỏng → thử tối đa 3 lần mỗi bài, không lặp mãi', a.calls.blob.length);
}
{
  const a = app([]);
  await a.S.run();
  check(!a.ids().length && !a.S.filling(), 'thư viện chưa có bài cho ngôn ngữ này → không lỗi');
}

console.log('\nGắn vào app');
{
  const html = read('src/index.html'), js = read('src/app.js'), page = read('bot/webapp/hoc_homnay.html');
  check(html.indexOf('src="community.js"') < html.indexOf('src="lesson_stock.js"') && html.indexOf('src="lesson_stock.js"') < html.indexOf('src="app.js"') && /'lesson_stock\.js'/.test(read('tools/build.py')), 'được nạp và được đóng gói');
  check(page.includes("addEventListener('lesson-stock'"), 'trang Bài học của tôi nghe tín hiệu có bài mới');
  const slim = js.match(/function withoutSharedPicture\(row\) \{[\s\S]*?\n  \}/)[0];
  const f = new Function(slim + '; return withoutSharedPicture;')();
  const row = { jobId: 'cl_master_a2_x_000001_vi', imageBlob: {}, lesson: { title: 'T', community: { asset_manifest_version: 3, locale: 'vi' } } }, own = { jobId: 'job_1', imageBlob: {}, lesson: {} };
  check(f(row).imageBlob === null && f(row).lesson.community.asset_manifest_version === 0 && row.imageBlob && f(own) === own && /buildFullPack\(false, true\)/.test(js) && /buildFullPack\(includeAudio\)/.test(js), 'bản lưu tự động bỏ ảnh bài cộng đồng (tải lại được), giữ ảnh bài tự tạo; bản người dùng xuất vẫn đủ ảnh');
}

console.log(`\n${pass} passed, ${failN} failed`);
process.exit(failN ? 1 : 0);
