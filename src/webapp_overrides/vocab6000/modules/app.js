// English AI Tutor app – vỏ giao diện mới cho 6000 từ Mindmap (thay modules/app.js gốc khi build app)
import { Vocab } from './vocabulary.js';
import { Store } from './storage.js';
import { statusOf, masteryLevel, STATUS_LABEL } from './spaced-repetition.js';
import { byTopic, byBranch } from './statistics.js';
import { Pron } from './pronunciation.js';
import { mountSearch } from './search.js';
import { createMindmap } from './mindmap.js';
import { renderFlashcards, renderDailyReview } from './flashcards.js';
import { renderQuiz } from './quiz.js';
import { renderListening } from './listening.js';
import { renderSpeaking } from './speaking.js';
import { renderCommunication } from './conversation.js';
import { renderAnalytics, renderFavorites } from './dashboard.js';
import { getExtra } from './enrich.js';
import { renderRecall } from './recall.js';
import { renderReverse, modeTabs } from './reverse.js';
import { renderSemantic } from './semantic.js';
import { renderPalace } from './palace.js';
import { renderKnowledge } from './knowledge.js';
import { renderContrast } from './contrast.js';
import { renderErrors } from './errors.js';
import { renderExamples } from './examples.js';
import { renderPronLab } from './pronlab.js';
import { renderProgressive } from './plisten.js';
import { renderChat } from './chat.js';
import { renderPlacement } from './placement.js';
import { renderSession, renderWeekly } from './session.js';
import { renderInsights, renderChallenge } from './smartdash.js';
import { smartWordCard } from './wordsmart.js';
import { renderHome, wordRow, topicRow, practiceTiles } from './home.js';
import { renderLearn, leaveLearn } from './learn.js';
import { h, clear, toast, modal, cefrChip, bar, pct, fmtWhen } from './util.js';

const TABS = [['dashboard', '🏠', 'Hôm nay'], ['topics', '📚', 'Chủ đề'], ['mindmap', '🗺️', 'Mindmap'], ['more', '🎯', 'Luyện tập'], ['analytics', '📈', 'Tiến độ']];
const TAB_OF = { dashboard: 'dashboard', learn: 'dashboard', session: 'dashboard', review: 'dashboard', topics: 'topics', topic: 'topics', word: 'topics',
  mindmap: 'mindmap', reverse: 'mindmap', semantic: 'mindmap', palace: 'mindmap', mymap: 'mindmap', analytics: 'analytics', weekly: 'analytics', insights: 'analytics', favorites: 'analytics' };
