#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src/ads.js'), 'utf8');
const REAL = 'ca-app-pub-3204590644163533', TEST = 'ca-app-pub-3940256099942544';
const CONFIG = { enabled: true, testing: false, banner: `${REAL}/1`, interstitial: `${REAL}/2`, rewarded: `${REAL}/3`, appOpen: `${REAL}/4`, native: `${REAL}/5`, bannerDelaySec: 0, testDevices: ['DEVICE'] };
let passed = 0, failed = 0;
const check = (ok, msg, extra) => { if (ok) passed++; else failed++; console.log((ok ? '  ✓ ' : '  ✗ ') + msg + (!ok && extra ? ' → ' + extra : '')); };
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));

function makeApp(opts = {}) {
  const calls = [], feeds = [], maxCalls = [], maxOn = {}, store = new Map(), on = {};
  const AdMob = new Proxy({}, { get: (_, name) => (name === 'then' ? undefined : (arg, fn) => {
    if (name === 'addListener') return { remove() {} };
    calls.push({ name, arg });
    if (name === 'requestConsentInfo') return opts.consent ? opts.consent() : Promise.resolve({ canRequestAds: true });
    return Promise.resolve({});
  }) });
  const MaxAds = opts.max === undefined ? undefined : new Proxy({}, { get: (_, name) => (name === 'then' ? undefined : (arg, fn) => {
    if (name === 'addListener') { (maxOn[arg] = maxOn[arg] || []).push(fn); return { remove() { maxOn[arg] = maxOn[arg].filter((x) => x !== fn); } }; }
    maxCalls.push({ name, arg });
    if (name === 'showRewardVideoAd') { const say = (n) => (maxOn[n] || []).slice().forEach((x) => x({ amount: 1 })); if (opts.watch.shift()) say('onRewardedVideoAdReward'); say('onRewardedVideoAdDismissed'); }
    return Promise.resolve(name === 'isAppOpenLoaded' ? { value: true } : {});
  }) });
  const AdsSwitch = {
    addListener: (n, f) => { on[n] = f; return { remove() {} }; },
    getState: () => (opts.fail ? Promise.reject(new Error('no plugin')) : Promise.resolve(opts.state)),
  };
  const box = { getBoundingClientRect: () => ({ left: 16, top: 300, width: 328, height: 128 }), closest: () => null };
  const el = () => ({ hidden: true, getBoundingClientRect: () => ({ top: 60, bottom: 700 }), classList: { add() {}, remove() {} }, querySelector: () => box, style: { setProperty() {} } });
  const slot = el();
  const window = {
    AppI18n: { t: (k) => k, lazy: (o) => o },
    Capacitor: { isNativePlatform: () => opts.native !== false, Plugins: { AdMob, AdsSwitch, MaxAds }, registerPlugin: () => { throw new Error('missing'); } },
    capacitorStripe: { NativeAdFeed: { create: async (o) => { feeds.push(o); return { addListener() {}, attach() {}, destroy: async () => {}, pause: async () => {}, resume() {} }; } } },
    addEventListener() {}, removeEventListener() {},
    AppAnalytics: { optInRegion: () => !!opts.europe },
    AppPro: { ready: true, isPro: () => !!opts.pro },
  };
  const ctx = vm.createContext({
    window, requestAnimationFrame: (f) => { setTimeout(f, 0); return 1; }, console: { warn() {}, log() {} }, setTimeout: (f, ms) => { const t = setTimeout(f, ms >= 15000 ? 5 : ms); t.unref(); return t; }, clearTimeout,
    fetch: async () => ({ ok: true, json: async () => ({ ...CONFIG, ...(opts.config || {}) }) }),
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v), removeItem: (k) => store.delete(k) },
    document: { documentElement: el(), getElementById: () => slot, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, visibilityState: 'visible' },
  });
  vm.runInContext(SRC, ctx);
  return { Ads: window.Ads, calls, feeds, maxCalls, maxNames: () => maxCalls.map((c) => c.name), emit: (n, d) => (maxOn[n] || []).slice().forEach((f) => f(d || {})), change: (s) => on.change(s), names: () => calls.map((c) => c.name) };
}
const idsOf = (a) => a.calls.map((c) => c.arg && c.arg.adId).concat(a.feeds.map((f) => f.adId)).filter(Boolean);

