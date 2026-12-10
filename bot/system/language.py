import json

from system import i18n
from system.i18n import tr, ltr

TARGET = 'en'
SUPPORT_SHARE = {'A1': 85, 'A2': 65, 'B1': 40, 'B2': 20, 'C1': 5, 'C2': 0}
L1_ROOT = i18n.ROOT / 'l1'
_L1 = {}

MODES = {
    'support': {
        'label': ltr('bot.language.mode.support'),
        'description': ltr('bot.language.mode.support_desc'),
        'explanation': 'support-language-first',
    },
    'balanced': {
        'label': ltr('bot.language.mode.balanced'),
        'description': ltr('bot.language.mode.balanced_desc'),
        'explanation': 'bilingual-short',
    },
    'immersion': {
        'label': ltr('bot.language.mode.immersion'),
        'description': ltr('bot.language.mode.immersion_desc'),
        'explanation': 'English-first',
    },
}


def mode(student):
    selected = ((student or {}).get('language_support') or '').strip().lower()
    if selected in MODES:
        return selected

    if (student or {}).get('explanation_language') == 'en':
        return 'immersion'
    level = ((student or {}).get('level') or 'A1').upper()
    return 'support' if level in {'A1', 'A2'} else ('balanced' if level in {'B1', 'B2'} else 'immersion')


def label(student):
    return MODES[mode(student)]['label']


def settings_text(student):
    m = mode(student)
    return tr('bot.language.settings_text', label=MODES[m]['label'], description=MODES[m]['description'])


def _load_l1(code):
    if code not in _L1:
        try:
            _L1[code] = json.loads((L1_ROOT / f'{code}.json').read_text(encoding='utf-8'))
        except Exception:
            _L1[code] = None
    return _L1[code]


def l1_profile(code):
    for c in i18n.chain(code or TARGET):
        if c == TARGET and code != TARGET:
            break
        prof = _load_l1(c)
        if prof and c == code:
            return dict(prof, generic=False)
        if prof:
            return dict(prof, code=code, language_en=i18n.name_of(code, 'en'), generic=False, register='', persona='',
                        level_examples={})
    name = i18n.name_of(code, 'en') if code else 'English'
    return {'code': code, 'language_en': name, 'generic': True, 'register': '', 'persona': '', 'grammar': [],
            'pronunciation': [], 'vocabulary': [], 'teaching': [], 'causes': {}, 'level_examples': {}}


def language_context(student=None):
    sup = i18n.support()
    ui = i18n.ui()
    loc = i18n.info(sup) or {}
    return {
        'ui': ui,
        'ui_name_en': i18n.name_of(ui, 'en'),
        'support': sup,
        'support_name_en': i18n.name_of(sup, 'en'),
        'support_native': i18n.name_of(sup, 'native'),
        'support_dir': loc.get('dir') or 'ltr',
        'support_voice': loc.get('voice') or '',
        'target': TARGET,
        'mode': mode(student),
        'l1_profile': l1_profile(sup),
    }


def support_name(ctx=None):
    return (ctx or language_context())['support_name_en']


def english_only(ctx=None):
    return (ctx or language_context())['support'] == TARGET


def l1_name(ctx=None):
    ctx = ctx or language_context()
    return '' if english_only(ctx) else ctx['l1_profile'].get('language_en') or ctx['support_name_en']


def l1_style(ctx=None):
    name = l1_name(ctx)
    return f'the {name}-style sentence' if name else 'the literal-translation sentence'


def cause(key, ctx=None):
    ctx = ctx or language_context()
    causes = ctx['l1_profile'].get('causes') or {}
    if causes.get(key):
        return causes[key]
    generic = (_load_l1(TARGET) or {}).get('causes') or {}
    return generic.get(key, '')


def share(level):
    return SUPPORT_SHARE.get(str(level or '').upper(), 0)


