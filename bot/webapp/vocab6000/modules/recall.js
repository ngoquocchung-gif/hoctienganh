import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { masteryFrom, levelFor, STATES, STATE_VI } from './engine.js';
import { todaySession } from './statistics.js';
import { h, clear, shuffle, sample, cefrChip, blankWord, norm, toast } from './util.js';
import { recognize } from './audio.js';
import { checkSentence } from './examples.js';

export const TYPES = {
  mc_meaning: { label: 'Nhìn từ – nhớ nghĩa', level: 1 }, image_pick: { label: 'Nhìn hình – chọn từ', level: 1 }, listen_pick: { label: 'Nghe – nhận diện từ', level: 1 },
  type_word: { label: 'Nhìn nghĩa Việt – gõ từ tiếng Anh', level: 2 }, image_type: { label: 'Nhìn hình – gõ từ', level: 2 }, cloze_type: { label: 'Điền từ vào câu', level: 2 },
  dictation: { label: 'Nghe – viết lại từ', level: 2 }, topic_recall: { label: 'Nhìn chủ đề – nhớ từ liên quan', level: 2 },
  sentence: { label: 'Nhìn cụm từ – tạo câu', level: 3 }, speak_answer: { label: 'Tự nói câu bằng tiếng Anh', level: 3 }, question: { label: 'Trả lời câu hỏi bằng tiếng Anh', level: 3 },
};

