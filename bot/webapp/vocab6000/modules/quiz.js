import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, sample, blankWord, norm, wordForms, cefrChip, pct } from './util.js';

export const TYPES = {
  recognition: 'Nhận biết từ (EN → VI)', vi_en: 'Tiếng Việt → English', fill: 'Điền vào chỗ trống (gõ từ)', listening: 'Nghe và chọn từ',
  completion: 'Hoàn thành câu (chọn từ)', dialogue: 'Hoàn thành hội thoại', situation: 'Phản xạ tình huống thực tế',
};

function distractors(w, pool, key, n = 3) {
  const same = pool.filter((x) => x.id !== w.id && x[key] !== w[key] && x.topic_id === w.topic_id);
  const lv = pool.filter((x) => x.id !== w.id && x[key] !== w[key] && x.cefr === w.cefr);
  const out = [];
  for (const x of shuffle(same).concat(shuffle(lv)).concat(shuffle(Vocab.index))) {
    if (x.id === w.id || norm(x[key]) === norm(w[key]) || out.some((o) => norm(o[key]) === norm(x[key]))) continue;
    out.push(x);
    if (out.length >= n) break;
  }
  return out;
}

async function poolWords(params) {
  let pool = Vocab.index;
  if (params.ids) { const ids = new Set(params.ids.split(',')); pool = pool.filter((w) => ids.has(w.id)); }
  if (params.topic) pool = pool.filter((w) => w.topic_id === params.topic);
  if (params.cefr) pool = pool.filter((w) => w.cefr === params.cefr);
  if (params.set === 'learned') pool = pool.filter((w) => Store.rec(w.id)?.reviews);
  if (params.set === 'weak') pool = pool.filter((w) => { const r = Store.rec(w.id); return r && r.reviews && (r.lapses > 0 || r.wrong > r.correct); });
  return pool;
}

export async function buildQuiz(params) {
  const n = [10, 20, 50].includes(Number(params.n)) ? Number(params.n) : (Number(params.n) > 0 ? Math.min(50, Number(params.n)) : 10);
  const types = (params.types ? params.types.split(',') : Object.keys(TYPES)).filter((t) => TYPES[t]);
  const pool = await poolWords(params);
  if (!pool.length) return [];
  const chosen = sample(pool, Math.min(pool.length, n * 2));
  const words = await Vocab.words(chosen.map((w) => w.id));
  const topicIds = [...new Set(words.map((w) => w.topic_id))].slice(0, 6);
  const comm = [];
  if (types.includes('dialogue') || types.includes('situation')) {
    for (const tid of topicIds) {
      const ex = await Vocab.expressions(tid);
      if (types.includes('situation')) ex.situations.forEach((s) => comm.push({ type: 'situation', tid, s }));
      if (types.includes('dialogue')) ex.test.items.filter((x) => x.type === 'dialogue_completion').forEach((d) => comm.push({ type: 'dialogue', tid, d }));
    }
  }
  const qs = [];
  let wi = 0, ci = 0;
  const commShuffled = shuffle(comm);
  const wordTypes = types.filter((t) => !['dialogue', 'situation'].includes(t));
  for (let k = 0; qs.length < n && k < n * 4; k++) {
    const t = types[k % types.length];
    if ((t === 'dialogue' || t === 'situation') && ci < commShuffled.length) {
      const c = commShuffled[ci++];
      if (c.type === 'situation') {
        qs.push({ type: 'situation', prompt: c.s.prompt, options: shuffle([c.s.correct, ...c.s.wrong]), answer: c.s.correct, explanation: c.s.explanation_vi, skill: 'speaking', topic_id: c.tid });
      } else {
        qs.push({ type: 'dialogue', prompt: 'Chọn câu nói tiếp theo phù hợp nhất:', context: c.d.context, speaker: c.d.speaker, options: c.d.options, answer: c.d.answer, explanation: c.d.explanation_vi, skill: 'speaking', topic_id: c.tid });
      }
      continue;
    }
    if (!wordTypes.length || wi >= words.length) { if (ci >= commShuffled.length) break; continue; }
    const w = words[wi++];
    const tt = wordTypes.includes(t) ? t : wordTypes[k % wordTypes.length];
    const q = makeWordQ(tt, w, pool);
    if (q) qs.push(q); else { const f = makeWordQ('recognition', w, pool); if (f) qs.push(f); }
  }
  return qs.slice(0, n);
}

