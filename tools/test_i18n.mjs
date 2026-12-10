#!/usr/bin/env node
import fs from 'node:fs';
import vm from 'node:vm';

const ROOT = new URL('..', import.meta.url).pathname;
const SRC = fs.readFileSync(ROOT + 'src/i18n.js', 'utf8');
const VI = JSON.parse(fs.readFileSync(ROOT + 'bot/i18n/vi/app.json', 'utf8'));
let passed = 0, failed = 0;
function check(ok, msg, extra) { if (ok) passed++; else failed++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (!ok && extra !== undefined ? '  → ' + extra : '')); }

function makeStore(init) {
  const m = new Map(Object.entries(init || {}));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), dump: () => Object.fromEntries(m) };
}

async function boot({ languages = ['en-US'], store = makeStore(), offline = false } = {}) {
  const root = { lang: '', dir: '' };
  const events = [];
  const sb = {
    console: { log() {}, warn() {}, error() {} }, Intl, URL, Promise, JSON, Map, Set, WeakMap, Proxy, Reflect, Object, Array, String, Number,
    location: { href: 'http://app.test/index.html' },
    navigator: { languages, language: languages[0] },
    localStorage: store,
    document: { currentScript: { src: 'http://app.test/i18n.js' }, documentElement: root, querySelectorAll: () => [] },
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } },
    addEventListener() {}, dispatchEvent: (e) => events.push(e),
    fetch: async (url) => {
      if (offline) throw new TypeError('Failed to fetch');
      const rel = new URL(url).pathname.replace(/^\/i18n\//, '');
      const p = ROOT + 'bot/i18n/' + rel;
      if (!fs.existsSync(p)) return { ok: false, status: 404, json: async () => null };
      return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(p, 'utf8')) };
    },
  };
  sb.window = sb;
  vm.createContext(sb);
  vm.runInContext(SRC, sb);
  await sb.AppI18n.ready;
  return { I: sb.AppI18n, root, events, store };
}

console.log('Test 1 – nhận ngôn ngữ máy (auto detection)');
for (const [tag, want] of [['vi-VN', 'vi'], ['fr-FR', 'fr'], ['ja-JP', 'ja'], ['ko-KR', 'ko'], ['de-DE', 'de'], ['es-ES', 'es'], ['es-MX', 'es'], ['pt-BR', 'pt-BR'], ['pt-PT', 'pt-PT'],
  ['zh-TW', 'zh-Hant'], ['zh-HK', 'zh-Hant'], ['zh-Hant-TW', 'zh-Hant'], ['zh-CN', 'zh-Hans'], ['en-GB', 'en'], ['ar-EG', 'ar'], ['he-IL', 'he'], ['iw', 'he'], ['hi-IN', 'hi'], ['nb-NO', 'no']]) {
  const { I } = await boot({ languages: [tag] });
  check(I.ui() === want && I.support() === want, `${tag} → ${want}`, I.ui());
}
{
  const { I } = await boot({ languages: ['xx-YY', 'tlh', 'it-IT'] });
  check(I.ui() === 'it', 'bỏ qua mã lạ, lấy ngôn ngữ kế tiếp của máy (it-IT → it)', I.ui());
  const r = await boot({ languages: ['xx-YY'] });
  check(r.I.ui() === 'en', 'không ngôn ngữ nào khớp → English (mặc định)', r.I.ui());
}

console.log('Test 2 – chọn tay được giữ sau khi mở lại app (manual override)');
{
  const store = makeStore();
  const a = await boot({ languages: ['ja-JP'], store });
  check(a.I.ui() === 'ja', 'máy tiếng Nhật → giao diện tiếng Nhật');
  await a.I.setUi('fr');
  check(a.I.ui() === 'fr' && a.root.lang === 'fr', 'chọn French → đổi ngay, <html lang="fr">');
  check(a.events.some((e) => e.type === 'app-lang' && e.detail.ui === 'fr'), 'phát sự kiện app-lang để các màn hình vẽ lại');
  const b = await boot({ languages: ['ja-JP'], store });
  check(b.I.ui() === 'fr', 'mở lại app (máy vẫn tiếng Nhật) → vẫn French, không quay về Japanese', b.I.ui());
  await b.I.reset();
  check(b.I.ui() === 'ja' && b.I.pref().ui === 'auto', 'reset → theo máy lại (Japanese)');
  const bad = await boot({ languages: ['ko-KR'], store: makeStore({ app_lang: '{hỏng' }) });
  check(bad.I.ui() === 'ko', 'giá trị lưu bị hỏng → bỏ qua, theo máy, không crash');
  const gone = await boot({ languages: ['ko-KR'], store: makeStore({ app_lang: JSON.stringify({ ui: 'tlh', support: 'auto' }) }) });
  check(gone.I.ui() === 'ko', 'mã ngôn ngữ đã lưu không còn trong registry → theo máy');
}

