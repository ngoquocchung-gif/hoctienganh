/* English AI Tutor – trang Luyện nghe (07/12/2026 – đợt 24).
 *
 * Luồng học: chọn độ khó → AI tạo bài (đoạn nghe + 4 câu hỏi) → ① Nghe (tua, lùi 5 giây, tốc độ 0.75–1.25×, nghe bao nhiêu lần tùy ý)
 * → ② Trả lời từng câu, có đáp án + giải thích ngay → ③ Kết quả: điểm, xem lại từng câu, bản chép chữ chỉ mở sau khi làm xong, từ vựng, nghe lại.
 * API: POST /api/practice/listening/new {level} · /listening/answer {attempt_id,index,answer} · GET /overview?skill=listening
 *      GET /library · POST /open {id,mode:resume|redo} · GET /review?id=  (đợt 24b: bài đã tạo được giữ lại – nghe tiếp / nghe lại / xem lại, không gọi AI tạo bài mới)
 * Đáp án đúng KHÔNG nằm trong dữ liệu bài, chỉ trả sau khi chọn (từng câu được ghi vào listening_attempts → Tiến độ).
 */
(function () {
  'use strict';
  const EX = window.EX, PX = window.PX, esc = EX.esc, view = PX.view;
  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  const LETTERS = ['A', 'B', 'C', 'D'];
  let ov = null, pick = '';
  let L = null;                // bài đang làm: {data, url, qi, results[], player}

  // ------------------------------------------------------------------ màn đầu
  async function home() {
    PX.screen('home', 'Luyện nghe', 'Nghe · Trả lời · Xem bản chép');
    PX.onBack(() => false);
    if (L && L.url) PX.freeUrl(L.url);
    L = null;
    view.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div></div>';
    const [o, lib] = await Promise.all([PX.api('GET', '/api/practice/overview?skill=listening').catch(() => null), PX.libLoad()]);
    ov = o;
    if (PX.cur !== 'home') return;
    const st = (ov && ov.listening) || { completed: 0, avg: 0, best: 0, recent: [] };
    const lv = (ov && ov.profile && ov.profile.level) || 'A2';
    if (!pick) pick = lv;
    const recent = st.recent || [];
    const hist = recent.slice(0, 8).map((r) => ({ icon: '🎧', title: r.title || 'Bài nghe', sub: (r.level || '') + ' · ' + (r.topic || '') + ' · ' + PX.ago(r.completed_at), text: Math.round(r.score) + '%', cls: PX.cls100(r.score) }));
    view.innerHTML = PX.keyBanner() +
      (lib ? PX.libResume(lib, { icon: () => '🎧', line: (it) => (it.progress && it.progress.i ? 'Đã trả lời ' + it.progress.i + '/' + it.progress.n + ' câu' : 'Chưa trả lời câu nào') + ' · ' + it.level, cta: () => 'Nghe tiếp' }) : '') +
      PX.hero({ has: st.completed > 0, value: st.avg, max: 100, label: Math.round(st.avg) + '%', sub: 'điểm TB', title: st.completed >= 5 ? 'Khả năng nghe hiểu của bạn' : 'Bạn đang bắt đầu rất tốt',
        stats: [[st.completed, 'bài đã nghe'], [Math.round(st.best) + '%', 'cao nhất'], [lv, 'trình độ']], spark: recent.map((r) => r.score).reverse(), sparkMax: 100,
        emptyTitle: 'Nghe bài đầu tiên', emptyText: 'AI tạo một đoạn nghe mới hợp trình độ kèm 4 câu hỏi. Nghe tối đa bao nhiêu lần tùy bạn, có giải thích sau mỗi câu.' }) +
      '<div class="px-sec"><h3>Độ khó</h3><small>mặc định = trình độ của bạn (' + esc(lv) + ')</small></div>' +
      '<div class="px-pick" id="lvPick">' + LEVELS.map((l) => '<button data-lv="' + l + '" class="' + (l === pick ? 'on' : '') + '">' + l + '</button>').join('') + '</div>' +
      '<button class="ex-btn pri wide" id="go" style="min-height:54px;font-size:16.5px">🎧 Nghe bài mới</button>' +
      '<p class="muted small center" style="margin:6px 0 0">AI soạn bài và đọc thành tiếng, thường mất 30–60 giây.</p>' +
      '<details class="px-box fold"><summary>Cách nghe hiệu quả</summary><div><ul class="px-ul"><li><b>Nghe lần 1:</b> chỉ nắm ý chính, đừng dừng lại vì một từ lạ.</li><li><b>Nghe lần 2:</b> chú ý chi tiết (số, tên, thời gian) rồi trả lời.</li><li><b>Chậm lại 0.75×</b> nếu nghe chưa kịp; tăng dần về 1× khi quen.</li><li><b>Sau khi làm xong:</b> đọc bản chép, rồi nghe lại và đọc theo để quen âm.</li></ul></div></details>' +
      (lib ? '<div class="px-sec"><h3>Bài nghe của bạn</h3><small>' + lib.length + ' bài</small></div>' + PX.libList(lib, { icon: () => '🎧', empty: 'Chưa có bài nghe nào. Bấm “Nghe bài mới” để bắt đầu.' })
        : '<div class="px-sec"><h3>Bài đã nghe gần đây</h3></div>' + PX.hist(hist, 'Chưa có bài nghe nào hoàn thành. Bấm “Nghe bài mới” để bắt đầu.'));
    PX.bindKeys(view);
    if (lib) PX.libBind(view, lib, {
      resume: (it) => openItem(it, 'resume'),
      actions: (it) => it.state === 'done'
        ? [{ label: '🔁 Nghe lại bài này', cls: 'pri', run: (x) => openItem(x, 'redo') }, { label: '📄 Xem lại kết quả', cls: 'ghost', run: (x) => review(x) }]
        : [{ label: '▶ Nghe tiếp', cls: 'pri', run: (x) => openItem(x, 'resume') }, { label: '🔁 Nghe lại từ đầu', cls: 'ghost', run: (x) => openItem(x, 'redo') }, it.review_id ? { label: '📄 Xem kết quả lần trước', cls: 'ghost', run: (x) => review(x) } : null],
    });
    EX.qsa('[data-lv]', view).forEach((b) => { b.onclick = () => { pick = b.dataset.lv; EX.qsa('[data-lv]', view).forEach((x) => x.classList.toggle('on', x === b)); }; });
    EX.$('go').onclick = () => start();
  }

  // ------------------------------------------------------------------ tạo bài
  async function start() {
    PX.screen('run', 'Luyện nghe', 'Đang tạo bài…');
    PX.onBack(leave);
    const b = PX.busy('AI đang tạo bài nghe ' + pick, ['Viết đoạn hội thoại / độc thoại', 'Tạo giọng đọc tự nhiên', 'Soạn 4 câu hỏi và giải thích'], 'Thường mất 30–60 giây. Đừng đóng trang nhé.');
    try {
      const data = await PX.api('POST', '/api/practice/listening/new', { level: pick });
      b.stop();
      begin(data);
    } catch (e) { b.stop(); PX.fail(e, start, 'Về Luyện nghe', home); }
  }

  /** Vào bài từ dữ liệu máy chủ (bài mới, hoặc bài mở lại: có sẵn index + các câu đã trả lời). */
  function begin(data) {
    L = { data, url: PX.b64ToUrl(data.audio_data, data.mime, true), qi: data.index || 0, results: [], player: null };
    L.results = (data.results || []).map((r, n) => ({ q: data.questions[n].question, options: data.questions[n].options, picked: LETTERS.indexOf(r.picked), right: LETTERS.indexOf(r.right), correct: !!r.correct, why: r.explanation || '' }));
    data.audio_data = '';          // giải phóng chuỗi base64 lớn
    if (L.results.length) question(); else listen();
  }

  /** Mở lại bài đã lưu (không gọi AI tạo bài): resume = nghe tiếp đúng câu đang làm; redo = nghe lại từ đầu bằng lượt mới. */
  async function openItem(it, mode) {
    PX.screen('run', 'Luyện nghe', 'Đang mở bài…'); PX.onBack(leave);
    const b = PX.busy('Đang mở lại bài nghe', ['Tải đoạn nghe đã lưu', 'Khôi phục câu bạn đang làm'], 'Không cần AI tạo bài mới, thường chỉ vài giây.');
    try {
      const data = await PX.libOpen(it.id, mode);
      b.stop();
      begin(data);
    } catch (e) { b.stop(); PX.fail(e, () => openItem(it, mode), 'Về Luyện nghe', home); }
  }

  /** Xem lại kết quả một bài đã làm xong (điểm, từng câu, bản chép, từ vựng). */
  async function review(it) {
    PX.screen('run', 'Luyện nghe', 'Đang mở kết quả…'); PX.onBack(() => { home(); return true; });
    const b = PX.busy('Đang mở kết quả', ['Tải bài làm đã lưu'], 'Chỉ mất một chút.');
    try {
      const j = await PX.libReview(it.review_id);
      b.stop();
      L = { data: { title: j.title, level: j.level, questions: j.items }, url: '', qi: 0, player: null, review: { at: j.at, id: it.review_id },
        results: j.items.map((x) => ({ q: x.question, options: x.options, picked: LETTERS.indexOf(x.picked), right: LETTERS.indexOf(x.right), correct: !!x.correct, why: x.explanation || '' })),
        done: { score: j.score, correct_count: j.correct_count, transcript: j.transcript, vocabulary: j.vocabulary } };
      result();
    } catch (e) { b.stop(); PX.fail(e, () => review(it), 'Về Luyện nghe', home); }
  }

  // ------------------------------------------------------------------ ① Nghe  ② Trả lời
  function head(stage) {
    const d = L.data;
    return PX.steps(['Nghe', 'Trả lời', 'Kết quả'], stage) +
      '<div class="px-task"><div class="tt"><small>Bài nghe · ' + esc(d.level) + '</small></div><h2>' + esc(d.title) + '</h2>' +
      (d.situation ? '<p class="muted" style="margin:0 0 6px">' + esc(d.situation) + '</p>' : '') + (d.topic ? '<div class="px-chips"><span class="px-chip">Chủ đề: ' + esc(d.topic) + '</span><span class="px-chip">' + d.questions.length + ' câu hỏi</span></div>' : '') + '</div>';
  }
  function mountPlayer(restart) {
    L.player = PX.player(EX.$('playerBox'), L.url, {});
    if (restart) L.player.restart();
  }
  function listen() {
    PX.screen('run', 'Luyện nghe', L.data.level + ' · ' + L.data.questions.length + ' câu hỏi');
    PX.onBack(leave);
    view.innerHTML = head(0) + '<div class="px-sticky" id="playerBox"></div>' +
      '<div class="px-box focus"><h4>🎧 Hãy nghe trước</h4><p>Nghe 1–2 lần rồi bấm “Trả lời câu hỏi”. Bạn có thể nghe lại bất cứ lúc nào, kể cả khi đang trả lời. Chưa xem chữ nên hãy tập trung vào âm thanh.</p></div>' +
      '<div class="px-bar"><button class="ex-btn pri" id="ans">Trả lời câu hỏi ›</button></div>';
    mountPlayer();
    EX.$('ans').onclick = () => question();
  }
  function question() {
    const d = L.data, i = L.qi, q = d.questions[i], total = d.questions.length;
    PX.screen('run', 'Luyện nghe', 'Câu ' + (i + 1) + '/' + total);
    PX.onBack(leave);
    view.innerHTML = PX.steps(['Nghe', 'Trả lời', 'Kết quả'], 1) + '<div class="px-sticky" id="playerBox"></div>' +
      '<div class="px-prog"><b>Câu ' + (i + 1) + '/' + total + '</b>' + EX.bar(i / total) + '<b>' + L.results.filter((r) => r.correct).length + ' ✓</b></div>' +
      '<div class="px-q"><h3>' + esc(q.question) + '</h3><div class="px-opts" id="opts">' + q.options.map((o, k) => '<button class="px-opt" data-k="' + k + '"><span class="ol">' + LETTERS[k] + '</span><span>' + esc(o) + '</span></button>').join('') + '</div><div id="fb"></div></div>' +
      '<div class="px-bar" id="nextBar" hidden><button class="ex-btn pri" id="next"></button></div>';
    mountPlayer();
    EX.qsa('.px-opt', view).forEach((b) => { b.onclick = () => choose(Number(b.dataset.k)); });
  }
  let sending = false;
  async function choose(k) {
    if (sending) return;
    sending = true;
    const d = L.data, i = L.qi, q = d.questions[i];
    const opts = EX.qsa('.px-opt', view); opts.forEach((o) => { o.disabled = true; });
    try {
      const j = await PX.api('POST', '/api/practice/listening/answer', { attempt_id: d.attempt_id, index: i, answer: LETTERS[k] });
      const right = LETTERS.indexOf(j.right);
      opts.forEach((o, n) => { o.classList.add(n === right ? 'ok' : n === k ? 'bad' : 'dim'); });
      EX.$('fb').innerHTML = '<div class="px-fb ' + (j.correct ? 'ok' : 'bad') + '"><b>' + (j.correct ? '✅ Chính xác!' : '❌ Chưa đúng — đáp án là ' + esc(j.right) + '.') + '</b>' + esc(j.explanation || '') + '</div>';
      L.results.push({ q: q.question, options: q.options, picked: k, right, correct: j.correct, why: j.explanation || '' });
      const last = j.completed;
      if (last) L.done = j;
      const nb = EX.$('nextBar'); nb.hidden = false;
      const nx = EX.$('next'); nx.textContent = last ? 'Xem kết quả ›' : 'Câu tiếp theo ›';
      nx.onclick = () => { if (last) result(); else { L.qi = j.next_index; question(); } };
      try { nb.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
    } catch (e) {
      opts.forEach((o) => { o.disabled = false; });
      if (e.status === 409 || e.status === 404) { PX.fail(e, null, 'Về Luyện nghe', home); }
      else EX.toast(PX.msg(e), 'err');
    } finally { sending = false; }
  }

  // ------------------------------------------------------------------ ③ Kết quả
  function result() {
    const d = L.data, j = L.done, total = d.questions.length, score = j.score;
    PX.screen('result', L.review ? 'Xem lại bài nghe' : 'Kết quả bài nghe', d.title);
    PX.onBack(() => { home(); return true; });
    const wrong = L.results.filter((r) => !r.correct), rv = L.review;
    const sents = String(j.transcript || '').split(/(?<=[.!?])\s+/).filter(Boolean);
    view.innerHTML = PX.steps(['Nghe', 'Trả lời', 'Kết quả'], 3) +
      '<div class="px-res">' + EX.ring(score, 100, Math.round(score) + '%', 'đúng ' + j.correct_count + '/' + total, 112) +
      '<div class="px-res-r"><b>' + (score >= 90 ? 'Xuất sắc!' : score >= 70 ? 'Làm tốt lắm' : score >= 50 ? 'Khá ổn, nghe thêm lần nữa' : 'Hãy nghe lại với tốc độ 0.75×') + '</b>' +
      '<small>' + (wrong.length ? 'Xem lại ' + wrong.length + ' câu sai bên dưới và đối chiếu với bản chép.' : 'Bạn trả lời đúng tất cả các câu.') + '</small></div></div>' +
      (L.url ? '<div class="px-sticky" id="playerBox" style="position:static"></div>' : '') +
      '<div class="px-box"><h4>Xem lại từng câu</h4><div class="px-mis">' + L.results.map((r, n) => '<div class="m"><div class="fx"><span>' + (r.correct ? '✅' : '❌') + '</span><span>' + (n + 1) + '. ' + esc(r.q) + '</span></div><small>' +
        (r.correct ? 'Đáp án: <b>' + LETTERS[r.right] + '. ' + esc(r.options[r.right]) + '</b>' : (r.picked >= 0 ? 'Bạn chọn <s>' + LETTERS[r.picked] + '. ' + esc(r.options[r.picked]) + '</s> → ' : '') + 'đúng là <b>' + LETTERS[r.right] + '. ' + esc(r.options[r.right]) + '</b>') + (r.why ? '<br>' + esc(r.why) : '') + '</small></div>').join('') + '</div></div>' +
      '<div class="px-box px-tr"><h4>Bản chép (transcript)</h4>' + sents.map((s) => '<p>' + esc(s) + '</p>').join('') + '<p class="muted small">Nghe lại và đọc theo từng câu để quen nhịp và âm nối.</p></div>' +
      (j.vocabulary && j.vocabulary.length ? '<div class="px-box"><h4>Từ vựng trong bài</h4><div class="px-vocab">' + j.vocabulary.map((v) => '<div class="v"><span><b>' + esc(v.word) + '</b><small>' + esc(v.meaning) + '</small></span>' + PX.spk(v.word) + '</div>').join('') + '</div></div>' : '') +
      '<div class="px-bar"><button class="ex-btn ghost" id="toHome">Về menu</button><button class="ex-btn pri" id="again">' + (rv ? '🔁 Nghe lại bài này' : '🎧 Nghe bài khác') + '</button></div>' +
      (rv ? '<p class="ex-foot">Kết quả ngày ' + esc(PX.date(rv.at)) + '. Nghe lại sẽ tạo một lượt mới trên cùng bài, không cần AI soạn lại.</p>'
        : '<p class="ex-foot">Đã lưu kết quả vào Tiến độ. Tổng ' + (j.stats ? j.stats.completed : '') + ' bài · TB ' + (j.stats ? Math.round(j.stats.avg) : '') + '%.</p>');
    PX.bindSay(view);
    if (L.url) mountPlayer();
    EX.$('toHome').onclick = () => home();
    EX.$('again').onclick = () => { if (rv) { openItem({ id: rv.id }, 'redo'); return; } if (L && L.url) PX.freeUrl(L.url); start(); };
  }

  // ------------------------------------------------------------------ Back
  function leave() {
    // Từng câu đã trả lời được lưu ngay trên máy → thoát không mất gì; bài nằm ở "Bài nghe của bạn" để nghe tiếp.
    if (L && !L.done && !L.review) EX.toast('Đã lưu — mở lại ở mục “Bài nghe của bạn” để nghe tiếp.');
    home(); return true;
  }

  home();
})();
