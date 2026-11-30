import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { Pron } from './pronunciation.js';
import { h, clear, toast } from './util.js';
import { recognize } from './audio.js';

export const MODES = [['beginner', '🐣 Beginner'], ['daily', '☀️ Daily'], ['travel', '✈️ Travel'], ['restaurant', '🍽️ Restaurant'], ['shopping', '🛍️ Shopping'],
  ['workplace', '💼 Workplace'], ['business', '📊 Business'], ['free', '💬 Free'], ['interview', '🎤 Interview'], ['roleplay', '🎭 Role-play']];

function reportView(r) {
  const chips = (arr, fn) => h('div', { class: 'row' }, ...arr.map(fn));
  return h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, '📋 Báo cáo hội thoại'),
    h('p', {}, `Số lượt nói của bạn: ${r.turns}`),
    h('h4', {}, `Từ vựng đã dùng (${r.vocab_used.length})`), r.vocab_used.length ? chips(r.vocab_used, (w) => h('span', { class: 'chip', style: { background: 'var(--ok)', color: '#fff' } }, w.word)) : h('p', { class: 'muted small' }, 'Chưa dùng từ mục tiêu nào.'),
    h('h4', {}, 'Từ nên dùng thêm'), chips(r.vocab_to_use, (w) => h('a', { class: 'chip', href: `#/examples?w=${w.word_id}` }, `${w.word} · ${w.meaning_vi}`)),
    r.novel_words.length ? h('p', { class: 'small' }, `🌱 Bạn tự dùng đúng ${r.novel_words.length} từ khác trong bộ 6000 từ (không nằm trong danh sách mục tiêu).`) : null,
    h('h4', {}, `Lỗi ngữ pháp / cấu trúc (${r.grammar_errors.length})`), r.grammar_errors.length ? h('ul', { class: 'small' }, ...r.grammar_errors.map((e) => h('li', {}, h('s', {}, e.wrong), ' → ', h('b', {}, e.right), e.explain_vi ? ` — ${e.explain_vi}` : ''))) : h('p', { class: 'muted small' }, 'Không có.'),
    h('h4', {}, `Lỗi dùng từ (${r.word_errors.length})`), r.word_errors.length ? h('ul', { class: 'small' }, ...r.word_errors.map((e) => h('li', {}, h('s', {}, e.wrong), ' → ', h('b', {}, e.right), e.explain_vi ? ` — ${e.explain_vi}` : ''))) : h('p', { class: 'muted small' }, 'Không có.'),
    r.rating ? h('div', {}, h('h4', {}, 'Đánh giá (AI)'), h('p', {}, `Độ tự nhiên: ${'★'.repeat(r.rating.naturalness)}${'☆'.repeat(5 - r.rating.naturalness)} · Khả năng truyền đạt: ${'★'.repeat(r.rating.communication)}${'☆'.repeat(5 - r.rating.communication)}`),
      h('p', { class: 'small' }, r.rating.summary_vi), r.rating.tips_vi.length ? h('ul', { class: 'small' }, ...r.rating.tips_vi.map((t) => h('li', {}, t))) : null,
      r.rating.better_phrases.length ? h('div', { class: 'small' }, 'Mẫu câu nên dùng: ', ...r.rating.better_phrases.map((p) => h('span', { class: 'chip' }, p, ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(p) }, '🔊')))) : null)
      : h('p', { class: 'tiny muted' }, r.rating_note_vi),
    h('h4', {}, 'Bài luyện tiếp theo'), h('div', { class: 'row' }, ...r.next_practice.map((x) => x.type === 'errors' ? h('a', { class: 'btn sm', href: '#/errors' }, '🧯 Sửa lỗi vừa mắc') : h('a', { class: 'btn sm', href: `#/examples?w=${x.word_id}` }, `✍️ Đặt câu với “${Vocab.byId.get(x.word_id)?.word}”`))));
}

