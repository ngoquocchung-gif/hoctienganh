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
import { h, clear, toast, modal, cefrChip, bar, pct, fmtWhen, askConfirm, askChoice } from './util.js';

// Icon nét (SVG nội tuyến, không tải ngoài) cho thanh trên / thanh dưới
const ICON = {
  back: '<path d="M15 18l-6-6 6-6"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4-4"/>',
  theme: '<path d="M20.5 13.2A8.5 8.5 0 1 1 10.8 3.5a6.6 6.6 0 0 0 9.7 9.7z"/>',
  home: '<path d="M4 10.4 12 4l8 6.4V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z"/>',
  book: '<path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v14H7.5A2.5 2.5 0 0 0 5 19.5z"/><path d="M5 19.5A2.5 2.5 0 0 0 7.5 22H19v-5"/>',
  map: '<circle cx="12" cy="12" r="2.6"/><circle cx="5" cy="5.5" r="2"/><circle cx="19" cy="5.5" r="2"/><circle cx="5" cy="18.5" r="2"/><circle cx="19" cy="18.5" r="2"/><path d="M6.6 7l3.4 3.2M17.4 7 14 10.2M6.6 17l3.4-3.2M17.4 17 14 13.8"/>',
  grid: '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/>',
  chart: '<path d="M4 20h16"/><path d="M7 16v-5M12 16V6M17 16v-8"/>',
};
const ico = (name) => h('span', { class: 'ico', 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICON[name]}</svg>` });

const TABS = [['dashboard', 'home', 'Hôm nay'], ['topics', 'book', 'Chủ đề'], ['mindmap', 'map', 'Mindmap'], ['more', 'grid', 'Luyện tập'], ['analytics', 'chart', 'Tiến độ']];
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
// [tên nhóm, ghi chú, màu nhấn, [icon, tên Việt, mô tả ngắn, đường dẫn]]
const MORE = [
  ['Luyện hằng ngày', '10–15 phút mỗi ngày', 'var(--k-ai)', [
    ['🃏', 'Thẻ từ', 'Lật thẻ, tự chấm nhớ/quên', '#/flashcards'],
    ['📅', 'Ôn từ hôm nay', 'Từ mới và từ đến hạn', '#/review'],
    ['📆', 'Buổi học trọn gói', 'Học, ôn, nghe, nói 45–60 phút', '#/session'],
    ['💬', 'Giao tiếp', 'Mẫu câu, hội thoại theo chủ đề', '#/communication']]],
  ['Ghi nhớ', 'Nhớ lâu, nhớ chắc', 'var(--k-vocab)', [
    ['🧠', 'Tự nhớ lại', 'Nhìn nghĩa, gõ lại từ', '#/recall?src=mixed'],
    ['🏛️', 'Cung điện trí nhớ', 'Gắn từ với hình ảnh, vị trí', '#/palace'],
    ['🧩', 'Tái tạo mindmap', 'Xếp từ vào đúng nhánh', '#/reverse'],
    ['⚖️', 'Từ dễ nhầm', 'So sánh từng cặp từ', '#/contrast']]],
  ['Nghe & Phát âm', 'Nghe rõ, nói đúng', 'var(--k-listen)', [
    ['🎧', 'Phòng nghe', 'Nghe từ, câu và chọn đáp án', '#/listening'],
    ['🎚️', 'Nghe 5 cấp độ', 'Từ chậm đến tốc độ thật', '#/plisten'],
    ['🔬', 'Phòng phát âm', 'Âm IPA, cặp âm, nhại theo', '#/pronlab'],
    ['🗣️', 'Luyện nói', 'Nghe mẫu, thu âm, so sánh', '#/speaking']]],
  ['Vận dụng', 'Dùng từ trong ngữ cảnh', 'var(--k-grammar)', [
    ['🕸️', 'Mạng từ', 'Đồng nghĩa, trái nghĩa, cụm từ', '#/semantic'],
    ['🧭', 'Bản đồ kiến thức', 'Chủ đề nào đã vững', '#/mymap'],
    ['✍️', 'Tự đặt câu', 'Viết câu của riêng bạn', '#/examples'],
    ['🤖', 'Hội thoại AI', 'Trò chuyện dùng từ vừa học', '#/chat']]],
  ['Kiểm tra & Đánh giá', 'Biết mình đang ở đâu', 'var(--k-quiz)', [
    ['📝', 'Kiểm tra', 'Trắc nghiệm, điền từ, nghe', '#/quiz'],
    ['⚡', 'Thử thách 60s', 'Trả lời nhanh nhất có thể', '#/challenge'],
    ['🧪', 'Kiểm tra đầu vào', 'Học đúng trình độ', '#/placement'],
    ['🧯', 'Sửa lỗi hay sai', 'Ôn đúng từ hay nhầm', '#/errors'],
    ['🗓️', 'Báo cáo tuần', 'Tổng kết 7 ngày', '#/weekly'],
    ['📐', 'Chỉ số học tập', 'Độ nhớ, tốc độ, dự báo', '#/insights']]],
  ['Cá nhân', '', 'var(--k-speak)', [
    ['⭐', 'Từ yêu thích', 'Các từ đã đánh dấu', '#/favorites'],
    ['⚙️', 'Cài đặt', 'Mục tiêu, giọng đọc, sao lưu', '#/settings']]],
];

const wv = window.AppWebView;
let view, titleEl, backBtn;

function go(hash) { if (location.hash === hash) route(); else location.hash = hash; }

// 07/12/2026: lịch sử màn trong trang (không dùng history.back() vì lịch sử trình duyệt dùng chung với cả app).
// Nút ‹ và nút Back của điện thoại lùi về màn trước đã mở; hết lịch sử thì nút ‹ về "Hôm nay", nút Back đóng trang.
const navStack = []; let navBack = false;
function trackNav() {
  const cur = location.hash || '#/dashboard';
  if (navBack) { navBack = false; return; }
  if (navStack[navStack.length - 1] === cur) return;
  if (navStack.length >= 2 && navStack[navStack.length - 2] === cur) navStack.pop();   // A → B → A: coi như quay lại
  else { navStack.push(cur); if (navStack.length > 40) navStack.shift(); }
}
function navBackStep() {
  if (navStack.length < 2) return false;
  navStack.pop(); navBack = true;
  location.replace(navStack[navStack.length - 1]);
  return true;
}

// 07/12/2026 (đợt 17): trong app, màu theo chế độ Sáng/Tối/Tự động CHUNG của app (AppWebView.theme, Cá nhân → Giao diện);
// chạy ngoài app mới dùng lựa chọn riêng Store.prefs.theme như cũ.
const appTheme = () => (wv && wv.theme && typeof wv.theme.resolved === 'function' ? wv.theme : null);
function themeMode() { const T = appTheme(); return T ? T.mode() : (Store.prefs.theme || 'auto'); }
function setThemeMode(v) { const T = appTheme(); if (T) T.set(v); else Store.setPref('theme', v); applyTheme(); }
function applyTheme() {
  const T = appTheme();
  let theme;
  if (T) theme = T.resolved();
  else { const pref = Store.prefs.theme || 'auto'; theme = pref === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : pref; }
  if (document.documentElement.dataset.theme !== theme) document.documentElement.dataset.theme = theme;
}

function shell() {
  const input = h('input', { type: 'search', placeholder: 'Tìm từ tiếng Anh hoặc nghĩa tiếng Việt…', 'aria-label': 'Tìm kiếm', enterkeyhint: 'search' });
  const results = h('div', { class: 'results', hidden: true });
  titleEl = h('h1', {}, '');
  backBtn = h('button', { class: 'icon-btn', 'aria-label': 'Quay lại', hidden: true, onclick: () => { if (!navBackStep()) go('#/dashboard'); } }, ico('back'));
  const searchBtn = h('button', { class: 'icon-btn', 'aria-label': 'Tìm từ', onclick: () => { const on = document.body.classList.toggle('searching'); if (on) setTimeout(() => input.focus(), 30); else { input.value = ''; results.hidden = true; } } }, ico('search'));
  const themeBtn = h('button', { class: 'icon-btn', 'aria-label': 'Đổi sáng/tối', onclick: () => { const cur = document.documentElement.dataset.theme; setThemeMode(cur === 'dark' ? 'light' : 'dark'); } }, ico('theme'));
  const top = h('header', { class: 'top' }, backBtn, titleEl, searchBtn, themeBtn);
  const sbar = h('div', { class: 'searchbar' }, h('div', { class: 'search' }, input, results));
  view = h('main', { class: 'view', id: 'view' });
  const bottom = h('nav', { class: 'bottom', 'aria-label': 'Điều hướng' }, ...TABS.map(([k, ic, t]) => h('a', { href: `#/${k}`, 'data-k': k }, h('b', {}, ico(ic)), t)));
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
  trackNav();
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
    else if (name === 'analytics') { await renderAnalytics(view, params, go); view.prepend(h('div', { class: 'tiles three', style: { marginBottom: '14px' } }, ...[['🗓️', 'Báo cáo tuần', '7 ngày qua', '#/weekly'], ['🧭', 'Bản đồ', 'Chủ đề đã vững', '#/mymap'], ['📐', 'Chỉ số', 'Độ nhớ, tốc độ', '#/insights']].map(([ic, t, d, href]) => h('a', { class: 'tile', href }, h('div', { class: 'ti' }, ic), h('b', {}, t), h('span', {}, d))))); }
    else if (name === 'favorites') await renderFavorites(view);
    else if (name === 'settings') await renderSettings();
    else if (name === 'more') renderMore();
    else go('#/dashboard');
    if (TITLES[name] === undefined && view.querySelector('h2')) titleEl.textContent = view.querySelector('h2').textContent;
    tidyIntro();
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

// Thẻ đầu trang của các trang con thường lặp lại tên trang (bằng tiếng Anh, kèm emoji) đã có trên thanh trên:
// hạ thành nhãn nhỏ để trang gọn, đỡ rối mắt. Chỉ đụng tiêu đề chữ thuần ở thẻ đầu tiên.
function tidyIntro() {
  const first = [...view.children].slice(0, 2).find((el) => el.classList.contains('card'));
  if (!first) return;
  const h2 = first.querySelector(':scope > h2, :scope > .row > h2');
  if (!h2 || h2.children.length) return;
  first.classList.add('intro');
  h2.classList.add('eyebrow');
  h2.textContent = h2.textContent.replace(/^[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}️‍\s]+/u, '');
}

