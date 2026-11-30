import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { sessionPlan, weekStart, weeklyFrom, nextWeekGoal, ERROR_CATEGORIES, levelFor } from './engine.js';
import { todaySession } from './statistics.js';
import { h, clear, dayKey, pct } from './util.js';

const KEY = 'v6_session_done';
function doneMap() { try { const d = JSON.parse(localStorage.getItem(KEY) || '{}'); return d.day === dayKey() ? d : { day: dayKey(), blocks: {} }; } catch { return { day: dayKey(), blocks: {} }; } }
function markDone(key) { const d = doneMap(); d.blocks[key] = Date.now(); try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} }

export async function renderSession(view, params = {}, go) {
  const s = await todaySession();
  const minutes = Number(Store.state.smart.session_minutes || 50) >= 55 ? 60 : Number(Store.state.smart.session_minutes || 50) <= 35 ? 30 : 45;
  const plan = sessionPlan(Number(params.min || minutes), s.due.length, s.fresh.length + s.check.length, s.retention);
  const done = doneMap().blocks;
  const topic = s.fresh[0] ? Vocab.byId.get(s.fresh[0]).topic_id : (s.due[0] ? Vocab.byId.get(s.due[0]).topic_id : 'T01');
  const level = levelFor(Store.state.events, Date.now() / 1000, Store.state.smart.difficulty);
  const LINKS = {
    recall: [`#/recall?src=due&n=${Math.min(30, Math.max(8, s.due.length))}`, `${s.due.length} từ đến hạn – tự nhớ lại xen kẽ chủ đề`],
    new: ['#/review', `${s.fresh.length} từ mới${s.check.length ? ` + ${s.check.length} câu kiểm tra nhanh` : ''}`],
    mindmap: [`#/reverse?t=${topic}`, `Tái tạo mindmap chủ đề ${Vocab.topic(topic)?.name_vi || ''}`],
    listen: [`#/plisten?level=${Math.min(5, level + 1)}&t=${topic}`, `Nghe cấp ${Math.min(5, level + 1)} + phát âm`],
    speak: [Store.mode === 'server' && Store.ai ? '#/chat?mode=daily' : '#/examples', Store.mode === 'server' && Store.ai ? 'Hội thoại với AI' : 'Tự đặt câu với từ đã nhớ'],
    quiz: [`#/recall?src=today&n=10&types=mc_meaning,type_word,cloze_type,listen_pick`, 'Quiz tổng kết hôm nay'],
  };
  const total = plan.blocks.reduce((a, b) => a + b.minutes, 0);
  const doneMin = plan.blocks.filter((b) => done[b.key]).reduce((a, b) => a + b.minutes, 0);
  clear(view).append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, '📆 Buổi học hôm nay'),
    h('div', { class: 'row' }, ...[30, 45, 60].map((m) => h('button', { class: `btn sm ${plan.minutes === m || Number(params.min) === m ? 'pri' : ''}`, onclick: async () => { await Store.setSmart({ session_minutes: m }); go(`#/session?min=${m}`); } }, `${m}′`)))),
    h('p', { class: 'small muted' }, 'Lịch mặc định 45–60 phút theo thứ tự: nhớ lại → từ mới → liên tưởng → nghe → nói → tổng kết. Chất lượng ghi nhớ được ưu tiên hơn số lượng: khi có nhiều từ cần ôn hoặc tỷ lệ nhớ giảm, hệ thống giảm từ mới.'),
    s.reason ? h('p', { class: 'small', style: { color: 'var(--warn)' } }, `⚠️ ${s.reason}`) : null, ...plan.notes.map((n) => h('p', { class: 'small', style: { color: 'var(--warn)' } }, `ℹ️ ${n}`)),
    h('div', { class: 'row' }, h('span', { class: 'small' }, `Đã xong ${doneMin}/${total} phút`), h('div', { class: 'bar', style: { flex: 1 } }, h('i', { style: { width: `${pct(doneMin, total)}%` } })))),
    h('div', { class: 'list', style: { marginTop: '12px' } }, ...plan.blocks.map((b, i) => h('div', { class: 'item' }, h('b', { style: { width: '24px' } }, done[b.key] ? '✅' : `${i + 1}`),
      h('span', { class: 'grow' }, h('b', {}, b.title_vi), h('div', { class: 'tiny muted' }, `${b.minutes} phút · ${LINKS[b.key][1]}`)),
      h('a', { class: 'btn sm pri', href: LINKS[b.key][0], onclick: () => markDone(b.key) }, done[b.key] ? 'Làm lại' : 'Bắt đầu'), h('button', { class: 'btn sm', onclick: () => { markDone(b.key); go(`#/session?min=${plan.minutes}`); } }, '✓')))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Chế độ học'), h('div', { class: 'row' }, ...MODES.map(([k, l, href, desc]) => h('a', { class: 'btn', href, title: desc }, l)))));
}

export const MODES = [
  ['learning', '📘 Learning', '#/session', 'Buổi học đầy đủ theo lịch'], ['focus', '🎯 Focus', '#/recall?src=due&focus=1', 'Toàn màn hình, một hoạt động duy nhất'],
  ['practice', '🧠 Practice', '#/recall?src=mixed', 'Tự nhớ lại xen kẽ nhiều chủ đề'], ['listening', '🎧 Listening', '#/plisten', 'Nghe 5 cấp'],
  ['speaking', '🗣️ Speaking', '#/pronlab?tab=shadow', 'Phát âm, shadowing, hội thoại'], ['review', '📅 Review', '#/review', 'Ôn từ đến hạn'],
  ['challenge', '⚡ Challenge', '#/challenge', 'Thử thách 60 giây, xen kẽ chủ đề'],
];