export async function renderChat(view, params = {}, go) {
  if (!(Store.mode === 'server' && Store.ai)) {
    clear(view).append(h('div', { class: 'card' }, h('h2', {}, '🤖 AI Conversation Partner'),
      h('p', {}, Store.mode === 'server' ? 'Máy chủ chưa bật AI hội thoại (cần Gemini).' : 'Hội thoại AI cần mở WebApp trong Telegram và cho phép đồng bộ với bot (API key chỉ nằm trên máy chủ).'),
      h('p', { class: 'small muted' }, 'Trong lúc chờ, bạn có thể luyện hội thoại theo kịch bản có sẵn cho 30 chủ đề – có đóng vai, gợi ý và ghi âm.'),
      h('a', { class: 'btn pri', href: '#/communication' }, '🎭 Hội thoại theo kịch bản')));
    return;
  }
  const mode = params.mode || 'daily';
  const guided = params.guided !== '0';
  let sess = null, busy = false;
  const log = h('div', { class: 'dlg chat-log' });
  const ta = h('textarea', { rows: 2, style: { width: '100%' }, placeholder: 'Trả lời bằng tiếng Anh… (gõ ? để xin gợi ý)' });
  const targets = h('div', { class: 'row' });
  const sug = h('div', { class: 'row' });
  const levelChip = h('span', { class: 'chip' }, '');
  const add = (role, text, extra = {}) => {
    const line = h('div', { class: `line ${role === 'user' ? 'me' : ''}` }, h('b', {}, role === 'user' ? 'Bạn' : 'Partner'), text,
      role === 'ai' ? h('button', { class: 'btn sm', style: { marginLeft: '6px' }, onclick: () => Pron.speak(text) }, '🔊') : null);
    log.append(line);
    if (extra.corrections && extra.corrections.length) log.append(h('div', { class: 'card fbk bad small' }, h('b', {}, '✏️ Sửa lỗi: '), ...extra.corrections.map((c) => h('div', {}, h('s', {}, c.wrong), ' → ', h('b', {}, c.right), c.explain_vi ? ` (${c.explain_vi})` : '')), extra.retry ? h('div', {}, '👉 Hãy thử nói lại câu của bạn cho đúng.') : null));
    if (extra.hint_vi) log.append(h('div', { class: 'card small' }, `💡 ${extra.hint_vi}`));
    if (extra.used && extra.used.length) log.append(h('div', { class: 'tiny', style: { color: 'var(--ok)' } }, `✓ Dùng đúng từ mục tiêu: ${extra.used.map((u) => u.word).join(', ')}`));
    log.scrollTop = log.scrollHeight;
    if (role === 'ai') Pron.speak(text);
  };
  const start = async () => {
    try {
      const d = await Store.api('/api/v6/s/chat/start', { method: 'POST', body: JSON.stringify({ mode, guided }) });
      sess = d.session;
      clear(targets).append(h('span', { class: 'tiny muted' }, 'Từ nên dùng:'), ...sess.targets.map((t) => h('span', { class: 'chip', title: Vocab.byId.get(t.word_id)?.meaning_vi }, t.word)));
      levelChip.textContent = `Trình độ: ${sess.level}`;
      add('ai', sess.reply);
    } catch (e) { toast(e.message); }
  };
  const send = async (text) => {
    text = (text || ta.value).trim();
    if (!text || busy || !sess) return;
    busy = true; ta.value = ''; add('user', text);
    const wait = h('div', { class: 'tiny muted' }, 'Partner đang trả lời…'); log.append(wait);
    try {
      const d = await Store.api('/api/v6/s/chat/turn', { method: 'POST', body: JSON.stringify({ id: sess.id, text }) });
      wait.remove();
      const t = d.turn;
      add('ai', t.reply, t);
      levelChip.textContent = `Trình độ: ${t.level}`;
      clear(sug).append(...(t.suggestions || []).map((s) => h('button', { class: 'chip', onclick: () => { ta.value = s; ta.focus(); } }, s)));
      for (const u of t.used || []) Store.state.events.push({ ts: Date.now() / 1000, word_id: u.word_id, activity: 'chat_use', correct: 1, rt_ms: null, confidence: null, hint: 0, self: 0, interval_before: Store.rec(u.word_id)?.interval_days ?? null });
      if ((t.corrections || []).length) Store.refreshErrors();
    } catch (e) { wait.remove(); toast(e.message); }
    busy = false;
  };
  const end = async () => {
    if (!sess) return;
    try {
      const d = await Store.api('/api/v6/s/chat/end', { method: 'POST', body: JSON.stringify({ id: sess.id }) });
      Store.state.chats.done = (Store.state.chats.done || 0) + 1;
      view.append(reportView(d.report));
      endBtn.disabled = true; ta.disabled = true;
    } catch (e) { toast(e.message); }
  };
  ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } });
  const mic = h('button', { class: 'btn', onclick: async () => { try { const a = await recognize(Store.state.settings.accent === 'uk' ? 'en-GB' : 'en-US'); if (a[0]) send(a[0]); } catch (e) { toast(`${e.message} – hãy gõ câu.`); } } }, '🎙️');
  const endBtn = h('button', { class: 'btn', onclick: end }, '🏁 Kết thúc & xem báo cáo');
  Store.state.chats.started = (Store.state.chats.started || 0) + 1;
  clear(view).append(h('div', { class: 'card' }, h('h2', {}, '🤖 AI Conversation Partner'),
    h('div', { class: 'tabs' }, ...MODES.map(([k, l]) => h('button', { class: k === mode ? 'on' : '', onclick: () => go(`#/chat?mode=${k}&guided=${guided ? 1 : 0}`) }, l))),
    h('div', { class: 'row' }, h('button', { class: `btn sm ${guided ? 'pri' : ''}`, onclick: () => go(`#/chat?mode=${mode}&guided=1`) }, '🧭 Guided – có gợi ý'), h('button', { class: `btn sm ${!guided ? 'pri' : ''}`, onclick: () => go(`#/chat?mode=${mode}&guided=0`) }, '🗣️ Free speaking'), levelChip),
    h('p', { class: 'tiny muted' }, 'AI đóng vai người đối thoại, không trả lời thay bạn. Khi bí, gõ “?” hoặc “gợi ý”. Lỗi được giải thích bằng tiếng Việt và lưu vào bản đồ lỗi. Mỗi giờ có giới hạn số lượt.'), targets),
    h('div', { class: 'card', style: { marginTop: '10px' } }, log, sug, h('div', { class: 'row', style: { marginTop: '8px' } }, ta), h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => send() }, 'Gửi'), mic, h('button', { class: 'btn', onclick: () => send('?') }, '💡 Gợi ý'), endBtn)));
  start();
}
