import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { ERROR_CATEGORIES } from './engine.js';
import { h, clear, norm, fmtWhen, toast } from './util.js';
import { runExercises } from './contrast.js';

const STATUS_VI = { new: 'Mới', practicing: 'Đang luyện', improving: 'Đang tiến bộ', resolved: 'Đã sửa' };
const STATUS_COLOR = { new: 'var(--bad)', practicing: 'var(--warn)', improving: 'var(--A2)', resolved: 'var(--ok)' };
const clean = (s) => norm(s).replace(/[^a-z0-9' ]/g, '').trim();

function causeOf(e) {
  if (e.cause_vi) return e.cause_vi;
  if ((e.count || 0) < 3) return null;
  return `Lặp lại ${e.count} lần với cùng một mục. Nên ôn lại bằng bài tự nhớ lại.`;
}

export async function renderErrors(view, params = {}, go) {
  const all = Object.values(Store.state.errors);
  const now = Date.now() / 1000;
  const cat = params.c || '';
  const showResolved = params.r === '1';
  const list = all.filter((e) => (!cat || e.category === cat) && (showResolved || e.status !== 'resolved')).sort((a, b) => (a.next_review || 0) - (b.next_review || 0));
  const due = all.filter((e) => e.status !== 'resolved' && (e.next_review || 0) <= now);
  const counts = {};
  for (const e of all) if (e.status !== 'resolved') counts[e.category] = (counts[e.category] || 0) + 1;
  const card = (e) => {
    const w = e.word_id ? Vocab.byId.get(e.word_id) : null;
    const cause = causeOf(e);
    return h('div', { class: 'card' }, h('div', { class: 'row between' }, h('span', { class: 'chip' }, ERROR_CATEGORIES[e.category] || e.category), h('span', { class: 'chip', style: { background: STATUS_COLOR[e.status], color: '#fff' } }, STATUS_VI[e.status] || e.status)),
      h('div', { class: 'tiny muted' }, `Mã lỗi ${e.id} · gặp ${e.count} lần · ôn lại: ${fmtWhen(e.next_review)}`),
      h('div', { style: { margin: '6px 0' } }, e.wrong ? h('s', { style: { color: 'var(--bad)' } }, e.wrong) : h('span', { class: 'muted' }, '(không trả lời)'), ' → ', h('b', { style: { color: 'var(--ok)' } }, e.correct), w ? h('span', { class: 'muted small' }, ` · ${w.meaning_vi}`) : null),
      e.explanation_vi ? h('p', { class: 'small' }, e.explanation_vi) : null,
      cause ? h('p', { class: 'small', style: { background: 'var(--panel2)', padding: '6px 8px', borderRadius: '8px' } }, `🔎 Nguyên nhân có thể: ${cause}`) : h('p', { class: 'tiny muted' }, 'Nguyên nhân chỉ được phân tích khi lỗi lặp lại từ 3 lần trở lên.'),
      h('div', { class: 'tiny muted' }, `Đã sửa đúng ${(e.fix_days || []).length}/3 ngày khác nhau`),
      e.status !== 'resolved' ? h('button', { class: 'btn sm pri', style: { marginTop: '6px' }, onclick: () => practice(view, [e], go) }, '🛠 Luyện sửa lỗi này') : null);
  };
  clear(view).append(h('div', { class: 'card' }, h('h2', {}, '🧯 Error Intelligence – bản đồ lỗi cá nhân'),
    h('p', { class: 'small muted' }, 'Lỗi được ghi lại từ bài làm thật (chọn sai, viết sai, nghe sai, phát âm chưa khớp, lỗi trong câu do AI phát hiện). Mỗi lỗi có lịch ôn riêng và được coi là “đã sửa” khi bạn làm đúng ở 3 ngày khác nhau.'),
    h('div', { class: 'row' }, h('button', { class: 'btn pri', disabled: !due.length, onclick: () => practice(view, due.slice(0, 15), go) }, `▶ Luyện ${due.length} lỗi đến hạn`),
      h('a', { class: 'btn sm', href: showResolved ? `#/errors?c=${cat}` : `#/errors?c=${cat}&r=1` }, showResolved ? 'Ẩn lỗi đã sửa' : 'Hiện cả lỗi đã sửa')),
    h('div', { class: 'tabs', style: { marginTop: '10px' } }, h('button', { class: cat ? '' : 'on', onclick: () => go('#/errors') }, `Tất cả (${Object.values(counts).reduce((a, b) => a + b, 0)})`),
      ...Object.entries(ERROR_CATEGORIES).map(([k, l]) => h('button', { class: cat === k ? 'on' : '', onclick: () => go(`#/errors?c=${k}`) }, `${l} (${counts[k] || 0})`)))),
    list.length ? h('div', { class: 'grid g2', style: { marginTop: '12px' } }, ...list.slice(0, 60).map(card)) : h('div', { class: 'card', style: { marginTop: '12px' } }, h('p', { class: 'muted' }, 'Chưa có lỗi nào trong nhóm này. 🎉')));
}

async function practice(view, items, go) {
  const box = h('div', { class: 'card' });
  clear(view).append(h('div', { class: 'row' }, h('a', { class: 'btn sm', href: '#/errors' }, '← Bản đồ lỗi')), box);
  const { lessons } = await Vocab.smart('contrast');
  let i = 0, ok = 0;
  const next = async () => {
    if (i >= items.length) { clear(box).append(h('h3', {}, `Hoàn thành: ${ok}/${items.length} lỗi sửa đúng`), h('a', { class: 'btn pri', href: '#/errors' }, 'Xem bản đồ lỗi')); return; }
    const e = items[i];
    const w = e.word_id ? await Vocab.word(e.word_id) : null;
    const done = async (good) => { if (good) ok++; await Store.fixError(e.id, good); };
    const out = h('div');
    const nextBtn = () => h('button', { class: 'btn pri', style: { marginTop: '8px' }, onclick: () => { i++; next(); } }, 'Tiếp →');
    clear(box).append(h('div', { class: 'tiny muted' }, `Lỗi ${i + 1}/${items.length} · ${ERROR_CATEGORIES[e.category]}`), out);
    const ex = (e.exercise && e.exercise.type) || ({ confusion: 'contrast', listening: 'dictation', pronunciation: 'pron_say', vocabulary: 'type_word' }[e.category] || 'rewrite');
    if (ex === 'contrast' && w) {
      const l = lessons.find((x) => x.word_ids.includes(w.id));
      if (l) {
        const its = l.exercises.filter((x) => x.word === w.word).slice(0, 2);
        const sub = h('div');
        out.append(h('p', {}, `Phân biệt: ${l.title}`), sub);
        let k = 0, good = 0;
        const step = () => {
          if (k >= its.length) { done(good === its.length).then(() => out.append(h('p', {}, good === its.length ? '✅ Đã sửa đúng' : '❌ Chưa đúng hết – lỗi sẽ quay lại sau'), nextBtn())); return; }
          const x = its[k];
          clear(sub).append(h('p', { style: { fontSize: '18px' } }, x.sentence), h('div', { class: 'row' }, ...x.options.map((o) => h('button', { class: 'btn', onclick: () => { if (o.toLowerCase() === x.word.toLowerCase()) good++; else toast(`Đáp án: ${x.answer}. ${x.explain_vi}`, 4000); k++; step(); } }, o))));
        };
        step();
        return;
      }
    }
    if (ex === 'pron_say' && w) {
      out.append(h('p', {}, `Phát âm lại: `, h('b', {}, w.word), ` ${w.ipa_uk || w.ipa_us || ''} `, h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word) }, '🔊')),
        h('a', { class: 'btn', href: `#/pronlab?tab=say&w=${w.id}` }, '🎙️ Mở Pronunciation Lab'),
        h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'small' }, 'Sau khi luyện:'), h('button', { class: 'btn sm ok', onclick: async () => { await done(true); i++; next(); } }, 'Đã phát âm đúng'), h('button', { class: 'btn sm', onclick: () => { i++; next(); } }, 'Bỏ qua')));
      return;
    }
    const target = w ? w.word : e.correct;
    const inp = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', style: { width: '100%', fontSize: '18px' } });
    const check = async () => {
      if (!inp.value.trim()) return;
      const good = clean(inp.value) === clean(target);
      await done(good);
      out.append(h('div', { class: `card fbk ${good ? 'good' : 'bad'}`, style: { marginTop: '8px' } }, good ? '✅ Chính xác' : `❌ Đúng là: ${target}`, e.explanation_vi ? h('div', { class: 'small' }, e.explanation_vi) : null), nextBtn());
      inp.disabled = true;
    };
    inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') check(); });
    if (ex === 'dictation' && w) { out.append(h('p', {}, 'Nghe và viết lại từ:'), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => Pron.speak(w.word) }, '🔊'), h('button', { class: 'btn', onclick: () => Pron.speak(w.word, { rate: 0.75 }) }, '🐢'))); setTimeout(() => Pron.speak(w.word), 200); }
    else if (ex === 'rewrite') out.append(h('p', {}, 'Viết lại câu cho đúng:'), h('p', { style: { fontSize: '18px' } }, h('s', {}, e.wrong)));
    else out.append(h('p', {}, 'Gõ từ tiếng Anh có nghĩa:'), h('p', { style: { fontSize: '20px' } }, w ? w.meaning_vi : e.correct));
    out.append(h('div', { class: 'row' }, inp, h('button', { class: 'btn pri', onclick: check }, 'Kiểm tra')));
    inp.focus();
  };
  next();
}
