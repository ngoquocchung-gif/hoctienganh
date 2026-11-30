MODES = {
    'support': {
        'label': '🇻🇳 Hỗ trợ nhiều',
        'description': 'Giải thích chủ yếu bằng tiếng Việt, thực hành bằng tiếng Anh.',
        'explanation': 'Vietnamese-first',
    },
    'balanced': {
        'label': '⚖️ Cân bằng',
        'description': 'Giải thích ngắn gọn bằng tiếng Việt + English, thực hành chủ yếu bằng tiếng Anh.',
        'explanation': 'bilingual-short',
    },
    'immersion': {
        'label': '🇬🇧 Immersion',
        'description': 'Gần như toàn bộ trải nghiệm học bằng tiếng Anh; chỉ dùng tiếng Việt khi thật sự cần.',
        'explanation': 'English-first',
    },
}


def mode(student):
    selected = (student.get('language_support') or '').strip().lower()
    if selected in MODES:
        return selected

    if student.get('explanation_language') == 'en':
        return 'immersion'
    level = (student.get('level') or 'A1').upper()
    return 'support' if level in {'A1', 'A2'} else ('balanced' if level in {'B1', 'B2'} else 'immersion')


def label(student):
    return MODES[mode(student)]['label']


def settings_text(student):
    m = mode(student)
    return (
        '🌐 **CÁCH HỖ TRỢ NGÔN NGỮ**\n\n'
        f'Hiện tại: **{MODES[m]["label"]}**\n'
        f'{MODES[m]["description"]}\n\n'
        'Nguyên tắc của bot:\n'
        '🇻🇳 Hiểu → 🇬🇧 Thực hành → 🇬🇧 Phản xạ → 🇻🇳 Giải thích khi cần → 🇬🇧 Thử lại.'
    )


def lesson_prompt(student):
    m = mode(student)
    if m == 'support':
        return '''Use Vietnamese for explanations and instructions, with clear English examples. Keep active exercises and speaking prompts in English. Do not translate every English sentence.'''
    if m == 'balanced':
        return '''Use short Vietnamese explanations alongside important English terms/examples. Keep exercises, dialogue, speaking prompts and quiz questions primarily in English. Use Vietnamese only where it improves understanding.'''
    return '''Use English for explanations, instructions, examples and practice at the learner's level. Avoid automatic Vietnamese translation. If a concept is likely to block understanding, give one brief Vietnamese clarification, then return to English.'''


def feedback_prompt(student):
    m = mode(student)
    if m == 'support':
        return '''Feedback language: explain mistakes briefly in Vietnamese, keep corrected/natural English sentences in English, then ask the learner to try again in English.'''
    if m == 'balanced':
        return '''Feedback language: keep the main feedback concise and bilingual when useful; correction and retry prompts must remain in English.'''
    return '''Feedback language: give feedback primarily in English at the learner's level. Use Vietnamese only for a short clarification when the learner would otherwise misunderstand. Always keep corrected English examples in English.'''


def roleplay_prompt(student):
    m = mode(student)
    if m == 'support':
        return 'Roleplay should be mostly English. Give a short Vietnamese hint only when the learner gets stuck or explicitly asks for help.'
    if m == 'balanced':
        return 'Roleplay should be English-first. Give brief Vietnamese hints only when needed; do not translate every turn.'
    return 'Roleplay should be immersive English. Do not translate turns automatically. Give Vietnamese help only after the learner is clearly stuck or asks for it.'


def quiz_prompt(student):
    m = mode(student)
    if m == 'support':
        return 'Question and options should be English; after the answer, explain why in simple Vietnamese plus the key English phrase.'
    if m == 'balanced':
        return 'Question and options should be English; explanation can be short bilingual support.'
    return 'Question, options and explanation should be English at the learner level; add Vietnamese only if the learner is clearly confused.'


def vocab_prompt(student):
    m = mode(student)
    if m == 'support':
        return 'Show the English word, a concise Vietnamese meaning, pronunciation hint, English example and an English mini-quiz.'
    if m == 'balanced':
        return 'Prioritize English meaning/context, with a short Vietnamese meaning only when useful. Example and mini-quiz stay in English.'
    return 'Teach the word through English context. Avoid automatic Vietnamese translation; use a brief Vietnamese gloss only when necessary.'
