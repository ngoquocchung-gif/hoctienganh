#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SRC = read('src/analytics.js');
let passed = 0, failed = 0;
const check = (ok, msg, extra) => { if (ok) passed++; else failed++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (!ok && extra ? ' → ' + extra : '')); };

function makeApp(opts = {}) {
  const calls = [], store = new Map(Object.entries(opts.store || {}));
  const rec = (name) => (arg) => { calls.push({ name, arg: JSON.parse(JSON.stringify(arg || {})) }); return Promise.resolve({}); };
  const UsageAnalytics = {
    getState: () => (opts.fail ? Promise.reject(new Error('no plugin')) : Promise.resolve({ available: opts.available !== false })),
    setEnabled: rec('setEnabled'), logEvent: rec('logEvent'), setUserProperty: rec('setUserProperty'),
  };
  const pro = { on: false }, subs = [];
  const window = {
    AppI18n: { lang: () => opts.lang || 'vi', onChange: (f) => subs.push(f) },
    AppPro: { ready: true, isPro: () => pro.on, onChange: (f) => subs.push(f) },
    Capacitor: { isNativePlatform: () => opts.native !== false, Plugins: { UsageAnalytics }, registerPlugin: () => { throw new Error('missing'); } },
  };
  const ctx = vm.createContext({
    window, console: { warn() {} },
    Intl: { DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone: opts.zone || 'Asia/Ho_Chi_Minh' }) }) },
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)) },
  });
  vm.runInContext(SRC, ctx);
  return { A: window.AppAnalytics, calls, store, pro, emit: () => subs.forEach((f) => f()), events: () => calls.filter((c) => c.name === 'logEvent').map((c) => c.arg) };
}

for (const [label, opts] of [['trình duyệt', { native: false }], ['chưa cấu hình Firebase', { available: false }], ['bản app chưa có plugin', { fail: true }]]) {
  const a = makeApp(opts);
  a.A.screen('home'); await a.A.start(); a.A.log('paywall_view', {}); await a.A.set(true);
  check(!a.calls.length && !a.A.available(), `${label}: không gửi gì, không lỗi`);
}

{
  const a = makeApp();
  a.A.screen('home'); a.A.screen('home'); a.A.log('onboarding_complete');
  check(!a.calls.length, 'trước khi sẵn sàng: chỉ xếp hàng');
  await a.A.start();
  check(a.calls[0].name === 'setEnabled' && a.calls[0].arg.enabled === true, 'ngoài châu Âu: bật sẵn, bật thu thập trước khi gửi');
  check(a.events().map((e) => e.name).join() === 'screen_view,onboarding_complete', 'gửi lại hàng chờ, không trùng màn hình', JSON.stringify(a.events()));
  const props = () => a.calls.filter((c) => c.name === 'setUserProperty').map((c) => `${c.arg.name}=${c.arg.value}`).join();
  check(props() === 'plan=free,app_language=vi', 'gắn gói và ngôn ngữ', props());
  a.pro.on = true; a.emit(); a.emit();
  check(props() === 'plan=free,app_language=vi,plan=pro', 'mua PRO → cập nhật một lần', props());
  a.A.page('/webapp/voice.html'); a.A.page('/webapp/vocab6000/index.html'); a.A.page('blank');
  check(a.events().slice(-2).map((e) => e.params.screen_name).join() === 'web_voice,web_vocab6000', 'trang WebApp thành tên màn hình');
}

{
  const a = makeApp(); await a.A.start();
  a.A.activity(JSON.stringify({ source_module: 'speaking', activity_type: 'lesson_complete', skill: 'speaking', outcome: 'completed', target_key: 'my secret topic', source_ref: 'abc', score: 7, metadata: { answer: 'My name is An' } }));
  const e = a.events().pop();
  check(e.name === 'activity_complete' && JSON.stringify(e.params) === JSON.stringify({ module: 'speaking', activity: 'lesson_complete', skill: 'speaking', outcome: 'completed' }), 'hoạt động học: chỉ gửi loại hoạt động, không gửi nội dung, điểm hay mã bài', JSON.stringify(e));
  a.A.activity('không phải json');
  a.A.log('paywall_view', { feature: 'teacher', source: undefined, reason: 'câu trả lời của tôi', email: 'a@b.com', 'Bad-Key': 'x', n: 3, bad: NaN });
  check(JSON.stringify(a.events().pop().params) === JSON.stringify({ feature: 'teacher', n: 3 }), 'bỏ chữ tự do, email, khóa sai và số lỗi', JSON.stringify(a.events().pop()));
  const n = a.events().length; a.A.log('Tên sai'); check(a.events().length === n, 'bỏ tên sự kiện sai');
  await a.A.set(false);
  const off = a.calls.filter((c) => c.name === 'setEnabled').pop().arg;
  a.A.log('paywall_view'); a.A.screen('learn'); a.emit();
  check(off.enabled === false && off.reset === true && a.events().length === n && a.calls[a.calls.length - 1].name === 'setEnabled', 'người dùng tắt: ngừng gửi và xóa mã thống kê trên máy');
  check(a.store.get('app_analytics_on') === 'false', 'nhớ lựa chọn tắt');
  await a.A.set(true); a.A.screen('learn');
  check(a.events().length === n + 1 && a.calls.some((c, i) => i > a.calls.length - 4 && c.name === 'setUserProperty'), 'bật lại: gửi tiếp');
}

for (const zone of ['Europe/Paris', 'Europe/London', 'Atlantic/Canary', 'Asia/Nicosia']) {
  const a = makeApp({ zone }); a.A.screen('home'); await a.A.start();
  check(a.calls.length === 1 && a.calls[0].arg.enabled === false, `${zone}: tắt cho tới khi người dùng bật`);
}
{
  const a = makeApp({ zone: 'Europe/Paris', store: { app_analytics_on: 'true' } }); a.A.screen('home'); await a.A.start();
  check(a.events().length === 1, 'châu Âu, đã tự bật: gửi bình thường');
}

const MANIFEST = read('android/app/src/main/AndroidManifest.xml');
for (const k of ['firebase_analytics_collection_enabled', 'google_analytics_adid_collection_enabled', 'google_analytics_automatic_screen_reporting_enabled']) {
  check(new RegExp(`android:name="${k}"\\s+android:value="false"`).test(MANIFEST), `manifest: ${k} = false`);
}
check(/firebase-analytics"/.test(read('android/app/build.gradle')) && /registerPlugin\(UsageAnalyticsPlugin\.class\)/.test(read('android/app/src/main/java/vn/englishcoach/aitutor/MainActivity.java')), 'có thư viện và plugin gốc');
check(/'analytics\.js'/.test(read('tools/build.py')) && read('src/index.html').indexOf('analytics.js') < read('src/index.html').indexOf('src="app.js"') && read('src/index.html').includes('src="analytics.js"'), 'analytics.js được build và nạp trước app.js');
const EVENTS = [...(read('src/app.js') + read('src/premium.js')).matchAll(/\b(?:track|AppAnalytics\.log)\((?:isCancel\(err\) \? )?'([^']+)'(?: : '([^']+)')?/g)].flatMap((m) => [m[1], m[2]]).filter(Boolean);
check(EVENTS.length >= 9 && EVENTS.every((n) => /^[a-z][a-z0-9_]{0,39}$/.test(n) && !/^(firebase_|google_|ga_)/.test(n)), 'tên sự kiện hợp lệ với Firebase', EVENTS.join());

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
