#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { makeI18n } from './i18n_stub.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = fs.readFileSync(path.join(ROOT, 'src/premium.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DAY = 86400000;
let pass = 0, fail = 0;
const check = (ok, msg, extra) => { ok ? pass++ : fail++; console.log((ok ? '✅ ' : '❌ ') + msg + (!ok && extra !== undefined ? '  → ' + String(extra).slice(0, 300) : '')); };

const iso = (ms) => new Date(ms).toISOString();
const ent = (productIdentifier, expiresMs, extra = {}) => ({ identifier: 'pro', isActive: true, productIdentifier, expirationDate: expiresMs == null ? null : iso(expiresMs), willRenew: expiresMs != null, periodType: 'NORMAL', ...extra });
const ci = (e) => ({ entitlements: { active: e ? { pro: e } : {}, all: {} }, managementURL: 'https://play.google.com/store/account/subscriptions' });
const pkg = (identifier, packageType, price, extra = {}) => ({ identifier, packageType, product: { identifier: identifier.replace('$rc_', ''), price, priceString: new Intl.NumberFormat('vi-VN').format(price) + ' ₫', currencyCode: 'VND', ...extra } });

const RC = {
  info: ci(null), listener: null, purchases: [], failRefresh: false, configured: '',
  packages: [pkg('$rc_monthly', 'MONTHLY', 79000), pkg('$rc_six_month', 'SIX_MONTH', 349000), pkg('$rc_annual', 'ANNUAL', 599000), pkg('$rc_three_month', 'THREE_MONTH', 199000), pkg('$rc_lifetime', 'LIFETIME', 1490000)],
  grant: { $rc_annual: () => ent('annual:yearly', Date.now() + 365 * DAY), $rc_three_month: () => ent('three_month:base', Date.now() + 90 * DAY), $rc_lifetime: () => ent('pro_lifetime', null) },
  async configure(o) { this.configured = o.apiKey; },
  async addCustomerInfoUpdateListener(cb) { this.listener = cb; return 'L1'; },
  async getCustomerInfo() { if (this.failRefresh) throw new Error('network'); return { customerInfo: this.info }; },
  async getOfferings() { return { current: { identifier: 'default', availablePackages: this.packages } }; },
  async purchasePackage({ aPackage }) { this.purchases.push(aPackage.identifier); this.info = ci(this.grant[aPackage.identifier]()); return { customerInfo: this.info, productIdentifier: aPackage.product.identifier }; },
  async restorePurchases() { return { customerInfo: this.info }; },
  push(info) { this.info = info; if (this.listener) this.listener({ customerInfo: info }); },
};

function makeEl() {
  const el = { hidden: false, innerHTML: '', handlers: {}, attrs: {}, scrollTop: 0, setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(n, f) { this.handlers[n] = f; }, querySelector() { return { scrollTop: 0 }; } };
  return el;
}
const ads = { premium: false, calls: [], setPremium(on) { this.premium = !!on; this.calls.push(!!on); }, block() {} };
const store = new Map();
const { Lx, AppI18n } = makeI18n('vi');
AppI18n.fmt = {
  number: (n, o) => new Intl.NumberFormat('vi-VN', o).format(n),
  date: (d) => new Date(d).toLocaleDateString('vi-VN'),
  time: (d) => new Date(d).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }),
};
const toasts = [];
const docListeners = {};
const sandbox = {
  console, setTimeout, clearTimeout, TextEncoder, TextDecoder, crypto: globalThis.crypto, URL, Intl, Date, Math, JSON, Promise,
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
  fetch: async (u) => ({ ok: true, json: async () => (String(u).startsWith('app.config.json') ? { pro: { rcKey: 'goog_test_key', entitlement: 'pro', freeLimit: 5, freeInterp: 2, cycleDays: 30, freeTeacherMin: 3, freeSessionMin: 3, freeInterpMin: 3, lockExam: true } } : {}) }),
  document: {
    readyState: 'complete', hidden: false, body: { appendChild() {} },
    addEventListener: (n, f) => { docListeners[n] = f; }, querySelectorAll: () => [], getElementById: () => null, createElement: makeEl,
  },
  Capacitor: { isNativePlatform: () => true, isPluginAvailable: (n) => n === 'Purchases', Plugins: { Purchases: RC }, registerPlugin: () => RC },
  AppI18n, Ads: ads, AppHost: { toast: (t) => toasts.push(t), openExternal() {}, openWebApp() {} },
};
sandbox.window = sandbox;
vm.createContext(sandbox);
vm.runInContext(SRC, sandbox, { filename: 'premium.js' });
const P = sandbox.AppPro;
await sleep(150);