function renderMore() {
  clear(view).append(h('p', { class: 'page-lead' }, 'Chọn một ô để bắt đầu. Mọi bài luyện dùng chung tiến độ và lịch ôn của bạn.'));
  for (const [title, note, acc, items] of MORE) {
    view.append(h('section', { class: 'pgroup', style: `--acc:${acc}` },
      h('div', { class: 'pgroup-head' }, h('h3', {}, title), note ? h('span', {}, note) : null),
      h('div', { class: 'pgrid' }, ...items.map(([ic, vi, desc, href]) => h('a', { class: 'ptile', href },
        h('span', { class: 'pt-ic', 'aria-hidden': 'true' }, ic),
        h('b', {}, vi),
        h('span', { class: 'pt-d' }, desc))))));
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
    const aiTag = !w.example_en && extra ? h('span', { class: 'chip tiny', title: 'Nội dung do AI tạo, đã kiểm tra tự động (chứa đúng từ, đủ câu). Có thể chưa hoàn hảo.' }, 'AI') : null;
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

// ===== Cài đặt: nhóm theo việc người học muốn chỉnh, chọn nhanh bằng nút phân đoạn =====
function seg(options, current, onPick, label) {
  const box = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': label });
  for (const [v, l] of options) {
    const on = String(v) === String(current);
    const b = h('button', { type: 'button', role: 'radio', 'aria-checked': String(on), class: on ? 'on' : '', onclick: async () => {
      box.querySelectorAll('button').forEach((x) => { x.classList.toggle('on', x === b); x.setAttribute('aria-checked', String(x === b)); });
      try { await onPick(v); } catch (err) { toast(err.message || String(err)); }
    } }, l);
    box.append(b);
  }
  return box;
}

// Một dòng cài đặt: icon · tên + giải thích · ô điều khiển (bên phải, hoặc xuống dòng dưới khi stack)
function setRow(icon, title, hint, control, { stack = false, danger = false } = {}) {
  return h('div', { class: `set-row${stack ? ' stacked' : ''}${danger ? ' danger' : ''}` },
    h('div', { class: 'set-main' },
      h('span', { class: 'set-ic', 'aria-hidden': 'true' }, icon),
      h('div', { class: 'set-tx' }, h('b', {}, title), hint ? h('span', {}, hint) : null),
      stack ? null : control),
    stack && control ? h('div', { class: 'set-ctl' }, control) : null);
}
const setGroup = (title, acc, ...rows) => h('section', { class: 'set-group', style: `--acc:${acc}` }, h('h3', {}, title), h('div', { class: 'set-list' }, ...rows));

async function renderSettings() {
  const s = Store.state.settings;
  const smart = Store.state.smart;
  const saved = (msg = 'Đã lưu') => toast(msg);
  const voiceSel = (acc) => {
    const key = acc === 'uk' ? 'voice_uk' : 'voice_us';
    return h('select', { 'aria-label': `Giọng ${acc.toUpperCase()}`, onchange: (e) => { Store.setPref(key, e.target.value); saved(); } }, h('option', { value: '' }, 'Tự chọn giọng phù hợp'),
      ...Pron.voices(acc).map((v) => h('option', { value: v.name, selected: Store.prefs[key] === v.name }, `${v.name} (${v.lang})`)));
  };
  const voiceCtl = (acc) => h('div', { class: 'set-inline' }, voiceSel(acc), h('button', { class: 'btn sm', type: 'button', onclick: () => Pron.speak('Hello, nice to meet you.', { accent: acc }) }, '▶ Nghe thử'));
  const fileIn = h('input', { type: 'file', accept: 'application/json', hidden: true, onchange: async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try { const data = JSON.parse(await f.text()); const mode = await askChoice({ title: 'Khôi phục tiến độ 6000 từ', message: 'Gộp file này với tiến độ đang có, hay thay thế toàn bộ?', buttons: [{ id: 'merge', text: 'Gộp với tiến độ hiện tại' }, { id: 'replace', type: 'destructive', text: 'Thay thế toàn bộ' }, { id: 'cancel', type: 'cancel' }] }); if (mode !== 'merge' && mode !== 'replace') { e.target.value = ''; return; } const r = await Store.importBackup(data, mode); toast(`Đã khôi phục ${r.imported} mục từ.`); route(); } catch (err) { toast('Lỗi: ' + err.message); }
    e.target.value = '';
  } });
  const exportBackup = async () => {
    const data = await Store.exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
    const a = h('a', { href: URL.createObjectURL(blob), download: `vocab6000-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove(); toast('Đã xuất file sao lưu');
  };
  const sessMin = Number(smart.session_minutes) === 50 ? 45 : Number(smart.session_minutes || 45);
  const pl = smart.placement;
  const report = await Vocab.report().catch(() => null);

  clear(view).append(
    h('p', { class: 'page-lead' }, 'Mọi thay đổi được lưu ngay khi bạn chọn.'),
    setGroup('Hiển thị & giọng đọc', 'var(--k-ai)',
      setRow('🎨', 'Chế độ màu', appTheme() ? 'Áp dụng cho toàn bộ app' : null, seg([['auto', 'Tự động'], ['light', 'Sáng'], ['dark', 'Tối']], themeMode(), (v) => { setThemeMode(v); }, 'Chế độ màu'), { stack: true }),
      setRow('🗣️', 'Giọng đọc mặc định', null, seg([['us', 'Anh-Mỹ (US)'], ['uk', 'Anh-Anh (UK)']], s.accent === 'uk' ? 'uk' : 'us', async (v) => { await Store.setSettings({ accent: v }); saved(); }, 'Giọng đọc mặc định'), { stack: true }),
      setRow('⏩', 'Tốc độ đọc', null, seg([0.75, 1, 1.25, 1.5].map((r) => [r, `${r}×`]), Number(Store.prefs.rate || 1), (v) => Store.setPref('rate', Number(v)), 'Tốc độ đọc'), { stack: true }),
      setRow('🎙️', 'Giọng Anh-Anh (UK)', 'Chọn giọng có sẵn trên máy', voiceCtl('uk'), { stack: true }),
      setRow('🎧', 'Giọng Anh-Mỹ (US)', 'Chọn giọng có sẵn trên máy', voiceCtl('us'), { stack: true })),
    setGroup('Mục tiêu học', 'var(--k-vocab)',
      setRow('🎯', 'Từ mới mỗi ngày', 'Hệ thống tự giảm khi bạn còn nhiều từ cần ôn', seg([10, 15, 20, 25, 30].map((g) => [g, String(g)]), Number(s.daily_goal), async (v) => { await Store.setSettings({ daily_goal: Number(v) }); saved('Đã lưu mục tiêu'); }, 'Từ mới mỗi ngày'), { stack: true }),
      setRow('⏱️', 'Thời lượng buổi học', 'Dùng cho Buổi học trọn gói', seg([30, 45, 60].map((m) => [m, `${m} phút`]), sessMin, async (v) => { await Store.setSmart({ session_minutes: Number(v) }); saved(); }, 'Thời lượng buổi học'), { stack: true }),
      pushRow(s)),
    setGroup('Ôn tập thông minh', 'var(--k-listen)',
      setRow('🧠', 'Thuật toán ôn', 'SM-2 cổ điển · FSRS thích ứng theo độ nhớ từng từ. Đổi qua lại không mất lịch sử.', seg([['sm2', 'SM-2'], ['fsrs', 'FSRS-4.5']], smart.algorithm === 'fsrs' ? 'fsrs' : 'sm2', async (v) => { await Store.setSmart({ algorithm: v }); toast(v === 'fsrs' ? 'Đã chuyển sang FSRS: lịch ôn theo độ nhớ của từng từ' : 'Đã chuyển sang SM-2'); }, 'Thuật toán ôn'), { stack: true }),
      setRow('📶', 'Độ khó bài tập', null, h('select', { 'aria-label': 'Độ khó bài tập', onchange: async (e) => { await Store.setSmart({ difficulty: e.target.value }); saved(); } },
        ...[['auto', 'Tự động theo kết quả của bạn'], ['1', 'Mức 1 · Nhận biết (trắc nghiệm)'], ['2', 'Mức 2 · Tự nhớ (gõ từ)'], ['3', 'Mức 3 · Vận dụng (đặt câu, nói)']].map(([v, l]) => h('option', { value: v, selected: String(smart.difficulty || 'auto') === v }, l))), { stack: true }),
      setRow('🧪', 'Kiểm tra đầu vào', pl ? `Bỏ qua: ${(pl.skip_levels || []).join(', ') || 'không'} · ~${pl.estimated_known} từ đã biết` : 'Bỏ qua phần đã biết, học đúng trình độ',
        h('a', { class: 'btn sm', href: '#/placement' }, pl ? 'Làm lại' : 'Bắt đầu'))),
    setGroup('Dữ liệu & sao lưu', 'var(--k-quiz)',
      setRow('💾', 'Nơi lưu tiến độ', Store.mode === 'server' ? 'Đồng bộ với dữ liệu học trong ứng dụng' : 'Chỉ lưu trên thiết bị này',
        wv && wv.initData ? h('button', { class: 'btn sm', type: 'button', onclick: () => { Store.setConsent(Store.mode !== 'server'); location.reload(); } }, Store.mode === 'server' ? 'Chỉ lưu máy' : 'Bật đồng bộ') : null),
      Store.serverError ? h('div', { class: 'set-note bad' }, `Không kết nối được dữ liệu: ${Store.serverError}`) : null,
      setRow('🗂️', 'Sao lưu & khôi phục', 'File .json chứa toàn bộ tiến độ 6000 từ',
        h('div', { class: 'set-btns' }, h('button', { class: 'btn pri', type: 'button', onclick: exportBackup }, '⬇ Xuất file'), h('button', { class: 'btn', type: 'button', onclick: () => fileIn.click() }, '⬆ Nhập file'), fileIn), { stack: true }),
      Store.mode === 'local' ? setRow('🗑️', 'Xóa dữ liệu trên thiết bị', 'Không thể hoàn tác',
        h('button', { class: 'btn sm bad', type: 'button', onclick: async () => { if (await askConfirm('Xóa toàn bộ tiến độ lưu trên thiết bị này? Thao tác không thể hoàn tác.')) { await Store.resetLocal(); toast('Đã xóa'); route(); } } }, 'Xóa'), { danger: true }) : null),
    h('details', { class: 'more set-about' }, h('summary', {}, 'Nguồn dữ liệu & giấy phép'),
      h('div', {},
        h('ul', { class: 'small' },
          h('li', {}, 'CEFR: CEFR-J Wordlist 1.5 (Tono Laboratory, TUFS) và Octanove Vocabulary Profile C1/C2 1.0 (CC BY-SA 4.0).'),
          h('li', {}, 'IPA Anh-Anh: Britfone 3.0.1 (MIT); bổ sung từ WikiPron/Wiktionary (CC BY-SA) với trọng âm lấy từ CMUdict. IPA Anh-Mỹ: CMU Pronouncing Dictionary.'),
          h('li', {}, 'Tần suất: wordfreq (CC BY-SA 4.0). Nghĩa tiếng Việt, phân nhánh Mindmap, mẫu câu và hội thoại: biên soạn cho dự án.'),
          h('li', {}, 'Âm thanh: giọng đọc của trình duyệt (Web Speech API) – không có file âm thanh giả. Ví dụ AI (nếu có) được đánh dấu “AI”.')),
        report ? h('p', { class: 'tiny muted' }, `Dữ liệu: ${report.total} mục từ · A1 ${report.cefr.A1} · A2 ${report.cefr.A2} · B1 ${report.cefr.B1} · B2 ${report.cefr.B2} · C1 ${report.cefr.C1} · tạo ngày ${report.generated}`) : null)));
}

function pushRow(s) {
  if (Store.mode !== 'server') return setRow('🔔', 'Gửi từ mỗi ngày', 'Bật đồng bộ dữ liệu để gia sư tự gửi danh sách từ', null);
  const p = s.push || { enabled: false, time: '20:00' };
  const save = async (patch) => {
    try { await Store.setSettings(patch); const np = Store.state.settings.push || {}; toast(np.enabled ? `Gia sư sẽ gửi lúc ${np.time}, lần đầu ${np.first_send === 'today' ? 'hôm nay' : 'ngày mai'}` : 'Đã tắt lịch gửi'); }
    catch (e) { toast(`Không lưu được: ${e.message}`); }
  };
  const at = h('input', { type: 'time', value: p.time || '20:00', step: 60, 'aria-label': 'Giờ gửi', disabled: !p.enabled, onchange: (e) => { if (on.checked) save({ push_enabled: true, push_time: e.target.value }); } });
  const on = h('input', { type: 'checkbox', role: 'switch', checked: !!p.enabled, 'aria-label': 'Tự gửi từ mỗi ngày', onchange: (e) => { at.disabled = !e.target.checked; save({ push_enabled: e.target.checked, push_time: at.value }); } });
  return setRow('🔔', 'Gửi từ mỗi ngày', `${s.daily_goal} từ mỗi lần, theo mục tiêu/ngày`,
    h('div', { class: 'set-inline end' }, at, h('label', { class: 'switch' }, on, h('span', { 'aria-hidden': 'true' }))));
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
  window.addEventListener('app-theme', applyTheme);   // vỏ app đổi chế độ màu (inpage.js phát sự kiện)
  keyboardHelper();
  document.body.replaceChildren(h('div', { class: 'view' }, h('p', { class: 'muted' }, 'Đang tải 6000 từ…')));
  await Vocab.init();
  const initData = wv && wv.initData ? wv.initData : '';
  if (initData && Store.consent() === null) await askConsent();
  await Store.init({ initData });
  shell();
  window.addEventListener('hashchange', route);
  // Nút Back của điện thoại (AppBack trong inpage.js): hộp thoại → ô tìm kiếm → chế độ tập trung → màn trước → đóng trang
  if (wv && wv.onBack) wv.onBack(() => {
    const bgs = document.querySelectorAll('.modal-bg');
    if (bgs.length) { const bg = bgs[bgs.length - 1]; if (bg.dataset.closable !== '0') bg.remove(); return true; }
    if (document.body.classList.contains('searching')) { const sb = document.querySelector('.top [aria-label="Tìm từ"]'); if (sb) sb.click(); else document.body.classList.remove('searching'); return true; }
    const fx = document.querySelector('.focus-exit'); if (fx) { fx.click(); return true; }
    return navBackStep();
  });
  setInterval(() => { if (document.visibilityState === 'visible') Store.addSeconds(30); }, 30000);
  await route();
  if (Store.serverError) toast('Không kết nối được dữ liệu – đang lưu trên thiết bị.');
  window.__v6 = { Vocab, Store, go };
}

boot().catch((e) => { console.error(e); document.body.replaceChildren(h('div', { class: 'view' }, h('h3', {}, 'Không tải được ứng dụng'), h('p', {}, String(e.message || e)))); });
