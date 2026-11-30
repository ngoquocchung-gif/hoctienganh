import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, sample, cefrChip, toast } from './util.js';
import { WavRecorder, playBlob, recognize, matchRatio, recordingSupported } from './audio.js';
import { linkingMarks } from './pronlab.js';

const LEVELS = [[1, 'Listen to Words', 'Nghe từ'], [2, 'Listen to Phrases', 'Nghe cụm từ'], [3, 'Listen to Sentences', 'Nghe câu'], [4, 'Listen to Conversations', 'Nghe hội thoại'], [5, 'Listen to Natural English', 'Nghe tiếng Anh tự nhiên']];
const STEPS = ['Nghe không phụ đề', 'Đoán nội dung', 'Trả lời câu hỏi', 'Xem transcript', 'Phân tích từ vựng', 'Phân tích cụm từ', 'Nghe lại', 'Shadowing', 'Kiểm tra sau luyện'];

async function buildUnit(level, tid) {
  const topic = Vocab.topic(tid);
  const learned = new Set(Object.values(Store.state.progress).filter((r) => r.reviews).map((r) => r.word_id));
  const tw = Vocab.index.filter((w) => w.topic_id === tid);
  const prefer = tw.filter((w) => learned.has(w.id));
  if (level === 1) {
    const ws = sample(prefer.length >= 6 ? prefer : tw.filter((w) => !w.word.includes(' ')), 6);
    return { title: `${topic.name_vi}: ${ws.length} từ`, lines: ws.map((w) => ({ en: w.word, vi: w.meaning_vi, word_id: w.id })), rate: 0.9 };
  }
  if (level === 2 || level === 3) {
    const ex = await Vocab.expressions(tid);
    const words = await Vocab.words(sample((prefer.length ? prefer : tw).map((w) => w.id), 30));
    const fromWords = words.filter((w) => w.example_en).map((w) => ({ en: w.example_en, vi: w.example_vi, word_id: w.id }));
    const phrases = ex.phrases.map((p) => ({ en: p.en, vi: p.vi }));
    const n = (s) => s.en.split(/\s+/).length;
    const pool = level === 2 ? [...words.filter((w) => w.word.includes(' ')).map((w) => ({ en: w.word, vi: w.meaning_vi, word_id: w.id })), ...phrases.filter((p) => n(p) <= 6)]
      : [...fromWords, ...phrases].filter((p) => n(p) >= 5);
    return { title: `${topic.name_vi}: ${level === 2 ? 'cụm từ' : 'câu'}`, lines: sample(pool, 4), rate: 1 };
  }
  const ds = await Vocab.dialogues(tid);
  const d = ds[Math.floor(Math.random() * ds.length)];
  return { title: d.title, title_vi: d.title_vi, dialogue: d, others: ds.filter((x) => x.id !== d.id).map((x) => x.title_vi), lines: d.lines.map((l) => ({ en: l.en, vi: l.vi, speaker: l.speaker })), rate: level === 5 ? 1.15 : 1 };
}

async function playAll(lines, rate, onLine, onWord) {
  for (let i = 0; i < lines.length; i++) {
    onLine && onLine(i);
    await Pron.speakAsync(lines[i].en, { rate, onboundary: onWord ? (ci, len) => onWord(i, ci, len) : null });
    if (Pron.stopped) break;
  }
  onLine && onLine(-1);
}

function keywordsIn(text) {
  const toks = new Set((text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || []));
  return Vocab.index.filter((w) => !w.word.includes(' ') && w.cefr !== 'A1' && toks.has(w.word.toLowerCase()));
}
function phrasesIn(text) { const t = text.toLowerCase(); return Vocab.index.filter((w) => w.word.includes(' ') && t.includes(w.word.toLowerCase())); }

