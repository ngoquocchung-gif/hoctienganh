(function () {
  'use strict';
  const EX = window.EX;
  if (!EX) return;
  const allowed = () => { try { const I = window.AppI18n; return !!(I && typeof I.native === 'function' && I.native() === 'vi'); } catch (_) { return false; } };
  if (!allowed()) return;
  const { esc } = EX;
  const TH = EX.thpt = { allowed };
  const LETTERS = ['A', 'B', 'C', 'D'];
  const DRAFT = 'exam_thpt_draft_v1', USED = 'exam_thpt_used_v1', CFG = 'exam_thpt_cfg';

  TH.FORMAT = {
    year: 2026, total: 40, minutes: 50, point: 0.25, scale: 10,
    sections: {
      ordering: { type: 'ordering', n: 5 },
      cloze: { type: 'cloze', n: 5 },
      reading_1: { type: 'reading', n: 10, mix: 'r1' },
      reading_2: { type: 'reading', n: 8, mix: 'r2' },
      notice: { type: 'notice', n: 6 },
      leaflet: { type: 'leaflet', n: 6 },
    },
    layouts: {
      A: { ref: '1102', order: ['cloze', 'notice', 'leaflet', 'reading_1', 'reading_2', 'ordering'] },
      B: { ref: '1116', order: ['ordering', 'cloze', 'reading_1', 'reading_2', 'notice', 'leaflet'] },
    },
  };
  TH.checkFormat = function (F) {
    F = F || TH.FORMAT;
    const ids = Object.keys(F.sections), out = [];
    Object.keys(F.layouts).forEach((k) => {
      const o = F.layouts[k].order;
      if (o.length !== ids.length || ids.some((id) => o.filter((x) => x === id).length !== 1)) out.push(k + ': order');
      if (o.reduce((n, id) => n + ((F.sections[id] || {}).n || 0), 0) !== F.total) out.push(k + ': total');
    });
    return out;
  };

  TH.TXT = {
    title: 'Luyện thi tốt nghiệp THPT',
    sub: 'Tiếng Anh · cấu trúc đề mới',
    label: 'Đề luyện tập mô phỏng cấu trúc đề thi tốt nghiệp THPT môn Tiếng Anh của Việt Nam. Nội dung do AI tạo, không phải đề thi chính thức của Bộ GD&ĐT.',
    needKey: 'Hãy thêm API key trước khi tạo đề.',
    saved: 'Đã lưu bài làm. Bạn có thể làm tiếp bất cứ lúc nào.',
    ready: 'Đề THPT đã sẵn sàng. Mở mục Luyện thi để bắt đầu.',
    preparing: 'Đang chuẩn bị đề…',
    replaceT: 'Thay bài đang làm dở?',
    replaceD: (t) => 'Bạn đang có một bài làm dở' + (t ? ' (' + t + ')' : '') + '. Nếu tạo đề mới, bài đó sẽ bị thay thế.',
    replaceOk: 'Tạo đề mới',
    cancel: 'Hủy tạo đề',
    held: 'Bài thi THPT đang được giữ lại',
  };

  const SEC = {
    ordering: { label: 'Sắp xếp câu, hội thoại, đoạn văn', short: 'Sắp xếp câu', ico: '🔀' },
    cloze: { label: 'Đọc điền từ vào đoạn văn', short: 'Đọc điền', ico: '🧩' },
    reading_1: { label: 'Đọc hiểu (bài 1)', short: 'Đọc hiểu 1', ico: '📖' },
    reading_2: { label: 'Đọc hiểu (bài 2)', short: 'Đọc hiểu 2', ico: '📚' },
    notice: { label: 'Thông báo / quảng cáo / flyer', short: 'Thông báo', ico: '📢' },
    leaflet: { label: 'Leaflet / văn bản thông tin', short: 'Leaflet', ico: '📄' },
  };
  const TYPE_META = {
    ordering: SEC.ordering, cloze: SEC.cloze, reading: { label: 'Đọc hiểu', short: 'Đọc hiểu', ico: '📖' },
    notice: SEC.notice, leaflet: SEC.leaflet, flyer: { label: 'Flyer / leaflet', short: 'Flyer', ico: '📄' },
  };
  TH.PTYPES = [
    { id: 'ordering', name: 'Sắp xếp câu và đoạn văn', ico: '🔀', d: 'Hội thoại, email, đoạn văn' },
    { id: 'cloze', name: 'Đọc điền từ', ico: '🧩', d: 'Đoạn văn có chỗ trống' },
    { id: 'reading', name: 'Đọc hiểu', ico: '📖', d: 'Bài đọc 300–450 từ' },
    { id: 'notice', name: 'Thông báo và quảng cáo', ico: '📢', d: 'Notice, advertisement' },
    { id: 'flyer', name: 'Flyer và Leaflet', ico: '📄', d: 'Tờ rơi, văn bản thông tin' },
    { id: 'vocab', name: 'Từ vựng theo ngữ cảnh', ico: '🔤', d: 'Collocation, word form' },
    { id: 'grammar', name: 'Ngữ pháp trong ngữ cảnh', ico: '🧠', d: 'Thì, mệnh đề, liên từ' },
    { id: 'mixed', name: 'Luyện tập tổng hợp', ico: '🎯', d: 'Trộn các dạng' },
  ];
  const PT = Object.fromEntries(TH.PTYPES.map((x) => [x.id, x]));
  const CATS = {
    reading: { name: 'Đọc hiểu', pt: 'reading' }, inference: { name: 'Suy luận', pt: 'reading' }, vocabulary: { name: 'Từ vựng', pt: 'vocab' },
    grammar: { name: 'Ngữ pháp', pt: 'grammar' }, cloze: { name: 'Điền từ (cloze)', pt: 'cloze' }, ordering: { name: 'Sắp xếp câu', pt: 'ordering' },
  };
  const DIFF = { basic: 'Cơ bản', understanding: 'Thông hiểu', application: 'Vận dụng' };

  TH.TOPICS = {
    reading: ['education in Vietnam and around the world', 'online learning and digital classrooms', 'reducing plastic waste', 'climate change and extreme weather', 'renewable energy in Southeast Asia', 'artificial intelligence in everyday life', 'teenagers and smartphones', 'healthy lifestyles for students', 'mental health of young people', 'traditional festivals and culture', 'preserving cultural heritage sites', 'globalisation and local identity', 'future jobs and career choices', 'remote work and the gig economy', 'gender equality at work', 'a recent scientific discovery about the brain', 'space exploration and satellites', 'sustainable development goals', 'green cities and urban planning', 'social media and modern lifestyles', 'responsible tourism', 'communication across cultures', 'volunteering and community service', 'wildlife conservation', 'smart farming and food security', 'ocean pollution', 'sleep and learning', 'reading habits in the digital age', 'life skills for school leavers', 'lifelong learning', 'family relationships across generations', 'fast fashion and consumer habits', 'electric vehicles and urban transport', 'water scarcity', 'virtual museums', 'the history of an everyday invention', 'sport and teamwork', 'endangered languages', 'smart homes', 'online safety and digital citizenship'],
    cloze: ['a student exchange programme', 'the benefits of learning a foreign language', 'a famous Vietnamese dish', 'a school recycling project', 'the history of the bicycle', 'how bees help farmers', 'a young inventor', 'urban gardens', 'the role of libraries today', 'a traditional craft village', 'volunteering abroad', 'the first day at university', 'healthy breakfast habits', 'a city that went car-free', 'wearable technology', 'saving energy at school'],
    notice: ['an English club recruiting new members', 'a charity fun run', 'a weekend science fair', 'a part-time job at a bookshop', 'new library opening hours', 'a summer camp for teenagers', 'a school recycling drive', 'a cooking class for beginners', 'a photography contest', 'a community clean-up day', 'a career fair for school leavers', 'a language exchange meetup', 'a new bike-sharing service', 'a local music festival', 'a free health check day', 'a coding workshop', 'a museum night event', 'a sale at a sports shop', 'a volunteer tutoring programme', 'a road closure for a city marathon'],
    leaflet: ['staying safe online', 'saving energy at home', 'using the city metro', 'healthy eating for students', 'preparing for a typhoon', 'visiting a national park', 'reducing food waste', 'basic first aid', 'joining a public library', 'water safety at the beach', 'applying for a student exchange programme', 'responsible pet ownership', 'coping with exam stress', 'visiting a hospital patient', 'cycling safety', 'visiting a history museum', 'recycling old electronics', 'visiting a craft village', 'protecting your hearing', 'joining a fitness centre'],
    ordering: ['planning a weekend trip', 'a school project deadline', 'borrowing a book', 'a new neighbour', 'choosing a university major', 'a birthday invitation', 'a lost wallet', 'online shopping problems', 'a volunteering day', 'thanking a teacher', 'a part-time job interview', 'learning to cook', 'a football match', 'a rainy day plan', 'using public transport', 'a family reunion', 'an environmental campaign', 'the benefits of reading', 'the importance of sleep', 'how technology changes schools'],
  };

  const clean = (v) => String(v == null ? '' : v).replace(/\r/g, '').replace(/[ \t\u00a0]+/g, ' ').trim();
  const cleanBlock = (v) => String(v == null ? '' : v).replace(/\r/g, '').split('\n').map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
  const bad = (m) => EX.invalid('thpt ' + m);
  const words = (t) => (String(t || '').replace(/\{\{\w+\}\}|__|\[(?:I|II|III|IV)\]/g, ' ').match(/[A-Za-z'’-]+/g) || []).length;
  const count = (s, sub) => String(s).split(sub).length - 1;

  TH.fmtScore = (x) => { try { return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 }).format(x); } catch (_) { return String(x); } };
  const pct = (x) => Math.round((x || 0) * 100) + '%';
  const vnDate = (t) => { try { return new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(t)); } catch (_) { return ''; } };
  const fmtDur = (sec) => { sec = Math.max(0, Math.round(sec || 0)); const m = Math.floor(sec / 60), s = sec % 60; return m ? m + ' phút' + (s ? ' ' + s + ' giây' : '') : s + ' giây'; };
  TH.score = (ok) => Math.round(ok * TH.FORMAT.point * 100) / 100;
  TH.cfg = () => Object.assign({ target: 8, lastLayout: 'B' }, EX.LS.get(CFG, {}));
  TH.setCfg = (c) => EX.LS.set(CFG, Object.assign(TH.cfg(), c));

  TH.rich = function (s) {
    return esc(s).replace(/__([^_\n][^\n]*?)__/g, '<u>$1</u>').replace(/\[(I|II|III|IV)\]/g, '<span class="thpt-ins">[$1]</span>').replace(/\n/g, '<br>');
  };

  function normOptions(o) {
    let arr = Array.isArray(o) ? o : o && typeof o === 'object' ? LETTERS.map((k) => (o[k] != null ? o[k] : o[k.toLowerCase()])) : [];
    arr = arr.map((x) => clean(x && typeof x === 'object' ? x.text : x).replace(/^\(?[A-Da-d][).:]\s+/, ''));
    if (arr.length !== 4 || arr.some((x) => !x)) throw bad('options');
    if (new Set(arr.map((x) => x.toLowerCase())).size !== 4) throw bad('duplicate options');
    return arr;
  }
  function normLetter(v, opts) {
    const raw = clean(v), s = raw.replace(/[()[\].:]/g, '').trim();
    if (/^[A-D]$/i.test(s)) return s.toUpperCase();
    const i = opts.findIndex((o) => o.toLowerCase() === raw.toLowerCase());
    if (i >= 0) return LETTERS[i];
    throw bad('answer key');
  }
  function normWrong(w, correct) {
    const out = {};
    if (w && typeof w === 'object' && !Array.isArray(w)) {
      Object.keys(w).forEach((k) => { const K = clean(k).replace(/[^A-Da-d]/g, '').toUpperCase(); const t = clean(w[k]); if (K.length === 1 && t && K !== correct) out[K] = t; });
    }
    return out;
  }
  const SAY_KEY = [/đáp án(?:\s+đúng)?(?:\s+là)?\s*:?\s*\(?([A-D])\)?(?=[\s.,;:)!]|$)/gi, /(?:^|[\s(])chọn\s+\(?([A-D])\)?(?=[\s.,;:)!]|$)/gi];
  TH.consistent = function (text, correct) {
    for (const rx of SAY_KEY) {
      rx.lastIndex = 0; let m;
      while ((m = rx.exec(String(text || '')))) if (m[1].toUpperCase() !== correct) return false;
    }
    return true;
  };
  const LETTER_REF = /(?:đáp án|phương án|lựa chọn|option|chọn)\s*\(?[A-D]\)?(?=[\s.,;:)!]|$)|(?:^|[\s(])[A-D]\)?\s*(?:sai|đúng|là|không)(?=[\s.,;:!]|$)|\([A-D]\)/;
  const mentionsLetter = (q) => [q.explanation_vi, q.notes_vi].concat(Object.values(q.wrong_reason_vi || {})).some((t) => LETTER_REF.test(String(t || '')));
  const DIFF_IN = { basic: 'basic', easy: 'basic', 'nhận biết': 'basic', 'cơ bản': 'basic', understanding: 'understanding', medium: 'understanding', 'thông hiểu': 'understanding', application: 'application', hard: 'application', 'vận dụng': 'application', 'vận dụng cao': 'application' };

  function normQ(q, need) {
    if (!q || typeof q !== 'object') throw bad('question');
    need = need || {};
    const options = normOptions(q.options || q.choices);
    const correct = normLetter(q.correct != null ? q.correct : q.answer, options);
    const explanation_vi = clean(q.explanation_vi || q.explanation);
    if (explanation_vi.length < 12) throw bad('explanation');
    if (!TH.consistent(explanation_vi, correct)) throw bad('explanation key');
    const x = {
      prompt_en: clean(q.prompt_en || q.prompt || q.question), options, correct,
      skill: clean(q.skill).toLowerCase().slice(0, 30), focus: clean(q.focus).toLowerCase().slice(0, 60),
      difficulty: DIFF_IN[clean(q.difficulty).toLowerCase()] || 'understanding',
      evidence_en: clean(q.evidence_en || q.evidence), explanation_vi,
      wrong_reason_vi: normWrong(q.wrong_reason_vi || q.wrong_reasons_vi || q.why_wrong_vi, correct),
      notes_vi: clean(q.notes_vi || q.vocabulary_vi || q.notes || ''),
    };
    if (need.prompt && x.prompt_en.length < 6) throw bad('prompt');
    if (need.evidence && x.evidence_en.length < 8) throw bad('evidence');
    return x;
  }
  function longBias(qs) {
    if (qs.length < 5) return false;
    const n = qs.filter((q) => { const L = q.options.map((o) => o.length), k = LETTERS.indexOf(q.correct), others = L.filter((_, i) => i !== k); return L[k] > 14 && L[k] >= 1.3 * Math.max.apply(null, others); }).length;
    return n / qs.length > 0.6;
  }

  const BLANK_RX = /\(\s*(\d{1,2})\s*\)\s*_{2,}|_{2,}\s*\(\s*(\d{1,2})\s*\)|\[\s*(\d{1,2})\s*\]\s*_{2,}/g;
  const tokenize = (t) => String(t || '').replace(BLANK_RX, (m, a, b, c) => '{{' + (a || b || c) + '}}');
  function checkTokens(text, n) {
    for (let k = 1; k <= n; k++) if (count(text, '{{' + k + '}}') !== 1) throw bad('blank ' + k);
    const all = String(text).match(/\{\{\d+\}\}/g) || [];
    if (all.length !== n) throw bad('blank count');
    if (/_{3,}/.test(String(text).replace(/\{\{\d+\}\}/g, ''))) throw bad('stray blank');
  }
  function blankQs(j, n) {
    const qs = Array.isArray(j.questions) ? j.questions : [];
    const out = [];
    for (let k = 1; k <= n; k++) {
      const raw = qs.find((q) => q && Number(String(q.blank == null ? q.number : q.blank).replace(/\D/g, '')) === k) || qs[k - 1];
      const q = normQ(raw);
      q.blank = k; q.prompt_en = '';
      out.push(q);
    }
    if (longBias(out)) throw bad('long key bias');
    return out;
  }

  TH.normCloze = function (j, n) {
    if (!j || typeof j !== 'object') throw bad('cloze');
    const text = tokenize(cleanBlock(j.passage || j.text));
    checkTokens(text, n);
    const w = words(text);
    if (w < 70 || w > 340) throw bad('cloze length');
    return { type: 'cloze', title: clean(j.title).slice(0, 120), text, questions: blankQs(j, n) };
  };
  const POSTER_KINDS = ['advertisement', 'announcement', 'notice', 'flyer', 'invitation', 'recruitment notice', 'event information', 'course information', 'public information', 'leaflet', 'information sheet', 'guide', 'service information', 'community notice', 'instructions'];
  TH.normPoster = function (j, n, type) {
    if (!j || typeof j !== 'object') throw bad('poster');
    const blocks = (Array.isArray(j.blocks) ? j.blocks : []).map((b) => {
      const t = b && typeof b === 'object' ? b : { text: b };
      return { type: ['heading', 'text', 'bullet'].includes(String(t.type || '').toLowerCase()) ? String(t.type).toLowerCase() : 'text', text: tokenize(clean(t.text || t.content)) };
    }).filter((b) => b.text);
    if (blocks.length < 2) throw bad('blocks');
    const title = tokenize(clean(j.title)), subtitle = tokenize(clean(j.subtitle)), footer = tokenize(clean(j.footer));
    if (!title) throw bad('title');
    checkTokens([title, subtitle, footer].concat(blocks.map((b) => b.text)).join('\n'), n);
    let kind = clean(j.kind).toLowerCase();
    if (!POSTER_KINDS.includes(kind)) kind = type === 'notice' ? 'notice' : 'leaflet';
    return { type: type === 'notice' ? 'notice' : 'leaflet', kind, title, subtitle, blocks, footer, questions: blankQs(j, n) };
  };
  const ROMAN = ['I', 'II', 'III', 'IV'];
  TH.normReading = function (j, n, opt) {
    if (!j || typeof j !== 'object') throw bad('reading');
    opt = opt || {};
    let paras = Array.isArray(j.paragraphs) ? j.paragraphs.map((p) => clean(p && typeof p === 'object' ? p.text : p)) : String(j.passage || j.text || '').split(/\n\s*\n/).map(clean);
    paras = paras.filter(Boolean).map((p) => (count(p, '__') % 2 ? p.replace(/__/g, '') : p));
    if (paras.length < 2) throw bad('paragraphs');
    const raw = (Array.isArray(j.questions) ? j.questions : []).slice(0, n);
    if (raw.length < n) throw bad('reading count');
    const qs = raw.map((q) => normQ(q, { prompt: true, evidence: true }));
    const ins = qs.filter((q) => /insert|fit/.test(q.focus) || q.options.every((o) => /^\(?\[?\s*(I|II|III|IV)\s*\]?\)?$/.test(o)));
    if (ins.length) {
      paras = paras.map((p) => p.replace(/\(\s*(I|II|III|IV)\s*\)/g, '[$1]').replace(/\[\s*(I|II|III|IV)\s*\]/g, '[$1]'));
      const all = paras.join('\n');
      if (ROMAN.some((r) => count(all, '[' + r + ']') !== 1)) throw bad('insertion markers');
      ins.forEach((q) => {
        const m = q.options.map((o) => (o.match(/\b(IV|III|II|I)\b/) || [])[1]);
        if (m.every(Boolean) && new Set(m).size === 4) q.options = m.map((r) => '[' + r + ']');
        q.focus = 'insertion';
      });
    }
    const w = words(paras.join(' '));
    const min = opt.min || 220, max = opt.max || 650;
    if (w < min || w > max) throw bad('reading length ' + w);
    if (longBias(qs)) throw bad('long key bias');
    return { type: 'reading', title: clean(j.title).slice(0, 140), paragraphs: paras, questions: qs };
  };
  const ITEM_REF = /(?:câu|ý|lượt)\s+[a-f](?![\p{L}])|\([a-f]\)|(?:^|[^\p{L}])[a-f]\s*[–-]\s*[a-f](?![\p{L}])/iu;
  function normOrderQ(q) {
    if (!q || typeof q !== 'object') throw bad('ordering question');
    const items = (Array.isArray(q.items) ? q.items : []).map((it, i) => {
      const o = it && typeof it === 'object' ? it : { text: it };
      return { key: clean(o.key || String.fromCharCode(97 + i)).toLowerCase().replace(/[^a-f]/g, ''), text: clean(o.text).replace(/^[a-f][.)]\s+/i, '') };
    });
    if (items.length < 3 || items.length > 6 || items.some((x) => !x.text || x.key.length !== 1)) throw bad('items');
    const keys = items.map((x) => x.key);
    if (new Set(keys).size !== keys.length) throw bad('item keys');
    const opts = normOptions(q.options || q.choices);
    const perms = opts.map((o) => (o.toLowerCase().match(/[a-f]/g) || []));
    if (perms.some((p) => p.length !== keys.length || new Set(p).size !== keys.length || p.some((k) => !keys.includes(k)))) throw bad('ordering options');
    if (new Set(perms.map((p) => p.join(''))).size !== 4) throw bad('ordering duplicates');
    const base = normQ(Object.assign({}, q, { options: opts }));
    const ci = LETTERS.indexOf(base.correct);
    const relabel = (order) => { const map = {}; order.forEach((oldKey, i) => { map[oldKey] = String.fromCharCode(97 + i); }); return map; };
    let order = keys.slice();
    if (perms[ci].join('') === keys.join('')) {
      if ([base.explanation_vi, base.notes_vi].concat(Object.values(base.wrong_reason_vi)).some((t) => ITEM_REF.test(t))) throw bad('items already ordered');
      do { order = EX.shuffle(keys); } while (order.join('') === keys.join(''));
    }
    const map = relabel(order);
    const byKey = Object.fromEntries(items.map((x) => [x.key, x.text]));
    base.items = order.map((k) => ({ key: map[k], text: byKey[k] }));
    base.options = perms.map((p) => p.map((k) => map[k]).join(' – '));
    base.intro = cleanBlock(q.intro); base.outro = cleanBlock(q.outro);
    base.kind = ['dialogue3', 'dialogue5', 'letter', 'paragraph'].includes(String(q.type || '').toLowerCase()) ? String(q.type).toLowerCase() : (items.length === 3 ? 'dialogue3' : 'paragraph');
    base.prompt_en = '';
    base.skill = 'writing';
    if (!base.focus) base.focus = base.kind === 'letter' ? 'letter' : /dialogue/.test(base.kind) ? 'dialogue' : 'paragraph coherence';
    return base;
  }
  TH.normOrdering = function (j, n) {
    const qs = (j && Array.isArray(j.questions) ? j.questions : []).slice(0, n);
    if (qs.length < n) throw bad('ordering count');
    return { type: 'ordering', questions: qs.map(normOrderQ) };
  };
  TH.normUnit = function (u, j) {
    if (u.type === 'ordering') return TH.normOrdering(j, u.n);
    if (u.type === 'cloze') return TH.normCloze(j, u.n);
    if (u.type === 'reading') return TH.normReading(j, u.n, u.n <= 5 ? { min: 170, max: 520 } : {});
    return TH.normPoster(j, u.n, u.type === 'notice' ? 'notice' : 'leaflet');
  };

  function header() {
    return 'You are a senior item writer for the Vietnamese national high school graduation exam in English (kỳ thi tốt nghiệp THPT môn Tiếng Anh, 2018 general education programme, 40-question multiple-choice format used since 2025; the 2026 papers are the reference). Write ORIGINAL practice material for Vietnamese Grade 12 students (mostly CEFR A2-B2, a few C1 items). Never copy, translate or closely paraphrase official exam papers, textbooks or any copyrighted text; only imitate the format and what each task tests.\n' +
      'Item quality: every question has exactly four options and exactly ONE correct answer; the three distractors are plausible, grammatical, of the same form and of similar length; no two options can be correct; no ambiguity; no spelling or grammar mistakes; the key must not stand out by being longer or more specific. Difficulty comes from understanding and reasoning in context, never from rare jargon or obscure facts.\n' +
      'Difficulty labels: "basic" (essential knowledge), "understanding" (using English in context), "application" (reading, inference, analysis). Aim for about 40% basic, 30% understanding, 30% application (an internal design target).\n' +
      'Explanations: write every field ending in _vi in natural, clear Vietnamese for a Vietnamese high-school student, keeping English words, phrases and structures in English. Never refer to an option by its letter (A, B, C or D) inside explanation_vi, wrong_reason_vi or notes_vi: quote the option text instead. wrong_reason_vi has exactly one entry for each of the three wrong letters and none for the key.\n' +
      'Output valid JSON only: no Markdown, no HTML, no code.';
  }
  const QJSON = '"options":{"A":"...","B":"...","C":"...","D":"..."},"correct":"A|B|C|D","difficulty":"basic|understanding|application","explanation_vi":"...","wrong_reason_vi":{"<each wrong letter>":"why it is wrong"},"notes_vi":"key words / structures with Vietnamese meaning"';
  const avoid = (c) => (c.avoid && c.avoid.length ? 'Do not reuse these recent titles or ideas: ' + c.avoid.slice(0, 12).join('; ') + '.\n' : '') + 'Seed: ' + (c.seed || '') + '.\n';
  function orderingPlan(n) { const b = ['dialogue3', 'dialogue5', 'letter', 'paragraph', 'paragraph']; return Array.from({ length: n }, (_, i) => b[i % b.length]); }
  TH.prompt = {
    ordering(n, c) {
      return header() + '\n\nTASK: arrangement of utterances or sentences ("Sắp xếp câu, hội thoại, đoạn văn"). Create exactly ' + n + ' questions of these types, in this order: ' + orderingPlan(n).join(', ') + '.\n' +
        'Types: "dialogue3" = a natural exchange of exactly 3 short utterances between two named speakers (items a-c), each item starts with the speaker name and a colon, e.g. "Mai: ...". "dialogue5" = an exchange of exactly 5 utterances between two named speakers (items a-e). "letter" = a short email or letter: put the greeting in "intro" (e.g. "Hi Minh,") and the closing in "outro" (e.g. "Best wishes,\\nTom"), with 5 body sentences (items a-e). "paragraph" = 5 sentences (items a-e) that form one coherent paragraph; cohesion comes from pronouns, reference, connectors and time or logical order.\n' +
        'Context ideas (one per question, all different): ' + (c.topics || []).join('; ') + '.\n' +
        'List the items in SCRAMBLED order: a, b, c... must not already be the correct order. Each option is a complete ordering of ALL item letters in lowercase joined by " – ", e.g. "b – a – c". The four orderings are all different and exactly one gives a natural, logical text.\n' + avoid(c) +
        'JSON: {"questions":[{"type":"dialogue3|dialogue5|letter|paragraph","intro":"","items":[{"key":"a","text":"..."}],"outro":"","skill":"writing","focus":"dialogue|letter|paragraph coherence",' + QJSON + '}]}\n' +
        'explanation_vi explains why the order is logical: the opening and closing, question-answer pairs, pronouns and connectors that link the sentences. You may mention item letters such as "b" inside explanation_vi.';
    },
    cloze(n, c, focus) {
      const F = { mixed: 'a balanced mix: about half vocabulary in context (word choice, collocations, phrasal verbs, word forms) and half grammar in context (verb tenses and forms, articles, prepositions, conjunctions and connectors, relative pronouns and reduced relative clauses)', vocab: 'vocabulary in context only: word choice by meaning, collocations, phrasal verbs, word forms and parts of speech, fixed expressions', grammar: 'grammar in context only: verb tenses and verb forms (to-infinitive, gerund, participles), passive voice, articles, prepositions, conjunctions and connectors, relative pronouns and reduced relative clauses, comparisons, quantifiers' };
      return header() + '\n\nTASK: cloze passage ("Đọc điền từ vào đoạn văn"). Write ONE coherent English passage of ' + (n <= 5 ? '140-190' : '180-240') + ' words about: ' + c.topic + '. The content must be unified and natural, not a list of unrelated sentences.\n' +
        'Insert exactly ' + n + ' numbered blanks written exactly as "(1) ______", "(2) ______" ... in order through the text; each blank tests a different point. Focus: ' + (F[focus] || F.mixed) + '. Options are single words or short phrases of the same type.\n' + avoid(c) +
        'JSON: {"title":"short English title","passage":"... (1) ______ ...","questions":[{"blank":1,"skill":"grammar|vocabulary","focus":"e.g. word form, collocation, phrasal verb, tense, relative pronoun, article, preposition, connector",' + QJSON + '}]}\n' +
        'explanation_vi: the part of speech or structure needed, the meaning in context, the collocation if any, and why the key fits.';
    },
    reading(u, c) {
      const mix = TH.readingMix(u.mix, u.n), small = u.n <= 5;
      const ins = mix.some((m) => /insertion/.test(m));
      return header() + '\n\nTASK: reading comprehension. Write ONE original passage of ' + (small ? '230-320' : '300-450') + ' words in ' + (small ? '3-4' : '4-5') + ' paragraphs about: ' + c.topic + '. Informative magazine or textbook style for Grade 12; a few harder words are fine if they can be understood from context.\n' +
        'Wrap in double underscores the exact word, phrase or sentence that a vocabulary, reference or paraphrase question asks about, e.g. "__shrink__" (nothing else is wrapped).\n' +
        (ins ? 'For the sentence-insertion question put the markers [I], [II], [III] and [IV] at four possible positions inside ONE paragraph and ask: "Where in paragraph N does the following sentence best fit? <sentence in quotes>"; its options are exactly "[I]", "[II]", "[III]", "[IV]".\n' : '') +
        'Create exactly ' + u.n + ' questions, roughly in passage order, of these types: ' + mix.join('; ') + '.\n' +
        'Use official stems, e.g. "The word __X__ in paragraph 2 is closest in meaning to ______.", "The word __X__ in paragraph 3 is OPPOSITE in meaning to ______.", "The word __they__ in paragraph 1 refers to ______.", "Which of the following is NOT mentioned in paragraph 2?", "Which of the following is TRUE according to the passage?", "Which of the following best paraphrases the underlined sentence in paragraph 4?", "Which of the following can be inferred from the passage?", "In which paragraph does the writer mention ...?", "Which of the following best summarises the passage?".\n' +
        'Every key must be supported by the passage itself, with no outside specialist knowledge. evidence_en = the exact sentence(s) copied from the passage that support the key.\n' + avoid(c) +
        'JSON: {"title":"...","paragraphs":["paragraph 1","paragraph 2"],"questions":[{"prompt_en":"...","skill":"reading","focus":"main idea|title|detail|not mentioned|true|synonym|antonym|reference|paraphrase|inference|insertion|paragraph|purpose|attitude|summary","evidence_en":"...",' + QJSON + '}]}\n' +
        'explanation_vi: point to the paragraph and the clue, explain the reasoning (paraphrase or inference) and the trap in the most tempting distractor.';
    },
    poster(type, n, c) {
      const K = { notice: 'advertisement, notice, flyer, announcement, invitation, recruitment notice, event information, course information or public information', leaflet: 'leaflet, information sheet, set of instructions, service information, community notice or guide', flyer: 'flyer or leaflet' };
      const F = { notice: 'word forms, verb forms (to-infinitive, gerund, participles), collocations, prepositions, articles, relative and reduced relative clauses, pronouns, connectors and appropriate fixed expressions; options are single words or phrases of 2-4 words', leaflet: 'quantifiers and determiners (much, many, a great deal of, a number of), linking phrases (in addition to, despite, as a result of), phrasal verbs, collocations, verb patterns, comparison, passive voice and word choice by meaning; options are words or short phrases' };
      return header() + '\n\nTASK: cloze test on ' + (type === 'notice' ? 'a short public text ("Thông báo / quảng cáo / flyer")' : 'an informational text ("Leaflet / văn bản thông tin")') + '. Write ONE realistic ' + (K[c.kindKey] || K[type]) + ' about: ' + c.topic + '. Lay it out like the real printed text: a title, an optional subtitle, 3-7 short blocks (headings, short sentences or bullet points) and an optional footer with date, place or contact (invented; any email or website uses example.com; no real phone numbers). About 90-150 words in total; do not turn it into one long paragraph.\n' +
        'Insert exactly ' + n + ' numbered blanks written exactly as "(1) ______" ... "(' + n + ') ______" in order, each testing a different point: ' + (F[type] || F.notice) + '.\n' +
        (c.differ ? 'It must clearly differ in content, text type and tested points from this other text in the same test: ' + c.differ + '.\n' : '') + avoid(c) +
        'JSON: {"kind":"' + POSTER_KINDS.join('|') + '","title":"...","subtitle":"","blocks":[{"type":"heading|text|bullet","text":"... (1) ______ ..."}],"footer":"","questions":[{"blank":1,"skill":"grammar|vocabulary","focus":"...",' + QJSON + '}]}';
    },
  };
  const RMIX = {
    r1: ['main idea or best title', 'specific detail', 'specific detail', 'NOT mentioned or NOT true', 'vocabulary: closest in meaning', 'vocabulary: OPPOSITE in meaning', 'reference word', 'paraphrase of an underlined sentence', 'inference', 'in which paragraph does the writer mention ...'],
    r2: ['sentence insertion', 'reference word', 'vocabulary in context', 'paraphrase of an underlined sentence', 'inference', 'inference about implied meaning or the relation between paragraphs', "writer's purpose or attitude", 'best summary of the passage'],
    p5: ['main idea or best title', 'specific detail', 'vocabulary in context', 'reference word', 'inference'],
  };
  TH.readingMix = function (key, n) {
    const base = (RMIX[key] || RMIX.r1).slice(0, n), pad = RMIX.r1.concat(RMIX.r2);
    for (let i = 0; base.length < n; i++) { const m = pad[i % pad.length]; if (!/insertion/.test(m) || !base.some((x) => /insertion/.test(x))) base.push(m); }
    return base;
  };

  TH.plan = function (opt) {
    if (opt.kind === 'mock') {
      if (TH.checkFormat().length) throw bad('format');
      const L = TH.FORMAT.layouts[opt.layout] ? opt.layout : (TH.cfg().lastLayout === 'A' ? 'B' : 'A');
      return { key: 'mock', kind: 'mock', layout: L, units: TH.FORMAT.layouts[L].order.map((id) => { const f = TH.FORMAT.sections[id]; return { id, type: f.type, n: f.n, mix: f.mix || '', focus: 'mixed' }; }) };
    }
    const n = [5, 10, 15, 20].includes(Number(opt.n)) ? Number(opt.n) : 10;
    const pt = PT[opt.ptype] ? opt.ptype : 'mixed';
    const k = Math.max(1, Math.round(n / 5));
    const fives = (type, extra) => Array.from({ length: k }, (_, i) => Object.assign({ id: 'p' + (i + 1), type, n: 5, mix: 'p5', focus: 'mixed' }, extra || {}));
    let units;
    if (pt === 'ordering') units = n <= 10 ? [{ id: 'p1', type: 'ordering', n }] : [{ id: 'p1', type: 'ordering', n: Math.ceil(n / 2) }, { id: 'p2', type: 'ordering', n: Math.floor(n / 2) }];
    else if (pt === 'cloze') units = fives('cloze');
    else if (pt === 'vocab') units = fives('cloze', { focus: 'vocab' });
    else if (pt === 'grammar') units = fives('cloze', { focus: 'grammar' });
    else if (pt === 'notice') units = fives('notice');
    else if (pt === 'flyer') units = fives('leaflet', { kindKey: 'flyer' });
    else if (pt === 'reading') units = n === 5 ? [{ id: 'p1', type: 'reading', n: 5, mix: 'p5' }] : n === 10 ? [{ id: 'p1', type: 'reading', n: 10, mix: 'r1' }] : n === 15 ? [{ id: 'p1', type: 'reading', n: 10, mix: 'r1' }, { id: 'p2', type: 'reading', n: 5, mix: 'p5' }] : [{ id: 'p1', type: 'reading', n: 10, mix: 'r1' }, { id: 'p2', type: 'reading', n: 10, mix: 'r2' }];
    else { const order = EX.shuffle(['cloze', 'reading', 'notice', 'leaflet', 'ordering']); units = Array.from({ length: k }, (_, i) => ({ id: 'p' + (i + 1), type: order[i % order.length], n: 5, mix: 'p5', focus: 'mixed' })); }
    return { key: 'practice:' + pt + ':' + n, kind: 'practice', ptype: pt, n, units };
  };
  function topicPool(u) { return u.type === 'reading' ? TH.TOPICS.reading : u.type === 'cloze' ? TH.TOPICS.cloze.concat(TH.TOPICS.reading) : u.type === 'notice' ? TH.TOPICS.notice : u.type === 'leaflet' ? TH.TOPICS.leaflet : TH.TOPICS.ordering; }
  function pickCtx(u, taken) {
    const used = EX.LS.get(USED, []);
    const c = { avoid: used.slice(0, 12), kindKey: u.kindKey || u.type };
    if (u.type === 'ordering') {
      const pool = EX.shuffle(TH.TOPICS.ordering.filter((t) => !taken.includes(t)));
      c.topics = pool.slice(0, u.n); c.topics.forEach((t) => taken.push(t));
      c.seed = Math.random().toString(36).slice(2, 8);
      return c;
    }
    let f = null;
    for (let i = 0; i < 6; i++) { f = EX.freshTopic('thpt_' + u.type, topicPool(u)); if (!taken.includes(f.topic)) break; }
    taken.push(f.topic);
    c.topic = f.topic; c.seed = f.seed; c.avoid = used.slice(0, 8).concat(f.avoid || []);
    return c;
  }
  function draftFor(opt) {
    const plan0 = TH.plan(opt);
    let d = EX.LS.get(DRAFT, null);
    if (d && d.key === plan0.key && d.plan && Date.now() - (d.at || 0) < 6 * 3600e3 && (!opt.layout || d.plan.layout === opt.layout)) return d;
    const taken = [];
    d = { key: plan0.key, at: Date.now(), plan: plan0, ctx: {}, units: {} };
    plan0.units.forEach((u) => { d.ctx[u.id] = pickCtx(u, taken); });
    if (plan0.kind === 'mock' && d.ctx.leaflet) d.ctx.leaflet.differ = 'a ' + (d.ctx.notice ? d.ctx.notice.topic : 'public notice');
    return d;
  }
  const saveDraft = (d) => { d.at = d.at || Date.now(); EX.LS.set(DRAFT, d); };

  async function genUnit(u, c) {
    let out = null;
    const p = u.type === 'ordering' ? TH.prompt.ordering(u.n, c) : u.type === 'cloze' ? TH.prompt.cloze(u.n, c, u.focus) : u.type === 'reading' ? TH.prompt.reading(u, c) : TH.prompt.poster(u.type, u.n, c);
    await EX.ai(p, { json: true, profile: 'newest', temperature: 0.6, maxTokens: 16384, validate: (j) => { out = TH.normUnit(u, j); } });
    if (!out) throw bad('empty');
    return out;
  }
  async function pool(items, limit, fn) {
    let i = 0;
    const run = async () => { while (i < items.length) { const it = items[i++]; await fn(it); } };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  }
  TH.similar = function (a, b) {
    const w = (t) => new Set(String(t || '').toLowerCase().match(/[a-z]{5,}/g) || []);
    const A = w(a), B = w(b); let i = 0; A.forEach((x) => { if (B.has(x)) i += 1; });
    return i / Math.max(1, Math.min(A.size, B.size));
  };
  const unitText = (x) => (x ? [x.title].concat(x.paragraphs || [], [x.text || '']).join(' ') : '');

  TH.friendly = function (e) {
    const m = String((e && e.message) || e || '');
    if (/no key/i.test(m)) return 'Chưa có API key. Hãy thêm API key để AI tạo đề.';
    if (/429|quota|rate.?limit|resource_exhausted/i.test(m)) return 'API key đang tạm hết lượt sử dụng. Hãy đợi một lúc rồi thử lại hoặc thêm API key khác.';
    if (/401|403|api.?key|permission/i.test(m)) return 'API key không hợp lệ hoặc đã hết hiệu lực. Hãy kiểm tra lại API key.';
    if (/Failed to fetch|NetworkError|network|offline/i.test(m)) return 'Mất kết nối mạng. Hãy kiểm tra Internet rồi thử lại.';
    if (/503|overloaded|unavailable/i.test(m)) return 'Máy chủ AI đang quá tải. Hãy thử lại sau ít phút.';
    if (/404|not.?found|not.?supported/i.test(m)) return 'Model AI hiện chưa hỗ trợ yêu cầu này. Khi thử lại, ứng dụng sẽ tự dùng model khác.';
    if (/thpt|^AI_|invalid/i.test(m) || (e && e.invalid)) return 'AI trả về nội dung chưa đạt yêu cầu (thiếu câu, sai cấu trúc hoặc đáp án chưa rõ ràng).';
    return 'Có lỗi khi tạo đề. Hãy thử lại.';
  };
  const ST = { wait: '○', run: '◔', done: '✓', fail: '!' };
  function genView(host, plan, d) {
    const mock = plan.kind === 'mock';
    host.innerHTML = '<div class="thpt-gen" lang="vi"><div class="ex-spin" aria-hidden="true"></div><b>' + (mock ? 'Đang tạo đề thi thử 40 câu…' : 'Đang tạo bài luyện tập…') + '</b>' +
      '<small class="muted">AI soạn từng phần (tối đa 2 phần cùng lúc). Phần nào xong sẽ được lưu lại; đề chỉ mở khi đủ câu và qua bước kiểm tra.</small>' +
      '<ol class="thpt-gen-list">' + plan.units.map((u) => { const m = mock ? SEC[u.id] : TYPE_META[u.kindKey || u.type]; return '<li data-u="' + u.id + '" class="' + (d.units[u.id] ? 'done' : 'wait') + '"><span class="st" aria-hidden="true">' + (d.units[u.id] ? ST.done : ST.wait) + '</span><span class="tx"><b>' + esc(m.ico + ' ' + m.label) + '</b><small>' + u.n + ' câu</small></span></li>'; }).join('') + '</ol>' +
      '<p class="thpt-gen-note small muted" id="thGenNote"></p></div>';
  }
  function mark(host, id, st) {
    const li = host.querySelector('[data-u="' + id + '"]'); if (!li) return;
    li.className = st; const s = li.querySelector('.st'); if (s) s.textContent = ST[st] || '';
  }
  function failView(host, plan, d, failed, hooks, reason) {
    const mock = plan.kind === 'mock';
    host.innerHTML = '<div class="ex-err thpt-err" lang="vi"><b>Chưa tạo xong ' + (mock ? 'đề thi thử' : 'bài luyện tập') + '</b><p>' + esc(reason) + '</p>' +
      '<ol class="thpt-gen-list">' + plan.units.map((u) => { const m = mock ? SEC[u.id] : TYPE_META[u.kindKey || u.type]; const st = failed[u.id] ? 'fail' : d.units[u.id] ? 'done' : 'wait'; return '<li class="' + st + '"><span class="st">' + ST[st] + '</span><span class="tx"><b>' + esc(m.ico + ' ' + m.label) + '</b><small>' + (st === 'fail' ? 'Cần tạo lại' : st === 'done' ? 'Đã xong, được giữ lại' : 'Chưa tạo') + '</small></span></li>'; }).join('') + '</ol>' +
      '<p class="small muted">Khi thử lại, chỉ phần bị lỗi được tạo lại. Bài đang làm dở (nếu có) và dữ liệu cũ không bị ảnh hưởng.</p>' +
      '<div class="ex-row"><button class="ex-btn pri" data-retry>Tạo lại phần lỗi</button><button class="ex-btn ghost" data-home>Về trang THPT</button></div></div>';
    host.querySelector('[data-retry]').onclick = () => { if (hooks && hooks.retry) hooks.retry(); };
    host.querySelector('[data-home]').onclick = () => { location.hash = '#/thpt'; };
  }

  TH.create = async function (opt, host, hooks) {
    const d = draftFor(opt || {}), plan = d.plan;
    saveDraft(d);
    genView(host, plan, d);
    const failed = {};
    const todo = plan.units.filter((u) => !d.units[u.id]);
    const gen = async (u) => {
      mark(host, u.id, 'run');
      try { d.units[u.id] = await genUnit(u, d.ctx[u.id]); delete failed[u.id]; saveDraft(d); mark(host, u.id, 'done'); }
      catch (e) { failed[u.id] = e; mark(host, u.id, 'fail'); }
    };
    await pool(todo, 2, gen);
    const reads = plan.units.filter((u) => u.type === 'reading');
    if (!Object.keys(failed).length && reads.length === 2 && TH.similar(unitText(d.units[reads[0].id]), unitText(d.units[reads[1].id])) > 0.5) {
      const r2 = reads[1];
      delete d.units[r2.id];
      d.ctx[r2.id] = pickCtx(r2, [d.ctx[reads[0].id].topic]);
      d.ctx[r2.id].avoid = [d.units[reads[0].id].title].concat(d.ctx[r2.id].avoid || []);
      saveDraft(d);
      await gen(r2);
    }
    if (Object.keys(failed).length) {
      failView(host, plan, d, failed, hooks, TH.friendly(failed[Object.keys(failed)[0]]));
      const e = new Error('THPT_PARTIAL'); e.shown = true; throw e;
    }
    const note = host.querySelector('#thGenNote'); if (note) note.textContent = 'Đang ghép đề, đánh số câu và kiểm tra đáp án…';
    const A = TH.assemble(plan, d.units, opt || {});
    const errs = TH.validate(A);
    if (errs.length) {
      const f = {}; errs.forEach((x) => { if (x.sec) { delete d.units[x.sec]; f[x.sec] = bad(x.msg); } });
      if (!Object.keys(f).length) plan.units.forEach((u) => { delete d.units[u.id]; f[u.id] = bad('structure'); });
      saveDraft(d);
      failView(host, plan, d, f, hooks, 'Đề chưa qua bước kiểm tra cấu trúc và đáp án.');
      const e = new Error('THPT_INVALID'); e.shown = true; throw e;
    }
    const used = EX.LS.get(USED, []);
    A.sections.forEach((s) => { const t = (s.stimulus && s.stimulus.title) || ''; if (t) used.unshift(t.replace(/\{\{Q\d+\}\}/g, '').slice(0, 80)); });
    EX.LS.set(USED, [...new Set(used)].slice(0, 40));
    EX.LS.del(DRAFT);
    if (plan.kind === 'mock') TH.setCfg({ lastLayout: plan.layout });
    return A;
  };

  function catOf(type, q) {
    if (type === 'ordering') return 'ordering';
    const f = q.focus || '';
    if (type === 'reading') return /infer|impl|purpose|attitude|tone|summar|paraphras|relation/.test(f) ? 'inference' : /vocab|synonym|antonym|closest|opposite|meaning/.test(f) ? 'vocabulary' : 'reading';
    return q.skill === 'vocabulary' || /vocab|colloc|word choice|phrasal|word form|part of speech|meaning|expression|idiom/.test(f) ? 'vocabulary' : 'grammar';
  }
  const FILL = { cloze: 1, notice: 1, leaflet: 1 };
  const KIND_EN = (k) => (POSTER_KINDS.includes(k) ? k : 'text');
  function instruction(type, kind) {
    if (type === 'ordering') return 'Mark the letter A, B, C or D on your answer sheet to indicate the best arrangement of utterances or sentences to make a meaningful exchange or text in each of the following questions.';
    if (type === 'reading') return 'Read the following passage and mark the letter A, B, C or D on your answer sheet to indicate the best answer to each of the following questions.';
    if (type === 'cloze') return 'Read the following passage and mark the letter A, B, C or D on your answer sheet to indicate the option that best fits each of the numbered blanks.';
    return 'Read the following ' + KIND_EN(kind) + ' and mark the letter A, B, C or D on your answer sheet to indicate the option that best fits each of the numbered blanks.';
  }
  function shufflable(q) { return !q.options.every((o) => /^\[(I|II|III|IV)\]$/.test(o)) && !mentionsLetter(q); }
  function moveKey(q, to) {
    const a = LETTERS.indexOf(q.correct), b = LETTERS.indexOf(to); if (a < 0 || b < 0 || a === b) return;
    const o = q.options.slice(); [o[a], o[b]] = [o[b], o[a]]; q.options = o;
    const w = q.wrong_reason_vi || {}, wb = w[LETTERS[b]];
    delete w[LETTERS[a]]; delete w[LETTERS[b]];
    if (wb !== undefined) w[LETTERS[a]] = wb;
    q.wrong_reason_vi = w; q.correct = to;
  }
  TH.balance = function (sections) {
    const qs = []; sections.forEach((s) => s.questions.forEach((q) => { if (shufflable(q)) qs.push(q); }));
    const target = EX.shuffle(qs.map((_, i) => LETTERS[i % 4]));
    qs.forEach((q, i) => moveKey(q, target[i]));
  };
  TH.assemble = function (plan, units, opt) {
    let n = 0;
    const mock = plan.kind === 'mock';
    const sections = plan.units.map((u) => {
      const x = JSON.parse(JSON.stringify(units[u.id]));
      const meta = mock ? SEC[u.id] : TYPE_META[u.kindKey || u.type];
      const s = { id: u.id, type: x.type, label: meta.label, short: meta.short, ico: meta.ico, instruction: instruction(x.type, x.kind), from: n + 1, questions: [] };
      const map = {};
      x.questions.forEach((q, i) => { n += 1; q.n = n; q.id = u.id + '-' + (i + 1); q.cat = catOf(x.type, q); q.fill = !!FILL[x.type]; if (q.blank) map[q.blank] = n; delete q.blank; s.questions.push(q); });
      s.to = n;
      const sw = (t) => String(t || '').replace(/\{\{(\d+)\}\}/g, (m, k) => (map[k] ? '{{Q' + map[k] + '}}' : m));
      if (x.type === 'reading') s.stimulus = { title: x.title, paragraphs: x.paragraphs };
      else if (x.type === 'cloze') s.stimulus = { title: x.title, text: sw(x.text) };
      else if (FILL[x.type]) s.stimulus = { kind: x.kind, title: sw(x.title), subtitle: sw(x.subtitle), blocks: x.blocks.map((b) => ({ type: b.type, text: sw(b.text) })), footer: sw(x.footer) };
      return s;
    });
    TH.balance(sections);
    const pt = PT[plan.ptype];
    return {
      id: EX.uid(), exam: 'thpt', kind: plan.kind, v: 1, layout: plan.layout || '', ref: mock ? TH.FORMAT.layouts[plan.layout].ref : '',
      ptype: plan.ptype || '', feedback: mock ? 'end' : (opt.feedback === 'end' ? 'end' : 'instant'),
      title: mock ? 'Thi thử tốt nghiệp THPT' : 'Luyện tập · ' + (pt ? pt.name : 'THPT') + ' (' + n + ' câu)',
      createdAt: Date.now(), minutes: mock ? TH.FORMAT.minutes : 0, startedAt: mock ? 0 : Date.now(), endsAt: 0,
      total: n, sections, answers: {}, flags: {}, checked: {}, cur: 0,
    };
  };
  function stimText(s) { const st = s.stimulus || {}; return [st.title, st.subtitle, st.text, st.footer].concat((st.blocks || []).map((b) => b.text), st.paragraphs || []).join('\n'); }
  TH.validate = function (A) {
    const errs = [], add = (sec, msg) => errs.push({ sec, msg });
    if (!A || !Array.isArray(A.sections)) return [{ sec: '', msg: 'sections' }];
    if (A.kind === 'mock') {
      const L = TH.FORMAT.layouts[A.layout];
      if (!L) add('', 'layout');
      else if (A.sections.map((s) => s.id).join() !== L.order.join()) add('', 'order');
      A.sections.forEach((s) => { const f = TH.FORMAT.sections[s.id]; if (!f || s.questions.length !== f.n || s.type !== f.type) add(s.id, 'count'); });
      if (A.total !== TH.FORMAT.total) add('', 'total');
    }
    let k = 0; const ids = new Set();
    A.sections.forEach((s) => {
      if (s.from !== k + 1) add(s.id, 'from');
      s.questions.forEach((q) => {
        k += 1;
        if (q.n !== k) add(s.id, 'numbering');
        if (ids.has(q.id)) add(s.id, 'duplicate id'); ids.add(q.id);
        if (!Array.isArray(q.options) || q.options.length !== 4 || q.options.some((o) => !String(o || '').trim())) add(s.id, 'options');
        else if (new Set(q.options.map((o) => String(o).trim().toLowerCase())).size !== 4) add(s.id, 'duplicate options');
        if (!LETTERS.includes(q.correct)) add(s.id, 'key');
        if (!q.explanation_vi || String(q.explanation_vi).length < 12) add(s.id, 'explanation');
        if (q.wrong_reason_vi && q.wrong_reason_vi[q.correct]) add(s.id, 'reason for key');
        if (!TH.consistent(q.explanation_vi, q.correct)) add(s.id, 'explanation/key');
        if (s.type === 'reading' && !String(q.evidence_en || '').trim()) add(s.id, 'evidence');
        if (s.type === 'reading' && !String(q.prompt_en || '').trim()) add(s.id, 'prompt');
        if (s.type === 'ordering') {
          const keys = (q.items || []).map((x) => x.key);
          const okItems = keys.length >= 3 && keys.join('') === keys.map((_, i) => String.fromCharCode(97 + i)).join('');
          const perms = (q.options || []).map((o) => (String(o).match(/[a-f]/g) || []).join(''));
          if (!okItems || perms.some((p) => p.length !== keys.length || [...p].sort().join('') !== keys.join('')) || new Set(perms).size !== 4) add(s.id, 'ordering');
        }
      });
      if (s.to !== k) add(s.id, 'to');
      if (FILL[s.type]) {
        const txt = stimText(s);
        s.questions.forEach((q) => { if (count(txt, '{{Q' + q.n + '}}') !== 1) add(s.id, 'blank ' + q.n); });
        if ((txt.match(/\{\{Q\d+\}\}/g) || []).length !== s.questions.length) add(s.id, 'blank count');
        if (/\{\{\d+\}\}|_{3,}/.test(txt)) add(s.id, 'stray blank');
      }
      if (s.type === 'reading' && !(s.stimulus && Array.isArray(s.stimulus.paragraphs) && s.stimulus.paragraphs.length >= 2)) add(s.id, 'passage');
    });
    if (k !== A.total) add('', 'question count');
    return errs;
  };

  TH.flat = function (A) { const out = []; A.sections.forEach((s, si) => s.questions.forEach((q) => out.push({ q, s, si }))); return out; };
  TH.grade = function (A) {
    const F = TH.flat(A); let ok = 0, wrong = 0, blank = 0;
    const bySection = {}, bySkill = {}, byFocus = {};
    const add = (o, key, r) => { const x = o[key] = o[key] || { ok: 0, n: 0 }; x.n += 1; if (r) x.ok += 1; };
    F.forEach(({ q, s }) => {
      const g = A.answers[q.n] || '', r = g === q.correct;
      if (!g) blank += 1; else if (r) ok += 1; else wrong += 1;
      const b = bySection[s.id] = bySection[s.id] || { ok: 0, n: 0, label: s.short, type: s.type }; b.n += 1; if (r) b.ok += 1;
      add(bySkill, q.cat || 'reading', r); if (q.fill) add(bySkill, 'cloze', r);
      if (q.focus) add(byFocus, q.focus.slice(0, 40), r);
    });
    const focus = {}; Object.keys(byFocus).sort((a, b) => byFocus[b].n - byFocus[a].n).slice(0, 16).forEach((k) => { focus[k] = byFocus[k]; });
    const mock = A.kind === 'mock', end = A.submittedAt || Date.now();
    const stop = mock && A.endsAt ? Math.min(end, A.endsAt) : end;
    const duration = A.startedAt ? Math.max(0, Math.round((stop - A.startedAt) / 1000)) : 0;
    return { correct: ok, wrong, blank, total: F.length, score: mock ? TH.score(ok) : null, accuracy: F.length ? ok / F.length : 0, duration, bySection, bySkill, byFocus: focus };
  };
  TH.record = function (A, g) {
    return {
      kind: A.kind, title: A.title, layout: A.layout || '', ptype: A.ptype || '', score: g.score, correct: g.correct, wrong: g.wrong, blank: g.blank,
      total: g.total, accuracy: Math.round(g.accuracy * 1000) / 1000, duration: g.duration, bySection: g.bySection, bySkill: g.bySkill, byFocus: g.byFocus,
      detail: g.correct + '/' + g.total + ' câu đúng · ' + fmtDur(g.duration),
    };
  };

  TH.retryAttempt = function (A) {
    const F = TH.flat(A), byN = {};
    F.forEach(({ q }) => { byN[q.n] = q; });
    const wrong = new Set(F.filter(({ q }) => (A.answers[q.n] || '') !== q.correct).map(({ q }) => q.n));
    if (!wrong.size) return null;
    let n = 0; const sections = [];
    A.sections.forEach((s) => {
      const qs = s.questions.filter((q) => wrong.has(q.n)); if (!qs.length) return;
      const s2 = JSON.parse(JSON.stringify(Object.assign({}, s, { questions: qs })));
      const map = {};
      s2.from = n + 1;
      s2.questions.forEach((q) => { n += 1; map[q.n] = n; q.n = n; q.id = 'r' + n + '-' + q.id; });
      s2.to = n;
      const sw = (t) => String(t || '').replace(/\{\{Q(\d+)\}\}/g, (m, k) => (map[k] ? '{{Q' + map[k] + '}}' : (byN[k] ? byN[k].options[LETTERS.indexOf(byN[k].correct)] : '')));
      const st = s2.stimulus;
      if (st) { ['title', 'subtitle', 'text', 'footer'].forEach((f) => { if (st[f] != null) st[f] = sw(st[f]); }); if (st.blocks) st.blocks.forEach((b) => { b.text = sw(b.text); }); }
      sections.push(s2);
    });
    return { id: EX.uid(), exam: 'thpt', kind: 'practice', v: 1, layout: '', ref: '', ptype: 'retry', feedback: 'instant', retryOf: A.id, title: 'Làm lại câu sai · ' + String(A.title || '').replace(/^Làm lại câu sai · /, ''), createdAt: Date.now(), minutes: 0, startedAt: Date.now(), endsAt: 0, total: n, sections, answers: {}, flags: {}, checked: {}, cur: 0 };
  };

  TH.confirm = function (title, msg, ok, danger) {
    return new Promise((res) => {
      const b = EX.sheet('<div lang="vi"><p class="ex-p">' + EX.nl(msg) + '</p><div class="ex-row end"><button class="ex-btn ghost" data-no>Hủy</button><button class="ex-btn ' + (danger ? 'danger' : 'pri') + '" data-yes>' + esc(ok) + '</button></div></div>', { title, onClose: () => res(false) });
      b.querySelector('[data-no]').onclick = () => { EX.closeSheet(); res(false); };
      b.querySelector('[data-yes]').onclick = () => { EX.closeSheet(); res(true); };
    });
  };

  function blankBtn(A, k, cur, q, reveal) {
    const g = A.answers[k] || '', t = q && g ? q.options[LETTERS.indexOf(g)] : '';
    let cls = 'thpt-blank' + (g ? ' on' : '') + (k === cur ? ' cur' : '');
    if (reveal && q) cls += g === q.correct ? ' ok' : ' bad';
    return '<button type="button" class="' + cls + '" data-goq="' + k + '" aria-label="Chỗ trống ' + k + '"><b>(' + k + ')</b><span>' + (t ? esc(t) : '______') + '</span></button>';
  }
  function withBlanks(html, A, cur, byN, reveal) { return html.replace(/\{\{Q(\d+)\}\}/g, (m, k) => blankBtn(A, Number(k), cur, byN[k], reveal)); }
  TH.stimHtml = function (s, A, cur, byN, reveal) {
    const st = s.stimulus; if (!st) return '';
    if (s.type === 'reading') return '<article class="thpt-text" lang="en">' + (st.title ? '<h3>' + esc(st.title) + '</h3>' : '') + st.paragraphs.map((p, i) => '<p><span class="pn" aria-label="Paragraph ' + (i + 1) + '">' + (i + 1) + '</span>' + TH.rich(p) + '</p>').join('') + '</article>';
    if (s.type === 'cloze') return '<article class="thpt-text" lang="en">' + (st.title ? '<h3>' + esc(st.title) + '</h3>' : '') + String(st.text).split(/\n{2,}/).map((p) => '<p>' + withBlanks(TH.rich(p), A, cur, byN, reveal) + '</p>').join('') + '</article>';
    let blocks = '', ul = [];
    const flush = () => { if (ul.length) { blocks += '<ul>' + ul.join('') + '</ul>'; ul = []; } };
    st.blocks.forEach((b) => {
      const h = withBlanks(TH.rich(b.text), A, cur, byN, reveal);
      if (b.type === 'bullet') ul.push('<li>' + h + '</li>'); else { flush(); blocks += b.type === 'heading' ? '<h4>' + h + '</h4>' : '<p>' + h + '</p>'; }
    });
    flush();
    return '<article class="thpt-poster" lang="en"><div class="tp-kind">' + esc(st.kind || '') + '</div><h3>' + withBlanks(TH.rich(st.title), A, cur, byN, reveal) + '</h3>' + (st.subtitle ? '<p class="tp-sub">' + withBlanks(TH.rich(st.subtitle), A, cur, byN, reveal) + '</p>' : '') + blocks + (st.footer ? '<div class="tp-foot">' + withBlanks(TH.rich(st.footer), A, cur, byN, reveal) + '</div>' : '') + '</article>';
  };
  function itemsHtml(q) {
    return (q.intro ? '<p class="thpt-io" lang="en">' + TH.rich(q.intro) + '</p>' : '') + '<ol class="thpt-items" lang="en">' + q.items.map((it) => '<li><b>' + esc(it.key) + '.</b> <span>' + esc(it.text) + '</span></li>').join('') + '</ol>' + (q.outro ? '<p class="thpt-io" lang="en">' + TH.rich(q.outro) + '</p>' : '');
  }
  function reasonsHtml(q) {
    const w = q.wrong_reason_vi || {};
    const ks = LETTERS.filter((k) => k !== q.correct && w[k]);
    return ks.length ? '<div class="thpt-why"><b>Vì sao các phương án khác sai</b><ul>' + ks.map((k) => '<li><span class="k">' + k + '</span><span><i lang="en">' + esc(q.options[LETTERS.indexOf(k)]) + '</i> — ' + esc(w[k]) + '</span></li>').join('') + '</ul></div>' : '';
  }
  function explainHtml(q, s) {
    return '<div class="thpt-exp"><b>Giải thích</b><p>' + EX.nl(q.explanation_vi) + '</p></div>' + reasonsHtml(q) +
      (q.evidence_en && s.type === 'reading' ? '<div class="thpt-evi"><b>Bằng chứng trong bài đọc</b><blockquote lang="en">' + TH.rich(q.evidence_en) + '</blockquote></div>' : '') +
      (q.notes_vi ? '<div class="thpt-notes"><b>Từ vựng &amp; ngữ pháp quan trọng</b><p>' + EX.nl(q.notes_vi) + '</p></div>' : '');
  }

  function readyView(A, host, ctx) {
    const mock = A.kind === 'mock';
    host.innerHTML = '<div class="tst thpt-room" lang="vi"><header class="tst-bar"><button class="tst-x" data-exit aria-label="Thoát, đề được lưu lại">✕</button><div class="tst-t"><b>' + esc(A.title) + '</b><small>Đề đã sẵn sàng</small></div></header>' +
      '<div class="thpt-ready"><div class="ex-card"><h2>' + (mock ? 'Thi thử tốt nghiệp THPT – Tiếng Anh' : esc(A.title)) + '</h2>' +
      '<div class="thpt-chips"><span>' + A.total + ' câu hỏi</span>' + (mock ? '<span>' + A.minutes + ' phút</span><span>Thang điểm 10</span>' : '<span>Không giới hạn thời gian</span>') + '<span>4 phương án A–D</span></div>' +
      '<div class="thpt-plan">' + A.sections.map((s) => '<div><span>' + s.ico + ' ' + esc(s.label) + '</span><b>Câu ' + s.from + (s.to > s.from ? '–' + s.to : '') + '</b></div>').join('') + '</div>' +
      (mock ? '<p class="small muted">Bố cục đề tham chiếu mã đề ' + esc(A.ref) + ' năm ' + TH.FORMAT.year + ' (chỉ dùng cấu trúc, nội dung hoàn toàn mới).</p>' : '') +
      '<ul class="ex-ul small"><li>Chọn đáp án được lưu ngay; ứng dụng không tự chuyển câu.</li><li>Dùng 🔖 để đánh dấu câu cần xem lại; bảng 1–' + A.total + ' giúp chuyển nhanh.</li>' + (mock ? '<li>Đồng hồ ' + A.minutes + ' phút chạy theo giờ thật: đóng app hay tải lại trang không làm tăng thời gian. Hết giờ, bài được nộp tự động.</li>' : '') + '<li>Đáp án và lời giải chỉ hiện sau khi nộp bài.</li></ul>' +
      '<p class="thpt-label">' + esc(TH.TXT.label) + '</p>' +
      '<button class="ex-btn pri wide thpt-go" data-begin>' + (mock ? 'Bắt đầu tính giờ ' + A.minutes + ' phút' : 'Bắt đầu') + '</button></div></div></div>';
    host.querySelector('[data-exit]').onclick = () => ctx.exit();
    host.querySelector('[data-begin]').onclick = () => {
      A.startedAt = Date.now();
      if (mock) A.endsAt = A.startedAt + A.minutes * 60000;
      EX.active.save(A);
      room(A, host, ctx);
    };
  }

  TH.render = function (A, host, ctx) {
    document.body.classList.add('in-test');
    if (!A.startedAt) return readyView(A, host, ctx);
    if (A.kind === 'mock' && A.endsAt && Date.now() >= A.endsAt) {
      EX.toast('Đã hết giờ làm bài. Bài thi được nộp tự động.');
      return finish(A, ctx);
    }
    room(A, host, ctx);
  };
  function finish(A, ctx) {
    if (A.locked) return ctx.finishExam(null);
    A.locked = true;
    A.submittedAt = A.kind === 'mock' && A.endsAt ? Math.min(Date.now(), A.endsAt) : Date.now();
    EX.active.save(A);
    return ctx.finishExam(null);
  }

  function room(A, host, ctx) {
    const mock = A.kind === 'mock', instant = !mock && A.feedback === 'instant';
    A.checked = A.checked || {}; A.flags = A.flags || {}; A.answers = A.answers || {};
    const F = TH.flat(A), byN = {}; F.forEach(({ q }) => { byN[q.n] = q; });
    if (!(A.cur >= 0 && A.cur < F.length)) A.cur = 0;
    const wrap = document.createElement('div');
    wrap.className = 'tst thpt-room'; wrap.lang = 'vi';
    wrap.innerHTML = '<header class="tst-bar thpt-bar"><button class="tst-x" data-exit aria-label="Thoát, bài làm được lưu">✕</button><div class="tst-t"><b>' + esc(mock ? 'Thi thử THPT' : A.title) + '</b><small id="thWhere"></small></div>' +
      '<span class="thpt-clock' + (mock ? '' : ' up') + '" id="thClock" role="timer" aria-label="' + (mock ? 'Thời gian còn lại' : 'Thời gian đã làm') + '">--:--</span><button class="ex-btn pri sm thpt-submit" data-submit>' + (mock ? 'Nộp bài' : 'Kết thúc') + '</button></header>' +
      '<div class="thpt-stat" aria-live="polite"><span><b id="thDone">0</b> đã làm</span><span><b id="thLeft">0</b> chưa làm</span><span>🔖 <b id="thFl">0</b></span><span class="thpt-total">' + F.length + ' câu</span><div class="thpt-prog"><i id="thProg"></i></div></div>' +
      '<div class="thpt-body"><div class="thpt-gh" id="thGh"></div><div class="thpt-cols" id="thCols"><div class="thpt-stimw" id="thStimW"><div class="thpt-stim" id="thStim"></div><button class="thpt-stim-t" type="button" data-stimt>Mở rộng bài đọc</button></div><div class="thpt-qcol"><div class="thpt-strip" id="thStrip"></div><div id="thQ"></div></div></div></div>' +
      '<nav class="thpt-nav"><button class="ex-btn ghost sm" data-prev>‹ Câu trước</button><button class="thpt-qbtn" data-grid aria-label="Bảng câu hỏi"><span id="thPos"></span> ▦</button><button class="ex-btn pri sm" data-next>Câu sau ›</button></nav>';
    host.innerHTML = '';
    host.appendChild(wrap);
    const $q = (sel) => wrap.querySelector(sel);
    let group = -1, timer = null, warned = {};
    const save = () => EX.active.save(A);
    const done = () => F.filter(({ q }) => A.answers[q.n]).length;
    function stats() {
      const d = done(), fl = F.filter(({ q }) => A.flags[q.n]).length;
      $q('#thDone').textContent = d; $q('#thLeft').textContent = F.length - d; $q('#thFl').textContent = fl;
      $q('#thProg').style.width = Math.round(d / F.length * 100) + '%';
    }
    function strip(it) {
      $q('#thStrip').innerHTML = it.s.questions.length > 1 ? it.s.questions.map((q) => '<button type="button" data-goq="' + q.n + '" class="' + (A.answers[q.n] ? 'done' : 'un') + (A.flags[q.n] ? ' fl' : '') + (q.n === it.q.n ? ' cur' : '') + (A.checked[q.n] ? (A.answers[q.n] === q.correct ? ' ok' : ' bad') : '') + '" aria-label="Câu ' + q.n + '">' + q.n + '</button>').join('') : '';
    }
    function refreshBlanks(cur) {
      wrap.querySelectorAll('#thStim [data-goq]').forEach((b) => {
        const k = Number(b.dataset.goq), q = byN[k], g = A.answers[k] || '';
        b.classList.toggle('on', !!g); b.classList.toggle('cur', k === cur);
        b.classList.toggle('ok', !!(A.checked[k] && g === q.correct)); b.classList.toggle('bad', !!(A.checked[k] && g !== q.correct));
        const sp = b.querySelector('span'); if (sp) sp.textContent = g ? q.options[LETTERS.indexOf(g)] : '______';
      });
      const c = wrap.querySelector('#thStim [data-goq="' + cur + '"]');
      if (c) { const box = $q('#thStim'), r1 = c.getBoundingClientRect(), r0 = box.getBoundingClientRect(); if (r1.top < r0.top || r1.bottom > r0.bottom) box.scrollTop += r1.top - r0.top - 40; }
    }
    function qHtml(it) {
      const q = it.q, n = q.n, g = A.answers[n] || '', chk = !!A.checked[n];
      let body = '';
      if (it.s.type === 'ordering') body = itemsHtml(q);
      else if (q.prompt_en) body = '<p class="thpt-prompt" lang="en">' + TH.rich(q.prompt_en) + '</p>';
      else body = '<p class="thpt-prompt thpt-bq">Chọn phương án phù hợp nhất cho chỗ trống <b>(' + n + ')</b>.</p>';
      const opts = '<div class="thpt-opts" role="radiogroup" aria-label="Question ' + n + '">' + q.options.map((t, j) => {
        const k = LETTERS[j];
        let cls = 'thpt-opt' + (g === k ? ' on' : '');
        if (chk) cls += k === q.correct ? ' right' : g === k ? ' wrong' : ' dim';
        return '<button type="button" class="' + cls + '" role="radio" aria-checked="' + (g === k) + '" data-c="' + k + '"' + (chk ? ' disabled' : '') + '><span class="k">' + k + '</span><span class="t" lang="en">' + esc(t) + '</span></button>';
      }).join('') + '</div>';
      const tools = '<div class="thpt-qh"><span class="thpt-qn" lang="en">Question ' + n + '.</span><span class="thpt-diff">' + (DIFF[q.difficulty] || '') + '</span><button type="button" class="thpt-flag' + (A.flags[n] ? ' on' : '') + '" data-flag aria-pressed="' + !!A.flags[n] + '">🔖 ' + (A.flags[n] ? 'Đã đánh dấu' : 'Đánh dấu') + '</button></div>';
      let after = '';
      if (instant && !chk) after = '<button type="button" class="ex-btn pri wide" data-check' + (g ? '' : ' disabled') + '>Kiểm tra đáp án</button>';
      if (instant && chk) after = '<div class="thpt-fb ' + (g === q.correct ? 'ok' : 'bad') + '"><b>' + (g === q.correct ? '✓ Chính xác!' : '✗ Chưa đúng. Đáp án đúng: ' + q.correct) + '</b></div>' + explainHtml(q, it.s);
      const clear = g && !chk ? '<button type="button" class="thpt-clear" data-clear>Xóa đáp án đã chọn</button>' : '';
      return '<section class="thpt-q">' + tools + body + opts + clear + after + '</section>';
    }
    function draw(scrollTop) {
      const i = A.cur, it = F[i];
      if (it.si !== group) {
        group = it.si;
        const s = it.s;
        $q('#thGh').innerHTML = '<div class="thpt-gh-t"><span class="ico">' + s.ico + '</span><span><b>' + esc(s.label) + '</b><small>Câu ' + s.from + (s.to > s.from ? '–' + s.to : '') + '</small></span></div><details class="thpt-ins-en"><summary>Hướng dẫn</summary><p lang="en">' + esc(s.instruction) + '</p></details>';
        const st = TH.stimHtml(s, A, it.q.n, byN, false);
        $q('#thStim').innerHTML = st;
        $q('#thStimW').hidden = !st;
        $q('#thCols').classList.toggle('has-stim', !!st);
        $q('#thStim').scrollTop = 0;
      }
      $q('#thQ').innerHTML = qHtml(it);
      strip(it); refreshBlanks(it.q.n); stats();
      $q('#thWhere').textContent = 'Câu ' + it.q.n + '/' + F.length + ' · ' + it.s.short;
      $q('#thPos').textContent = it.q.n + '/' + F.length;
      $q('[data-prev]').disabled = i === 0;
      $q('[data-next]').textContent = i === F.length - 1 ? (mock ? 'Nộp bài' : 'Kết thúc') : 'Câu sau ›';
      if (scrollTop !== false) { try { window.scrollTo(0, 0); } catch (_) {} }
    }
    const go = (i) => { if (i < 0 || i >= F.length) return; A.cur = i; save(); draw(); };
    const goN = (n) => go(F.findIndex(({ q }) => q.n === n));
    function gridHtml() {
      return '<div class="bb-legend"><span><i class="cur"></i>Câu đang xem</span><span><i class="un"></i>Chưa trả lời</span><span><i class="dn"></i>Đã trả lời</span><span><i>🔖</i>Đánh dấu</span></div>' +
        A.sections.map((s) => '<div class="thpt-gsec">' + s.ico + ' ' + esc(s.short) + ' · ' + s.from + (s.to > s.from ? '–' + s.to : '') + '</div><div class="bb-grid thpt-grid">' + s.questions.map((q) => '<button type="button" data-goq="' + q.n + '" class="' + (A.answers[q.n] ? 'done' : 'un') + (A.flags[q.n] ? ' fl' : '') + (q.n === F[A.cur].q.n ? ' cur' : '') + '">' + q.n + '</button>').join('') + '</div>').join('') +
        '<button type="button" class="ex-btn pri wide" data-submit>' + (mock ? 'Nộp bài thi' : 'Kết thúc và xem kết quả') + '</button>';
    }
    async function submit(auto) {
      if (A.locked) return;
      if (!auto) {
        const left = F.length - done();
        const msg = mock
          ? (left ? 'Bạn còn ' + left + ' câu chưa trả lời. Câu bỏ trống được 0 điểm.\n' : 'Bạn đã trả lời đủ ' + F.length + ' câu.\n') + 'Sau khi nộp, bạn không thể sửa đáp án.'
          : (left ? 'Còn ' + left + ' câu chưa làm; các câu này được tính là bỏ trống.\n' : '') + 'Kết thúc lượt luyện tập và xem kết quả?';
        if (!(await TH.confirm(mock ? 'Nộp bài thi?' : 'Kết thúc luyện tập?', msg, mock ? 'Nộp bài' : 'Kết thúc'))) return;
        if (A.locked) return;
      }
      if (timer) timer.stop();
      document.removeEventListener('keydown', onKey);
      finish(A, ctx);
    }
    wrap.addEventListener('click', (e) => {
      const t = e.target;
      const c = t.closest('[data-c]');
      if (c) { const n = F[A.cur].q.n; if (A.locked || A.checked[n]) return; A.answers[n] = c.dataset.c; save(); $q('#thQ').innerHTML = qHtml(F[A.cur]); strip(F[A.cur]); refreshBlanks(n); stats(); EX.haptic && EX.haptic('success'); return; }
      const gq = t.closest('[data-goq]'); if (gq && wrap.contains(gq)) { goN(Number(gq.dataset.goq)); return; }
      if (t.closest('[data-flag]')) { const n = F[A.cur].q.n; A.flags[n] = !A.flags[n]; if (!A.flags[n]) delete A.flags[n]; save(); $q('#thQ').innerHTML = qHtml(F[A.cur]); strip(F[A.cur]); stats(); return; }
      if (t.closest('[data-clear]')) { const n = F[A.cur].q.n; if (A.locked || A.checked[n]) return; delete A.answers[n]; save(); $q('#thQ').innerHTML = qHtml(F[A.cur]); strip(F[A.cur]); refreshBlanks(n); stats(); return; }
      if (t.closest('[data-check]')) { const n = F[A.cur].q.n; if (!A.answers[n]) return; A.checked[n] = true; save(); $q('#thQ').innerHTML = qHtml(F[A.cur]); strip(F[A.cur]); refreshBlanks(n); return; }
      if (t.closest('[data-stimt]')) { const w = $q('#thStimW'); w.classList.toggle('open'); t.closest('[data-stimt]').textContent = w.classList.contains('open') ? 'Thu gọn bài đọc' : 'Mở rộng bài đọc'; return; }
      if (t.closest('[data-prev]')) { go(A.cur - 1); return; }
      if (t.closest('[data-next]')) { if (A.cur < F.length - 1) go(A.cur + 1); else submit(false); return; }
      if (t.closest('[data-grid]')) {
        const b = EX.sheet('<div lang="vi">' + gridHtml() + '</div>', { title: 'Bảng câu hỏi · ' + done() + '/' + F.length + ' đã làm' });
        b.addEventListener('click', (ev) => { const g = ev.target.closest('[data-goq]'); if (g) { EX.closeSheet(); goN(Number(g.dataset.goq)); } if (ev.target.closest('[data-submit]')) { EX.closeSheet(); submit(false); } });
        return;
      }
      if (t.closest('[data-submit]')) { submit(false); return; }
      if (t.closest('[data-exit]')) { if (timer) timer.stop(); document.removeEventListener('keydown', onKey); ctx.exit(); }
    });
    function onKey(e) {
      if (!document.body.contains(wrap) || document.getElementById('exSheet') || /input|textarea|select/i.test((e.target && e.target.tagName) || '')) return;
      const k = e.key;
      if (k === 'ArrowRight') { e.preventDefault(); if (A.cur < F.length - 1) go(A.cur + 1); }
      else if (k === 'ArrowLeft') { e.preventDefault(); go(A.cur - 1); }
      else if (/^[a-dA-D1-4]$/.test(k)) { const L = /\d/.test(k) ? LETTERS[Number(k) - 1] : k.toUpperCase(); const b = wrap.querySelector('#thQ [data-c="' + L + '"]'); if (b && !b.disabled) b.click(); }
    }
    document.addEventListener('keydown', onKey);
    EX.onCleanup(() => document.removeEventListener('keydown', onKey));
    if (mock) {
      timer = EX.countdown(A.endsAt, (s) => {
        const c = $q('#thClock'); if (!c) return;
        c.textContent = EX.fmtTime(s); c.classList.toggle('low', s <= 300);
        [[600, 'Còn 10 phút.'], [300, 'Còn 5 phút! Hãy rà soát các câu chưa làm.']].forEach(([x, m]) => { if (s <= x && s > x - 5 && !warned[x]) { warned[x] = 1; EX.toast(m); } });
      }, () => { EX.toast('Hết giờ! Bài thi được nộp tự động.'); submit(true); });
    } else {
      timer = EX.countdown(Date.now() + 864e5, () => { const c = $q('#thClock'); if (c) c.textContent = EX.fmtTime((Date.now() - A.startedAt) / 1000); });
    }
    draw();
  }

  TH.stats = function (hist) {
    const h = (hist || EX.history.of('thpt')).filter((x) => x && x.exam === 'thpt');
    const mocks = h.filter((x) => x.kind === 'mock' && typeof x.score === 'number');
    const prac = h.filter((x) => x.kind === 'practice');
    const recent = h.slice(0, 12), agg = {}, pt = {};
    recent.forEach((x) => {
      Object.keys(x.bySkill || {}).forEach((k) => { const a = agg[k] = agg[k] || { ok: 0, n: 0 }; a.ok += x.bySkill[k].ok; a.n += x.bySkill[k].n; });
    });
    prac.forEach((x) => { const a = pt[x.ptype] = pt[x.ptype] || { ok: 0, n: 0 }; a.ok += x.correct || 0; a.n += x.total || 0; });
    const weak = Object.keys(agg).filter((k) => CATS[k] && agg[k].n >= 4).map((k) => ({ k, ok: agg[k].ok, n: agg[k].n, p: agg[k].ok / agg[k].n })).sort((a, b) => a.p - b.p);
    const last3 = mocks.slice(0, 3);
    const pacc = prac.reduce((a, x) => [a[0] + (x.correct || 0), a[1] + (x.total || 0)], [0, 0]);
    return { count: h.length, mocks, prac, latest: mocks[0] || null, best: mocks.reduce((b, x) => Math.max(b, x.score), 0), avg3: last3.length ? Math.round(last3.reduce((a, x) => a + x.score, 0) / last3.length * 100) / 100 : null, pracAcc: pacc[1] ? pacc[0] / pacc[1] : null, agg, pt, weak };
  };

  TH.hubCard = function () {
    const st = TH.stats(), c = TH.cfg();
    return '<button class="exam-hero thpt" data-go="#/thpt" lang="vi"><div class="eh-top"><span class="eh-ico">🇻🇳</span><span class="eh-tag">Tiếng Anh · ' + TH.FORMAT.year + '</span></div><b>Tốt nghiệp THPT</b><small>Thi thử 40 câu/50 phút theo cấu trúc mới · luyện theo dạng · chữa bài bằng tiếng Việt</small>' +
      '<div class="eh-stats"><span><em>' + (st.latest ? TH.fmtScore(st.latest.score) : '—') + '</em>Điểm gần nhất</span><span><em>' + TH.fmtScore(c.target) + '</em>Mục tiêu</span><span><em>' + st.count + '</em>Bài đã làm</span></div><span class="eh-go">Vào luyện thi ›</span></button>';
  };
  function histItem(x) {
    const mock = x.kind === 'mock';
    return '<button class="hist-i" data-rev="' + esc(x.id) + '"><span class="hist-ico thpt">' + (mock ? '📝' : x.ptype === 'retry' ? '🔁' : (PT[x.ptype] || { ico: '🎯' }).ico) + '</span><span class="hist-t"><b>' + esc(x.title) + '</b><small>' + vnDate(x.at) + (x.detail ? ' · ' + esc(x.detail) : '') + '</small></span><span class="hist-s">' + (mock ? TH.fmtScore(x.score) + '<small>/10</small>' : pct(x.accuracy) + '<small>đúng</small>') + '</span></button>';
  }
  function histList(items, empty) { return items.length ? '<div class="hist">' + items.map(histItem).join('') + '</div>' : '<p class="muted center small">' + empty + '</p>'; }
  function bindHist(root) { EX.qsa('[data-rev]', root).forEach((b) => (b.onclick = () => { location.hash = '#/review/' + b.dataset.rev; })); }
  function keyWarn() {
    return EX.keys().length ? '' : '<div class="ex-warn"><b>Chưa có API key</b><span>AI cần API key Gemini của bạn để tạo đề và lời giải.</span><button class="ex-btn pri sm" data-keys>Thêm API key</button></div>';
  }
  function resumeThpt() {
    const a = EX.active.get();
    if (!a || a.exam !== 'thpt') return '';
    const left = a.kind === 'mock' && a.endsAt ? Math.max(0, Math.round((a.endsAt - Date.now()) / 60000)) : null;
    return '<div class="ex-resume"><span class="ex-resume-i">⏸️</span><div><b>Bài đang làm dở</b><small>' + esc(a.title) + ' · ' + (a.startedAt ? (left != null ? (left ? 'còn khoảng ' + left + ' phút' : 'đã hết giờ, sẽ nộp tự động') : 'lưu lúc ' + vnDate(a.savedAt)) : 'chưa bắt đầu tính giờ') + '</small></div><button class="ex-btn pri sm" data-th-resume>Làm tiếp</button><button class="ex-btn ghost sm" data-th-drop aria-label="Bỏ bài này">✕</button></div>';
  }
  function restoreHeld() {
    const h = EX.active.held && EX.active.held();
    if (!h) return;
    if (h.exam !== 'thpt') { EX.active.release(); return; }
    if (!EX.active.get()) { EX.active.release(); EX.active.save(h); }
  }
  function heldCard() {
    const h = EX.active.held && EX.active.held();
    if (!h || h.exam !== 'thpt') return '';
    return '<div class="ex-resume held"><span class="ex-resume-i">📦</span><div><b>' + TH.TXT.held + '</b><small>' + esc(h.title) + ' · bạn đang có một bài thi khác làm dở</small></div><button class="ex-btn soft sm" data-th-held>Làm tiếp</button><button class="ex-btn ghost sm" data-th-heldx aria-label="Bỏ bài đang giữ">✕</button></div>';
  }
  function practiceSheet(type) {
    const t = PT[type] || PT.mixed;
    const b = EX.sheet('<div lang="vi"><p class="ex-p">' + esc(t.d) + '. AI tạo câu hỏi mới theo đúng dạng của đề tốt nghiệp THPT.</p><div class="opt-h">Số câu</div><div class="chips" data-group="n"><button data-v="5">5</button><button class="on" data-v="10">10</button><button data-v="15">15</button><button data-v="20">20</button></div>' +
      '<div class="opt-h">Cách xem đáp án</div><div class="opts" data-group="fb"><button class="opt on" data-v="instant"><b>Xem giải thích ngay sau mỗi câu</b><small>Chọn đáp án → bấm Kiểm tra để biết đúng/sai và đọc lời giải</small></button><button class="opt" data-v="end"><b>Làm hết rồi mới xem kết quả</b><small>Giống làm bài thật, chữa bài ở cuối</small></button></div>' +
      '<p class="muted small">Không giới hạn thời gian. Kết quả luyện tập được lưu riêng với lịch sử thi thử.</p><button class="ex-btn pri wide" data-start>Bắt đầu luyện tập</button></div>', { title: t.ico + ' ' + t.name });
    b.addEventListener('click', (e) => { const x = e.target.closest('[data-group] [data-v]'); if (!x) return; EX.qsa('[data-v]', x.parentElement).forEach((y) => y.classList.toggle('on', y === x)); });
    b.querySelector('[data-start]').onclick = () => {
      const n = Number((b.querySelector('[data-group="n"] .on') || {}).dataset.v) || 10, fb = (b.querySelector('[data-group="fb"] .on') || {}).dataset.v || 'instant';
      EX.closeSheet(); EX.start('thpt', { kind: 'practice', ptype: t.id, n, feedback: fb });
    };
  }
  function weakHtml(st) {
    const rows = Object.keys(CATS).filter((k) => st.agg[k] && st.agg[k].n).map((k) => ({ k, p: st.agg[k].ok / st.agg[k].n, ok: st.agg[k].ok, n: st.agg[k].n }));
    if (!rows.length) return '<div class="ex-card thpt-weak"><h3>Phân tích điểm yếu</h3><p class="muted small">Làm một đề thi thử hoặc vài lượt luyện tập để ứng dụng phân tích dạng câu bạn còn yếu.</p></div>';
    const weak = st.weak.filter((w) => w.p < 0.7).slice(0, 2);
    return '<div class="ex-card thpt-weak"><h3>Phân tích điểm yếu <small class="muted">(12 bài gần nhất)</small></h3>' + rows.map((r) => '<div class="tw-row"><span>' + esc(CATS[r.k].name) + '</span>' + EX.bar(r.p, r.p >= 0.75 ? 'ok' : r.p >= 0.5 ? 'mid' : 'bad') + '<b>' + pct(r.p) + '</b><button class="lnk" data-pt="' + CATS[r.k].pt + '">Luyện</button></div>').join('') +
      (weak.length ? '<div class="tipcard"><b>Nên ưu tiên: ' + weak.map((w) => esc(CATS[w.k].name)).join(', ') + '</b><p>Tỷ lệ đúng dưới 70%. Chọn "Luyện" để làm thêm đúng dạng này, đọc kỹ phần chữa bài bằng tiếng Việt.</p></div>' : '<div class="tipcard ok"><b>Bạn đang làm tốt các dạng câu!</b><p>Tiếp tục thi thử định kỳ để giữ phong độ.</p></div>') + '</div>';
  }
  TH.home = function (view, api) {
    api.setHead(TH.TXT.title, TH.TXT.sub, '#/');
    restoreHeld();
    const st = TH.stats(), c = TH.cfg();
    const targets = [5, 6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10];
    const latest = st.latest;
    view.innerHTML = '<div class="thpt" lang="vi">' + keyWarn() + resumeThpt() + heldCard() +
      '<section class="thpt-hero"><div class="th-l">' + EX.ring(latest ? latest.score : 0, 10, latest ? TH.fmtScore(latest.score) : '—', 'điểm', 108) + '</div><div class="th-r"><b>' + (latest ? 'Điểm thi thử gần nhất' : 'Chưa có bài thi thử') + '</b>' +
      '<label class="exh-target">Mục tiêu <select id="thTgt">' + targets.map((v) => '<option value="' + v + '"' + (Number(c.target) === v ? ' selected' : '') + '>' + TH.fmtScore(v) + '</option>').join('') + '</select></label>' +
      '<div class="th-mini"><span><em>' + st.mocks.length + '</em>đề thi thử</span><span><em>' + (st.avg3 != null ? TH.fmtScore(st.avg3) : '—') + '</em>TB 3 đề</span><span><em>' + (st.pracAcc != null ? pct(st.pracAcc) : '—') + '</em>luyện tập</span></div></div></section>' +
      (latest && latest.score < Number(c.target) ? '<div class="tipcard"><b>Còn ' + TH.fmtScore(Math.round((Number(c.target) - latest.score) * 100) / 100) + ' điểm nữa để đạt mục tiêu ' + TH.fmtScore(c.target) + '</b><p>Mỗi câu đúng thêm được 0,25 điểm: cần đúng thêm khoảng ' + Math.ceil((Number(c.target) - latest.score) / 0.25) + ' câu.</p></div>' : '') +
      '<section class="thpt-mode mock"><div class="tm-h"><span class="tm-ico">📝</span><div><b>THI THỬ ĐỀ THI TỐT NGHIỆP THPT</b><small>Mô phỏng sát cấu trúc đề mới · mỗi lần là một đề mới do AI tạo</small></div></div>' +
      '<div class="thpt-chips"><span>40 câu hỏi</span><span>50 phút</span><span>Thang điểm 10</span><span>4 phương án/câu</span></div><button class="ex-btn pri wide thpt-go" data-mock>BẮT ĐẦU THI</button></section>' +
      '<section class="thpt-mode prac"><div class="tm-h"><span class="tm-ico">🎯</span><div><b>LUYỆN TẬP THEO DẠNG CÂU HỎI</b><small>Chọn dạng → số câu → cách xem đáp án</small></div></div><div class="thpt-types">' +
      TH.PTYPES.map((t) => { const a = st.pt[t.id]; return '<button class="thpt-type" data-pt="' + t.id + '"><span class="tt-ico">' + t.ico + '</span><b>' + esc(t.name) + '</b><small>' + esc(t.d) + '</small>' + (a && a.n ? '<em>' + pct(a.ok / a.n) + ' đúng</em>' : '') + '</button>'; }).join('') + '</div></section>' +
      weakHtml(st) +
      '<div class="ex-card"><h3>Điểm qua các lần thi thử</h3>' + (st.mocks.length > 1 ? EX.spark(st.mocks.slice(0, 12).reverse().map((x) => x.score), 0, 10) + '<p class="small muted">Gần nhất ' + TH.fmtScore(st.mocks[0].score) + ' · cao nhất ' + TH.fmtScore(st.best) + '</p>' : '<p class="muted small">Biểu đồ hiện sau từ 2 bài thi thử.</p>') + '</div>' +
      '<div class="ex-sec"><h3>Lịch sử</h3><button class="lnk" data-go="#/history/thpt">Xem tất cả</button></div>' +
      '<div class="rv-filter" id="thHt"><button class="on" data-h="mock">Thi thử (' + st.mocks.length + ')</button><button data-h="practice">Luyện tập (' + st.prac.length + ')</button></div><div id="thHl"></div>' +
      '<p class="ex-foot">' + esc(TH.TXT.label) + '<br>Cấu trúc tham chiếu: đề ' + TH.FORMAT.year + ' (mã đề 1102, 1116) – 40 câu, 50 phút, 0,25 điểm/câu.</p></div>';
    const showH = (k) => { view.querySelector('#thHl').innerHTML = histList((k === 'mock' ? st.mocks : st.prac).slice(0, 5), k === 'mock' ? 'Chưa có bài thi thử nào.' : 'Chưa có lượt luyện tập nào.'); bindHist(view.querySelector('#thHl')); EX.qsa('#thHt button', view).forEach((b) => b.classList.toggle('on', b.dataset.h === k)); };
    view.querySelector('#thHt').onclick = (e) => { const b = e.target.closest('[data-h]'); if (b) showH(b.dataset.h); };
    showH('mock');
    view.querySelector('#thTgt').onchange = (e) => { TH.setCfg({ target: Number(e.target.value) }); TH.home(view, api); };
    view.querySelector('[data-mock]').onclick = () => EX.start('thpt', { kind: 'mock' });
    EX.qsa('[data-pt]', view).forEach((b) => (b.onclick = () => practiceSheet(b.dataset.pt)));
    EX.qsa('[data-go]', view).forEach((b) => (b.onclick = () => { location.hash = b.dataset.go; }));
    const r = view.querySelector('[data-th-resume]'); if (r) r.onclick = () => { location.hash = '#/test'; };
    const dr = view.querySelector('[data-th-drop]'); if (dr) dr.onclick = async () => { if (await TH.confirm('Bỏ bài đang làm?', 'Bài làm dở và đáp án đã chọn sẽ bị xóa. Lịch sử các bài đã nộp không bị ảnh hưởng.', 'Bỏ bài', true)) { EX.active.clear(); TH.home(view, api); } };
    const hd = view.querySelector('[data-th-held]'); if (hd) hd.onclick = async () => {
      const cur = EX.active.get();
      if (cur && !(await TH.confirm(TH.TXT.replaceT, 'Bài đang làm dở' + (cur.title ? ' (' + cur.title + ')' : '') + ' sẽ được thay bằng bài thi THPT đang giữ.', 'Làm tiếp bài THPT', true))) return;
      const h = EX.active.release(); if (h) { EX.active.save(h); location.hash = '#/test'; }
    };
    const hx = view.querySelector('[data-th-heldx]'); if (hx) hx.onclick = async () => { if (await TH.confirm('Bỏ bài đang giữ?', 'Bài THPT đang được giữ lại sẽ bị xóa.', 'Bỏ bài', true)) { EX.active.release(); TH.home(view, api); } };
  };

  TH.historyPage = function (view, api) {
    api.setHead('Lịch sử luyện thi THPT', 'Thi thử và luyện tập được lưu riêng', '#/thpt');
    const st = TH.stats();
    view.innerHTML = '<div class="thpt" lang="vi">' + (st.mocks.length > 1 ? '<div class="ex-card"><h3>Điểm thi thử (thang 10)</h3>' + EX.spark(st.mocks.slice(0, 20).reverse().map((x) => x.score), 0, 10) + '</div>' : '') +
      '<div class="rv-filter" id="thHt"><button class="on" data-h="mock">Thi thử (' + st.mocks.length + ')</button><button data-h="practice">Luyện tập (' + st.prac.length + ')</button></div><div id="thHl"></div></div>';
    const showH = (k) => { view.querySelector('#thHl').innerHTML = histList(k === 'mock' ? st.mocks : st.prac, 'Chưa có dữ liệu.'); bindHist(view.querySelector('#thHl')); EX.qsa('#thHt button', view).forEach((b) => b.classList.toggle('on', b.dataset.h === k)); };
    view.querySelector('#thHt').onclick = (e) => { const b = e.target.closest('[data-h]'); if (b) showH(b.dataset.h); };
    showH('mock');
  };

  TH.reviewPage = function (A, R, view, api) {
    const g = A.result || TH.grade(A), mock = A.kind === 'mock', F = TH.flat(A), byN = {};
    F.forEach(({ q }) => { byN[q.n] = q; });
    api.setHead(A.title, 'Kết quả lúc ' + vnDate(R.at), '#/thpt');
    const secRows = A.sections.map((s) => { const b = g.bySection[s.id] || { ok: 0, n: s.questions.length }; const p = b.n ? b.ok / b.n : 0; return '<div class="ty-row"><span>' + s.ico + ' ' + esc(s.short) + ' <small class="muted">(câu ' + s.from + (s.to > s.from ? '–' + s.to : '') + ')</small></span>' + EX.bar(p, p >= 0.75 ? 'ok' : p >= 0.5 ? 'mid' : 'bad') + '<b>' + b.ok + '/' + b.n + '</b></div>'; }).join('');
    const weak = Object.keys(g.bySkill).filter((k) => CATS[k] && g.bySkill[k].n >= 2).map((k) => ({ k, p: g.bySkill[k].ok / g.bySkill[k].n, ok: g.bySkill[k].ok, n: g.bySkill[k].n })).sort((a, b) => a.p - b.p);
    const weakList = weak.filter((w) => w.p < 0.7).slice(0, 3);
    const wrongN = g.wrong + g.blank;
    let h = '<div class="thpt rv" lang="vi"><div class="rv-score">' + (mock ? EX.ring(g.score, 10, TH.fmtScore(g.score), 'điểm / 10', 112) : EX.ring(g.accuracy * 100, 100, pct(g.accuracy), 'đúng', 112)) +
      '<div class="rv-sc-t"><b>' + (mock ? TH.fmtScore(g.score) + ' điểm' : g.correct + '/' + g.total + ' câu đúng') + '</b><span>' + g.correct + ' đúng · ' + g.wrong + ' sai · ' + g.blank + ' bỏ trống</span><small class="muted">Tỷ lệ chính xác ' + pct(g.accuracy) + ' · thời gian ' + fmtDur(g.duration) + (mock ? ' / ' + A.minutes + ' phút' : '') + '</small>' + (mock ? '<small class="muted">Điểm = số câu đúng × 0,25 (chấm tự động trên máy).</small>' : '') + '</div></div>' +
      '<p class="thpt-label">' + esc(TH.TXT.label) + '</p>' +
      (A.sections.length > 1 ? '<div class="ex-card"><h3>Kết quả theo nhóm câu hỏi</h3>' + secRows + '</div>' : '') +
      (weak.length ? '<div class="ex-card"><h3>Dạng câu còn yếu</h3>' + (weakList.length ? weakList.map((w) => '<div class="tw-row"><span>' + esc(CATS[w.k].name) + '</span>' + EX.bar(w.p, w.p >= 0.5 ? 'mid' : 'bad') + '<b>' + w.ok + '/' + w.n + '</b><button class="lnk" data-pt="' + CATS[w.k].pt + '">Luyện</button></div>').join('') : '<p class="small muted">Không có dạng nào dưới 70%. Rất tốt!</p>') + '</div>' : '') +
      '<div class="rv-act">' + (wrongN ? '<button class="ex-btn pri" data-retry>Làm lại ' + wrongN + ' câu sai</button>' : '<button class="ex-btn pri" data-again>' + (mock ? 'Làm đề mới' : 'Luyện tiếp') + '</button>') + '<button class="ex-btn ghost" data-home>Về trang THPT</button></div>' +
      '<div class="rv-filter" id="rvF"><button class="on" data-f="all">Tất cả (' + g.total + ')</button><button data-f="bad">Sai (' + g.wrong + ')</button><button data-f="blank">Bỏ trống (' + g.blank + ')</button><button data-f="flag">🔖 Đánh dấu</button></div>' +
      (A.sections.length > 1 ? '<div class="rv-tabs" id="rvS"><button class="on" data-s="">Mọi phần</button>' + A.sections.map((s) => '<button data-s="' + esc(s.id) + '">' + s.ico + ' ' + esc(s.short) + '</button>').join('') + '</div>' : '') + '<div class="rv-list">';
    A.sections.forEach((s) => {
      h += '<div class="thpt-rv-sec" data-sec="' + esc(s.id) + '"><div class="rv-mod">' + s.ico + ' ' + esc(s.label) + ' · câu ' + s.from + (s.to > s.from ? '–' + s.to : '') + '</div>';
      if (s.stimulus) h += '<details class="rv-pass thpt-rv-stim"' + (s.type === 'reading' ? '' : ' open') + '><summary>' + (s.type === 'reading' ? 'Xem bài đọc' : 'Xem văn bản (đáp án đã chọn được tô màu)') + '</summary><div>' + TH.stimHtml(s, A, 0, byN, true) + '</div></details>';
      s.questions.forEach((q) => {
        const gv = A.answers[q.n] || '', ok = gv === q.correct, st = !gv ? 'blank' : ok ? 'ok' : 'bad';
        h += '<div class="rv-q thpt-rv-q ' + (ok ? 'ok' : 'bad') + '" data-st="' + st + (A.flags[q.n] ? ' flag' : '') + '"><div class="rv-q-h"><span class="q-n">' + q.n + '</span><span class="rv-mark">' + (ok ? '✓' : gv ? '✗' : '–') + '</span><span class="rv-type">' + esc((CATS[q.cat] || {}).name || '') + (q.focus ? ' · ' + esc(q.focus) : '') + ' · ' + (DIFF[q.difficulty] || '') + '</span></div>' +
          (s.type === 'ordering' ? itemsHtml(q) : q.prompt_en ? '<p class="rv-p" lang="en">' + TH.rich(q.prompt_en) + '</p>' : '<p class="rv-p">Chỗ trống (' + q.n + ')</p>') +
          '<div class="rv-chs">' + q.options.map((t, j) => { const k = LETTERS[j]; return '<div class="' + (k === q.correct ? 'right' : k === gv ? 'wrong' : '') + '"><b>' + k + '</b> <span lang="en">' + esc(t) + '</span>' + (k === gv ? ' <small>(bạn chọn)</small>' : '') + '</div>'; }).join('') + '</div>' +
          '<div class="rv-ans"><span>Bạn chọn: <b>' + (gv || 'bỏ trống') + '</b></span><span>Đáp án đúng: <b>' + q.correct + '</b></span></div>' + explainHtml(q, s) + '</div>';
      });
      h += '</div>';
    });
    h += '</div><div class="rv-act">' + (wrongN ? '<button class="ex-btn soft" data-retry>Làm lại ' + wrongN + ' câu sai</button>' : '') + '<button class="ex-btn ghost" data-home>Về trang THPT</button></div></div>';
    view.innerHTML = h;
    let f = 'all', sf = '';
    const apply = () => {
      EX.qsa('.thpt-rv-sec', view).forEach((sec) => {
        let any = false;
        EX.qsa('.thpt-rv-q', sec).forEach((q) => { const show = (f === 'all' || q.dataset.st.includes(f)) && (!sf || sec.dataset.sec === sf); q.hidden = !show; if (show) any = true; });
        sec.hidden = !any;
      });
    };
    view.querySelector('#rvF').onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; f = b.dataset.f; EX.qsa('#rvF button', view).forEach((x) => x.classList.toggle('on', x === b)); apply(); };
    const S = view.querySelector('#rvS'); if (S) S.onclick = (e) => { const b = e.target.closest('[data-s]'); if (!b) return; sf = b.dataset.s; EX.qsa('#rvS button', view).forEach((x) => x.classList.toggle('on', x === b)); apply(); };
    EX.qsa('[data-retry]', view).forEach((b) => (b.onclick = async () => {
      const R2 = TH.retryAttempt(A); if (!R2) return;
      const cur = EX.active.get();
      if (cur && !(await TH.confirm(TH.TXT.replaceT, 'Bạn đang có một bài làm dở' + (cur.title ? ' (' + cur.title + ')' : '') + '. Bài đó sẽ được thay bằng lượt làm lại câu sai.', 'Làm lại câu sai', true))) return;
      EX.active.save(R2); location.hash = '#/test';
    }));
    EX.qsa('[data-again]', view).forEach((b) => (b.onclick = () => EX.start('thpt', mock ? { kind: 'mock' } : (A.opt && A.ptype !== 'retry' ? A.opt : { kind: 'practice', ptype: A.ptype && PT[A.ptype] ? A.ptype : 'mixed', n: 10, feedback: 'instant' }))));
    EX.qsa('[data-home]', view).forEach((b) => (b.onclick = () => { location.hash = '#/thpt'; }));
    EX.qsa('[data-pt]', view).forEach((b) => (b.onclick = () => practiceSheet(b.dataset.pt)));
    try { window.scrollTo(0, 0); } catch (_) {}
  };

  TH.lockHtml = function () {
    return '<section class="ex-lock" role="alert" lang="vi"><span class="exl-ico" aria-hidden="true">🔒</span><h2>Luyện thi tốt nghiệp THPT dành cho gói PRO</h2><p>Thi thử 40 câu/50 phút theo cấu trúc đề mới, luyện tập theo từng dạng câu hỏi và chữa bài chi tiết bằng tiếng Việt. Nâng cấp PRO để sử dụng đầy đủ.</p>' +
      '<button class="ex-btn pri wide" data-pro-open>Xem gói PRO</button><button class="ex-btn ghost wide" data-pro-close>Đóng</button></section>';
  };
})();
