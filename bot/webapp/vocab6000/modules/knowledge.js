import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { masteryFrom, STATES, STATE_VI, STATE_COLOR } from './engine.js';
import { h, clear } from './util.js';
import { modeTabs } from './reverse.js';

function stackBar(counts, total) {
  return h('div', { class: 'stack', title: STATES.slice(1).map((s) => `${STATE_VI[s]}: ${counts[s] || 0}`).join(' · ') },
    ...STATES.slice(1).map((s) => h('i', { style: { width: `${total ? (100 * (counts[s] || 0)) / total : 0}%`, background: STATE_COLOR[s] } })));
}

export async function renderKnowledge(view, params = {}, go) {
  const progress = Object.values(Store.state.progress);
  const m = masteryFrom(Store.state.events, progress);
  const lapses = Object.fromEntries(progress.map((p) => [p.word_id, p.lapses || 0]));
  const sem = Store.state.events.filter((e) => e.activity === 'semantic_pick' && e.correct).length;
  const contrastOk = new Set(Store.state.events.filter((e) => e.activity === 'contrast_choice' && e.correct).map((e) => e.word_id)).size;
  const total = { known: 0, learning: 0, forgotten: 0, productive: 0 };
  const forgotten = [], productive = [];
  for (const [id, s] of Object.entries(m)) {
    const lv = STATES.indexOf(s.state);
    if (lv >= 3) total.known++; else total.learning++;
    if (lv >= 4) { total.productive++; productive.push(id); }
    if ((lapses[id] || 0) >= 2 || (s.recall_n - s.recall_ok) >= 2) { total.forgotten++; forgotten.push(id); }
  }
  const legend = h('div', { class: 'row tiny' }, ...STATES.slice(1).map((s) => h('span', { class: 'row', style: { gap: '4px' } }, h('i', { style: { display: 'inline-block', width: '10px', height: '10px', borderRadius: '3px', background: STATE_COLOR[s] } }), STATE_VI[s])));
  const weakBranches = [];
  const tree = h('div', { class: 'km-tree' });
  for (const t of Vocab.topics.topics) {
    const ws = Vocab.index.filter((w) => w.topic_id === t.id);
    const counts = {};
    let any = 0;
    for (const w of ws) if (m[w.id]) { counts[m[w.id].state] = (counts[m[w.id].state] || 0) + 1; any++; }
    if (!any && params.all !== '1') continue;
    const det = h('details', { class: 'km-topic' });
    const sum = h('summary', {}, h('span', { class: 'grow' }, `${t.icon} ${t.name_vi}`), h('span', { class: 'tiny muted' }, `${any}/${ws.length}`), stackBar(counts, ws.length));
    det.append(sum);
    det.addEventListener('toggle', () => {
      if (!det.open || det.dataset.built) return;
      det.dataset.built = '1';
      for (const b of t.branches) {
        const bw = ws.filter((w) => w.branch_id === b.id);
        const bc = {};
        for (const w of bw) if (m[w.id]) bc[m[w.id].state] = (bc[m[w.id].state] || 0) + 1;
        const bd = h('details', { class: 'km-branch' }, h('summary', {}, h('span', { class: 'grow' }, b.name_vi), stackBar(bc, bw.length)),
          h('div', { class: 'row', style: { padding: '6px 0' } }, ...bw.map((w) => { const st = m[w.id]?.state || 'NEW'; return h('a', { class: 'chip', href: `#/word/${w.id}`, title: STATE_VI[st], style: { borderColor: STATE_COLOR[st], color: st === 'NEW' ? 'var(--muted)' : 'inherit', background: st === 'NEW' ? '' : `color-mix(in srgb, ${STATE_COLOR[st]} 22%, var(--panel))` } }, w.word); })),
          h('div', { class: 'row' }, h('a', { class: 'btn sm', href: `#/recall?src=branch:${b.id}` }, '🧠 Tự nhớ lại nhánh này'), h('a', { class: 'btn sm', href: `#/reverse?t=${t.id}` }, '🧩 Tái tạo')));
        det.append(bd);
      }
    });
    tree.append(det);
    for (const b of t.branches) {
      const bw = ws.filter((w) => w.branch_id === b.id && m[w.id]);
      if (bw.length >= 3) {
        const weak = bw.filter((w) => { const s = m[w.id]; const n = s.recall_n + s.recog_n; return n >= 2 && (s.recall_ok + s.recog_ok) / n < 0.6; }).length;
        if (weak / bw.length >= 0.4) weakBranches.push([b, weak, bw.length]);
      }
    }
  }
  const card = (title, value, desc, href) => h('a', { class: 'card stat', href, style: { textDecoration: 'none', color: 'inherit' } }, h('b', {}, value), h('span', {}, title), h('div', { class: 'tiny muted' }, desc));
  clear(view).append(modeTabs('mymap'),
    h('div', { class: 'card' }, h('h2', {}, '🧭 My Knowledge Map'), h('p', { class: 'small muted' }, 'Bản đồ cá nhân dựa trên kết quả làm bài thật (không tính việc chỉ xem từ). Mở từng chủ đề khi cần để tránh quá tải thông tin.'), legend),
    h('div', { class: 'grid g4', style: { marginTop: '12px' } }, card('Đã biết (tự nhớ lại được)', total.known, 'Mức “Tự nhớ lại” trở lên', '#/recall?src=mixed'), card('Đang học', total.learning, 'Đã gặp hoặc mới nhận biết', '#/recall?src=today'),
      card('Hay quên', total.forgotten, 'Quên ≥2 lần hoặc nhớ sai ≥2 lần', `#/recall?src=ids:${forgotten.slice(0, 40).join(',')}`), card('Dùng được chủ động', total.productive, 'Đã dùng đúng trong câu/hội thoại', '#/examples')),
    h('div', { class: 'grid g2', style: { marginTop: '12px' } },
      h('div', { class: 'card' }, h('h3', {}, 'Nhóm từ còn yếu'), weakBranches.length ? h('div', { class: 'list' }, ...weakBranches.slice(0, 8).map(([b, k, n]) => h('a', { class: 'item', href: `#/recall?src=branch:${b.id}` }, h('span', { class: 'grow' }, b.name_vi), h('span', { class: 'chip' }, `${k}/${n} từ yếu`)))) : h('p', { class: 'muted small' }, 'Chưa có nhóm nào yếu rõ rệt (cần ít nhất 3 từ đã luyện trong nhánh).')),
      h('div', { class: 'card' }, h('h3', {}, 'Quan hệ ngữ nghĩa đã hiểu'), h('p', {}, `${sem} câu hỏi quan hệ ngữ nghĩa trả lời đúng · ${contrastOk} từ đã làm đúng bài đối chiếu.`), h('div', { class: 'row' }, h('a', { class: 'btn sm', href: '#/semantic' }, '🕸️ Mạng ngữ nghĩa'), h('a', { class: 'btn sm', href: '#/contrast' }, '⚖️ Cặp từ dễ nhầm')))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('div', { class: 'row between' }, h('h3', {}, 'Theo chủ đề'), h('a', { class: 'btn sm', href: params.all === '1' ? '#/mymap' : '#/mymap?all=1' }, params.all === '1' ? 'Chỉ chủ đề đã học' : 'Hiện cả chủ đề chưa học')),
      tree.childNodes.length ? tree : h('p', { class: 'muted' }, 'Bạn chưa luyện từ nào. Bắt đầu từ “Hôm nay”.')));
}
