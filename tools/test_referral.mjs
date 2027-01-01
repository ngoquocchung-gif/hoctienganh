import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const W = path.join(ROOT, 'tools', 'community-library-worker');
const { createD1, createR2 } = await import(pathToFileURL(path.join(W, 'dev_shims.mjs')));
const { handle } = await import(pathToFileURL(path.join(W, 'src', 'worker.js')));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
let bad = 0;
const check = (ok, m, d) => { console.log((ok ? '  ✓ ' : '  ✗ ') + m + (ok || d === undefined ? '' : ' ' + JSON.stringify(d))); if (!ok) bad++; };
const DAY = 86400000;
let T = Date.UTC(2027, 0, 5, 3);
const env = { DB: createD1(), BUCKET: createR2({ clock: () => T }), INSTALL_SALT: 'test' };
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
check((await api(dev('b'), 'status')).until === 0, 'người được mời không tự có PRO');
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

function app(o = {}) {
  const store = new Map(Object.entries(o.saved || {}));
  const st = { sent: [], toasts: [], gift: [], store };
  const ls = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, v) };
  const window = {
    Capacitor: { isNativePlatform: () => o.native !== false, Plugins: { InstallReferrer: { get: async () => { st.reads = (st.reads || 0) + 1; return { available: true, referrer: o.referrer || 'utm_source=google-play' }; } } } },
    AppI18n: { t: (k) => k },
    AppCommunity: { ready: Promise.resolve(), enabled: () => o.url !== false, referral: async (b) => { st.sent.push(b); if (st.offline) return { ok: false, error: 'network_error' }; return api(b.device, b.action, b); } },
    AppPro: { device: async () => o.device, setGift: (ms) => { st.gift.push(ms); return ms > 0; } },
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
  fr.st.offline = true; fr.R.attach({ toast() {} }); await wait();
  fr.R.observe({ method: 'POST', url: '/api/vip/teacher/live/end', bodyText: '{"learner_turns":1}' }, ok200);
  check(!JSON.parse(fr.st.store.get('app_pro_ref_v1')).learned, 'gọi giáo viên mà gần như không nói: chưa tính là đã học');
  fr.R.observe({ method: 'POST', url: '/api/learning/activity', bodyText: '{"activity_type":"lesson_complete"}' }, ok200); await wait();
  fr.st.offline = false; fr.R.resume(); await wait();
  check(fr.st.sent.slice(-2).map((x) => x.action).join() === 'claim,learned', 'mất mạng lúc đầu: có mạng lại thì gửi bù', fr.st.sent.map((x) => x.action));
  check(fr.st.reads === 1, 'chỉ đọc nguồn cài đặt một lần');
  await inv.R.open();
  check(inv.st.toasts[0] === 'inv.got' && inv.st.gift.at(-1) === 7 * DAY, 'app người mời nhận 7 ngày và hiện thông báo', inv.st);
  const n = fr.st.sent.length; fr.R.resume(); await wait(); check(fr.st.sent.length === n, 'gửi xong thì không gửi lại nữa');
  const web = app({ device: dev('6'), native: false }); await web.R.open(); check(!web.R.enabled() && !web.st.sent.length, 'ngoài app Android: tắt');
  const off = app({ device: dev('6'), url: false }); await off.R.open(); check(!off.R.enabled() && !off.st.sent.length, 'bản build chưa có địa chỉ máy chủ: tắt');
}
const P = read('src/premium.js'), M = read('android/app/src/main/java/vn/englishcoach/aitutor/MainActivity.java');
check(/registerPlugin\(InstallReferrerPlugin\.class\)/.test(M) && read('android/app/build.gradle').includes('com.android.installreferrer:installreferrer') && read('tools/build.py').includes("'referral.js'") && read('src/index.html').includes('referral.js'), 'plugin, thư viện và file được đóng gói');
check(/function isPro\(\) \{ return isPaid\(\) \|\| isGift\(\); \}/.test(P) && /const pro = isPaid\(\);/.test(P), 'PRO được tặng mở khóa như PRO, trang gói vẫn cho mua');
process.exit(bad ? 1 : 0);
