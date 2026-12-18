#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeI18n } from './i18n_stub.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400000;
let pass = 0, fail = 0;
const check = (ok, msg, extra) => { ok ? pass++ : fail++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (!ok && extra !== undefined ? '  → ' + String(extra).slice(0, 400) : '')); };
const LET = ['A', 'B', 'C', 'D'];
const clone = (o) => JSON.parse(JSON.stringify(o));
const makeStore = (init) => {
  const m = new Map(Object.entries(init || {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), has: (k) => m.has(k), raw: (k) => m.get(k) };
};

const SPECS = ['ordering:5', 'ordering:5::1', 'cloze:5', 'cloze:5::2', 'notice:6', 'notice:5', 'leaflet:6', 'leaflet:5', 'reading:10:r1', 'reading:8:r2', 'reading:5:p5'];
const FX = JSON.parse(execFileSync('python3', [path.join(ROOT, 'tools/thpt_fixtures.py'), ...SPECS], { encoding: 'utf8' }));

const I18N_SRC = read('src/i18n.js');
async function bootI18n({ languages = ['en-US'], store = makeStore() } = {}) {
  const events = [];
  const sb = {
    console: { log() {}, warn() {}, error() {} }, Intl, URL, Promise, JSON, Map, Set, WeakMap, Proxy, Reflect, Object, Array, String, Number,
    location: { href: 'http://app.test/index.html' }, navigator: { languages, language: languages[0] }, localStorage: store,
    document: { currentScript: { src: 'http://app.test/i18n.js' }, documentElement: { lang: '', dir: '' }, querySelectorAll: () => [] },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } },
    addEventListener() {}, dispatchEvent: (e) => events.push(e),
    fetch: async (url) => {
      const p = ROOT + '/bot/i18n/' + new URL(url).pathname.replace(/^\/i18n\//, '');
      if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => null };
      return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
    },
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(I18N_SRC, sb);
  await sb.AppI18n.ready;
  return { I: sb.AppI18n, events, store };
}
const pref = (store) => JSON.parse(store.raw('app_lang') || '{}');

console.log('1. Ngôn ngữ mẹ đẻ (native) – 12 trường hợp hiển thị THPT');
{
  const r1 = await bootI18n({ store: makeStore({ app_lang: JSON.stringify({ ui: 'en', support: 'en', native: 'vi', v: 2, seen: true }) }) });
  check(r1.I.native() === 'vi', 'TH1: native = vi → được thấy THPT (dù giao diện English)', r1.I.native());
  for (const [raw, n] of [['vi-VN', 2], ['Vietnamese', 3], ['Tiếng Việt', 4], ['VI', 5]]) {
    const r = await bootI18n({ store: makeStore({ app_lang: JSON.stringify({ ui: 'en', support: 'en', native: raw, v: 2, seen: true }) }) });
    check(r.I.native() === 'vi', `TH${n}: native lưu dạng "${raw}" được chuẩn hóa thành vi`, r.I.native());
  }
  const r6 = await bootI18n({ store: makeStore({ app_lang: JSON.stringify({ ui: 'vi', support: 'vi', native: 'en', v: 2, seen: true }) }) });
  check(r6.I.native() === 'en' && r6.I.ui() === 'vi', 'TH6: giao diện tiếng Việt nhưng native = en → KHÔNG thấy THPT (không dùng ngôn ngữ giao diện)');
  const r7 = await bootI18n({ languages: ['vi-VN'] });
  check(r7.I.native() === null && r7.I.ui() === 'vi', 'TH7: máy tiếng Việt, chưa chọn native → native chưa rõ, không tự hiện THPT', r7.I.native());
  const s8 = makeStore({ app_lang: JSON.stringify({ ui: 'vi', support: 'vi', v: 2, seen: true }) });
  const r8 = await bootI18n({ languages: ['en-US'], store: s8 });
  check(r8.I.native() === 'vi' && pref(s8).native === 'vi', 'TH8: người dùng cũ đã tự chọn tiếng Việt → chuyển đổi một lần sang native = vi', JSON.stringify(pref(s8)));
  await r8.I.setUi('en');
  check(r8.I.native() === 'vi', 'TH8b: sau đó đổi giao diện sang English → native vẫn vi (không tự đổi theo giao diện)');
  const s9 = makeStore({ app_lang: JSON.stringify({ ui: 'auto', support: 'auto', v: 2, seen: true }) });
  const r9 = await bootI18n({ languages: ['vi-VN'], store: s9 });
  check(r9.I.native() === null && pref(s9).native === '', 'TH9: người dùng cũ để "theo máy" (máy tiếng Việt) → native chưa rõ, cần tự chọn', JSON.stringify(pref(s9)));
  const s10 = makeStore({ app_lang: JSON.stringify({ ui: 'en', support: 'en', native: 'vi', v: 2, seen: true }) });
  const r10 = await bootI18n({ store: s10 });
  r10.events.length = 0;
  await r10.I.setNative('fr');
  check(r10.I.native() === 'fr' && r10.events.some((e) => e.type === 'app-lang' && e.detail.native === 'fr'), 'TH10: đổi native vi → fr: phát app-lang (native=fr) để ẩn THPT ngay');
  const again = await bootI18n({ store: s10 });
  check(again.I.native() === 'fr', 'TH10b: mở lại app → native vẫn fr (đã lưu)');
  await again.I.setNative('Vietnamese');
  check(again.I.native() === 'vi', 'TH11: đổi lại native → vi: THPT hiện lại');
  await again.I.reset();
  check(again.I.native() === 'vi', 'TH11b: reset ngôn ngữ giao diện không xóa native');
  await again.I.setNative('');
  check(again.I.native() === null, 'TH12: xóa native (chưa chọn) → ẩn THPT');
  check(again.I.normLang('vi_VN') === 'vi' && again.I.normLang('xx') === null && again.I.normLang('') === null, 'normLang: vi_VN → vi, mã lạ/rỗng → null');
}