export async function renderWeekly(view, params = {}, go) {
  const idx = Object.fromEntries(Vocab.index.map((w) => [w.id, w]));
  const now = Date.now() / 1000;
  const progress = Object.values(Store.state.progress);
  const thisWeek = weekStart(dayKey());
  const weeks = Array.from({ length: 6 }, (_, i) => new Date(Date.parse(thisWeek + 'T00:00:00Z') - i * 7 * 86400000).toISOString().slice(0, 10));
  const sel = params.week && weeks.includes(params.week) ? params.week : thisWeek;
  const reps = Object.fromEntries(weeks.map((w) => [w, weeklyFrom(Store.state.events, progress, w, now, idx)]));
  const r = reps[sel];
  const prev = reps[weeks[weeks.indexOf(sel) + 1]] || null;
  const goal = nextWeekGoal(r, Number(Store.state.settings.daily_goal || 20));
  const delta = (a, b) => (b === null || b === undefined ? '' : a > b ? ` (▲${a - b})` : a < b ? ` (▼${b - a})` : ' (=)');
  const rate = (x) => (x.n ? `${pct(x.ok, x.n)}% (${x.ok}/${x.n})` : 'chưa có dữ liệu');
  const errs = Object.values(Store.state.errors).filter((e) => e.status !== 'resolved').sort((a, b) => b.count - a.count).slice(0, 3);
  const maxNew = Math.max(1, ...weeks.map((w) => reps[w].new_words));
  clear(view).append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, '🗓️ Weekly Learning Review'), h('select', { onchange: (e) => go(`#/weekly?week=${e.target.value}`) }, ...weeks.map((w) => h('option', { value: w, selected: w === sel }, `Tuần từ ${w}`)))),
    h('p', { class: 'small muted' }, 'Số liệu tính từ kết quả làm bài thật trong tuần (không tính số lần mở ứng dụng).')),
    h('div', { class: 'grid g4', style: { marginTop: '12px' } },
      ...[['Tổng từ đã học', r.total_learned, prev?.total_learned], ['Từ mới trong tuần', r.new_words, prev?.new_words], ['Từ nhớ tốt (tự nhớ lại+)', r.strong, prev?.strong], ['Từ đang yếu', r.weak, prev?.weak],
        ['Từ cần ôn (hiện tại)', r.due, null], ['Số ngày học', r.active_days, prev?.active_days], ['Lượt làm bài', r.attempts, prev?.attempts], ['Tỷ lệ nhớ khi ôn', r.retention === null ? '—' : `${Math.round(r.retention * 100)}%`, null]]
        .map(([l, v, p]) => h('div', { class: 'card stat' }, h('b', {}, v), h('span', {}, l + (typeof v === 'number' ? delta(v, p) : ''))))),
    h('div', { class: 'grid g2', style: { marginTop: '12px' } },
      h('div', { class: 'card' }, h('h3', {}, 'Kỹ năng'), h('div', { class: 'kv' }, h('dt', {}, 'Listening'), h('dd', {}, rate(r.skills.listening)), h('dt', {}, 'Speaking (câu/nói)'), h('dd', {}, rate(r.skills.production)),
        h('dt', {}, 'Phát âm'), h('dd', {}, rate(r.skills.pronunciation)), h('dt', {}, 'Tự nhớ lại'), h('dd', {}, rate(r.skills.recall)), h('dt', {}, 'Nhận biết'), h('dd', {}, rate(r.skills.recognition)), h('dt', {}, 'Giao tiếp'), h('dd', {}, rate(r.skills.communication)))),
      h('div', { class: 'card' }, h('h3', {}, 'Lỗi phổ biến'), errs.length ? h('ul', { class: 'small' }, ...errs.map((e) => h('li', {}, `${ERROR_CATEGORIES[e.category]}: `, h('s', {}, e.wrong || '…'), ' → ', h('b', {}, e.correct), ` (${e.count} lần)`))) : h('p', { class: 'muted small' }, 'Không có lỗi tồn đọng.'),
        h('h3', {}, 'Chủ đề tiến bộ'), Object.keys(r.topics).length ? h('div', { class: 'row' }, ...Object.entries(r.topics).map(([t, n]) => h('span', { class: 'chip' }, `${Vocab.topic(t)?.icon} ${Vocab.topic(t)?.name_vi}: +${n}`))) : h('p', { class: 'muted small' }, '—'))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, '🎯 Mục tiêu tuần tới'), h('p', {}, `${goal.new_per_day} từ mới/ngày · ${goal.focus_vi}`)),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'So sánh 6 tuần gần nhất (từ mới / từ nhớ tốt)'),
      h('div', { class: 'list' }, ...weeks.slice().reverse().map((w) => h('div', { class: 'item' }, h('span', { class: 'tiny', style: { width: '90px' } }, w), h('div', { class: 'grow' }, h('div', { class: 'bar' }, h('i', { style: { width: `${(100 * reps[w].new_words) / maxNew}%` } }))), h('span', { class: 'tiny' }, `${reps[w].new_words} mới · ${reps[w].strong} tốt`))))));
}