check(P.ready === true, 'AppPro.ready = true sau khi đọc app.config.json');
check(RC.configured === 'goog_test_key', 'RevenueCat được cấu hình bằng REVENUECAT_ANDROID_KEY');
check(!P.isPro() && ads.calls.length === 0, 'Mới cài: FREE, không đụng tới quảng cáo');
const q = P.status();
check(q.teacher.limit === 5 && q.voice.limit === 5 && q.interp.limit === 2 && q.cycleDays === 30, 'Hạn mức FREE 5/5/2 lượt, chu kỳ 30 ngày', JSON.stringify([q.teacher.limit, q.voice.limit, q.interp.limit]));
check(P.config.freeTeacherMin === 3 && P.config.freeSessionMin === 3 && P.config.freeInterpMin === 3, 'Mỗi buổi miễn phí tối đa 3 phút cho cả 3 tính năng', JSON.stringify(P.config));
check(P.PLANS.map((p) => p.id).join(',') === 'm12,m3,life', 'Paywall chỉ còn 12 tháng → 3 tháng → Trọn đời', P.PLANS.map((p) => p.id));
check(P.PLANS.every((p) => !/\$rc_(monthly|six_month)/.test(p.rcPackage)), 'Không gói 1 tháng / 6 tháng nào bán qua Paywall mới');
check(P.PLANS.find((p) => p.lifetime).price === 1490000 && P.PLANS.find((p) => p.id === 'm12').price === 599000 && P.PLANS.find((p) => p.id === 'm3').price === 199000, 'Giá chốt: 599.000đ / 199.000đ / 1.490.000đ');

