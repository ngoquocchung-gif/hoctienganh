/* English AI Tutor – Luyện thi IELTS (07/12/2026)
 *
 * Mô phỏng IELTS trên máy tính: Listening 4 phần (nghe một lần ở chế độ thi thật), Reading 3 bài đọc
 * (đoạn văn đánh chữ A, B, C…, đủ dạng câu hỏi), Writing Task 1/2 (biểu đồ vẽ bằng SVG, đếm từ, chấm 4 tiêu chí),
 * Speaking 3 phần (giám khảo đọc câu hỏi, 1 phút chuẩn bị Part 2, ghi âm, chấm 4 tiêu chí), Thi thử rút gọn 4 kỹ năng.
 * Phụ thuộc exam_core.js (window.EX). Bài đang làm lưu ở EX.active; kết quả ở EX.history + EX.reviews.
 */
(function () {
  'use strict';
  const EX = window.EX;
  const { $, esc, nl } = EX;
  const I = EX.ielts = {};

  // ------------------------------------------------------------------ cấu hình người học
  I.cfg = () => Object.assign({ module: 'Academic', target: 6.5 }, EX.LS.get('exam_ielts_cfg', {}));
  I.setCfg = (c) => EX.LS.set('exam_ielts_cfg', Object.assign(I.cfg(), c));

  I.SKILLS = {
    listening: { name: 'Listening', vi: 'Nghe', ico: '🎧', fmt: '4 phần · 40 câu · khoảng 30 phút', color: '#0f766e' },
    reading: { name: 'Reading', vi: 'Đọc', ico: '📖', fmt: '3 bài đọc · 40 câu · 60 phút', color: '#2563eb' },
    writing: { name: 'Writing', vi: 'Viết', ico: '✍️', fmt: 'Task 1 + Task 2 · 60 phút', color: '#c2410c' },
    speaking: { name: 'Speaking', vi: 'Nói', ico: '🎤', fmt: '3 phần · 11–14 phút', color: '#be185d' },
  };
  I.LPARTS = {
    1: { t: 'Part 1 · Hội thoại đời sống', d: '2 người nói về một tình huống hằng ngày (đặt chỗ, hỏi thông tin). Dạng: điền form/ghi chú.' },
    2: { t: 'Part 2 · Độc thoại đời sống', d: 'Một người giới thiệu địa điểm, sự kiện, dịch vụ. Dạng: trắc nghiệm, nối thông tin, điền từ.' },
    3: { t: 'Part 3 · Thảo luận học thuật', d: 'Sinh viên trao đổi với nhau hoặc với giảng viên về bài tập, dự án. Dạng: trắc nghiệm, nối.' },
    4: { t: 'Part 4 · Bài giảng học thuật', d: 'Một bài giảng về chủ đề học thuật. Dạng: điền ghi chú/câu, mỗi chỗ trống một từ.' },
  };
  I.RPARTS = {
    1: { t: 'Passage 1 · Dễ nhất', d: 'Khoảng 700 từ · 13 câu · 20 phút. TRUE/FALSE/NOT GIVEN, điền từ.' },
    2: { t: 'Passage 2 · Trung bình', d: 'Khoảng 800 từ · 13 câu · 20 phút. Nối tiêu đề đoạn, trắc nghiệm, điền tóm tắt.' },
    3: { t: 'Passage 3 · Khó nhất', d: 'Khoảng 900 từ · 14 câu · 20 phút. YES/NO/NOT GIVEN, trắc nghiệm, nối ý.' },
  };
  const TYPE_VI = { gap: 'Điền từ', mcq: 'Trắc nghiệm', tfng: 'TRUE / FALSE / NOT GIVEN', ynng: 'YES / NO / NOT GIVEN', match: 'Nối thông tin', heading: 'Nối tiêu đề đoạn' };
  const TYPE_TIP = {
    gap: 'Đọc kỹ giới hạn số từ (ONE WORD / NO MORE THAN TWO WORDS). Đoán trước loại từ cần điền (danh từ, số, tính từ) và kiểm tra chính tả, số ít/số nhiều.',
    mcq: 'Gạch chân từ khóa trong câu hỏi, tìm đoạn chứa ý được diễn đạt lại (paraphrase). Cẩn thận phương án nhắc đúng từ trong bài nhưng sai ý.',
    tfng: 'TRUE = bài nói đúng như vậy; FALSE = bài nói ngược lại; NOT GIVEN = bài không đề cập. Đừng dùng hiểu biết của mình, chỉ dựa vào bài.',
    ynng: 'YES/NO hỏi về QUAN ĐIỂM của tác giả. NOT GIVEN khi tác giả không bày tỏ ý kiến về điều đó.',
    match: 'Đọc hết danh sách lựa chọn trước, loại trừ dần. Thông tin trong bài thường được diễn đạt bằng từ khác.',
    heading: 'Tìm ý chính của cả đoạn (thường ở câu đầu/cuối), đừng chọn tiêu đề chỉ khớp một chi tiết nhỏ.',
  };
  I.TYPE_VI = TYPE_VI;

  const TOPICS = {
    listening: ['booking a holiday cottage', 'joining a sports centre', 'a lost property enquiry', 'renting a flat near campus', 'a community arts festival', 'a city cycling scheme', 'a museum audio tour', 'volunteering at a nature reserve', 'a new public library', 'a student accommodation office', 'a field trip to a wetland', 'a group project on renewable energy', 'a research presentation on urban noise', 'a lecture on coral reef ecology', 'a lecture on the history of glass', 'a lecture on sleep and memory', 'a lecture on bees and pollination', 'a course in first aid', 'a farmers market tour', 'a job interview for a summer camp'],
    reading: ['the history of the bicycle', 'urban rooftop farming', 'how octopuses learn', 'the science of procrastination', 'ancient Roman concrete', 'the decline of honeybees', 'deep-sea mining', 'the psychology of colour', 'microplastics in the ocean', 'the invention of the printing press', 'language extinction', 'the economics of fast fashion', 'artificial light at night', 'the Silk Road trade network', 'glaciers as water towers', 'the placebo effect', 'bamboo as a building material', 'animal migration and magnetism', 'the four-day working week', 'early human use of fire'],
    writing: ['online learning', 'public transport funding', 'working from home', 'plastic packaging', 'space exploration spending', 'tourism and local culture', 'children and smartphones', 'city green spaces', 'ageing populations', 'fast food advertising', 'university tuition fees', 'remote rural communities', 'professional sports salaries', 'artificial intelligence at work', 'recycling laws'],
    speaking: ['hometown', 'daily routine', 'music', 'reading', 'weather', 'friends', 'shopping', 'technology', 'food', 'travel', 'sport', 'art', 'nature', 'celebrations', 'learning new skills', 'neighbours', 'transport', 'photography'],
  };

  // ------------------------------------------------------------------ chuẩn hóa dữ liệu AI trả về
  const ROMAN = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii'];
  function cleanChoice(c) { return String(c == null ? '' : (typeof c === 'object' ? (c.text || c.label || '') : c)).replace(/^\s*\(?[A-Ea-e][).:\-]\s+/, '').trim(); }
  function normGroup(g, nStart) {
    let type = String(g.type || '').toLowerCase().replace(/[^a-z]/g, '');
    if (/tf|truefalse/.test(type)) type = 'tfng'; else if (/yn|yesno/.test(type)) type = 'ynng';
    else if (/head/.test(type)) type = 'heading'; else if (/match|feature|ending|classif/.test(type)) type = 'match';
    else if (/mcq|multiple|choice/.test(type)) type = 'mcq'; else type = 'gap';
    const out = { type, instruction: String(g.instruction || '').trim(), heading: String(g.heading || '').trim(), options: [], questions: [] };
    if (type === 'match' || type === 'heading') {
      out.options = (Array.isArray(g.options) ? g.options : []).map((o, i) => {
        if (typeof o === 'string') { const m = o.match(/^\s*([A-Za-z]{1,4})[).:\-]\s+(.*)$/); return m ? { key: m[1], text: m[2] } : { key: type === 'heading' ? ROMAN[i] : String.fromCharCode(65 + i), text: o }; }
        return { key: String(o.key || o.letter || (type === 'heading' ? ROMAN[i] : String.fromCharCode(65 + i))).trim(), text: String(o.text || o.label || '').trim() };
      }).filter((o) => o.key && o.text);
      if (out.options.length < 3) throw EX.invalid('match options');
    }
    let n = nStart;
    (Array.isArray(g.questions) ? g.questions : []).forEach((q) => {
      const x = { n: n++, type, prompt: String(q.prompt || q.question || q.q || '').trim(), answer: String(q.answer == null ? '' : q.answer).trim(), alts: Array.isArray(q.alts) ? q.alts.map(String) : [], explanation_vi: String(q.explanation_vi || q.explanation || '').trim(), evidence: String(q.evidence || '').trim() };
      if (!x.prompt && type !== 'heading') throw EX.invalid('empty prompt');
      if (type === 'mcq') {
        x.choices = (Array.isArray(q.choices) ? q.choices : Array.isArray(q.options) ? q.options : []).map(cleanChoice).filter(Boolean);
        if (x.choices.length < 3) throw EX.invalid('mcq choices');
        let k = x.answer.match(/^\(?([A-Ea-e])\)?$/) ? x.answer.replace(/[()]/g, '').toUpperCase() : '';
        if (!k) { const i = x.choices.findIndex((c) => EX.norm(c) === EX.norm(cleanChoice(x.answer))); if (i >= 0) k = String.fromCharCode(65 + i); }
        if (!k || k.charCodeAt(0) - 65 >= x.choices.length) throw EX.invalid('mcq answer');
        x.answer = k;
      } else if (type === 'match' || type === 'heading') {
        const keys = out.options.map((o) => o.key.toLowerCase());
        let a = x.answer.replace(/[().]/g, '').trim().toLowerCase();
        if (!keys.includes(a)) { const i = out.options.findIndex((o) => EX.norm(o.text) === EX.norm(x.answer)); a = i >= 0 ? keys[i] : ''; }
        if (!a) throw EX.invalid('match answer');
        x.answer = out.options[keys.indexOf(a)].key;
        if (type === 'heading' && !x.prompt) x.prompt = 'Paragraph ?';
      } else if (type === 'tfng' || type === 'ynng') {
        const a = EX.norm(x.answer);
        const map = type === 'tfng' ? { true: 'TRUE', t: 'TRUE', false: 'FALSE', f: 'FALSE', 'not given': 'NOT GIVEN', ng: 'NOT GIVEN' } : { yes: 'YES', y: 'YES', no: 'NO', n: 'NO', 'not given': 'NOT GIVEN', ng: 'NOT GIVEN' };
        if (!map[a]) throw EX.invalid('tfng answer');
        x.answer = map[a];
      } else {
        if (!x.answer) throw EX.invalid('gap answer');
        if (!/_{3,}|…{2,}|\.{4,}/.test(x.prompt)) x.prompt += ' ______';
      }
      out.questions.push(x);
    });
    if (!out.questions.length) throw EX.invalid('empty group');
    return out;
  }
  function normGroups(groups, nStart, expect) {
    let n = nStart; const out = [];
    (Array.isArray(groups) ? groups : []).forEach((g) => { const ng = normGroup(g, n); n += ng.questions.length; out.push(ng); });
    const total = n - nStart;
    if (expect && (total < expect - 2 || total > expect + 2)) throw EX.invalid('question count ' + total);
    return out;
  }
  I.allQuestions = (groups) => groups.flatMap((g) => g.questions);

  // ------------------------------------------------------------------ soạn đề
  function base(cfg) {
    return 'You are a senior IELTS item writer. Write ORIGINAL practice material in the authentic style and difficulty of the current IELTS ' + cfg.module + ' test (computer-delivered). Never copy official Cambridge/IELTS material. Use British English spelling. ' + EX.levelGuide() + ' Return valid JSON only.';
  }
  const LSPEC = {
    1: 'PART 1: a conversation between TWO speakers in an everyday social context (e.g. a customer phoning to book or enquire). Questions 10 in total, mainly FORM / NOTE / TABLE completion ("gap", word limit ONE WORD AND/OR A NUMBER). You may make the last 3-4 questions multiple choice. Answers include names spelt out letter by letter in the script, numbers, dates, prices.',
    2: 'PART 2: a MONOLOGUE in an everyday social context (e.g. a guide describing facilities, a radio talk about a local event). 10 questions: one group of multiple choice (3 options A-C) and one group of MATCHING (a box of 5-8 options A-G) or note completion.',
    3: 'PART 3: a conversation between TWO speakers in an educational context (two students, or a tutor and a student, discussing an assignment or project). 10 questions: multiple choice (3 options A-C) and MATCHING (box of options A-G). Include opinions, agreement/disagreement and changes of mind as distractors.',
    4: 'PART 4: an academic LECTURE (monologue) on a specific topic. 10 questions: NOTE or SENTENCE completion with word limit ONE WORD ONLY, following the order of the lecture, under a notes heading with sub-headings.',
  };
  async function genListeningPart(cfg, part, nStart) {
    const ft = EX.freshTopic('ielts_l' + part, TOPICS.listening);
    const two = part === 1 || part === 3;
    const d = await EX.ai(base(cfg) + '\n\nCreate one IELTS Listening ' + LSPEC[part] + '\nTopic idea: ' + ft.topic + ' (avoid: ' + ft.avoid.join('; ') + '). Seed ' + ft.seed + '.\n' +
      'Script: 500-700 words of natural spoken English with hesitations, self-corrections and distractors (a detail mentioned then corrected). ' + (two ? 'Exactly two speakers, one male and one female; begin EVERY turn with [S1] or [S2] on a new line.' : 'One speaker only; no speaker tags.') + ' The order of answers must follow the order of the script.\n' +
      'JSON: {"title":"short English title","intro_vi":"1 câu tiếng Việt: bạn sẽ nghe ai nói về gì","speakers":[{"tag":"S1","name":"...","gender":"male|female"}],"script":"...",' +
      '"groups":[{"type":"gap|mcq|match","instruction":"official-style instruction, e.g. Complete the notes below. Write ONE WORD AND/OR A NUMBER for each answer.","heading":"title of the form/notes (gap groups)","options":[{"key":"A","text":"..."}],' +
      '"questions":[{"prompt":"for gap: line of the form/notes with ______ where the answer goes; for mcq/match: the question","choices":["3 options, mcq only, no letters"],"answer":"exact answer (mcq: letter A-C; match: option key)","alts":["acceptable variants"],"explanation_vi":"...","evidence":"exact 3-10 word phrase from the script that gives the answer"}]}]}\n' +
      'Exactly 10 questions in total across the groups. Gap answers must appear word-for-word in the script and respect the word limit.',
      { json: true, validate: (j) => { if (!j || String(j.script || '').length < 800) throw EX.invalid('script'); j.groups = normGroups(j.groups, nStart, 10); } });
    return { part, title: String(d.title || ft.topic), intro_vi: String(d.intro_vi || ''), speakers: Array.isArray(d.speakers) ? d.speakers : [], script: String(d.script), groups: d.groups };
  }
  const RSPEC_AC = {
    1: 'READING PASSAGE 1 (easiest): about 700 words, factual/descriptive. 13 questions: TRUE/FALSE/NOT GIVEN (5-6) and sentence or note completion (NO MORE THAN TWO WORDS).',
    2: 'READING PASSAGE 2 (medium): about 800 words. 13 questions: MATCHING HEADINGS for paragraphs (a list of headings i-ix with 2-3 extra), multiple choice (4 options A-D), summary completion (ONE WORD ONLY).',
    3: 'READING PASSAGE 3 (hardest): about 900 words, argumentative with the writer\'s views. 14 questions: YES/NO/NOT GIVEN about the writer\'s claims, multiple choice (4 options A-D), matching sentence endings (options A-G).',
  };
  const RSPEC_GT = {
    1: 'GENERAL TRAINING SECTION 1: 2-3 short everyday texts (notices, adverts, timetables) about 600 words in total, labelled A, B, C. 13 questions: TRUE/FALSE/NOT GIVEN and matching information to texts A-C.',
    2: 'GENERAL TRAINING SECTION 2: a work-related text (staff guide, job description, training information) about 700 words. 13 questions: sentence/note completion (NO MORE THAN TWO WORDS) and matching headings.',
    3: 'GENERAL TRAINING SECTION 3: one longer general-interest text about 850 words. 14 questions: multiple choice (4 options A-D), YES/NO/NOT GIVEN or TRUE/FALSE/NOT GIVEN, summary completion.',
  };
  async function genReadingPart(cfg, part, nStart) {
    const ft = EX.freshTopic('ielts_r' + part, TOPICS.reading);
    const expect = part === 3 ? 14 : 13;
    const spec = (cfg.module === 'General Training' ? RSPEC_GT : RSPEC_AC)[part];
    const d = await EX.ai(base(cfg) + '\n\nCreate ' + spec + '\nTopic idea: ' + ft.topic + ' (avoid: ' + ft.avoid.join('; ') + '). Seed ' + ft.seed + '.\n' +
      'Split the text into paragraphs labelled A, B, C... (5-8 paragraphs). Use authentic paraphrase between text and questions; distractors must be plausible. NOT GIVEN items must be genuinely absent.\n' +
      'JSON: {"title":"...","subtitle":"optional one-line standfirst","paragraphs":[{"key":"A","text":"..."}],' +
      '"groups":[{"type":"tfng|ynng|gap|mcq|match|heading","instruction":"official-style instruction with the word limit","heading":"title of a summary/notes (gap groups, optional)","options":[{"key":"i or A","text":"..."}],' +
      '"questions":[{"prompt":"statement / question / sentence with ______ / for heading groups: Paragraph B","choices":["mcq only, 4 options, no letters"],"answer":"TRUE|FALSE|NOT GIVEN|YES|NO|letter|option key|exact words","alts":[],"explanation_vi":"...","evidence":"paragraph letter + exact 4-12 word phrase from the text"}]}]}\n' +
      'Exactly ' + expect + ' questions in total. Gap answers must be words copied from the text and respect the word limit.',
      { json: true, validate: (j) => { if (!Array.isArray(j.paragraphs) || j.paragraphs.length < 3) throw EX.invalid('paragraphs'); j.groups = normGroups(j.groups, nStart, expect); } });
    return { part, title: String(d.title || ft.topic), subtitle: String(d.subtitle || ''), paragraphs: d.paragraphs.map((p, i) => ({ key: String(p.key || String.fromCharCode(65 + i)), text: String(p.text || '') })), groups: d.groups };
  }
  const ESSAY = { opinion: 'opinion (To what extent do you agree or disagree?)', discussion: 'discussion (Discuss both views and give your own opinion.)', advdis: 'advantages and disadvantages', problem: 'problem and solution (causes/problems and measures)', twopart: 'two-part direct question' };
  I.ESSAY_VI = { random: 'Ngẫu nhiên', opinion: 'Đồng ý / Phản đối', discussion: 'Thảo luận 2 quan điểm', advdis: 'Ưu điểm – Nhược điểm', problem: 'Vấn đề – Giải pháp', twopart: 'Câu hỏi 2 phần' };
  I.CHART_VI = { random: 'Ngẫu nhiên', bar: 'Biểu đồ cột', line: 'Biểu đồ đường', pie: 'Biểu đồ tròn', table: 'Bảng số liệu' };
  async function genWriting(cfg, task, sub) {
    const ft = EX.freshTopic('ielts_w' + task, TOPICS.writing);
    if (task === 1 && cfg.module === 'Academic') {
      const type = sub && sub !== 'random' ? sub : EX.pick(['bar', 'line', 'pie', 'table']);
      const d = await EX.ai(base(cfg) + '\n\nCreate an IELTS Academic Writing Task 1 with a ' + type + ' ' + (type === 'table' ? '' : 'chart') + ' about ' + ft.topic + ' or a related topic (seed ' + ft.seed + '). Realistic data with clear trends and comparisons worth reporting.\n' +
        'JSON: {"prompt":"The ' + type + ' below shows ... Summarise the information by selecting and reporting the main features, and make comparisons where relevant.","chart":{"type":"' + type + '","title":"...","unit":"e.g. % or millions","x":["category or year labels, 3-7 items"],"series":[{"name":"...","values":[numbers, same length as x]}]},"tips_vi":["3 short Vietnamese tips specific to this chart"]}\n' +
        (type === 'pie' ? 'For pie: 1-2 series (each series is one pie, values sum to 100), x are the slices.' : type === 'line' ? 'For line: 2-4 series over 5-7 time points.' : 'Use 2-4 series.'),
        { json: true, validate: (j) => { const c = j && j.chart; if (!j.prompt || !c || !Array.isArray(c.x) || !Array.isArray(c.series) || !c.series.length) throw EX.invalid('chart'); c.series.forEach((s) => { s.values = (s.values || []).map(Number); if (s.values.length !== c.x.length || s.values.some(isNaN)) throw EX.invalid('chart values'); }); } });
      return { task: 1, kind: 'chart', prompt: d.prompt, chart: Object.assign(d.chart, { type }), tips_vi: d.tips_vi || [], min: 150, minutes: 20 };
    }
    if (task === 1) {
      const lt = sub && sub !== 'random' ? sub : EX.pick(['formal', 'semi-formal', 'informal']);
      const d = await EX.ai(base(cfg) + '\n\nCreate an IELTS General Training Writing Task 1 ' + lt + ' letter task related to ' + ft.topic + ' or everyday life (seed ' + ft.seed + ').\n' +
        'JSON: {"prompt":"situation in 1-2 sentences, then: Write a letter to ... In your letter","bullets":["3 bullet points"],"opening":"Dear ...,","tips_vi":["3 short Vietnamese tips about tone and structure"]}',
        { json: true, validate: (j) => { if (!j.prompt || !Array.isArray(j.bullets) || j.bullets.length < 3) throw EX.invalid('letter'); } });
      return { task: 1, kind: 'letter', letter: lt, prompt: d.prompt, bullets: d.bullets, opening: d.opening || 'Dear Sir or Madam,', tips_vi: d.tips_vi || [], min: 150, minutes: 20 };
    }
    const et = sub && sub !== 'random' ? sub : EX.pick(Object.keys(ESSAY));
    const d = await EX.ai(base(cfg) + '\n\nCreate an IELTS Writing Task 2 essay question, type: ' + ESSAY[et] + ', topic area: ' + ft.topic + ' (avoid: ' + ft.avoid.join('; ') + '; seed ' + ft.seed + ').\n' +
      'JSON: {"prompt":"background statement + the exact task question(s)","ideas_vi":["4 gợi ý ý tưởng ngắn bằng tiếng Việt (cả hai phía nếu có)"],"tips_vi":["3 mẹo bố cục ngắn cho dạng bài này"]}',
      { json: true, validate: (j) => { if (!j.prompt) throw EX.invalid('task2'); } });
    return { task: 2, kind: 'essay', essay: et, prompt: d.prompt, ideas_vi: d.ideas_vi || [], tips_vi: d.tips_vi || [], min: 250, minutes: 40 };
  }
  async function genSpeaking(cfg, parts, short) {
    const ft = EX.freshTopic('ielts_s', TOPICS.speaking);
    const d = await EX.ai(base(cfg) + '\n\nCreate an IELTS Speaking test set. Part 1 familiar topic: ' + ft.topic + ' (seed ' + ft.seed + '). Part 2 cue card and Part 3 discussion linked to each other (a different, more abstract theme).\n' +
      'JSON: {"part1":{"topic":"...","questions":["' + (short ? 3 : 5) + ' short questions"]},"part2":{"cue":"Describe ...","bullets":["You should say: what...","where/when...","who...","and explain why..."],"rounding":"one short follow-up question"},"part3":{"topic":"...","questions":["5 discussion questions, progressively more abstract"]}}',
      { json: true, validate: (j) => { if (!j.part1 || !Array.isArray(j.part1.questions) || !j.part2 || !j.part2.cue || !j.part3 || !Array.isArray(j.part3.questions)) throw EX.invalid('speaking'); } });
    return { parts, part1: d.part1, part2: d.part2, part3: d.part3 };
  }

  // ------------------------------------------------------------------ tạo bài
  /** opt: {kind, part, mode, task, sub, sp} */
  I.create = async function (opt, host) {
    const cfg = I.cfg();
    const A = { id: EX.uid(), exam: 'ielts', kind: opt.kind, module: cfg.module, mode: opt.mode || 'exam', createdAt: Date.now(), sections: [], cur: 0 };
    let ld;
    if (opt.kind === 'listening') {
      const parts = opt.part === 'full' ? [1, 2, 3, 4] : [Number(opt.part) || 1];
      A.title = 'Listening · ' + (opt.part === 'full' ? 'Đủ 4 phần' : 'Part ' + parts[0]);
      ld = EX.loading(host, 'Đang soạn đề ' + A.title, ['Viết kịch bản hội thoại/bài nói', 'Soạn ' + parts.length * 10 + ' câu hỏi đúng chuẩn', 'Thu âm bằng giọng đọc tự nhiên', 'Sắp xếp phòng thi']);
      const data = await Promise.all(parts.map((p, i) => genListeningPart(cfg, p, 1 + i * 10)));
      A.sections.push({ kind: 'listening', parts: data, answers: {}, flags: {} });
    } else if (opt.kind === 'reading') {
      const parts = opt.part === 'full' ? [1, 2, 3] : [Number(opt.part) || 1];
      A.title = 'Reading · ' + (opt.part === 'full' ? 'Đủ 3 bài đọc' : (cfg.module === 'Academic' ? 'Passage ' : 'Section ') + parts[0]);
      ld = EX.loading(host, 'Đang soạn đề ' + A.title, ['Viết bài đọc theo văn phong học thuật', 'Soạn câu hỏi và phương án gây nhiễu', 'Kiểm tra đáp án với bài đọc', 'Sắp xếp phòng thi']);
      let n = 1; const data = [];
      const res = await Promise.all(parts.map((p) => { const s = n; n += p === 3 ? 14 : 13; return genReadingPart(cfg, p, s); }));
      res.forEach((r) => data.push(r));
      A.sections.push({ kind: 'reading', parts: data, minutes: parts.length * 20, answers: {}, flags: {} });
    } else if (opt.kind === 'writing') {
      const task = Number(opt.task) || 2;
      A.title = 'Writing · Task ' + task;
      ld = EX.loading(host, 'Đang soạn đề ' + A.title, ['Chọn chủ đề mới', task === 1 && cfg.module === 'Academic' ? 'Tạo số liệu và vẽ biểu đồ' : 'Viết đề bài', 'Chuẩn bị gợi ý dàn ý']);
      A.sections.push({ kind: 'writing', w: await genWriting(cfg, task, opt.sub), text: '' });
    } else if (opt.kind === 'speaking') {
      const parts = opt.sp === 'full' || !opt.sp ? [1, 2, 3] : [Number(opt.sp)];
      A.title = 'Speaking · ' + (parts.length === 3 ? 'Đủ 3 phần' : 'Part ' + parts[0]);
      ld = EX.loading(host, 'Đang chuẩn bị ' + A.title, ['Chọn chủ đề', 'Soạn câu hỏi của giám khảo', 'Chuẩn bị phòng thi nói']);
      A.sections.push({ kind: 'speaking', s: await genSpeaking(cfg, parts, false), stage: 0 });
    } else if (opt.kind === 'mock') {
      A.title = 'Thi thử rút gọn 4 kỹ năng';
      ld = EX.loading(host, 'Đang soạn bộ đề thi thử', ['Listening Part 1', 'Reading ' + (cfg.module === 'Academic' ? 'Passage' : 'Section') + ' 1', 'Writing Task 2', 'Speaking Part 1 + 2', 'Thu âm bài nghe']);
      const [l, r, w, s] = await Promise.all([genListeningPart(cfg, EX.pick([1, 2]), 1), genReadingPart(cfg, 1, 1), genWriting(cfg, 2, 'random'), genSpeaking(cfg, [1, 2], true)]);
      A.sections.push({ kind: 'listening', parts: [l], answers: {}, flags: {} }, { kind: 'reading', parts: [r], minutes: 20, answers: {}, flags: {} }, { kind: 'writing', w, text: '' }, { kind: 'speaking', s, stage: 0 });
    }
    ld && ld.stop();
    EX.active.save(A);
    return A;
  };

  // ------------------------------------------------------------------ audio Listening (bộ nhớ tạm, không lưu)
  const audioCache = {};
  async function partAudio(A, si, p) {
    const k = A.id + ':' + si + ':' + p.part;
    if (!audioCache[k]) audioCache[k] = EX.ttsDialogue(p.script, p.speakers).catch((e) => { delete audioCache[k]; throw e; });
    return audioCache[k];
  }

  // ------------------------------------------------------------------ vẽ câu hỏi
  function qFlag(sec, n) { return '<button class="q-flag' + (sec.flags[n] ? ' on' : '') + '" data-flag="' + n + '" aria-label="Đánh dấu xem lại câu ' + n + '" title="Đánh dấu xem lại">⚑</button>'; }
  function renderGroup(g, sec) {
    const nums = g.questions.map((q) => q.n);
    const range = nums.length > 1 ? nums[0] + '–' + nums[nums.length - 1] : String(nums[0]);
    let h = '<section class="qg"><div class="qg-h"><b>Questions ' + range + '</b><span class="qg-type">' + esc(TYPE_VI[g.type]) + '</span></div>';
    if (g.instruction) h += '<p class="qg-ins">' + esc(g.instruction).replace(/((?:NO MORE THAN |ONE |TWO |THREE )(?:[A-Z]+ )*(?:WORDS?|NUMBER)(?: AND\/OR A NUMBER)?)/g, '<b>$1</b>') + '</p>';
    if (g.options && g.options.length) h += '<div class="qg-opts">' + g.options.map((o) => '<div><b>' + esc(o.key) + '</b><span>' + esc(o.text) + '</span></div>').join('') + '</div>';
    if (g.type === 'gap') {
      h += '<div class="qg-notes">' + (g.heading ? '<div class="qg-notes-h">' + esc(g.heading) + '</div>' : '');
      g.questions.forEach((q) => {
        const parts = q.prompt.split(/_{3,}|…{2,}|\.{4,}/);
        const inp = '<span class="gap-n">' + q.n + '</span><input class="gap" data-n="' + q.n + '" value="' + esc(sec.answers[q.n] || '') + '" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Câu ' + q.n + '">';
        h += '<div class="q gapq" id="q-' + q.n + '">' + esc(parts[0]) + inp + esc(parts.slice(1).join(' ')) + qFlag(sec, q.n) + '</div>';
      });
      h += '</div>';
    } else {
      g.questions.forEach((q) => {
        h += '<div class="q" id="q-' + q.n + '"><div class="q-top"><span class="q-n">' + q.n + '</span><div class="q-p">' + esc(q.prompt) + '</div>' + qFlag(sec, q.n) + '</div>';
        const cur = sec.answers[q.n] || '';
        if (g.type === 'tfng' || g.type === 'ynng') {
          const opts = g.type === 'tfng' ? ['TRUE', 'FALSE', 'NOT GIVEN'] : ['YES', 'NO', 'NOT GIVEN'];
          h += '<div class="pills">' + opts.map((o) => '<button class="pill' + (cur === o ? ' on' : '') + '" data-n="' + q.n + '" data-v="' + o + '">' + o + '</button>').join('') + '</div>';
        } else if (g.type === 'mcq') {
          h += '<div class="chs">' + q.choices.map((c, i) => { const k = String.fromCharCode(65 + i); return '<button class="ch' + (cur === k ? ' on' : '') + '" data-n="' + q.n + '" data-v="' + k + '"><span class="ch-k">' + k + '</span><span>' + esc(c) + '</span></button>'; }).join('') + '</div>';
        } else {
          h += '<select class="sel" data-n="' + q.n + '"><option value="">— Chọn —</option>' + g.options.map((o) => '<option value="' + esc(o.key) + '"' + (cur === o.key ? ' selected' : '') + '>' + esc(o.key) + ' · ' + esc(o.text.slice(0, 60)) + '</option>').join('') + '</select>';
        }
        h += '</div>';
      });
    }
    return h + '</section>';
  }
  function bindAnswers(root, sec, onChange) {
    root.addEventListener('input', (e) => { const t = e.target; if (t.classList.contains('gap')) { sec.answers[t.dataset.n] = t.value; onChange(); } });
    root.addEventListener('change', (e) => { const t = e.target; if (t.classList.contains('sel')) { sec.answers[t.dataset.n] = t.value; onChange(); } });
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-v][data-n]');
      if (b) { const n = b.dataset.n; sec.answers[n] = sec.answers[n] === b.dataset.v ? '' : b.dataset.v; EX.qsa('[data-n="' + n + '"][data-v]', root).forEach((x) => x.classList.toggle('on', x.dataset.v === sec.answers[n])); onChange(); return; }
      const f = e.target.closest('[data-flag]');
      if (f) { const n = f.dataset.flag; sec.flags[n] = !sec.flags[n]; f.classList.toggle('on', !!sec.flags[n]); onChange(); }
    });
  }
  function navBubbles(qs, sec) {
    return qs.map((q) => { const a = String(sec.answers[q.n] || '').trim(); return '<button class="nb' + (a ? ' done' : '') + (sec.flags[q.n] ? ' flag' : '') + '" data-go="' + q.n + '">' + q.n + '</button>'; }).join('');
  }

  // ------------------------------------------------------------------ phòng thi Listening / Reading
  I.renderObjective = function (A, host, ctx) {
    const sec = A.sections[A.cur];
    const isL = sec.kind === 'listening';
    const qs = sec.parts.flatMap((p) => I.allQuestions(p.groups));
    const exam = A.mode === 'exam';
    document.body.classList.add('in-test');
    host.innerHTML = '<div class="tst">' +
      '<header class="tst-bar"><button class="tst-x" data-exit aria-label="Thoát (bài được lưu)">✕</button><div class="tst-t"><b>' + esc(isL ? 'Listening' : 'Reading') + '</b><small>' + esc(A.title) + (A.sections.length > 1 ? ' · Phần ' + (A.cur + 1) + '/' + A.sections.length : '') + '</small></div>' +
      '<span class="tst-time" id="tTime">' + (exam ? '--:--' : '∞') + '</span><button class="ex-btn pri sm" data-submit>Nộp bài</button></header>' +
      (isL ? '<div class="tst-audio" id="tAudio"></div>' : '<div class="tst-tabs" id="tTabs"><button class="on" data-tab="text">📄 Bài đọc</button><button data-tab="qs">❓ Câu hỏi ' + qs[0].n + '–' + qs[qs.length - 1].n + '</button></div>') +
      '<div class="tst-body ' + (isL ? 'one' : 'split') + '" id="tBody">' +
      (isL ? '' : '<article class="tst-text show" id="tText">' + sec.parts.map((p) => '<div class="rp"><h2>' + esc(p.title) + '</h2>' + (p.subtitle ? '<p class="rp-sub">' + esc(p.subtitle) + '</p>' : '') + p.paragraphs.map((x) => '<p><b class="pk">' + esc(x.key) + '</b>' + esc(x.text) + '</p>').join('') + '</div>').join('') + '<div class="hl-tip">💡 Bôi đen một đoạn rồi bấm <b>🖍 Tô sáng</b> để đánh dấu ý quan trọng.</div></article>') +
      '<div class="tst-qs" id="tQs">' + sec.parts.map((p) => (sec.parts.length > 1 || isL ? '<div class="part-h" id="part-' + p.part + '"><b>' + (isL ? 'Part ' + p.part : (A.module === 'Academic' ? 'Passage ' : 'Section ') + p.part) + '</b>' + (isL && p.intro_vi ? '<span>' + esc(p.intro_vi) + '</span>' : '') + '</div>' : '') + p.groups.map((g) => renderGroup(g, sec)).join('')).join('') +
      '<div class="tst-end"><button class="ex-btn pri wide" data-submit>Nộp bài và xem kết quả</button></div></div></div>' +
      '<nav class="tst-nav" id="tNav" aria-label="Danh sách câu hỏi">' + navBubbles(qs, sec) + '</nav>' +
      '<button class="hl-btn" id="hlBtn" hidden>🖍 Tô sáng</button></div>';
    const save = () => { EX.active.save(A); $('tNav').innerHTML = navBubbles(qs, sec); };
    bindAnswers($('tQs'), sec, save);
    $('tNav').onclick = (e) => { const b = e.target.closest('[data-go]'); if (!b) return; showTab('qs'); const el = $('q-' + b.dataset.go); if (el) { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('pulse'); setTimeout(() => el.classList.remove('pulse'), 1200); const i = el.querySelector('input,select,button'); if (i && i.tagName !== 'BUTTON') setTimeout(() => i.focus({ preventScroll: true }), 350); } };
    function showTab(t) { if (isL) return; EX.qsa('#tTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); $('tText').classList.toggle('show', t === 'text'); $('tQs').classList.toggle('show', t === 'qs'); }
    if (!isL) { $('tTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) showTab(b.dataset.tab); }; showTab('text'); bindHighlight($('tText')); }
    let timer = null, audioEl = null, stopped = false;
    const submit = async (auto) => {
      const empty = qs.filter((q) => !String(sec.answers[q.n] || '').trim()).length;
      if (!auto && empty && !(await EX.confirm('Nộp bài?', 'Bạn còn ' + empty + ' câu chưa trả lời. Câu bỏ trống tính là sai.', 'Nộp bài'))) return;
      timer && timer.stop(); stopAudio();
      ctx.finishSection(gradeObjective(A, sec, qs));
    };
    EX.qsa('[data-submit]', host).forEach((b) => (b.onclick = () => submit(false)));
    host.querySelector('[data-exit]').onclick = ctx.exit;
    const tick = (s) => { const el = $('tTime'); if (el) { el.textContent = EX.fmtTime(s); el.classList.toggle('low', s <= 300); } };
    const startTimer = (endsAt) => { sec.endsAt = endsAt; EX.active.save(A); timer = EX.countdown(endsAt, tick, () => { EX.toast('Hết giờ! Bài được nộp tự động.'); submit(true); }); };
    if (!isL) {
      if (exam) startTimer(sec.endsAt || Date.now() + sec.minutes * 60000);
      else { const t0 = Date.now(); timer = EX.countdown(Date.now() + 864e5, () => { const el = $('tTime'); if (el) el.textContent = EX.fmtTime((Date.now() - t0) / 1000); }); }
      sec.startedAt = sec.startedAt || Date.now();
      return;
    }
    // --- Listening: phát lần lượt từng phần
    function stopAudio() { stopped = true; if (audioEl) { try { audioEl.pause(); } catch (_) {} } }
    EX.onCleanup(stopAudio);
    const box = $('tAudio');
    const playIdx = async (i) => {
      const p = sec.parts[i];
      box.innerHTML = '<div class="au-row"><span class="au-ico">⏳</span><div class="au-t"><b>Đang thu âm Part ' + p.part + '…</b><small>Lần đầu mất khoảng 10–30 giây</small></div></div>';
      let blob;
      try { blob = await partAudio(A, A.cur, p); } catch (e) { box.innerHTML = '<div class="au-row err"><span class="au-ico">⚠️</span><div class="au-t"><b>Chưa tạo được audio</b><small>' + esc(EX.friendly(e)) + '</small></div><button class="ex-btn sm" data-retry>Thử lại</button></div>'; box.querySelector('[data-retry]').onclick = () => playIdx(i); return; }
      if (stopped) return;
      const url = URL.createObjectURL(blob);
      const el = document.getElementById('part-' + p.part); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      if (!exam) {
        box.innerHTML = '<div class="au-row"><span class="au-ico">🎧</span><div class="au-t"><b>Part ' + p.part + ' · ' + esc(p.title) + '</b><small>Chế độ luyện tập: nghe lại, tua thoải mái</small></div></div><audio controls preload="auto" src="' + url + '"></audio><div class="au-rate">' + [0.8, 1, 1.15].map((r) => '<button data-rate="' + r + '"' + (r === 1 ? ' class="on"' : '') + '>' + r + '×</button>').join('') + (sec.parts.length > 1 ? sec.parts.map((x, j) => '<button data-part="' + j + '"' + (j === i ? ' class="on"' : '') + '>P' + x.part + '</button>').join('') : '') + '</div>';
        audioEl = box.querySelector('audio');
        box.querySelector('.au-rate').onclick = (e) => { const r = e.target.closest('[data-rate]'); if (r) { audioEl.playbackRate = Number(r.dataset.rate); EX.qsa('[data-rate]', box).forEach((x) => x.classList.toggle('on', x === r)); } const pp = e.target.closest('[data-part]'); if (pp) { stopped = false; playIdx(Number(pp.dataset.part)); } };
        return;
      }
      // chế độ thi thật: 20 giây đọc trước câu hỏi rồi phát một lần, không tua
      audioEl = new Audio(url);
      box.innerHTML = '<div class="au-row"><span class="au-ico">📝</span><div class="au-t"><b>Part ' + p.part + ': đọc trước câu hỏi</b><small id="auPrep">Audio tự phát sau 20 giây</small></div><button class="ex-btn sm" data-now>Nghe ngay</button></div><div class="au-prog"><i id="auBar"></i></div>';
      let prep = EX.countdown(Date.now() + 20000, (s) => { const x = $('auPrep'); if (x) x.textContent = 'Audio tự phát sau ' + s + ' giây'; }, () => go());
      box.querySelector('[data-now]').onclick = () => { prep.stop(); go(); };
      function go() {
        prep.stop(); if (stopped) return;
        box.innerHTML = '<div class="au-row"><span class="au-ico live">🔊</span><div class="au-t"><b>Part ' + p.part + ' đang phát · chỉ nghe một lần</b><small id="auT">00:00</small></div></div><div class="au-prog"><i id="auBar"></i></div>';
        audioEl.ontimeupdate = () => { const b = $('auBar'), t = $('auT'); if (b && audioEl.duration) b.style.width = (audioEl.currentTime / audioEl.duration * 100) + '%'; if (t) t.textContent = EX.fmtTime(audioEl.currentTime) + ' / ' + EX.fmtTime(audioEl.duration || 0); };
        audioEl.onended = () => { if (i + 1 < sec.parts.length) playIdx(i + 1); else { box.innerHTML = '<div class="au-row"><span class="au-ico">✅</span><div class="au-t"><b>Hết phần nghe</b><small>Bạn có 2 phút kiểm tra lại đáp án</small></div></div>'; startTimer(Date.now() + 120000); } };
        audioEl.play().catch(() => { box.innerHTML = '<div class="au-row"><span class="au-ico">▶️</span><div class="au-t"><b>Chạm để phát audio</b></div><button class="ex-btn pri sm" data-play>Phát</button></div>'; box.querySelector('[data-play]').onclick = () => { go(); }; });
      }
    };
    playIdx(0);
  };
  function bindHighlight(root) {
    const btn = $('hlBtn');
    document.addEventListener('selectionchange', () => {
      const s = window.getSelection();
      if (!s || s.isCollapsed || !root.contains(s.anchorNode)) { btn.hidden = true; return; }
      btn.hidden = false;
    });
    btn.onmousedown = (e) => e.preventDefault();
    btn.onclick = () => {
      const s = window.getSelection(); if (!s || s.isCollapsed) return;
      const r = s.getRangeAt(0);
      try { const m = document.createElement('mark'); m.className = 'hl'; r.surroundContents(m); } catch (_) { EX.toast('Chỉ tô được trong cùng một đoạn văn.'); }
      s.removeAllRanges(); btn.hidden = true;
    };
    root.addEventListener('click', (e) => {
      const m = e.target.closest('mark.hl'); if (!m) return;
      const go = () => m.replaceWith(document.createTextNode(m.textContent));
      // 07/12/2026 (đợt 17): hỏi bằng bảng trượt của app thay confirm() của trình duyệt
      if (window.AppWebView && window.AppWebView.showConfirm) window.AppWebView.showConfirm('Bỏ tô sáng đoạn này?', (ok) => { if (ok) go(); });
      else if (confirm('Bỏ tô sáng đoạn này?')) go();
    });
  }
  function gradeObjective(A, sec, qs) {
    let ok = 0; const byType = {};
    const items = qs.map((q) => {
      const given = String(sec.answers[q.n] || '').trim();
      const right = q.type === 'mcq' || q.type === 'match' || q.type === 'heading' ? given.toLowerCase() === q.answer.toLowerCase() : EX.sameAnswer(given, q);
      if (right) ok++;
      const t = byType[q.type] = byType[q.type] || { ok: 0, n: 0 }; t.n++; if (right) t.ok++;
      return { n: q.n, right, given };
    });
    const kind = sec.kind === 'listening' ? 'listening' : (A.module === 'General Training' ? 'reading_gt' : 'reading_ac');
    const band = EX.bandFromRaw(ok, qs.length, kind);
    return { kind: sec.kind, correct: ok, total: qs.length, band, byType, items, seconds: sec.startedAt ? Math.round((Date.now() - sec.startedAt) / 1000) : null };
  }

  // ------------------------------------------------------------------ biểu đồ Task 1
  const PAL = ['#4f46e5', '#0ea5e9', '#f59e0b', '#10b981', '#ef4444', '#a855f7'];
  function niceMax(v) { const p = Math.pow(10, Math.floor(Math.log10(v || 1))); for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p; return 10 * p; }
  I.chart = function (c) {
    const legend = '<div class="ch-leg">' + c.series.map((s, i) => '<span><i style="background:' + PAL[i % 6] + '"></i>' + esc(s.name) + '</span>').join('') + '</div>';
    const title = '<div class="ch-title">' + esc(c.title || '') + (c.unit ? ' <small>(' + esc(c.unit) + ')</small>' : '') + '</div>';
    if (c.type === 'table') {
      return '<div class="chart">' + title + '<div class="ch-tbl"><table><thead><tr><th></th>' + c.x.map((x) => '<th>' + esc(x) + '</th>').join('') + '</tr></thead><tbody>' + c.series.map((s) => '<tr><th>' + esc(s.name) + '</th>' + s.values.map((v) => '<td>' + esc(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div>';
    }
    if (c.type === 'pie') {
      const pies = c.series.map((s) => {
        const tot = s.values.reduce((a, b) => a + Math.max(0, b), 0) || 1; let a0 = -Math.PI / 2;
        const sl = s.values.map((v, i) => { const a1 = a0 + Math.max(0, v) / tot * Math.PI * 2; const big = a1 - a0 > Math.PI ? 1 : 0; const x0 = 60 + 50 * Math.cos(a0), y0 = 60 + 50 * Math.sin(a0), x1 = 60 + 50 * Math.cos(a1), y1 = 60 + 50 * Math.sin(a1); const mid = (a0 + a1) / 2; const lx = 60 + 33 * Math.cos(mid), ly = 60 + 33 * Math.sin(mid); a0 = a1; return '<path d="M60 60 L' + x0.toFixed(1) + ' ' + y0.toFixed(1) + ' A50 50 0 ' + big + ' 1 ' + x1.toFixed(1) + ' ' + y1.toFixed(1) + 'Z" fill="' + PAL[i % 6] + '"/>' + (v / tot > 0.06 ? '<text x="' + lx.toFixed(1) + '" y="' + (ly + 3).toFixed(1) + '" class="pie-l">' + Math.round(v / tot * 100) + '%</text>' : ''); }).join('');
        return '<figure><svg viewBox="0 0 120 120">' + sl + '</svg><figcaption>' + esc(s.name) + '</figcaption></figure>';
      }).join('');
      return '<div class="chart">' + title + '<div class="ch-pies">' + pies + '</div><div class="ch-leg">' + c.x.map((x, i) => '<span><i style="background:' + PAL[i % 6] + '"></i>' + esc(x) + '</span>').join('') + '</div></div>';
    }
    const W = 340, H = 200, L = 40, B = 26, T = 10, R = 8;
    const max = niceMax(Math.max.apply(null, c.series.flatMap((s) => s.values)) * 1.05);
    const y = (v) => T + (H - T - B) * (1 - v / max), cw = (W - L - R) / c.x.length;
    let g = '';
    for (let i = 0; i <= 4; i++) { const v = max * i / 4, yy = y(v); g += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy.toFixed(1) + '" y2="' + yy.toFixed(1) + '" class="grid"/><text x="' + (L - 4) + '" y="' + (yy + 3).toFixed(1) + '" class="ax" text-anchor="end">' + (+v.toFixed(1)) + '</text>'; }
    c.x.forEach((x, i) => { g += '<text x="' + (L + cw * (i + 0.5)).toFixed(1) + '" y="' + (H - 9) + '" class="ax" text-anchor="middle">' + esc(String(x).slice(0, 10)) + '</text>'; });
    if (c.type === 'line') {
      c.series.forEach((s, si) => { const pts = s.values.map((v, i) => (L + cw * (i + 0.5)).toFixed(1) + ',' + y(v).toFixed(1)); g += '<polyline points="' + pts.join(' ') + '" fill="none" stroke="' + PAL[si % 6] + '" stroke-width="2.2"/>' + pts.map((p) => '<circle cx="' + p.split(',')[0] + '" cy="' + p.split(',')[1] + '" r="2.8" fill="' + PAL[si % 6] + '"/>').join(''); });
    } else {
      const n = c.series.length, bw = Math.min(22, (cw - 8) / n);
      c.series.forEach((s, si) => s.values.forEach((v, i) => { const x0 = L + cw * i + (cw - bw * n) / 2 + si * bw; g += '<rect x="' + x0.toFixed(1) + '" y="' + y(v).toFixed(1) + '" width="' + (bw - 1.5).toFixed(1) + '" height="' + Math.max(0, H - B - y(v)).toFixed(1) + '" rx="2" fill="' + PAL[si % 6] + '"/>'; }));
    }
    return '<div class="chart">' + title + '<svg viewBox="0 0 ' + W + ' ' + H + '" class="ch-svg">' + g + '</svg>' + legend + '</div>';
  };

  // ------------------------------------------------------------------ Writing
  I.renderWriting = function (A, host, ctx) {
    const sec = A.sections[A.cur], w = sec.w, exam = A.mode === 'exam';
    document.body.classList.add('in-test');
    const promptHtml = '<div class="w-prompt"><div class="w-task">' + (w.task === 1 ? 'WRITING TASK 1' : 'WRITING TASK 2') + ' · khoảng ' + w.minutes + ' phút</div>' +
      '<p>' + nl(w.prompt) + '</p>' + (w.kind === 'chart' ? I.chart(w.chart) : '') +
      (w.kind === 'letter' ? '<ul class="w-bul">' + w.bullets.map((b) => '<li>' + esc(b) + '</li>').join('') + '</ul><p>Write at least 150 words. You do NOT need to write any addresses.</p><p>Begin your letter as follows: <b>' + esc(w.opening) + '</b></p>' : '') +
      '<p class="w-min">Write at least <b>' + w.min + ' words</b>.</p></div>';
    host.innerHTML = '<div class="tst">' +
      '<header class="tst-bar"><button class="tst-x" data-exit aria-label="Thoát (bài được lưu)">✕</button><div class="tst-t"><b>Writing Task ' + w.task + '</b><small>' + esc(A.title) + (A.sections.length > 1 ? ' · Phần ' + (A.cur + 1) + '/' + A.sections.length : '') + '</small></div><span class="tst-time" id="tTime">' + (exam ? EX.fmtTime(w.minutes * 60) : '∞') + '</span><button class="ex-btn pri sm" data-submit>Nộp bài</button></header>' +
      '<div class="tst-tabs" id="tTabs"><button class="on" data-tab="p">📋 Đề bài</button><button data-tab="w">✍️ Bài viết</button></div>' +
      '<div class="tst-body split"><article class="tst-text show" id="wP">' + promptHtml +
      '<details class="w-help"><summary>💡 Gợi ý làm bài</summary>' + (w.ideas_vi && w.ideas_vi.length ? '<b>Ý tưởng</b><ul>' + w.ideas_vi.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + (w.tips_vi && w.tips_vi.length ? '<b>Mẹo</b><ul>' + w.tips_vi.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : '') + '<b>Bố cục chuẩn</b><ul>' + (w.task === 1 ? (w.kind === 'chart' ? '<li>Mở bài: diễn đạt lại đề (1–2 câu)</li><li>Overview: 2 xu hướng/đặc điểm nổi bật nhất (bắt buộc)</li><li>Thân bài 1–2: số liệu cụ thể + so sánh</li>' : '<li>Lời chào đúng mức trang trọng</li><li>Câu nêu mục đích viết thư</li><li>3 đoạn cho 3 ý gạch đầu dòng</li><li>Câu kết + ký tên phù hợp</li>') : '<li>Mở bài: diễn đạt lại đề + nêu rõ quan điểm/hướng bài</li><li>Thân bài 1–2: mỗi đoạn một ý chính, giải thích + ví dụ</li><li>Kết bài: tóm tắt, nhắc lại quan điểm</li>') + '</ul></details></article>' +
      '<div class="tst-qs" id="wW"><textarea id="wText" class="w-text" placeholder="Viết bài bằng tiếng Anh tại đây…" spellcheck="false" autocapitalize="sentences">' + esc(sec.text || '') + '</textarea>' +
      '<div class="w-meta"><span id="wCount">0 từ</span>' + EX.bar(0, 'w') + '<span class="muted" id="wMin">tối thiểu ' + w.min + '</span></div>' +
      '<button class="ex-btn pri wide" data-submit>Nộp bài để chấm</button></div></div></div>';
    const ta = $('wText');
    const upd = () => { const n = EX.words(ta.value); $('wCount').textContent = n + ' từ'; const b = host.querySelector('.ex-bar.w i'); if (b) b.style.width = Math.min(100, n / w.min * 100) + '%'; host.querySelector('.ex-bar.w').classList.toggle('ok', n >= w.min); };
    let saveT = null;
    ta.oninput = () => { sec.text = ta.value; upd(); clearTimeout(saveT); saveT = setTimeout(() => EX.active.save(A), 600); };
    upd();
    const tabs = (t) => { EX.qsa('#tTabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t)); $('wP').classList.toggle('show', t === 'p'); $('wW').classList.toggle('show', t === 'w'); if (t === 'w') ta.focus(); };
    $('tTabs').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) tabs(b.dataset.tab); };
    host.querySelector('[data-exit]').onclick = ctx.exit;
    sec.startedAt = sec.startedAt || Date.now();
    let timer = null;
    if (exam) { sec.endsAt = sec.endsAt || Date.now() + w.minutes * 60000; EX.active.save(A); timer = EX.countdown(sec.endsAt, (s) => { const el = $('tTime'); if (el) { el.textContent = s ? EX.fmtTime(s) : 'Hết giờ'; el.classList.toggle('low', s <= 300); } }, () => EX.toast('Đã hết thời gian khuyến nghị. Bạn vẫn có thể viết nốt rồi nộp.')); }
    EX.qsa('[data-submit]', host).forEach((b) => (b.onclick = async () => {
      const n = EX.words(ta.value);
      if (n < 40) { EX.toast('Bài quá ngắn để chấm (cần ít nhất 40 từ).'); return; }
      if (n < w.min && !(await EX.confirm('Bài chưa đủ số từ', 'Bài có ' + n + ' từ, ít hơn yêu cầu ' + w.min + ' từ. Giám khảo sẽ trừ điểm Task Response/Achievement. Vẫn nộp?', 'Vẫn nộp'))) return;
      timer && timer.stop(); clearTimeout(saveT); sec.text = ta.value; EX.active.save(A);
      ctx.busy('Giám khảo AI đang chấm bài theo 4 tiêu chí…', ['Đọc bài và đếm từ', 'Chấm Task ' + (w.task === 1 ? 'Achievement' : 'Response') + ', Coherence, Lexical, Grammar', 'Tìm lỗi và gợi ý sửa', 'Viết bài mẫu tham khảo']);
      try { ctx.finishSection(await gradeWriting(A, w, ta.value)); }
      catch (e) { ctx.unbusy(); EX.toast(EX.friendly(e), 'err'); }
    }));
  };
  async function gradeWriting(A, w, text) {
    const crit = w.task === 1 ? [['TA', 'Task Achievement'], ['CC', 'Coherence and Cohesion'], ['LR', 'Lexical Resource'], ['GRA', 'Grammatical Range and Accuracy']] : [['TR', 'Task Response'], ['CC', 'Coherence and Cohesion'], ['LR', 'Lexical Resource'], ['GRA', 'Grammatical Range and Accuracy']];
    const taskDesc = w.kind === 'chart' ? 'Academic Task 1 (data: ' + JSON.stringify(w.chart) + ')' : w.kind === 'letter' ? 'General Training Task 1 letter (' + w.letter + '; bullets: ' + w.bullets.join(' | ') + ')' : 'Task 2 essay (' + w.essay + ')';
    const r = await EX.ai('You are a certified IELTS Writing examiner. Assess this ' + taskDesc + ' strictly against the public IELTS band descriptors. Do not be generous; under-length responses are penalised.\nTASK: ' + w.prompt + '\nCANDIDATE RESPONSE (' + EX.words(text) + ' words):\n"""' + text + '"""\n' +
      'Learner CEFR level ' + (EX.profile.level || 'B1') + '; write all feedback in clear Vietnamese.\n' +
      'JSON: {"criteria":[' + crit.map((c) => '{"key":"' + c[0] + '","band":0-9 in 0.5 steps,"comment_vi":"2-3 câu nhận xét cụ thể","improve_vi":"1-2 việc cần làm để lên band"}').join(',') + '],' +
      '"summary_vi":"nhận xét chung 2-3 câu","strengths_vi":["2-3 điểm mạnh"],"corrections":[{"original":"exact short fragment from the response","corrected":"...","explanation_vi":"...","type":"grammar|vocabulary|spelling|cohesion|punctuation"}],' +
      '"vocab_upgrades":[{"from":"basic word/phrase used","to":"better collocation","note_vi":"..."}],"model_answer":"a band 8 model answer for the same task (' + (w.task === 1 ? '170-190' : '270-300') + ' words)","next_steps_vi":["3 bước luyện tập tiếp theo"]}\n' +
      'List up to 10 of the most important corrections, quoting only fragments that really occur in the response.',
      { json: true, profile: 'newest', validate: (j) => { if (!Array.isArray(j.criteria) || j.criteria.length < 4) throw EX.invalid('criteria'); } });
    r.criteria = crit.map((c) => { const x = r.criteria.find((y) => String(y.key || '').toUpperCase() === c[0]) || r.criteria[crit.indexOf(c)] || {}; return { key: c[0], name: c[1], band: EX.halfBand(x.band), comment_vi: x.comment_vi || '', improve_vi: x.improve_vi || '' }; });
    const avg = r.criteria.reduce((a, c) => a + c.band, 0) / 4;
    const band = Math.floor(avg * 2 + 0.4999) / 2;
    return { kind: 'writing', band, words: EX.words(text), text, g: r };
  }

  // ------------------------------------------------------------------ Speaking
  I.renderSpeaking = function (A, host, ctx) {
    const sec = A.sections[A.cur], s = sec.s;
    document.body.classList.add('in-test');
    sec.clips = sec.clips || {}; sec.typed = sec.typed || {};
    Object.keys(sec.clips).forEach((k) => { if (!(sec.clips[k] && sec.clips[k].blob instanceof Blob)) delete sec.clips[k]; }); // bản ghi âm không lưu qua lần mở lại trang
    const parts = s.parts;
    host.innerHTML = '<div class="tst"><header class="tst-bar"><button class="tst-x" data-exit aria-label="Thoát">✕</button><div class="tst-t"><b>Speaking</b><small>' + esc(A.title) + (A.sections.length > 1 ? ' · Phần ' + (A.cur + 1) + '/' + A.sections.length : '') + '</small></div><span class="tst-time" id="tTime">🎙️</span></header>' +
      '<div class="sp-steps" id="spSteps">' + parts.map((p) => '<span data-p="' + p + '">Part ' + p + '</span>').join('') + '<span data-p="done">Chấm điểm</span></div><div class="sp-stage" id="spStage"></div></div>';
    host.querySelector('[data-exit]').onclick = () => { cleanup(); ctx.exit(); };
    let rec = null, cd = null, qi = 0, partIdx = 0, redo = false;
    const stage = $('spStage');
    function cleanup() { EX.stopSpeak(); cd && cd.stop(); if (rec) { rec.cancel(); rec = null; } }
    EX.onCleanup(cleanup);
    function mark(p) { EX.qsa('#spSteps span').forEach((x) => { x.className = x.dataset.p === String(p) ? 'now' : (x.dataset.p !== 'done' && (sec.clips[x.dataset.p] || sec.typed[x.dataset.p]) ? 'done' : ''); }); }
    async function startRec(p) {
      try { rec = await EX.recorder(); return true; }
      catch (e) { rec = null; typedFallback(p); return false; }
    }
    async function stopRec(p) { if (!rec) return; const r = await rec.stop(); rec = null; if (r.seconds > 2) sec.clips[p] = r; }
    function typedFallback(p) {
      stage.innerHTML = '<div class="sp-card"><b>Không bật được micro</b><p class="muted">Hãy cấp quyền micro cho app để được chấm phát âm. Tạm thời bạn có thể gõ câu trả lời cho Part ' + p + ' (không chấm Pronunciation).</p><textarea id="spTyped" class="w-text sm" placeholder="Gõ câu trả lời bằng tiếng Anh…">' + esc(sec.typed[p] || '') + '</textarea><div class="ex-row end"><button class="ex-btn pri" data-next>Tiếp tục</button></div></div>';
      stage.querySelector('[data-next]').onclick = () => { sec.typed[p] = $('spTyped').value.trim(); nextPart(); };
    }
    function nextPart() { if (redo) { redo = false; review(); return; } partIdx++; qi = 0; if (partIdx < parts.length) runPart(); else review(); }
    function examiner(text, sub) {
      return '<div class="sp-exam"><div class="sp-ava" aria-hidden="true">🧑‍🏫</div><div class="sp-bub"><small>' + esc(sub || 'Giám khảo') + '</small><p>' + esc(text) + '</p><button class="sp-say" data-say>🔊 Nghe lại</button></div></div>';
    }
    function recBadge() { return '<div class="sp-rec"><span class="dot"></span><b>Đang ghi âm</b><span id="spRecT">00:00</span></div>'; }
    function recClock(t0) { cd && cd.stop(); cd = EX.countdown(Date.now() + 864e5, () => { const el = $('spRecT'); if (el) el.textContent = EX.fmtTime((Date.now() - t0) / 1000); }); }
    async function runPart() {
      const p = parts[partIdx]; mark(p);
      if (p === 1 || p === 3) {
        const qsx = p === 1 ? s.part1.questions : s.part3.questions;
        stage.innerHTML = '<div class="sp-card intro"><span class="sp-pt">PART ' + p + '</span><h2>' + (p === 1 ? 'Giới thiệu & chủ đề quen thuộc' : 'Thảo luận mở rộng') + '</h2><p class="muted">' + (p === 1 ? 'Giám khảo hỏi ' + qsx.length + ' câu về "' + esc(s.part1.topic || '') + '". Trả lời tự nhiên 2–3 câu: ý chính + lý do/ví dụ.' : 'Giám khảo hỏi ' + qsx.length + ' câu sâu hơn về "' + esc(s.part3.topic || '') + '". Nêu quan điểm, giải thích, so sánh, đưa ví dụ (4–6 câu).') + '</p><p class="muted small">Micro ghi âm liên tục trong cả phần. Trả lời xong một câu thì bấm <b>Câu tiếp theo</b>.</p><button class="ex-btn pri wide" data-go>🎙️ Bắt đầu Part ' + p + '</button></div>';
        stage.querySelector('[data-go]').onclick = async () => { if (!(await startRec(p))) return; recClock(rec.t0); ask(); };
        const ask = () => {
          const q = qsx[qi];
          stage.innerHTML = recBadge() + examiner(q, 'Giám khảo · câu ' + (qi + 1) + '/' + qsx.length) + '<div class="ex-row end"><button class="ex-btn ' + (qi + 1 < qsx.length ? 'pri' : 'ok') + '" data-next>' + (qi + 1 < qsx.length ? 'Câu tiếp theo →' : '✓ Xong Part ' + p) + '</button></div>';
          stage.querySelector('[data-say]').onclick = () => EX.speak(q);
          EX.speak(q);
          stage.querySelector('[data-next]').onclick = async () => { EX.stopSpeak(); qi++; if (qi < qsx.length) ask(); else { cd && cd.stop(); await stopRec(p); nextPart(); } };
        };
        return;
      }
      // Part 2: 1 phút chuẩn bị + nói tối đa 2 phút
      const c = s.part2;
      const card = '<div class="cue"><b>' + esc(c.cue) + '</b><ul>' + (c.bullets || []).map((b) => '<li>' + esc(b) + '</li>').join('') + '</ul></div>';
      stage.innerHTML = '<div class="sp-card intro"><span class="sp-pt">PART 2</span><h2>Nói dài 1–2 phút</h2><p class="muted">Bạn có <b>1 phút chuẩn bị</b> (ghi chú từ khóa), sau đó nói liên tục <b>tối đa 2 phút</b>. Cố gắng nói đủ cả 4 ý trên thẻ.</p>' + card + '<button class="ex-btn pri wide" data-go>⏱️ Bắt đầu 1 phút chuẩn bị</button></div>';
      stage.querySelector('[data-go]').onclick = () => {
        stage.innerHTML = '<div class="sp-card"><div class="sp-big" id="spPrep">01:00</div><small class="muted">Thời gian chuẩn bị</small>' + card + '<textarea id="spNotes" class="w-text sm" placeholder="Ghi chú từ khóa (không bắt buộc)…"></textarea><button class="ex-btn pri wide" data-speak>🎙️ Bắt đầu nói ngay</button></div>';
        EX.speak('Here is your topic. You have one minute to prepare.');
        cd = EX.countdown(Date.now() + 60000, (x) => { const el = $('spPrep'); if (el) el.textContent = EX.fmtTime(x); }, () => talk());
        stage.querySelector('[data-speak]').onclick = () => talk();
      };
      async function talk() {
        cd && cd.stop(); const notes = ($('spNotes') || {}).value || '';
        if (!(await startRec(2))) return;
        stage.innerHTML = recBadge() + '<div class="sp-card"><div class="sp-big" id="spLeft">02:00</div><small class="muted">Thời gian còn lại</small>' + card + (notes ? '<div class="sp-notes">' + nl(notes) + '</div>' : '') + '<button class="ex-btn ok wide" data-stop>✓ Nói xong</button></div>';
        EX.speak('Please start speaking now.');
        const t0 = rec.t0;
        cd = EX.countdown(Date.now() + 120000, (x) => { const el = $('spLeft'); if (el) el.textContent = EX.fmtTime(x); const t = $('spRecT'); if (t) t.textContent = EX.fmtTime((Date.now() - t0) / 1000); }, () => done());
        stage.querySelector('[data-stop]').onclick = () => done();
        async function done() { cd && cd.stop(); await stopRec(2); EX.speak('Thank you.'); nextPart(); }
      }
    }
    function review() {
      mark('done');
      const have = parts.filter((p) => sec.clips[p] || sec.typed[p]);
      stage.innerHTML = '<div class="sp-card"><h2>Nghe lại trước khi chấm</h2><p class="muted">Bạn có thể ghi lại phần nào chưa ưng ý.</p>' + parts.map((p) => {
        const c = sec.clips[p];
        return '<div class="sp-clip"><b>Part ' + p + '</b>' + (c ? '<audio controls src="' + URL.createObjectURL(c.blob) + '"></audio><small>' + Math.round(c.seconds) + ' giây</small>' : sec.typed[p] ? '<small>Đã gõ câu trả lời</small>' : '<small class="warnc">Chưa có bài nói</small>') + '<button class="ex-btn ghost sm" data-redo="' + p + '">↻ Làm lại</button></div>';
      }).join('') + '<button class="ex-btn pri wide" data-grade' + (have.length ? '' : ' disabled') + '>📊 Nộp để giám khảo AI chấm</button></div>';
      EX.qsa('[data-redo]', stage).forEach((b) => (b.onclick = () => { const p = Number(b.dataset.redo); delete sec.clips[p]; delete sec.typed[p]; partIdx = parts.indexOf(p); qi = 0; redo = true; runPart(); }));
      stage.querySelector('[data-grade]').onclick = async () => {
        ctx.busy('Giám khảo AI đang nghe và chấm…', ['Chuyển giọng nói thành chữ', 'Chấm Fluency, Lexical, Grammar, Pronunciation', 'Gợi ý câu trả lời tốt hơn']);
        try { ctx.finishSection(await gradeSpeaking(s, sec)); } catch (e) { ctx.unbusy(); EX.toast(EX.friendly(e), 'err'); review(); }
      };
    }
    runPart();
  };
  async function gradeSpeaking(s, sec) {
    const audio = []; const typed = [];
    for (const p of s.parts) {
      if (sec.clips[p]) audio.push({ label: 'Audio of PART ' + p + ':', mime: sec.clips[p].mime || 'audio/webm', data: await EX.b64(sec.clips[p].blob) });
      else if (sec.typed[p]) typed.push('PART ' + p + ' (typed, no audio): ' + sec.typed[p]);
    }
    const qtext = 'Part 1 questions: ' + s.part1.questions.join(' | ') + '\nPart 2 cue card: ' + s.part2.cue + ' – ' + (s.part2.bullets || []).join(' | ') + '\nPart 3 questions: ' + s.part3.questions.join(' | ');
    const r = await EX.ai('You are a certified IELTS Speaking examiner. Assess the candidate strictly against the public IELTS Speaking band descriptors, using only evidence in the recordings (parts taken: ' + s.parts.join(', ') + '). ' + (audio.length ? '' : 'No audio was provided: do not assess pronunciation beyond what text allows; give pronunciation the same band as fluency and say it was not assessed. ') + '\n' + qtext + '\n' + typed.join('\n') + '\nWrite feedback in clear Vietnamese for a CEFR ' + (EX.profile.level || 'B1') + ' learner.\n' +
      'JSON: {"transcripts":[{"part":1,"text":"verbatim transcript of what the candidate said"}],"criteria":[{"key":"FC","band":0-9,"comment_vi":"...","improve_vi":"..."},{"key":"LR",...},{"key":"GRA",...},{"key":"P",...}],"summary_vi":"...","corrections":[{"original":"exact words the candidate said","corrected":"...","explanation_vi":"..."}],"pronunciation_vi":["2-4 lưu ý phát âm cụ thể (âm, trọng âm, ngữ điệu)"],"better_answers":[{"question":"...","answer":"a natural band 7.5-8 answer the candidate could give"}],"next_steps_vi":["3 việc luyện tiếp"]}',
      { json: true, profile: 'newest', audio, validate: (j) => { if (!Array.isArray(j.criteria) || j.criteria.length < 4) throw EX.invalid('criteria'); } });
    const crit = [['FC', 'Fluency and Coherence'], ['LR', 'Lexical Resource'], ['GRA', 'Grammatical Range and Accuracy'], ['P', 'Pronunciation']];
    r.criteria = crit.map((c, i) => { const x = r.criteria.find((y) => String(y.key || '').toUpperCase() === c[0]) || r.criteria[i] || {}; return { key: c[0], name: c[1], band: EX.halfBand(x.band), comment_vi: x.comment_vi || '', improve_vi: x.improve_vi || '' }; });
    const band = Math.floor(r.criteria.reduce((a, c) => a + c.band, 0) / 4 * 2 + 0.4999) / 2;
    return { kind: 'speaking', band, g: r };
  }

  // ------------------------------------------------------------------ xem lại kết quả
  function hlText(text, evid) {
    let h = esc(text);
    evid.forEach((e) => {
      const ph = esc(String(e.ev || '').replace(/^\s*(paragraph\s+)?[A-H][:.,)\-]\s*/i, '').replace(/^["']|["']$/g, '').trim());
      if (ph.length < 4) return;
      const i = h.toLowerCase().indexOf(ph.toLowerCase());
      if (i >= 0) h = h.slice(0, i) + '<mark class="ev' + (e.right ? '' : ' bad') + '">' + h.slice(i, i + ph.length) + '<sup>' + e.n + '</sup></mark>' + h.slice(i + ph.length);
    });
    return h;
  }
  function criteriaHtml(g) {
    return '<div class="crit">' + g.criteria.map((c) => '<div class="crit-i"><div class="crit-h"><b>' + esc(c.name) + '</b><span class="crit-b">' + c.band.toFixed(1) + '</span></div>' + EX.bar(c.band / 9) + '<p>' + esc(c.comment_vi) + '</p>' + (c.improve_vi ? '<p class="crit-up">⬆️ ' + esc(c.improve_vi) + '</p>' : '') + '</div>').join('') + '</div>';
  }
  function listHtml(title, arr) { return arr && arr.length ? '<h3>' + title + '</h3><ul class="ex-ul">' + arr.map((x) => '<li>' + esc(x) + '</li>').join('') + '</ul>' : ''; }
  /** Vẽ phần xem lại của một section đã chấm. Trả về {html, after(root)} */
  I.reviewSection = function (A, sec, res) {
    const target = Number(I.cfg().target) || 6.5;
    if (res.kind === 'listening' || res.kind === 'reading') {
      const qs = sec.parts.flatMap((p) => I.allQuestions(p.groups));
      const byN = {}; res.items.forEach((x) => (byN[x.n] = x));
      const types = Object.keys(res.byType).map((t) => ({ t, ...res.byType[t] }));
      const weak = types.filter((x) => x.ok / x.n < 0.7).sort((a, b) => a.ok / a.n - b.ok / b.n);
      let h = '<div class="rv-score">' + EX.ring(res.band, 9, res.band.toFixed(1), 'Band ước tính') + '<div class="rv-sc-t"><b>' + res.correct + '/' + res.total + ' câu đúng</b><span>' + (res.band >= target ? '🎯 Đạt mục tiêu ' + target : 'Còn ' + (target - res.band).toFixed(1) + ' band để đạt mục tiêu ' + target) + '</span>' + (res.seconds ? '<small>Thời gian làm: ' + EX.fmtTime(res.seconds) + '</small>' : '') + '<small class="muted">Quy đổi theo tỉ lệ trên thang 40 câu – chỉ mang tính tham khảo.</small></div></div>';
      h += '<div class="ex-card"><h3>Kết quả theo dạng câu hỏi</h3>' + types.map((x) => '<div class="ty-row"><span>' + esc(TYPE_VI[x.t]) + '</span>' + EX.bar(x.ok / x.n, x.ok / x.n >= 0.7 ? 'ok' : x.ok / x.n >= 0.5 ? 'mid' : 'bad') + '<b>' + x.ok + '/' + x.n + '</b></div>').join('') +
        (weak.length ? '<div class="tipcard"><b>💡 Cần cải thiện: ' + esc(TYPE_VI[weak[0].t]) + '</b><p>' + esc(TYPE_TIP[weak[0].t]) + '</p></div>' : '<div class="tipcard ok"><b>👏 Làm tốt mọi dạng câu hỏi!</b><p>Thử chế độ thi thật hoặc bài khó hơn để tiến bộ tiếp.</p></div>') + '</div>';
      h += '<div class="rv-filter" id="rvF"><button class="on" data-f="all">Tất cả</button><button data-f="bad">Sai (' + (res.total - res.correct) + ')</button><button data-f="ok">Đúng</button>' + (Object.values(sec.flags || {}).some(Boolean) ? '<button data-f="flag">Đã đánh dấu</button>' : '') + '</div><div class="rv-list" id="rvL">' +
        qs.map((q) => {
          const it = byN[q.n] || {}; const g = sec.parts.flatMap((p) => p.groups).find((gg) => gg.questions.includes(q));
          const show = (v) => { if (!v) return '<i>bỏ trống</i>'; if (q.type === 'mcq') return esc(v) + '. ' + esc(q.choices[v.charCodeAt(0) - 65] || ''); if (g && g.options && g.options.length) { const o = g.options.find((x) => x.key.toLowerCase() === v.toLowerCase()); return esc(v) + (o ? ' · ' + esc(o.text) : ''); } return esc(v); };
          return '<div class="rv-q ' + (it.right ? 'ok' : 'bad') + '" data-st="' + (it.right ? 'ok' : 'bad') + (sec.flags && sec.flags[q.n] ? ' flag' : '') + '"><div class="rv-q-h"><span class="q-n">' + q.n + '</span><span class="rv-mark">' + (it.right ? '✓' : '✗') + '</span><span class="rv-type">' + esc(TYPE_VI[q.type]) + '</span></div><p class="rv-p">' + esc(q.prompt) + '</p>' +
            '<div class="rv-ans"><span>Bạn: <b>' + show(it.given) + '</b></span>' + (it.right ? '' : '<span>Đáp án: <b>' + show(q.answer) + '</b>' + (q.alts && q.alts.length ? ' <small>(chấp nhận: ' + esc(q.alts.join(', ')) + ')</small>' : '') + '</span>') + '</div>' +
            (q.explanation_vi ? '<p class="rv-ex">' + esc(q.explanation_vi) + '</p>' : '') + (q.evidence ? '<p class="rv-evi">📍 “' + esc(q.evidence) + '”</p>' : '') + '</div>';
        }).join('') + '</div>';
      const ev = qs.map((q) => ({ n: q.n, ev: q.evidence, right: (byN[q.n] || {}).right }));
      h += sec.parts.map((p) => res.kind === 'listening'
        ? '<details class="ex-card fold"><summary>📄 Transcript Part ' + p.part + ' – có đánh dấu chỗ chứa đáp án</summary><div class="script">' + hlText(p.script, ev).replace(/\[(S\d)\]/g, '<b class="spk">$1</b>').replace(/\n/g, '<br>') + '</div></details>'
        : '<details class="ex-card fold"><summary>📄 Bài đọc: ' + esc(p.title) + ' – có đánh dấu chỗ chứa đáp án</summary><div class="script">' + p.paragraphs.map((x) => '<p><b class="pk">' + esc(x.key) + '</b>' + hlText(x.text, ev) + '</p>').join('') + '</div></details>').join('');
      h += '<div class="ex-card"><b>🎧 Nghe giáo viên chữa bài bằng tiếng Việt</b><p class="muted small">Tạo audio giải thích các câu sai (tốn thêm một ít lượt AI).</p><div id="rvAudio"><button class="ex-btn soft" data-viaudio>Tạo audio chữa bài</button></div></div>';
      return {
        html: h,
        after(root) {
          const F = root.querySelector('#rvF');
          F && (F.onclick = (e) => { const b = e.target.closest('[data-f]'); if (!b) return; EX.qsa('button', F).forEach((x) => x.classList.toggle('on', x === b)); EX.qsa('.rv-q', root).forEach((q) => { const st = q.dataset.st; q.hidden = !(b.dataset.f === 'all' || st.includes(b.dataset.f)); }); });
          const va = root.querySelector('[data-viaudio]');
          va && (va.onclick = async () => {
            const wrong = qs.filter((q) => !(byN[q.n] || {}).right);
            const list = wrong.length ? wrong : qs.slice(0, 5);
            const text = 'Chào bạn, mình cùng chữa bài nhé. ' + list.map((q) => 'Câu ' + q.n + '. Đáp án đúng là ' + (q.type === 'mcq' ? q.answer + ', ' + (q.choices[q.answer.charCodeAt(0) - 65] || '') : q.answer) + '. ' + (q.explanation_vi || '')).join('\n');
            const box = root.querySelector('#rvAudio'); box.innerHTML = '<div class="ex-load sm"><div class="ex-spin"></div><b>Đang tạo audio…</b></div>';
            try { const b = await EX.tts(text, { lang: 'vi-VN', voice: 'Kore', style: 'Bạn là giáo viên tiếng Anh người Việt thân thiện. Đọc rõ ràng, ấm áp, tốc độ vừa phải, nghỉ ngắn giữa các câu.' }); box.innerHTML = '<audio controls src="' + URL.createObjectURL(b) + '"></audio>'; box.querySelector('audio').play().catch(() => {}); }
            catch (e) { box.innerHTML = '<p class="warnc">' + esc(EX.friendly(e)) + '</p><button class="ex-btn soft" data-viaudio>Thử lại</button>'; I.reviewSection(A, sec, res).after(root); }
          });
        },
      };
    }
    if (res.kind === 'writing') {
      const g = res.g, w = sec.w;
      let h = '<div class="rv-score">' + EX.ring(res.band, 9, res.band.toFixed(1), 'Band ước tính') + '<div class="rv-sc-t"><b>Writing Task ' + w.task + '</b><span>' + res.words + ' từ · ' + (res.band >= target ? '🎯 Đạt mục tiêu ' + target : 'Mục tiêu ' + target) + '</span><small>' + esc(g.summary_vi || '') + '</small></div></div>';
      h += '<div class="ex-card">' + criteriaHtml(g) + '</div>';
      if (g.strengths_vi && g.strengths_vi.length) h += '<div class="ex-card">' + listHtml('👍 Điểm mạnh', g.strengths_vi) + '</div>';
      if (g.corrections && g.corrections.length) h += '<div class="ex-card"><h3>✏️ Lỗi cần sửa</h3>' + g.corrections.map((c) => '<div class="fix"><div><s>' + esc(c.original) + '</s></div><div>→ <ins>' + esc(c.corrected) + '</ins>' + (c.type ? ' <span class="tagx">' + esc(c.type) + '</span>' : '') + '</div><small>' + esc(c.explanation_vi) + '</small></div>').join('') + '</div>';
      if (g.vocab_upgrades && g.vocab_upgrades.length) h += '<div class="ex-card"><h3>📈 Nâng cấp từ vựng</h3>' + g.vocab_upgrades.map((v) => '<div class="fix"><div>' + esc(v.from) + ' → <ins>' + esc(v.to) + '</ins></div><small>' + esc(v.note_vi || '') + '</small></div>').join('') + '</div>';
      h += '<details class="ex-card fold"><summary>📝 Đề bài & bài của bạn</summary><div class="script"><p>' + nl(w.prompt) + '</p>' + (w.kind === 'chart' ? I.chart(w.chart) : '') + '<hr><p>' + nl(res.text) + '</p></div></details>';
      if (g.model_answer) h += '<details class="ex-card fold" open><summary>⭐ Bài mẫu Band 8 tham khảo</summary><div class="script model">' + nl(g.model_answer) + '</div></details>';
      h += '<div class="ex-card">' + listHtml('🧭 Bước tiếp theo', g.next_steps_vi) + '</div>';
      return { html: h, after() {} };
    }
    if (res.kind === 'speaking') {
      const g = res.g;
      let h = '<div class="rv-score">' + EX.ring(res.band, 9, res.band.toFixed(1), 'Band ước tính') + '<div class="rv-sc-t"><b>Speaking</b><span>' + (res.band >= target ? '🎯 Đạt mục tiêu ' + target : 'Mục tiêu ' + target) + '</span><small>' + esc(g.summary_vi || '') + '</small></div></div>';
      h += '<div class="ex-card">' + criteriaHtml(g) + '</div>';
      if (g.corrections && g.corrections.length) h += '<div class="ex-card"><h3>✏️ Câu nên nói lại</h3>' + g.corrections.map((c) => '<div class="fix"><div><s>' + esc(c.original) + '</s></div><div>→ <ins>' + esc(c.corrected) + '</ins></div><small>' + esc(c.explanation_vi) + '</small></div>').join('') + '</div>';
      if (g.pronunciation_vi && g.pronunciation_vi.length) h += '<div class="ex-card">' + listHtml('🗣️ Phát âm', g.pronunciation_vi) + '</div>';
      if (g.better_answers && g.better_answers.length) h += '<div class="ex-card"><h3>⭐ Câu trả lời mẫu</h3>' + g.better_answers.map((b) => '<div class="better"><b>' + esc(b.question) + '</b><p>' + esc(b.answer) + '</p><button class="sp-say" data-say="' + esc(b.answer) + '">🔊 Nghe</button></div>').join('') + '</div>';
      if (g.transcripts && g.transcripts.length) h += '<details class="ex-card fold"><summary>📄 Bản ghi lời bạn nói</summary><div class="script">' + g.transcripts.map((t) => '<p><b>Part ' + esc(t.part) + ':</b> ' + esc(t.text) + '</p>').join('') + '</div></details>';
      h += '<div class="ex-card">' + listHtml('🧭 Bước tiếp theo', g.next_steps_vi) + '</div>';
      return { html: h, after(root) { root.addEventListener('click', (e) => { const b = e.target.closest('[data-say]'); if (b && b.dataset.say) EX.speak(b.dataset.say); }); } };
    }
    return { html: '', after() {} };
  };

  /** Tóm tắt điểm cho lịch sử. */
  I.summary = function (A) {
    const res = A.sections.map((s) => s.result).filter(Boolean);
    if (A.kind === 'mock') {
      const b = {}; res.forEach((r) => (b[r.kind] = r.band));
      const overall = EX.overallBand([b.listening, b.reading, b.writing, b.speaking]);
      return { band: overall, bands: b, detail: 'L ' + b.listening + ' · R ' + b.reading + ' · W ' + b.writing + ' · S ' + b.speaking };
    }
    const r = res[0] || {};
    const detail = r.total ? r.correct + '/' + r.total + ' câu đúng' : r.g ? r.g.criteria.map((c) => c.key + ' ' + c.band).join(' · ') : '';
    return { band: r.band, bands: { [r.kind]: r.band }, detail, byType: r.byType };
  };
})();
