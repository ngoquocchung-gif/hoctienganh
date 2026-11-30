import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { placementScore, LEVELS, PLACEMENT } from './engine.js';
import { h, clear, shuffle, sample, norm, cefrChip } from './util.js';
import { checkSentence } from './examples.js';

function buildTest() {
  const order = Vocab.index;
  const items = [];
  for (const lv of LEVELS) {
    const pool = order.filter((w) => w.cefr === lv && !w.word.includes(' '));
    for (const w of sample(pool, PLACEMENT.perLevel)) {
      const opts = shuffle([w, ...sample(pool.filter((x) => x.id !== w.id && x.meaning_vi !== w.meaning_vi), 3)]);
      items.push({ word_id: w.id, level: lv, word: w.word, options: opts.map((o) => ({ word_id: o.id, meaning_vi: o.meaning_vi })) });
    }
  }
  return items;
}

export async function renderPlacement(view, params = {}, go) {
  const prev = Store.state.smart.placement;
  const intro = h('div', { class: 'card' }, h('h2', {}, '🧪 Kiểm tra đầu vào'),
    h('p', {}, 'Bài kiểm tra giúp hệ thống không bắt bạn học lại những từ đã biết và tạo lộ trình phù hợp. Gồm 5 phần:'),
    h('ol', { class: 'small' }, h('li', {}, `Nhận biết từ vựng: ${LEVELS.length * PLACEMENT.perLevel} câu chọn nghĩa (A1→C1)`), h('li', {}, 'Tự nhớ lại: 5 câu gõ từ tiếng Anh từ nghĩa tiếng Việt'),
      h('li', {}, 'Nghe: 5 câu nghe và chọn từ'), h('li', {}, 'Đặt câu: 1 câu tự viết (AI chấm nếu có)'), h('li', {}, 'Hội thoại: tùy chọn – mở AI Conversation Partner')),
    h('p', { class: 'small muted' }, `Nếu bạn đúng ≥${PLACEMENT.skip}/${PLACEMENT.perLevel} câu của một cấp (tính liên tục từ A1), từ mới của cấp đó sẽ được thay bằng câu “kiểm tra nhanh” thay vì học lại từ đầu. Ước lượng vốn từ đã trừ phần đoán mò (4 lựa chọn ⇒ 25%).`),
    prev ? h('div', { class: 'card', style: { background: 'var(--panel2)' } }, h('b', {}, 'Kết quả lần trước: '), `bỏ qua ${prev.skip_levels.length ? prev.skip_levels.join(', ') : 'không cấp nào'} · ước lượng biết ~${prev.estimated_known} từ`,
      h('button', { class: 'btn sm', style: { marginLeft: '8px' }, onclick: async () => { await Store.setSmart({ placement: null }); go('#/placement'); } }, 'Dùng lộ trình mặc định')) : null,
    h('button', { class: 'btn pri', onclick: () => part1(view, go) }, '▶ Bắt đầu'));
  clear(view).append(intro);
}

function part1(view, go) {
  const items = buildTest();
  const answers = [];
  let i = 0;
  const box = h('div', { class: 'card' });
  clear(view).append(box);
  const show = () => {
    if (i >= items.length) return finish1();
    const it = items[i];
    clear(box).append(h('div', { class: 'row between' }, h('span', { class: 'tiny muted' }, `Phần 1 · ${i + 1}/${items.length}`), cefrChip(it.level)), h('div', { class: 'bar' }, h('i', { style: { width: `${(100 * i) / items.length}%` } })),
      h('div', { class: 'fc', style: { minHeight: '120px' } }, h('div', { class: 'big' }, it.word)),
      ...it.options.map((o) => h('button', { class: 'opt', onclick: () => { answers.push({ word_id: it.word_id, chosen: o.word_id }); i++; show(); } }, o.meaning_vi)),
      h('button', { class: 'opt', onclick: () => { answers.push({ word_id: it.word_id, chosen: null }); i++; show(); } }, '🤷 Tôi không biết từ này'));
  };
  const finish1 = async () => {
    const scored = placementScore(answers, Object.fromEntries(Vocab.index.map((w) => [w.id, w])));
    const res = await Store.submitPlacement(answers, scored);
    part2(view, go, res);
  };
  show();
}

