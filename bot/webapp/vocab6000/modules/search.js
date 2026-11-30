import { Vocab } from './vocabulary.js';
import { h, norm, clear, cefrChip } from './util.js';

let normIndex = null;
function build() {
  normIndex = Vocab.index.map((w) => ({ w, en: norm(w.word), vi: norm(w.meaning_vi) }));
  return normIndex;
}

export function search(q, limit = 30) {
  const n = norm(q);
  if (!n) return [];
  const idx = normIndex || build();
  const exact = [], starts = [], contains = [], vi = [];
  for (const it of idx) {
    if (it.en === n) exact.push(it.w);
    else if (it.en.startsWith(n)) starts.push(it.w);
    else if (it.en.includes(n)) contains.push(it.w);
    else if (it.vi.includes(n)) vi.push(it.w);
  }
  starts.sort((a, b) => a.word.length - b.word.length);
  const topics = Vocab.topics.topics.filter((t) => norm(t.name_en).includes(n) || norm(t.name_vi).includes(n));
  const branches = Vocab.topics.topics.flatMap((t) => t.branches).filter((b) => norm(b.name_en).includes(n) || norm(b.name_vi).includes(n));
  return { words: [...exact, ...starts, ...contains, ...vi].slice(0, limit), topics: topics.slice(0, 5), branches: branches.slice(0, 5) };
}

export function mountSearch(input, box, go) {
  let sel = -1, items = [];
  const close = () => { box.hidden = true; sel = -1; };
  const render = () => {
    const r = search(input.value, 20);
    clear(box);
    items = [];
    if (!input.value.trim()) { close(); return; }
    for (const t of r.topics || []) items.push({ label: [h('span', {}, t.icon), h('b', {}, t.name_vi), h('span', { class: 'muted small' }, t.name_en)], href: `#/topic/${t.id}` });
    for (const b of r.branches || []) items.push({ label: [h('span', {}, '🌿'), h('b', {}, b.name_vi), h('span', { class: 'muted small' }, `${b.name_en} · ${b.count} từ`)], href: `#/mindmap?focus=${b.id}` });
    for (const w of r.words || []) items.push({ label: [cefrChip(w.cefr), h('b', {}, w.word), h('span', { class: 'muted small' }, w.meaning_vi)], href: `#/word/${w.id}` });
    if (!items.length) box.append(h('div', { class: 'muted small', style: { padding: '10px 12px' } }, 'Không tìm thấy kết quả.'));
    items.forEach((it, i) => box.append(h('button', { class: i === sel ? 'sel' : '', onmousedown: (e) => { e.preventDefault(); go(it.href); input.value = ''; close(); } }, it.label)));
    box.hidden = false;
  };
  input.addEventListener('input', () => { sel = -1; render(); });
  input.addEventListener('keydown', (e) => {
    if (box.hidden) return;
    if (e.key === 'ArrowDown') { sel = Math.min(items.length - 1, sel + 1); render(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); render(); e.preventDefault(); }
    else if (e.key === 'Enter') { const it = items[sel >= 0 ? sel : 0]; if (it) { go(it.href); input.value = ''; close(); } }
    else if (e.key === 'Escape') close();
  });
  input.addEventListener('blur', () => setTimeout(close, 150));
}
