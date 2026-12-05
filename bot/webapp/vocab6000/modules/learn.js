// Màn "Học từ": mỗi lần một từ, chữ to, nút chấm điểm cố định ở đáy
import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { todaySession } from './statistics.js';
import { poolFor } from './flashcards.js';
import { getExtra } from './enrich.js';
import { Pron } from './pronunciation.js';
import { h, clear, cefrChip, norm, toast, pct } from './util.js';

const GRADES_NEW = [['again', 'Chưa nhớ', 'học lại'], ['hard', 'Hơi khó', 'ôn sớm'], ['good', 'Nhớ rồi', ''], ['easy', 'Quá dễ', 'ôn muộn']];
const GRADES_OLD = [['again', 'Quên', 'học lại'], ['hard', 'Khó', 'ôn sớm'], ['good', 'Nhớ', ''], ['easy', 'Dễ', 'ôn muộn']];

function ipa(w) {
  const parts = [];
  if (w.ipa_uk) parts.push(`🇬🇧 ${w.ipa_uk}`);
  if (w.ipa_us && w.ipa_us !== w.ipa_uk) parts.push(`🇺🇸 ${w.ipa_us}`);
  return parts.length ? h('div', { class: 'ipa' }, parts.join('   ')) : null;
}

function sayBtns(text) {
  return h('div', { class: 'say2' },
    h('button', { class: 'btn sm', onclick: () => Pron.speak(text, { accent: 'uk' }) }, '🔊 Anh-Anh'),
    h('button', { class: 'btn sm', onclick: () => Pron.speak(text, { accent: 'us' }) }, '🔊 Anh-Mỹ'));
}

async function idsFor(params) {
  const set = params.set || 'today';
  if (params.ids) return params.ids.split(',').filter((id) => Vocab.byId.has(id));
  if (set === 'today' || set === 'new' || set === 'due') {
    if (!params.topic) {
      const s = await todaySession();
      if (set === 'due') return s.due;
      if (set === 'new') return s.fresh;
      return [...s.due, ...s.fresh];
    }
  }
  const ids = await poolFor({ set, topic: params.topic, cefr: params.cefr });
  return set === 'new' ? ids.slice(0, Number(Store.state.settings.daily_goal || 20)) : ids;
}

