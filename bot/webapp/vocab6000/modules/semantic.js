import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, sample, cefrChip, toast } from './util.js';
import { modeTabs } from './reverse.js';

export const REL_COLOR = { synonym: '#16a34a', antonym: '#dc2626', family: '#4f46e5', collocation: '#0891b2', phrasal: '#9333ea', expression: '#c026d3', confusable: '#d97706', context: '#64748b' };
const NS = 'http://www.w3.org/2000/svg';
const svgEl = (tag, attrs = {}, text) => { const el = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); if (text !== undefined) el.textContent = text; return el; };

export async function renderSemantic(view, params = {}, go) {
  const rel = await Vocab.smart('relations');
  const center = params.w && Vocab.byId.has(params.w) ? params.w : (Object.keys(rel.rel).find((id) => Store.rec(id)?.reviews && rel.rel[id].length >= 4) || 'V08015');
  const active = new Set((params.types || Object.keys(rel.types).join(',')).split(','));
  const w = await Vocab.word(center);
  const edges = (rel.rel[center] || []).map(([type, target, ev]) => ({ type, target, evidence: ev === undefined ? null : rel.evidence[ev] })).filter((e) => active.has(e.type));
  const nav = (p) => go(`#/semantic?${new URLSearchParams({ w: center, types: [...active].join(','), ...p })}`);
  const legend = h('div', { class: 'row' }, ...Object.entries(rel.types).map(([k, t]) => h('button', { class: `chip ${active.has(k) ? '' : 'off'}`, style: { borderColor: REL_COLOR[k], color: active.has(k) ? REL_COLOR[k] : '' },
    onclick: () => { const s = new Set(active); if (s.has(k)) s.delete(k); else s.add(k); nav({ types: [...s].join(',') || k }); } }, `● ${t.vi}`)));
  const searchInp = h('input', { type: 'search', placeholder: 'Đổi từ trung tâm…', style: { minWidth: '180px' } });
  searchInp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const q = searchInp.value.trim().toLowerCase(); const hit = Vocab.index.find((x) => x.word.toLowerCase() === q) || Vocab.index.find((x) => x.word.toLowerCase().startsWith(q)); if (hit) nav({ w: hit.id }); else toast('Không tìm thấy từ'); } });
  const W = 720, H = 460, cx = W / 2, cy = H / 2;
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'sem-svg', role: 'img', 'aria-label': `Mạng ngữ nghĩa của ${w.word}` });
  const info = h('div', { class: 'small muted' }, 'Chọn một liên kết để xem căn cứ.');
  const list = edges.slice(0, 24);
  list.forEach((e, i) => {
    const a = (2 * Math.PI * i) / Math.max(1, list.length) - Math.PI / 2;
    const rr = list.length > 12 ? (i % 2 ? 190 : 140) : 170;
    const x = cx + rr * Math.cos(a) * 1.5, y = cy + rr * Math.sin(a);
    const t = Vocab.byId.get(e.target);
    const line = svgEl('line', { x1: cx, y1: cy, x2: x, y2: y, stroke: REL_COLOR[e.type], 'stroke-width': 2, 'stroke-dasharray': e.type === 'context' ? '4 4' : '' });
    const g = svgEl('g', { class: 'sem-node', tabindex: 0, transform: `translate(${x},${y})` });
    const label = t.word.length > 18 ? t.word.slice(0, 17) + '…' : t.word;
    g.append(svgEl('rect', { x: -label.length * 3.8 - 10, y: -14, width: label.length * 7.6 + 20, height: 28, rx: 14, fill: 'var(--panel)', stroke: REL_COLOR[e.type], 'stroke-width': 2 }), svgEl('text', { 'text-anchor': 'middle', y: 5 }, label));
    g.addEventListener('click', () => {
      clear(info).append(h('b', { style: { color: REL_COLOR[e.type] } }, rel.types[e.type].vi), ` · ${t.word} – ${t.meaning_vi} `,
        h('button', { class: 'btn sm', onclick: () => Pron.speak(t.word) }, '🔊'), ' ', h('button', { class: 'btn sm', onclick: () => nav({ w: t.id }) }, 'Đặt làm trung tâm'), ' ', h('a', { class: 'btn sm', href: `#/word/${t.id}` }, 'Chi tiết'),
        h('div', { class: 'tiny' }, `Căn cứ: ${rel.types[e.type].basis}${e.evidence ? ` — “${e.evidence.startsWith('lesson:') ? 'bài đối chiếu ' + e.evidence.slice(7) : e.evidence}”` : ''}`),
        e.evidence && e.evidence.startsWith('lesson:') ? h('a', { class: 'btn sm', href: `#/contrast?l=${e.evidence.slice(7)}` }, 'Mở bài đối chiếu') : null);
    });
    svg.append(line, g);
  });
  const c = svgEl('g', { transform: `translate(${cx},${cy})` });
  c.append(svgEl('circle', { r: 44, fill: 'var(--brand)' }), svgEl('text', { 'text-anchor': 'middle', y: 5, fill: '#fff', 'font-weight': 700 }, w.word.length > 14 ? w.word.slice(0, 13) + '…' : w.word));
  svg.append(c);
  const counts = {};
  for (const [k] of rel.rel[center] || []) counts[k] = (counts[k] || 0) + 1;
  clear(view).append(modeTabs('semantic'),
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, '🕸️ Semantic Network'), searchInp),
      h('div', { class: 'row' }, h('b', { style: { fontSize: '20px' } }, w.word), h('span', { class: 'muted' }, w.meaning_vi), cefrChip(w.cefr), h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word) }, '🔊')),
      h('p', { class: 'tiny muted' }, 'Mỗi liên kết có loại quan hệ và căn cứ rõ ràng (WordNet, họ từ, cụm từ trong bộ 6000 từ, bài đối chiếu, câu ví dụ). Không hiển thị liên kết không có cơ sở.'), legend),
    list.length ? h('div', { class: 'card sem-wrap', style: { marginTop: '10px' } }, svg, info) : h('div', { class: 'card', style: { marginTop: '10px' } }, h('p', {}, 'Từ này chưa có liên kết ngữ nghĩa đã kiểm chứng trong các loại đang chọn.')),
    h('div', { class: 'card', style: { marginTop: '10px' } }, h('h3', {}, 'Số liên kết theo loại'), h('div', { class: 'row' }, ...Object.entries(counts).map(([k, n]) => h('span', { class: 'chip', style: { color: REL_COLOR[k] } }, `${rel.types[k].vi}: ${n}`))),
      (rel.rel[center] || []).length ? h('button', { class: 'btn pri', style: { marginTop: '8px' }, onclick: () => relationQuiz(view, center, rel) }, '🎯 Luyện quan hệ của từ này') : null));
}

