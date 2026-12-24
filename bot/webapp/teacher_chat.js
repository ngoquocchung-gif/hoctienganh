(function () {
  'use strict';
  const EX = window.EX;
  const T = EX.t;
  const teacher = window.ChatView.teacher;
  const roles = {};
  ((window.TEACHER_TOPICS && window.TEACHER_TOPICS.topics) || []).forEach((t) => { if (t.t === 'role' && t.r) roles['role:' + t.id] = t; });
  const roleIds = Object.keys(roles);
  let context = {};

  const next = (what) => '- "next": ' + what + '\n';
  function base() {
    const L = EX.lang(), me = teacher(), p = EX.profile;
    return 'You are ' + me.name + ', a warm personal English teacher, texting with a learner who speaks ' + L.en + '. Learner level: CEFR ' + (p.level || 'A2') + '. Goal: ' + (context.goal_en || p.goal || 'everyday communication') + '. Teacher style: ' + (p.teacher_style || 'friendly') + '. Correction style: ' + (p.correction_mode || 'gentle') + '.' +
      (me.self ? ' When you mention yourself in ' + L.en + ', say "' + me.self + '".' : '') + '\n';
  }
  function talk() {
    const L = EX.lang();
    const weak = (context.mistakes || []).slice(0, 6).map((x) => x.wrong + ' → ' + x.correct);
    return base() + 'This is one ongoing chat for both questions and conversation practice. Use the earlier messages.\n' +
      (weak.length ? 'Mistakes this learner repeats: ' + weak.join('; ') + '\n' : '') +
      '- The learner chats in English: continue the conversation in "say" (1-3 natural English sentences at the learner level, ending with one question), put its ' + L.en + ' translation in "say_vi", and leave "answer_vi" empty.\n' +
      '- The learner asks a question, or writes in ' + L.en + ': answer it in "answer_vi" (about 40-120 words, short paragraphs or a list with "- ", **bold** only for key English forms). Leave "say" empty unless a line in English helps.\n' +
      '- If the learner writes an English sentence with a mistake, fill "fix"; otherwise null. Choose the most useful mistake, not every tiny slip.\n' +
      '- "examples": at most 3, only when they help.\n' +
      next('2-3 short messages the learner could send next, at most 60 characters: in English when chatting in English, otherwise in ' + L.en + '.');
  }
  function pron() {
    const L = EX.lang();
    return base() + 'The learner sends an English word or sentence and wants to say it correctly. You cannot hear the learner; never claim that you did.\n' +
      '- "answer_vi": main stress, the sounds that ' + L.en + ' speakers usually get wrong here, linking, and one short practice tip. At most 110 words, a list with "- ". Show sounds with IPA, never with ' + L.en + ' spelling.\n' +
      '- "examples": the 2-4 hardest words or chunks; "en" is the word or chunk, "mean_vi" is its IPA and a very short note.\n' +
      '- "say": the full word or sentence to listen to. "say_vi": its meaning. "fix": null, unless the English itself is wrong.\n' +
      next('2 other useful English words or sentences to try, at most 60 characters.');
  }
  function role(t) {
    const L = EX.lang();
    return base() + 'Text role-play. Stay in character all the time.\nScene: ' + t.r.s + '\nYou play: ' + t.r.t + '. The learner plays: ' + t.r.l + '.\n' +
      '- "say": your next line in character, natural English at the learner level, 1-3 sentences, moving the scene forward and giving the learner something to answer. "say_vi": its ' + L.en + ' translation.\n' +
      '- "answer_vi": empty, unless the learner is stuck or asks for help in ' + L.en + ': then one short hint.\n' +
      '- If the learner\'s line has a mistake, fill "fix"; otherwise null. "examples": empty.\n' +
      '- When the scene has reached its natural end, close it politely in character and praise one specific thing in "answer_vi".\n' +
      next('2-3 English lines the learner could answer with, easy to harder, at most 80 characters.');
  }
  const FORMAT = 'Reply with JSON only: {"answer_vi":"","say":"","say_vi":"","examples":[{"en":"","mean_vi":""}],"fix":{"wrong":"","right":""},"next":[""]}';

  const FIXED = {
    talk: () => ({ icon: '💬', name: T('tm.talk'), sub: T('tm.talk_d'), en: 'Chat with the teacher' }),
    pron: () => ({ icon: '🔊', name: T('tm.pron'), sub: T('tm.pron_d'), en: 'Pronunciation' }),
  };
  const view = window.ChatView.create({
    key: 'teacher_chat_v1', home: 'talk', pinned: ['talk', 'pron'], keepFixes: true, begin: 'Please start the scene with your first line.',
    room(id) {
      if (Object.prototype.hasOwnProperty.call(FIXED, id)) return FIXED[id]();
      const t = roles[id];
      return t ? { icon: t.i, name: t.vi, sub: t.lv + ' · ' + t.en, en: t.en } : null;
    },
    list: () => roleIds,
    welcome(id) {
      const t = teacher().title;
      if (id === 'pron') return { title: T('tm.hi_pron'), note: T('tm.hi_pron_note', { t }), chips: ['comfortable', 'three thousand', 'I would like to order a coffee.'] };
      if (roles[id]) return { title: roles[id].i + ' ' + roles[id].vi, note: roles[id].d + ' ' + T('tm.hi_role_note', { t }), begin: T('tm.begin') };
      return { title: T('tm.hi_talk'), note: T('tm.hi_talk_note', { t }), chips: ['tm.q1', 'tm.q2', 'tm.q3', 'tm.q4'].map((k) => T(k)) };
    },
    label: () => T('tm.sec', { t: teacher().lower }), hint: () => T('tm.ph'),
    pickTitle: () => T('tm.pick'), searchHint: () => T('tm.search'), allTitle: () => T('tm.role'),
    system: (id) => (id === 'pron' ? pron() : roles[id] ? role(roles[id]) : talk()) + EX.langNote() + '\n' + FORMAT,
  });
  window.TeacherChat = {
    open: view.open, back: view.back, roles: roleIds.length,
    openRoles() { view.open('talk'); view.pick(); },
    setContext(c) { context = c || {}; },
  };
})();
