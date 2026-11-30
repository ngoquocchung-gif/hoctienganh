import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, toast, norm } from './util.js';

export function modeTabs(active) {
  const modes = [['mindmap', '🗺️ Khám phá'], ['reverse', '🧩 Tái tạo'], ['semantic', '🕸️ Mạng ngữ nghĩa'], ['palace', '🏛️ Memory Palace'], ['mymap', '🧭 Bản đồ của tôi']];
  return h('div', { class: 'tabs mode-tabs' }, ...modes.map(([k, l]) => h('button', { class: active === k ? 'on' : '', onclick: () => { location.hash = `#/${k}`; } }, l)));
}

const clean = (s) => norm(s).replace(/[^a-z0-9' -]/g, '').trim();
const MAX_SLOTS = 6;

function weakBranches() { try { return JSON.parse(localStorage.getItem('v6_weak_branches') || '{}'); } catch { return {}; } }
function saveWeak(map) { try { localStorage.setItem('v6_weak_branches', JSON.stringify(map)); } catch {} }

export async function renderReverse(view, params = {}, go) {
  const learnedIds = new Set(Object.values(Store.state.progress).filter((r) => r.reviews).map((r) => r.word_id));
  const topicScores = Vocab.topics.topics.map((t) => [t.id, Vocab.index.filter((w) => w.topic_id === t.id && learnedIds.has(w.id)).length]);
  const best = topicScores.sort((a, b) => b[1] - a[1])[0];
  const tid = params.t && Vocab.topic(params.t) ? params.t : best[0];
  const topic = Vocab.topic(tid);
  const scope = params.scope || (Vocab.index.some((w) => w.topic_id === tid && learnedIds.has(w.id)) ? 'learned' : 'all');
  const hide = params.hide || 'all';
  const hint = params.hint || 'letter';
  const input = params.input || 'drag';
  const nav = (p) => go(`#/reverse?${new URLSearchParams({ t: tid, scope, hide, hint, input, ...p })}`);
  const sel = (label, key, cur, opts) => h('label', { class: 'small row' }, label, h('select', { onchange: (e) => nav({ [key]: e.target.value }) }, ...opts.map(([v, l]) => h('option', { value: v, selected: v === cur }, l))));
  const branches = topic.branches.map((b) => {
    let ws = Vocab.index.filter((w) => w.branch_id === b.id && (scope === 'all' || learnedIds.has(w.id)));
    ws = ws.slice(0, MAX_SLOTS);
    const hidden = hide === 'all' ? ws : ws.filter((_, i) => i % 2 === 0);
    return { b, ws, hidden: new Set(hidden.map((w) => w.id)) };
  }).filter((x) => x.ws.length || input === 'drag');
  const weak = weakBranches();
  clear(view).append(modeTabs('reverse'),
    h('div', { class: 'card' }, h('h2', {}, '🧩 Reverse Mindmap – tự tái tạo sơ đồ từ trí nhớ'),
      h('p', { class: 'small muted' }, 'Các từ trong nhánh bị ẩn. Hãy đặt lại từng từ vào đúng nhánh (kéo thả hoặc chạm chọn rồi chạm nhánh), hoặc tự gõ từ. Kết quả được ghi vào lịch ôn và lưu lại các nhánh chưa nhớ.'),
      h('div', { class: 'row' }, sel('Chủ đề', 't', tid, Vocab.topics.topics.map((t) => [t.id, `${t.icon} ${t.name_vi}`])), sel('Phạm vi', 'scope', scope, [['learned', 'Từ đã học'], ['all', 'Tất cả (6 từ/nhánh)']]),
        sel('Ẩn', 'hide', hide, [['all', 'Toàn bộ từ'], ['half', 'Một phần']]), sel('Gợi ý', 'hint', hint, [['letter', 'Chữ cái đầu'], ['vi', 'Nghĩa tiếng Việt'], ['image', 'Hình ảnh'], ['audio', 'Âm thanh'], ['none', 'Không gợi ý']]),
        sel('Cách làm', 'input', input, [['drag', 'Kéo thả'], ['type', 'Tự gõ']]))));
  if (!branches.some((x) => x.ws.length)) { view.append(h('div', { class: 'card' }, h('p', {}, 'Bạn chưa học từ nào của chủ đề này.'), h('button', { class: 'btn', onclick: () => nav({ scope: 'all' }) }, 'Dùng tất cả từ của chủ đề'))); return; }
  const visuals = (await Vocab.smart('visuals')).items;
  const placed = new Map();
  let selected = null;
  const root = h('div', { class: 'rev-root card' }, `${topic.icon} ${topic.name_en}`, h('div', { class: 'small muted' }, topic.name_vi));
  const grid = h('div', { class: 'rev-grid' });
  const hintFor = (w) => hint === 'letter' ? `${w.word[0]}${'·'.repeat(Math.max(0, w.word.length - 1))}` : hint === 'vi' ? w.meaning_vi : hint === 'image' ? (visuals[w.id]?.emoji || w.meaning_vi) : hint === 'audio' ? '🔊' : '?';
  const slotEls = new Map();
  for (const x of branches) {
    const box = h('div', { class: `rev-branch card ${weak[x.b.id] ? 'weakb' : ''}`, 'data-b': x.b.id });
    box.append(h('div', { class: 'row between' }, h('b', {}, x.b.name_en || x.b.name_vi), weak[x.b.id] ? h('span', { class: 'chip warn' }, 'Nhánh hay quên') : null), h('div', { class: 'tiny muted' }, x.b.name_vi));
    const slots = h('div', { class: 'rev-slots' });
    if (!x.ws.length) slots.append(h('span', { class: 'tiny muted' }, 'Thả từ vào đây nếu thuộc nhánh này'));
    for (const w of x.ws) {
      if (!x.hidden.has(w.id)) { slots.append(h('span', { class: 'chip', style: { opacity: 0.8 } }, w.word)); continue; }
      if (input === 'type') {
        const inp = h('input', { type: 'text', placeholder: hintFor(w), 'data-w': w.id, style: { width: '130px' }, autocomplete: 'off', autocapitalize: 'off' });
        const btn = hint === 'audio' ? h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word) }, '🔊') : null;
        slots.append(h('span', { class: 'row', style: { gap: '4px' } }, inp, btn));
        slotEls.set(w.id, inp);
      } else {
        const slot = h('span', { class: 'rev-slot', title: hint === 'audio' ? 'Nhấn để nghe' : '', onclick: () => { if (hint === 'audio') Pron.speak(w.word); } }, hintFor(w));
        slots.append(slot); slotEls.set(w.id, slot);
      }
    }
    box.append(slots);
    if (input === 'drag') {
      box.addEventListener('dragover', (e) => { e.preventDefault(); box.classList.add('over'); });
      box.addEventListener('dragleave', () => box.classList.remove('over'));
      box.addEventListener('drop', (e) => { e.preventDefault(); box.classList.remove('over'); drop(e.dataTransfer.getData('text/plain'), x.b.id); });
      box.addEventListener('click', () => { if (selected) { drop(selected, x.b.id); selected = null; } });
    }
    grid.append(box);
  }
  const bank = h('div', { class: 'rev-bank row' });
  const allHidden = branches.flatMap((x) => x.ws.filter((w) => x.hidden.has(w.id)));
  const chipFor = new Map();
  if (input === 'drag') for (const w of shuffle(allHidden)) {
    const c = h('span', { class: 'chip rev-chip', draggable: 'true', onclick: (e) => { e.stopPropagation(); selected = w.id; bank.querySelectorAll('.rev-chip').forEach((el) => el.classList.toggle('sel', el === c)); } }, w.word);
    c.addEventListener('dragstart', (e) => e.dataTransfer.setData('text/plain', w.id));
    chipFor.set(w.id, c); bank.append(c);
  }
  function drop(wid, bid) {
    if (!wid) return;
    placed.set(wid, bid);
    const c = chipFor.get(wid);
    const target = grid.querySelector(`[data-b="${bid}"] .rev-slots`);
    if (c && target) { c.classList.remove('sel'); target.append(c); }
  }
  const t0 = performance.now();
  const result = h('div');
  const check = async () => {
    const items = [];
    const perBranch = new Map();
    if (input === 'drag') {
      for (const x of branches) for (const w of x.ws) if (x.hidden.has(w.id)) {
        const ok = placed.get(w.id) === x.b.id;
        items.push({ word_id: w.id, activity: 'reverse_map', correct: ok, answer: placed.has(w.id) ? Vocab.branch(placed.get(w.id))?.name_vi : '', expected: x.b.name_vi });
        const pb = perBranch.get(x.b.id) || { ok: 0, n: 0 }; pb.n++; if (ok) pb.ok++; perBranch.set(x.b.id, pb);
        const c = chipFor.get(w.id); if (c) c.style.background = ok ? 'var(--ok)' : 'var(--bad)', c.style.color = '#fff';
      }
    } else {
      for (const x of branches) {
        const want = new Map(x.ws.filter((w) => x.hidden.has(w.id)).map((w) => [clean(w.word), w]));
        const used = new Set();
        const pb = { ok: 0, n: want.size };
        for (const w of x.ws) if (x.hidden.has(w.id)) {
          const inp = slotEls.get(w.id); const v = clean(inp.value);
          const hit = want.get(v);
          const ok = !!hit && !used.has(hit.id);
          if (ok) { used.add(hit.id); pb.ok++; }
          inp.style.borderColor = ok ? 'var(--ok)' : 'var(--bad)';
          if (!ok) inp.title = `Đúng: ${w.word}`;
        }
        for (const w of want.values()) items.push({ word_id: w.id, activity: 'reverse_map', correct: used.has(w.id), answer: '', expected: w.word });
        perBranch.set(x.b.id, pb);
      }
    }
    const rt = performance.now() - t0;
    items.forEach((it) => { it.rt_ms = Math.round(rt / Math.max(1, items.length)); });
    await Store.attempt(items);
    const ok = items.filter((x) => x.correct).length;
    const wk = weakBranches();
    for (const [bid, pb] of perBranch) { if (pb.n && pb.ok / pb.n < 0.6) wk[bid] = { at: Date.now(), ok: pb.ok, n: pb.n }; else delete wk[bid]; }
    saveWeak(wk);
    clear(result).append(h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, `Kết quả: ${ok}/${items.length} từ đúng nhánh`),
      ...branches.filter((x) => x.ws.length).map((x) => { const pb = perBranch.get(x.b.id) || { ok: 0, n: 0 }; return h('div', { class: 'small', style: { margin: '6px 0' } }, h('b', {}, `${x.b.name_vi} (${pb.ok}/${pb.n}): `), x.ws.filter((w) => x.hidden.has(w.id)).map((w) => `${w.word} – ${w.meaning_vi}`).join(' · ')); }),
      h('p', { class: 'small muted' }, 'Nhánh đạt dưới 60% được đánh dấu “hay quên” và sẽ hiện viền cam lần sau.'),
      h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => nav({ r: Date.now() }) }, 'Làm lại'), h('a', { class: 'btn', href: `#/mindmap?focus=${tid}` }, 'Xem lại mindmap'))));
  };
  view.append(h('div', { class: 'rev-wrap' }, root, grid), input === 'drag' ? h('div', { class: 'card', style: { marginTop: '10px' } }, h('div', { class: 'small muted' }, 'Ngân hàng từ:'), bank) : null,
    h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn pri', onclick: check }, 'Chấm điểm')), result);
  if (!Object.keys(weak).length) return;
  const wl = Object.keys(weak).map((b) => Vocab.branch(b)).filter(Boolean);
  if (wl.length) view.append(h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Nhánh chưa nhớ đã lưu'), h('div', { class: 'row' }, ...wl.map((b) => h('a', { class: 'chip', href: `#/reverse?t=${b.id.split('-')[0]}` }, b.name_vi)))));
}