const ROOTS = new Set(TABS.map(([k]) => k));
const TITLES = {
  dashboard: 'Học 6000 từ', learn: 'Học từ', topics: '30 chủ đề', topic: 'Chủ đề', word: 'Chi tiết từ', mindmap: 'Mindmap', more: 'Luyện tập', analytics: 'Tiến độ',
  session: 'Lộ trình hôm nay', review: 'Từ của hôm nay', flashcards: 'Thẻ từ', quiz: 'Kiểm tra', listening: 'Luyện nghe', speaking: 'Luyện nói', communication: 'Giao tiếp',
  recall: 'Tự nhớ lại', reverse: 'Tái tạo mindmap', semantic: 'Mạng từ liên quan', palace: 'Cung điện trí nhớ', mymap: 'Bản đồ kiến thức', contrast: 'Phân biệt từ dễ nhầm',
  examples: 'Tự đặt câu', pronlab: 'Phòng phát âm', plisten: 'Nghe 5 cấp độ', chat: 'Hội thoại với AI', errors: 'Sửa lỗi hay sai', weekly: 'Báo cáo tuần',
  insights: 'Chỉ số học tập', placement: 'Kiểm tra đầu vào', challenge: 'Thử thách 60 giây', favorites: 'Từ yêu thích', settings: 'Cài đặt',
};
// Trang "Luyện tập": mọi công cụ chia theo MỤC ĐÍCH học (tên Việt dễ hiểu + tên tiếng Anh phụ + mô tả lợi ích).
// [icon, tên Việt, tên Anh, công dụng, đường dẫn] – chỉ là phân nhóm giao diện, thuật toán/route giữ nguyên.
const MORE = [
  ['Luyện hằng ngày', 'Bắt đầu ở đây nếu chỉ có 10–15 phút', [
    ['🃏', 'Thẻ từ', 'Flashcards', 'Lật thẻ theo chủ đề, tự chấm nhớ/quên', '#/flashcards'],
    ['📅', 'Ôn từ hôm nay', 'Daily Review', 'Danh sách từ mới và từ đến hạn của ngày', '#/review'],
    ['📆', 'Buổi học trọn gói', 'Learning Session', 'Lộ trình 45–60 phút: học, ôn, nghe, nói', '#/session'],
    ['💬', 'Giao tiếp', 'Communication Practice', 'Mẫu câu và hội thoại theo chủ đề', '#/communication']]],
  ['Ghi nhớ', 'Biến từ mới thành trí nhớ dài hạn', [
    ['🧠', 'Tự nhớ lại', 'Active Recall', 'Nhìn nghĩa, gõ lại từ – cách nhớ lâu nhất', '#/recall?src=mixed'],
    ['🏛️', 'Cung điện trí nhớ', 'Memory Palace', 'Gắn từ vào hình ảnh và vị trí quen thuộc', '#/palace'],
    ['🧩', 'Tái tạo mindmap', 'Reverse Mindmap', 'Tự xếp từ vào đúng nhánh của chủ đề', '#/reverse'],
    ['⚖️', 'Phân biệt từ dễ nhầm', 'Contrast Learning', 'So sánh từng cặp từ hay dùng sai', '#/contrast']]],
  ['Nghe và Phát âm', 'Nghe rõ, nói đúng', [
    ['🎧', 'Phòng nghe', 'Listening Lab', 'Nghe từ và câu, chọn đáp án đúng', '#/listening'],
    ['🎚️', 'Nghe 5 cấp độ', 'Progressive Listening', 'Từ chậm, rõ đến tốc độ tự nhiên', '#/plisten'],
    ['🔬', 'Phòng phát âm', 'Pronunciation Lab', 'Chấm phát âm, luyện nhại theo (shadowing)', '#/pronlab'],
    ['🗣️', 'Luyện nói', 'Speaking Lab', 'Nghe mẫu, thu âm và so sánh', '#/speaking']]],
  ['Tư duy và Kiến thức', 'Dùng từ trong ngữ cảnh của riêng bạn', [
    ['🕸️', 'Mạng từ liên quan', 'Semantic Network', 'Đồng nghĩa, trái nghĩa, cụm từ đi kèm', '#/semantic'],
    ['🧭', 'Bản đồ kiến thức', 'My Knowledge Map', 'Thấy mình đã vững chủ đề nào', '#/mymap'],
    ['✍️', 'Tự đặt câu', 'Personal Examples', 'Viết câu về cuộc sống của bạn với từ mới', '#/examples'],
    ['🤖', 'Hội thoại với AI', 'AI Conversation', 'Trò chuyện theo chủ đề, dùng từ vừa học', '#/chat']]],
  ['Kiểm tra và Phân tích', 'Biết mình đang ở đâu, yếu chỗ nào', [
    ['📝', 'Kiểm tra', 'Quiz & Tests', 'Trắc nghiệm, điền từ, nghe chọn', '#/quiz'],
    ['⚡', 'Thử thách 60 giây', 'Challenge', 'Trả lời nhanh nhất có thể', '#/challenge'],
    ['🧪', 'Kiểm tra đầu vào', 'Placement Test', 'Bỏ qua phần đã biết, học đúng trình độ', '#/placement'],
    ['🧯', 'Sửa lỗi hay sai', 'Error Intelligence', 'Ôn lại đúng những từ bạn hay nhầm', '#/errors'],
    ['🗓️', 'Báo cáo tuần', 'Weekly Review', 'Tổng kết 7 ngày và việc nên làm tiếp', '#/weekly'],
    ['📐', 'Chỉ số học tập', 'Learning Analytics', 'Tốc độ học, độ nhớ, dự báo ôn tập', '#/insights']]],
  ['Khác', '', [
    ['★', 'Từ yêu thích', 'Favorites', 'Các từ bạn đã đánh dấu sao', '#/favorites'],
    ['⚙️', 'Cài đặt', 'Settings', 'Mục tiêu/ngày, giọng đọc, tốc độ, sao lưu', '#/settings']]],
];

const wv = window.AppWebView;
let view, titleEl, backBtn;

function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

function applyTheme() {
  const pref = Store.prefs.theme || 'auto';
  let theme = pref;
  if (pref === 'auto') theme = (wv && wv.colorScheme) || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
}

function shell() {
  const input = h('input', { type: 'search', placeholder: 'Tìm từ tiếng Anh hoặc nghĩa tiếng Việt…', 'aria-label': 'Tìm kiếm', enterkeyhint: 'search' });
  const results = h('div', { class: 'results', hidden: true });
  titleEl = h('h1', {}, '');
  backBtn = h('button', { class: 'icon-btn', 'aria-label': 'Quay lại', hidden: true, onclick: () => { if (history.length > 1) history.back(); else go('#/dashboard'); } }, '←');
  const searchBtn = h('button', { class: 'icon-btn', 'aria-label': 'Tìm từ', onclick: () => { const on = document.body.classList.toggle('searching'); if (on) setTimeout(() => input.focus(), 30); else { input.value = ''; results.hidden = true; } } }, '🔎');
  const themeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Đổi sáng/tối', onclick: () => { const cur = document.documentElement.dataset.theme; Store.setPref('theme', cur === 'dark' ? 'light' : 'dark'); applyTheme(); } }, '🌓');
  const top = h('header', { class: 'top' }, backBtn, titleEl, searchBtn, themeBtn);
  const sbar = h('div', { class: 'searchbar' }, h('div', { class: 'search' }, input, results));
  view = h('main', { class: 'view', id: 'view' });
  const bottom = h('nav', { class: 'bottom', 'aria-label': 'Điều hướng' }, ...TABS.map(([k, ic, t]) => h('a', { href: `#/${k}`, 'data-k': k }, h('b', {}, ic), t)));
  document.body.replaceChildren(h('div', { class: 'app' }, h('div', { class: 'main' }, top, sbar, view)), bottom);
  mountSearch(input, results, (href) => { document.body.classList.remove('searching'); go(href); });
}