def learner_phrase(ctx=None):
    ctx = ctx or language_context()
    if english_only(ctx):
        return 'a learner who wants explanations in simple English'
    return f"a learner who speaks {ctx['support_name_en']} (explanations in {ctx['support_name_en']})"


def mode_line(student=None, ctx=None):
    ctx = ctx or language_context(student)
    s = ctx['support_name_en']
    if english_only(ctx):
        return {
            'support': 'very simple, slow, graded English for explanations; clear English examples and practice',
            'balanced': 'short, simple English explanations next to natural English practice',
            'immersion': 'natural English at the learner\'s level for everything',
        }[ctx['mode']]
    return {
        'support': f'{s} support for explanations; English for examples and practice',
        'balanced': f'English first, short {s} clarifications when they help',
        'immersion': f'English almost all the time; {s} only if the learner is stuck or asks',
    }[ctx['mode']]


def l1_notes(ctx=None, areas=('grammar', 'pronunciation', 'vocabulary'), limit=3):
    ctx = ctx or language_context()
    prof = ctx['l1_profile']
    out = []
    for area in areas:
        for item in (prof.get(area) or [])[:limit]:
            out.append(f'  * {area}: {item}')
    return out


def prompt_block(student=None, ctx=None, areas=('grammar', 'pronunciation', 'vocabulary'), limit=3):
    ctx = ctx or language_context(student)
    prof = ctx['l1_profile']
    s = ctx['support_name_en']
    lines = ['LANGUAGES (target language and explanation language)',
             '- Target language: English. Every English example, dialogue line, practice item, question, model answer and '
             'corrected sentence stays in natural English; never replace them with translations.']
    if english_only(ctx):
        lines.append('- Explanation language: English. Write explanations, instructions, hints and feedback in simple English adapted '
                     'to the learner\'s level (short sentences, common words, examples instead of grammar terms). Do not use any other language.')
        lines.append('- JSON fields whose names end in "_vi" are historical names: write their content in simple English.')
    else:
        lines.append(f"- Explanation language: {s} ({ctx['support_native']}). Write every explanation, instruction, hint, meaning, "
                     f'translation and piece of feedback for the learner directly in natural {s}, as a native-speaking teacher '
                     'would - never translate it from another language.')
        lines.append(f'- JSON fields whose names end in "_vi" are historical names: write their content in {s}.')
    if prof.get('register'):
        lines.append(f"- Tone in {s}: {prof['register']}")
    if ctx['ui'] != ctx['support']:
        lines.append(f"- The app interface is in {ctx['ui_name_en']}; that is only for buttons and menus. Explanations stay in {s}.")
    lines.append(f"- Support mode: {mode_line(student, ctx)}.")
    if not english_only(ctx):
        lines.append(f'- Never write English pronunciation with {s} letters or spelling; use IPA or describe the mouth and tongue.')
    notes = l1_notes(ctx, areas, limit)
    if notes:
        lines.append(f'- Typical difficulties of {s} speakers learning English. They are tendencies, not facts about this learner: '
                     'use them only when the content touches them or the learner actually shows them:')
        lines += notes
    for item in (prof.get('teaching') or [])[:2]:
        lines.append(f'- Teaching tip: {item}')
    lines.append('- You may use everyday situations familiar to the learner, but never stereotypes about countries or cultures.')
    return '\n'.join(lines)


def bank_key(key, ctx=None):
    sup = (ctx or language_context())['support']
    return key if sup == 'vi' else f'{key}@{sup}'


def goal_en(student):
    raw = str((student or {}).get('goal') or '').strip()
    key = i18n.enum_key('goal', raw)
    return {'conversation': 'everyday communication', 'business': 'English for work', 'travel': 'travel', 'exam': 'exams',
            'fluency': 'speaking with confidence', 'general': 'all-round English'}.get(key, raw or 'all-round English')