for (const [label, opts] of [
  ['ads_enabled = false', { state: { enabled: false, debug: false } }],
  ['đọc công tắc bị lỗi', { fail: true }],
  ['công tắc trả dữ liệu lạ', { state: { enabled: 'true', debug: false } }],
  ['không phải app Android', { native: false, state: { enabled: true, debug: false } }],
  ['ADS_ENABLED tắt lúc build', { state: { enabled: true, debug: false }, config: { enabled: false } }],
  ['người dùng PRO', { state: { enabled: true, debug: false }, pro: true }],
]) {
  const a = makeApp(opts);
  await a.Ads.start({}); await tick();
  a.Ads.markBreak('quiz'); a.Ads.onView('home'); await a.Ads.beforeAction('nav'); await a.Ads.lessonBreak(1e9); await a.Ads.maybeAppOpen(1e9);
  a.Ads.prepareInterstitial(); await a.Ads.prepareReward(); a.Ads.prepareAppOpen(); await a.Ads.showRewarded('teacher'); await tick();
  check(a.calls.length === 0 && a.feeds.length === 0, `${label}: không gọi plugin AdMob lần nào`, a.names().join());
  if (!opts.pro) check(!a.Ads.rewardSupported(), `${label}: không bắt xem video thưởng để mở lượt miễn phí`);
}

{
  const a = makeApp({ state: { enabled: true, debug: false } });
  await a.Ads.start({}); await tick(60);
  check(a.names().includes('initialize') && a.names().includes('showBanner') && a.feeds.length === 1, 'ads_enabled = true: khởi tạo và tải quảng cáo');
  check(idsOf(a).length >= 5 && idsOf(a).every((x) => x.startsWith(REAL)), 'bản phát hành dùng mã quảng cáo thật', idsOf(a).join());
  a.change({ enabled: false }); await tick();
  const n = a.calls.length;
  check(a.names().includes('removeBanner') && !a.Ads.rewardSupported(), 'tắt từ xa khi đang chạy: gỡ banner, bỏ video thưởng');
  a.Ads.interReady = false; a.Ads.rewardReady = false; a.Ads.appOpenReady = false;
  a.Ads.prepareInterstitial(); await a.Ads.prepareReward(); a.Ads.prepareAppOpen(); a.Ads.onView('home'); await a.Ads.maybeAppOpen(1e9); await a.Ads.showRewarded('teacher'); await tick();
  check(a.calls.length === n, 'sau khi tắt: không còn lệnh AdMob mới', a.names().slice(n).join());
  a.change({ enabled: true }); await tick(60);
  check(a.names().filter((x) => x === 'initialize').length === 1 && a.names().filter((x) => x === 'showBanner').length === 2, 'bật lại từ xa: quảng cáo chạy lại, không khởi tạo lần hai');
}

{
  const a = makeApp({ state: { enabled: false, debug: false } });
  await a.Ads.start({}); a.change({ enabled: true }); await tick(60);
  check(a.names().includes('initialize'), 'bật từ xa khi app đang mở: khởi tạo ngay, không cần mở lại app');
}

{
  let release; const gate = new Promise((r) => { release = r; });
  const a = makeApp({ state: { enabled: true, debug: false }, consent: () => gate });
  const started = a.Ads.start({}); await tick();
  a.change({ enabled: false }); release({ canRequestAds: true }); await started; await tick();
  check(!a.names().includes('initialize'), 'tắt trong lúc đang hỏi đồng ý: không gọi MobileAds.initialize', a.names().join());
}

