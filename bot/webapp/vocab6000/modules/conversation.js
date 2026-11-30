import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { practiceBox, Recorder } from './speaking.js';
import { h, clear, shuffle, pct } from './util.js';

const TABS = { phrases: '20 mẫu câu', qa: 'Hỏi – đáp', dialogues: '5 hội thoại', situations: 'Tình huống thực hành', test: 'Bài kiểm tra giao tiếp' };

export async function renderCommunication(view, params, go) {
  const tid = params.topic || 'T01';
  const tab = params.tab || 'phrases';
  const t = Vocab.topic(tid);
  const ex = await Vocab.expressions(tid);
  const dialogues = await Vocab.dialogues(tid);
  const showVi = { v: true };
  const head = h('div', { class: 'card' }, h('h2', {}, `💬 Communication Practice · ${t.icon} ${t.name_vi}`), h('div', { class: 'muted small' }, t.name_en),
    h('div', { class: 'row', style: { marginTop: '8px' } },
      h('select', { onchange: (e) => go(`#/communication?topic=${e.target.value}&tab=${tab}`), 'aria-label': 'Chủ đề' }, ...Vocab.topics.topics.map((x) => h('option', { value: x.id, selected: x.id === tid }, `${x.num}. ${x.name_vi}`))),
      h('label', { class: 'chip' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { showVi.v = e.target.checked; view.querySelectorAll('.vi').forEach((el) => { el.hidden = !showVi.v; }); } }), 'Hiện bản dịch')),
    h('div', { class: 'tabs', style: { marginTop: '8px' } }, ...Object.entries(TABS).map(([k, v]) => h('button', { class: k === tab ? 'on' : '', onclick: () => go(`#/communication?topic=${tid}&tab=${k}`) }, v))));
  const stage = h('div', { style: { marginTop: '12px' } });
  clear(view).append(head, stage);

  if (tab === 'phrases') {
    stage.append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', {}, 'Mẫu câu giao tiếp'), h('a', { class: 'btn sm', href: `#/speaking?topic=${tid}&tab=repeat` }, '🎤 Luyện nói các câu này')),
      h('div', { class: 'list' }, ...ex.phrases.map((p, i) => h('div', { class: 'item' }, h('b', {}, i + 1), h('div', { class: 'grow' }, h('div', {}, p.en), h('div', { class: 'small muted vi' }, p.vi)),
        h('button', { class: 'btn sm', onclick: () => Pron.speak(p.en, { accent: 'uk' }) }, '🇬🇧'), h('button', { class: 'btn sm', onclick: () => Pron.speak(p.en, { accent: 'us' }) }, '🇺🇸'))))));
  } else if (tab === 'qa') {
    stage.append(h('div', { class: 'card' }, h('div', { class: 'row between' }, h('h3', {}, '10 câu hỏi thường gặp & câu trả lời tự nhiên'), h('a', { class: 'btn sm', href: `#/speaking?topic=${tid}&tab=answer` }, '🎤 Luyện trả lời')),
      h('div', { class: 'list' }, ...ex.qa.map((q) => {
        const ans = h('div', { hidden: true }, h('div', {}, '↳ ', q.a, ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(q.a) }, '🔊')), h('div', { class: 'small muted vi' }, q.a_vi));
        return h('div', { class: 'item' }, h('div', { class: 'grow' }, h('div', { class: 'w' }, q.q, ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(q.q) }, '🔊')), h('div', { class: 'small muted vi' }, q.q_vi), ans),
          h('button', { class: 'btn sm', onclick: () => { ans.hidden = !ans.hidden; } }, 'Trả lời'));
      }))));
  } else if (tab === 'dialogues') {
    if (params.roleplay) { await roleplay(stage, dialogues.find((d) => d.id === params.roleplay) || dialogues[0], () => go(`#/communication?topic=${tid}&tab=dialogues`)); return; }
    for (const d of dialogues) {
      const playAll = async () => { const sp = [...new Set(d.lines.map((l) => l.speaker))]; for (const l of d.lines) { await Pron.speakAsync(l.en, { accent: sp.indexOf(l.speaker) % 2 ? 'uk' : 'us' }); } };
      stage.append(h('div', { class: 'card', style: { marginBottom: '12px' } }, h('div', { class: 'row between' }, h('div', {}, h('h3', { style: { margin: 0 } }, d.title), h('div', { class: 'small muted' }, d.title_vi)),
        h('div', { class: 'row' }, h('button', { class: 'btn sm', onclick: playAll }, '▶ Nghe cả bài'), h('button', { class: 'btn sm', onclick: () => Pron.stop() }, '⏹'), h('a', { class: 'btn sm pri', href: `#/communication?topic=${tid}&tab=dialogues&roleplay=${d.id}` }, '🎭 Đóng vai'))),
        h('div', { class: 'dlg', style: { marginTop: '8px' } }, ...d.lines.map((l) => h('div', { class: 'line' }, h('b', {}, l.speaker), l.en, ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(l.en) }, '🔊'), h('div', { class: 'small muted vi' }, l.vi))))));
    }
  } else if (tab === 'situations') {
    for (const s of ex.situations) {
      const fb = h('div', {});
      const opts = shuffle([s.correct, ...s.wrong]).map((o) => h('button', { class: 'opt', onclick: () => {
        if (opts.some((b) => b.disabled)) return;
        opts.forEach((b) => { b.disabled = true; if (b.textContent === s.correct) b.classList.add('right'); });
        const ok = o === s.correct; if (!ok) opts.find((b) => b.textContent === o).classList.add('wrong');
        Store.pushSkill('speaking', ok);
        fb.append(h('p', { class: 'small' }, (ok ? '✓ ' : '✗ ') + s.explanation_vi), h('button', { class: 'btn sm', onclick: () => Pron.speak(s.correct) }, '🔊 Nghe câu đúng'));
      } }, o));
      stage.append(h('div', { class: 'card', style: { marginBottom: '12px' } }, h('h3', {}, '🧭 ', s.prompt), ...opts, fb));
    }
  } else if (tab === 'test') {
    const items = ex.test.items;
    let i = 0; const answers = [];
    const box = h('div', { class: 'card' });
    stage.append(box);
    const draw = () => {
      clear(box);
      if (i >= items.length) {
        const c = answers.filter(Boolean).length;
        Store.saveQuiz('communication', tid, answers.map((ok) => ({ correct: ok, skill: 'speaking' })));
        box.append(h('h3', {}, `Kết quả: ${c}/${items.length} (${pct(c, items.length)}%)`), h('p', {}, c >= items.length * 0.8 ? '🎉 Bạn đã sẵn sàng giao tiếp trong chủ đề này!' : 'Hãy ôn lại phần hội thoại và mẫu câu rồi làm lại.'),
          h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => { i = 0; answers.length = 0; draw(); } }, 'Làm lại'), h('a', { class: 'btn', href: `#/communication?topic=${tid}&tab=dialogues` }, 'Ôn hội thoại')));
        return;
      }
      const it = items[i];
      const fb = h('div', {});
      const next = h('button', { class: 'btn pri', hidden: true, onclick: () => { i++; draw(); } }, 'Tiếp →');
      box.append(h('div', { class: 'small muted' }, `Câu ${i + 1}/${items.length}`), h('h3', {}, it.type === 'dialogue_completion' ? 'Chọn câu nói tiếp theo:' : it.prompt));
      if (it.context) box.append(h('div', { class: 'dlg' }, ...it.context.map((l) => h('div', { class: 'line' }, l)), h('div', { class: 'line me' }, h('b', {}, it.speaker), '…')));
      const opts = it.options.map((o) => h('button', { class: 'opt', onclick: () => {
        if (opts.some((b) => b.disabled)) return;
        opts.forEach((b) => { b.disabled = true; if (b.textContent === it.answer) b.classList.add('right'); });
        const ok = o === it.answer; if (!ok) opts.find((b) => b.textContent === o).classList.add('wrong');
        answers.push(ok); fb.append(h('p', { class: 'small' }, it.explanation_vi)); next.hidden = false;
      } }, o));
      box.append(...opts, fb, next);
    };
    draw();
  }
  if (!showVi.v) view.querySelectorAll('.vi').forEach((el) => { el.hidden = true; });
}

