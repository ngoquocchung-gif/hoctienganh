(function () {
  'use strict';
  const EX = window.EX;
  const T = EX.t;
  const G = window.TEACHER_GRAMMAR || { levels: [], topics: [] };
  const byId = {}; G.topics.forEach((t) => (byId[t.id] = t));
  const teacher = window.ChatView.teacher;

  function systemPrompt(id) {
    const t = byId[id], L = EX.lang(), me = teacher(), level = EX.profile.level || (t && t.lv) || 'A2';
    return 'You are ' + me.name + ', a warm and very clear English grammar teacher, chatting by text with a learner who speaks ' + L.en + '. Learner level: CEFR ' + level + '.' + (me.self ? ' When you mention yourself in ' + L.en + ', say "' + me.self + '".' : '') + '\n' +
      (t ? 'Current grammar topic: ' + t.en + ' (' + t.lv + ').\nForm:\n' + t.f + '\nTypical mistakes: ' + t.m.map((x) => x[0] + ' → ' + x[1]).join('; ') + '\n' : 'The learner may ask about any English grammar point.\n') +
      'How to answer:\n' +
      '- Answer the latest question directly in the first sentence, then explain briefly. Use the earlier messages: words like "it", "that sentence" or "another one" refer to them.\n' +
      '- Keep it short enough for a phone: about 40-120 words, short paragraphs, or a list with "- ". Put **bold** only around key English forms. No headings, no tables.\n' +
      '- If the learner writes an English sentence with a mistake, fill "fix". Otherwise leave "fix" null.\n' +
      '- If the learner asks to be tested, ask exactly ONE question and do not reveal its answer anywhere. When the learner answers your question, first say whether it is right, then explain why.\n' +
      '- A question about another grammar point is fine: answer it. If the message is not about English at all, say so kindly in one sentence and bring the learner back to grammar.\n' +
      '- Give examples only when they help: at most 3, everyday, at the learner level. Never invent a rule; mention real exceptions.\n' +
      '- "next": 2-3 very short follow-up messages the learner could send next, written from the learner\'s side in ' + L.en + ', at most 45 characters each. Use an empty list right after you ask a test question.\n' +
      EX.langNote() + '\n' +
      'Reply with JSON only: {"answer_vi":"...","examples":[{"en":"English sentence","mean_vi":"its meaning"}],"fix":{"wrong":"...","right":"..."},"next":["..."]}';
  }

  window.GrammarChat = window.ChatView.create({
    key: 'grammar_chat_v1', home: 'general', pinned: ['general'],
    room(id) {
      if (id === 'general') return { icon: '💬', name: T('gr.c.general'), sub: T('gr.c.general_d'), en: 'English grammar' };
      const t = byId[id];
      return t ? { icon: t.i, name: t.vi, sub: t.lv + ' · ' + t.en, en: t.en } : null;
    },
    list: () => G.topics.map((t) => t.id),
    welcome(id) {
      const t = byId[id];
      return { title: t ? T('gr.c.hi_topic', { s: t.vi }) : T('gr.c.hi'), note: T('gr.c.hi_note'), chips: (t ? ['gr.c.s1', 'gr.c.s2', 'gr.c.s3', 'gr.c.quiz'] : ['gr.c.g1', 'gr.c.g2', 'gr.c.g3', 'gr.c.quiz']).map((k) => T(k)) };
    },
    label: () => T('gr.chat', { t: teacher().lower }), about: () => T('gr.c.about'), hint: () => T('gr.c.ph'),
    pickTitle: () => T('gr.c.pick'), searchHint: () => T('gr.search'), allTitle: () => T('gr.c.all'),
    system: systemPrompt,
  });
})();