const CORE = read('bot/webapp/exam_core.js');
const THPT = read('bot/webapp/exam_thpt.js');
function stubEl() {
  const el = { className: '', textContent: '', innerHTML: '', onclick: null, hidden: false, dataset: {}, style: {}, children: [] };
  el.querySelector = () => stubEl();
  el.querySelectorAll = () => [];
  el.setAttribute = () => {}; el.addEventListener = () => {}; el.appendChild = () => {}; el.remove = () => {};
  return el;
}
function bootExam({ native = 'vi', store = makeStore() } = {}) {
  const { AppI18n } = makeI18n('vi');
  AppI18n.native = () => native;
  AppI18n.fmt = { date: (d) => new Date(d).toISOString() };
  const learn = [];
  const sb = {
    console, setTimeout, clearTimeout, setInterval, clearInterval, Intl, URL, Date, Math, JSON, Promise, Map, Set, Object, Array, String, Number,
    localStorage: store, navigator: { onLine: true }, location: { hash: '#/', href: 'http://app.test/webapp/exam.html' },
    document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], createElement: () => stubEl(), addEventListener() {}, body: stubEl(), documentElement: stubEl() },
    addEventListener() {}, AppI18n, LearningEvents: { record: (e) => learn.push(e) },
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(CORE, sb, { filename: 'exam_core.js' });
  vm.runInContext(THPT, sb, { filename: 'exam_thpt.js' });
  return { EX: sb.EX, sb, store, learn };
}

console.log('2. Module THPT tự khóa theo native');
{
  for (const n of ['en', null, 'fr', 'vi-VN']) check(!bootExam({ native: n }).EX.thpt, `native = ${n} → không nạp EX.thpt (không có hàm tạo đề / chấm điểm)`);
  check(!!bootExam({ native: 'vi' }).EX.thpt, 'native = vi → có EX.thpt');
}

const { EX, store: exStore, learn } = bootExam();
const TH = EX.thpt;

console.log('3. Cấu trúc đề (40 câu / 50 phút / 0,25 điểm)');
{
  const F = TH.FORMAT;
  check(F.total === 40 && F.minutes === 50 && F.point === 0.25 && F.scale === 10, '40 câu, 50 phút, 0,25 điểm/câu, thang 10');
  const n = Object.fromEntries(Object.entries(F.sections).map(([k, v]) => [k, v.n]));
  check(n.ordering === 5 && n.cloze === 5 && n.reading_1 === 10 && n.reading_2 === 8 && n.notice === 6 && n.leaflet === 6, 'Sắp xếp 5 · Điền từ 5 · Đọc 10 · Đọc 8 · Thông báo 6 · Leaflet 6', JSON.stringify(n));
  check(TH.checkFormat().length === 0, 'checkFormat: cấu hình hiện tại hợp lệ');
  check(F.layouts.A.order.join() === 'cloze,notice,leaflet,reading_1,reading_2,ordering' && F.layouts.B.order.join() === 'ordering,cloze,reading_1,reading_2,notice,leaflet', 'Bố cục A (tham chiếu 1102) và B (1116) đúng thứ tự');
  const bad = clone(F); bad.sections.cloze.n = 6;
  check(TH.checkFormat(bad).length === 2, 'checkFormat phát hiện tổng câu sai ở cả 2 bố cục');
  const bad2 = clone(F); bad2.layouts.A.order = ['cloze', 'cloze', 'leaflet', 'reading_1', 'reading_2', 'ordering'];
  check(TH.checkFormat(bad2).some((x) => /A: order/.test(x)), 'checkFormat phát hiện phần bị lặp/thiếu');
  for (const pt of TH.PTYPES.map((x) => x.id)) {
    for (const k of [5, 10, 15, 20]) {
      const p = TH.plan({ kind: 'practice', ptype: pt, n: k });
      const sum = p.units.reduce((a, u) => a + u.n, 0);
      if (sum !== k) check(false, `plan ${pt}/${k} đủ số câu`, sum);
    }
  }
  check(true, 'plan luyện tập: 8 dạng × 5/10/15/20 câu đều đủ số câu');
  check(TH.PTYPES.length === 8, 'Có đủ 8 dạng luyện tập');
}