async function relationQuiz(view, center, rel) {
  const w = Vocab.byId.get(center);
  const edges = (rel.rel[center] || []).filter((e) => ['synonym', 'antonym', 'family', 'confusable', 'collocation', 'phrasal'].includes(e[0]));
  const qs = sample(edges, Math.min(5, edges.length)).map(([type, target]) => {
    const others = sample(Vocab.index.filter((x) => x.id !== target && x.id !== center && !(rel.rel[center] || []).some((e) => e[1] === x.id && e[0] === type)), 3);
    return { type, target, opts: shuffle([Vocab.byId.get(target), ...others]) };
  });
  const box = h('div', { class: 'card', style: { marginTop: '10px' } });
  view.append(box);
  let i = 0, ok = 0;
  const show = () => {
    if (i >= qs.length) { clear(box).append(h('h3', {}, `Kết quả: ${ok}/${qs.length}`)); return; }
    const q = qs[i];
    const t0 = performance.now();
    clear(box).append(h('p', {}, `Từ nào có quan hệ “${rel.types[q.type].vi}” với “${w.word}”?`),
      ...q.opts.map((o) => h('button', { class: 'opt', onclick: async (e) => {
        const good = o.id === q.target; if (good) ok++;
        e.currentTarget.classList.add(good ? 'right' : 'wrong');
        await Store.attempt([{ word_id: q.target, activity: 'semantic_pick', correct: good, rt_ms: performance.now() - t0, answer: o.word, expected: Vocab.byId.get(q.target).word }]);
        setTimeout(() => { i++; show(); }, 600);
      } }, `${o.word} – ${o.meaning_vi}`)));
  };
  show();
}
