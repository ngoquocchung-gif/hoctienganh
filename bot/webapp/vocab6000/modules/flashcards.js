import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { statusOf, STATUS_LABEL } from './spaced-repetition.js';
import { todaySession } from './statistics.js';
import { Pron } from './pronunciation.js';
import { h, clear, shuffle, cefrChip, blankWord, norm, fmtWhen, toast } from './util.js';
import { getExtra } from './enrich.js';

export const MODES = {
  en_vi: 'English → Tiếng Việt', vi_en: 'Tiếng Việt → English', audio_en: 'Nghe → English', example: 'Ví dụ → Đoán từ', phrase: 'Cụm từ → Nghĩa',
};

export async function poolFor(params) {
  let pool = Vocab.index;
  if (params.topic) pool = pool.filter((w) => w.topic_id === params.topic);
  if (params.branch) pool = pool.filter((w) => w.branch_id === params.branch);
  if (params.cefr) pool = pool.filter((w) => w.cefr === params.cefr);
  const set = params.set || 'new';
  const now = Date.now() / 1000;
  if (params.ids) return params.ids.split(',').filter((id) => Vocab.byId.has(id));
  if (set === 'due') return pool.filter((w) => { const r = Store.rec(w.id); return r && r.reviews && r.next_review <= now; }).sort((a, b) => Store.rec(a.id).next_review - Store.rec(b.id).next_review).map((w) => w.id);
  if (set === 'weak') return pool.filter((w) => { const r = Store.rec(w.id); return r && r.reviews && (r.lapses > 0 || r.wrong > r.correct); }).sort((a, b) => (Store.rec(b.id).lapses - Store.rec(a.id).lapses) || (Store.rec(b.id).wrong - Store.rec(a.id).wrong)).map((w) => w.id);
  if (set === 'favorites') return pool.filter((w) => Store.rec(w.id)?.favorite).map((w) => w.id);
  if (set === 'random') return shuffle(pool).map((w) => w.id);
  if (set === 'today') { const s = await todaySession(); return [...s.due, ...s.fresh]; }
  const plan = await Vocab.getPlan();
  const allowed = new Set(pool.map((w) => w.id));
  return plan.order.filter((id) => allowed.has(id) && !(Store.rec(id)?.reviews));
}

function ipaLine(w) {
  return h('div', { class: 'ipa' },
    w.ipa_uk ? h('span', {}, '🇬🇧 ', w.ipa_uk, ' ') : null, w.ipa_us ? h('span', {}, ' 🇺🇸 ', w.ipa_us) : null,
    !w.ipa_uk && !w.ipa_us ? h('span', { class: 'small' }, 'Chưa có IPA đã kiểm chứng') : null);
}

function audioBtns(text) {
  return h('div', { class: 'row', style: { justifyContent: 'center' } },
    h('button', { class: 'btn sm', onclick: (e) => { e.stopPropagation(); Pron.speak(text, { accent: 'uk' }); } }, '🔊 UK'),
    h('button', { class: 'btn sm', onclick: (e) => { e.stopPropagation(); Pron.speak(text, { accent: 'us' }); } }, '🔊 US'));
}

