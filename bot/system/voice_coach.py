def _s(value):
    if value is None:
        return ''
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, dict):
        for key in ('instruction_vi', 'explanation_vi', 'text', 'title', 'prompt_1'):
            if value.get(key):
                return _s(value[key])
        return ''
    if isinstance(value, list):
        return ' '.join(x for x in (_s(v) for v in value) if x)
    return str(value).strip()


def _mode(student):
    try:
        from system import language
        return language.mode(student)
    except Exception:
        return 'support'


def lesson_guidance(data, student):
    title = _s(data.get('title')) or 'bài học hôm nay'
    speaking = data.get('speaking_prompt') or {}
    instruction = _s(speaking.get('instruction_vi') if isinstance(speaking, dict) else speaking)
    p1 = _s(speaking.get('prompt_1')) if isinstance(speaking, dict) else ''
    grammar = data.get('grammar_point') or {}
    grammar_title = _s(grammar.get('title')) if isinstance(grammar, dict) else ''
    m = _mode(student)

    if m == 'immersion':
        return (
            f"Đây là phần luyện nói của bài {title}. "
            "Bạn hãy cố gắng nói trực tiếp bằng tiếng Anh, không cần dịch từng câu trong đầu. "
            + (f"Điểm ngữ pháp cần chú ý là {grammar_title}. " if grammar_title else '')
            + "Hãy nói một lần, nghe lại câu mẫu nếu có, rồi thử nói lại tự nhiên hơn."
        )
    if m == 'balanced':
        return (
            f"Bây giờ chúng ta luyện nói với chủ đề {title}. "
            + (f"Điểm cần chú ý là {grammar_title}. " if grammar_title else '')
            + (f"{instruction} " if instruction else '')
            + (f"Bạn có thể bắt đầu bằng ý: {p1}. " if p1 else '')
            + "Hãy ưu tiên nói bằng tiếng Anh; nếu bí, hãy nói những gì bạn biết trước."
        )
    return (
        f"Bây giờ chúng ta luyện nói với chủ đề {title}. "
        + (f"Điểm ngữ pháp cần nhớ là {grammar_title}. " if grammar_title else '')
        + (f"{instruction} " if instruction else '')
        + (f"Bạn có thể bắt đầu với gợi ý: {p1}. " if p1 else '')
        + "Hãy nói chậm và rõ ở lần đầu. Sau đó tôi sẽ giúp bạn sửa lỗi và nói lại tự nhiên hơn."
    )


def roleplay_guidance(scenario, student):
    m = _mode(student)
    if m == 'immersion':
        return f"Chúng ta đang đóng vai tình huống {scenario}. Hãy cố gắng phản xạ hoàn toàn bằng tiếng Anh. Đừng dịch từng câu trong đầu; nếu quên một từ, hãy diễn đạt bằng cách khác."
    if m == 'balanced':
        return f"Chúng ta sẽ luyện nói trong tình huống {scenario}. Bạn trả lời chủ yếu bằng tiếng Anh. Nếu chưa biết một từ, hãy dùng cách nói đơn giản hơn; tôi sẽ hỗ trợ khi cần."
    return f"Chúng ta sẽ luyện nói trong tình huống {scenario}. Bạn hãy trả lời bằng tiếng Anh. Nếu chưa biết cách nói, cứ thử nói những từ bạn nhớ; tôi sẽ giải thích bằng tiếng Việt và giúp bạn nói lại câu đúng."


def feedback_guidance(result, student):
    m = _mode(student)
    score = _s(result.get('score_10'))
    grammar = _s(result.get('grammar_feedback'))
    vocab = _s(result.get('vocabulary_feedback'))
    natural = _s(result.get('natural_version') or result.get('corrected'))

    if m == 'immersion':
        lead = "Phần nhận xét nhanh bằng tiếng Việt:"
    elif m == 'balanced':
        lead = "Mình tóm tắt lỗi bằng tiếng Việt để bạn dễ sửa:"
    else:
        lead = "Mình sẽ giải thích bằng tiếng Việt để bạn dễ hiểu và nói lại tốt hơn:"

    parts = [lead]
    if score:
        parts.append(f"Điểm hiện tại của bạn là {score} trên 10.")
    if grammar:
        parts.append(f"Về ngữ pháp: {grammar}")
    if vocab:
        parts.append(f"Về từ vựng và cách diễn đạt: {vocab}")
    if natural:
        parts.append("Sau khi nghe câu sửa, bạn hãy nói lại một lần bằng tiếng Anh và cố gắng bắt chước nhịp điệu tự nhiên.")
    return ' '.join(parts)