export async function renderLearn(view, params = {}, go) {
  const all = await idsFor(params);
  const ids = all.slice(0, Math.min(100, Number(params.n || 50)));
  const words = await Vocab.words(ids);
  document.body.classList.add('learning');
  const exit = () => { document.body.classList.remove('learning'); go('#/dashboard'); };

  if (!words.length) {
    clear(view).append(h('div', { class: 'card empty' }, h('div', { class: 'em' }, '🎉'), h('h2', {}, 'Không còn từ nào ở đây'),
      h('p', { class: 'muted' }, params.set === 'due' ? 'Bạn đã ôn hết các từ đến hạn.' : 'Bạn đã học đủ từ mới cho hôm nay.'),
      h('div', { class: 'col' }, h('a', { class: 'btn pri big', href: '#/recall?src=mixed' }, '🧠 Luyện tự nhớ lại'), h('a', { class: 'btn block', href: '#/dashboard', onclick: () => document.body.classList.remove('learning') }, '🏠 Về trang Hôm nay'))));
    return;
  }

  let i = 0;
  const tally = { again: 0, hard: 0, good: 0, easy: 0 };
  const head = h('div', { class: 'lhead' }, h('button', { class: 'icon-btn', 'aria-label': 'Thoát', onclick: exit }, '✕'), h('div', { class: 'bar' }, h('i', { style: { width: '0%' } })), h('span', { class: 'cnt' }, ''));
  const stage = h('div', {});
  let gradebar = null;
  const dropBar = () => { if (gradebar) { gradebar.remove(); gradebar = null; } };
  clear(view).append(head, stage);

  const show = () => {
    dropBar();
    head.querySelector('.bar i').style.width = `${pct(i, words.length)}%`;
    head.querySelector('.cnt').textContent = `${Math.min(i + 1, words.length)} / ${words.length}`;
    if (i >= words.length) return finish();
    const w = words[i];
    const isNew = !(Store.rec(w.id) || {}).reviews;
    const card = h('div', { class: 'lcard' });
    stage.replaceChildren(card);
    window.scrollTo(0, 0);
    if (isNew) { reveal(card, w, true, null); Pron.speak(w.word); return; }
    // Ôn tập: nhìn từ → tự nhớ nghĩa → (tuỳ chọn) gõ → xem đáp án
    const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'done', placeholder: 'Gõ nghĩa tiếng Việt…', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); input.blur(); go2(); } } });
    const go2 = () => reveal(card, w, false, input.value.trim());
    card.append(h('span', { class: 'tag due kind' }, 'ÔN TẬP'), h('div', { class: 'word' }, w.word), ipa(w), sayBtns(w.word),
      h('div', { class: 'meta' }, cefrChip(w.cefr), h('span', { class: 'chip' }, (w.part_of_speech || []).join(', ') || '—')),
      h('p', { class: 'muted small', style: { marginTop: '10px' } }, 'Nhớ lại nghĩa của từ này rồi bấm Xem đáp án.'),
      h('div', { class: 'answer' }, h('label', {}, 'Gõ nghĩa để tự kiểm tra (không bắt buộc)'), input),
      h('button', { class: 'btn pri big reveal-btn', onclick: go2 }, '👁 Xem đáp án'));
  };

  async function reveal(card, w, isNew, typed) {
    let verdict = null;
    if (typed) {
      const ok = [w.meaning_vi, ...(w.additional_meanings || [])].some((t) => norm(t).split(/[;,/]/).some((p) => { p = p.trim(); const n = norm(typed); return p && (n === p || (n.length >= 3 && (p.includes(n) || n.includes(p)))); }));
      verdict = h('div', { class: `verdict ${ok ? 'ok' : 'no'}` }, ok ? '✓ Đúng rồi!' : `✗ Bạn gõ: ${typed}`);
    }
    const extra = await getExtra(w).catch(() => null);
    const exEn = w.example_en || extra?.example_en, exVi = w.example_vi || extra?.example_vi, ctx = w.example_context || extra?.example_context;
    card.replaceChildren(
      isNew ? h('span', { class: 'tag new kind' }, 'TỪ MỚI') : verdict,
      h('div', { class: 'word' }, w.word), ipa(w), sayBtns(w.word),
      h('div', { class: 'meta' }, cefrChip(w.cefr), h('span', { class: 'chip' }, (w.part_of_speech || []).join(', ') || '—'), h('span', { class: 'chip' }, `${Vocab.topic(w.topic_id)?.icon || ''} ${Vocab.topic(w.topic_id)?.name_vi || ''}`)),
      h('div', { class: 'mean' }, w.meaning_vi),
      w.additional_meanings?.length ? h('div', { class: 'more-mean' }, 'Nghĩa khác: ', w.additional_meanings.join('; ')) : null,
      exEn ? h('div', { class: 'ex' }, h('div', { class: 'hdr' }, h('span', {}, 'Ví dụ'), h('button', { class: 'btn sm', onclick: () => Pron.speak(exEn) }, '🔊')), h('div', { class: 'en' }, exEn), exVi ? h('div', { class: 'vi' }, exVi) : null, ctx ? h('div', { class: 'ctx' }, `Tình huống: ${ctx}`) : null) : null,
      extra?.collocations?.length ? h('div', { class: 'extra' }, h('b', {}, 'Cụm hay gặp: '), extra.collocations.slice(0, 4).join(' · ')) : null,
      w.related_phrases?.length ? h('div', { class: 'extra' }, h('b', {}, 'Liên quan: '), w.related_phrases.slice(0, 4).join(' · ')) : null,
      h('div', { style: { marginTop: '14px' } }, h('a', { class: 'small', href: `#/word/${w.id}`, onclick: () => { document.body.classList.remove('learning'); dropBar(); } }, 'Xem chi tiết từ →')));
    gradebar = h('div', { class: 'gradebar' }, h('div', { class: 'in' }, h('div', { class: 'q' }, isNew ? 'Bạn nhớ từ này đến đâu?' : 'Bạn đã nhớ ra chưa?'),
      h('div', { class: 'gb' }, ...(isNew ? GRADES_NEW : GRADES_OLD).map(([g, label, hint]) => h('button', { class: `g-${g}`, onclick: async (e) => {
        e.currentTarget.disabled = true;
        try {
          await Store.review(w.id, g);
          // Chế độ đồng bộ: máy chủ (DB trên máy) tự cộng thống kê ngày; cập nhật bản sao trên màn hình cho khớp
          if (Store.mode === 'server') Store.bumpDaily({ new_count: isNew ? 1 : 0, review_count: isNew ? 0 : 1, correct: g === 'again' ? 0 : 1, wrong: g === 'again' ? 1 : 0 });
          tally[g]++; i++; show();
        } catch (err) { toast(err.message || String(err)); e.currentTarget.disabled = false; }
      } }, label, hint ? h('small', {}, hint) : null)))));
    document.body.append(gradebar);
  }

  function finish() {
    dropBar();
    document.body.classList.remove('learning');
    const remembered = tally.good + tally.easy;
    const more = all.length > ids.length;
    stage.replaceChildren(h('div', { class: 'card donebox' }, h('div', { class: 'em' }, '🎉'), h('h2', {}, 'Hoàn thành!'),
      h('p', {}, `Bạn vừa học ${words.length} từ, nhớ tốt ${remembered} từ.`),
      h('div', { class: 'sumrow' }, h('span', { class: 'chip' }, `Quên ${tally.again}`), h('span', { class: 'chip' }, `Khó ${tally.hard}`), h('span', { class: 'chip' }, `Nhớ ${tally.good}`), h('span', { class: 'chip' }, `Dễ ${tally.easy}`)),
      h('div', { class: 'col' },
        words.length >= 4 ? h('a', { class: 'btn pri big', href: `#/quiz?ids=${ids.join(',')}&n=${Math.min(10, ids.length)}&start=1` }, '📝 Kiểm tra nhanh các từ vừa học') : null,
        more ? h('a', { class: 'btn block', href: `#/learn?${new URLSearchParams({ ...params, r: Date.now() })}` }, '▶ Học tiếp') : null,
        h('a', { class: 'btn block', href: '#/dashboard' }, '🏠 Về trang Hôm nay'))));
    head.querySelector('.bar i').style.width = '100%';
  }

  show();
}

export function leaveLearn() {
  document.body.classList.remove('learning');
  document.querySelectorAll('.gradebar').forEach((x) => x.remove());
}
