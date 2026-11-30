import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, norm, sample } from './util.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

export const Recorder = {
  supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder); },
  async start() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    const chunks = [];
    const rec = new MediaRecorder(stream);
    rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    const done = new Promise((res) => { rec.onstop = () => { stream.getTracks().forEach((t) => t.stop()); res(new Blob(chunks, { type: rec.mimeType || 'audio/webm' })); }; });
    rec.start();
    return { stop: () => { if (rec.state !== 'inactive') rec.stop(); return done; } };
  },
};

function similarity(a, b) {
  const A = norm(a).replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
  const B = norm(b).replace(/[^a-z0-9' ]/g, ' ').split(/\s+/).filter(Boolean);
  if (!A.length) return 0;
  const bag = new Map(); B.forEach((w) => bag.set(w, (bag.get(w) || 0) + 1));
  let hit = 0; A.forEach((w) => { if (bag.get(w)) { hit++; bag.set(w, bag.get(w) - 1); } });
  return Math.round((100 * hit) / A.length);
}

export function practiceBox(target, { vi = '', mode = 'repeat', question = null, onAssess } = {}) {
  const box = h('div', { class: 'card col' });
  const audioEl = h('audio', { controls: true, hidden: true, style: { width: '100%' } });
  const status = h('div', { class: 'small muted' });
  const srOut = h('div', { class: 'small' });
  let current = null;
  const recBtn = h('button', { class: 'btn', disabled: !Recorder.supported() }, '🎙️ Thu âm');
  const stopRec = async () => { if (!current) return; const blob = await current.stop(); current = null; recBtn.textContent = '🎙️ Thu âm lại'; status.textContent = 'Đã thu xong. Nghe lại để so sánh với mẫu.'; audioEl.src = URL.createObjectURL(blob); audioEl.hidden = false; };
  recBtn.onclick = async () => {
    if (current) { await stopRec(); return; }
    try { current = await Recorder.start(); recBtn.textContent = '⏹ Dừng thu'; status.replaceChildren(h('span', { class: 'rec' }), ' Đang thu âm…'); } catch (e) { status.textContent = 'Không truy cập được micro: ' + (e.message || e); }
  };
  const shadow = async () => {
    if (!Recorder.supported()) { status.textContent = 'Thiết bị không hỗ trợ thu âm.'; return; }
    status.textContent = 'Nghe câu mẫu…';
    await Pron.speakAsync(target);
    try { current = await Recorder.start(); } catch (e) { status.textContent = 'Không truy cập được micro: ' + (e.message || e); return; }
    status.replaceChildren(h('span', { class: 'rec' }), ' Nói lặp lại ngay bây giờ…');
    recBtn.textContent = '⏹ Dừng thu';
    const ms = Math.min(15000, Math.max(2500, target.split(' ').length * 650));
    setTimeout(stopRec, ms);
  };
  const recognize = () => {
    if (!SR) return;
    const r = new SR(); r.lang = (Store.state.settings.accent === 'uk') ? 'en-GB' : 'en-US'; r.interimResults = false; r.maxAlternatives = 1;
    status.textContent = 'Đang nghe để nhận dạng (dùng dịch vụ nhận dạng của trình duyệt)…';
    r.onresult = (e) => { const said = e.results[0][0].transcript; const sim = mode === 'answer' ? null : similarity(target, said); srOut.replaceChildren(h('div', {}, `Trình duyệt nghe được: “${said}”`), sim === null ? null : h('div', {}, `Mức khớp từ với câu mẫu: ${sim}%`)); status.textContent = ''; };
    r.onerror = (e) => { status.textContent = 'Nhận dạng lỗi: ' + e.error; };
    r.start();
  };
  const show = mode === 'answer' ? h('div', { class: 'small', hidden: true }, `Câu trả lời mẫu: ${target}`, h('br'), h('span', { class: 'muted' }, vi)) : null;
  box.append(
    question ? h('div', {}, h('b', {}, 'Câu hỏi: '), question.en, h('div', { class: 'small muted' }, question.vi)) : h('div', { style: { fontSize: '20px', fontWeight: 700 } }, target),
    mode !== 'answer' && vi ? h('div', { class: 'muted small' }, vi) : null,
    h('div', { class: 'row' },
      h('button', { class: 'btn', onclick: () => Pron.speak(question ? question.en : target) }, question ? '🔊 Nghe câu hỏi' : '🔊 Nghe mẫu'),
      h('button', { class: 'btn', onclick: () => Pron.speak(question ? question.en : target, { rate: 0.75 }) }, '🐢 Chậm'),
      recBtn,
      mode !== 'answer' ? h('button', { class: 'btn', onclick: shadow, disabled: !Recorder.supported() }, '🔁 Shadowing') : null,
      SR ? h('button', { class: 'btn', onclick: recognize }, '📝 Nhận dạng giọng nói') : null,
      show ? h('button', { class: 'btn', onclick: () => { show.hidden = false; } }, '💡 Xem câu trả lời mẫu') : null),
    status, audioEl, srOut, show,
    h('div', { class: 'row' }, h('span', { class: 'small muted' }, 'Tự đánh giá:'),
      h('button', { class: 'btn sm ok', onclick: () => { Store.pushSkill('speaking', true); onAssess && onAssess(true); status.textContent = 'Đã ghi nhận: nói tốt.'; } }, '👍 Tôi nói tốt'),
      h('button', { class: 'btn sm warn', onclick: () => { Store.pushSkill('speaking', false); onAssess && onAssess(false); status.textContent = 'Đã ghi nhận: cần luyện thêm.'; } }, '🔁 Cần luyện thêm')),
    h('div', { class: 'tiny muted' }, SR
      ? 'Lưu ý: “Nhận dạng giọng nói” chỉ cho biết trình duyệt nghe được chữ gì (Web Speech API, có thể gửi âm thanh tới máy chủ nhận dạng của trình duyệt). Đây KHÔNG phải chấm điểm phát âm.'
      : 'Trình duyệt này không có nhận dạng giọng nói; bạn vẫn có thể thu âm và tự so sánh với câu mẫu.'),
    Recorder.supported() ? null : h('div', { class: 'tiny', style: { color: 'var(--bad)' } }, 'Thiết bị/trình duyệt không hỗ trợ thu âm (MediaRecorder).'));
  return box;
}

export async function renderSpeaking(view, params, go) {
  const tid = params.topic || (params.ids ? Vocab.byId.get(params.ids.split(',')[0])?.topic_id : null) || 'T01';
  const tab = params.tab || 'repeat';
  const tabs = { repeat: 'Nói theo câu mẫu', shadow: 'Shadowing', answer: 'Trả lời câu hỏi', roleplay: 'Hội thoại theo vai', words: 'Từ hôm nay' };
  const head = h('div', { class: 'card' }, h('h2', {}, '🎤 Speaking Lab'),
    h('div', { class: 'row' }, h('select', { onchange: (e) => go(`#/speaking?topic=${e.target.value}&tab=${tab}`) }, ...Vocab.topics.topics.map((t) => h('option', { value: t.id, selected: t.id === tid }, `${t.num}. ${t.name_vi}`)))),
    h('div', { class: 'tabs', style: { marginTop: '8px' } }, ...Object.entries(tabs).map(([k, v]) => h('button', { class: k === tab ? 'on' : '', onclick: () => go(`#/speaking?topic=${tid}&tab=${k}${params.ids ? '&ids=' + params.ids : ''}`) }, v))),
    h('div', { class: 'tiny muted' }, Pron.label(Store.state.settings.accent)));
  const stage = h('div', { class: 'col', style: { marginTop: '12px' } });
  clear(view).append(head, stage);
  const ex = await Vocab.expressions(tid);
  if (tab === 'repeat' || tab === 'shadow') {
    let i = 0;
    const list = ex.phrases;
    const draw = () => { clear(stage).append(practiceBox(list[i].en, { vi: list[i].vi, mode: tab }), h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { i = (i - 1 + list.length) % list.length; draw(); } }, '← Câu trước'), h('span', { class: 'small muted' }, `${i + 1}/${list.length}`), h('button', { class: 'btn pri', onclick: () => { i = (i + 1) % list.length; draw(); } }, 'Câu tiếp →'))); };
    draw();
  } else if (tab === 'answer') {
    let i = 0;
    const draw = () => { const q = ex.qa[i]; clear(stage).append(practiceBox(q.a, { vi: q.a_vi, mode: 'answer', question: { en: q.q, vi: q.q_vi } }), h('div', { class: 'row' }, h('span', { class: 'small muted' }, `${i + 1}/${ex.qa.length}`), h('button', { class: 'btn pri', onclick: () => { i = (i + 1) % ex.qa.length; draw(); } }, 'Câu hỏi tiếp →'))); };
    draw();
  } else if (tab === 'roleplay') {
    stage.append(h('div', { class: 'card' }, h('p', {}, 'Chọn một hội thoại để luyện theo vai (ứng dụng đọc vai còn lại, bạn nói vai của mình):'),
      h('div', { class: 'list' }, ...(await Vocab.dialogues(tid)).map((d) => h('div', { class: 'item' }, h('div', { class: 'grow' }, h('b', {}, d.title), h('div', { class: 'small muted' }, d.title_vi)), h('a', { class: 'btn sm pri', href: `#/communication?topic=${tid}&tab=dialogues&roleplay=${d.id}` }, 'Đóng vai'))))));
  } else {
    const ids = params.ids ? params.ids.split(',') : (await Vocab.topicWords(tid)).slice(0, 20).map((w) => w.id);
    const words = (await Vocab.words(ids)).filter((w) => w.example_en || (w.speaking_examples || []).length);
    if (!words.length) { stage.append(h('div', { class: 'card' }, 'Các từ này chưa có câu mẫu. Hãy dùng tab “Nói theo câu mẫu”.')); return; }
    for (const w of sample(words, Math.min(8, words.length))) {
      const s = w.example_en ? { en: w.example_en, vi: w.example_vi } : w.speaking_examples[0];
      stage.append(practiceBox(s.en, { vi: `${w.word}: ${w.meaning_vi} · ${s.vi}` }));
    }
  }
}
