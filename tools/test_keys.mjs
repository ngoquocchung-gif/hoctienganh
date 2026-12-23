#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ACTIVE = 'english_coach_gemini_keys', SAVED = 'english_coach_gemini_keys_saved', LEGACY = 'english_coach_gemini_key';
let passed = 0, failed = 0;
const eq = (a, b, msg) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (ok) passed++; else failed++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (ok ? '' : ` → ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`)); };

function storage(init) {
  const m = new Map(Object.entries(init || {}).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
function load(init) {
  const window = {}, localStorage = storage(init);
  vm.runInContext(read('src/keys.js'), vm.createContext({ window, localStorage, console }));
  return { K: window.AppKeys, get: (k) => JSON.parse(localStorage.getItem(k)), raw: (k) => localStorage.getItem(k) };
}

{
  const a = load({ [ACTIVE]: ['A', 'B', ' A ', ''], [LEGACY]: 'C' });
  eq(a.K.active(), 'A', 'bản cũ có nhiều key: key đầu thành key đang dùng');
  eq([a.get(ACTIVE), a.K.saved(), a.raw(LEGACY)], [['A'], ['A', 'B', 'C'], null], 'các key còn lại vẫn được giữ, không mất key nào');
}
eq(load({ [LEGACY]: 'C' }).K.active(), 'C', 'bản rất cũ chỉ có một key lẻ: vẫn dùng được');
eq([load({}).K.active(), load({}).K.saved(), load({ [ACTIVE]: '{hỏng', [SAVED]: 'null' }).K.saved()], ['', [], []], 'chưa có key hoặc dữ liệu hỏng: rỗng, không lỗi');
{
  const a = load({ [ACTIVE]: ['A'], [SAVED]: ['A', 'B', 'C'] }); let n = 0; const off = a.K.onChange(() => n++);
  a.K.use('B'); eq([a.K.active(), a.get(ACTIVE), a.K.saved(), n], ['B', ['B'], ['A', 'B', 'C'], 1], 'chọn key khác: đổi key đang dùng, báo một lần');
  a.K.use('B'); a.K.use('X'); eq([a.K.active(), n], ['B', 1], 'chọn lại key cũ hoặc key lạ: không đổi gì');
  a.K.add(['D']); eq([a.K.active(), a.K.saved()], ['B', ['A', 'B', 'C', 'D']], 'thêm key: không tự đổi key đang dùng nếu không yêu cầu');
  a.K.add(['E'], 'E'); eq(a.K.active(), 'E', 'thêm key mới kèm chọn: dùng key mới');
  a.K.remove('A'); eq([a.K.active(), a.K.saved()], ['E', ['B', 'C', 'D', 'E']], 'xóa key không dùng: key đang dùng giữ nguyên');
  a.K.remove('E'); eq([a.K.active(), a.get(ACTIVE)], ['B', ['B']], 'xóa key đang dùng: chuyển sang key còn lại');
  off(); const before = n; a.K.clear(); eq([a.K.active(), a.K.saved(), a.get(ACTIVE), n], ['', [], [], before], 'xóa tất cả: không còn key nào');
}

const two = { getItem: (k) => (k === ACTIVE ? JSON.stringify(['A', 'B']) : k === LEGACY ? 'C' : null) };
const cut = (src, from, to) => { const i = src.indexOf(from); if (i < 0) throw new Error('thiếu mốc ' + from); return src.slice(i, src.indexOf(to, i) + to.length); };
const run = (code, expr) => vm.runInContext(`${code};JSON.stringify(${expr})`, vm.createContext({ localStorage: two, EX: {}, ls: (f) => f(), LS_KEYS: ACTIVE }));
const one = JSON.stringify(['A']);
eq(run(cut(read('bot/webapp/exam_core.js'), 'EX.keys = function', '\n  };'), 'EX.keys()'), one, 'Luyện thi, Ngữ pháp: chỉ lấy một key');
for (const f of ['hoc_homnay', 'taobai']) eq(run(cut(read(`bot/webapp/${f}.html`), 'function readKeys()', 'out.slice(0, 1); }'), 'readKeys()'), one, `${f}.html: chỉ lấy một key`);
eq(run(cut(read('bot/webapp/translator.html'), 'function loadKeys()', 'catch(e){return[]}}'), 'loadKeys()'), one, 'Phiên dịch Live: chỉ lấy một key');
eq(run(cut(read('bot/webapp/voice.html'), 'let liveKeys=[];', 'catch(e){}'), 'liveKeys'), one, 'Hội thoại Live: chỉ lấy một key');
eq(run('let keys=[];' + cut(read('bot/webapp/vip.html'), "try{keys=JSON.parse(localStorage.getItem('english_coach_gemini_keys')", 'catch(e){}'), 'keys'), one, 'Gặp giáo viên: chỉ lấy một key');

const allowed = new Set(['src/keys.js', 'src/backup_pack.js', 'src/inpage.js', 'bot/webapp/exam_core.js', 'bot/webapp/hoc_homnay.html', 'bot/webapp/taobai.html', 'bot/webapp/translator.html', 'bot/webapp/voice.html', 'bot/webapp/vip.html']);
const walk = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : [`${d}/${e.name}`]));
const files = [...walk('src'), ...walk('bot/webapp')].filter((f) => /\.(js|html)$/.test(f));
eq(files.filter((f) => read(f).includes('english_coach_gemini_key') && !allowed.has(f)), [], 'không có file nào khác tự đọc kho key');
eq(files.filter((f) => f !== 'src/keys.js' && /setItem\((['"]english_coach_gemini|LS_KEYS)/.test(read(f))), [], 'chỉ src/keys.js được ghi kho key');
const html = read('src/index.html');
eq([html.includes('src="keys.js"') && html.indexOf('src="keys.js"') < html.indexOf('src="app.js"'), /'keys\.js'/.test(read('tools/build.py')), read('bot/webapp/api-key.html').includes('src="../keys.js"')], [true, true, true], 'keys.js được build và nạp trước app.js, có trong trang API key');

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
