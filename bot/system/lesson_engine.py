from __future__ import annotations

from datetime import datetime
from typing import Any

from system import language, learner
from system.situations import SITUATIONS

RELEVANCE_CLAIM_MIN = 3
_GENERIC_WORDS = {'use', 'using', 'correctly', 'real', 'sentences', 'sentence', 'english', 'improve', 'independently',
                  'learner', 'other', 'and', 'the', 'with', 'not', 'for', 'more', 'about', 'verb', 'verbs', 'noun', 'nouns',
                  'word', 'words', 'form', 'forms', 'love', 'loves', 'likes', 'enjoys', 'interested', 'wants'}

LESSON_CATALOG = [
    ("everyday", "👋 Làm quen & giới thiệu", "introducing yourself, meeting someone new"),
    ("everyday", "💬 Small Talk", "casual conversation with friends or colleagues"),
    ("everyday", "🏠 Cuộc sống gia đình", "family, routines and home life"),
    ("everyday", "🛒 Mua sắm", "shopping, prices, sizes and asking for help"),
    ("everyday", "🍔 Nhà hàng", "ordering food, preferences and paying the bill"),
    ("everyday", "☕ Quán cà phê", "ordering drinks and casual conversation"),
    ("everyday", "🚕 Taxi & đi lại", "taking a taxi and explaining a destination"),
    ("everyday", "🗺️ Hỏi đường", "asking for and giving directions"),
    ("everyday", "📞 Gọi điện thoại", "making and answering everyday phone calls"),
    ("everyday", "🏨 Khách sạn", "checking in, requests and hotel problems"),
    ("travel", "✈️ Sân bay", "airport check-in, security and boarding"),
    ("travel", "🧳 Du lịch", "planning a trip and talking about travel experiences"),
    ("travel", "🚆 Ga tàu & phương tiện công cộng", "tickets, schedules and getting around a city"),
    ("business", "💼 Giao tiếp công sở", "everyday workplace communication"),
    ("business", "🤝 Gặp khách hàng", "welcoming clients and understanding their needs"),
    ("business", "📧 Email công việc", "writing short, natural professional emails"),
    ("business", "🗣️ Cuộc họp", "joining a meeting, giving opinions and agreeing/disagreeing"),
    ("business", "📊 Thuyết trình", "opening and explaining a short presentation"),
    ("business", "💰 Đàm phán", "prices, terms and reaching an agreement"),
    ("business", "👔 Phỏng vấn xin việc", "answering common interview questions"),
    ("language", "📚 Từ vựng theo chủ đề", "useful vocabulary in a practical theme"),
    ("language", "🧩 Cụm từ thông dụng", "common English phrases used naturally in conversation"),
    ("language", "🗣️ Phrasal Verbs", "high-frequency phrasal verbs in context"),
    ("language", "💡 Idioms", "useful everyday idioms without overly difficult language"),
    ("language", "⚠️ Lỗi người Việt hay mắc", "common mistakes caused by the learner's first language, and how to correct them"),
    ("language", "🔤 Ngữ pháp thực tế", "one grammar point taught through real conversation"),
    ("language", "🔊 Phát âm", "pronunciation patterns and practical speaking drills"),
    ("interactive", "❓ Quiz từ vựng", "vocabulary questions with short explanations"),
    ("interactive", "🧠 Quiz ngữ pháp", "grammar questions based on real situations"),
    ("interactive", "🎧 Nghe & trả lời", "a short listening-style dialogue followed by questions"),
    ("interactive", "🖼️ Nhìn ảnh & mô tả", "describe a visual scene using useful English"),
    ("interactive", "🔀 Sắp xếp câu", "rebuild natural English sentences"),
    ("interactive", "🕵️ Tìm lỗi sai", "spot and fix common English mistakes"),
    ("interactive", "⚡ Phản xạ nhanh", "short rapid-response speaking prompts"),
    ("interactive", "🎭 Roleplay", "a realistic roleplay with the learner as one character"),
    ("interactive", "🗣️ Speaking Challenge", "a focused speaking challenge with increasing difficulty"),
    ("realworld", "📰 Tin tức tiếng Anh đơn giản", "a current-events style topic explained in accessible English"),
    ("realworld", "🌎 Văn hóa", "culture and everyday customs in an English-speaking context"),
    ("realworld", "💻 Công nghệ", "technology and digital life"),
    ("realworld", "💵 Tài chính & kinh doanh", "simple finance/business English appropriate to the level"),
    ("realworld", "🎬 Phim & giải trí", "movies, music and entertainment"),
    ("realworld", "🍳 Đời sống & sở thích", "hobbies, food, weekends and personal interests"),
]