const now = () => performance.now();
const clean = (s) => norm(s).replace(/[^a-z0-9' -]/g, '').trim();

export async function pickWords(src, n) {
  const learned = Object.values(Store.state.progress).filter((r) => r.reviews);
  const byDue = learned.slice().sort((a, b) => (a.next_review || 0) - (b.next_review || 0)).map((r) => r.word_id);
  const m = masteryFrom(Store.state.events, Object.values(Store.state.progress));
  let ids = [];
  if (src === 'due') { const s = await todaySession(); ids = s.due.length ? s.due : byDue; }
  else if (src === 'today') { const s = await todaySession(); ids = [...s.due, ...s.fresh, ...s.check]; }
  else if (src === 'weak') ids = Object.entries(m).filter(([, s]) => s.recall_n + s.recog_n >= 2 && (s.recall_ok + s.recog_ok) / (s.recall_n + s.recog_n) < 0.7).map(([w]) => w);
  else if (src === 'production') ids = Object.entries(m).filter(([, s]) => s.state === 'RECALLED').map(([w]) => w);
  else if (src === 'listening') ids = Object.entries(m).filter(([, s]) => s.last_listen_wrong > s.last_listen_ok).map(([w]) => w);
  else if (src && src.startsWith('topic:')) ids = Vocab.index.filter((w) => w.topic_id === src.slice(6)).map((w) => w.id);
  else if (src && src.startsWith('branch:')) ids = Vocab.index.filter((w) => w.branch_id === src.slice(7)).map((w) => w.id);
  else if (src && src.startsWith('cefr:')) ids = Vocab.index.filter((w) => w.cefr === src.slice(5) && Store.rec(w.id)?.reviews).map((w) => w.id);
  else if (src && src.startsWith('ids:')) ids = src.slice(4).split(',');
  else ids = byDue;
  if (src === 'mixed' || !ids.length) ids = interleave(shuffle(byDue.length ? byDue : Vocab.index.slice(0, 200).map((w) => w.id)));
  return ids.filter((id) => Vocab.byId.has(id)).slice(0, n);
}

export function interleave(ids) {
  const groups = new Map();
  for (const id of ids) { const t = Vocab.byId.get(id).topic_id; if (!groups.has(t)) groups.set(t, []); groups.get(t).push(id); }
  const out = [], queues = [...groups.values()];
  while (out.length < ids.length) for (const q of queues) if (q.length) out.push(q.shift());
  return out;
}

async function typeFor(w, mstate, level, visual, allowed) {
  const can = (t) => !allowed || allowed.includes(t);
  const opts = [];
  const st = STATES.indexOf(mstate || 'NEW');
  if (st <= 1 || level === 1) opts.push('mc_meaning', 'listen_pick', ...(visual ? ['image_pick'] : []));
  if ((st >= 2 && level >= 1) || level === 2) opts.push('type_word', ...(blankWord(w.example_en, w.word) ? ['cloze_type'] : []), 'dictation', ...(visual ? ['image_type'] : []));
  if (st >= 3 || level === 3) opts.push('sentence', 'speak_answer', ...((w.question_examples || []).length ? ['question'] : []));
  const ok = opts.filter(can);
  return ok.length ? ok[Math.floor(Math.random() * ok.length)] : (allowed ? allowed.find((t) => t !== 'topic_recall') || 'mc_meaning' : 'mc_meaning');
}

function distractors(w, k = 3, field = 'meaning_vi') {
  const same = Vocab.index.filter((x) => x.id !== w.id && x.topic_id === w.topic_id && x[field] !== w[field]);
  const pool = same.length >= k ? same : Vocab.index.filter((x) => x.id !== w.id);
  return sample(pool, k);
}

function hintText(w, level, type) {
  if (level === 1) return `Chữ cái đầu: “${w.word[0]}” · ${w.word.length} ký tự: ${w.word.replace(/[A-Za-z]/g, '_ ').trim()}`;
  if (level === 2) return type === 'type_word' || type === 'image_type' ? (blankWord(w.example_en, w.word) || `Từ loại: ${(w.part_of_speech || []).join(', ')}`) : `Nghĩa: ${w.meaning_vi}`;
  return '🔊 Nghe phát âm của từ.';
}

function diffView(answer, correct) {
  const a = String(answer || ''), c = String(correct);
  return h('span', { class: 'diff' }, ...[...c].map((ch, i) => h('b', { style: { color: a[i] && a[i].toLowerCase() === ch.toLowerCase() ? 'var(--ok)' : 'var(--bad)' } }, ch)));
}

export function feedback(w, ok, extra = {}) {
  const box = h('div', { class: `card fbk ${ok ? 'good' : 'bad'}`, style: { marginTop: '10px' } },
    h('div', { class: 'row between' }, h('b', {}, ok ? '✅ Chính xác' : '❌ Chưa đúng'), extra.hintsUsed ? h('span', { class: 'chip' }, `Đã dùng ${extra.hintsUsed} gợi ý`) : null),
    h('div', { class: 'row', style: { marginTop: '6px' } }, h('b', { style: { fontSize: '20px' } }, w.word), h('span', { class: 'muted' }, w.ipa_uk || w.ipa_us || ''),
      h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word) }, '🔊'), cefrChip(w.cefr)),
    h('div', {}, `🇻🇳 ${w.meaning_vi}`, (w.part_of_speech || []).length ? h('span', { class: 'muted small' }, ` · ${w.part_of_speech.join(', ')}`) : null),
    !ok && extra.answer ? h('div', { class: 'small' }, 'Bạn trả lời: ', h('s', {}, extra.answer), ' → đúng: ', diffView(extra.answer, w.word)) : null,
    w.usage_note ? h('div', { class: 'small' }, `📝 ${w.usage_note}`) : null,
    w.example_en ? h('div', { class: 'small' }, h('button', { class: 'btn sm', onclick: () => Pron.speak(w.example_en) }, '🔊'), ` ${w.example_en}`, h('div', { class: 'muted' }, w.example_vi)) : null,
    !ok ? h('div', { class: 'tiny muted' }, 'Cách sửa: đọc to từ 3 lần, tự đặt một câu ngắn với từ này. Từ sẽ quay lại sau 10 phút.') : null);
  return box;
}

