/* English AI Tutor – trang Kiểm tra / Quiz (07/12/2026 – đợt 24).
 *
 * Luồng học: chọn chủ đề + số câu → bộ câu hỏi (kho câu hỏi theo trình độ; thiếu thì AI soạn thêm) → làm từng câu, có đáp án và giải thích NGAY
 * (phản hồi tức thì giúp nhớ lâu) → kết quả: điểm, chuỗi đúng dài nhất, xem lại câu sai, "Làm lại câu sai" (không tính điểm) → lưu vào Tiến độ.
 * API: POST /api/practice/quiz/start {topic,count} · /quiz/finish {topic,total,correct} · GET /overview?skill=quiz
 * Đáp án đi cùng đề để chấm tức thì không cần mạng từng câu (đây là bài tự luyện, không phải bài thi chấm điểm công khai).
 */
(function () {
  'use strict';
  const EX = window.EX, PX = window.PX, esc = EX.esc, view = PX.view;
  const LETTERS = ['A', 'B', 'C', 'D'];
  const TOPICS = [
    ['vocab', '🧠', 'Từ vựng', 'Nghĩa từ, từ đồng nghĩa, cụm từ thường gặp.', 'var(--k-vocab,#0e9f6e)'],
    ['grammar', '📖', 'Ngữ pháp', 'Thì, mạo từ, giới từ, cấu trúc câu.', 'var(--k-grammar,#4f46e5)'],
    ['listening', '🎧', 'Nghe hiểu', 'Câu hỏi hiểu nội dung đoạn nghe ngắn.', 'var(--k-listen,#0e8fb3)'],
    ['mixed', '🎯', 'Tổng hợp', 'Trộn nhiều kỹ năng để kiểm tra toàn diện.', 'var(--k-quiz,#7c3aed)'],
  ];
  let ov = null, count = 10;
  let Q = null;   // {topic,label,level,questions,i,picks[],streak,best,t0,retry}

  // ------------------------------------------------------------------ màn đầu
  async function home() {
    PX.screen('home', 'Kiểm tra', 'Trắc nghiệm · Đáp án tức thì');
    PX.onBack(() => false);
    Q = null;
    view.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div></div>';
    try { ov = await PX.api('GET', '/api/practice/overview?skill=quiz'); } catch (_) { ov = null; }
    if (PX.cur !== 'home') return;
    const st = (ov && ov.quiz) || { rounds: 0, avg: 0, best: 0, recent: [] };
    const lv = (ov && ov.profile && ov.profile.level) || '';
    const recent = st.recent || [];
    const hist = recent.slice(0, 8).map((r) => ({ icon: '📝', title: r.summary || 'Bài kiểm tra', sub: PX.ago(r.created_at) + ' · ' + PX.date(r.created_at), text: Math.round(r.score) + '%', cls: PX.cls100(r.score) }));
    view.innerHTML = PX.keyBanner() +
      PX.hero({ has: st.rounds > 0, value: st.avg, max: 100, label: Math.round(st.avg) + '%', sub: 'điểm TB', title: st.rounds >= 5 ? 'Kết quả kiểm tra của bạn' : 'Bạn đang bắt đầu rất tốt',
        stats: [[st.rounds, 'lượt làm'], [Math.round(st.best) + '%', 'cao nhất'], [lv || '–', 'trình độ']], spark: recent.map((r) => r.score).reverse(), sparkMax: 100,
        emptyTitle: 'Làm bài kiểm tra đầu tiên', emptyText: 'Chọn chủ đề và số câu. Mỗi câu có đáp án và giải thích ngay, kết quả được lưu vào Tiến độ.' }) +
      '<div class="px-sec"><h3>Số câu</h3></div>' +
      '<div class="px-pick" id="cnt">' + [5, 10, 15].map((n) => '<button data-n="' + n + '" class="' + (n === count ? 'on' : '') + '">' + n + ' câu</button>').join('') + '</div>' +
      '<div class="px-sec"><h3>Chọn chủ đề để bắt đầu</h3><small>trình độ ' + esc(lv || 'của bạn') + '</small></div>' +
      '<div class="px-modes">' + TOPICS.map((t) => '<button class="px-mode" data-t="' + t[0] + '" style="--mk:' + t[4] + '"><span class="mi">' + t[1] + '</span><b>' + t[2] + '</b><small>' + t[3] + '</small><span class="mgo">Làm bài ›</span></button>').join('') + '</div>' +
      '<details class="px-box fold"><summary>Làm bài hiệu quả</summary><div><ul class="px-ul"><li><b>Đọc kỹ giải thích</b> sau mỗi câu, kể cả câu đã đúng.</li><li><b>Làm lại câu sai</b> ngay sau khi xong để nhớ lâu hơn.</li><li>Câu hỏi được lấy theo trình độ ' + esc(lv || 'của bạn') + ', hết câu mới AI sẽ soạn thêm.</li></ul></div></details>' +
      '<div class="px-sec"><h3>Lượt làm gần đây</h3></div>' + PX.hist(hist, 'Chưa có lượt kiểm tra nào. Chọn một chủ đề ở trên để bắt đầu.');
    PX.bindKeys(view);
    EX.qsa('[data-n]', view).forEach((b) => { b.onclick = () => { count = Number(b.dataset.n); EX.qsa('[data-n]', view).forEach((x) => x.classList.toggle('on', x === b)); }; });
    EX.qsa('[data-t]', view).forEach((b) => { b.onclick = () => start(b.dataset.t); });
  }

  async function start(topic) {
    PX.screen('run', 'Kiểm tra', 'Đang chuẩn bị…'); PX.onBack(leave);
    const b = PX.busy('Đang chuẩn bị bộ câu hỏi', ['Chọn câu hỏi hợp trình độ', 'Soạn thêm nếu kho còn ít'], 'Thường vài giây; nếu cần AI soạn thêm có thể mất 20–40 giây.');
    try {
      const j = await PX.api('POST', '/api/practice/quiz/start', { topic, count });
      b.stop();
      Q = { topic: j.topic, label: j.label, level: j.level, questions: j.questions, i: 0, picks: [], streak: 0, best: 0, t0: Date.now(), retry: false };
      question();
    } catch (e) { b.stop(); PX.fail(e, () => start(topic), 'Về Kiểm tra', home); }
  }

  // ------------------------------------------------------------------ làm bài
  function question() {
    const q = Q.questions[Q.i], total = Q.questions.length;
    PX.screen('run', 'Kiểm tra · ' + Q.label, (Q.retry ? 'Làm lại câu sai · ' : '') + 'Câu ' + (Q.i + 1) + '/' + total);
    PX.onBack(leave);
    const right = Q.picks.filter((p, n) => p === Q.questions[n].answer).length;
    view.innerHTML = '<div class="px-prog"><b>Câu ' + (Q.i + 1) + '/' + total + '</b>' + EX.bar(Q.i / total) + '<b>' + right + ' ✓</b></div>' +
      (Q.streak >= 3 ? '<div style="margin:-2px 0 6px"><span class="px-streak">🔥 ' + Q.streak + ' câu đúng liên tiếp</span></div>' : '') +
      '<div class="px-q"><h3>' + esc(q.question) + '</h3><div class="px-opts">' + q.options.map((o, k) => '<button class="px-opt" data-k="' + k + '"><span class="ol">' + LETTERS[k] + '</span><span>' + esc(o) + '</span></button>').join('') + '</div><div id="fb"></div></div>' +
      '<div class="px-bar" id="nextBar" hidden><button class="ex-btn pri" id="next"></button></div>';
    EX.qsa('.px-opt', view).forEach((b) => { b.onclick = () => choose(Number(b.dataset.k)); });
  }
  function choose(k) {
    const q = Q.questions[Q.i], opts = EX.qsa('.px-opt', view);
    if (opts.some((o) => o.disabled)) return;
    const ok = k === q.answer;
    Q.picks[Q.i] = k;
    Q.streak = ok ? Q.streak + 1 : 0; Q.best = Math.max(Q.best, Q.streak);
    opts.forEach((o, n) => { o.disabled = true; o.classList.add(n === q.answer ? 'ok' : n === k ? 'bad' : 'dim'); });
    EX.$('fb').innerHTML = '<div class="px-fb ' + (ok ? 'ok' : 'bad') + '"><b>' + (ok ? '✅ Chính xác!' : '❌ Chưa đúng — đáp án là ' + LETTERS[q.answer] + '.') + '</b>' + esc(q.explanation || (ok ? 'Bạn chọn đúng.' : 'Đáp án đúng: ' + q.options[q.answer] + '.')) + '</div>';
    const last = Q.i === Q.questions.length - 1;
    EX.$('nextBar').hidden = false;
    const nx = EX.$('next'); nx.textContent = last ? 'Xem kết quả ›' : 'Câu tiếp theo ›';
    nx.onclick = () => { if (last) result(); else { Q.i++; question(); } };
    EX.haptic(ok ? 'success' : 'error');
    try { EX.$('nextBar').scrollIntoView({ block: 'nearest', behavior: 'smooth' }); } catch (_) {}
  }

  // ------------------------------------------------------------------ kết quả
  async function result() {
    const total = Q.questions.length, right = Q.picks.filter((p, n) => p === Q.questions[n].answer).length, pct = Math.round(right / total * 100);
    const wrong = Q.questions.map((q, n) => ({ q, pick: Q.picks[n] })).filter((x) => x.pick !== x.q.answer);
    PX.screen('result', 'Kết quả kiểm tra', Q.label);
    PX.onBack(() => { home(); return true; });
    const secs = Math.round((Date.now() - Q.t0) / 1000);
    view.innerHTML = '<div class="px-res">' + EX.ring(pct, 100, pct + '%', right + '/' + total + ' đúng', 112) +
      '<div class="px-res-r"><b>' + (pct >= 90 ? 'Xuất sắc!' : pct >= 70 ? 'Làm tốt lắm' : pct >= 50 ? 'Khá ổn, ôn lại câu sai nhé' : 'Hãy ôn lại rồi thử lần nữa') + '</b><small>' + esc(Q.retry ? 'Lượt ôn câu sai — không tính vào điểm.' : Q.label + ' · ' + Q.level + ' · ' + PX.sec(secs) + (Q.best >= 3 ? ' · chuỗi đúng dài nhất ' + Q.best : '')) + '</small></div></div>' +
      (wrong.length ? '<div class="px-box"><h4>Câu cần xem lại (' + wrong.length + ')</h4><div class="px-mis">' + wrong.map((x, n) => '<div class="m"><div class="fx"><span>' + (n + 1) + '. ' + esc(x.q.question) + '</span></div><small>' + (x.pick == null ? '' : 'Bạn chọn <s>' + LETTERS[x.pick] + '. ' + esc(x.q.options[x.pick]) + '</s> → ') + 'đúng là <b>' + LETTERS[x.q.answer] + '. ' + esc(x.q.options[x.q.answer]) + '</b>' + (x.q.explanation ? '<br>' + esc(x.q.explanation) : '') + '</small></div>').join('') + '</div></div>'
        : '<div class="px-box good"><h4>🎉 Không sai câu nào</h4><p>Hãy thử bộ câu mới hoặc chủ đề khác để thử thách thêm.</p></div>') +
      '<div class="px-bar">' + (wrong.length ? '<button class="ex-btn ghost" id="redo">🔁 Làm lại câu sai</button>' : '<button class="ex-btn ghost" id="toHome">Về menu</button>') + '<button class="ex-btn pri" id="again">Bộ câu mới ›</button></div>' +
      (wrong.length ? '<div class="ex-row" style="justify-content:center"><button class="lnk" id="toHome">Về menu Kiểm tra</button></div>' : '') + '<p class="ex-foot" id="saveNote">' + (Q.retry ? '' : 'Đang lưu kết quả…') + '</p>';
    const topic = Q.topic, retry = Q.retry;
    EX.$('toHome').onclick = () => home();
    EX.$('again').onclick = () => start(topic);
    const rd = EX.$('redo'); if (rd) rd.onclick = () => { const w = wrong.map((x) => x.q); Q = Object.assign({}, Q, { questions: w, i: 0, picks: [], streak: 0, best: 0, t0: Date.now(), retry: true }); question(); };
    if (retry) return;
    try {
      const j = await PX.api('POST', '/api/practice/quiz/finish', { topic, total, correct: right });
      const sn = EX.$('saveNote'); if (sn) sn.textContent = 'Đã lưu vào Tiến độ. Tổng ' + j.stats.rounds + ' lượt · TB ' + Math.round(j.stats.avg) + '%.';
      try { if (window.LearningEvents) { const at = Date.now(); window.LearningEvents.record({ event_id: 'quiz:' + at.toString(36) + Math.random().toString(36).slice(2, 6), source_module: 'quiz', source_ref: 'quiz:' + topic, activity_type: 'quiz_submit', skill: 'general', target_type: 'session', target_key: topic, outcome: pct >= 80 ? 'correct' : pct >= 50 ? 'partial' : 'struggled', score: right, max_score: total, level: Q.level, occurred_at: at, metadata: { correct: right, total, label: Q.label } }); } } catch (_) {}
    } catch (_) { const sn = EX.$('saveNote'); if (sn) sn.textContent = 'Chưa lưu được kết quả (mất kết nối). Kết quả vẫn hiển thị ở trên.'; }
  }

  // ------------------------------------------------------------------ Back
  function leave() {
    if (Q && Q.picks.length && !Q.retry) {
      EX.confirm('Thoát bài kiểm tra?', 'Bạn đã làm ' + Q.picks.length + '/' + Q.questions.length + ' câu. Thoát bây giờ thì kết quả chưa được lưu.', 'Thoát', true).then((ok) => { if (ok) home(); });
      return true;
    }
    home(); return true;
  }

  home();
})();
