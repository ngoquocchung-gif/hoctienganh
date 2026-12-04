import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { counts, byTopic, byLevel, streak, studySeconds, quizAverage, skillScores, todaySession, series, aggregate } from './statistics.js';
import { statusOf, STATUS_LABEL } from './spaced-repetition.js';
import { h, clear, pct, bar, cefrChip, fmtDuration, fmtWhen } from './util.js';

const CEFR_COLOR = { A1: '#22c55e', A2: '#3b82f6', B1: '#eab308', B2: '#f97316', C1: '#a855f7' };
const stat = (v, label, href) => h(href ? 'a' : 'div', { class: 'card stat', href, style: { textDecoration: 'none', color: 'inherit' } }, h('b', {}, v), h('span', {}, label));

export async function renderDashboard(view) {
  const c = counts(), tp = byTopic(), lv = byLevel(), sk = skillScores(), s = await todaySession();
  const qa = quizAverage();
  clear(view).append(
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('div', {}, h('h2', { style: { margin: 0 } }, '🗺️ 6.000 English Vocabulary · Mindmap'),
      h('div', { class: 'muted small' }, `Ngày ${s.planDay}/300 · Giai đoạn ${s.phase}/4 · Mục tiêu ${s.goal} từ/ngày · ${Store.mode === 'server' ? 'Đồng bộ với dữ liệu học trên máy' : 'Lưu trên thiết bị này'}`)),
    h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/review' }, `📅 Học hôm nay (${s.due.length} ôn · ${s.fresh.length} mới)`), h('a', { class: 'btn', href: '#/mindmap' }, 'Mở Mindmap'))),
      s.reason ? h('p', { class: 'small', style: { color: 'var(--warn)' } }, '⚠️ ', s.reason) : null),
    h('div', { class: 'grid g4', style: { marginTop: '12px' } },
      stat(c.total.toLocaleString('vi-VN'), 'Tổng số từ'), stat(c.learned, 'Đã học', '#/analytics'), stat(c.mastered, 'Nhớ tốt (≥21 ngày)'), stat(c.learning, 'Đang học'),
      stat(c.due, 'Cần ôn hôm nay', '#/flashcards?set=due'), stat(c.not_started, 'Chưa học', '#/flashcards?set=new'), stat(`${streak()} 🔥`, 'Ngày học liên tục'), stat(fmtDuration(studySeconds()), 'Thời gian học')),
    h('div', { class: 'grid g2', style: { marginTop: '12px' } },
      h('div', { class: 'card' }, h('h3', {}, 'Tiến độ theo CEFR'), ...Object.entries(lv).map(([k, v]) => h('div', { style: { margin: '6px 0' } }, h('div', { class: 'row between small' }, h('span', {}, cefrChip(k), ` ${v.learned}/${v.total} đã học · ${v.mastered} nhớ tốt`), h('span', {}, `${pct(v.learned, v.total)}%`)), bar(v.learned, v.total, CEFR_COLOR[k])))),
      h('div', { class: 'card' }, h('h3', {}, 'Năng lực'),
        ...[['vocabulary', 'Vocabulary'], ['listening', 'Listening'], ['speaking', 'Speaking']].map(([k, n]) => h('div', { style: { margin: '8px 0' } }, h('div', { class: 'row between small' }, h('span', {}, n), h('span', {}, sk[k].score === null ? 'chưa có dữ liệu' : `${sk[k].score}% · ${sk[k].attempts} lượt`)), bar(sk[k].score || 0, 100))),
        h('div', { class: 'small muted' }, `Điểm kiểm tra trung bình: ${qa === null ? '—' : qa + '%'} · ${Store.state.quizzes.length} bài`),
        h('div', { class: 'tiny muted' }, 'Năng lực = tỷ lệ đúng trong 200 lượt luyện gần nhất (Listening Lab, Speaking Lab tự đánh giá/tình huống, Flashcard & Quiz).'))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('div', { class: 'row between' }, h('h3', {}, 'Tiến độ 30 chủ đề'), h('a', { class: 'btn sm', href: '#/topics' }, 'Topic Explorer')),
      h('div', { class: 'heat' }, ...Vocab.topics.topics.map((t) => h('a', { href: `#/topic/${t.id}`, style: { textDecoration: 'none', color: 'inherit' } },
        h('span', {}, `${t.icon} ${t.num}. ${t.name_vi}`), h('span', { class: 'tiny muted', style: { display: 'block' } }, `${tp[t.id].learned}/200 · ${pct(tp[t.id].learned, 200)}%`), bar(tp[t.id].learned, 200))))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Mục tiêu học mỗi ngày'),
      h('div', { class: 'row' }, ...[10, 15, 20, 25, 30].map((g) => h('button', { class: `btn ${Number(Store.state.settings.daily_goal) === g ? 'pri' : ''}`, onclick: async () => { await Store.setSettings({ daily_goal: g }); renderDashboard(view); } }, `${g} từ/ngày`))),
      h('p', { class: 'tiny muted' }, 'Hệ thống tự giảm số từ mới khi bạn có quá nhiều từ chưa nhớ (đến hạn > 2× mục tiêu hoặc nhiều từ bị quên lặp lại).')));
}