{
  const a = makeApp({ state: { enabled: true, debug: true } });
  await a.Ads.start({}); await tick(60);
  const ids = idsOf(a);
  const loads = a.calls.filter((c) => /^(showBanner|prepare)/.test(c.name));
  check(a.names().includes('loadAppOpen') && ids.length >= 4 && ids.every((x) => x.startsWith(TEST)), 'bản Debug: mọi mã gửi đi là mã test của Google, gồm cả quảng cáo mở app', ids.join());
  check(loads.length >= 3 && loads.every((c) => c.arg.isTesting === true) && a.feeds.every((f) => f.isTesting === true && !f.adId), 'bản Debug: mọi lệnh tải đều bật isTesting');
}

const MAX = { sdkKey: 'KEY', banner: 'mb', interstitial: 'mi', rewarded: 'mr', appOpen: 'mo', native: 'mn' };
const maxState = (extra = {}, cfg = MAX) => ({ enabled: true, debug: false, admob: true, applovin: true, applovinConfig: JSON.stringify(cfg), ...extra });
const AD_CALLS = /^(initialize|showBanner|prepare|load|show(Interstitial|Reward|AppOpen))/;

{
  const a = makeApp({ max: true, watch: [true, false], state: maxState() });
  await a.Ads.start({}); await tick(60);
  const ids = a.maxCalls.map((c) => c.arg && c.arg.adId).filter(Boolean);
  check(['initialize', 'showBanner', 'prepareInterstitial', 'prepareRewardVideoAd', 'loadAppOpen', 'loadNative'].every((n) => a.maxNames().includes(n)), 'AppLovin: có đủ 5 loại quảng cáo như AdMob', a.maxNames().join());
  check(['mb', 'mi', 'mr', 'mo', 'mn'].every((x) => ids.includes(x)) && ids.every((x) => x.startsWith('m')), 'AppLovin: dùng đúng mã của AppLovin, không lẫn mã AdMob', ids.join());
  check(a.maxCalls.find((c) => c.name === 'initialize').arg.sdkKey === 'KEY', 'AppLovin: khởi tạo bằng SDK key từ cấu hình từ xa');
  check(!a.names().some((n) => AD_CALLS.test(n)) && a.feeds.length === 0 && a.names().includes('requestConsentInfo'), 'AppLovin: AdMob chỉ dùng để hỏi đồng ý, không khởi tạo, không tải quảng cáo', a.names().join());
  const at = a.maxCalls.find((c) => c.name === 'placeNative');
  check(at && at.arg.y === 300 && at.arg.height === 128 && at.arg.clipTop === 60 && at.arg.clipBottom === 700, 'AppLovin: quảng cáo gốc nằm đúng ô ở Trang chủ', JSON.stringify(at));
  a.emit('nativeAdLoaded'); await tick();
  check(a.Ads.nativeOwnsHome() && a.maxNames().includes('hideBanner'), 'AppLovin: có quảng cáo gốc ở Trang chủ thì ẩn banner');
  const shown = () => a.maxCalls.filter((c) => c.name === 'showNative').pop().arg.visible;
  a.Ads.onView('learn'); await tick(); const away = shown(); a.Ads.onView('home'); await tick();
  check(away === false && shown() === true, 'AppLovin: rời Trang chủ thì ẩn quảng cáo gốc, quay lại thì hiện');
  const r = await a.Ads.showRewarded('teacher');
  check(r.status === 'rewarded' && a.Ads.redeem(r.token) && !a.Ads.redeem(r.token), 'AppLovin: xem hết video thưởng thì được một lượt, mã chỉ dùng một lần', JSON.stringify(r));
  check((await Promise.all([a.Ads.showRewarded('teacher'), tick(600)]))[0].status === 'dismissed', 'AppLovin: đóng video giữa chừng thì không được lượt');
  a.Ads.sessionStart = 0; a.Ads.lastFullscreenEnd = 0; a.Ads.interReady = true;
  a.change({ enabled: false }); await tick();
  const n = a.maxCalls.length;
  a.Ads.prepareInterstitial(); await a.Ads.prepareReward(); a.Ads.prepareAppOpen(); a.Ads.onView('home'); await tick();
  check(a.maxNames().includes('removeBanner') && a.maxNames().includes('destroyNative') && a.maxCalls.length === n, 'AppLovin: tắt từ xa thì gỡ banner, quảng cáo gốc và không tải thêm', a.maxNames().slice(n).join());
}

