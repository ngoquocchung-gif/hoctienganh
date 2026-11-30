import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { analyticsFrom, badgesFrom, STATES, STATE_VI, STATE_COLOR, weekStart, weeklyFrom, skillOf } from './engine.js';
import { MODES } from './session.js';
import { interleave } from './recall.js';
import { h, clear, shuffle, sample, dayKey, pct } from './util.js';

function analytics() {
  const c = Store.state.chats || {};
  return analyticsFrom(Store.state.events, Object.values(Store.state.progress), Date.now() / 1000, [c.started || 0, c.done || 0], c.novel_words || 0);
}

function pb() { try { return JSON.parse(localStorage.getItem('v6_personal_best') || '{}'); } catch { return {}; } }
function setPb(k, v) { const p = pb(); if (!(k in p) || v > p[k]) { p[k] = v; try { localStorage.setItem('v6_personal_best', JSON.stringify(p)); } catch {} return true; } return false; }

export function smartDashboard() {
  const an = analytics();
  const total = Object.values(an.states).reduce((a, b) => a + b, 0);
  const errorsDue = Object.values(Store.state.errors).filter((e) => e.status !== 'resolved' && (e.next_review || 0) <= Date.now() / 1000).length;
  const placement = Store.state.smart.placement;
  return h('div', { class: 'card', style: { marginTop: '12px' } },
    h('div', { class: 'row between' }, h('h3', {}, '🧠 Mức thành thạo thật (5 trạng thái)'), h('a', { class: 'btn sm', href: '#/mymap' }, 'Bản đồ kiến thức')),
    h('div', { class: 'stack big' }, ...STATES.slice(1).map((s) => h('i', { title: `${STATE_VI[s]}: ${an.states[s]}`, style: { width: `${total ? (100 * an.states[s]) / total : 0}%`, background: STATE_COLOR[s] } }))),
    h('div', { class: 'row tiny', style: { marginTop: '6px' } }, ...STATES.slice(1).map((s) => h('span', {}, h('b', { style: { color: STATE_COLOR[s] } }, '■ '), `${STATE_VI[s]}: ${an.states[s]}`))),
    h('p', { class: 'tiny muted' }, 'Chỉ tính “thành thạo” khi từ được nhận diện đúng, tự nhớ lại ở các ngày khác nhau, dùng đúng trong câu và trong hội thoại – không tính việc chỉ xem từ.'),
    h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/session' }, '📆 Buổi học hôm nay'), errorsDue ? h('a', { class: 'btn warn', href: '#/errors' }, `🧯 ${errorsDue} lỗi cần sửa`) : null,
      h('a', { class: 'btn', href: '#/weekly' }, '🗓️ Báo cáo tuần'), h('a', { class: 'btn', href: '#/insights' }, '📐 Chỉ số học tập'), !placement ? h('a', { class: 'btn', href: '#/placement' }, '🧪 Kiểm tra đầu vào') : null),
    h('div', { class: 'row', style: { marginTop: '8px' } }, ...MODES.map(([, l, href, desc]) => h('a', { class: 'chip', href, title: desc }, l))));
}

export async function renderInsights(view) {
  const an = analytics();
  const badges = badgesFrom(an, (Store.state.chats || {}).done || 0);
  const fmt = (k, m) => m.value === null ? '—' : (['productive_vocabulary', 'novel_use'].includes(k) ? m.value : k === 'pronunciation_progress' ? `${m.value > 0 ? '+' : ''}${m.value} điểm` : `${Math.round(m.value * 100)}%`);
  const metrics = Object.entries(an).filter(([k]) => k !== 'states');
  const p = pb();
  const week = weekStart(dayKey());
  const wk = weeklyFrom(Store.state.events, Object.values(Store.state.progress), week, Date.now() / 1000, Object.fromEntries(Vocab.index.map((w) => [w.id, w])));
  const recallWeek = wk.skills.recall.ok + wk.skills.production.ok;
  const challengeGoal = 30;
  clear(view).append(h('div', { class: 'card' }, h('h2', {}, '📐 Learning Analytics'), h('p', { class: 'small muted' }, 'Mỗi chỉ số có công thức rõ ràng và số lượt làm bài làm căn cứ. Khi chưa đủ dữ liệu, hệ thống ghi “chưa đủ dữ liệu” thay vì đưa ra con số thiếu cơ sở.'),
    h('div', { class: 'row tiny' }, h('span', { class: 'chip' }, 'Học xong = đã gặp/nhận biết'), h('span', { class: 'chip' }, 'Nhớ lại được = mức “Tự nhớ lại”'), h('span', { class: 'chip' }, 'Sử dụng được = “Dùng trong câu”'), h('span', { class: 'chip' }, 'Sử dụng tự nhiên = “Dùng khi giao tiếp”'))),
    h('div', { class: 'grid g3', style: { marginTop: '12px' } }, ...metrics.map(([k, m]) => h('div', { class: 'card stat' }, h('b', {}, fmt(k, m)), h('span', {}, m.label_vi),
      h('div', { class: 'tiny muted' }, m.formula_vi), h('div', { class: 'tiny' }, m.note_vi || (m.n !== null ? `Dựa trên ${m.n} lượt` : ''))))),
    h('div', { class: 'grid g2', style: { marginTop: '12px' } },
      h('div', { class: 'card' }, h('h3', {}, '🏅 Huy hiệu (theo kết quả thật)'), h('div', { class: 'list' }, ...badges.map((b) => h('div', { class: 'item' }, h('span', {}, b.earned ? '🏅' : '⬜'), h('span', { class: 'grow' }, b.label_vi, h('div', { class: 'bar' }, h('i', { style: { width: `${b.progress * 100}%` } }))))))),
      h('div', { class: 'card' }, h('h3', {}, '⚡ Thử thách tuần'), h('p', {}, `Tự nhớ lại / dùng đúng ${challengeGoal} lượt trong tuần: ${recallWeek}/${challengeGoal}`), h('div', { class: 'bar' }, h('i', { style: { width: `${Math.min(100, pct(recallWeek, challengeGoal))}%` } })),
        h('h3', { style: { marginTop: '10px' } }, '🏆 Kỷ lục cá nhân'), h('div', { class: 'kv' }, h('dt', {}, 'Challenge 60s'), h('dd', {}, p.challenge ? `${p.challenge} câu đúng` : '—'),
          h('dt', {}, 'Nhớ lại nhiều nhất/ngày'), h('dd', {}, String(bestDay())), h('dt', {}, 'Chuỗi ngày'), h('dd', {}, String(longestStreak()))), h('a', { class: 'btn pri', href: '#/challenge', style: { marginTop: '8px' } }, '⚡ Chơi Challenge'),
        h('p', { class: 'tiny muted' }, 'Điểm thưởng và chuỗi ngày chỉ để tạo động lực, không thay cho việc đánh giá ghi nhớ thực tế.'))));
}