function lineChart(points, keys, colors) {
  const W = 600, H = 200, P = 26;
  const max = Math.max(1, ...points.flatMap((p) => keys.map((k) => p[k])));
  const x = (i) => P + (i * (W - 2 * P)) / Math.max(1, points.length - 1);
  const y = (v) => H - P - (v * (H - 2 * P)) / max;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', `0 0 ${W} ${H}`); svg.setAttribute('class', 'chart'); svg.setAttribute('role', 'img');
  const mk = (tag, a) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
  svg.append(mk('line', { x1: P, y1: H - P, x2: W - P, y2: H - P, stroke: 'var(--line)' }));
  [0, 0.5, 1].forEach((f) => { const t = mk('text', { x: 2, y: y(max * f) + 3 }); t.textContent = Math.round(max * f); svg.append(t); });
  keys.forEach((k, ki) => {
    svg.append(mk('polyline', { points: points.map((p, i) => `${x(i)},${y(p[k])}`).join(' '), fill: 'none', stroke: colors[ki], 'stroke-width': 2 }));
    points.forEach((p, i) => { if (p[k]) svg.append(mk('circle', { cx: x(i), cy: y(p[k]), r: 2.5, fill: colors[ki] })); });
  });
  const step = Math.ceil(points.length / 6);
  points.forEach((p, i) => { if (i % step === 0) { const t = mk('text', { x: x(i) - 12, y: H - 8 }); t.textContent = p.day.slice(5); svg.append(t); } });
  return svg;
}

export async function renderAnalytics(view, params, go) {
  const range = params.range || 'day';
  const days = series(range === 'month' ? 360 : range === 'week' ? 84 : 30);
  const pts = range === 'day' ? days : aggregate(days, range === 'week' ? 7 : 30);
  const c = counts(), tp = byTopic();
  const sk = skillScores();
  clear(view).append(
    h('div', { class: 'card' }, h('h2', {}, '📈 Progress Analytics'),
      h('div', { class: 'tabs' }, ...[['day', 'Theo ngày'], ['week', 'Theo tuần'], ['month', 'Theo tháng']].map(([k, v]) => h('button', { class: k === range ? 'on' : '', onclick: () => go(`#/analytics?range=${k}`) }, v))),
      h('div', { class: 'row small' }, h('span', { class: 'chip', style: { color: '#4f46e5' } }, '● Từ mới'), h('span', { class: 'chip', style: { color: '#16a34a' } }, '● Lượt ôn')),
      lineChart(pts, ['new', 'review'], ['#4f46e5', '#16a34a']),
      h('h3', {}, 'Thời gian học (phút)'), lineChart(pts.map((p) => ({ ...p, minutes: Math.round(p.seconds / 60) })), ['minutes'], ['#f97316'])),
    h('div', { class: 'grid g3', style: { marginTop: '12px' } },
      ...['new', 'learning', 'review', 'mastered'].map((k) => stat(k === 'new' ? c.not_started : c[k], STATUS_LABEL[k])), stat(c.due, 'Đến hạn ôn'), stat(c.favorites, 'Yêu thích', '#/favorites')),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Năng lực Listening · Speaking · Vocabulary'),
      h('div', { class: 'grid g3' }, ...[['vocabulary', '🧠 Vocabulary'], ['listening', '🎧 Listening'], ['speaking', '🎤 Speaking']].map(([k, n]) => h('div', { class: 'card stat' }, h('b', {}, sk[k].score === null ? '—' : `${sk[k].score}%`), h('span', {}, `${n} · ${sk[k].attempts} lượt`))))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Chủ đề (đã học / nhớ tốt)'),
      h('div', { class: 'list' }, ...Vocab.topics.topics.map((t) => h('div', { class: 'item small' }, h('span', { style: { width: '220px' } }, `${t.icon} ${t.num}. ${t.name_vi}`), h('div', { class: 'grow' }, bar(tp[t.id].learned, 200)), h('span', {}, `${tp[t.id].learned} / ${tp[t.id].mastered}`))))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Điểm kiểm tra gần đây'),
      Store.state.quizzes.length ? lineChart(Store.state.quizzes.slice(0, 30).reverse().map((q) => ({ day: new Date(q.created_at * 1000).toISOString().slice(0, 10), score: pct(q.correct, q.total) })), ['score'], ['#a855f7']) : h('p', { class: 'muted small' }, 'Chưa có bài kiểm tra.')));
}

export async function renderFavorites(view) {
  const ids = Object.values(Store.state.progress).filter((r) => r.favorite).map((r) => r.word_id).filter((id) => Vocab.byId.has(id));
  const words = await Vocab.words(ids);
  clear(view).append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', { style: { margin: 0 } }, `★ Từ yêu thích (${words.length})`),
    words.length ? h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/flashcards?set=favorites' }, 'Học bằng flashcard'), h('a', { class: 'btn', href: `#/quiz?ids=${ids.join(',')}&n=${Math.min(20, ids.length)}` }, 'Kiểm tra')) : null),
    words.length ? h('div', { class: 'list', style: { marginTop: '10px' } }, ...words.map((w) => {
      const r = Store.rec(w.id);
      return h('div', { class: 'item' }, cefrChip(w.cefr), h('a', { class: 'grow', href: `#/word/${w.id}`, style: { textDecoration: 'none', color: 'inherit' } }, h('span', { class: 'w' }, w.word), ' ', h('span', { class: 'muted small' }, w.meaning_vi)),
        h('span', { class: 'small muted' }, `${STATUS_LABEL[statusOf(r)]}${r.reviews ? ' · ' + fmtWhen(r.next_review) : ''}`),
        h('button', { class: 'btn sm', onclick: async () => { await Store.toggleFavorite(w.id); renderFavorites(view); } }, 'Bỏ ★'));
    })) : h('p', { class: 'muted' }, 'Chưa có từ yêu thích. Bấm ☆ ở trang chi tiết từ hoặc trong Mindmap để thêm.')));
}