export async function renderRecall(view, params = {}, go) {
  const n = Math.max(5, Math.min(50, Number(params.n || 12)));
  const src = params.src || 'due';
  const allowed = params.types ? params.types.split(',').filter((t) => t in TYPES) : null;
  const ids = await pickWords(src, n);
  const head = h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, '🧠 Active Recall'), h('span', { class: 'muted small', id: 'rc-prog' }, '')),
    h('p', { class: 'small muted' }, 'Tự nhớ lại trước khi xem đáp án. Nếu không nhớ, dùng gợi ý từng bước – đáp án chỉ hiện sau khi bạn trả lời. Hệ thống ghi nhận độ chính xác, thời gian và độ tự tin để xếp lịch ôn.'),
    h('div', { class: 'row' }, ...[['due', 'Đến hạn'], ['today', 'Hôm nay'], ['mixed', 'Xen kẽ chủ đề'], ['weak', 'Từ yếu'], ['production', 'Biết nghĩa, chưa dùng được']].map(([k, l]) =>
      h('button', { class: `btn sm ${src === k ? 'pri' : ''}`, onclick: () => go(`#/recall?src=${k}&n=${n}${params.types ? `&types=${params.types}` : ''}`) }, l))));
  clear(view).append(head);
  if (params.types === 'topic_recall' || src.startsWith('topicrecall:')) { await topicRecall(view, (src.split(':')[1]) || Vocab.byId.get(ids[0] || Vocab.index[0].id).branch_id); return; }
  if (!ids.length) { view.append(h('div', { class: 'card' }, h('p', {}, 'Chưa có từ nào cho nguồn này. Hãy học vài từ mới trước.'), h('a', { class: 'btn pri', href: '#/review' }, 'Học từ mới hôm nay'))); return; }
  const words = await Vocab.words(ids);
  const m = masteryFrom(Store.state.events, Object.values(Store.state.progress));
  const level = levelFor(Store.state.events, Date.now() / 1000, Store.state.smart.difficulty);
  const visuals = (await Vocab.smart('visuals')).items;
  const stage = h('div', { class: 'card', style: { marginTop: '12px' } });
  view.append(stage);
  const score = { ok: 0, n: 0 };
  let i = 0;
  const next = async () => {
    document.getElementById('rc-prog').textContent = `${Math.min(i + 1, words.length)}/${words.length} · đúng ${score.ok}/${score.n} · độ khó ${level}`;
    if (i >= words.length) return summary();
    const w = words[i];
    const type = await typeFor(w, m[w.id]?.state, level, visuals[w.id], allowed);
    await runItem(stage, w, type, visuals[w.id], async (ok) => { score.n++; if (ok) score.ok++; }, () => { i++; next(); });
  };
  const summary = () => {
    clear(stage).append(h('h3', {}, '🎉 Hoàn thành'), h('p', {}, `Đúng ${score.ok}/${score.n}.`),
      h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => go(`#/recall?src=${src}&n=${n}&r=${Date.now()}`) }, 'Làm lượt mới'), h('a', { class: 'btn', href: '#/errors' }, 'Xem lỗi cần sửa'), h('a', { class: 'btn', href: '#/mymap' }, 'Bản đồ kiến thức')));
  };
  next();
}