console.log('4. Kiểm tra dữ liệu AI (validator)');
{
  const ok = (f, label) => { try { f(); check(true, label); } catch (e) { check(false, label, e.message); } };
  const no = (f, label) => { try { f(); check(false, label, 'không bị chặn'); } catch (e) { check(/^thpt /.test(e.message) && e.invalid === true, label, e.message); } };
  ok(() => TH.normCloze(clone(FX['cloze:5']), 5), 'Điền từ hợp lệ được nhận');
  ok(() => TH.normPoster(clone(FX['notice:6']), 6, 'notice'), 'Thông báo 6 chỗ trống hợp lệ');
  ok(() => TH.normPoster(clone(FX['leaflet:6']), 6, 'leaflet'), 'Leaflet 6 chỗ trống hợp lệ');
  ok(() => TH.normReading(clone(FX['reading:10:r1']), 10), 'Bài đọc 10 câu hợp lệ');
  ok(() => TH.normReading(clone(FX['reading:8:r2']), 8), 'Bài đọc 8 câu (có câu chèn câu [I]–[IV]) hợp lệ');
  ok(() => TH.normOrdering(clone(FX['ordering:5']), 5), 'Sắp xếp 5 câu hợp lệ');
  const c1 = clone(FX['cloze:5']); c1.passage = c1.passage.replace('(3) ______', '');
  no(() => TH.normCloze(c1, 5), 'Thiếu chỗ trống (3) → bị loại');
  const c2 = clone(FX['cloze:5']); c2.passage = c2.passage.replace('(4) ______', '(3) ______');
  no(() => TH.normCloze(c2, 5), 'Chỗ trống bị lặp số → bị loại');
  const c3 = clone(FX['cloze:5']); c3.questions[1].options.B = c3.questions[1].options.A;
  no(() => TH.normCloze(c3, 5), 'Hai phương án trùng nhau → bị loại');
  const c4 = clone(FX['cloze:5']); delete c4.questions[2].options.D;
  no(() => TH.normCloze(c4, 5), 'Chỉ 3 phương án → bị loại');
  const c5 = clone(FX['cloze:5']); c5.questions[0].correct = 'E';
  no(() => TH.normCloze(c5, 5), 'Đáp án ngoài A–D → bị loại');
  const c6 = clone(FX['cloze:5']); c6.questions[0].explanation_vi = 'Đáp án đúng là ' + LET[(LET.indexOf(c6.questions[0].correct) + 1) % 4] + ' vì hợp nghĩa.';
  no(() => TH.normCloze(c6, 5), 'Lời giải nói một đáp án khác với key → bị loại');
  const c7 = clone(FX['cloze:5']); c7.questions[0].explanation_vi = '';
  no(() => TH.normCloze(c7, 5), 'Thiếu lời giải tiếng Việt → bị loại');
  const r1 = clone(FX['reading:10:r1']); r1.questions[3].evidence_en = '';
  no(() => TH.normReading(r1, 10), 'Câu đọc hiểu thiếu bằng chứng trong bài → bị loại');
  const r2 = clone(FX['reading:10:r1']); r2.questions = r2.questions.slice(0, 9);
  no(() => TH.normReading(r2, 10), 'Bài đọc thiếu câu → bị loại');
  const r3 = clone(FX['reading:8:r2']); r3.paragraphs[0] = r3.paragraphs[0].replace('[III]', '');
  no(() => TH.normReading(r3, 8), 'Thiếu vị trí chèn [III] → bị loại');
  const r4 = clone(FX['reading:10:r1']); r4.paragraphs = [r4.paragraphs[0]];
  no(() => TH.normReading(r4, 10), 'Bài đọc quá ngắn / 1 đoạn → bị loại');
  const r5 = clone(FX['reading:10:r1']);
  r5.questions.forEach((q) => { q.options[q.correct] = q.options[q.correct] + ' which is clearly the longest and most detailed answer of all'; });
  no(() => TH.normReading(r5, 10), 'Đáp án đúng luôn dài nhất (lộ key) → bị loại');
  const o1 = clone(FX['ordering:5']); o1.questions[1].options.B = 'a – b – c – d';
  no(() => TH.normOrdering(o1, 5), 'Phương án sắp xếp thiếu mục → bị loại');
  const o2 = clone(FX['ordering:5']); o2.questions[1].options.C = o2.questions[1].options.A;
  no(() => TH.normOrdering(o2, 5), 'Hai cách sắp xếp trùng nhau → bị loại');
  const o3 = clone(FX['ordering:5']);
  const q0 = o3.questions[0], keyPerm = q0.options[q0.correct].split(' – ');
  q0.items = keyPerm.map((k) => q0.items.find((x) => x.key === k));
  q0.notes_vi = 'Chú ý đại từ và lời chào mở đầu.';
  const N = TH.normOrdering(o3, 5).questions[0];
  const o4 = clone(o3); o4.questions[0].notes_vi = 'Thứ tự b – a – c là hợp lý.';
  no(() => TH.normOrdering(o4, 5), 'Mục đã đúng thứ tự mà lời giải nhắc nhãn a/b/c → bị loại (không thể xáo an toàn)');
  check(!/ITEM_REF = [^\n]*\\b/.test(THPT), 'Nhận diện nhắc nhãn mục không bắt nhầm chữ tiếng Việt (vd. "ý bằng", "câu bị động")');
  const shown = N.items.map((x) => x.key).join('');
  const keyNow = N.options[LET.indexOf(N.correct)].replace(/[^a-f]/g, '');
  check(keyNow !== shown && N.items.length === 3 && N.items.every((x, i) => x.key === 'abc'[i]), 'Mục sắp xếp đã đúng thứ tự sẵn → tự xáo và đánh lại nhãn a, b, c', keyNow + ' / ' + shown);
  const restored = keyNow.split('').map((k) => N.items.find((x) => x.key === k).text).join('|');
  check(restored === keyPerm.map((k) => FX['ordering:5'].questions[0].items.find((x) => x.key === k).text).join('|'), 'Sau khi xáo, đáp án vẫn cho đúng thứ tự gốc');
  const p1 = clone(FX['notice:6']); p1.blocks = [p1.blocks[0]];
  no(() => TH.normPoster(p1, 6, 'notice'), 'Thông báo thiếu khối nội dung → bị loại');
  const p2 = clone(FX['notice:6']); p2.title = '';
  no(() => TH.normPoster(p2, 6, 'notice'), 'Thông báo thiếu tiêu đề → bị loại');
  const p3 = clone(FX['leaflet:6']); p3.kind = 'html<script>';
  check(TH.normPoster(p3, 6, 'leaflet').kind === 'leaflet', 'Loại văn bản lạ → về "leaflet" (không đưa chuỗi lạ ra giao diện)');
  check(TH.consistent('Đáp án đúng là B vì ...', 'B') && !TH.consistent('Chọn C vì ...', 'B') && TH.consistent('Phương án "in" đúng vì ...', 'A'), 'consistent(): phát hiện lời giải mâu thuẫn với key');
  const rich = TH.rich('<img src=x onerror=alert(1)> the __word__ [II]\nnext');
  check(!/<img/.test(rich) && /&lt;img/.test(rich) && /<u>word<\/u>/.test(rich) && /thpt-ins/.test(rich) && /<br>/.test(rich), 'rich(): escape HTML từ AI, chỉ cho gạch chân / dấu chèn / xuống dòng', rich);
}