function parse() {
  const raw = location.hash.replace(/^#\/?/, '') || 'dashboard';
  const [path, qs] = raw.split('?');
  const parts = path.split('/');
  return { name: parts[0] || 'dashboard', arg: parts[1], params: Object.fromEntries(new URLSearchParams(qs || '')) };
}

async function route() {
  const { name, arg, params } = parse();
  Pron.stop();
  leaveLearn();
  document.body.classList.remove('searching');
  const tab = TAB_OF[name] || 'more';
  document.querySelectorAll('.bottom [data-k]').forEach((a) => a.classList.toggle('on', a.dataset.k === tab));
  titleEl.textContent = TITLES[name] || '6000 từ';
  backBtn.hidden = ROOTS.has(name);
  clear(view).append(h('p', { class: 'muted' }, 'Đang tải…'));
  window.scrollTo(0, 0);
  try {
    document.body.classList.toggle('focus', params.focus === '1');
    if (params.focus === '1') document.body.append(h('a', { class: 'btn focus-exit', href: '#/dashboard', onclick: () => document.querySelectorAll('.focus-exit').forEach((x) => x.remove()) }, '✕ Thoát'));
    else document.querySelectorAll('.focus-exit').forEach((x) => x.remove());
    if (name === 'dashboard') await renderHome(view);
    else if (name === 'learn') await renderLearn(view, params, go);
    else if (name === 'mindmap') renderMindmap(params);
    else if (name === 'session') await renderSession(view, params, go);
    else if (name === 'recall') await renderRecall(view, params, go);
    else if (name === 'reverse') await renderReverse(view, params, go);
    else if (name === 'semantic') await renderSemantic(view, params, go);
    else if (name === 'palace') await renderPalace(view, params, go);
    else if (name === 'mymap') await renderKnowledge(view, params, go);
    else if (name === 'contrast') await renderContrast(view, params, go);
    else if (name === 'examples') await renderExamples(view, params, go);
    else if (name === 'pronlab') await renderPronLab(view, params, go);
    else if (name === 'plisten') await renderProgressive(view, params, go);
    else if (name === 'chat') await renderChat(view, params, go);
    else if (name === 'errors') await renderErrors(view, params, go);
    else if (name === 'weekly') await renderWeekly(view, params, go);
    else if (name === 'insights') await renderInsights(view, params, go);
    else if (name === 'placement') await renderPlacement(view, params, go);
    else if (name === 'challenge') await renderChallenge(view, params, go);
    else if (name === 'topics') renderTopics();
    else if (name === 'topic') await renderTopic(arg, params);
    else if (name === 'word') await renderWord(arg);
    else if (name === 'communication') await renderCommunication(view, params, go);
    else if (name === 'listening') await renderListening(view, params, go);
    else if (name === 'speaking') await renderSpeaking(view, params, go);
    else if (name === 'flashcards') await renderFlashcards(view, params, go);
    else if (name === 'review') await renderDailyReview(view);
    else if (name === 'quiz') await renderQuiz(view, params, go);
    else if (name === 'analytics') { await renderAnalytics(view, params, go); view.prepend(h('div', { class: 'tiles', style: { marginBottom: '14px' } }, ...[['🗓️', 'Báo cáo tuần', '#/weekly'], ['🧭', 'Bản đồ kiến thức', '#/mymap'], ['📐', 'Chỉ số học', '#/insights']].map(([ic, t, href]) => h('a', { class: 'tile', href, style: { minHeight: '76px' } }, h('div', { class: 'ti' }, ic), h('b', {}, t))))); }
    else if (name === 'favorites') await renderFavorites(view);
    else if (name === 'settings') await renderSettings();
    else if (name === 'more') renderMore();
    else go('#/dashboard');
    if (TITLES[name] === undefined && view.querySelector('h2')) titleEl.textContent = view.querySelector('h2').textContent;
  } catch (e) {
    console.error(e);
    clear(view).append(h('div', { class: 'card' }, h('h3', {}, 'Có lỗi khi tải màn hình'), h('p', { class: 'small muted' }, String(e.message || e)), h('a', { class: 'btn', href: '#/dashboard' }, 'Về trang Hôm nay')));
  }
}

function renderMindmap(params) {
  const holder = h('div');
  clear(view).append(modeTabs('mindmap'), holder);
  createMindmap(holder, { go, focus: params.focus === '1' ? undefined : params.focus });
  const bars = holder.querySelectorAll('.mm-tools');
  if (bars[1]) { const d = h('details', { class: 'mm-filters' }, h('summary', {}, '⚙️ Bộ lọc: cấp độ, trạng thái, chủ đề')); bars[1].before(d); d.append(bars[1]); }
}

function renderMore() {
  clear(view).append(h('p', { class: 'muted small more-intro' }, 'Chọn công cụ theo mục đích. Mọi công cụ dùng chung tiến độ và lịch ôn của bạn.'));
  for (const [title, note, items] of MORE) {
    view.append(h('div', { class: 'tool-group' },
      h('div', { class: 'tg-head' }, h('h3', {}, title), note ? h('span', {}, note) : null),
      h('div', { class: 'tool-list' }, ...items.map(([ic, vi, en, desc, href]) => h('a', { class: 'tool', href },
        h('span', { class: 'tool-ic', 'aria-hidden': 'true' }, ic),
        h('span', { class: 'tool-tx' }, h('b', {}, vi, h('small', { class: 'en' }, en)), h('span', {}, desc)),
        h('span', { class: 'tool-go', 'aria-hidden': 'true' }, '›'))))));
  }
}

function renderTopics() {
  const tp = byTopic();
  clear(view).append(h('p', { class: 'muted small', style: { margin: '2px 4px 6px' } }, 'Chọn một chủ đề để học từ mới, ôn tập hoặc xem trên mindmap.'));
  for (const [g, name] of Object.entries(Vocab.topics.groups)) {
    view.append(h('div', { class: 'group-title' }, name), h('div', { class: 'list' }, ...Vocab.topics.topics.filter((t) => t.group === g).map((t) => topicRow(t, tp))));
  }
}

async function renderTopic(tid, params) {
  const t = Vocab.topic(tid);
  if (!t) { go('#/topics'); return; }
  titleEl.textContent = `${t.icon} ${t.name_vi}`;
  const words = await Vocab.topicWords(tid);
  const branch = params.branch || '';
  const list = h('div', { class: 'list' });
  const filter = { q: '', cefr: '', status: '' };
  const now = Date.now() / 1000;
  const dueN = words.filter((w) => { const r = Store.rec(w.id); return r && r.reviews && r.next_review <= now; }).length;
  const draw = () => {
    clear(list);
    const ws = words.filter((w) => (!branch || w.branch_id === branch) && (!filter.cefr || w.cefr === filter.cefr) && (!filter.status || statusOf(Store.rec(w.id)) === filter.status) && (!filter.q || w.word.toLowerCase().includes(filter.q) || w.meaning_vi.toLowerCase().includes(filter.q)));
    list.append(...ws.slice(0, 300).map((w) => { const st = statusOf(Store.rec(w.id)); return wordRow(w, st === 'new' ? cefrChip(w.cefr) : h('span', { class: 'tag' }, STATUS_LABEL[st])); }));
    if (!ws.length) list.append(h('p', { class: 'muted' }, 'Không có từ phù hợp bộ lọc.'));
  };
  const tp = byTopic()[tid];
  const filters = h('details', { class: 'more' }, h('summary', {}, '🔎 Lọc danh sách từ'),
    h('div', { class: 'col' },
      h('input', { type: 'search', placeholder: 'Tìm trong chủ đề…', oninput: (e) => { filter.q = e.target.value.toLowerCase(); draw(); } }),
      h('div', { class: 'row' },
        h('select', { onchange: (e) => { filter.cefr = e.target.value; draw(); } }, h('option', { value: '' }, 'Mọi cấp độ'), ...['A1', 'A2', 'B1', 'B2', 'C1'].map((l) => h('option', { value: l }, l))),
        h('select', { onchange: (e) => { filter.status = e.target.value; draw(); } }, h('option', { value: '' }, 'Mọi trạng thái'), ...Object.entries(STATUS_LABEL).map(([k, v]) => h('option', { value: k }, v))))));
  clear(view).append(
    h('div', { class: 'card' },
      h('div', { class: 'row', style: { gap: '14px', flexWrap: 'nowrap' } }, h('div', { style: { fontSize: '44px' } }, t.icon), h('div', {}, h('h2', { style: { margin: 0 } }, `${t.num}. ${t.name_vi}`), h('div', { class: 'muted small' }, `${t.name_en} · ${t.count} từ`))),
      h('div', { class: 'row between small', style: { marginTop: '12px' } }, h('span', {}, `Đã học ${tp.learned} · nhớ chắc ${tp.mastered}`), h('b', {}, `${pct(tp.learned, t.count)}%`)), bar(tp.learned, t.count),
      h('div', { class: 'col', style: { marginTop: '14px' } },
        h('a', { class: 'btn pri big', href: `#/learn?set=new&topic=${tid}` }, '▶ Học từ mới chủ đề này'),
        dueN ? h('a', { class: 'btn block', href: `#/learn?set=due&topic=${tid}` }, `🔁 Ôn ${dueN} từ đến hạn`) : null),
      h('div', { class: 'tiles', style: { marginTop: '12px' } }, ...[['💬', 'Giao tiếp', `#/communication?topic=${tid}`], ['🎧', 'Nghe', `#/listening?topic=${tid}`], ['📝', 'Kiểm tra', `#/quiz?topic=${tid}&start=1`],
        ['🗺️', 'Mindmap', `#/mindmap?focus=${tid}`], ['🧩', 'Tái tạo', `#/reverse?t=${tid}`], ['🃏', 'Thẻ từ', `#/flashcards?topic=${tid}`]].map(([ic, l, href]) => h('a', { class: 'tile', href, style: { minHeight: '70px', alignItems: 'center', textAlign: 'center' } }, h('div', { class: 'ti' }, ic), h('b', {}, l))))),
    h('div', { class: 'tabs', style: { marginTop: '16px' } }, h('button', { class: branch ? '' : 'on', onclick: () => go(`#/topic/${tid}`) }, `Tất cả (${t.count})`),
      ...t.branches.map((b) => { const bs = byBranch(b.id); return h('button', { class: branch === b.id ? 'on' : '', onclick: () => go(`#/topic/${tid}?branch=${b.id}`) }, `${b.name_vi} ${bs.learned}/${b.count}`); })),
    filters, h('div', { style: { height: '10px' } }), list);
  draw();
}

async function renderWord(id) {
  const w = await Vocab.word(id);
  if (!w) { clear(view).append(h('p', {}, 'Không tìm thấy từ.')); return; }
  const t = Vocab.topic(w.topic_id), b = Vocab.branch(w.branch_id);
  const r = Store.rec(id);
  let extra = await getExtra(w);
  const extraBox = h('div', {});
  const favBtn = h('button', { class: 'btn', onclick: async () => { const f = await Store.toggleFavorite(id); favBtn.textContent = f ? '★ Đã lưu' : '☆ Yêu thích'; } }, r && r.favorite ? '★ Đã lưu' : '☆ Yêu thích');
  const chips = (arr, linkify) => arr && arr.length ? h('div', { class: 'row' }, ...arr.map((x) => { const m = linkify && Vocab.index.find((y) => y.word.toLowerCase() === String(x).toLowerCase()); return m ? h('a', { class: 'chip', href: `#/word/${m.id}` }, x) : h('span', { class: 'chip' }, x); })) : h('span', { class: 'muted small' }, '—');
  const pairs = (arr) => arr && arr.length ? h('div', { class: 'list' }, ...arr.map((p) => h('div', { class: 'item' }, h('div', { class: 'grow' }, p.en, h('div', { class: 'muted small' }, p.vi)), h('button', { class: 'btn sm', onclick: () => Pron.speak(p.en) }, '🔊')))) : h('span', { class: 'muted small' }, '—');
  const drawExtra = () => {
    clear(extraBox);
    const ex = { example_en: w.example_en || extra?.example_en, example_vi: w.example_vi || extra?.example_vi, example_context: w.example_context || extra?.example_context };
    const aiTag = !w.example_en && extra ? h('span', { class: 'chip tiny', title: 'Nội dung do Gemini tạo, đã kiểm tra tự động (chứa đúng từ, đủ câu). Có thể chưa hoàn hảo.' }, 'AI') : null;
    extraBox.append(
      h('div', { class: 'card' }, h('h3', {}, '💬 Ví dụ & cách dùng ', aiTag),
        ex.example_en ? h('div', {}, h('div', { style: { fontSize: '17px' } }, '💬 ', ex.example_en, ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak(ex.example_en) }, '🔊')), h('div', { class: 'muted' }, ex.example_vi), h('div', { class: 'tiny muted' }, ex.example_context ? `Tình huống: ${ex.example_context}` : ''))
          : h('div', { class: 'small muted' }, 'Từ này chưa có câu ví dụ đã biên soạn.'),
        !extra ? (Store.mode === 'server'
          ? h('button', { class: 'btn sm pri', style: { marginTop: '8px' }, onclick: async (e) => { e.target.disabled = true; e.target.textContent = 'Đang tạo…'; try { extra = await getExtra(w, { generate: true }); drawExtra(); } catch (err) { toast(err.message); e.target.disabled = false; e.target.textContent = '✨ Bổ sung ví dụ, collocations bằng AI'; } } }, '✨ Bổ sung ví dụ, collocations bằng AI')
          : h('div', { class: 'tiny muted' }, 'Bật đồng bộ với dữ liệu học trên máy để bổ sung ví dụ, collocations bằng AI.')) : null,
        extra && w.example_en && extra.example_en ? h('div', { class: 'small', style: { marginTop: '8px' } }, '💬 ', extra.example_en, ' ', h('span', { class: 'chip tiny' }, 'AI'), h('div', { class: 'muted' }, extra.example_vi)) : null,
        h('dl', { class: 'kv', style: { marginTop: '10px' } },
          h('dt', {}, 'Collocations'), h('dd', {}, chips(extra?.collocations)),
          h('dt', {}, 'Đồng nghĩa'), h('dd', {}, chips(extra?.synonyms, true)), h('dt', {}, 'Trái nghĩa'), h('dd', {}, chips(extra?.antonyms, true)),
          h('dt', {}, 'Họ từ'), h('dd', {}, chips(w.word_family, true)), h('dt', {}, 'Cụm liên quan'), h('dd', {}, chips(w.related_phrases, true)))),
      h('div', { class: 'card' }, h('h3', {}, '🗣️ Mẫu câu giao tiếp'),
        h('div', { class: 'small muted' }, 'Mẫu câu nói'), pairs(w.speaking_examples.length ? w.speaking_examples : extra?.speaking_examples),
        h('div', { class: 'small muted', style: { marginTop: '8px' } }, 'Câu hỏi'), pairs(w.question_examples.length ? w.question_examples : extra?.question_examples),
        h('div', { class: 'small muted', style: { marginTop: '8px' } }, 'Câu trả lời'), pairs(w.answer_examples.length ? w.answer_examples : extra?.answer_examples),
        w.dialogue_reference.length ? h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'small muted' }, 'Hội thoại:'), ...w.dialogue_reference.map((d) => h('a', { class: 'chip', href: `#/communication?topic=${d.split('-')[0]}&tab=dialogues` }, d))) : null),
      (w.usage_note || extra?.usage_note || extra?.common_mistakes?.length) ? h('div', { class: 'card' }, h('h3', {}, 'Ghi chú & lỗi thường gặp'),
        w.usage_note ? h('p', { class: 'small' }, w.usage_note) : null, extra?.usage_note ? h('p', { class: 'small' }, extra.usage_note) : null,
        extra?.common_mistakes?.length ? h('ul', { class: 'small' }, ...extra.common_mistakes.map((m) => h('li', {}, m))) : null) : null);
  };
  const ipa = (flag, val, acc) => h('div', { class: 'row', style: { justifyContent: 'center' } }, h('span', { class: 'muted' }, flag), h('span', { style: { fontSize: '18px' } }, val || '—'), h('button', { class: 'btn sm', onclick: () => Pron.speak(w.word, { accent: acc }) }, '🔊'));
  clear(view).append(
    h('div', { class: 'card whero' },
      h('div', { class: 'word' }, w.word),
      h('div', { class: 'col', style: { gap: '4px', marginTop: '8px' } }, ipa('🇬🇧', w.ipa_uk, 'uk'), ipa('🇺🇸', w.ipa_us, 'us')),
      h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '8px' } }, cefrChip(w.cefr), h('span', { class: 'chip' }, (w.part_of_speech || []).join(', ') || '—'), w.register !== 'neutral' ? h('span', { class: 'chip' }, w.register) : null),
      h('div', { class: 'mean' }, w.meaning_vi),
      w.additional_meanings.length ? h('div', { class: 'muted' }, 'Nghĩa khác: ', w.additional_meanings.join('; ')) : null,
      h('div', { class: 'small muted', style: { marginTop: '8px' } }, h('a', { href: `#/topic/${t.id}` }, `${t.icon} ${t.name_vi}`), ' › ', h('a', { href: `#/topic/${t.id}?branch=${b.id}` }, b.name_vi)),
      h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '14px' } }, favBtn, h('a', { class: 'btn pri', href: `#/learn?ids=${w.id}` }, '🔁 Ôn từ này'), h('a', { class: 'btn', href: `#/mindmap?focus=${w.id}` }, '🗺️ Mindmap'))),
    extraBox,
    h('details', { class: 'more' }, h('summary', {}, '📊 Tiến độ & thông tin thêm'),
      h('div', {}, h('dl', { class: 'kv' }, h('dt', {}, 'Trạng thái'), h('dd', {}, STATUS_LABEL[statusOf(r)]), h('dt', {}, 'Mức nhớ'), h('dd', {}, `${masteryLevel(r)}/5`),
        h('dt', {}, 'Ôn tiếp'), h('dd', {}, r && r.reviews ? fmtWhen(r.next_review) : '—'), h('dt', {}, 'Đúng / sai'), h('dd', {}, r ? `${r.correct || 0} / ${r.wrong || 0}` : '0 / 0'),
        h('dt', {}, 'Từ gốc'), h('dd', {}, w.lemma), w.spelling_variants.length ? [h('dt', {}, 'Biến thể'), h('dd', {}, w.spelling_variants.join(', '))] : null,
        h('dt', {}, 'Tần suất'), h('dd', {}, w.frequency_rank ? `#${w.frequency_rank}` : `Zipf ${w.zipf}`), h('dt', {}, 'Mã'), h('dd', {}, w.id)))));
  drawExtra();
  try { view.append(await smartWordCard(w)); } catch (e) { console.warn('smart card', e); }
}