export async function renderFlashcards(view, params, go) {
  const mode = params.mode || 'en_vi';
  const size = Math.min(100, Number(params.n || 20));
  const ids = (await poolFor(params)).slice(0, size);
  const head = h('div', { class: 'row between' },
    h('div', { class: 'row' }, h('h2', { style: { margin: 0 } }, '🃏 Flashcards'), h('span', { class: 'muted small' }, sourceLabel(params))),
    h('select', { onchange: (e) => go(withParam(params, 'mode', e.target.value)), 'aria-label': 'Chế độ thẻ' }, ...Object.entries(MODES).map(([k, v]) => h('option', { value: k, selected: k === mode }, v))));
  const sources = h('div', { class: 'tabs' }, ...[['new', 'Từ mới'], ['due', 'Đến hạn'], ['weak', 'Từ yếu'], ['random', 'Ngẫu nhiên'], ['favorites', 'Yêu thích']]
    .map(([k, v]) => h('button', { class: (params.set || 'new') === k && !params.ids ? 'on' : '', onclick: () => go(`#/flashcards?${new URLSearchParams({ ...strip(params), set: k, mode }).toString()}`) }, v)),
    h('select', { onchange: (e) => go(`#/flashcards?${new URLSearchParams({ ...strip(params), topic: e.target.value, mode }).toString()}`), 'aria-label': 'Theo chủ đề' },
      h('option', { value: '' }, 'Mọi chủ đề'), ...Vocab.topics.topics.map((t) => h('option', { value: t.id, selected: params.topic === t.id }, `${t.num}. ${t.name_vi}`))),
    h('select', { onchange: (e) => go(`#/flashcards?${new URLSearchParams({ ...strip(params), cefr: e.target.value, mode }).toString()}`), 'aria-label': 'Theo CEFR' },
      h('option', { value: '' }, 'Mọi CEFR'), ...['A1', 'A2', 'B1', 'B2', 'C1'].map((l) => h('option', { value: l, selected: params.cefr === l }, l))));
  const stage = h('div', { class: 'card' });
  clear(view).append(head, sources, stage);
  if (!ids.length) {
    stage.append(h('p', {}, '🎉 Không có thẻ nào trong nhóm này.'), h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/flashcards?set=new' }, 'Học từ mới'), h('a', { class: 'btn', href: '#/review' }, 'Ôn tập hôm nay')));
    return;
  }
  const words = await Vocab.words(ids);
  let i = 0, done = 0;
  const results = { again: 0, hard: 0, good: 0, easy: 0 };
  const showCard = () => {
    clear(stage);
    if (i >= words.length) {
      stage.append(h('h3', {}, '✅ Hoàn thành phiên học'), h('p', {}, `Đã đánh giá ${done} thẻ · Again ${results.again} · Hard ${results.hard} · Good ${results.good} · Easy ${results.easy}`),
        h('div', { class: 'row' }, h('a', { class: 'btn pri', href: '#/review' }, 'Ôn tập hôm nay'), h('a', { class: 'btn', href: `#/quiz?ids=${ids.join(',')}&n=${Math.min(20, ids.length)}` }, 'Kiểm tra các từ vừa học'), h('a', { class: 'btn', href: '#/dashboard' }, 'Dashboard')));
      return;
    }
    const w = words[i];
    const r = Store.rec(w.id);
    const prog = h('div', { class: 'row between small muted' }, h('span', {}, `Thẻ ${i + 1}/${words.length} · ${MODES[mode]}`), h('span', {}, `${STATUS_LABEL[statusOf(r)]}${r && r.reviews ? ' · ôn ' + fmtWhen(r.next_review) : ''}`));
    let effMode = mode;
    let front;
    const example = w.example_en ? blankWord(w.example_en, w.word) : null;
    const phrase = (w.speaking_examples || [])[0] || null;
    if (mode === 'example' && !example) effMode = 'en_vi';
    if (mode === 'phrase' && !phrase) effMode = 'en_vi';
    const input = h('input', { type: 'text', placeholder: effMode === 'vi_en' || effMode === 'audio_en' || effMode === 'example' ? 'Gõ từ tiếng Anh (không bắt buộc)…' : 'Gõ nghĩa tiếng Việt (không bắt buộc)…', style: { width: '100%', maxWidth: '360px' }, onkeydown: (e) => { if (e.key === 'Enter') reveal(); } });
    if (effMode === 'en_vi') front = [h('div', { class: 'big' }, w.word), ipaLine(w), h('div', {}, cefrChip(w.cefr), ' ', h('span', { class: 'chip' }, (w.part_of_speech || []).join(', ') || '—')), audioBtns(w.word)];
    else if (effMode === 'vi_en') front = [h('div', { class: 'big', style: { fontSize: '26px' } }, w.meaning_vi), h('div', {}, cefrChip(w.cefr), ' ', h('span', { class: 'chip' }, (w.part_of_speech || []).join(', ') || '—')), h('div', { class: 'muted small' }, Vocab.topic(w.topic_id).name_vi)];
    else if (effMode === 'audio_en') { front = [h('div', { class: 'big' }, '🎧'), h('div', { class: 'muted' }, 'Nghe và gõ/đoán từ'), audioBtns(w.word), h('div', { class: 'tiny muted' }, Pron.label(Store.state.settings.accent))]; setTimeout(() => Pron.speak(w.word), 200); }
    else if (effMode === 'example') front = [h('div', { style: { fontSize: '20px' } }, example), h('div', { class: 'muted small' }, w.example_vi), h('div', { class: 'tiny muted' }, w.example_context || '')];
    else front = [h('div', { style: { fontSize: '22px', fontWeight: 700 } }, phrase.en), h('div', { class: 'muted small' }, 'Cụm/câu này nghĩa là gì?'), audioBtns(phrase.en)];
    if (effMode !== mode) front.unshift(h('div', { class: 'tiny muted' }, 'Từ này chưa có ví dụ/cụm phù hợp nên hiển thị dạng English → Tiếng Việt.'));
    const fc = h('div', { class: 'fc' }, ...front, input, h('button', { class: 'btn pri', onclick: () => reveal() }, '👁 Lật thẻ'));
    stage.append(prog, fc);
    setTimeout(() => input.focus({ preventScroll: true }), 50);
    async function reveal() {
      const typed = input.value.trim();
      let verdict = null;
      if (typed) {
        const target = effMode === 'vi_en' || effMode === 'audio_en' || effMode === 'example' ? [w.word] : [w.meaning_vi, ...(w.additional_meanings || [])];
        const ok = target.some((t) => norm(t).split(/[;,]/).some((p) => p.trim() && (norm(typed) === p.trim() || p.trim().includes(norm(typed)) && norm(typed).length >= 3)));
        verdict = h('div', { class: ok ? 'chip' : 'chip', style: { background: ok ? 'var(--ok)' : 'var(--bad)', color: '#fff', border: 0 } }, ok ? '✓ Khớp đáp án' : `✗ Bạn gõ: ${typed}`);
      }
      const extra = await getExtra(w);
      clear(fc).append(
        verdict,
        h('div', { class: 'big' }, w.word), ipaLine(w), audioBtns(w.word),
        h('div', {}, cefrChip(w.cefr), ' ', h('span', { class: 'chip' }, (w.part_of_speech || []).join(', ') || '—')),
        h('div', { style: { fontSize: '20px', fontWeight: 700 } }, w.meaning_vi), w.additional_meanings.length ? h('div', { class: 'muted small' }, w.additional_meanings.join('; ')) : null,
        effMode === 'phrase' && phrase ? h('div', { class: 'small' }, `🧩 ${phrase.en} — ${phrase.vi}`) : null,
        (w.example_en || extra?.example_en) ? h('div', { class: 'small' }, `💬 ${w.example_en || extra.example_en}`, h('br'), h('span', { class: 'muted' }, w.example_vi || extra.example_vi), extra && !w.example_en ? h('span', { class: 'chip tiny' }, 'AI') : null) : null,
        (w.example_context || extra?.example_context) ? h('div', { class: 'tiny muted' }, `Tình huống: ${w.example_context || extra.example_context}`) : null,
        extra?.collocations?.length ? h('div', { class: 'small' }, '🔗 ', extra.collocations.join(' · ')) : null,
        w.related_phrases?.length ? h('div', { class: 'small' }, '🧩 ', w.related_phrases.join(' · ')) : null,
        h('a', { class: 'small', href: `#/word/${w.id}` }, 'Xem chi tiết từ →'));
      const grades = h('div', { class: 'grades' },
        ...[['again', '🔁 Again', 'bad'], ['hard', '😓 Hard', 'warn'], ['good', '🙂 Good', 'ok'], ['easy', '😎 Easy', 'pri']].map(([g, label, cls]) =>
          h('button', { class: `btn ${cls}`, onclick: async () => { await Store.review(w.id, g); results[g]++; done++; i++; showCard(); } }, label)));
      stage.append(grades, h('div', { class: 'tiny muted', style: { marginTop: '6px' } }, 'Mức nhớ chỉ được cập nhật khi bạn tự đánh giá Again/Hard/Good/Easy.'));
    }
  };
  showCard();
}

function strip(p) { const o = { ...p }; delete o.mode; return Object.fromEntries(Object.entries(o).filter(([, v]) => v)); }
function withParam(p, k, v) { return `#/flashcards?${new URLSearchParams({ ...strip(p), [k]: v }).toString()}`; }
function sourceLabel(p) {
  if (p.ids) return 'Danh sách được chọn';
  const parts = [{ new: 'Từ mới', due: 'Đến hạn ôn', weak: 'Từ yếu', random: 'Ngẫu nhiên', favorites: 'Yêu thích', today: 'Hôm nay' }[p.set || 'new']];
  if (p.topic) parts.push(Vocab.topic(p.topic)?.name_vi);
  if (p.branch) parts.push(Vocab.branch(p.branch)?.name_vi);
  if (p.cefr) parts.push(p.cefr);
  return parts.filter(Boolean).join(' · ');
}

export async function renderDailyReview(view) {
  const s = await todaySession();
  const today = [...s.due, ...s.fresh];
  const topicIds = [...new Set(s.fresh.map((id) => Vocab.byId.get(id).topic_id))];
  const topicForTalk = topicIds[0] || (today[0] && Vocab.byId.get(today[0]).topic_id) || 'T01';
  const phase = s.plan.phases[s.phase - 1];
  const step = (min, title, desc, href, disabled) => h('div', { class: 'item' }, h('b', { style: { width: '70px' } }, min), h('div', { class: 'grow' }, h('div', { class: 'w' }, title), h('div', { class: 'small muted' }, desc)),
    disabled ? h('span', { class: 'chip' }, 'Không có') : h('a', { class: 'btn sm pri', href }, 'Bắt đầu'));
  clear(view).append(
    h('div', { class: 'card' }, h('h2', {}, `📅 Ngày ${s.planDay}/300 · Giai đoạn ${s.phase}: ${phase.name_vi}`),
      h('p', { class: 'muted small' }, `${phase.name_en} · Trọng tâm ${phase.focus} · ${s.plan.note}`),
      h('div', { class: 'grid g4' },
        stat(s.due.length, 'Từ đến hạn ôn'), stat(`${s.learnedToday}/${s.quota}`, 'Từ mới hôm nay'), stat(s.goal, 'Mục tiêu/ngày'), stat(s.fresh.length, 'Từ mới còn lại')),
      s.reason ? h('p', { class: 'chip', style: { background: 'var(--warn)', color: '#fff', border: 0, marginTop: '10px' } }, `⚠️ ${s.reason}`) : null),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Lịch học đề xuất 45–60 phút'),
      h('div', { class: 'list' },
        step('10 phút', 'Ôn từ cũ', `${s.due.length} từ đến hạn theo SM-2`, '#/flashcards?set=due', !s.due.length),
        step('15 phút', 'Học từ mới', `${s.fresh.length} từ mới theo lộ trình`, `#/flashcards?ids=${s.fresh.join(',')}`, !s.fresh.length),
        step('10 phút', 'Nghe và phát âm', 'Nghe từ, cụm từ và chọn đáp án', `#/listening?ids=${today.join(',')}`, !today.length),
        step('10 phút', 'Luyện câu', 'Nghe mẫu, thu âm, shadowing', `#/speaking?ids=${today.join(',')}`, !today.length),
        step('10–15 phút', 'Hội thoại và kiểm tra', `${Vocab.topic(topicForTalk).name_vi} + bài kiểm tra ngắn`, `#/communication?topic=${topicForTalk}`, false),
        step('', 'Kiểm tra ngắn 10 câu', 'Củng cố các từ hôm nay', `#/quiz?ids=${today.join(',')}&n=10`, today.length < 4))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Từ của hôm nay'),
      h('div', { class: 'row' }, ...(await Vocab.words(today.slice(0, 60))).map((w) => h('a', { class: 'chip', href: `#/word/${w.id}` }, cefrChip(w.cefr), w.word))),
      today.length ? null : h('p', { class: 'muted' }, 'Bạn đã hoàn thành mục tiêu hôm nay. Hãy luyện nghe, nói hoặc làm quiz.')));
}

function stat(v, label) { return h('div', { class: 'card stat' }, h('b', {}, v), h('span', {}, label)); }

export function quickToast(msg) { toast(msg); }
