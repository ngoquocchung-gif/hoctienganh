import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = path.join(ROOT, 'tools', 'community-library-worker');
const { createD1, createR2 } = await import(pathToFileURL(path.join(W, 'dev_shims.mjs')));
const { handle, default: worker } = await import(pathToFileURL(path.join(W, 'src', 'worker.js')));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let bad = 0;
const check = (ok, m, d) => { console.log((ok ? '  ✓ ' : '  ✗ ') + m + (ok || d === undefined ? '' : ' ' + JSON.stringify(d))); if (!ok) bad++; };
const DAY = 86400000;
let T = Date.UTC(2027, 0, 5, 3);
const env = { DB: createD1(), BUCKET: createR2({ clock: () => T }), INSTALL_SALT: 'test', REVENUECAT_KEY: 'goog_test' };
const dev = (n) => String(n).repeat(64).slice(0, 64);
async function api(device, action, extra = {}) {
  const req = new Request('https://x.workers.dev/v1/referral', { method: 'POST', headers: { 'content-type': 'application/json', 'x-install-id': 'install-' + String(device).slice(0, 20), 'cf-connecting-ip': String(device).slice(0, 8) }, body: JSON.stringify({ device, action, ...extra }) });
  const r = await handle(req, env, T);
  return { http: r.status, ...(await r.json()) };
}
const A = dev('a');
const me = await api(A, 'status');
check(me.ok && /^[A-HJKMNP-Z2-9]{8}$/.test(me.code) && me.until === 0, 'người mời có mã riêng, chưa có PRO', me);
check((await api(A, 'status')).code === me.code, 'hỏi lại vẫn đúng mã cũ');
check((await api(A, 'claim', { code: me.code })).error === 'forbidden', 'tự mời chính máy mình: từ chối');
check((await api(dev('b'), 'claim', { code: 'ZZZZZZZZ' })).error === 'not_found', 'mã không có thật: từ chối');
check((await api('not-a-real-device-hash', 'status')).error === 'invalid_request', 'mã máy sai dạng: từ chối');
await api(dev('b'), 'claim', { code: me.code });
let s = await api(A, 'status');
check(s.waiting === 1 && s.joined === 0 && s.until === 0, 'bạn mới cài, chưa học: chưa thưởng', s);
check((await api(dev('b'), 'learned')).rewarded === true, 'bạn học xong bài đầu: có thưởng');
s = await api(A, 'status');
check(s.joined === 1 && s.until === T + 7 * DAY, 'người mời được đúng 7 ngày', s);
await api(dev('b'), 'learned'); await api(dev('b'), 'claim', { code: me.code });
check((await api(A, 'status')).until === T + 7 * DAY, 'cùng một máy không được tính lần hai');
check((await api(dev('b'), 'status')).until === T + 7 * DAY, 'người được mời cũng được 7 ngày khi bắt đầu học');
const other = await api(dev('9'), 'status');
check((await api(dev('b'), 'claim', { code: other.code })).error === 'duplicate', 'đã được mời rồi thì không đổi sang người mời khác');
T += 2 * DAY;
check((await api(dev('9'), 'claim', { code: me.code })).error === 'forbidden', 'máy đã dùng app từ trước: không tính là người mới');
for (const d of ['c', 'd', 'e', 'f']) { await api(dev(d), 'claim', { code: me.code }); await api(dev(d), 'learned'); }
s = await api(A, 'status');
check(s.joined === 5 && s.until === T - 2 * DAY + 28 * DAY, 'cộng dồn, tối đa 4 lần thưởng trong 30 ngày', s);
T += 31 * DAY;
await api(dev('1'), 'claim', { code: me.code }); await api(dev('1'), 'learned');
check((await api(A, 'status')).until === T + 7 * DAY, 'sau 30 ngày lại được thưởng, tính từ hôm nay');

