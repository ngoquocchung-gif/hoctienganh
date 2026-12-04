import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, toast, cefrChip, fmtWhen } from './util.js';

const ELABORATE = [
  ['relation', 'Từ “{w}” liên quan đến từ nào bạn đã học? Hãy viết một câu dùng cả hai từ.'],
  ['contrast', 'Từ “{w}” khác “{o}” như thế nào? Viết hai câu ngắn cho thấy sự khác nhau.'],
  ['when', 'Khi nào bạn sẽ dùng từ “{w}”? Mô tả một tình huống bằng tiếng Anh.'],
  ['life', 'Bạn có thể dùng “{w}” để nói điều gì trong cuộc sống của mình? Viết một câu về bản thân.'],
];

export async function elaborationQuestions(w) {
  const rel = await Vocab.relations(w.id);
  const conf = rel.find((x) => x.type === 'confusable') || rel.find((x) => x.type === 'synonym');
  return ELABORATE.filter(([k]) => k !== 'contrast' || conf).map(([id, tpl]) => ({ id, question_vi: tpl.replace('{w}', w.word).replace('{o}', conf ? Vocab.byId.get(conf.target).word : ''), related: rel.slice(0, 6).map((x) => Vocab.byId.get(x.target).word) }));
}

function verdictNode(w, text, r) {
  const v = r.verdict;
  const mark = (ok, label) => h('span', { class: 'chip', style: { background: ok ? 'var(--ok)' : 'var(--bad)', color: '#fff' } }, `${ok ? '✓' : '✗'} ${label}`);
  return h('div', { class: `card fbk ${r.good ? 'good' : 'bad'}`, style: { marginTop: '8px' } },
    h('div', { class: 'row' }, h('b', {}, r.good ? '✅ Câu tốt – đã lưu để ôn tập' : '✍️ Cần chỉnh sửa'), h('span', { class: 'chip' }, 'AI đánh giá')),
    h('div', { class: 'row', style: { margin: '6px 0' } }, mark(v.grammar_ok, 'Ngữ pháp'), mark(v.meaning_ok, 'Đúng nghĩa'), mark(v.context_ok, 'Đúng ngữ cảnh'),
      h('span', { class: 'chip' }, `Tự nhiên: ${'★'.repeat(v.natural)}${'☆'.repeat(5 - v.natural)}`), 'answers_question' in v ? mark(v.answers_question, 'Trả lời đúng câu hỏi') : null),
    v.corrected && v.corrected !== text ? h('div', {}, 'Câu sửa: ', h('b', {}, v.corrected), ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(v.corrected) }, '🔊')) : null,
    h('p', { class: 'small' }, v.explanation_vi),
    v.errors.length ? h('ul', { class: 'small' }, ...v.errors.map((e) => h('li', {}, h('s', {}, e.wrong), ' → ', h('b', {}, e.right), e.explain_vi ? ` — ${e.explain_vi}` : ''))) : null,
    v.better.length ? h('div', { class: 'small' }, 'Cách nói tự nhiên hơn:', h('ul', {}, ...v.better.map((b) => h('li', {}, b, ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(b) }, '🔊'))))) : null,
    r.error_ids && r.error_ids.length ? h('a', { class: 'small', href: '#/errors' }, `Đã ghi ${r.error_ids.length} lỗi vào bản đồ lỗi →`) : null);
}

export async function checkSentence(w, text, { mode = 'example', question = null } = {}) {
  if (Store.mode === 'server' && Store.ai) {
    try {
      const d = await Store.api('/api/v6/s/sentence', { method: 'POST', body: JSON.stringify({ word_id: w.id, text, mode, question }) });
      const r = d.result;
      if (!r.contains && mode === 'example') return { node: h('p', { class: 'small', style: { color: 'var(--bad)' } }, r.message_vi), verified: false };
      if (!r.ai) return fallback(w, text, r.message_vi);
      Store.state.events.push({ ts: Date.now() / 1000, word_id: w.id, activity: 'sentence', correct: r.good ? 1 : 0, rt_ms: null, confidence: null, hint: 0, self: 0, interval_before: Store.rec(w.id)?.interval_days ?? null });
      Store.state.sentences.unshift({ word_id: w.id, text, verdict: r.verdict, good: r.good ? 1 : 0, source: 'ai', ts: Date.now() / 1000 });
      Store.refreshErrors(); Store.emit();
      return { node: verdictNode(w, text, r), verified: true, good: r.good };
    } catch (e) {
      return { node: h('p', { class: 'small', style: { color: 'var(--bad)' } }, `Không chấm được: ${e.message}`), verified: false };
    }
  }
  return fallback(w, text, Store.mode === 'server' ? 'Máy chủ chưa bật AI chấm câu.' : 'Chấm câu bằng AI cần bật đồng bộ với dữ liệu học trên máy.');
}

