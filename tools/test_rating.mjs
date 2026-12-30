import fs from 'node:fs';
const read = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const src = read('src/rating.js');
let bad = 0;
const check = (ok, m) => { console.log((ok ? '  ✓ ' : '  ✗ ') + m); if (!ok) bad++; };
const DAY = 86400000;
function make(opts = {}) {
  const st = { now: new Date('2027-01-05T10:00:00').getTime(), store: new Map(), asked: 0, visible: 'visible', ok: true, launched: true, fs: 0, busy: false, ended: 0, logs: [] };
  if (opts.saved) st.store.set('app_review_v1', JSON.stringify(opts.saved));
  class FakeDate extends Date { constructor(...x) { if (x.length) super(...x); else super(st.now); } static now() { return st.now; } }
  const window = {
    Capacitor: opts.web ? null : { isNativePlatform: () => true, Plugins: { StoreReview: { ask: async () => { st.asked++; return { launched: st.launched }; } } } },
    Ads: { fsBusy: () => st.busy, lastFsAt: () => st.fs, noteExternal() {}, noteFsEnd() { st.ended++; } },
    AppAnalytics: { log: (n, p) => st.logs.push([n, p]) },
  };
  const localStorage = { getItem: (k) => (st.store.has(k) ? st.store.get(k) : null), setItem: (k, v) => st.store.set(k, v) };
  new Function('window', 'localStorage', 'document', 'Date', 'setTimeout', 'clearTimeout', src)(window, localStorage, { get visibilityState() { return st.visible; } }, FakeDate, () => 1, () => {});
  const R = window.AppRating; R.attach({ ready: () => st.ok });
  const post = (url, body, status = 200) => R.observe({ method: 'POST', url, bodyText: JSON.stringify(body) }, { status });
  return { st, R, post, call: (x) => post('/api/vip/teacher/live/end', { reason: 'user', learner_turns: 8, duration_sec: 180, ...x }),
    lesson: (outcome, status) => post('/api/learning/activity', { activity_type: 'lesson_complete', outcome }, status), saved: () => JSON.parse(st.store.get('app_review_v1') || '{}') };
}
const three = { days: ['2027-1-1', '2027-1-2', '2027-1-3'], last: 0 };
{
  const t = make(); t.call(); check(!(await t.R.ask()), 'ngày học đầu tiên: chưa mời');
  t.st.now += DAY; t.lesson('completed'); check(!(await t.R.ask()), 'ngày thứ hai: chưa mời');
  t.lesson('completed'); check(t.saved().days.length === 2, 'học nhiều lần trong một ngày chỉ tính một ngày');
  t.st.now += DAY; t.call(); check(await t.R.ask() && t.st.asked === 1, 'ngày thứ ba, vừa gọi xong với giáo viên: mời');
  check(t.st.ended === 1, 'sau bảng đánh giá không hiện quảng cáo toàn màn hình ngay');
  t.st.now += 59 * DAY; t.call(); check(!(await t.R.ask()), '59 ngày sau: chưa mời lại');
  t.st.now += 2 * DAY; t.call(); check(await t.R.ask(), 'quá 60 ngày: được mời lại');
}
{
  const t = make({ saved: three }); check(!(await t.R.ask()), 'không vừa hoàn thành việc gì: không mời');
  t.lesson('struggled'); check(!(await t.R.ask()), 'bài làm chưa tốt: không mời');
  t.call({ learner_turns: 1 }); t.call({ duration_sec: 20 }); t.call({ reason: 'error' }); check(!(await t.R.ask()), 'cuộc gọi quá ngắn hoặc bị lỗi: không mời');
  t.call(); t.st.ok = false; check(!(await t.R.ask()), 'đang học hoặc đang mở bảng khác: không mời');
  t.st.ok = true; t.st.busy = true; check(!(await t.R.ask()), 'đang có quảng cáo: không mời');
  t.st.busy = false; t.st.fs = t.st.now - 20000; check(!(await t.R.ask()), 'vừa xem quảng cáo 20 giây trước: không mời');
  t.st.fs = 0; t.st.now += 11 * 60000; check(!(await t.R.ask()), 'học xong đã quá 10 phút: không mời nữa');
}
{
  const t = make({ saved: three }); t.call(); t.lesson('completed', 500); t.lesson('completed'); check(!(await t.R.ask()), 'vừa gặp lỗi máy chủ: không mời');
  t.st.now += 11 * 60000; t.lesson('completed'); check(await t.R.ask(), 'hết lỗi hơn 10 phút, học xong bài: mời');
}
{
  const t = make({ saved: three }); t.st.launched = false; t.call(); await t.R.ask(); check(!t.saved().last, 'không mở được bảng của Google Play: không tính là đã mời');
  const p = make({ saved: three }); p.R.planDone(); check(await p.R.ask(), 'xong Bài hôm nay: mời'); p.R.planDone(); check(!(await p.R.ask()), 'mở lại Trang chủ cùng ngày: không mời nữa');
  const w = make({ saved: three, web: true }); w.call(); check(!(await w.R.ask()), 'chạy ngoài app Android: không làm gì');
}
const app = read('src/app.js'), id = JSON.parse(read('capacitor.config.json')).appId;
check(make().R.storeUrl().endsWith('id=' + id), 'nút Đánh giá Engmio mở đúng trang app');
check(/on\('fRate', \(\) => openExternal\(window\.AppRating\.storeUrl\(\)\)\)/.test(app), 'nút chỉ mở Google Play, không gọi bảng đánh giá (đúng quy định của Google)');
check(/registerPlugin\(StoreReviewPlugin\.class\)/.test(read('android/app/src/main/java/vn/englishcoach/aitutor/MainActivity.java')) && read('android/app/build.gradle').includes('com.google.android.play:review:') && read('tools/build.py').includes("'rating.js'"), 'plugin, thư viện và file được đóng gói');
process.exit(bad ? 1 : 0);