let el = null;
const realCreate = sandbox.document.createElement;
sandbox.document.createElement = () => (el = realCreate());
P.openPaywall({ feature: 'teacher', reason: 'limit' });
await sleep(100);
const html = () => el.innerHTML;
const click = async (sel) => { await el.handlers.click({ target: { closest: (s) => (s === '[data-plan]' ? (sel.plan ? { dataset: { plan: sel.plan } } : null) : s === '[data-pw]' ? (sel.pw ? { dataset: { pw: sel.pw } } : null) : null) } }); await sleep(60); };
const h = html();
const i12 = h.indexOf('data-plan="m12"'), i3 = h.indexOf('data-plan="m3"'), il = h.indexOf('data-plan="life"');
check(i12 > 0 && i12 < i3 && i3 < il, 'Thứ tự hiển thị: 12 tháng, 3 tháng, Trọn đời');
check(/data-plan="m12"[^>]*aria-checked="true"/.test(h.replace(/class="[^"]*"\s*/g, '')) || /pw-plan on[^"]*" role="radio" aria-checked="true" data-plan="m12"/.test(h), 'Gói 12 tháng được chọn mặc định');
check(!/1 tháng|6 tháng/.test(h), 'Paywall không còn chữ "1 tháng" / "6 tháng"');
check(h.includes('≈ 49.900đ/tháng') && h.includes('≈ 66.300đ/tháng'), '12 tháng ≈ 49.900đ/tháng, 3 tháng ≈ 66.300đ/tháng');
check(h.includes('−25%') && h.includes('Tiết kiệm 25% so với gia hạn gói 3 tháng'), '12 tháng: tiết kiệm 25% so với mua 3 tháng liên tiếp');
const lifeCard = h.slice(il, h.indexOf('</button>', il));
check(lifeCard.includes('thanh toán một lần') && !/tháng|năm/.test(lifeCard.replace(/Trọn đời|Mua một lần|PRO không có ngày hết hạn|Thanh toán một lần, không gia hạn, quyền PRO không có ngày hết hạn/g, '')), 'Thẻ Trọn đời: "thanh toán một lần", không ghi giá theo tháng/năm', lifeCard);
check(h.includes('pw-plan life'), 'Trọn đời là thẻ riêng, khác biệt trực quan (class life)');
check(!h.includes('ngày dùng thử'), 'Không hiện ưu đãi dùng thử khi Google Play không cấu hình ưu đãi');
check(h.includes('5 lượt × 3 phút') && h.includes('2 lượt × 3 phút'), 'Bảng so sánh: 5 lượt × 3 phút (giáo viên, Live), 2 lượt × 3 phút (Phiên dịch)');
check(h.includes('Trình độ CEFR A1–C2') && (h.match(/Đầy đủ/g) || []).length >= 2, 'Bảng so sánh: CEFR A1–C2 đầy đủ cho cả Free và PRO');
check(h.includes('Không giới hạn thời gian cuộc gọi') && !h.includes('AI không giới hạn') && h.includes('PRO không bao gồm API key'), 'Cột PRO: "Không giới hạn thời gian cuộc gọi" (không quảng cáo "AI không giới hạn") + PRO không gồm API key');
check(h.includes('Bạn đã sử dụng hết 5 cuộc gọi miễn phí với giáo viên trong chu kỳ này') && h.includes('cô Lily/thầy Leo'), 'Hết lượt giáo viên: lời mời nâng cấp đúng ngữ cảnh');
await click({ plan: 'life' });
check(html().includes('Mua PRO Trọn đời · 1.490.000 ₫') && html().includes('Không tự động gia hạn') && !html().includes('tự động gia hạn cho tới khi bạn hủy'), 'Chọn Trọn đời: nút "Mua PRO Trọn đời", điều khoản thanh toán một lần, không gia hạn', html().slice(html().indexOf('pw-foot')));
await click({ plan: 'm3' });
check(html().includes('mỗi 3 tháng, tự động gia hạn') && html().includes('hủy bất cứ lúc nào trên Google Play'), 'Gói 3 tháng: thuê bao tự gia hạn, có thể hủy qua Google Play');
P.closePaywall();
P.openPaywall({ feature: 'interp', reason: 'limit' }); await sleep(30);
check(html().includes('hết 2 lượt phiên dịch Live miễn phí'), 'Hết lượt Phiên dịch: thông báo riêng');
P.closePaywall();
P.openPaywall({ feature: 'voice', reason: 'time' }); await sleep(30);
check(html().includes('Cuộc gọi miễn phí của bạn đã kết thúc'), 'Hết 3 phút: thông báo kết thúc cuộc gọi miễn phí');
P.closePaywall();

P.openPaywall({}); await sleep(30);
await click({ plan: 'm12' }); await click({ pw: 'buy' }); await sleep(50);
check(RC.purchases.at(-1) === '$rc_annual' && P.isPro() && ads.calls.at(-1) === true, 'Mua PRO 12 tháng → PRO, quảng cáo tắt');
P.closePaywall();

RC.push(ci(ent('three_month:base', Date.now() + 2 * DAY, { willRenew: false })));
await sleep(30); P.recheck();
check(P.isPro() && P.status().willRenew === false, 'Hủy tự gia hạn nhưng còn hạn: vẫn PRO, quảng cáo không bật sớm');

P.openPaywall({}); await sleep(30);
check(html().includes('Chuyển sang PRO Trọn đời') && html().includes('data-pw="buy-life"') && html().includes('không tự hủy'), 'Đang có thuê bao: Paywall mời mua Trọn đời + nhắc tắt gia hạn thuê bao cũ');
await click({ pw: 'buy-life' }); await sleep(50);
const st = P.status();
check(RC.purchases.at(-1) === '$rc_lifetime' && st.pro && st.lifetime && st.expires === 0 && st.planName === 'PRO Trọn đời', 'Mua Trọn đời khi đang có thuê bao → PRO Trọn đời, không ngày hết hạn', JSON.stringify(st));
check(html().includes('Mua một lần · không có ngày hết hạn') && !html().includes('data-pw="buy-life"'), 'Màn PRO hiện "Mua một lần · không có ngày hết hạn", không mời mua lại');
P.closePaywall();
await sleep(1800); P.recheck();
check(P.isPro() && ads.calls.at(-1) === true, 'Trọn đời: chờ qua bộ hẹn giờ + quay lại app vẫn PRO, quảng cáo không bật lại');

RC.push(ci(null)); await sleep(30);
check(!P.isPro() && ads.calls.at(-1) === false, 'Trọn đời bị hoàn tiền/thu hồi (RevenueCat báo) → FREE, quảng cáo bật lại');

RC.info = ci(ent('pro_lifetime', null));
P.openPaywall({}); await sleep(30); await click({ pw: 'restore' }); await sleep(30);
check(P.isPro() && P.status().lifetime && ads.calls.at(-1) === true, 'Khôi phục giao dịch trên máy mới → mở lại Trọn đời');
P.closePaywall();

RC.push(ci(ent('six_month:base-6m', Date.now() + 40 * DAY))); await sleep(30);
check(P.isPro() && P.status().planName === 'PRO 6 tháng', 'Khách cũ gói 6 tháng còn hạn: vẫn PRO (entitlement pro giữ sản phẩm cũ)');
RC.push(ci(ent('monthly:base-1m', Date.now() + 10 * DAY))); await sleep(30);
check(P.isPro() && P.status().planName === 'PRO 1 tháng', 'Khách cũ gói 1 tháng: xử lý bình thường');

RC.push(ci(ent('annual:yearly', Date.now() + 500))); await sleep(30);
check(P.isPro(), 'Thuê bao sắp hết hạn: còn PRO trước giờ hết hạn');
RC.info = ci(null);
await sleep(2400);
check(!P.isPro() && ads.calls.at(-1) === false, 'Hết hạn khi app đang mở: bộ hẹn giờ theo state.expires kiểm tra lại → FREE, quảng cáo bật lại');

RC.push(ci(ent('annual:yearly', Date.now() + 365 * DAY))); await sleep(30);
check(P.isPro() && ads.calls.at(-1) === true, 'Mua lại PRO sau khi hết hạn → quảng cáo tắt lại');

RC.push(ci(ent('annual:yearly', Date.now() + 400))); await sleep(30);
RC.failRefresh = true;
await sleep(2300);
check(!P.isPro() && ads.calls.at(-1) === false, 'Hết hạn khi mất mạng (RevenueCat lỗi): không tự gia hạn PRO, quảng cáo bật lại');
RC.failRefresh = false; RC.info = ci(ent('annual:yearly', Date.now() + 365 * DAY));
P.recheck(); await sleep(5200); docListeners.visibilitychange(); await sleep(60);
check(P.isPro() && ads.calls.at(-1) === true, 'Có mạng lại, Google Play xác nhận đã gia hạn → PRO trở lại khi quay về app');

const calls = ads.calls.join(',');
check(!/true,true|false,false/.test(calls), 'Ads.setPremium chỉ được gọi khi trạng thái thực sự đổi (không gọi trùng)', calls);

console.log(`\n${pass}/${pass + fail} kiểm tra đạt`);
process.exit(fail ? 1 : 0);