async function renderSettings() {
  const s = Store.state.settings;
  const voiceSel = (acc) => {
    const list = Pron.voices(acc);
    return h('select', { onchange: (e) => Store.setPref(acc === 'uk' ? 'voice_uk' : 'voice_us', e.target.value) }, h('option', { value: '' }, 'Tự chọn'), ...list.map((v) => h('option', { value: v.name, selected: Store.prefs[acc === 'uk' ? 'voice_uk' : 'voice_us'] === v.name }, `${v.name} (${v.lang})`)));
  };
  const fileIn = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text()); const mode = confirm('Bấm OK để GỘP với tiến độ hiện tại, Cancel để THAY THẾ toàn bộ.') ? 'merge' : 'replace'; const r = await Store.importBackup(data, mode); toast(`Đã khôi phục ${r.imported} mục từ.`); route(); } catch (err) { toast('Lỗi: ' + err.message); }
    e.target.value = '';
  } });
  const report = await Vocab.report().catch(() => null);
  clear(view).append(
    h('div', { class: 'card' }, h('h2', {}, '⚙️ Cài đặt'),
      h('dl', { class: 'kv' },
        h('dt', {}, 'Giao diện'), h('dd', {}, h('select', { onchange: (e) => { Store.setPref('theme', e.target.value); applyTheme(); } }, ...[['auto', 'Tự động'], ['light', 'Sáng'], ['dark', 'Tối']].map(([v, l]) => h('option', { value: v, selected: (Store.prefs.theme || 'auto') === v }, l)))),
        h('dt', {}, 'Giọng mặc định'), h('dd', {}, h('select', { onchange: async (e) => { await Store.setSettings({ accent: e.target.value }); toast('Đã lưu'); } }, h('option', { value: 'us', selected: s.accent === 'us' }, '🇺🇸 American English'), h('option', { value: 'uk', selected: s.accent === 'uk' }, '🇬🇧 British English'))),
        h('dt', {}, 'Giọng UK'), h('dd', {}, voiceSel('uk'), ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak('Hello, nice to meet you.', { accent: 'uk' }) }, 'Thử')),
        h('dt', {}, 'Giọng US'), h('dd', {}, voiceSel('us'), ' ', h('button', { class: 'btn sm', onclick: () => Pron.speak('Hello, nice to meet you.', { accent: 'us' }) }, 'Thử')),
        h('dt', {}, 'Tốc độ đọc'), h('dd', {}, h('select', { onchange: (e) => Store.setPref('rate', Number(e.target.value)) }, ...[0.75, 1, 1.25, 1.5].map((r) => h('option', { value: r, selected: Number(Store.prefs.rate || 1) === r }, `${r}x`)))),
        h('dt', {}, 'Mục tiêu/ngày'), h('dd', {}, h('select', { onchange: async (e) => { await Store.setSettings({ daily_goal: Number(e.target.value) }); toast('Đã lưu mục tiêu'); } }, ...[10, 15, 20, 25, 30].map((g) => h('option', { value: g, selected: Number(s.daily_goal) === g }, `${g} từ`)))),
        h('dt', {}, 'Gửi từ mỗi ngày'), h('dd', {}, pushBox(s)),
        h('dt', {}, 'Thuật toán ôn'), h('dd', {}, h('select', { onchange: async (e) => { try { await Store.setSmart({ algorithm: e.target.value }); toast(e.target.value === 'fsrs' ? 'Đã chuyển sang FSRS: lịch ôn tính theo độ ổn định trí nhớ của từng từ' : 'Đã chuyển sang SM-2'); } catch (err) { toast(err.message); } } },
          h('option', { value: 'sm2', selected: Store.state.smart.algorithm !== 'fsrs' }, 'SM-2 (mặc định)'), h('option', { value: 'fsrs', selected: Store.state.smart.algorithm === 'fsrs' }, 'FSRS-4.5 (thích ứng theo dữ liệu)')),
          h('div', { class: 'tiny muted' }, 'Trạng thái FSRS luôn được tính song song nên có thể đổi qua lại mà không mất lịch sử.')),
        h('dt', {}, 'Buổi học'), h('dd', {}, h('select', { onchange: async (e) => { await Store.setSmart({ session_minutes: Number(e.target.value) }); toast('Đã lưu'); } }, ...[30, 45, 60].map((m) => h('option', { value: m, selected: Number(Store.state.smart.session_minutes) === m || (m === 45 && Number(Store.state.smart.session_minutes) === 50) }, `${m} phút`)))),
        h('dt', {}, 'Độ khó bài tập'), h('dd', {}, h('select', { onchange: async (e) => { await Store.setSmart({ difficulty: e.target.value }); toast('Đã lưu'); } }, ...[['auto', 'Tự động theo kết quả'], ['1', '1 – Nhận biết (trắc nghiệm)'], ['2', '2 – Tự nhớ (gõ từ)'], ['3', '3 – Sản sinh (đặt câu, nói)']].map(([v, l]) => h('option', { value: v, selected: String(Store.state.smart.difficulty) === v }, l)))),
        h('dt', {}, 'Lộ trình cá nhân'), h('dd', {}, Store.state.smart.placement ? `Bỏ qua học lại: ${(Store.state.smart.placement.skip_levels || []).join(', ') || 'không'} · ~${Store.state.smart.placement.estimated_known} từ đã biết ` : 'Chưa làm kiểm tra đầu vào ', h('a', { class: 'btn sm', href: '#/placement' }, '🧪 Kiểm tra đầu vào')),
        h('dt', {}, 'Lưu trữ'), h('dd', {}, Store.mode === 'server' ? 'Đồng bộ với dữ liệu học trên máy (bạn đã đồng ý)' : 'Chỉ lưu trên thiết bị này (IndexedDB)', Store.serverError ? h('div', { class: 'tiny', style: { color: 'var(--bad)' } }, `Không kết nối được máy chủ: ${Store.serverError}`) : null,
          wv && wv.initData ? h('div', {}, h('button', { class: 'btn sm', style: { marginTop: '6px' }, onclick: () => { Store.setConsent(Store.mode !== 'server'); location.reload(); } }, Store.mode === 'server' ? 'Chuyển sang chỉ lưu trên thiết bị' : 'Cho phép đồng bộ với dữ liệu học trên máy')) : null))),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Sao lưu & khôi phục'),
      h('div', { class: 'row' },
        h('button', { class: 'btn pri', onclick: async () => { const data = await Store.exportBackup(); const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }); const a = h('a', { href: URL.createObjectURL(blob), download: `vocab6000-backup-${new Date().toISOString().slice(0, 10)}.json` }); document.body.append(a); a.click(); a.remove(); toast('Đã xuất file sao lưu'); } }, '⬇ Xuất bản sao lưu'),
        h('button', { class: 'btn', onclick: () => fileIn.click() }, '⬆ Nhập bản sao lưu'), fileIn,
        Store.mode === 'local' ? h('button', { class: 'btn bad', onclick: async () => { if (confirm('Xóa toàn bộ tiến độ lưu trên thiết bị này?')) { await Store.resetLocal(); toast('Đã xóa'); route(); } } }, 'Xóa dữ liệu trên thiết bị') : null)),
    h('div', { class: 'card', style: { marginTop: '12px' } }, h('h3', {}, 'Nguồn dữ liệu & giấy phép'),
      h('ul', { class: 'small' },
        h('li', {}, 'CEFR: CEFR-J Wordlist 1.5 (Tono Laboratory, TUFS) và Octanove Vocabulary Profile C1/C2 1.0 (CC BY-SA 4.0).'),
        h('li', {}, 'IPA Anh-Anh: Britfone 3.0.1 (MIT); bổ sung từ WikiPron/Wiktionary (CC BY-SA) với trọng âm lấy từ CMUdict. IPA Anh-Mỹ: CMU Pronouncing Dictionary.'),
        h('li', {}, 'Tần suất: wordfreq (CC BY-SA 4.0). Nghĩa tiếng Việt, phân nhánh Mindmap, mẫu câu và hội thoại: biên soạn cho dự án.'),
        h('li', {}, 'Âm thanh: giọng đọc của trình duyệt (Web Speech API) – không có file âm thanh giả. Ví dụ AI (nếu có) được đánh dấu “AI”.')),
      report ? h('p', { class: 'tiny muted' }, `Dữ liệu: ${report.total} mục từ · A1 ${report.cefr.A1} · A2 ${report.cefr.A2} · B1 ${report.cefr.B1} · B2 ${report.cefr.B2} · C1 ${report.cefr.C1} · tạo ngày ${report.generated}`) : null));
}