def correction_en(student):
    raw = str((student or {}).get('correction_mode') or '').strip()
    key = i18n.enum_key('correction', raw)
    return {'gentle': 'gentle', 'teacher': 'balanced teacher', 'strict': 'thorough', 'conversation': 'do not interrupt while speaking'}.get(key, raw or 'gentle')


def lesson_prompt(student):
    ctx = language_context(student)
    s = ctx['support_name_en']
    m = ctx['mode']
    if english_only(ctx):
        if m == 'immersion':
            return 'Use natural English at the learner\'s level for explanations, instructions, examples and practice.'
        return ('Use very simple, graded English for explanations and instructions, with clear English examples. Keep active exercises '
                'and speaking prompts in English. Do not use any other language.')
    if m == 'support':
        return (f'Use {s} for explanations and instructions, with clear English examples. Keep active exercises and speaking prompts '
                'in English. Do not translate every English sentence.')
    if m == 'balanced':
        return (f'Use short {s} explanations alongside important English terms/examples. Keep exercises, dialogue, speaking prompts '
                f'and quiz questions primarily in English. Use {s} only where it improves understanding.')
    return (f'Use English for explanations, instructions, examples and practice at the learner\'s level. Avoid automatic {s} translation. '
            f'If a concept is likely to block understanding, give one brief {s} clarification, then return to English.')


def feedback_prompt(student):
    ctx = language_context(student)
    s = ctx['support_name_en']
    m = ctx['mode']
    if english_only(ctx):
        return ('Feedback language: explain mistakes briefly in simple English adapted to the learner\'s level, keep corrected/natural '
                'English sentences in English, then ask the learner to try again in English.')
    if m == 'support':
        return (f'Feedback language: explain mistakes briefly in {s}, keep corrected/natural English sentences in English, then ask the '
                'learner to try again in English.')
    if m == 'balanced':
        return (f'Feedback language: keep the main feedback concise; explanations may be in {s} when useful, but correction and retry '
                'prompts must remain in English.')
    return (f'Feedback language: give feedback primarily in English at the learner\'s level. Use {s} only for a short clarification when '
            'the learner would otherwise misunderstand. Always keep corrected English examples in English.')


def roleplay_prompt(student):
    ctx = language_context(student)
    s = ctx['support_name_en']
    m = ctx['mode']
    if english_only(ctx):
        return 'Roleplay should be in English. Give a short, simpler English hint when the learner gets stuck or asks for help.'
    if m == 'support':
        return f'Roleplay should be mostly English. Give a short {s} hint only when the learner gets stuck or explicitly asks for help.'
    if m == 'balanced':
        return f'Roleplay should be English-first. Give brief {s} hints only when needed; do not translate every turn.'
    return f'Roleplay should be immersive English. Do not translate turns automatically. Give {s} help only after the learner is clearly stuck or asks for it.'


def quiz_prompt(student):
    ctx = language_context(student)
    s = ctx['support_name_en']
    m = ctx['mode']
    if english_only(ctx):
        return 'Question, options and explanation should be English; keep the explanation simple enough for the learner level.'
    if m == 'support':
        return f'Question and options should be English; after the answer, explain why in simple {s} plus the key English phrase.'
    if m == 'balanced':
        return f'Question and options should be English; the explanation is short, in {s}, quoting the key English words.'
    return f'Question, options and explanation should be English at the learner level; add {s} only if the learner is clearly confused.'


def vocab_prompt(student):
    ctx = language_context(student)
    s = ctx['support_name_en']
    m = ctx['mode']
    if english_only(ctx):
        return 'Show the English word, a short simple English definition, a pronunciation hint (IPA), an English example and an English mini-quiz.'
    if m == 'support':
        return f'Show the English word, a concise {s} meaning, a pronunciation hint (IPA), an English example and an English mini-quiz.'
    if m == 'balanced':
        return f'Prioritize English meaning/context, with a short {s} meaning only when useful. Example and mini-quiz stay in English.'
    return f'Teach the word through English context. Avoid automatic {s} translation; use a brief {s} gloss only when necessary.'