console.log('Test 3/4 – ngôn ngữ giao diện tách khỏi ngôn ngữ giải thích');
{
  const { I } = await boot({ languages: ['fr-FR'] });
  check(I.ui() === 'fr' && I.support() === 'fr', 'mặc định ngôn ngữ giải thích = ngôn ngữ giao diện (French/French)');
  await I.setUi('ja'); await I.setSupport('en');
  check(I.ui() === 'ja' && I.support() === 'en', 'giao diện Japanese + giải thích English được lưu riêng');
  check(I.t('app.lang.support_set', { lang: 'X' }).includes('X') && I.t('app.lang.app_language') !== VI['app.lang.app_language'], 'chuỗi giao diện vẫn là tiếng Nhật, không lẫn tiếng Việt');
  const filled = I.t('app.lang.support_hint');
  check(!/\{support_lang\}/.test(filled), '{support_lang} tự điền tên ngôn ngữ giải thích');
}

console.log('Fallback và catalog');
{
  const { I } = await boot({ languages: ['pt-PT'] });
  check(JSON.stringify(I.chain('pt-PT')) === JSON.stringify(['pt-PT', 'pt-BR', 'en']), 'chuỗi fallback pt-PT → pt-BR → en', JSON.stringify(I.chain('pt-PT')));
  const ptBR = JSON.parse(fs.readFileSync(ROOT + 'bot/i18n/pt-BR/app.json', 'utf8'));
  const ptPT = JSON.parse(fs.readFileSync(ROOT + 'bot/i18n/pt-PT/app.json', 'utf8'));
  const k = Object.keys(ptBR).find((x) => !(x in ptPT) && !/\{/.test(ptBR[x]));
  check(I.t(k) === ptBR[k], 'khóa pt-PT chưa dịch → lấy pt-BR trước khi về English', k);
  check(I.t('app.lang.done') === ptPT['app.lang.done'], 'khóa pt-PT đã dịch → dùng pt-PT');
  const miss = I.t('app.khong_co.khoa_nay');
  check(typeof miss === 'string' && miss.length > 0 && !/undefined|null/.test(miss), 'khóa không tồn tại → chuỗi an toàn, không undefined/null', miss);
}
{
  const { I } = await boot({ languages: ['nl-NL'] });
  const nl = JSON.parse(fs.readFileSync(ROOT + 'bot/i18n/nl/app.json', 'utf8'));
  const en = JSON.parse(fs.readFileSync(ROOT + 'bot/i18n/en/app.json', 'utf8'));
  check(I.t('app.lang.done') === nl['app.lang.done'], 'ngôn ngữ dịch một phần (nl): chuỗi đã dịch hiện tiếng Hà Lan');
  const k = Object.keys(en).find((x) => !(x in nl) && !/\{/.test(en[x]));
  check(I.t('app.dialog.dong') === nl['app.dialog.dong'] && I.t(k) === en[k] && I.t(k) !== VI[k], 'chuỗi chưa dịch về English, không về tiếng Việt', k);
  check(I.info('nl').status === 'partial' && I.info('fr').status === 'full', 'registry đánh dấu partial / full đúng thực tế');
}

console.log('Test 7 – RTL');
for (const code of ['ar', 'he', 'fa', 'ur']) {
  const { I, root } = await boot({ languages: [code] });
  check(root.dir === 'rtl' && root.lang === code && I.dir() === 'rtl', `${code}: <html dir="rtl" lang="${code}">`);
}
{
  const { I, root } = await boot({ languages: ['ar'] });
  await I.setUi('en');
  check(root.dir === 'ltr', 'đổi từ Arabic sang English → dir quay về ltr');
}

console.log('Định dạng theo locale');
{
  const { I } = await boot({ languages: ['de-DE'] });
  check(I.fmt.number(1234.5) === '1.234,5', 'số kiểu Đức 1.234,5', I.fmt.number(1234.5));
  check(I.plural(1, 'ru') === 'one' && I.plural(3, 'ru') === 'few' && I.plural(5, 'ru') === 'many' && I.plural(0, 'ar') === 'zero', 'quy tắc số nhiều theo CLDR (ru, ar)');
}

console.log('Test 8 – không tải được catalog (offline/lỗi file)');
{
  const { I } = await boot({ languages: ['fr-FR'], offline: true });
  const v = I.t('app.lang.done');
  check(typeof v === 'string' && v.length > 0 && !/undefined/.test(v), 'không crash, trả chuỗi an toàn', v);
}

console.log('lazy() với object tạo ở khung trang con (iframe)');
{
  const { I } = await boot({ languages: ['vi-VN'] });
  const o = vm.runInNewContext("({ a: '@@v6.app.hoc_6000_tu', list: [{ b: '@@v6.app.hoc_tu' }] })");
  const p = I.lazy(o);
  check(p.a === I.t('v6.app.hoc_6000_tu') && p.list[0].b === I.t('v6.app.hoc_tu'), 'object khác realm vẫn được dịch, không lộ @@khóa', p.a);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