function part2(view, go, res) {
  const startLv = LEVELS[Math.min(LEVELS.length - 1, res.skip_levels.length)];
  const pool = sample(Vocab.index.filter((w) => w.cefr === startLv && !w.word.includes(' ')), 10);
  const recall = pool.slice(0, 5), listen = pool.slice(5, 10);
  const stats = { recall: 0, listen: 0, sentence: null };
  const box = h('div', { class: 'card' });
  clear(view).append(box);
  let i = 0;
  const showRecall = () => {
    if (i >= recall.length) { i = 0; return showListen(); }
    const w = recall[i];
    const inp = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', style: { width: '100%', fontSize: '18px' } });
    const t0 = performance.now();
    const go2 = async () => { const ok = norm(inp.value) === norm(w.word); if (ok) stats.recall++; await Store.attempt([{ word_id: w.id, activity: 'type_word', correct: ok, rt_ms: performance.now() - t0, answer: inp.value, expected: w.word, schedule: false }]); i++; showRecall(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go2(); });
    clear(box).append(h('div', { class: 'tiny muted' }, `Phần 2 · Tự nhớ lại ${i + 1}/5 (cấp ${startLv})`), h('p', { style: { fontSize: '22px' } }, w.meaning_vi), inp, h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: go2 }, 'Tiếp'), h('button', { class: 'btn', onclick: () => { inp.value = ''; go2(); } }, 'Không nhớ')));
    inp.focus();
  };
  const showListen = () => {
    if (i >= listen.length) return showSentence();
    const w = listen[i];
    const opts = shuffle([w, ...sample(Vocab.index.filter((x) => x.cefr === startLv && x.id !== w.id), 3)]);
    const t0 = performance.now();
    clear(box).append(h('div', { class: 'tiny muted' }, `Phần 3 · Nghe ${i + 1}/5`), h('button', { class: 'btn pri', onclick: () => Pron.speak(w.word) }, '🔊 Nghe'),
      ...opts.map((o) => h('button', { class: 'opt', onclick: async () => { const ok = o.id === w.id; if (ok) stats.listen++; await Store.attempt([{ word_id: w.id, activity: 'listen_pick', correct: ok, rt_ms: performance.now() - t0, answer: o.word, expected: w.word, schedule: false }]); i++; showListen(); } }, o.word)));
    setTimeout(() => Pron.speak(w.word), 200);
  };
  const showSentence = async () => {
    const w = await Vocab.word(recall[0].id);
    const ta = h('textarea', { rows: 3, style: { width: '100%' }, placeholder: `Viết một câu tiếng Anh có dùng “${w.word}”…` });
    const out = h('div');
    clear(box).append(h('div', { class: 'tiny muted' }, 'Phần 4 · Đặt câu'), h('p', {}, `Từ: `, h('b', {}, w.word), ` (${w.meaning_vi})`), ta, out,
      h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: async () => { if (!ta.value.trim()) return; const r = await checkSentence(w, ta.value.trim()); clear(out).append(r.node); stats.sentence = r.verified ? (r.good ? 'Đạt' : 'Cần cải thiện') : 'Chưa kiểm chứng (không có AI)'; summaryBtn.hidden = false; } }, 'Chấm câu'),
        h('button', { class: 'btn', onclick: () => { stats.sentence = 'Bỏ qua'; summary(); } }, 'Bỏ qua')), summaryBtn);
  };
  const summaryBtn = h('button', { class: 'btn pri', hidden: true, onclick: () => summary() }, 'Xem kết quả →');
  const summary = () => {
    clear(box).append(h('h2', {}, '📊 Kết quả kiểm tra đầu vào'),
      h('div', { class: 'list' }, ...LEVELS.map((lv) => { const b = res.levels[lv]; return h('div', { class: 'item' }, cefrChip(lv), h('span', { class: 'grow' }, `${b.ok}/${b.n} đúng · ước lượng biết ${Math.round((b.known_estimate || 0) * 100)}%`), res.skip_levels.includes(lv) ? h('span', { class: 'chip', style: { background: 'var(--ok)', color: '#fff' } }, 'Bỏ qua học lại') : null); })),
      h('p', {}, `Ước lượng vốn từ trong bộ 6000 từ: ~${res.estimated_known} từ.`),
      h('p', {}, `Tự nhớ lại (cấp ${startLv}): ${stats.recall}/5 · Nghe: ${stats.listen}/5 · Đặt câu: ${stats.sentence || '—'}`),
      h('p', { class: 'small muted' }, res.skip_levels.length ? `Từ mới của cấp ${res.skip_levels.join(', ')} sẽ được thay bằng tối đa 10 câu “kiểm tra nhanh” mỗi ngày: đúng thì xếp vào ôn tập dài hạn, sai thì đưa lại vào danh sách học.` : 'Lộ trình bắt đầu từ A1 như bình thường.'),
      h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/session' }, 'Bắt đầu buổi học'), h('a', { class: 'btn', href: '#/chat?mode=beginner' }, 'Phần 5: thử hội thoại AI (tùy chọn)')));
  };
  showRecall();
}