const RC = { down: false, subs: {}, asked: [] };
globalThis.fetch = async (url, o) => {
  RC.asked.push([url, o.headers.authorization]);
  if (RC.down) return new Response('{}', { status: 500 });
  return Response.json({ subscriber: { subscriptions: RC.subs[decodeURIComponent(url.split('/').pop())] || {} } });
};
const iso = (ms) => new Date(ms).toISOString();
let order = 0;
const sub = (days, o = {}) => ({ pro: { store: 'play_store', is_sandbox: false, period_type: 'normal', ownership_type: 'PURCHASED', refunded_at: null, purchase_date: iso(T), original_purchase_date: iso(T), expires_date: iso(T + days * DAY), store_transaction_id: 'GPA.' + (++order), ...o } });
const cron = async () => { const jobs = []; const real = Date.now; Date.now = () => T; try { await worker.scheduled({}, env, { waitUntil: (p) => jobs.push(p) }); await Promise.all(jobs); } finally { Date.now = real; } };
const left = (r) => r.bank + Math.max(0, r.until - T);
let serial = 0;
async function friendOf(code) { const d = (++serial).toString(16).padStart(4, '0').repeat(16); await api(d, 'claim', { code }); return d; }
const buy = async (d, subs, rc = '$RCAnonymousID:' + d.slice(0, 32)) => { RC.subs[rc] = subs; return api(d, 'bought', { customer: rc }); };
const rcOf = (d) => '$RCAnonymousID:' + d.slice(0, 32);
{
  const B = 'b0'.repeat(32), b = await api(B, 'status');
  const f1 = await friendOf(b.code);
  check((await buy(f1, sub(90))).state === 'hold' && RC.asked.at(-1)[1] === 'Bearer goog_test', 'bạn mua gói 3 tháng: máy chủ tự hỏi RevenueCat rồi giữ chờ 7 ngày');
  T += 6 * DAY; await cron();
  check(left(await api(B, 'status')) === 0, 'chưa đủ 7 ngày: chưa cộng');
  T += DAY; RC.down = true; await cron();
  check(left(await api(B, 'status')) === 0, 'RevenueCat lỗi: chưa cộng, thử lại sau');
  RC.down = false; T += DAY / 4; await cron();
  let r = await api(B, 'status');
  check(left(r) === 30 * DAY && r.bought === 1 && r.until === T + 30 * DAY, 'gói 3 tháng: người mời được 1 tháng', r);
  await buy(f1, sub(365)); T += DAY; await cron();
  check(left(await api(B, 'status')) === 29 * DAY, 'chỉ tính lần mua đầu tiên');
  const f2 = await friendOf(b.code); await buy(f2, sub(365)); T += 7 * DAY; await cron();
  r = await api(B, 'status', { paid: true });
  check(r.until === 0 && r.bank === 142 * DAY, 'gói 12 tháng được 4 tháng; đang trả phí thì để dành hết', r);
  T += 50 * DAY; await cron();
  check((await api(B, 'status', { paid: true })).bank === 142 * DAY, 'bạn đổi sang gói khác không bị coi là hoàn tiền; đang trả phí bao lâu cũng không hao phần để dành');
  r = await api(B, 'status', { paid: false });
  check(r.bank === 0 && r.until === T + 142 * DAY, 'hết gói trả phí: phần để dành bắt đầu chạy', r);
  check(env.DB._sql.prepare("SELECT COUNT(*) AS n FROM referral_buys WHERE state = 'final' AND rc_user = ''").get().n === 2, 'kiểm tra lại xong thì xóa mã khách hàng');
  for (let i = 0; i < 3; i++) { const f = await friendOf(b.code); await buy(f, sub(365)); }
  T += 7 * DAY; await cron();
  check(left(await api(B, 'status')) === 365 * DAY, 'cộng dồn tối đa 1 năm');
}
{
  const C = 'c0'.repeat(32), c = await api(C, 'status');
  const mk = async () => friendOf(c.code);
  const f1 = await mk(); await buy(f1, sub(90)); RC.subs[rcOf(f1)].pro.refunded_at = iso(T + DAY); T += 7 * DAY; await cron();
  check(left(await api(C, 'status')) === 0, 'hoàn tiền trong 7 ngày: không thưởng');
  const f2 = await mk(); await buy(f2, sub(365)); T += 7 * DAY; await cron();
  check(left(await api(C, 'status')) === 120 * DAY, 'đã cộng 4 tháng');
  RC.subs[rcOf(f2)].pro.refunded_at = iso(T); T += 28 * DAY; await cron();
  const r = await api(C, 'status'); check(left(r) === 0 && r.bought === 0, 'hoàn tiền muộn: lấy lại phần đã cộng', r);
  check((await buy(await mk(), sub(90, { is_sandbox: true }))).state === 'none', 'mua thử (sandbox): không tính');
  const t = await mk();
  check((await buy(t, sub(7, { period_type: 'trial' }))).state === 'none' && (await buy(t, sub(90))).state === 'hold', 'dùng thử chưa tính, tới khi trả tiền mới tính');
  check((await buy(await mk(), sub(90, { original_purchase_date: iso(T - 100 * DAY) }))).state === 'none', 'đã là khách trả phí từ trước khi được mời: không tính');
  check((await buy(await mk(), sub(30))).state === 'none', 'gói lạ dưới 3 tháng: không tính');
  const one = sub(90), x = await mk(), y = await mk(); await buy(x, one);
  check((await buy(y, one)).error === 'duplicate', 'một hóa đơn không dùng được cho hai máy');
  check((await api(dev('0'), 'bought', { customer: rcOf(x) })).error === 'not_found', 'không được ai mời: không tính');
  RC.down = true; check((await handleFail(await mk())) >= 500, 'RevenueCat lỗi lúc báo mua: app được báo để gửi lại'); RC.down = false;
}
async function handleFail(d) { try { return (await api(d, 'bought', { customer: rcOf(d) })).http; } catch (_) { return 500; } }