function makeWordQ(type, w, pool) {
  const expl = `“${w.word}” (${(w.part_of_speech || []).join(', ') || '—'}, ${w.cefr}) = ${w.meaning_vi}.${w.example_en ? ` Ví dụ: ${w.example_en} — ${w.example_vi}` : ''}`;
  const base = { word_id: w.id, explanation: expl, topic_id: w.topic_id };
  if (type === 'recognition') {
    const d = distractors(w, pool, 'meaning_vi');
    return { ...base, type, prompt: `“${w.word}” nghĩa là gì?`, options: shuffle([w.meaning_vi, ...d.map((x) => x.meaning_vi)]), answer: w.meaning_vi, skill: 'vocabulary' };
  }
  if (type === 'vi_en') {
    const d = distractors(w, pool, 'word');
    return { ...base, type, prompt: `Từ tiếng Anh nào có nghĩa “${w.meaning_vi}”?`, options: shuffle([w.word, ...d.map((x) => x.word)]), answer: w.word, skill: 'vocabulary' };
  }
  if (type === 'listening') {
    const d = distractors(w, pool, 'word');
    return { ...base, type, prompt: 'Nghe và chọn từ bạn nghe được:', audio: w.word, options: shuffle([w.word, ...d.map((x) => x.word)]), answer: w.word, skill: 'listening' };
  }
  const sentence = w.example_en || (w.speaking_examples[0] && w.speaking_examples[0].en);
  const vi = w.example_en ? w.example_vi : (w.speaking_examples[0] && w.speaking_examples[0].vi);
  const blank = blankWord(sentence, w.word);
  if (!blank) return null;
  if (type === 'fill') return { ...base, type, prompt: `Điền từ còn thiếu (gợi ý: ${w.meaning_vi}):`, sentence: blank, hint_vi: vi, answer: w.word, input: true, skill: 'vocabulary' };
  if (type === 'completion') {
    const d = distractors(w, pool, 'word');
    return { ...base, type, prompt: 'Chọn từ phù hợp để hoàn thành câu:', sentence: blank, hint_vi: vi, options: shuffle([w.word, ...d.map((x) => x.word)]), answer: w.word, skill: 'vocabulary' };
  }
  return null;
}

function checkTyped(typed, word) {
  const t = norm(typed);
  if (!t) return false;
  if (t === norm(word)) return true;
  return !word.includes(' ') && wordForms(word).includes(t);
}