for (const [label, state] of [
  ['chưa có công tắc AppLovin', { enabled: true, debug: false }],
  ['công tắc AppLovin tắt dù đã có mã', maxState({ applovin: false })],
  ['chưa có SDK key', maxState({}, { ...MAX, sdkKey: ' ' })],
  ['chưa có mã quảng cáo nào', maxState({}, { sdkKey: 'KEY' })],
  ['cấu hình sai định dạng', maxState({ applovinConfig: '{sai' })],
  ['cấu hình trống', maxState({ applovinConfig: '' })],
]) {
  const a = makeApp({ max: true, state });
  await a.Ads.start({}); await tick(60);
  check(a.maxCalls.length === 0 && a.names().includes('initialize') && idsOf(a).every((x) => x.startsWith(REAL)), `${label}: vẫn chạy AdMob, không gọi AppLovin lần nào`, a.maxNames().join());
}

for (const [label, opts] of [
  ['PRO', { pro: true, state: maxState() }],
  ['ads_enabled = false', { state: maxState({ enabled: false }) }],
]) {
  const a = makeApp({ max: true, ...opts });
  await a.Ads.start({}); await tick(60);
  check(a.maxCalls.length === 0 && a.calls.length === 0, `AppLovin + ${label}: không gọi hãng nào`);
}

{
  const a = makeApp({ max: true, state: maxState({}, { ...MAX, native: '', appOpen: '' }) });
  await a.Ads.start({}); await tick(60);
  check(!a.maxNames().includes('loadNative') && !a.maxNames().includes('loadAppOpen') && a.feeds.length === 0, 'AppLovin: loại nào chưa có mã thì bỏ qua loại đó');
}

{
  const noForm = () => Promise.reject(new Error('no form(s) configured'));
  const init = async (europe) => { const a = makeApp({ max: true, europe, consent: noForm, state: maxState() }); await a.Ads.start({}); await tick(60); return a.maxCalls.find((c) => c.name === 'initialize').arg; };
  check((await init(true)).consent === false && !('consent' in (await init(false))), 'AppLovin: ở châu Âu không hỏi được đồng ý thì báo "chưa đồng ý"');
}

{
  const a = makeApp({ max: true, state: maxState({ debug: true }) });
  await a.Ads.start({}); await tick(60);
  check(a.maxCalls.find((c) => c.name === 'initialize').arg.testing === true && a.maxCalls.every((c) => !(c.arg && String(c.arg.adId || '').startsWith('ca-app'))), 'AppLovin bản Debug: bật chế độ thử');
}

{
  const a = makeApp({ max: true, state: { enabled: true, debug: false, admob: false, applovin: false } });
  await a.Ads.start({}); await tick(60);
  check(a.calls.length === 0 && a.maxCalls.length === 0 && !a.Ads.rewardSupported(), 'tắt cả hai hãng: không quảng cáo, không bắt xem video');
  a.change(maxState()); await tick(60);
  check(a.maxNames().includes('initialize') && !a.names().includes('initialize'), 'đang tắt cả hai mà bật AppLovin: AppLovin chạy ngay');
}

{
  const a = makeApp({ max: true, state: maxState() });
  await a.Ads.start({}); await tick(60);
  a.change(maxState({ admob: false })); await tick();
  check(!a.maxNames().includes('removeBanner'), 'đang chạy AppLovin: tắt AdMob không ảnh hưởng');
  a.change(maxState({ applovin: false })); await tick();
  check(a.maxNames().includes('removeBanner') && !a.Ads.rewardSupported(), 'đang chạy AppLovin: tắt AppLovin thì dừng ngay');
}

{
  const a = makeApp({ state: { enabled: true, debug: false, admob: true } });
  await a.Ads.start({}); await tick(60);
  a.change({ enabled: true, admob: false }); await tick();
  check(a.names().includes('removeBanner') && !a.Ads.rewardSupported(), 'đang chạy AdMob: tắt AdMob thì dừng ngay');
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
