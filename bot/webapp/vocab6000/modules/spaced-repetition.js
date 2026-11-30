export const GRADES = { again: 0, hard: 3, good: 4, easy: 5 };
const DAY = 86400, MIN = 60;

function r(x, nd) { const m = 10 ** nd; return Math.floor(x * m + 0.5) / m; }

export function sm2(state, grade, now) {
  const q = typeof grade === 'string' ? GRADES[grade] : Number(grade);
  let ease = Number(state.ease || 2.5);
  let interval = Number(state.interval_days || 0);
  let reps = Number(state.reps || 0);
  let lapses = Number(state.lapses || 0);
  let next;
  if (q < 3) {
    if (reps > 0 || interval >= 1) lapses += 1;
    reps = 0;
    interval = 0;
    ease = Math.max(1.3, r(ease - 0.2, 4));
    next = now + 10 * MIN;
  } else {
    if (reps === 0) interval = { 3: 1, 4: 1, 5: 4 }[q];
    else if (reps === 1) interval = { 3: 3, 4: 6, 5: 8 }[q];
    else {
      const factor = { 3: 1.2, 4: ease, 5: ease * 1.3 }[q];
      interval = Math.max(interval + 1, r(interval * factor, 2));
    }
    ease = Math.max(1.3, r(ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)), 4));
    reps += 1;
    interval = Math.min(interval, 3650);
    next = now + interval * DAY;
  }
  return { ease, interval_days: interval, reps, lapses, next_review: next, last_review: now };
}

export function statusOf(rec) {
  if (!rec || !rec.reviews) return 'new';
  const iv = Number(rec.interval_days || 0);
  if (iv >= 21) return 'mastered';
  if (iv >= 6) return 'review';
  return 'learning';
}

export function masteryLevel(rec) {
  if (!rec || !rec.reviews) return 0;
  const iv = Number(rec.interval_days || 0);
  if (iv >= 60) return 5;
  if (iv >= 21) return 4;
  if (iv >= 6) return 3;
  if (iv >= 1) return 2;
  return 1;
}

export function adaptiveNewQuota(goal, dueCount, struggling) {
  if (dueCount > goal * 3 || struggling > 40) return { quota: 0, reason: 'Bạn có quá nhiều từ cần ôn. Hôm nay tạm dừng từ mới để củng cố.' };
  if (dueCount > goal * 2 || struggling > 25) return { quota: Math.max(5, Math.floor(goal / 2)), reason: 'Số từ cần ôn khá nhiều nên lượng từ mới được giảm một nửa.' };
  return { quota: goal, reason: '' };
}

export const STATUS_LABEL = { new: 'Chưa học', learning: 'Đang học', review: 'Đang ôn', mastered: 'Nhớ tốt' };