function mockAI({ failOnce = {}, delay = 15 } = {}) {
  const st = { calls: 0, inflight: 0, max: 0, kinds: [], failed: {} };
  const fire = async (prompt, opt) => {
    st.calls += 1; st.inflight += 1; st.max = Math.max(st.max, st.inflight);
    try {
      await sleep(delay);
      const P = String(prompt);
      let kind, n, mix = '';
      if (/TASK: arrangement/.test(P)) { kind = 'ordering'; n = +P.match(/Create exactly (\d+) questions/)[1]; }
      else if (/TASK: cloze passage/.test(P)) { kind = 'cloze'; n = +P.match(/Insert exactly (\d+) numbered blanks/)[1]; }
      else if (/TASK: reading comprehension/.test(P)) { kind = 'reading'; n = +P.match(/Create exactly (\d+) questions/)[1]; mix = /sentence insertion/.test(P) ? 'r2' : n >= 10 ? 'r1' : 'p5'; }
      else if (/short public text/.test(P)) { kind = 'notice'; n = +P.match(/Insert exactly (\d+) numbered blanks/)[1]; }
      else if (/informational text/.test(P)) { kind = 'leaflet'; n = +P.match(/Insert exactly (\d+) numbered blanks/)[1]; }
      const id = kind + (mix ? ':' + mix : '');
      st.kinds.push(id);
      if (!opt || opt.json !== true || typeof opt.validate !== 'function') throw new Error('bad opts');
      if (!/Never copy, translate or closely paraphrase official exam papers/.test(P) || !/Output valid JSON only/.test(P)) throw new Error('prompt rules missing');
      if (failOnce[id] && !st.failed[id]) { st.failed[id] = true; throw EX.invalid('AI_INVALID ' + id); }
      const key = kind === 'reading' ? 'reading:' + n + ':' + mix : kind + ':' + n;
      if (!FX[key]) throw new Error('no fixture ' + key);
      const j = clone(FX[key]);
      opt.validate(j);
      return j;
    } finally { st.inflight -= 1; }
  };
  return { st, fire };
}

