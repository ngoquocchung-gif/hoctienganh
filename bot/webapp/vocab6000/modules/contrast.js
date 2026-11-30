import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, toast } from './util.js';
import { recognize, matchRatio } from './audio.js';

export async function renderContrast(view, params = {}, go) {
  const { lessons } = await Vocab.smart('contrast');
  if (params.l === 'mixed') {
    const items = shuffle(lessons.flatMap((x) => x.exercises.map((e) => ({ ...e, title: x.title })))).slice(0, 12);
    const box = h('div');
    clear(view).append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, '🔀 Luyện xen kẽ các cặp dễ nhầm'), h('a', { class: 'btn sm', href: '#/contrast' }, '← Danh sách')),
      h('p', { class: 'small muted' }, 'Các câu được trộn từ nhiều bài đối chiếu (interleaving) để bạn phải tự phân biệt thay vì đoán theo bài đang học.'), box));
    runExercises(box, items);
    return;
  }
  const l = lessons.find((x) => x.id === params.l);
  if (!l) {
    const errs = Object.values(Store.state.errors).filter((e) => e.category === 'confusion' && e.status !== 'resolved').map((e) => e.word_id);
    const flagged = new Set(lessons.filter((x) => x.word_ids.some((w) => errs.includes(w))).map((x) => x.id));
    clear(view).append(h('div', { class: 'card' }, h('h2', {}, '⚖️ Contrast Learning – cặp từ dễ nhầm'),
      h('p', { class: 'small muted' }, 'Mỗi bài có khác biệt nghĩa, ngữ pháp, ngữ cảnh, câu đối chiếu, bài chọn từ và bài nói. Bài có dấu ⚠️ là cặp bạn đã từng nhầm.'),
      h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/contrast?l=mixed' }, '🔀 Luyện xen kẽ nhiều cặp'))),
    h('div', { class: 'grid g3', style: { marginTop: '12px' } }, ...lessons.map((x) => {
      const done = new Set(Store.state.events.filter((e) => e.activity === 'contrast_choice' && e.correct && x.word_ids.includes(e.word_id)).map((e) => e.word_id)).size;
      return h('a', { class: 'card', href: `#/contrast?l=${x.id}`, style: { textDecoration: 'none', color: 'inherit' } }, h('b', {}, `${flagged.has(x.id) ? '⚠️ ' : ''}${x.title}`), h('div', { class: 'tiny muted' }, `${x.exercises.length} bài tập · đã đúng ${done}/${x.word_ids.length} từ`));
    })));
    return;
  }
  return lessonView(view, l, lessons, go);
}

async function lessonView(view, l, lessons, go) {
  const ex = (e) => h('div', { class: 'item' }, h('span', { class: 'chip' }, e.word), h('span', { class: 'grow' }, e.en, h('div', { class: 'tiny muted' }, e.vi)), h('button', { class: 'btn sm', onclick: () => Pron.speak(e.en) }, '🔊'));
  const practice = h('div');
  clear(view).append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, `⚖️ ${l.title}`), h('a', { class: 'btn sm', href: '#/contrast' }, '← Danh sách')),
    h('h3', {}, '1. Khác biệt về nghĩa'), h('div', { class: 'list' }, ...l.meanings.map((m) => h('div', { class: 'item' }, h('b', {}, m.word), h('span', { class: 'grow' }, m.vi), h('button', { class: 'btn sm', onclick: () => Pron.speak(m.word) }, '🔊')))),
    h('h3', { style: { marginTop: '10px' } }, '2. Khác biệt ngữ pháp'), h('ul', {}, ...l.grammar.map((g) => h('li', {}, g))),
    h('h3', {}, '3. Ngữ cảnh sử dụng'), h('ul', {}, ...l.context.map((c) => h('li', {}, c))),
    h('h3', {}, '4. Câu đối chiếu'), h('div', { class: 'list' }, ...l.examples.map(ex))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, '5. Bài tập chọn từ'), practice),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, '6. Bài tập nói câu'), ...l.speaking.map((s) => speakTask(s))));
  runExercises(practice, l.exercises);
}

export function runExercises(box, items) {
  let i = 0, ok = 0;
  const show = () => {
    if (i >= items.length) { clear(box).append(h('p', {}, `Kết quả: ${ok}/${items.length}`), h('button', { class: 'btn', onclick: () => { i = 0; ok = 0; show(); } }, 'Làm lại')); return; }
    const x = items[i];
    const t0 = performance.now();
    const out = h('div');
    clear(box).append(h('div', { class: 'tiny muted' }, `Câu ${i + 1}/${items.length}`), h('p', { style: { fontSize: '18px' } }, x.sentence),
      h('div', { class: 'row' }, ...shuffle(x.options).map((o) => h('button', { class: 'btn', onclick: async (e) => {
        if (out.childNodes.length) return;
        const good = o.toLowerCase() === x.word.toLowerCase();
        if (good) ok++;
        e.currentTarget.classList.add(good ? 'ok' : 'bad');
        const wid = Vocab.index.find((w) => w.word.toLowerCase() === x.word.toLowerCase())?.id;
        if (wid) await Store.attempt([{ word_id: wid, activity: 'contrast_choice', correct: good, rt_ms: performance.now() - t0, answer: o, expected: x.word }]);
        out.append(h('div', { class: `card fbk ${good ? 'good' : 'bad'}`, style: { marginTop: '8px' } }, h('b', {}, good ? '✅ Đúng' : `❌ Đáp án: ${x.answer}`), h('p', { class: 'small' }, x.explain_vi),
          h('div', { class: 'small' }, h('button', { class: 'btn sm', onclick: () => Pron.speak(x.sentence.replace('___', x.answer)) }, '🔊'), ' ', x.sentence.replace('___', x.answer))),
          h('button', { class: 'btn pri', style: { marginTop: '8px' }, onclick: () => { i++; show(); } }, 'Tiếp →'));
      } }, o))), out);
  };
  show();
}

function speakTask(s) {
  const out = h('div', { class: 'small' });
  const ta = h('textarea', { rows: 2, style: { width: '100%' }, placeholder: 'Nói hoặc gõ câu của bạn…' });
  return h('div', { class: 'item', style: { display: 'block' } }, h('p', {}, `🗣️ ${s.prompt_vi}`), ta,
    h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: async () => { try { const a = await recognize(Store.state.settings.accent === 'uk' ? 'en-GB' : 'en-US'); ta.value = a[0] || ''; } catch (e) { toast(`${e.message} – hãy gõ câu.`); } } }, '🎙️ Nói'),
      h('button', { class: 'btn sm', onclick: () => { clear(out).append(h('div', {}, 'Câu mẫu: ', h('b', {}, s.model_en), ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(s.model_en) }, '🔊')),
        ta.value.trim() ? h('div', { class: 'tiny muted' }, `Mức trùng với câu mẫu: ${Math.round(matchRatio(s.model_en, ta.value).ratio * 100)}% (chỉ để tham khảo – câu khác mẫu vẫn có thể đúng).`) : null); } }, 'So với câu mẫu')), out);
}
