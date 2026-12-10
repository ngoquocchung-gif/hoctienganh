#!/usr/bin/env node
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let passed = 0, failed = 0;
function check(ok, msg) { if (ok) passed++; else failed++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg); }

const files = new Map();
const ops = [];
const FS = {
  async writeFile({ path, data, directory, recursive }) { ops.push(['write', path, directory, !!recursive]); files.set(path, data); return { uri: path }; },
  async appendFile({ path, data }) { ops.push(['append', path]); files.set(path, (files.get(path) || '') + data); },
  async readFile({ path }) { if (!files.has(path)) throw new Error('missing'); return { data: files.get(path) }; },
  async deleteFile({ path }) { if (!files.has(path)) throw new Error('missing'); files.delete(path); },
  async rename({ from, to }) { ops.push(['rename', from, to]); files.set(to, files.get(from)); files.delete(from); },
};
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.Capacitor = { isNativePlatform: () => true, Plugins: { Filesystem: FS } };

const P = require('../src/persist.js');
const dec = (b64) => JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));

check(P.available() && !P.ready(), 'có Filesystem nhưng chưa "arm" → chưa được ghi');
check((await P.saveKeys({ gemini: ['AIzaOLD'] })) === false && files.size === 0, 'chưa arm: saveKeys không ghi (tránh đè bản cũ bằng dữ liệu rỗng lúc vừa cài lại)');
check((await P.loadKeys()) === null && (await P.loadContent()) === null && (await P.loadQuota()) === null, 'chưa có file: đọc trả null');

P.arm();
check(P.ready(), 'arm xong → sẵn sàng');
check(await P.saveKeys({ gemini: ['AIzaA', 'AIzaB', 'AIzaC', 'AIzaD'], groq: ['g1'], cloudflare: [{ token: 't', account: 'a' }], first_name: 'Chung' }), 'saveKeys ghi file');
const kf = files.get('eat_persist/keys.json');
const kj = kf ? dec(kf) : null;
check(kj && kj.gemini.length === 3 && kj.groq[0] === 'g1' && kj.cloudflare[0].account === 'a' && !('first_name' in kj), 'keys.json: tối đa 3 key Gemini, có groq/cloudflare, không có tên người học');
check(ops.some((o) => o[0] === 'write' && o[1] === 'eat_persist/keys.json.tmp' && o[2] === 'DATA' && o[3]) && ops.some((o) => o[0] === 'rename' && o[2] === 'eat_persist/keys.json') && !files.has('eat_persist/keys.json.tmp'),
  'ghi qua file tạm trong thư mục DATA/eat_persist rồi đổi tên (không để file dở dang cho bản sao lưu)');
const n0 = ops.length;
check((await P.saveKeys({ gemini: ['AIzaA', 'AIzaB', 'AIzaC'], groq: ['g1'], cloudflare: [{ token: 't', account: 'a' }] })) === false && ops.length === n0, 'key không đổi → không ghi lại (pushKeys chạy mỗi 30 giây)');
check(await P.saveKeys({ gemini: [] }), 'người dùng xóa hết key → ghi danh sách rỗng');
const empty = await P.loadKeys();
check(empty && empty.gemini.length === 0, 'cài lại sẽ thấy danh sách rỗng, không "hồi sinh" key đã xóa');

check((await P.saveQuota()) === false, 'chưa có app_pro_quota_v1 → không ghi');
const q = { start: 1700000000000, used: { teacher: 3, voice: 10, interp: 1 }, refunds: 1, lastSeen: 1700000500000 };
store.set('app_pro_quota_v1', JSON.stringify(q));
await P.saveQuota();
const ql = await P.loadQuota();
check(ql && ql.used.voice === 10 && ql.used.teacher === 3 && ql.start === q.start, 'bộ đếm lượt miễn phí lưu và đọc lại đúng');

check(P.due(), 'chưa từng sao lưu nội dung → đến hạn');
const pack = new Uint8Array(4 * 1048576 + 17); for (let i = 0; i < pack.length; i++) pack[i] = (i * 31) & 255;
const r = await P.saveContent(pack);
check(r.ok && r.size === pack.length && ops.filter((o) => o[0] === 'append').length >= 1, 'gói nội dung > 3 MB ghi theo từng khúc (appendFile)');
const back = await P.loadContent();
check(back && back.length === pack.length && back[12345] === pack[12345] && back[pack.length - 1] === pack[pack.length - 1], 'đọc lại gói nội dung đúng từng byte');
check(!P.due(), 'vừa sao lưu → chưa đến hạn (tối thiểu 20 phút/lần)');
store.set('app_persist_at_v1', String(Date.now() - 21 * 60000));
check(P.due(), 'sau 21 phút → đến hạn');
const before = files.get('eat_persist/content.eatbackup');
const huge = await P.saveContent({ length: P.MAX_PACK + 1 });
check(!huge.ok && huge.reason === 'too_big' && files.get('eat_persist/content.eatbackup') === before, 'gói quá lớn (> 18 MB, sát giới hạn 25 MB của Google) → bỏ qua, giữ bản cũ');
check(!(await P.saveContent(new Uint8Array(0))).ok, 'gói rỗng → bỏ qua');

globalThis.Capacitor = { isNativePlatform: () => false };
check(!P.available() && !P.ready() && (await P.loadKeys()) === null, 'chạy trên trình duyệt (không phải app Android) → không làm gì');

console.log(`\n${passed} đạt, ${failed} lỗi`);
process.exit(failed ? 1 : 0);