function bestDay() {
  const by = {};
  for (const e of Store.state.events) {
    if (!e.correct || e.self || !['recall', 'production', 'communication'].includes(skillOf(e.activity))) continue;
    const d = dayKey(e.ts); by[d] = (by[d] || 0) + 1;
  }
  return Math.max(0, ...Object.values(by));
}
function longestStreak() {
  const days = [...new Set(Object.keys(Store.state.daily).filter((d) => { const x = Store.state.daily[d]; return (x.new_count || 0) + (x.review_count || 0) > 0; }))].sort();
  let best = 0, cur = 0, prev = null;
  for (const d of days) { cur = prev && Date.parse(d) - Date.parse(prev) === 86400000 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; }
  return best;
}

export async function renderChallenge(view) {
  const learned = Object.values(Store.state.progress).filter((r) => r.reviews).map((r) => r.word_id);
  const ids = interleave(shuffle(learned.length >= 12 ? learned : Vocab.index.filter((w) => ['A1', 'A2'].includes(w.cefr)).map((w) => w.id))).slice(0, 60);
  let score = 0, n = 0, left = 60, timer = null, i = 0;
  const clock = h('b', {}, '60s');
  const box = h('div', { class: 'card', style: { marginTop: '10px' } });
  clear(view).append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, '⚡ Challenge – 60 giây'), clock), h('p', { class: 'small muted' }, 'Chọn nghĩa đúng nhanh nhất có thể. Câu hỏi xen kẽ nhiều chủ đề. Kết quả vẫn được ghi vào lịch ôn.')), box,
    h('button', { class: 'btn pri', id: 'ch-start', onclick: () => { document.getElementById('ch-start').remove(); timer = setInterval(() => { left--; clock.textContent = `${left}s`; if (left <= 0) end(); }, 1000); q(); } }, '▶ Bắt đầu'));
  const q = () => {
    if (left <= 0 || i >= ids.length) return end();
    const w = Vocab.byId.get(ids[i++]);
    const opts = shuffle([w, ...sample(Vocab.index.filter((x) => x.id !== w.id && x.meaning_vi !== w.meaning_vi), 3)]);
    const t0 = performance.now();
    clear(box).append(h('div', { class: 'big', style: { textAlign: 'center', fontSize: '28px', fontWeight: 800 } }, w.word), ...opts.map((o) => h('button', { class: 'opt', onclick: () => {
      const ok = o.id === w.id; n++; if (ok) score++;
      Store.attempt([{ word_id: w.id, activity: 'mc_meaning', correct: ok, rt_ms: performance.now() - t0, answer: o.word, expected: w.word }]);
      q();
    } }, o.meaning_vi)));
  };
  const end = () => {
    clearInterval(timer); left = 0;
    const best = setPb('challenge', score);
    clear(box).append(h('h3', {}, `Kết quả: ${score}/${n} đúng`), best ? h('p', {}, '🏆 Kỷ lục cá nhân mới!') : h('p', { class: 'muted' }, `Kỷ lục: ${pb().challenge || score}`), h('a', { class: 'btn pri', href: `#/challenge?r=${Date.now()}` }, 'Chơi lại'));
  };
}