async function roleplay(stage, d, back) {
  const speakers = [...new Set(d.lines.map((l) => l.speaker))];
  let role = null, i = 0, rec = null;
  const box = h('div', { class: 'card' });
  stage.append(box);
  const pick = () => {
    clear(box).append(h('h3', {}, `🎭 Đóng vai: ${d.title}`), h('p', { class: 'muted' }, d.title_vi), h('p', {}, 'Bạn muốn đóng vai nào?'),
      h('div', { class: 'row' }, ...speakers.map((s) => h('button', { class: 'btn pri', onclick: () => { role = s; i = 0; step(); } }, s))), h('button', { class: 'btn', style: { marginTop: '8px' }, onclick: back }, '← Quay lại'));
  };
  const log = h('div', { class: 'dlg' });
  const step = async () => {
    if (i === 0) clear(box).append(h('h3', {}, `🎭 Bạn là ${role}`), log, h('div', { id: 'rp-ctl' }));
    const ctl = box.querySelector('#rp-ctl');
    clear(ctl);
    if (i >= d.lines.length) {
      ctl.append(h('p', {}, '✅ Hoàn thành hội thoại!'), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { clear(log); pick(); } }, 'Đổi vai / làm lại'), h('button', { class: 'btn', onclick: back }, 'Danh sách hội thoại')));
      Store.pushSkill('speaking', true);
      return;
    }
    const l = d.lines[i];
    if (l.speaker !== role) {
      log.append(h('div', { class: 'line' }, h('b', {}, l.speaker), l.en, h('div', { class: 'tiny muted vi' }, l.vi)));
      await Pron.speakAsync(l.en);
      i++; step();
    } else {
      const hint = h('div', { class: 'small muted', hidden: true }, l.en);
      ctl.append(h('p', {}, h('b', {}, 'Đến lượt bạn: '), l.vi), hint,
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => { hint.hidden = false; } }, '💡 Gợi ý câu tiếng Anh'),
          Recorder.supported() ? h('button', { class: 'btn', onclick: async (e) => {
            if (rec) { const blob = await rec.stop(); rec = null; e.target.textContent = '🎙️ Thu âm câu nói'; ctl.append(h('audio', { controls: true, src: URL.createObjectURL(blob) })); return; }
            try { rec = await Recorder.start(); e.target.textContent = '⏹ Dừng thu'; } catch (err) { ctl.append(h('p', { class: 'small' }, 'Không truy cập được micro.')); }
          } }, '🎙️ Thu âm câu nói') : null,
          h('button', { class: 'btn pri', onclick: () => { if (rec) { rec.stop(); rec = null; } log.append(h('div', { class: 'line me' }, h('b', {}, `${role} (bạn)`), l.en)); i++; step(); } }, 'Tôi đã nói xong →')));
    }
  };
  pick();
}

export { practiceBox };