function pushBox(s) {
  if (Store.mode !== 'server') return h('span', { class: 'small muted' }, 'Bật đồng bộ để gia sư tự gửi danh sách từ mỗi ngày.');
  const p = s.push || { enabled: false, time: '20:00' };
  const save = async (patch, msg) => {
    try { await Store.setSettings(patch); const np = Store.state.settings.push || {}; toast(msg || (np.enabled ? `Gia sư sẽ gửi lúc ${np.time}, lần đầu ${np.first_send === 'today' ? 'hôm nay' : 'ngày mai'}` : 'Đã tắt lịch gửi')); }
    catch (e) { toast(`Không lưu được: ${e.message}`); }
  };
  const on = h('input', { type: 'checkbox', checked: !!p.enabled, onchange: (e) => save({ push_enabled: e.target.checked, push_time: at.value }) });
  const at = h('input', { type: 'time', value: p.time || '20:00', step: 60, onchange: (e) => { if (on.checked) save({ push_enabled: true, push_time: e.target.value }); } });
  return h('div', {}, h('label', { class: 'row' }, on, ' Tự gửi các từ mới mỗi ngày lúc ', at),
    h('div', { class: 'tiny muted' }, `Mỗi lần gửi ${s.daily_goal} từ (theo mục tiêu/ngày). Trong chat có thể gõ /lichtu 20:30.`));
}

