import fs from 'node:fs';
const src = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const a = src.indexOf('  const Notify = {'), b = src.indexOf('  const SUPPORT_VI', a);
let bad = 0;
const check = (ok, m) => { console.log((ok ? '  ✓ ' : '  ✗ ') + m); if (!ok) bad++; };
const RealDate = Date;
function plan(now, review) {
  class FakeDate extends RealDate { constructor(...x) { if (x.length) super(...x); else super(now); } static now() { return new RealDate(now).getTime(); } }
  const Lx = (k, v) => k + (v ? JSON.stringify(v) : '');
  const Notify = new Function('Date', 'Lx', 'Teacher', src.slice(a, b) + '; return Notify;')(FakeDate, Lx, { id: () => 'lily' });
  return Notify.daily(review, { hour: 19, minute: 5 });
}
const day = (n) => n.schedule.at.getDate();
const streak = (l) => l.filter((n) => n.title.startsWith('app.notify.streak')).length;
let l = plan('2026-12-28T10:00:00', { streak: 3, studied_today: false });
check(l.length === 14 && day(l[0]) === 28 && streak(l) === 1 && l[0].title.includes('"n":3'), 'chưa học hôm nay, buổi sáng: tối nay nhắc giữ chuỗi 3 ngày');
check(new Set(l.map((n) => n.id)).size === 14 && l.every((n, i) => i === 0 || n.schedule.at - l[i - 1].schedule.at === 86400000), '14 lời nhắc, mỗi ngày một lời, mã không trùng');
l = plan('2026-12-28T10:00:00', { streak: 4, studied_today: true });
check(day(l[0]) === 29 && streak(l) === 1, 'đã học hôm nay: tối nay không làm phiền, tối mai nhắc giữ chuỗi');
l = plan('2026-12-28T21:00:00', { streak: 3, studied_today: false });
check(day(l[0]) === 29 && streak(l) === 0, 'quá giờ mà chưa học: hôm sau nhắc thường, không báo chuỗi có thể đã mất');
l = plan('2026-12-28T10:00:00', { streak: 1, studied_today: true });
check(streak(l) === 0, 'mới học 1 ngày: chưa nói tới chuỗi');
process.exit(bad ? 1 : 0);