function app(o = {}) {
  const store = new Map(Object.entries(o.saved || {}));
  const st = { sent: [], toasts: [], gift: [], store };
  const ls = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  const window = {
    Capacitor: { isNativePlatform: () => o.native !== false, Plugins: { InstallReferrer: { get: async () => { st.reads = (st.reads || 0) + 1; return { available: true, referrer: o.referrer || 'utm_source=google-play' }; } } } },
    AppI18n: { t: (k) => k },
    AppCommunity: { ready: Promise.resolve(), enabled: () => o.url !== false, referral: async (b) => { st.sent.push(b); if (st.offline) return { ok: false, error: 'network_error' }; return api(b.device, b.action, b); } },
    AppPro: { device: async () => o.device, isPaid: () => !!st.paid, customerId: async () => '$RCAnonymousID:' + o.device.slice(0, 32), onChange: (f) => { st.change = f; }, setGift: (ms) => { st.gift.push(ms); return ms > 0; } },
  };
  new Function('window', 'localStorage', 'URLSearchParams', read('src/referral.js'))(window, ls, URLSearchParams);
  return { st, R: window.AppReferral };
}
const wait = () => new Promise((r) => setTimeout(r, 30));
const ok200 = { status: 200 };
{
  const inv = app({ device: dev('7') });
  inv.R.attach({ toast: (t) => inv.st.toasts.push(t) }); await wait();
  check(inv.st.sent.length === 0, 'người không mời ai, không được mời: app không gửi gì');
  await inv.R.open();
  const link = inv.R.link(), code = inv.R.state().code;
  check(link === 'https://play.google.com/store/apps/details?id=' + JSON.parse(read('capacitor.config.json')).appId + '&referrer=invite%3D' + code, 'link mời mở đúng trang Engmio trên Google Play, kèm mã', link);
  const fr = app({ device: dev('8'), referrer: new URL(link).searchParams.get('referrer') });
  fr.st.offline = true; fr.R.attach({ toast: (t) => fr.st.toasts.push(t) }); await wait();
  fr.R.observe({ method: 'POST', url: '/api/vip/teacher/live/end', bodyText: '{"learner_turns":1}' }, ok200);
  check(!JSON.parse(fr.st.store.get('app_pro_ref_v1')).learned, 'gọi giáo viên mà gần như không nói: chưa tính là đã học');
  fr.R.observe({ method: 'POST', url: '/api/learning/activity', bodyText: '{"activity_type":"lesson_complete"}' }, ok200); await wait();
  fr.st.offline = false; fr.R.resume(); await wait();
  check(fr.st.sent.slice(-3).map((x) => x.action).join() === 'claim,learned,status', 'mất mạng lúc đầu: có mạng lại thì gửi bù', fr.st.sent.map((x) => x.action));
  check(fr.st.reads === 1, 'chỉ đọc nguồn cài đặt một lần');
  await inv.R.open();
  check(inv.st.toasts[0] === 'inv.got' && inv.st.gift.at(-1) === 7 * DAY, 'app người mời nhận 7 ngày và hiện thông báo', inv.st);
  check(fr.st.toasts[0] === 'inv.welcome' && fr.st.gift.at(-1) === 7 * DAY, 'app người được mời nhận 7 ngày', fr.st);
  RC.subs['$RCAnonymousID:' + dev('8').slice(0, 32)] = sub(365); fr.st.paid = true; fr.st.change(); await wait();
  const sent = fr.st.sent.map((x) => x.action);
  check(sent.slice(-2).join() === 'bought,status' && fr.st.sent.at(-1).paid === true && fr.R.state().savedDays === 7, 'vừa mua PRO: app báo máy chủ, 7 ngày được tặng chuyển sang để dành', fr.st.sent.slice(-2));
  T += 7 * DAY; await cron(); await inv.R.open();
  check(inv.st.toasts.at(-1) === 'inv.got_buy' && inv.st.gift.at(-1) === 120 * DAY, 'app người mời nhận 4 tháng và hiện thông báo', [inv.st.toasts, inv.st.gift.at(-1) / DAY]);
  const n = fr.st.sent.length; fr.R.resume(); await wait(); check(fr.st.sent.length === n, 'gửi xong thì không gửi lại nữa');
  const web = app({ device: dev('6'), native: false }); await web.R.open(); check(!web.R.enabled() && !web.st.sent.length, 'ngoài app Android: tắt');
  const off = app({ device: dev('6'), url: false }); await off.R.open(); check(!off.R.enabled() && !off.st.sent.length, 'bản build chưa có địa chỉ máy chủ: tắt');
}
const P = read('src/premium.js'), M = read('android/app/src/main/java/vn/englishcoach/aitutor/MainActivity.java');
check(/registerPlugin\(InstallReferrerPlugin\.class\)/.test(M) && read('android/app/build.gradle').includes('com.android.installreferrer:installreferrer') && read('tools/build.py').includes("'referral.js'") && read('src/index.html').includes('referral.js'), 'plugin, thư viện và file được đóng gói');
check(/function isPro\(\) \{ return isPaid\(\) \|\| isGift\(\); \}/.test(P) && /const pro = isPaid\(\);/.test(P), 'PRO được tặng mở khóa như PRO, trang gói vẫn cho mua');
process.exit(bad ? 1 : 0);