function fallback(w, text, why) {
  const lower = text.toLowerCase();
  const has = w.word.toLowerCase().split(' ').every((p) => lower.includes(p.slice(0, Math.max(3, p.length - 2))));
  Store.addLocalSentence({ word_id: w.id, text, verdict: null, good: 0, source: 'unverified', ts: Date.now() / 1000 });
  return {
    selfAssess: true, verified: false,
    node: h('div', { class: 'card', style: { marginTop: '8px' } }, h('b', {}, '📝 Đã lưu – chưa kiểm chứng'), h('p', { class: 'small muted' }, `${why} Câu được lưu nhưng không tính là “đã dùng được từ”.`),
      has ? null : h('p', { class: 'small', style: { color: 'var(--bad)' } }, `Câu có vẻ chưa chứa từ “${w.word}”.`),
      h('ul', { class: 'small' }, h('li', {}, 'Câu có chủ ngữ và động từ chưa?'), h('li', {}, `Từ “${w.word}” có đúng nghĩa “${w.meaning_vi}” không?`), h('li', {}, 'Động từ đã chia đúng thì chưa?'), h('li', {}, 'Đọc to câu: nghe có tự nhiên không?')),
      w.example_en ? h('p', { class: 'small' }, 'Câu mẫu: ', h('i', {}, w.example_en), ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(w.example_en) }, '🔊')) : null),
  };
}

export async function renderExamples(view, params = {}, go) {
  const learned = Object.values(Store.state.progress).filter((r) => r.reviews).map((r) => r.word_id);
  const wid = params.w && Vocab.byId.has(params.w) ? params.w : (learned[learned.length - 1] || Vocab.index[0].id);
  const w = await Vocab.word(wid);
  const qs = await elaborationQuestions(w);
  const mine = Store.state.sentences.filter((s) => s.word_id === w.id);
  const good = Store.state.sentences.filter((s) => s.good);
  const ta = h('textarea', { rows: 3, style: { width: '100%' }, placeholder: `Viết một câu về cuộc sống của bạn có dùng “${w.word}”…` });
  const res = h('div');
  let current = null;
  const qBox = h('div', { class: 'list' }, ...qs.map((q) => h('button', { class: 'item', style: { textAlign: 'left', cursor: 'pointer' }, onclick: (e) => {
    current = q; qBox.querySelectorAll('.item').forEach((b) => b.style.borderColor = ''); e.currentTarget.style.borderColor = 'var(--brand)';
    ta.placeholder = 'Trả lời bằng tiếng Anh…'; ta.focus();
  } }, h('span', {}, '❓'), h('span', { class: 'grow' }, q.question_vi))));
  const send = h('button', { class: 'btn pri', onclick: async () => {
    const text = ta.value.trim();
    if (text.length < 3) { toast('Hãy viết một câu tiếng Anh'); return; }
    send.disabled = true;
    const r = await checkSentence(w, text, current ? { mode: 'elaborate', question: current.question_vi } : {});
    clear(res).append(r.node);
    send.disabled = false;
  } }, 'Chấm câu');
  const picker = h('select', { onchange: (e) => go(`#/examples?w=${e.target.value}`) }, ...[...new Set([wid, ...learned.slice(-60).reverse()])].map((id) => h('option', { value: id, selected: id === wid }, Vocab.byId.get(id).word)));
  clear(view).append(
    h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h2', {}, '✍️ My Own Examples & liên tưởng'), picker),
      h('div', { class: 'row' }, h('b', { style: { fontSize: '22px' } }, w.word), h('span', { class: 'muted' }, w.ipa_uk || w.ipa_us || ''), cefrChip(w.cefr), h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word) }, '🔊')),
      h('p', {}, w.meaning_vi), h('p', { class: 'small muted' }, 'Tự viết câu gắn với đời sống của bạn giúp nhớ lâu hơn. AI đánh giá ngữ pháp, nghĩa, độ tự nhiên và ngữ cảnh. Câu tốt được lưu để ôn tập.'),
      h('h3', {}, 'Câu hỏi liên tưởng (chọn một, hoặc viết câu tự do)'), qBox, ta, h('div', { class: 'row' }, send, h('a', { class: 'btn', href: `#/word/${w.id}` }, 'Chi tiết từ')), res),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, `Câu của bạn với “${w.word}” (${mine.length})`),
      mine.length ? h('div', { class: 'list' }, ...mine.map((s) => h('div', { class: 'item' }, h('span', {}, s.good ? '✅' : s.source === 'unverified' ? '📝' : '✍️'), h('span', { class: 'grow' }, s.text, s.verdict && s.verdict.corrected && s.verdict.corrected !== s.text ? h('div', { class: 'small muted' }, `→ ${s.verdict.corrected}`) : null), h('span', { class: 'tiny muted' }, new Date(s.ts * 1000).toLocaleDateString('vi-VN'))))) : h('p', { class: 'muted small' }, 'Chưa có câu nào.')),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, `Kho câu tốt để ôn (${good.length})`),
      good.length ? h('div', { class: 'list' }, ...good.slice(0, 30).map((s) => h('div', { class: 'item' }, h('b', {}, Vocab.byId.get(s.word_id)?.word || ''), h('span', { class: 'grow' }, s.verdict?.corrected || s.text), h('button', { class: 'btn sm', onclick: () => Pron.speak(s.verdict?.corrected || s.text) }, '🔊')))) : h('p', { class: 'muted small' }, 'Khi AI chấm câu đạt, câu sẽ xuất hiện ở đây.')));
}
