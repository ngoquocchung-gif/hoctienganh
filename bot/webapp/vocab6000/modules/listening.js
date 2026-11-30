import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, sample, norm, blankWord, wordForms } from './util.js';

export const LISTEN_TYPES = {
  word: '1. Nghe từ đơn', phrase: '2. Nghe cụm từ', sentence: '3. Nghe câu', dialogue: '4. Nghe hội thoại', answer: '5. Nghe và chọn đáp án', fill: '6. Nghe và điền từ', order: '7. Nghe và sắp xếp câu',
};
const SPEEDS = [0.75, 1, 1.25, 1.5];

export async function renderListening(view, params, go) {
  const tid = params.topic || (params.ids ? Vocab.byId.get(params.ids.split(',')[0])?.topic_id : null) || 'T01';
  const type = params.type || 'word';
  const ctl = { accent: Store.state.settings.accent || 'us', rate: Number(Store.prefs.rate || 1) };
  const say = (t) => Pron.speak(t, { accent: ctl.accent, rate: ctl.rate });
  const voiceInfo = h('div', { class: 'tiny muted' }, Pron.label(ctl.accent));
  const head = h('div', { class: 'card' }, h('h2', {}, '🎧 Listening Lab'),
    h('div', { class: 'row' },
      h('select', { 'aria-label': 'Chủ đề', onchange: (e) => go(`#/listening?topic=${e.target.value}&type=${type}`) }, ...Vocab.topics.topics.map((t) => h('option', { value: t.id, selected: t.id === tid }, `${t.num}. ${t.name_vi}`))),
      h('div', { class: 'row' }, ...['uk', 'us'].map((a) => h('button', { class: `btn sm ${ctl.accent === a ? 'pri' : ''}`, onclick: (e) => { ctl.accent = a; e.target.parentNode.querySelectorAll('button').forEach((b) => b.classList.remove('pri')); e.target.classList.add('pri'); voiceInfo.textContent = Pron.label(a); } }, a === 'uk' ? '🇬🇧 British' : '🇺🇸 American'))),
      h('div', { class: 'row' }, ...SPEEDS.map((r) => h('button', { class: `btn sm ${ctl.rate === r ? 'pri' : ''}`, onclick: (e) => { ctl.rate = r; e.target.parentNode.querySelectorAll('button').forEach((b) => b.classList.remove('pri')); e.target.classList.add('pri'); } }, `${r}x`)))),
    voiceInfo,
    Pron.supported() ? null : h('p', { class: 'small', style: { color: 'var(--bad)' } }, 'Trình duyệt này không hỗ trợ Web Speech API nên không phát được âm thanh. Hãy dùng Chrome, Edge hoặc Safari mới.'),
    h('div', { class: 'tabs', style: { marginTop: '8px' } }, ...Object.entries(LISTEN_TYPES).map(([k, v]) => h('button', { class: k === type ? 'on' : '', onclick: () => go(`#/listening?topic=${tid}&type=${k}${params.ids ? '&ids=' + params.ids : ''}`) }, v))));
  const stage = h('div', { class: 'card', style: { marginTop: '12px' } });
  const score = { ok: 0, total: 0 };
  const scoreEl = h('div', { class: 'small muted' }, 'Điểm: 0/0');
  clear(view).append(head, stage);
  const words = params.ids ? await Vocab.words(params.ids.split(',').filter((id) => Vocab.byId.has(id))) : await Vocab.topicWords(tid);
  const ex = await Vocab.expressions(tid);
  const dialogues = await Vocab.dialogues(tid);
  const mark = (ok) => { score.total++; if (ok) score.ok++; scoreEl.textContent = `Điểm: ${score.ok}/${score.total}`; Store.pushSkill('listening', ok); };

  const mcq = (container, options, answer, onDone) => {
    const btns = options.map((o) => h('button', { class: 'opt', onclick: () => {
      if (btns.some((b) => b.disabled)) return;
      btns.forEach((b) => { b.disabled = true; if (b.dataset.v === answer) b.classList.add('right'); });
      const ok = o === answer; if (!ok) btns.find((b) => b.dataset.v === o).classList.add('wrong');
      mark(ok); onDone && onDone(ok);
    }, 'data-v': o }, o));
    container.append(...btns);
  };

  const round = () => {
    clear(stage).append(h('div', { class: 'row between' }, h('h3', { style: { margin: 0 } }, LISTEN_TYPES[type]), scoreEl));
    const body = h('div', {});
    const nextBtn = h('button', { class: 'btn pri', onclick: round }, 'Bài tiếp →');
    stage.append(body, h('div', { class: 'row', style: { marginTop: '8px' } }, nextBtn));
    const play = (t) => h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => say(t) }, '🔊 Nghe'), h('button', { class: 'btn', onclick: () => Pron.speak(t, { accent: ctl.accent, rate: 0.7 }) }, '🐢 Nghe chậm'));
    if (type === 'word') {
      const w = sample(words, 1)[0];
      const opts = shuffle([w.word, ...sample(words.filter((x) => x.id !== w.id), 3).map((x) => x.word)]);
      body.append(h('p', {}, 'Nghe và chọn từ đúng:'), play(w.word));
      mcq(body, opts, w.word, () => body.append(h('p', { class: 'small' }, `${w.word} ${w.ipa_us || w.ipa_uk || ''} — ${w.meaning_vi}`)));
      setTimeout(() => say(w.word), 200);
    } else if (type === 'phrase') {
      const items = ex.phrases.filter((p) => p.en.split(' ').length <= 8);
      const p = sample(items.length >= 3 ? items : ex.phrases, 1)[0];
      const others = sample(ex.phrases.filter((x) => x !== p), 2).map((x) => x.en);
      body.append(h('p', {}, 'Nghe và chọn cụm từ bạn nghe được:'), play(p.en));
      mcq(body, shuffle([p.en, ...others]), p.en, () => body.append(h('p', { class: 'small muted' }, p.vi)));
      setTimeout(() => say(p.en), 200);
    } else if (type === 'sentence') {
      const p = sample(ex.phrases, 1)[0];
      const others = sample(ex.phrases.filter((x) => x !== p), 2).map((x) => x.vi);
      body.append(h('p', {}, 'Nghe câu và chọn nghĩa đúng:'), play(p.en));
      mcq(body, shuffle([p.vi, ...others]), p.vi, () => body.append(h('p', { class: 'small' }, p.en)));
      setTimeout(() => say(p.en), 200);
    } else if (type === 'dialogue') {
      const d = sample(dialogues, 1)[0];
      const playAll = async () => { for (const l of d.lines) { if (!document.body.contains(body)) return; await Pron.speakAsync(l.en, { accent: ctl.accent, rate: ctl.rate }); } };
      const transcript = h('div', { class: 'dlg', hidden: true }, ...d.lines.map((l) => h('div', { class: 'line' }, h('b', {}, l.speaker), l.en, h('div', { class: 'tiny muted' }, l.vi))));
      const real = sample(d.lines, 1)[0];
      const fake = sample(dialogues.filter((x) => x !== d).flatMap((x) => x.lines), 2).map((l) => l.en);
      body.append(h('p', {}, `Hội thoại: ${d.title_vi}. Nghe toàn bộ rồi chọn câu XUẤT HIỆN trong hội thoại:`),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: playAll }, '▶ Nghe hội thoại'), h('button', { class: 'btn', onclick: () => { Pron.stop(); } }, '⏹ Dừng'), h('button', { class: 'btn', onclick: () => { transcript.hidden = !transcript.hidden; } }, '📄 Lời thoại')));
      mcq(body, shuffle([real.en, ...fake]), real.en, () => { transcript.hidden = false; });
      body.append(transcript);
    } else if (type === 'answer') {
      const q = sample(ex.qa, 1)[0];
      const others = sample(ex.qa.filter((x) => x !== q), 2).map((x) => x.a);
      body.append(h('p', {}, 'Nghe câu hỏi và chọn câu trả lời phù hợp:'), play(q.q));
      mcq(body, shuffle([q.a, ...others]), q.a, () => body.append(h('p', { class: 'small' }, `${q.q} — ${q.q_vi}`)));
      setTimeout(() => say(q.q), 200);
    } else if (type === 'fill') {
      const cands = words.filter((w) => w.example_en && blankWord(w.example_en, w.word));
      if (!cands.length) { body.append(h('p', {}, 'Chủ đề này chưa có đủ câu ví dụ để điền từ. Hãy chọn chủ đề khác.')); return; }
      const w = sample(cands, 1)[0];
      const blank = blankWord(w.example_en, w.word);
      const inp = h('input', { type: 'text', placeholder: 'Từ còn thiếu…', onkeydown: (e) => { if (e.key === 'Enter') check(); } });
      const check = () => {
        if (inp.disabled) return; inp.disabled = true;
        const ok = norm(inp.value) === norm(w.word) || (!w.word.includes(' ') && wordForms(w.word).includes(norm(inp.value)));
        mark(ok); body.append(h('p', { style: { color: ok ? 'var(--ok)' : 'var(--bad)' } }, ok ? '✓ Đúng!' : `✗ Đáp án: ${w.word}`), h('p', { class: 'small' }, w.example_en, h('br'), h('span', { class: 'muted' }, w.example_vi)));
      };
      body.append(h('p', {}, 'Nghe câu và điền từ còn thiếu:'), play(w.example_en), h('p', { style: { fontSize: '18px' } }, blank), h('div', { class: 'row' }, inp, h('button', { class: 'btn pri', onclick: check }, 'Kiểm tra')));
      setTimeout(() => say(w.example_en), 200);
    } else if (type === 'order') {
      const p = sample(ex.phrases.filter((x) => x.en.split(' ').length >= 4 && x.en.split(' ').length <= 12), 1)[0] || ex.phrases[0];
      const tokens = p.en.split(' ');
      let pickedIdx = [];
      const out = h('div', { class: 'row', style: { minHeight: '42px', padding: '6px', border: '1px dashed var(--line)', borderRadius: '10px' } });
      const bank = h('div', { class: 'row', style: { marginTop: '8px' } });
      const order = shuffle(tokens.map((t, i) => ({ t, i })));
      const redraw = () => {
        clear(out).append(...pickedIdx.map((k, pos) => h('button', { class: 'btn sm', onclick: () => { pickedIdx.splice(pos, 1); redraw(); } }, order[k].t)));
        clear(bank).append(...order.map((o, k) => pickedIdx.includes(k) ? null : h('button', { class: 'btn sm', onclick: () => { pickedIdx.push(k); redraw(); } }, o.t)));
      };
      redraw();
      const check = () => {
        const ans = pickedIdx.map((k) => order[k].t).join(' ');
        const ok = ans === p.en;
        mark(ok); body.append(h('p', { style: { color: ok ? 'var(--ok)' : 'var(--bad)' } }, ok ? '✓ Chính xác!' : `✗ Câu đúng: ${p.en}`), h('p', { class: 'small muted' }, p.vi));
      };
      body.append(h('p', {}, 'Nghe câu rồi bấm các từ theo đúng thứ tự:'), play(p.en), out, bank, h('div', { class: 'row', style: { marginTop: '8px' } }, h('button', { class: 'btn pri', onclick: check }, 'Kiểm tra'), h('button', { class: 'btn', onclick: () => { pickedIdx = []; redraw(); } }, 'Làm lại')));
      setTimeout(() => say(p.en), 200);
    }
  };
  if (!words.length) { stage.append(h('p', {}, 'Không có từ nào để luyện.')); return; }
  round();
}
