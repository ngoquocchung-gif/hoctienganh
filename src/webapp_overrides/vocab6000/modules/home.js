// Trang "Hôm nay" gọn, dễ đọc cho app English AI Tutor
import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { counts, byTopic, streak, todaySession } from './statistics.js';
import { Pron } from './pronunciation.js';
import { h, clear, pct, bar } from './util.js';

function ring(done, total) {
  const r = 36, c = 2 * Math.PI * r, p = total ? Math.min(1, done / total) : 1;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 84 84');
  svg.innerHTML = `<circle cx="42" cy="42" r="${r}" fill="none" stroke="rgba(255,255,255,.25)" stroke-width="8"/>`
    + `<circle cx="42" cy="42" r="${r}" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - p)}"/>`;
  return h('div', { class: 'ring' }, svg, h('div', { class: 'rv' }, h('div', {}, `${done}/${total}`, h('small', {}, 'từ mới'))));
}

export function wordRow(w, tag) {
  return h('a', { class: 'wordrow', href: `#/word/${w.id}` },
    h('div', { class: 'grow' }, h('div', { class: 'en' }, w.word), h('div', { class: 'vi' }, w.meaning_vi)),
    tag || null,
    h('button', { class: 'say', 'aria-label': `Nghe ${w.word}`, onclick: (e) => { e.preventDefault(); e.stopPropagation(); Pron.speak(w.word); } }, '🔊'));
}

export function topicRow(t, tp) {
  const p = tp ? tp[t.id] : { learned: 0 };
  return h('a', { class: 'topicrow', href: `#/topic/${t.id}` }, h('div', { class: 'ic' }, t.icon),
    h('div', { class: 'grow' }, h('div', { class: 'nm' }, `${t.num}. ${t.name_vi}`), h('div', { class: 'sub' }, `${t.name_en} · ${p.learned}/${t.count || 200} từ`), bar(p.learned, t.count || 200)),
    h('div', { class: 'pc' }, `${pct(p.learned, t.count || 200)}%`));
}

const PRACTICE = [
  ['🎧', 'Nghe', 'Nghe từ & câu', '#/plisten'], ['🗣️', 'Nói', 'Phát âm, nói câu', '#/speaking'], ['📝', 'Kiểm tra', 'Trắc nghiệm nhanh', '#/quiz'],
  ['💬', 'Giao tiếp', 'Mẫu câu, hội thoại', '#/communication'], ['🧠', 'Tự nhớ lại', 'Gõ từ đã học', '#/recall?src=mixed'], ['⚡', 'Thử thách', '60 giây', '#/challenge'],
];
export function practiceTiles(list = PRACTICE) {
  return h('div', { class: 'tiles' }, ...list.map(([ic, t, d, href]) => h('a', { class: 'tile', href }, h('div', { class: 'ti' }, ic), h('b', {}, t), d ? h('span', {}, d) : null)));
}

export async function renderHome(view) {
  const s = await todaySession();
  const c = counts(), tp = byTopic(), st = streak();
  const dueN = s.due.length, newN = s.fresh.length;
  const quota = Math.max(s.quota, s.learnedToday);
  const allDone = !dueN && !newN;
  const title = allDone ? 'Xong bài hôm nay! 🎉' : (s.learnedToday ? 'Học tiếp nào!' : 'Sẵn sàng học hôm nay?');
  const sub = allDone ? 'Luyện thêm để nhớ lâu hơn.' : [newN ? `${newN} từ mới` : null, dueN ? `${dueN} từ cần ôn` : null].filter(Boolean).join(' · ');
  const subBtn = (href, label, n) => h('a', { class: 'btn', href, 'aria-disabled': n ? null : 'true' }, label);

  const hero = h('section', { class: 'hero' },
    h('div', { class: 'hero-top' }, ring(s.learnedToday, quota),
      h('div', {}, h('div', { class: 'eyebrow' }, `Ngày ${s.planDay}/300 · Mục tiêu ${s.goal} từ/ngày`), h('h2', {}, title), h('p', {}, sub))),
    h('a', { class: 'btn go', href: allDone ? '#/recall?src=mixed' : '#/learn' }, allDone ? '🧠 Luyện thêm' : (s.learnedToday || dueN ? '▶ Tiếp tục học' : '▶ Bắt đầu học')),
    h('div', { class: 'hero-sub' }, subBtn('#/learn?set=due', `🔁 Ôn tập · ${dueN}`, dueN), subBtn('#/learn?set=new', `✨ Từ mới · ${newN}`, newN)),
    s.reason ? h('div', { class: 'warnline' }, 'ℹ️ ', s.reason) : null);

  const minis = h('div', { class: 'minis' },
    h('a', { class: 'mini', href: '#/analytics' }, h('b', {}, `${st}🔥`), h('span', {}, 'ngày liên tiếp')),
    h('a', { class: 'mini', href: '#/analytics' }, h('b', {}, c.learned.toLocaleString('vi-VN')), h('span', {}, 'từ đã học')),
    h('a', { class: 'mini', href: '#/mymap' }, h('b', {}, c.mastered.toLocaleString('vi-VN')), h('span', {}, 'từ nhớ chắc')));

  const todayIds = [...s.fresh, ...s.due];
  const todayWords = await Vocab.words(todayIds.slice(0, 6));
  const dueSet = new Set(s.due);
  const words = todayWords.length ? h('div', { class: 'list' }, ...todayWords.map((w) => wordRow(w, h('span', { class: `tag ${dueSet.has(w.id) ? 'due' : 'new'}` }, dueSet.has(w.id) ? 'Ôn' : 'Mới'))))
    : h('div', { class: 'card small muted' }, 'Không còn từ nào trong danh sách hôm nay.');

  // Chủ đề đang học (hoặc chủ đề kế tiếp trong lộ trình)
  const nextTopic = s.fresh[0] ? Vocab.byId.get(s.fresh[0]).topic_id : null;
  let topics = Vocab.topics.topics.filter((t) => tp[t.id].learned > 0).sort((a, b) => (b.id === nextTopic) - (a.id === nextTopic) || tp[b.id].learned - tp[a.id].learned).slice(0, 3);
  if (!topics.length) topics = Vocab.topics.topics.filter((t) => !nextTopic || t.id === nextTopic).slice(0, 3);

  clear(view).append(hero, minis,
    h('div', { class: 'sec' }, h('h3', {}, 'Từ của hôm nay'), todayIds.length > 6 ? h('a', { href: '#/review' }, `Tất cả ${todayIds.length} →`) : h('a', { href: '#/session' }, 'Lộ trình →')),
    words,
    h('div', { class: 'sec' }, h('h3', {}, 'Chủ đề đang học'), h('a', { href: '#/topics' }, '30 chủ đề →')),
    h('div', { class: 'list' }, ...topics.map((t) => topicRow(t, tp))),
    h('div', { class: 'sec' }, h('h3', {}, 'Luyện thêm'), h('a', { href: '#/more' }, 'Tất cả →')),
    practiceTiles(),
    h('p', { class: 'tiny muted', style: { textAlign: 'center', marginTop: '18px' } }, Store.mode === 'server' ? 'Tiến độ lưu trên máy và đồng bộ với gia sư.' : 'Tiến độ lưu trên thiết bị này.'));
}