export async function renderProgressive(view, params = {}, go) {
  const level = Math.max(1, Math.min(5, Number(params.level || 1)));
  const tid = params.t && Vocab.topic(params.t) ? params.t : Vocab.topics.topics[0].id;
  const nav = (p) => go(`#/plisten?${new URLSearchParams({ level, t: tid, ...p })}`);
  const unit = await buildUnit(level, tid);
  let rate = unit.rate;
  let step = 0;
  const stepBar = h('div', { class: 'steps' });
  const stage = h('div', { class: 'card', style: { marginTop: '10px' } });
  const rateSel = h('select', { onchange: (e) => { rate = Number(e.target.value); } }, ...[0.75, 0.9, 1, 1.15, 1.25, 1.5].map((r) => h('option', { value: r, selected: r === rate }, `${r}x`)));
  clear(view).append(h('div', { class: 'card' }, h('h2', {}, '🎧 Progressive Listening'),
    h('div', { class: 'tabs' }, ...LEVELS.map(([n, en, vi]) => h('button', { class: n === level ? 'on' : '', onclick: () => nav({ level: n }) }, `L${n} · ${vi}`))),
    h('div', { class: 'row' }, h('select', { onchange: (e) => nav({ t: e.target.value }) }, ...Vocab.topics.topics.map((t) => h('option', { value: t.id, selected: t.id === tid }, `${t.icon} ${t.name_vi}`))), h('label', { class: 'small row' }, 'Tốc độ', rateSel),
      h('span', { class: 'tiny muted' }, Pron.label(Store.state.settings.accent || 'us'))),
    h('p', { class: 'tiny muted' }, 'Âm thanh dùng giọng đọc của trình duyệt. Cấp 5 đọc nhanh hơn và liền mạch hơn để luyện nghe tự nhiên – đây vẫn là giọng tổng hợp, không phải bản thu người thật.')), stepBar, stage);
  const drawSteps = () => { clear(stepBar).append(...STEPS.map((s, i) => h('button', { class: `chip ${i === step ? 'on' : ''} ${i < step ? 'done' : ''}`, onclick: () => { if (i <= step) { step = i; render(); } } }, `${i + 1}. ${s}`))); };
  const next = () => { step = Math.min(STEPS.length - 1, step + 1); render(); };
  const nextBtn = (label = 'Bước tiếp →') => h('button', { class: 'btn pri', style: { marginTop: '10px' }, onclick: next }, label);
  const record = (items) => Store.attempt(items).catch(() => {});
  const render = async () => {
    drawSteps();
    Pron.stop();
    clear(stage);
    const lines = unit.lines;
    if (step === 0) {
      const info = h('p', { class: 'muted' }, 'Nghe toàn bộ nội dung, chưa xem chữ. Có thể nghe 2 lần.');
      stage.append(h('h3', {}, STEPS[0]), info, h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => playAll(lines, rate, (i) => { info.textContent = i >= 0 ? `Đang phát ${i + 1}/${lines.length}…` : 'Đã nghe xong.'; }) }, '▶ Nghe'), h('button', { class: 'btn', onclick: () => Pron.stop() }, '⏹')), nextBtn());
    } else if (step === 1) {
      stage.append(h('h3', {}, STEPS[1]));
      let opts, correct;
      if (unit.dialogue) { correct = unit.title_vi; opts = shuffle([correct, ...sample(unit.others, 2)]); stage.append(h('p', {}, 'Đoạn hội thoại nói về tình huống nào?')); }
      else { correct = lines[0].vi; opts = shuffle([correct, ...sample(Vocab.index.filter((w) => w.topic_id !== tid), 2).map((w) => w.meaning_vi)]); stage.append(h('p', {}, level === 1 ? 'Từ đầu tiên bạn nghe có nghĩa là gì?' : 'Câu/cụm đầu tiên có nghĩa là gì?')); }
      const t0 = performance.now();
      stage.append(...opts.map((o) => h('button', { class: 'opt', onclick: (e) => {
        const ok = o === correct; e.currentTarget.classList.add(ok ? 'right' : 'wrong');
        record([{ word_id: lines[0].word_id || null, activity: 'listen_pick', correct: ok, rt_ms: performance.now() - t0, answer: o, expected: correct, schedule: !!lines[0].word_id }]);
        stage.append(h('p', {}, ok ? '✅ Đoán đúng ý chính' : `❌ Ý chính: ${correct}`), nextBtn());
      } }, o)));
    } else if (step === 2) {
      stage.append(h('h3', {}, STEPS[2]));
      const qs = sample(lines.map((l, i) => ({ l, i })), Math.min(3, lines.length));
      let k = 0, ok = 0;
      const box = h('div'); stage.append(box);
      const q = () => {
        if (k >= qs.length) { clear(box).append(h('p', {}, `Đúng ${ok}/${qs.length}`), nextBtn()); return; }
        const { l } = qs[k];
        const t0 = performance.now();
        const opts = shuffle([l, ...sample(lines.filter((x) => x !== l), Math.min(2, lines.length - 1))]);
        clear(box).append(h('p', {}, `Câu hỏi ${k + 1}: nghe và chọn ${level === 1 ? 'từ' : 'nội dung'} đúng`), h('button', { class: 'btn', onclick: () => Pron.speak(l.en, { rate }) }, '🔊 Nghe đoạn này'),
          ...opts.map((o) => h('button', { class: 'opt', onclick: () => {
            const good = o === l; if (good) ok++;
            record([{ word_id: l.word_id || null, activity: 'listen_pick', correct: good, rt_ms: performance.now() - t0, answer: o.en, expected: l.en, schedule: !!l.word_id }]);
            k++; q();
          } }, level <= 2 ? o.en : o.vi)));
        setTimeout(() => Pron.speak(l.en, { rate }), 200);
      };
      q();
    } else if (step === 3 || step === 6) {
      stage.append(h('h3', {}, STEPS[step]), step === 6 ? h('p', { class: 'small muted' }, 'Nghe lại với phụ đề. Thử tăng tốc độ khi đã hiểu.') : null);
      const els = lines.map((l) => {
        const words = l.en.split(/(\s+)/);
        const spans = words.map((t) => h('span', {}, t));
        const el = h('div', { class: 'item sub-line', style: { display: 'block' } }, l.speaker ? h('b', {}, `${l.speaker}: `) : null, ...spans, h('div', { class: 'tiny muted vi' }, l.vi), h('button', { class: 'btn sm', onclick: () => Pron.speak(l.en, { rate }) }, '🔊'));
        el._spans = spans; el._starts = []; let pos = 0; for (const t of words) { el._starts.push(pos); pos += t.length; }
        return el;
      });
      stage.append(h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => playAll(lines, rate, (i) => els.forEach((e, j) => e.classList.toggle('playing', i === j)), (i, ci) => {
        const el = els[i]; if (!el) return;
        el._spans.forEach((s, k) => s.classList.toggle('hl', el._starts[k] <= ci && ci < el._starts[k] + (s.textContent.length || 1)));
      }) }, '▶ Phát kèm phụ đề đồng bộ'), h('button', { class: 'btn', onclick: () => Pron.stop() }, '⏹'), h('label', { class: 'small row' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => stage.classList.toggle('hide-vi', !e.target.checked) }), 'Hiện nghĩa')),
        h('div', { class: 'list' }, ...els), h('p', { class: 'tiny muted' }, 'Phụ đề tô sáng theo từng từ nếu trình duyệt hỗ trợ sự kiện ranh giới từ; nếu không, cả dòng đang phát được tô sáng.'), nextBtn());
    } else if (step === 4) {
      const all = lines.map((l) => l.en).join(' ');
      const kws = [...new Map(keywordsIn(all).map((w) => [w.id, w])).values()].slice(0, 20);
      stage.append(h('h3', {}, STEPS[4]), kws.length ? h('div', { class: 'list' }, ...kws.map((w) => h('div', { class: 'item' }, h('b', {}, w.word), cefrChip(w.cefr), h('span', { class: 'grow' }, w.meaning_vi), h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word) }, '🔊'), h('a', { class: 'btn sm', href: `#/word/${w.id}` }, '→'))))
        : h('p', { class: 'muted' }, 'Các từ trong đoạn này đều là từ rất cơ bản (A1).'), nextBtn());
    } else if (step === 5) {
      const all = lines.map((l) => l.en).join(' ');
      const ph = phrasesIn(all);
      stage.append(h('h3', {}, STEPS[5]), ph.length ? h('div', { class: 'list' }, ...ph.map((w) => h('div', { class: 'item' }, h('b', {}, w.word), h('span', { class: 'grow' }, w.meaning_vi), h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word) }, '🔊')))) : h('p', { class: 'muted small' }, 'Không có cụm từ cố định nào trong bộ dữ liệu xuất hiện ở đoạn này.'),
        h('h3', { style: { marginTop: '10px' } }, 'Nối âm trong đoạn'), ...lines.slice(0, 6).map((l) => h('p', {}, ...linkingMarks(l.en).map((m) => [m.token, m.link ? h('span', { style: { color: 'var(--brand)', fontWeight: 800 } }, ' ‿ ') : ' ']))), nextBtn());
    } else if (step === 7) {
      stage.append(h('h3', {}, STEPS[7]), h('p', { class: 'small muted' }, 'Nghe từng câu rồi nói đuổi theo ngay. Ghi âm để so với mẫu.'));
      for (const l of lines.slice(0, 5)) {
        const rec = new WavRecorder(); let blob = null;
        const out = h('span', { class: 'tiny' });
        const btn = h('button', { class: 'btn sm', onclick: async () => {
          if (rec.ctx) { blob = await rec.stop(); btn.textContent = '⏺'; out.textContent = ' đã ghi'; return; }
          try { await rec.start((b) => { blob = b; btn.textContent = '⏺'; }); btn.textContent = '⏹'; } catch (e) { toast(e.message); }
        } }, '⏺');
        stage.append(h('div', { class: 'item' }, h('span', { class: 'grow' }, l.en), h('button', { class: 'btn sm', onclick: () => Pron.speak(l.en, { rate: Math.min(rate, 1) }) }, '🔊'), recordingSupported() ? btn : null,
          h('button', { class: 'btn sm', onclick: () => blob && playBlob(blob) }, '▶'), out));
      }
      stage.append(nextBtn());
    } else if (step === 8) {
      const targets = sample(lines, Math.min(2, lines.length));
      stage.append(h('h3', {}, STEPS[8]), h('p', { class: 'small muted' }, 'Nghe và gõ lại chính xác những gì bạn nghe được.'));
      let done = 0, ok = 0;
      for (const l of targets) {
        const inp = h('input', { type: 'text', style: { width: '100%' }, autocomplete: 'off' });
        const res = h('div', { class: 'small' });
        const t0 = performance.now();
        const check = () => {
          if (res.textContent) return;
          const m = matchRatio(l.en, inp.value);
          const good = m.ratio >= 0.8; if (good) ok++; done++;
          record([{ word_id: l.word_id || null, activity: 'dictation', correct: good, rt_ms: performance.now() - t0, answer: inp.value, expected: l.en, schedule: !!l.word_id }]);
          res.append(h('span', {}, `${good ? '✅' : '❌'} ${Math.round(m.ratio * 100)}% · `), ...m.words.map((x) => [h('span', { style: { color: x.heard ? 'var(--ok)' : 'var(--bad)' } }, x.word), ' ']));
          if (done === targets.length) stage.append(h('div', { class: 'card', style: { marginTop: '10px' } }, h('b', {}, `Kết quả sau luyện: ${ok}/${targets.length}`), h('div', { class: 'row', style: { marginTop: '6px' } },
            h('button', { class: 'btn pri', onclick: () => nav({ r: Date.now() }) }, 'Bài mới cùng cấp'), level < 5 ? h('button', { class: 'btn', onclick: () => nav({ level: level + 1 }) }, `Lên cấp ${level + 1}`) : null)));
        };
        inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') check(); });
        stage.append(h('div', { class: 'item', style: { display: 'block' } }, h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: () => Pron.speak(l.en, { rate }) }, '🔊'), h('button', { class: 'btn sm', onclick: () => Pron.speak(l.en, { rate: 0.75 }) }, '🐢')), inp, h('button', { class: 'btn sm', onclick: check }, 'Kiểm tra'), res));
      }
    }
  };
  render();
}