const host = () => stubEl();
console.log('5. Tạo đề thi thử: 6 phần riêng, tối đa 2 phần cùng lúc, chỉ tạo lại phần lỗi');
let MOCK_A, MOCK_B;
{
  const m = mockAI({ failOnce: { 'reading:r2': true } });
  EX.ai = m.fire;
  let err = null;
  try { await TH.create({ kind: 'mock', layout: 'A' }, host(), {}); } catch (e) { err = e; }
  check(err && err.shown === true && err.message === 'THPT_PARTIAL', 'Một phần lỗi → không mở đề, hiện màn lỗi (e.shown)', err && err.message);
  check(m.st.calls === 6 && m.st.max <= 2 && m.st.max === 2, '6 lệnh gọi AI cho 6 phần, không quá 2 lệnh cùng lúc', `calls=${m.st.calls} max=${m.st.max}`);
  const d = JSON.parse(exStore.raw('exam_thpt_draft_v1'));
  check(Object.keys(d.units).length === 5 && !d.units.reading_2, '5 phần đạt được lưu nháp, phần lỗi chưa có', Object.keys(d.units).join());
  check(!exStore.has('exam_active_v1'), 'Chưa có đề nào được mở (không ghi bài đang làm)');
  const before = m.st.calls;
  MOCK_A = await TH.create({ kind: 'mock', layout: 'A' }, host(), {});
  check(m.st.calls - before === 1 && m.st.kinds[m.st.kinds.length - 1] === 'reading:r2', 'Thử lại: chỉ tạo lại đúng phần lỗi (1 lệnh gọi)', m.st.kinds.join());
  check(!exStore.has('exam_thpt_draft_v1'), 'Tạo xong → xóa nháp');
  check(JSON.parse(exStore.raw('exam_thpt_cfg')).lastLayout === 'A', 'Ghi nhớ bố cục vừa dùng');
  const m2 = mockAI();
  EX.ai = m2.fire;
  MOCK_B = await TH.create({ kind: 'mock' }, host(), {});
  check(MOCK_B.layout === 'B' && m2.st.calls === 6, 'Đề kế tiếp tự đổi sang bố cục B, đủ 6 lệnh gọi');
  const used = JSON.parse(exStore.raw('exam_thpt_used_v1'));
  check(used.length >= 4 && used.every((t) => !/\{\{/.test(t)), 'Lưu tiêu đề đã dùng để lần sau tránh lặp chủ đề');
}

console.log('6. Ghép đề: đánh số 1–40, đáp án, nhãn AI');
{
  for (const A of [MOCK_A, MOCK_B]) {
    const L = TH.FORMAT.layouts[A.layout];
    const F = TH.flat(A);
    check(A.sections.map((s) => s.id).join() === L.order.join() && A.ref === L.ref, `Bố cục ${A.layout}: thứ tự phần đúng (tham chiếu ${L.ref})`);
    check(F.length === 40 && F.every(({ q }, i) => q.n === i + 1), `Bố cục ${A.layout}: đánh số liên tục 1–40`);
    check(A.sections.every((s) => s.from === s.questions[0].n && s.to === s.questions[s.questions.length - 1].n), `Bố cục ${A.layout}: mỗi phần có from/to đúng`);
    check(TH.validate(A).length === 0, `Bố cục ${A.layout}: validate() không có lỗi`, JSON.stringify(TH.validate(A)));
    check(F.every(({ q }) => q.options.length === 4 && LET.includes(q.correct) && !q.wrong_reason_vi[q.correct] && Object.keys(q.wrong_reason_vi).length === 3), `Bố cục ${A.layout}: 4 phương án, 1 key, giải thích 3 phương án sai`);
    check(F.every(({ q }) => q.explanation_vi.length >= 12) && F.filter(({ s }) => s.type === 'reading').every(({ q }) => q.evidence_en && q.prompt_en), `Bố cục ${A.layout}: có lời giải tiếng Việt, câu đọc hiểu có bằng chứng`);
    const fills = A.sections.filter((s) => ['cloze', 'notice', 'leaflet'].includes(s.type));
    check(fills.every((s) => s.questions.every((q) => JSON.stringify(s.stimulus).split('{{Q' + q.n + '}}').length === 2)), `Bố cục ${A.layout}: chỗ trống trong văn bản khớp số câu toàn đề`);
    check(A.minutes === 50 && A.feedback === 'end' && A.startedAt === 0 && A.endsAt === 0, `Bố cục ${A.layout}: chưa tính giờ cho tới khi bấm bắt đầu, chấm cuối bài`);
    const keys = LET.map((k) => F.filter(({ q }) => q.correct === k).length);
    check(Math.max(...keys) - Math.min(...keys) <= 3, `Bố cục ${A.layout}: đáp án phân bố đều A/B/C/D (${keys.join('/')})`);
  }
  check(/Nội dung do AI tạo, không phải đề thi chính thức của Bộ GD&ĐT\./.test(TH.TXT.label) && /mô phỏng cấu trúc đề thi tốt nghiệp THPT/.test(TH.TXT.label), 'Có nhãn "Đề luyện tập mô phỏng… không phải đề thi chính thức của Bộ GD&ĐT."');
  const src = THPT;
  check((src.match(/TH\.TXT\.label|T\.label/g) || []).length >= 3, 'Nhãn AI được dùng ở màn bắt đầu, phòng thi và chữa bài', (src.match(/TH\.TXT\.label|T\.label/g) || []).length);
  const unitsSrc = { cloze: FX['cloze:5'] };
  const plan = { kind: 'practice', ptype: 'cloze', units: [{ id: 'p1', type: 'cloze', n: 5 }] };
  const before = clone(TH.normCloze(clone(unitsSrc.cloze), 5));
  const P = TH.assemble(plan, { p1: before }, {});
  check(P.sections[0].questions.every((q, i) => q.options[LET.indexOf(q.correct)] === before.questions[i].options[LET.indexOf(before.questions[i].correct)]), 'Trộn vị trí đáp án không làm đổi nội dung đáp án đúng');
  check(P.sections[0].questions.every((q, i) => Object.entries(q.wrong_reason_vi).every(([k, v]) => {
    const t = q.options[LET.indexOf(k)]; const j = before.questions[i].options.indexOf(t); return v === before.questions[i].wrong_reason_vi[LET[j]];
  })), 'Giải thích phương án sai đi theo đúng phương án sau khi trộn');
  check(P.feedback === 'instant' && TH.assemble(plan, { p1: clone(before) }, { feedback: 'end' }).feedback === 'end', 'Luyện tập: mặc định xem giải thích ngay, có thể chọn xem cuối bài');
  check(P.startedAt > 0 && P.minutes === 0 && P.kind === 'practice', 'Luyện tập: không giới hạn giờ, bắt đầu ngay');
}

console.log('7. Chấm điểm trên máy (0,25 điểm/câu)');
{
  const A = clone(MOCK_A);
  const F = TH.flat(A);
  const t0 = Date.now() - 60 * 60000;
  A.startedAt = t0; A.endsAt = t0 + 50 * 60000;
  const ans = (pred) => { A.answers = {}; F.forEach(({ q }, i) => { const v = pred(q, i); if (v) A.answers[q.n] = v; }); };
  const wrongOf = (q) => LET[(LET.indexOf(q.correct) + 1) % 4];
  ans((q) => q.correct); A.submittedAt = t0 + 30 * 60000;
  let g = TH.grade(A);
  check(g.score === 10 && g.correct === 40 && g.wrong === 0 && g.blank === 0 && g.accuracy === 1, '40/40 đúng → 10 điểm');
  check(g.duration === 1800, 'Thời gian làm bài = 30 phút', g.duration);
  ans((q, i) => (i < 30 ? q.correct : wrongOf(q)));
  g = TH.grade(A);
  check(g.score === 7.5 && g.correct === 30 && g.wrong === 10 && g.blank === 0, '30 đúng + 10 sai → 7,5 điểm');
  ans((q, i) => (i < 20 ? q.correct : null)); A.submittedAt = t0 + 80 * 60000;
  g = TH.grade(A);
  check(g.score === 5 && g.blank === 20 && g.wrong === 0, '20 đúng + 20 bỏ trống → 5 điểm, bỏ trống không trừ điểm');
  check(g.duration === 3000, 'Nộp sau giờ (tự nộp khi hết giờ) → thời gian tính tối đa 50 phút', g.duration);
  ans((q, i) => (i % 4 === 0 ? q.correct : i % 4 === 1 ? wrongOf(q) : null));
  g = TH.grade(A);
  check(g.correct === 10 && g.wrong === 10 && g.blank === 20 && g.score === 2.5, '10 đúng · 10 sai · 20 trống → 2,5 điểm');
  check(Object.keys(g.bySection).length === 6 && Object.values(g.bySection).reduce((a, x) => a + x.n, 0) === 40, 'Kết quả theo từng phần (6 phần, đủ 40 câu)');
  check(['reading', 'vocabulary', 'grammar', 'ordering', 'cloze'].every((k) => g.bySkill[k]), 'Kết quả theo kỹ năng: đọc hiểu, từ vựng, ngữ pháp, sắp xếp, điền từ', Object.keys(g.bySkill).join());
  check(TH.score(33) === 8.25 && TH.score(1) === 0.25 && TH.score(0) === 0, 'Quy đổi: 33 câu = 8,25; 1 câu = 0,25');
  const rec = TH.record(A, g);
  check(rec.score === 2.5 && rec.total === 40 && /10\/40 câu đúng/.test(rec.detail), 'Bản ghi lịch sử có điểm, số câu, mô tả tiếng Việt');

  console.log('8. Làm lại câu sai (không gọi AI)');
  const calls0 = { n: 0 }; EX.ai = async () => { calls0.n += 1; throw new Error('no AI'); };
  ans((q, i) => (i < 30 ? q.correct : i < 35 ? wrongOf(q) : null));
  const R = TH.retryAttempt(A);
  check(R && R.total === 10 && TH.flat(R).every(({ q }, i) => q.n === i + 1), 'Tạo bài 10 câu sai/bỏ trống, đánh số lại 1–10');
  check(calls0.n === 0 && R.kind === 'practice' && R.feedback === 'instant' && R.retryOf === A.id, 'Không gọi AI, là bài luyện tập có giải thích ngay');
  check(TH.validate(R).length === 0, 'Bài làm lại vẫn qua validate (chỗ trống khác được điền sẵn đáp án đúng)', JSON.stringify(TH.validate(R)));
  ans((q) => q.correct);
  check(TH.retryAttempt(A) === null, 'Không có câu sai → không tạo bài làm lại');

  console.log('9. Learning Hub (exam_thpt)');
  learn.length = 0;
  ans((q, i) => (i < 30 ? q.correct : null));
  const g2 = TH.grade(A), rec2 = Object.assign({ at: Date.now() }, TH.record(A, g2));
  const nEv = EX.learning(A, rec2);
  const evs = clone(learn);
  check(nEv === evs.length && evs.length >= 4, 'Thi thử: ghi sự kiện theo kỹ năng + tổng đề', nEv);
  check(evs.every((e) => e.source_module === 'exam_thpt'), 'source_module = exam_thpt');
  check(new Set(evs.map((e) => e.event_id)).size === evs.length && evs.every((e) => e.event_id.startsWith('exam:' + A.id + ':')), 'event_id duy nhất, gắn với id bài thi (ghi lại không bị trùng)');
  const all = evs.find((e) => e.activity_type === 'exam_complete');
  check(all && all.score === 7.5 && all.max_score === 10 && all.skill === 'general' && all.metadata.question_count === 40, 'Sự kiện tổng: 7,5/10, 40 câu', JSON.stringify(all));
  check(evs.filter((e) => e.activity_type === 'exam_section_complete').every((e) => ['reading', 'vocabulary', 'grammar', 'writing'].includes(e.skill)), 'Kỹ năng ánh xạ về kỹ năng sẵn có (reading/vocabulary/grammar/writing)');
  const P = clone(A); P.kind = 'practice'; P.id = 'prac1';
  learn.length = 0;
  EX.learning(P, Object.assign({ at: Date.now() }, TH.record(P, TH.grade(P))));
  const pev = clone(learn);
  check(pev.length > 0 && pev.every((e) => e.activity_type === 'drill_complete' && e.target_type === 'drill'), 'Luyện tập: sự kiện drill_complete, không có exam_complete');
  const py = execFileSync('python3', ['-c', [
    'import sys, json, types, logging',
    "sys.path[:0] = [sys.argv[1] + '/bot', sys.argv[1] + '/pyshims']",
    "sys.modules.setdefault('appbridge', types.ModuleType('appbridge'))",
    'logging.disable(logging.CRITICAL)',
    'from system import learning_hub as hub',
    'out = []',
    'for e in json.load(sys.stdin):',
    '    try:',
    '        n = hub.normalize_activity(e); out.append([True, n["source_module"], n["skill"]])',
    '    except Exception as x:',
    '        out.append([False, str(getattr(x, "code", x)), e.get("event_id")])',
    'print(json.dumps(out))',
  ].join('\n'), ROOT], { input: JSON.stringify(evs.concat(pev)), encoding: 'utf8', env: Object.assign({}, process.env, { PYTHONDONTWRITEBYTECODE: '1' }) });
  const res = JSON.parse(py);
  check(res.every((r) => r[0] && r[1] === 'exam_thpt'), 'Python learning_hub.normalize_activity chấp nhận mọi sự kiện THPT', JSON.stringify(res.filter((r) => !r[0])));
}

console.log('10. Lưu trữ: lịch sử, bài đang làm, giữ chỗ');
{
  const h0 = EX.history.all().length;
  for (let i = 0; i < 125; i++) EX.history.add({ id: 't' + i, exam: 'thpt', at: i });
  for (let i = 0; i < 3; i++) EX.history.add({ id: 'i' + i, exam: 'ielts', at: i });
  const h = EX.history.all();
  check(h.filter((x) => x.exam === 'thpt').length === 120 && h.filter((x) => x.exam === 'ielts').length === 3 + h0, 'Lịch sử THPT giới hạn riêng 120 bài, không đẩy mất lịch sử IELTS/SAT');
  const a = { id: 'x1', exam: 'thpt', kind: 'mock', endsAt: Date.now() + 1000 };
  EX.active.hold(a);
  check(EX.active.held().id === 'x1', 'hold(): giữ bài THPT đang làm khi người dùng mở IELTS/SAT');
  check(EX.active.release().id === 'x1' && EX.active.held() === null, 'release(): trả lại đúng bài, xóa chỗ giữ');
  EX.active.hold(Object.assign({}, a, { finished: true }));
  check(EX.active.held() === null, 'Bài đã nộp không được giữ lại');
  const keys = ['exam_thpt_draft_v1', 'exam_thpt_used_v1', 'exam_thpt_cfg', 'exam_active_hold_v1'];
  check(keys.every((k) => !/key|token|secret|password/i.test(k)), 'Khóa lưu trữ THPT không bị sao lưu nhầm thành bí mật');
}

console.log('11. PRO × ngôn ngữ mẹ đẻ (lớp vỏ app)');
{
  const ent = (productIdentifier, expiresMs) => ({ identifier: 'pro', isActive: true, productIdentifier, expirationDate: expiresMs == null ? null : new Date(expiresMs).toISOString(), willRenew: true, periodType: 'NORMAL' });
  const ci = (e) => ({ entitlements: { active: e ? { pro: e } : {}, all: {} }, managementURL: '' });
  const RC = {
    info: ci(null), listener: null,
    async configure() {}, async addCustomerInfoUpdateListener(cb) { this.listener = cb; return 'L1'; },
    async getCustomerInfo() { return { customerInfo: this.info }; }, async getOfferings() { return { current: { identifier: 'default', availablePackages: [] } }; },
    async purchasePackage() { throw new Error('unused'); }, async restorePurchases() { return { customerInfo: this.info }; },
    push(info) { this.info = info; if (this.listener) this.listener({ customerInfo: info }); },
  };
  let created = null;
  const mk = () => ({ hidden: false, innerHTML: '', handlers: {}, attrs: {}, scrollTop: 0, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(n, f) { this.handlers[n] = f; }, querySelector() { return { scrollTop: 0 }; } });
  const store = new Map();
  const { Lx, AppI18n } = makeI18n('vi');
  let NATIVE = 'vi';
  AppI18n.native = () => NATIVE;
  AppI18n.fmt = { number: (n, o) => new Intl.NumberFormat('vi-VN', o).format(n), date: (d) => new Date(d).toLocaleDateString('vi-VN'), time: (d) => new Date(d).toLocaleTimeString('vi-VN') };
  const toasts = [];
  let card = null; const anchor = { parentNode: { insertBefore: (el) => { card = el; } } };
  const sb = {
    console, setTimeout, clearTimeout, TextEncoder, TextDecoder, crypto: globalThis.crypto, URL, Intl, Date, Math, JSON, Promise,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    fetch: async (u) => ({ ok: true, json: async () => (String(u).startsWith('app.config.json') ? { pro: { rcKey: 'goog_test_key', entitlement: 'pro', freeLimit: 0, freeInterp: 0, cycleDays: 30, freeTeacherMin: 4, freeSessionMin: 4, freeInterpMin: 4, lockExam: true } } : {}) }),
    document: {
      readyState: 'complete', hidden: false, body: { appendChild() {} }, addEventListener() {}, querySelectorAll: () => [], getElementById: () => null,
      querySelector: (sel) => (sel === '[data-thpt-card]' ? card : /#vTutor/.test(sel) ? anchor : null),
      createElement: () => {
        created = mk();
        created.dataset = {}; created.remove = function () { if (card === this) card = null; };
        return created;
      },
    },
    Capacitor: { isNativePlatform: () => true, isPluginAvailable: (n) => n === 'Purchases', Plugins: { Purchases: RC }, registerPlugin: () => RC },
    AppI18n, Ads: { setPremium() {}, block() {} }, AppHost: { toast() {}, openExternal() {}, openWebApp() {} },
    Lx, toast: (m) => toasts.push(m), ico: (id) => '<svg data-i="' + id + '"></svg>', careerBlocked: () => false, CAREER_PAGE: /^\/webapp\/career[-_]english/i,
    mapWebAppUrl: (url) => { const u = new URL(url, 'http://app.local/'); return { src: (/^\/webapp\/exam(\.html)?\/?$/.test(u.pathname) ? '/webapp/exam.html' : u.pathname) + u.search + u.hash }; },
  };
  sb.window = sb; sb.location = { href: 'http://app.local/index.html' };
  vm.createContext(sb);
  vm.runInContext(read('src/premium.js'), sb, { filename: 'premium.js' });
  const appJs = read('src/app.js');
  const cut = (start, end) => { const i = appJs.indexOf(start); const j = appJs.indexOf(end, i); if (i < 0 || j < 0) throw new Error('marker ' + start); return appJs.slice(i, j + end.length); };
  const thptSrc = cut('  const Thpt = {', '\n  };\n');
  const gateSrc = cut('  function examBlocked(url) {', '\n  }\n');
  vm.runInContext(thptSrc + gateSrc + '\nthis.__shell = { Thpt, examBlocked };', sb, { filename: 'app.js#thpt' });
  const { Thpt, examBlocked } = sb.__shell;
  const P = sb.AppPro;
  const wallHtml = () => (created && !created.hidden ? created.innerHTML : '');
  await sleep(120);
  const THPT_URLS = ['/webapp/exam?exam=thpt', '/webapp/exam.html?exam=thpt&x=1', '/webapp/exam.html#/thpt', '/webapp/exam#/history/thpt', '/webapp/exam.html?x=1#/thpt?y=2'];
  const OTHER = ['/webapp/exam', '/webapp/exam.html#/ielts', '/webapp/exam.html?exam=sat'];
  check(THPT_URLS.every((u) => Thpt.isUrl(u)) && OTHER.every((u) => !Thpt.isUrl(u)) && !Thpt.isUrl('/webapp/exam?exam=thptx'), 'Nhận diện mọi URL vào THPT, không nhận nhầm IELTS/SAT');
  const states = {
    free: () => RC.push(ci(null)),
    pro: () => RC.push(ci(ent('annual:yearly', Date.now() + 365 * DAY))),
    expired: () => RC.push(ci(ent('annual:yearly', Date.now() - 60000))),
  };
  const rows = [];
  for (const [st, set] of Object.entries(states)) {
    set(); await sleep(40);
    for (const nat of ['vi', 'en', 'fr', null]) {
      NATIVE = nat;
      for (const u of THPT_URLS) {
        toasts.length = 0;
        const blocked = examBlocked(u);
        await sleep(5);
        const want = !(nat === 'vi' && st === 'pro');
        const wall = wallHtml();
        let ok = blocked === want;
        if (nat !== 'vi') ok = ok && toasts.length === 1 && /không dành cho ngôn ngữ mẹ đẻ/.test(toasts[0]) && !wall;
        if (nat === 'vi' && st !== 'pro') ok = ok && /Luyện thi tốt nghiệp THPT dành riêng cho PRO/.test(wall);
        if (!ok) rows.push(`${st}/${nat}/${u}: blocked=${blocked} toast=${toasts.join('|')} wall=${!!wall}`);
        P.closePaywall && P.closePaywall();
      }
      for (const u of OTHER) {
        const blocked = examBlocked(u);
        if (blocked !== (st !== 'pro')) rows.push(`${st}/${nat}/${u}: IELTS/SAT blocked=${blocked}`);
        P.closePaywall && P.closePaywall();
      }
    }
  }
  check(rows.length === 0, 'Ma trận 3 trạng thái PRO × 4 native × 8 URL: THPT chỉ mở khi native=vi VÀ PRO còn hạn; IELTS/SAT giữ nguyên khóa PRO cũ', rows.slice(0, 4).join(' || '));
  states.free(); await sleep(40); NATIVE = 'en';
  examBlocked('/webapp/exam?exam=thpt');
  check(!wallHtml(), 'native ≠ vi + FREE: không mở Paywall THPT (chỉ báo mục không khả dụng)');
  NATIVE = 'vi';
  P.openPaywall({ feature: 'exam', source: 'exam' }); await sleep(10);
  check(wallHtml().length > 200 && !/Luyện thi tốt nghiệp THPT dành riêng|Gợi ý cho một đợt ôn thi/.test(wallHtml()) && /aria-checked="true" data-plan="m12"/.test(wallHtml()), 'Paywall IELTS/SAT không bị đổi sang lời mời THPT, vẫn chọn sẵn gói 12 tháng (THPT chỉ có trong danh sách quyền lợi PRO)');
  P.closePaywall();
  NATIVE = 'vi'; card = null;
  Thpt.sync();
  check(card && card.dataset.webapp === '/webapp/exam?exam=thpt' && card.lang === 'vi' && /data-pro-badge="exam"/.test(card.innerHTML) && /Luyện thi tốt nghiệp THPT/.test(card.innerHTML), 'native = vi → thẻ THPT xuất hiện ở mục Luyện thi, có huy hiệu PRO');
  Thpt.sync();
  check(card !== null, 'sync() gọi lại không chèn trùng thẻ');
  NATIVE = 'en'; Thpt.sync();
  check(card === null, 'native đổi sang en → thẻ THPT bị gỡ khỏi DOM (không chỉ ẩn bằng CSS)');
}

console.log('12. Kiểm tra tĩnh');
{
  const html = read('bot/webapp/exam.html');
  const order = ['exam_core.js', 'exam_ielts.js', 'exam_sat.js', 'exam_thpt.js', 'exam.js'].map((f) => html.indexOf('src="' + f + '"'));
  check(order.every((x) => x > 0) && order.every((x, i) => i === 0 || x > order[i - 1]), 'exam.html nạp exam_thpt.js sau exam_sat.js và trước exam.js', order.join());
  const dirs = fs.readdirSync(path.join(ROOT, 'bot/i18n')).filter((d) => fs.existsSync(path.join(ROOT, 'bot/i18n', d, 'app.json')));
  const leak = dirs.filter((d) => d !== 'vi' && Object.values(JSON.parse(read('bot/i18n/' + d + '/app.json'))).some((v) => /THPT|tốt nghiệp/i.test(JSON.stringify(v))));
  check(leak.length === 0, 'Không có chuỗi THPT trong catalog ngôn ngữ khác (không dịch THPT)', leak.join());
  const lines = THPT.split('\n');
  check(!lines.some((l) => /^\s*\/\/|^\s*\/\*/.test(l)) && !/\sconsole\.log\(/.test(THPT), 'exam_thpt.js không có comment / console.log');
  const exam = read('bot/webapp/exam.js');
  check(/function blockThpt\(/.test(exam) && /#\/thpt/.test(exam) && /EX\.thpt\.home\(/.test(exam), 'exam.js có cổng chặn THPT trong router (#/thpt, #/history/thpt, ?exam=thpt)');
  const lh = read('bot/system/learning_hub.py');
  check(/'exam_thpt'/.test(lh.split('SOURCE_MODULES = ')[1].split(')')[0]), 'learning_hub.SOURCE_MODULES có exam_thpt');
}

console.log('\nHướng dẫn sử dụng có mục THPT (chỉ tiếng mẹ đẻ Tiếng Việt)');
{
  const { createRequire } = await import('node:module');
  const prevWin = globalThis.window;
  globalThis.window = { AppI18n: makeI18n('vi').AppI18n };
  const Guide = createRequire(import.meta.url)(path.join(ROOT, 'src/guide.js'));
  const vi = Guide.visible({ nativeVi: true }), en = Guide.visible({ nativeVi: false });
  const ids = (l) => l.map((x) => x.s.id);
  check(ids(vi).includes('thpt') && !ids(en).includes('thpt') && vi.length === en.length + 1, 'mục "Luyện thi tốt nghiệp THPT" chỉ hiện khi tiếng mẹ đẻ là Tiếng Việt', ids(vi).join(','));
  const txt = (l, id) => JSON.stringify(l.find((x) => x.s.id === id).blocks.map((b) => ({ ...b })));
  check(txt(vi, 'thpt').includes('gói 3 tháng') && txt(vi, 'thpt').includes('webapp:/webapp/exam?exam=thpt'), 'mục THPT: cách vào, các bước, gói 3 tháng chọn sẵn, nút mở');
  check(txt(vi, 'pro').includes('Luyện thi tốt nghiệp THPT') && !txt(en, 'pro').includes('THPT') && txt(vi, 'ai').includes('THPT') && !txt(en, 'ai').includes('THPT'), 'mục Gói PRO và Gia sư AI nhắc THPT chỉ với người Việt');
  check(Guide.toMarkdown().includes('## 10. 🎓 Luyện thi tốt nghiệp THPT môn Tiếng Anh'), 'docs/HUONG_DAN_SU_DUNG.md (gen_guide) có mục THPT');
  globalThis.window = prevWin;
}

console.log(`\n${fail ? '❌' : '✅'} test_thpt: ${pass} đạt, ${fail} lỗi`);
process.exit(fail ? 1 : 0);