export async function renderQuiz(view, params, go) {
  const stage = h('div', {});
  const n = Number(params.n || 10);
  const setup = h('div', { class: 'card' },
    h('h2', {}, '📝 Quiz & Communication Test'),
    h('div', { class: 'row' },
      h('label', {}, 'Số câu ', h('select', { id: 'qn' }, ...[10, 20, 50].map((x) => h('option', { value: x, selected: x === n }, x)))),
      h('label', {}, 'Chủ đề ', h('select', { id: 'qt' }, h('option', { value: '' }, 'Tất cả'), ...Vocab.topics.topics.map((t) => h('option', { value: t.id, selected: params.topic === t.id }, `${t.num}. ${t.name_vi}`)))),
      h('label', {}, 'CEFR ', h('select', { id: 'qc' }, h('option', { value: '' }, 'Tất cả'), ...['A1', 'A2', 'B1', 'B2', 'C1'].map((l) => h('option', { value: l, selected: params.cefr === l }, l)))),
      h('label', {}, 'Nguồn ', h('select', { id: 'qs' }, ...[['', 'Mọi từ'], ['learned', 'Từ đã học'], ['weak', 'Từ yếu']].map(([v, l]) => h('option', { value: v, selected: (params.set || '') === v }, l))))),
    h('div', { class: 'row', style: { marginTop: '8px' } }, ...Object.entries(TYPES).map(([k, v]) => h('label', { class: 'chip' }, h('input', { type: 'checkbox', class: 'qtype', value: k, checked: !params.types || params.types.split(',').includes(k) }), v))),
    h('div', { class: 'row', style: { marginTop: '10px' } }, h('button', { class: 'btn pri', onclick: () => {
      const types = [...setup.querySelectorAll('.qtype:checked')].map((x) => x.value).join(',');
      const p = { n: setup.querySelector('#qn').value, topic: setup.querySelector('#qt').value, cefr: setup.querySelector('#qc').value, set: setup.querySelector('#qs').value, types, start: '1' };
      if (params.ids) p.ids = params.ids;
      go(`#/quiz?${new URLSearchParams(Object.fromEntries(Object.entries(p).filter(([, v]) => v))).toString()}`);
    } }, '▶ Bắt đầu kiểm tra')));
  clear(view).append(setup, stage, history());
  if (!params.start && !params.ids) return;
  const qs = await buildQuiz(params);
  if (!qs.length) { stage.append(h('div', { class: 'card' }, 'Không đủ dữ liệu cho bài kiểm tra này. Hãy chọn nguồn khác (ví dụ “Mọi từ”).')); return; }
  setup.hidden = true;
  const answers = [];
  let i = 0;
  const show = () => {
    clear(stage);
    if (i >= qs.length) return finish();
    const q = qs[i];
    const card = h('div', { class: 'card' }, h('div', { class: 'row between small muted' }, h('span', {}, `Câu ${i + 1}/${qs.length}`), h('span', {}, TYPES[q.type])), h('h3', {}, q.prompt));
    if (q.context) card.append(h('div', { class: 'dlg' }, ...q.context.map((l) => h('div', { class: 'line' }, l)), h('div', { class: 'line me' }, h('b', {}, q.speaker), '…')));
    if (q.sentence) card.append(h('p', { style: { fontSize: '18px' } }, q.sentence), q.hint_vi ? h('p', { class: 'muted small' }, q.hint_vi) : null);
    if (q.audio) { card.append(h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => Pron.speak(q.audio) }, '🔊 Nghe lại'), h('button', { class: 'btn', onclick: () => Pron.speak(q.audio, { rate: 0.75 }) }, '🐢 Chậm'))); setTimeout(() => Pron.speak(q.audio), 200); }
    const fb = h('div', {});
    const next = h('button', { class: 'btn pri', hidden: true, onclick: () => { i++; show(); } }, i + 1 < qs.length ? 'Câu tiếp →' : 'Xem kết quả');
    const resolve = (ok, given) => {
      answers.push({ word_id: q.word_id, correct: ok, skill: q.skill, given, q });
      fb.append(h('p', { style: { color: ok ? 'var(--ok)' : 'var(--bad)', fontWeight: 700 } }, ok ? '✓ Chính xác!' : `✗ Chưa đúng. Đáp án: ${q.answer}`), h('p', { class: 'small' }, q.explanation));
      next.hidden = false; next.focus();
    };
    if (q.input) {
      const inp = h('input', { type: 'text', placeholder: 'Gõ từ…', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !inp.disabled) submit(); } });
      const submit = () => { inp.disabled = true; btn.disabled = true; resolve(checkTyped(inp.value, q.answer), inp.value); };
      const btn = h('button', { class: 'btn pri', onclick: submit }, 'Kiểm tra');
      card.append(h('div', { class: 'row' }, inp, btn));
      setTimeout(() => inp.focus(), 50);
    } else {
      const opts = q.options.map((o) => h('button', { class: 'opt', onclick: () => {
        if (opts.some((b) => b.disabled)) return;
        opts.forEach((b) => { b.disabled = true; if (b.textContent === q.answer) b.classList.add('right'); });
        const ok = o === q.answer; if (!ok) opts.find((b) => b.textContent === o).classList.add('wrong');
        resolve(ok, o);
      } }, o));
      card.append(...opts);
    }
    card.append(fb, h('div', { class: 'row' }, next));
    stage.append(card);
  };
  const finish = async () => {
    const correct = answers.filter((a) => a.correct).length;
    const topic = params.topic || null;
    await Store.saveQuiz(params.types && params.types.split(',').length === 1 ? params.types : 'mixed', topic, answers.map((a) => ({ word_id: a.word_id, correct: a.correct, skill: a.skill })));
    const wrong = answers.filter((a) => !a.correct);
    const wrongIds = [...new Set(wrong.map((a) => a.word_id).filter(Boolean))];
    const byType = {};
    for (const a of answers) { const t = a.q.type; byType[t] = byType[t] || [0, 0]; byType[t][1]++; if (a.correct) byType[t][0]++; }
    clear(stage).append(h('div', { class: 'card' },
      h('h2', {}, `Kết quả: ${correct}/${answers.length} (${pct(correct, answers.length)}%)`),
      h('div', { class: 'row' }, ...Object.entries(byType).map(([t, [c, n2]]) => h('span', { class: 'chip' }, `${TYPES[t]}: ${c}/${n2}`))),
      wrong.length ? h('h3', { style: { marginTop: '12px' } }, 'Câu sai & giải thích') : h('p', {}, '🎉 Bạn trả lời đúng tất cả!'),
      h('div', { class: 'list' }, ...wrong.map((a) => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'w' }, a.q.prompt), a.q.sentence ? h('div', { class: 'small' }, a.q.sentence) : null,
        h('div', { class: 'small' }, `Bạn chọn: ${a.given || '—'} · Đáp án: `, h('b', {}, a.q.answer)), h('div', { class: 'small muted' }, a.q.explanation))))),
      h('div', { class: 'row', style: { marginTop: '12px' } },
        wrongIds.length ? h('a', { class: 'btn pri', href: `#/flashcards?ids=${wrongIds.join(',')}` }, `Ôn lại ${wrongIds.length} từ sai`) : null,
        h('a', { class: 'btn', href: '#/quiz' }, 'Làm bài khác'), h('a', { class: 'btn', href: '#/analytics' }, 'Xem tiến độ'))));
  };
  show();
}

function history() {
  const q = Store.state.quizzes.slice(0, 10);
  return h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Lịch sử kiểm tra'),
    q.length ? h('div', { class: 'list' }, ...q.map((x) => h('div', { class: 'item small' }, h('span', { class: 'grow' }, `${new Date(x.created_at * 1000).toLocaleString('vi-VN')} · ${x.kind}${x.topic_id ? ' · ' + (Vocab.topic(x.topic_id)?.name_vi || '') : ''}`),
      h('b', {}, `${x.correct}/${x.total}`), (x.wrong_ids || []).length ? h('a', { class: 'btn sm', href: `#/flashcards?ids=${x.wrong_ids.join(',')}` }, 'Ôn từ sai') : null)))
      : h('p', { class: 'muted small' }, 'Chưa có bài kiểm tra nào.'));
}

export { cefrChip };