export async function runItem(stage, w, type, visual, onResult, onNext) {
  const t0 = now();
  let hints = 0, conf = null, done = false;
  const hintBox = h('div', { class: 'small muted', style: { minHeight: '1.4em' } });
  const confRow = h('div', { class: 'row tiny' }, 'Độ tự tin:', ...[[3, 'Chắc chắn'], [2, 'Hơi chắc'], [1, 'Đoán']].map(([v, l]) => h('button', { class: 'btn sm', 'data-c': v, onclick: (e) => { conf = v; confRow.querySelectorAll('button').forEach((b) => b.classList.toggle('pri', b === e.currentTarget)); } }, l)));
  const hintBtn = h('button', { class: 'btn sm', onclick: () => { if (done || hints >= 3) return; hints++; hintBox.textContent = hintText(w, hints, type); if (hints === 3) Pron.speak(w.word); if (hints >= 3) hintBtn.disabled = true; } }, '💡 Gợi ý');
  const giveUp = h('button', { class: 'btn sm', onclick: () => { if (hints < 3) { hintBtn.click(); return; } finish(false, '(không nhớ)'); } }, '🤷 Không nhớ');
  const out = h('div');
  const finish = async (ok, answer, extraEvent = {}) => {
    if (done) return; done = true;
    const rt = now() - t0;
    const activity = type === 'question' ? 'speak_answer' : type;
    if (!extraEvent.skipRecord) await Store.attempt([{ word_id: w.id, activity, correct: ok, rt_ms: rt, confidence: conf, hint: hints, answer, expected: w.word }]);
    await onResult(ok);
    out.append(feedback(w, ok, { answer, hintsUsed: hints }), h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn pri', autofocus: true, onclick: onNext }, 'Tiếp →')));
  };
  const prompt = h('div', { class: 'fc', style: { minHeight: '160px' } });
  const body = h('div');
  clear(stage).append(h('div', { class: 'row between' }, h('span', { class: 'chip' }, TYPES[type]?.label || type), cefrChip(w.cefr)), prompt, body, h('div', { class: 'row', style: { marginTop: '8px' } }, hintBtn, giveUp), hintBox, confRow, out);
  const typed = (placeholder) => {
    const inp = h('input', { type: 'text', placeholder, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', style: { width: '100%', fontSize: '18px' } });
    const submit = () => { const a = inp.value.trim(); if (!a) return; finish(clean(a) === clean(w.word), a); inp.disabled = true; };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    body.append(h('div', { class: 'row' }, inp, h('button', { class: 'btn pri', onclick: submit }, 'Kiểm tra')));
    setTimeout(() => inp.focus(), 50);
  };
  const mc = (opts, labelOf, okId) => {
    for (const o of opts) body.append(h('button', { class: 'opt', onclick: (e) => {
      if (done) return;
      const ok = o.id === okId;
      e.currentTarget.classList.add(ok ? 'right' : 'wrong');
      body.querySelectorAll('.opt').forEach((b, k) => { if (opts[k].id === okId) b.classList.add('right'); });
      finish(ok, o.word);
    } }, labelOf(o)));
  };
  if (type === 'mc_meaning') {
    prompt.append(h('div', { class: 'big' }, w.word), h('div', { class: 'ipa' }, w.ipa_uk || w.ipa_us || ''));
    mc(shuffle([Vocab.byId.get(w.id), ...distractors(w)]), (o) => o.meaning_vi, w.id);
  } else if (type === 'listen_pick') {
    prompt.append(h('button', { class: 'btn pri', onclick: () => Pron.speak(w.word) }, '🔊 Nghe'), h('div', { class: 'muted small' }, 'Chọn từ bạn nghe được'));
    setTimeout(() => Pron.speak(w.word), 200);
    mc(shuffle([Vocab.byId.get(w.id), ...distractors(w, 3, 'word')]), (o) => o.word, w.id);
  } else if (type === 'image_pick') {
    prompt.append(h('div', { style: { fontSize: '64px' } }, visual.emoji), h('div', { class: 'muted small' }, 'Hình này là từ nào?'));
    mc(shuffle([Vocab.byId.get(w.id), ...distractors(w, 3, 'word')]), (o) => o.word, w.id);
  } else if (type === 'type_word') {
    prompt.append(h('div', { class: 'big', style: { fontSize: '24px' } }, w.meaning_vi), h('div', { class: 'muted small' }, (w.part_of_speech || []).join(', ')));
    typed('Gõ từ tiếng Anh…');
  } else if (type === 'image_type') {
    prompt.append(h('div', { style: { fontSize: '64px' } }, visual.emoji), visual.gesture_vi ? h('div', { class: 'small muted' }, `Cử chỉ gợi nhớ: ${visual.gesture_vi}`) : null);
    typed('Gõ từ tiếng Anh…');
  } else if (type === 'cloze_type') {
    prompt.append(h('div', { style: { fontSize: '20px' } }, blankWord(w.example_en, w.word)), h('div', { class: 'muted small' }, 'Điền dạng gốc của từ còn thiếu'));
    typed('Từ còn thiếu…');
  } else if (type === 'dictation') {
    prompt.append(h('button', { class: 'btn pri', onclick: () => Pron.speak(w.word) }, '🔊 Nghe'), h('button', { class: 'btn', onclick: () => Pron.speak(w.word, { rate: 0.75 }) }, '🐢 0.75x'));
    setTimeout(() => Pron.speak(w.word), 200);
    typed('Viết từ bạn nghe được…');
  } else if (type === 'sentence' || type === 'speak_answer' || type === 'question') {
    const q = type === 'question' ? (w.question_examples || [])[0] : null;
    prompt.append(h('div', { class: 'big', style: { fontSize: '26px' } }, w.word), h('div', { class: 'muted' }, w.meaning_vi),
      q ? h('div', { style: { marginTop: '8px' } }, h('button', { class: 'btn sm', onclick: () => Pron.speak(q) }, '🔊'), ` ${q}`) : h('div', { class: 'small muted' }, type === 'speak_answer' ? 'Nói một câu có dùng từ này' : 'Viết một câu của riêng bạn có dùng từ này'));
    const ta = h('textarea', { rows: 2, style: { width: '100%' }, placeholder: 'Câu tiếng Anh của bạn…' });
    const mic = h('button', { class: 'btn', onclick: async () => {
      mic.disabled = true; mic.textContent = '🎙️ Đang nghe…';
      try { const alts = await recognize(Store.state.settings.accent === 'uk' ? 'en-GB' : 'en-US'); ta.value = alts[0] || ''; if (!alts.length) toast('Không nghe rõ, hãy thử lại'); }
      catch (e) { toast(`${e.message}. Hãy gõ câu thay vì nói.`); }
      mic.disabled = false; mic.textContent = '🎙️ Nói';
    } }, '🎙️ Nói');
    const submit = h('button', { class: 'btn pri', onclick: async () => {
      const text = ta.value.trim(); if (!text || done) return;
      submit.disabled = true;
      const res = await checkSentence(w, text, type === 'question' ? { mode: 'elaborate', question: q } : {});
      body.append(res.node);
      if (res.verified) { done = true; await onResult(res.good); out.append(h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn pri', onclick: onNext }, 'Tiếp →'))); }
      else if (res.selfAssess) {
        out.append(h('div', { class: 'row' }, h('span', { class: 'small' }, 'Tự đánh giá (không tính là đã dùng được từ):'),
          h('button', { class: 'btn sm ok', onclick: async () => { done = true; await onResult(true); onNext(); } }, 'Câu ổn'), h('button', { class: 'btn sm warn', onclick: async () => { done = true; await onResult(false); onNext(); } }, 'Cần sửa')));
      } else submit.disabled = false;
    } }, 'Gửi');
    body.append(ta, h('div', { class: 'row' }, type !== 'sentence' ? mic : null, submit));
    hintBtn.style.display = type === 'sentence' ? 'none' : '';
    giveUp.style.display = 'none';
  }
}

async function topicRecall(view, branchId) {
  const br = Vocab.branch(branchId) || Vocab.topics.topics[0].branches[0];
  const t = Vocab.topic(br.id.split('-')[0]);
  const all = Vocab.index.filter((w) => w.branch_id === br.id);
  const known = all.filter((w) => Store.rec(w.id)?.reviews);
  const target = known.length >= 3 ? known : all;
  const found = new Set();
  const t0 = performance.now();
  const list = h('div', { class: 'row' });
  const inp = h('input', { type: 'text', placeholder: 'Gõ một từ rồi Enter…', style: { flex: 1 } });
  const status = h('div', { class: 'small muted' });
  const check = () => {
    const v = clean(inp.value); inp.value = '';
    const hit = target.find((w) => clean(w.word) === v);
    if (hit && !found.has(hit.id)) { found.add(hit.id); list.append(h('span', { class: 'chip', style: { background: 'var(--ok)', color: '#fff' } }, hit.word)); }
    else if (v) toast(hit ? 'Đã có từ này' : `“${v}” không thuộc nhánh này`);
    status.textContent = `Đã nhớ ${found.size}/${target.length} từ`;
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
  const finish = async () => {
    const rt = performance.now() - t0;
    await Store.attempt(target.map((w) => ({ word_id: w.id, activity: 'topic_recall', correct: found.has(w.id), rt_ms: Math.round(rt / Math.max(1, found.size)), answer: found.has(w.id) ? w.word : '' })).filter((x) => x.correct || known.length >= 3));
    view.append(h('div', { class: 'card', style: { marginTop: '10px' } }, h('h3', {}, `Kết quả: ${found.size}/${target.length}`),
      h('div', { class: 'row' }, ...target.map((w) => h('span', { class: 'chip', style: found.has(w.id) ? { background: 'var(--ok)', color: '#fff' } : {} }, `${w.word} · ${w.meaning_vi}`)))));
  };
  view.append(h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, `${t.icon} ${t.name_vi} › ${br.name_vi}`),
    h('p', { class: 'small muted' }, `Nhớ lại càng nhiều từ thuộc nhánh này càng tốt (${target.length} từ${known.length >= 3 ? ' bạn đã học' : ''}). Không có gợi ý – đây là bài tự nhớ tự do.`),
    h('div', { class: 'row' }, inp, h('button', { class: 'btn', onclick: check }, 'Thêm'), h('button', { class: 'btn pri', onclick: finish }, 'Kết thúc & chấm')), status, list));
  inp.focus();
}

export function stateBadge(state) {
  return h('span', { class: 'chip', style: { background: { NEW: '', ENCOUNTERED: '', RECOGNIZED: '#dbeafe', RECALLED: '#dcfce7', PRODUCTIVE: '#fef3c7', COMMUNICATIVE: '#f3e8ff' }[state] || '', color: '#111' } }, STATE_VI[state] || state);
}