function askConsent() {
  return new Promise((resolve) => {
    const m = modal(h('div', {}, h('h3', {}, 'Lưu tiến độ học ở đâu?'),
      h('p', { class: 'small' }, 'Bạn có muốn lưu tiến độ 6000 từ vào dữ liệu học của ứng dụng (dùng cho Từ hôm nay, nhắc ôn, báo cáo tuần và sao lưu) không?'),
      h('p', { class: 'tiny muted' }, 'Dữ liệu chỉ lưu trên điện thoại này: từ đã học, kết quả ôn/kiểm tra, mục tiêu. Bạn có thể đổi lựa chọn trong Cài đặt.'),
      h('div', { class: 'row' }, h('button', { class: 'btn pri', onclick: () => { Store.setConsent(true); m.close(); resolve(true); } }, 'Đồng ý đồng bộ'), h('button', { class: 'btn', onclick: () => { Store.setConsent(false); m.close(); resolve(false); } }, 'Chỉ lưu trên thiết bị'))), { closable: false });
  });
}

// Bàn phím: luôn đưa ô đang nhập lên giữa màn hình, ẩn thanh dưới khi gõ
function keyboardHelper() {
  const isField = (el) => el && el.matches && el.matches('input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=file]),textarea,[contenteditable=true]');
  const bring = () => { const el = document.activeElement; if (isField(el)) el.scrollIntoView({ block: 'center', behavior: 'smooth' }); };
  document.addEventListener('focusin', (e) => { if (!isField(e.target)) return; document.body.classList.add('kb'); setTimeout(bring, 300); setTimeout(bring, 700); });
  document.addEventListener('focusout', () => setTimeout(() => { if (!isField(document.activeElement)) document.body.classList.remove('kb'); }, 120));
  if (window.visualViewport) visualViewport.addEventListener('resize', () => setTimeout(bring, 60));
  window.addEventListener('resize', () => setTimeout(bring, 60));
}

async function boot() {
  if (wv) { try { wv.ready(); wv.expand(); } catch {} }
  applyTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  keyboardHelper();
  document.body.replaceChildren(h('div', { class: 'view' }, h('p', { class: 'muted' }, 'Đang tải 6000 từ…')));
  await Vocab.init();
  const initData = wv && wv.initData ? wv.initData : '';
  if (initData && Store.consent() === null) await askConsent();
  await Store.init({ initData });
  shell();
  window.addEventListener('hashchange', route);
  setInterval(() => { if (document.visibilityState === 'visible') Store.addSeconds(30); }, 30000);
  await route();
  if (Store.serverError) toast('Không kết nối được dữ liệu – đang lưu trên thiết bị.');
  window.__v6 = { Vocab, Store, go };
}

boot().catch((e) => { console.error(e); document.body.replaceChildren(h('div', { class: 'view' }, h('h3', {}, 'Không tải được ứng dụng'), h('p', {}, String(e.message || e)))); });