for _s in SITUATIONS:
    LESSON_CATALOG.append((
        "roleplay",
        f"{_s['category_label']} · {_s['title']}",
        f"real-world English conversation: {_s['title']}",
    ))


LEVEL_GUIDANCE = {
    "A1": "very simple sentences, basic vocabulary, short dialogue, lots of support in the learner's explanation language",
    "A2": "simple natural conversation, common phrases, short explanations",
    "B1": "natural everyday English, moderate variety, practical explanations",
    "B2": "more nuanced expressions, longer dialogue and realistic situations",
    "C1": "natural advanced English, nuance, collocations and idiomatic usage",
    "C2": "highly natural and precise English with sophisticated nuance",
}


def _normalize_shared(shared: dict[str, Any], student: dict[str, Any]) -> dict[str, Any]:
    content = dict(shared.get("content") or {})
    content.setdefault("title", shared.get("title", "📚 English Lesson"))
    content.setdefault("category", shared.get("category", "everyday"))
    content.setdefault("place", shared.get("place", ""))
    content.setdefault("place_id", shared.get("place_id", ""))
    content.setdefault("place_category", shared.get("place_category", ""))
    content.setdefault("situation", shared.get("situation", ""))
    content.setdefault("situation_id", shared.get("situation_id", ""))
    content.setdefault("image_scene", "An English learner practicing a realistic everyday conversation")
    content["_shared_meta"] = shared
    content["_daily_meta"] = {
        "date": datetime.now().strftime("%Y-%m-%d"),
        "category": shared.get("category", "everyday"),
        "title": shared.get("title", "📚 English Lesson"),
        "theme": shared.get("theme", "practical everyday English"),
        "key": shared.get("key", f"shared:{shared['id']}"),
        "level": student.get("level", "A2"),
        "goal": student.get("goal", "Học toàn diện"),
        "_shared_meta": shared,
        "level_guidance": LEVEL_GUIDANCE.get(student.get("level", "A2"), LEVEL_GUIDANCE["A2"]),
    }
    return content


def preference_keywords(chat_id: int) -> dict[str, int]:
    try:
        from system import teacher, teacher_memory as tm
        brief = teacher.lesson_brief(int(chat_id))
    except Exception:
        return {}
    weights: dict[str, int] = {}

    def add(text, weight):
        for token in tm._tokens(text):
            if len(token) >= 3 and token not in _GENERIC_WORDS and not token.isdigit():
                weights[token] = max(weights.get(token, 0), weight)

    target = brief.get('target') or {}
    if target:
        add(target.get('label'), 3)
    elif brief.get('objective'):
        add(brief['objective'], 2)
    for item in brief.get('review') or []:
        add(item, 1)
    for item in (brief.get('interests') or [])[:4]:
        add(item, 2)
    for item in (brief.get('needs') or [])[:3]:
        add(item, 1)
    return weights


def choose_shared_lesson(chat_id: int, force_new: bool = False) -> dict[str, Any] | None:
    student = learner.get_student(chat_id)
    level = student.get("level", "A2").upper()

    prefer = preference_keywords(chat_id)
    shared, cycle_reset = learner.claim_random_shared_lesson(chat_id, level, prefer=prefer,
                                                             support_lang=language.language_context()['support'])
    if not shared:
        return None

    if config_logger := getattr(__import__("system.config", fromlist=["logger"]), "logger", None):
        config_logger.info(
            "[LessonSelector] NO-REPEAT selected id=%s level=%s user=%s cycle_reset=%s relevance=%s title=%s",
            shared.get("id"), level, chat_id, cycle_reset, shared.get("_relevance", 0), shared.get("title"),
        )

    return _normalize_shared(shared, student)




