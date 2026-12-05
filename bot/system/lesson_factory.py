from __future__ import annotations

import asyncio
import hashlib
import json
import random
import time
import shutil
import tempfile
import threading
import re
import difflib
import uuid
from pathlib import Path
from typing import Any

from system import ai, config, image, learner, lesson_engine, voice_coach, tts
from system import lesson_audio
from system.situations import SITUATIONS

LEVELS = ("A1", "A2", "B1", "B2", "C1", "C2")


_INTERVAL_CHANGED = asyncio.Event()
_SCHEDULER_RUNNING = False
_SCHEDULER_TASK: asyncio.Task | None = None
_SCHEDULER_STOP_EVENT: asyncio.Event | None = None
_CYCLE_LOCK = threading.Lock()


def scheduler_running() -> bool:
    return _SCHEDULER_RUNNING

def notify_interval_changed() -> None:
    try:
        _INTERVAL_CHANGED.set()
    except RuntimeError:
        pass


def start_scheduler() -> bool:
    global _SCHEDULER_TASK, _SCHEDULER_STOP_EVENT
    if _SCHEDULER_TASK is not None and not _SCHEDULER_TASK.done():
        return False
    _SCHEDULER_STOP_EVENT = asyncio.Event()
    _SCHEDULER_TASK = asyncio.create_task(run_scheduler(_SCHEDULER_STOP_EVENT))
    config.logger.info('[LessonFactory] scheduler manually started')
    return True


async def stop_scheduler() -> bool:
    global _SCHEDULER_TASK, _SCHEDULER_STOP_EVENT
    task = _SCHEDULER_TASK
    if task is None or task.done():
        _SCHEDULER_TASK = None
        _SCHEDULER_STOP_EVENT = None
        return False
    if _SCHEDULER_STOP_EVENT is not None:
        _SCHEDULER_STOP_EVENT.set()
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass
    _SCHEDULER_TASK = None
    _SCHEDULER_STOP_EVENT = None
    config.logger.info('[LessonFactory] scheduler manually stopped')
    return True


async def shutdown_scheduler() -> None:
    await stop_scheduler()


def _descriptor(level: str) -> dict[str, Any]:
    catalog_keys = tuple((s["place_id"], s["situation_id"]) for s in SITUATIONS)
    inventory = learner.get_factory_inventory(levels=(level,), catalog_keys=catalog_keys)
    coverage = {(place_id, situation_id): values for (lvl, place_id, situation_id), values in inventory["coverage"].items() if lvl == level}
    rng = random.SystemRandom()

    def stats(item: dict[str, Any]) -> tuple[int, int, int]:
        key = (item["place_id"], item["situation_id"])
        row = coverage.get(key, {})
        published = int(row.get("published", 0))
        attempts = int(row.get("attempts", 0))


        return published, attempts, rng.randrange(1_000_000)

    zero_published = [s for s in SITUATIONS if stats(s)[0] == 0]
    candidates = zero_published if zero_published else list(SITUATIONS)
    scenario = min(candidates, key=stats) if zero_published else min(candidates, key=stats)

    published_count = coverage.get((scenario["place_id"], scenario["situation_id"]), {}).get("published", 0)
    attempts_count = coverage.get((scenario["place_id"], scenario["situation_id"]), {}).get("attempts", 0)
    config.logger.info(
        "[LessonFactory][SCHEDULER] level=%s slot=%s place=%s situation=%s published=%d attempts=%d phase=%s",
        level, scenario["key"], scenario["place_id"], scenario["situation_id"],
        published_count, attempts_count, "COVERAGE" if zero_published else "NEW_ROUND",
    )
    return {
        "category": "roleplay",
        "title": f"{scenario['place_label']} · {scenario['situation']}",
        "theme": f"real-world conversation at {scenario['place']}: {scenario['situation']}",
        "level": level,
        "goal": "Giao tiếp tiếng Anh",
        "place_id": scenario["place_id"],
        "place": scenario["place"],
        "place_category": scenario["place_category"],
        "place_category_label": scenario["place_category_label"],
        "situation_id": scenario["situation_id"],
        "situation": scenario["situation"],
        "situation_context": scenario["context"],
        "scenario_key": scenario["key"],
        "level_guidance": lesson_engine.LEVEL_GUIDANCE.get(level, lesson_engine.LEVEL_GUIDANCE["A2"]),
    }


def _compact_generation_memory(prior_rows: list[dict[str, Any]], max_items: int = 12) -> str:
    items: list[str] = []
    seen: set[str] = set()
    for row in prior_rows:
        try:
            old = json.loads(row.get("content_json") or "{}")
        except Exception:
            continue
        if not isinstance(old, dict):
            continue
        title = str(old.get("title") or "").strip()
        situation = str(old.get("situation") or "").strip()
        grammar = old.get("grammar_point")
        if isinstance(grammar, dict):
            grammar_title = str(grammar.get("title") or "").strip()
        else:
            grammar_title = str(grammar or "").strip()
        vocab_words = []
        for v in old.get("vocabulary") or []:
            if isinstance(v, dict) and v.get("word"):
                vocab_words.append(str(v["word"]).strip())
        sub_titles = []
        for x in old.get("situations") or []:
            if isinstance(x, dict) and x.get("title"):
                sub_titles.append(str(x["title"]).strip())
        key = "|".join((title, situation, grammar_title, ",".join(vocab_words[:5])))
        if not key.strip("|") or key in seen:
            continue
        seen.add(key)
        parts = [title or "Untitled lesson"]
        if situation:
            parts.append(f"situation={situation}")
        if grammar_title:
            parts.append(f"grammar={grammar_title}")
        if vocab_words:
            parts.append("vocab=" + ", ".join(vocab_words[:6]))
        if sub_titles:
            parts.append("subtopics=" + ", ".join(sub_titles[:3]))
        items.append("- " + "; ".join(parts))
        if len(items) >= max_items:
            break
    if not items:
        return "No previous lesson is known for this exact level/place/situation. You still must create an original lesson."
    return "\n".join(items)


def _topic_tokens(topic: str) -> list[str]:
    text = re.sub(r'[^a-z0-9à-ỹ]+', ' ', str(topic or '').lower(), flags=re.UNICODE)
    return [x for x in text.split() if len(x) >= 2]


def _topic_aliases(topic: str) -> set[str]:
    aliases = {
        'sân bay': {'airport', 'flight', 'checkin', 'boarding'}, 'nhà hàng': {'restaurant', 'dining', 'food'},
        'quán cà phê': {'coffee', 'cafe', 'café'}, 'cafe': {'coffee', 'cafe', 'café'}, 'cà phê': {'coffee', 'cafe', 'café'},
        'khách sạn': {'hotel', 'hostel', 'resort', 'booking'}, 'ga tàu': {'train', 'station', 'railway'},
        'bệnh viện': {'hospital', 'clinic', 'doctor', 'health'}, 'nhà thuốc': {'pharmacy', 'medicine'},
        'ngân hàng': {'bank', 'money', 'account', 'payment'}, 'trường học': {'school', 'classroom', 'student'},
        'đại học': {'university', 'campus', 'student'}, 'thư viện': {'library', 'book', 'study'},
        'văn phòng': {'office', 'work', 'meeting', 'client'}, 'công việc': {'office', 'work', 'meeting', 'job'},
        'mua sắm': {'shop', 'shopping', 'store', 'supermarket', 'mall'}, 'siêu thị': {'supermarket', 'shopping', 'store'},
        'du lịch': {'travel', 'tourist', 'hotel', 'airport', 'trip'}, 'công nghệ': {'computer', 'software', 'online', 'digital', 'IT'},
        'điện thoại': {'phone', 'call', 'mobile'}, 'trực tuyến': {'online', 'virtual', 'digital'},
        'phỏng vấn': {'interview', 'job', 'office'}, 'họp': {'meeting', 'office', 'conference'},
        'thể thao': {'gym', 'stadium', 'sports', 'park'}, 'công viên': {'park', 'playground', 'garden'},
        'gia đình': {'house', 'home', 'family', 'neighborhood'}, 'nhà': {'house', 'home', 'apartment'},
        'bãi biển': {'beach', 'marina', 'coast'}, 'núi': {'mountain', 'hiking', 'trail'},
        'phim': {'cinema', 'movie', 'theater'}, 'bảo tàng': {'museum', 'gallery', 'exhibition'},
    }
    out=set(_topic_tokens(topic))
    low=str(topic or '').lower()
    for key, vals in aliases.items():
        if key in low:
            out.update(vals)
    return out


def _custom_memory(topic: str, level: str, limit: int = 80) -> list[dict[str, Any]]:
    tokens = _topic_aliases(topic)
    rows = learner.get_published_generation_contents(level=level, place_id=None, situation_id=None, limit=400)
    scored=[]
    for row in rows:
        try:
            content=json.loads(row.get('content_json') or '{}')
        except Exception:
            continue
        hay=' '.join(str(content.get(k) or '') for k in ('topic','place','place_category','situation','situation_context','title')).lower()
        score=sum(1 for token in tokens if token in hay)
        if score:
            scored.append((score, float(row.get('created_at') or 0), row))
    scored.sort(key=lambda x:(x[0],x[1]), reverse=True)
    return [x[2] for x in scored[:limit]]

def custom_descriptor(topic: str, level: str, unmatched_open: bool = False) -> dict[str, Any]:
    topic = str(topic or '').strip()
    level = str(level or 'A2').upper().strip()
    tokens = _topic_aliases(topic)
    inventory = learner.get_factory_inventory(levels=(level,), catalog_keys=tuple((s['place_id'], s['situation_id']) for s in SITUATIONS))
    coverage = {(p, sid): v for (lvl, p, sid), v in inventory.get('coverage', {}).items() if lvl == level}
    scored=[]
    for item in SITUATIONS:
        hay=' '.join(str(item.get(k) or '') for k in ('place','place_category','place_category_label','situation','context','title')).lower()
        score=sum(1 for token in tokens if token in hay)
        row=coverage.get((item['place_id'], item['situation_id']), {})
        published=int(row.get('published',0)); attempts=int(row.get('attempts',0))
        scored.append((score,published,attempts,random.SystemRandom().randrange(1_000_000),item))
    matched=[x for x in scored if x[0]>0]
    pool=matched if matched else scored
    min_pub=min(x[1] for x in pool)
    pool=[x for x in pool if x[1]==min_pub]
    min_attempt=min(x[2] for x in pool)
    pool=[x for x in pool if x[2]==min_attempt]
    chosen=random.SystemRandom().choice(pool)[4]
    slug=re.sub(r'[^a-z0-9]+','-',topic.lower(),flags=re.UNICODE).strip('-')[:50] or 'topic'
    open_context = random.SystemRandom().random() < 0.65 or (unmatched_open and not matched)
    if open_context:
        return {
            'category':'custom','title':f'🎯 {topic.title()}',
            'theme':f'user-requested English lesson about {topic}',
            'level':level,'goal':'Học theo yêu cầu','open_context':True,
            'place_id':'__OPEN_PLACE__','place':'','place_category':'','place_category_label':'',
            'situation_id':'__OPEN_SITUATION__','situation':'','situation_context':'',
            'scenario_key':f'custom-open:{level}:{slug}:{uuid.uuid4().hex[:10]}',
            'topic':topic,
            'level_guidance':lesson_engine.LEVEL_GUIDANCE.get(level, lesson_engine.LEVEL_GUIDANCE['A2']),
        }
    return {
        'category':'custom','title':f'🎯 {topic.title()}',
        'theme':f'user-requested English lesson about {topic}',
        'level':level,'goal':'Học theo yêu cầu','open_context':False,
        'place_id':chosen['place_id'],'place':chosen['place'],'place_category':chosen['place_category'],
        'place_category_label':chosen['place_category_label'],'situation_id':chosen['situation_id'],
        'situation':chosen['situation'],'situation_context':chosen['context'],
        'scenario_key':f'custom:{level}:{slug}:{chosen["place_id"]}:{chosen["situation_id"]}',
        'topic':topic,
        'level_guidance':lesson_engine.LEVEL_GUIDANCE.get(level, lesson_engine.LEVEL_GUIDANCE['A2']),
    }


def _prompt(d: dict[str, Any], generation_memory: str = "") -> str:
    level = d["level"]
    support = "Hỗ trợ nhiều" if level in ("A1", "A2") else "Cân bằng" if level in ("B1", "B2") else "Immersion"
    policy = {
        "A1": "Use very simple English. Vietnamese explanations are welcome. Keep sentences short.",
        "A2": "Use simple natural English with short Vietnamese explanations.",
        "B1": "Use practical natural English. Vietnamese explanations only where useful.",
        "B2": "Use natural conversational English with nuance. Keep Vietnamese support concise.",
        "C1": "Use advanced natural English, collocations and nuance. Mostly English.",
        "C2": "Use highly natural, precise and sophisticated English. English-first.",
    }[level]
    situation_count = {"A1": 4, "A2": 4, "B1": 5, "B2": 5, "C1": 6, "C2": 6}[level]
    turn_rule = "6-8" if level in ("A1", "A2") else "7-9"
    return f"""You are the content engine for a large English-learning platform for Vietnamese learners.
Create ONE fresh 15-25 minute reusable lesson for CEFR level {level}. Keep the JSON compact: no unnecessary prose, no repeated explanations, and keep dialogue turns natural and concise.

REAL-WORLD CONTEXT (must remain the anchor of the lesson):
- Open context mode: {d.get('open_context', False)}
- Place: {d['place'] or '[AI MUST CHOOSE]'}
- Place category: {d['place_category_label'] or '[AI MUST CHOOSE]'}
- Specific situation: {d['situation'] or '[AI MUST CHOOSE]'}
- Situation context: {d['situation_context'] or '[AI MUST CHOOSE]'}
- Theme: {d['theme']}
- Learner topic: {d.get('topic') or d['theme']}
- Level guidance: {d['level_guidance']}
- Language mode: {support}
- Policy: {policy}

CRITICAL PLACE/SITUATION REQUIREMENT:
If OPEN CONTEXT is true, choose a specific realistic physical or digital place that is appropriate to the learner topic and level, and choose a specific situation that genuinely occurs there. The place must be concrete, not 'daily life', 'somewhere', or a generic category. You may invent a new place outside the seed catalog. The situation must also be specific and useful.
If OPEN CONTEXT is false, the lesson must clearly happen at the specified PLACE and use the specified situation.
Build exactly {situation_count} connected but distinct sub-situations around the selected place and situation. Each sub-situation must have {turn_rule} natural dialogue turns.
Each sub-situation should represent a genuinely different moment, problem, question, decision or interaction that could realistically happen at this place.

LEVEL-SPECIFIC CONTENT DEPTH:
- A1: use very short sentences, high-frequency words and familiar daily actions. Keep each dialogue line easy to process. Give Vietnamese guidance for every situation, explain key words and the reason for useful phrases. Avoid abstract topics and unexplained idioms.
- A2: use simple natural sentences and common variations. Include clear Vietnamese explanation of context, key phrases, common mistakes and when to use each expression.
- B1: use practical natural English with moderate sentence variety, paraphrase and simple inference. Vietnamese should focus on difficult vocabulary, grammar, intent and common traps.
- B2: use realistic longer exchanges, natural collocations, paraphrase, implied meaning and decision-making. Vietnamese should explain nuance and strategy rather than basic words.
- C1: use advanced natural English, precise vocabulary, collocations, register, indirect meaning and realistic professional/social context. Vietnamese should be concise and targeted to subtle points.
- C2: use highly natural, sophisticated English with nuanced register, discourse, pragmatics, inference and lexical precision. Vietnamese should be brief and reserved for genuinely difficult distinctions.

TEACHER-FIRST PEDAGOGY FOR EVERY LESSON:
- Act as a patient Vietnamese teacher teaching one learner 1-1, not as a content dump.
- Begin with a short Vietnamese explanation of what the learner will be able to do after the lesson and why it matters.
- Teach in a strict scaffold: recognize -> understand -> repeat -> controlled practice -> guided speaking -> independent speaking -> quick check.
- For A1/A2, explain important English words and sentence patterns in Vietnamese, including when to use them and common mistakes Vietnamese learners make.
- Never assume the learner already knows a grammar term. If a grammar concept is needed, explain it in plain Vietnamese before using the English label.
- Recycle the same target vocabulary and grammar across dialogue, listening, speaking, writing, practice and quiz so the learner learns by repeated meaningful use.
- Include a tiny success step before the harder step. Do not make every activity difficult.
- Finish with a concrete mastery check and a next-review focus.

This lesson is shared by thousands of learners. Do not mention AI, generation, this prompt, or a private user. Vary names, details, wording and conversation flow.

PREVIOUS LESSON MEMORY — DO NOT REPEAT THESE LESSONS:
{generation_memory or "No previous lesson memory is available."}

ANTI-DUPLICATE RULE:
Create a genuinely new lesson, not a rewrite of any previous lesson above. Change the teaching angle, sub-situations, examples, vocabulary emphasis, grammar focus and dialogue flow. Do not merely rename people or change a few sentences. The specified place and situation remain the anchor, but the lesson must teach a different practical interaction.

Return JSON with exactly these keys:
place, place_category, place_id, situation, situation_id, situation_context, title, category, level, difficulty, estimated_time, learning_objectives, skill_difficulty, focus, introduction_vi, introduction_en, vocabulary, grammar_point, pronunciation, situations, dialogue, listening, speaking, writing, practice, practice_question, quiz, review, assessment, speaking_prompt, image_scene, lesson_tip

Field requirements:
- In open context mode, place, place_category, situation and situation_context are selected by the AI and must be specific, realistic and internally consistent.
- In fixed context mode, place/place_category/situation/situation_context must match the supplied real-world context.
- In open context mode, place_id and situation_id are generated by the application after validation. In fixed context mode, copy the supplied IDs exactly.
- level: copy the requested CEFR level.
- difficulty: one of easy, standard, challenging, appropriate to the learner level.
- estimated_time: integer minutes, normally 15-25.
- learning_objectives: 3-5 measurable objectives beginning with an action verb.
- skill_difficulty: object with vocabulary, grammar, listening, speaking, writing values from 1-5.
- focus: object with vocabulary_words(array), grammar_topic(string), pronunciation_target(string), communication_goal(string). All downstream activities must reuse these anchors.
- vocabulary: 8-10 objects, each with word, meaning_vi, meaning_en, example, pronunciation, common_mistake.
- pronunciation: object with target, explanation_vi, mouth_tip, minimal_pairs(array), drill_sentences(array).
- situations: exactly {situation_count} objects. Each object has title, context_vi, context_en, dialogue. The dialogue inside each contains {turn_rule} turns with speaker and text.
- dialogue: a flattened copy of ALL situation dialogue turns in order. It must contain every line from every situation exactly, with speaker and text.
- grammar_point: object with title, explanation_vi, explanation_en, structure, examples(array), common_mistake.
- listening: object with transcript, questions(array), answer_key(array), focus_words(array). The transcript must reuse lesson vocabulary/grammar.
- speaking: object with instruction_vi, instruction_en, prompts(array), followups(array), target_words(array), target_grammar(string), self_check(array).
- writing: object with instruction_vi, instruction_en, prompt, requirements(array), target_words(array), target_grammar(string), model_answer.
- practice: array of 4-6 short tasks covering vocabulary, grammar, listening/speaking or sentence transformation, each with type, question, answer, explanation_vi.
- practice_question: string or object with question, answer, explanation_vi, explanation_en.
- quiz: object with questions(array of 5-8 items), each item has type, question, options(array), answer, explanation_vi, skill. Include at least vocabulary, grammar and comprehension.
- review: object with quick_review(array), weak_area_triggers(array), next_review_focus(array), spaced_review_days(array of integers).
- assessment: object with skill_targets(object), success_criteria(array), mastery_checks(array), completion_score_rule(string).
- speaking_prompt: string or object with instruction_vi, instruction_en, prompt_1, prompt_2.
- image_scene: concise educational visual scene showing the specified place and a realistic interaction there.
- lesson_tip: one memorable practical tip.

Use natural English appropriate for the CEFR level. Do not return Python repr syntax or Markdown fences."""


def _normalize_learning_schema(data: dict[str, Any], level: str) -> dict[str, Any]:
    data = dict(data)
    data["level"] = str(data.get("level") or level).upper()
    data["difficulty"] = str(data.get("difficulty") or "standard")
    try:
        data["estimated_time"] = int(data.get("estimated_time") or 20)
    except Exception:
        data["estimated_time"] = 20
    data.setdefault("learning_objectives", [])
    data.setdefault("skill_difficulty", {"vocabulary": 2, "grammar": 2, "listening": 2, "speaking": 2, "writing": 2})
    data.setdefault("focus", {"vocabulary_words": [], "grammar_topic": "", "pronunciation_target": "", "communication_goal": ""})
    data.setdefault("pronunciation", {"target": "", "explanation_vi": "", "mouth_tip": "", "minimal_pairs": [], "drill_sentences": []})
    data.setdefault("listening", {"transcript": "", "questions": [], "answer_key": [], "focus_words": []})
    data.setdefault("speaking", {"instruction_vi": "", "instruction_en": "", "prompts": [], "followups": [], "target_words": [], "target_grammar": "", "self_check": []})
    data.setdefault("writing", {"instruction_vi": "", "instruction_en": "", "prompt": "", "requirements": [], "target_words": [], "target_grammar": "", "model_answer": ""})
    data.setdefault("practice", [])
    data.setdefault("quiz", {"questions": []})
    data.setdefault("review", {"quick_review": [], "weak_area_triggers": [], "next_review_focus": [], "spaced_review_days": [1, 3, 7, 21]})
    data.setdefault("assessment", {"skill_targets": {}, "success_criteria": [], "mastery_checks": [], "completion_score_rule": ""})
    if not isinstance(data.get("learning_objectives"), list): data["learning_objectives"] = [str(data["learning_objectives"])]
    return data


def _validate(data: Any, d: dict[str, Any]) -> tuple[bool, float, str]:
    if not isinstance(data, dict):
        return False, 0.0, "not_object"
    required = {
        "place", "place_category", "place_id", "situation", "situation_id", "situation_context",
        "title", "category", "introduction_vi", "introduction_en", "vocabulary",
        "situations", "dialogue", "grammar_point", "practice_question", "speaking_prompt",
        "image_scene", "lesson_tip",
    }
    missing = [k for k in required if not data.get(k)]
    if missing:
        return False, 0.0, "missing:" + ",".join(missing)
    if str(data.get("level") or "").upper() != str(d["level"]).upper():
        return False, 0.0, "level_mismatch"
    objectives = data.get("learning_objectives")
    if not isinstance(objectives, list) or not (3 <= len(objectives) <= 5):
        return False, 0.0, "bad_learning_objectives"
    skill_difficulty = data.get("skill_difficulty")
    if not isinstance(skill_difficulty, dict) or any(k not in skill_difficulty for k in ("vocabulary","grammar","listening","speaking","writing")):
        return False, 0.0, "bad_skill_difficulty"
    try:
        if any(int(skill_difficulty[k]) < 1 or int(skill_difficulty[k]) > 5 for k in ("vocabulary","grammar","listening","speaking","writing")):
            return False, 0.0, "bad_skill_difficulty_range"
    except Exception:
        return False, 0.0, "bad_skill_difficulty_range"
    focus = data.get("focus")
    if not isinstance(focus, dict) or not isinstance(focus.get("vocabulary_words"), list) or len(focus.get("vocabulary_words")) < 4 or not focus.get("grammar_topic") or not focus.get("pronunciation_target") or not focus.get("communication_goal"):
        return False, 0.0, "bad_focus"
    pronunciation = data.get("pronunciation")
    listening = data.get("listening")
    speaking = data.get("speaking")
    writing = data.get("writing")
    review = data.get("review")
    assessment = data.get("assessment")
    if not all(isinstance(x, dict) for x in (pronunciation,listening,speaking,writing,review,assessment)):
        return False, 0.0, "bad_skill_sections"
    if not pronunciation.get("target") or not pronunciation.get("drill_sentences"):
        return False, 0.0, "bad_pronunciation"
    if not listening.get("transcript") or not isinstance(listening.get("questions"), list) or len(listening.get("questions")) < 3:
        return False, 0.0, "bad_listening"
    if not isinstance(speaking.get("prompts"), list) or len(speaking.get("prompts")) < 3 or not speaking.get("target_grammar"):
        return False, 0.0, "bad_speaking"
    if not writing.get("prompt") or not isinstance(writing.get("requirements"), list) or len(writing.get("requirements")) < 2:
        return False, 0.0, "bad_writing"
    if not isinstance(data.get("practice"), list) or len(data.get("practice")) < 4:
        return False, 0.0, "bad_practice"
    if not isinstance(data.get("quiz"), dict) or not isinstance(data["quiz"].get("questions"), list) or len(data["quiz"]["questions"]) < 5:
        return False, 0.0, "bad_quiz"
    if not isinstance(review.get("quick_review"), list) or not review.get("next_review_focus"):
        return False, 0.0, "bad_review"
    if not isinstance(assessment.get("success_criteria"), list) or len(assessment.get("success_criteria")) < 3 or not isinstance(assessment.get("skill_targets"), dict):
        return False, 0.0, "bad_assessment"
    if d.get('open_context'):
        for field in ('place','place_category','situation','situation_context'):
            if not str(data.get(field) or '').strip():
                return False, 0.0, f'open_context_missing:{field}'
        if len(str(data.get('place'))) < 3 or len(str(data.get('situation'))) < 5:
            return False, 0.0, 'open_context_too_short'
        data['place_id']=str(data.get('place_id') or '')
        data['situation_id']=str(data.get('situation_id') or '')
    else:
        for field in ('place_id','situation_id'):
            if str(data.get(field, '')).strip() != str(d[field]).strip():
                return False, 0.0, f'context_mismatch:{field}'
        if str(data.get('place', '')).strip().lower() != str(d['place']).strip().lower():
            return False, 0.0, 'context_mismatch:place'
        if str(data.get('situation', '')).strip().lower() != str(d['situation']).strip().lower():
            return False, 0.0, 'context_mismatch:situation'
    vocab = data.get("vocabulary")
    situations = data.get("situations")
    dialogue = data.get("dialogue")
    expected_count = {"A1": 4, "A2": 4, "B1": 5, "B2": 5, "C1": 6, "C2": 6}.get(d["level"], 4)
    if not isinstance(vocab, list) or not (8 <= len(vocab) <= 10):
        return False, 0.0, "bad_vocabulary"
    if not isinstance(situations, list) or len(situations) != expected_count:
        return False, 0.0, f"bad_situations_count:{len(situations) if isinstance(situations, list) else 'not_list'}"
    flattened = []
    for situation in situations:
        if not isinstance(situation, dict) or not situation.get("title") or not (situation.get("context_vi") or situation.get("context_en")):
            return False, 0.0, "bad_situation_item"
        sub = situation.get("dialogue")
        if not isinstance(sub, list) or not (6 <= len(sub) <= 9):
            return False, 0.0, "bad_situation_dialogue"
        for item in sub:
            if not isinstance(item, dict) or not item.get("speaker") or not item.get("text"):
                return False, 0.0, "bad_situation_dialogue_item"
            flattened.append({"speaker": str(item["speaker"]).strip(), "text": str(item["text"]).strip()})
    if not isinstance(dialogue, list) or len(dialogue) != len(flattened):
        return False, 0.0, f"dialogue_not_flattened:{len(dialogue) if isinstance(dialogue, list) else 'not_list'}:{len(flattened)}"
    for expected, actual in zip(flattened, dialogue):
        if not isinstance(actual, dict) or actual.get("speaker") != expected["speaker"] or actual.get("text") != expected["text"]:
            return False, 0.0, "dialogue_not_exact_flatten"
    for item in vocab:
        if not isinstance(item, dict) or not item.get("word") or not (item.get("meaning_vi") or item.get("meaning_en")) or not item.get("example"):
            return False, 0.0, "bad_vocab_item"
    lesson_audio.attach_audio_script(data)
    blob = json.dumps(data, ensure_ascii=False, sort_keys=True)
    words = len(blob.split())
    score = 100.0
    if words < 500:
        score -= 20
    if words > 4200:
        score -= 10
    if str(data.get("title", "")).strip().lower() in {"english lesson", "daily english", "lesson"}:
        score -= 10
    return score >= 70, max(0.0, score), "ok"


_STOPWORDS = {
    "the", "a", "an", "and", "or", "to", "of", "in", "on", "at", "for", "with", "is", "are",
    "i", "you", "he", "she", "it", "we", "they", "this", "that", "my", "your", "our", "their",
    "can", "could", "would", "will", "please", "hi", "hello", "thanks", "thank", "yes", "no",
}


def _norm_words(value: Any) -> list[str]:
    text = str(value or "").lower()
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return [w for w in text.split() if len(w) > 1 and w not in _STOPWORDS]


def _semantic_text(data: dict[str, Any]) -> str:
    parts: list[str] = []
    parts += _norm_words(data.get("level"))
    parts += _norm_words(data.get("place"))
    parts += _norm_words(data.get("situation"))
    vocab = data.get("vocabulary") or []
    for item in vocab:
        if isinstance(item, dict):
            parts += _norm_words(item.get("word")) * 3
            parts += _norm_words(item.get("example"))
    grammar = data.get("grammar_point")
    if isinstance(grammar, dict):
        parts += _norm_words(grammar.get("title")) * 3
        parts += _norm_words(grammar.get("explanation_en"))
    else:
        parts += _norm_words(grammar) * 3
    practice = data.get("practice_question")
    if isinstance(practice, dict):
        parts += _norm_words(practice.get("question")) * 2
        parts += _norm_words(practice.get("answer"))
    else:
        parts += _norm_words(practice) * 2
    speaking = data.get("speaking_prompt")
    if isinstance(speaking, dict):
        for k in ("prompt_1", "prompt_2", "instruction_en"):
            parts += _norm_words(speaking.get(k)) * 2
    else:
        parts += _norm_words(speaking) * 2
    for item in data.get("situations") or []:
        if isinstance(item, dict):
            parts += _norm_words(item.get("title")) * 3
            parts += _norm_words(item.get("context_en"))
    for item in data.get("dialogue") or []:
        if isinstance(item, dict):
            parts += _norm_words(item.get("text"))
    return " ".join(parts)


def _semantic_hash(data: dict[str, Any]) -> str:
    return hashlib.sha256(_semantic_text(data).encode("utf-8")).hexdigest()


def _semantic_similarity(a: dict[str, Any], b: dict[str, Any]) -> float:
    ta = _semantic_text(a)
    tb = _semantic_text(b)
    if not ta or not tb:
        return 0.0
    wa, wb = set(ta.split()), set(tb.split())
    jaccard = len(wa & wb) / max(1, len(wa | wb))
    sequence = difflib.SequenceMatcher(None, ta, tb, autojunk=False).ratio()


    return (0.65 * jaccard) + (0.35 * sequence)


def _max_prior_similarity(data: dict[str, Any], prior_rows: list[dict[str, Any]]) -> tuple[float, int | None]:
    best = 0.0
    best_id = None
    for row in prior_rows:
        try:
            old = json.loads(row.get("content_json") or "{}")
        except Exception:
            continue
        score = _semantic_similarity(data, old)
        if score > best:
            best = score
            best_id = int(row["id"]) if row.get("id") is not None else None
    return best, best_id


def _make_hash(data: dict[str, Any]) -> str:
    canonical = json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _audio_student(level: str) -> dict[str, str]:
    return {
        "level": level,
        "language_support": "support" if level in ("A1", "A2") else "balanced" if level in ("B1", "B2") else "immersion",
    }


def _wav_duration_ms(wav: bytes) -> int:
    try:
        import io
        import wave
        with wave.open(io.BytesIO(wav)) as w:
            return int(w.getnframes() * 1000 / (w.getframerate() or 24000))
    except Exception:
        return 0


def _write_audio_assets(folder: Path, data: dict[str, Any], level: str) -> dict[str, str]:
    if getattr(config, "LESSON_AUDIO_MODE", "single") == "legacy":
        return _write_legacy_audio_assets(folder, data, level)
    return _write_main_audio_asset(folder, data, level)


def _write_main_audio_asset(folder: Path, data: dict[str, Any], level: str) -> dict[str, str]:
    """Bài kho mới: MỘT file lesson_main.wav (giới thiệu + hướng dẫn tiếng Việt + hội thoại tiếng Anh) từ đúng
    1 request TTS (tts.synthesize_once: không chia nhỏ, không xoay key/model, không tự thử lại).
    Timeline từng đoạn do WebApp căn (Transcribe) rồi lưu qua POST /api/lesson/<id>/timeline."""
    if not lesson_audio.is_synchronized(data):
        raise RuntimeError("Lesson has no synchronized audio script")
    script = lesson_audio.prepare_main_script(data, _audio_student(level))
    reason = lesson_audio.preflight_main_script(script)
    if reason:
        raise RuntimeError(reason)
    wav, voice = tts.synthesize_once(script["ttsText"], "vi-VN")
    path = folder / "lesson_main.wav"
    path.write_bytes(wav)
    if not path.exists() or path.stat().st_size <= 1024:
        raise RuntimeError("Main lesson audio file was not created correctly")
    timeline = lesson_audio.pending_timeline(script, _wav_duration_ms(wav))
    return {
        "audio_main_path": str(path),
        "audio_format": "wav",
        "audio_voice": voice,
        "audio_timeline_json": json.dumps(timeline, ensure_ascii=False),
    }


def _write_legacy_audio_assets(folder: Path, data: dict[str, Any], level: str) -> dict[str, str]:
    full = lesson_audio.audio_text(data)
    if not full or not lesson_audio.is_synchronized(data):
        raise RuntimeError("Lesson has no synchronized audio script")

    result: dict[str, str] = {}

    wav, voice_en = tts.synthesize(full)
    mp3_path = folder / "lesson_en.mp3"
    _wav_to_mp3(wav, mp3_path)
    if not mp3_path.exists() or mp3_path.stat().st_size <= 1024:
        raise RuntimeError("English audio file was not created correctly")
    result["audio_en_path"] = str(mp3_path)

    student = _audio_student(level)
    guide = voice_coach.lesson_guidance(data, student)
    wav_vi, voice_vi = tts.synthesize_vietnamese(guide)
    vi_path = folder / "guide_vi.mp3"
    _wav_to_mp3(wav_vi, vi_path)
    if not vi_path.exists() or vi_path.stat().st_size <= 1024:
        raise RuntimeError("Vietnamese guidance audio file was not created correctly")
    result["audio_vi_path"] = str(vi_path)

    return result


def _verify_asset_folder(folder: Path) -> bool:
    """Bộ cũ (lesson_en.mp3 + guide_vi.mp3 + lesson.jpg) HOẶC bộ mới (lesson_main.wav + lesson.jpg)."""
    if learner.staged_asset_kind(folder):
        return True
    config.logger.warning("[LessonFactory] staged asset verification failed folder=%s", folder)
    return False


def _write_image_asset(folder: Path, data: dict[str, Any], level: str) -> str:
    image_bytes = image.lesson_image(data.get("image_scene") or data.get("title") or "English lesson", level)
    if not image_bytes or len(image_bytes) <= 1024:
        raise RuntimeError("Image generator returned empty/invalid data")
    path = folder / "lesson.jpg"
    path.write_bytes(image_bytes)
    if not path.exists() or path.stat().st_size <= 1024:
        raise RuntimeError("Lesson image file was not created correctly")
    config.logger.info("[LessonFactory] image staged path=%s", path)
    return str(path)


def _wav_to_mp3(wav: bytes, out: Path) -> None:
    import subprocess
    wav_path = out.with_suffix(".wav")
    wav_path.write_bytes(wav)
    try:
        import imageio_ffmpeg
        ffmpeg = imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        ffmpeg = "ffmpeg"
    subprocess.run([ffmpeg, "-y", "-loglevel", "error", "-i", str(wav_path), "-codec:a", "libmp3lame", "-b:a", "128k", str(out)], check=True, timeout=120)
    wav_path.unlink(missing_ok=True)


def generate_one(level: str, cycle_id: str | None = None) -> dict[str, Any] | None:
    cycle_id = cycle_id or f"manual-{uuid.uuid4().hex[:12]}"
    for attempt in range(1, 4):


        d = _descriptor(level)
        staging = None
        semantic_hash = None
        try:


            prior = learner.get_published_generation_contents(
                level=level, place_id=d["place_id"], situation_id=d["situation_id"], limit=250,
            )
            generation_memory = _compact_generation_memory(prior, max_items=12)
            config.logger.info(
                "[LessonFactory] pre-generation memory level=%s place=%s situation=%s prior=%d",
                level, d["place_id"], d["situation_id"], len(prior),
            )
            data = ai.generate_json(_prompt(d, generation_memory), 120, profile='newest')
            if isinstance(data, dict):
                data = _normalize_learning_schema(data, level)
                data["place_id"] = d["place_id"]
                data["situation_id"] = d["situation_id"]
            ok, score, reason = _validate(data, d)
            if not ok:
                learner.record_generation_attempt(
                    cycle_id=cycle_id, level=level, descriptor=d, attempt=attempt,
                    status="rejected_validation", rejection_reason=reason,
                )
                config.logger.warning("[LessonFactory] reject level=%s attempt=%d reason=%s score=%.1f", level, attempt, reason, score)
                continue

            data["category"] = data.get("category") or d["category"]
            data["place"] = d["place"]
            data["place_category"] = d["place_category"]
            data["place_id"] = d["place_id"]
            data["situation"] = d["situation"]
            data["situation_id"] = d["situation_id"]
            data["situation_context"] = d["situation_context"]
            data["level"] = level
            content_hash = _make_hash(data)
            semantic_hash = _semantic_hash(data)


            exact_prior = next((r for r in prior if r.get("content_hash") == content_hash), None)
            if exact_prior:
                learner.record_generation_attempt(
                    cycle_id=cycle_id, level=level, descriptor=d, attempt=attempt,
                    status="rejected_duplicate_exact", content_hash=content_hash,
                    semantic_hash=semantic_hash, rejection_reason=f"existing_lesson:{exact_prior['id']}", content=data,
                )
                config.logger.info("[LessonFactory] duplicate exact level=%s existing_id=%s hash=%s", level, exact_prior['id'], content_hash[:12])
                continue

            max_similarity, similar_id = _max_prior_similarity(data, prior)


            if max_similarity >= 0.84:
                learner.record_generation_attempt(
                    cycle_id=cycle_id, level=level, descriptor=d, attempt=attempt,
                    status="rejected_duplicate_semantic", content_hash=content_hash,
                    semantic_hash=semantic_hash, similarity_max=max_similarity, content=data,
                    rejection_reason=f"similar_lesson:{similar_id}",
                )
                config.logger.warning(
                    "[LessonFactory] semantic duplicate level=%s attempt=%d similarity=%.3f existing_id=%s; regenerating",
                    level, attempt, max_similarity, similar_id,
                )
                continue

            staging_root = Path(config.TEMP_DIR) / "lesson_factory_staging"
            staging_root.mkdir(parents=True, exist_ok=True)
            staging = Path(tempfile.mkdtemp(prefix=f"{level.lower()}_", dir=staging_root))
            config.logger.info("[LessonFactory] START staged pipeline level=%s attempt=%d place=%s situation=%s", level, attempt, d["place_id"], d["situation_id"])

            if not config.LESSON_FACTORY_PREGENERATE_AUDIO:
                raise RuntimeError("LESSON_FACTORY_PREGENERATE_AUDIO must be true")
            if not config.LESSON_FACTORY_PREGENERATE_IMAGE:
                raise RuntimeError("LESSON_FACTORY_PREGENERATE_IMAGE must be true")

            audio_meta = _write_audio_assets(staging, data, level)
            _write_image_asset(staging, data, level)

            if not lesson_audio.is_synchronized(data):
                raise RuntimeError("lesson audio/transcript synchronization verification failed")
            if not _verify_asset_folder(staging):
                raise RuntimeError("required lesson assets failed staging verification")

            published = learner.commit_shared_lesson_atomic(
                level=level, category=d["category"], theme=d["theme"],
                title=data.get("title") or d["title"], content=data,
                content_hash=content_hash, quality_score=score, staging_dir=staging, audio_meta=audio_meta,
            )
            staging = None
            if not published:
                learner.record_generation_attempt(
                    cycle_id=cycle_id, level=level, descriptor=d, attempt=attempt,
                    status="rejected_duplicate_exact", content_hash=content_hash,
                    semantic_hash=semantic_hash, rejection_reason="atomic_commit_duplicate", content=data,
                )
                config.logger.info("[LessonFactory] duplicate skipped at atomic commit level=%s hash=%s; regenerating", level, content_hash[:12])
                continue

            learner.record_generation_attempt(
                cycle_id=cycle_id, level=level, descriptor=d, attempt=attempt,
                status="published", content_hash=content_hash, semantic_hash=semantic_hash,
                similarity_max=max_similarity, lesson_id=published.get("id"),
            )
            config.logger.info(
                "[LessonFactory] COMPLETE/PUBLISHED id=%s level=%s title=%s score=%.1f | text+%s+image+db=OK",
                published.get("id"), level, data.get("title"), score, "audio_main" if published.get("audio_main_path") else "audio_en+audio_vi",
            )
            return published
        except tts.TTSExhaustedError as exc:
            learner.record_generation_attempt(
                cycle_id=cycle_id, level=level, descriptor=d, attempt=attempt,
                status="failed_tts_exhausted", semantic_hash=semantic_hash, rejection_reason=str(exc)[:1000],
            )
            config.logger.error("[LessonFactory] TTS pool exhausted level=%s attempt=%d; lesson discarded: %s", level, attempt, exc)
            return None
        except Exception as exc:
            learner.record_generation_attempt(
                cycle_id=cycle_id, level=level, descriptor=d, attempt=attempt,
                status="failed", semantic_hash=semantic_hash, rejection_reason=str(exc)[:1000],
            )
            config.logger.warning("[LessonFactory] generate failed level=%s attempt=%d staging=%s: %s", level, attempt, staging, exc)
        finally:
            if staging is not None:
                shutil.rmtree(staging, ignore_errors=True)
    return None

def generate_custom(topic: str, level: str) -> dict[str, Any] | None:
    topic = str(topic or '').strip()
    level = str(level or 'A2').upper().strip()
    if not topic or level not in LEVELS:
        return None
    slug = re.sub(r'[^a-z0-9]+', '-', topic.lower(), flags=re.UNICODE).strip('-')[:50] or 'topic'
    d = custom_descriptor(topic, level)
    d['topic'] = topic
    for attempt in range(1,4):
        staging=None; semantic_hash=None; cycle_id=f'custom-{int(time.time()*1000)}-{uuid.uuid4().hex[:8]}'
        try:
            prior = _custom_memory(topic, level, limit=100) if d.get('open_context') else learner.get_published_generation_contents(level=level,place_id=d['place_id'],situation_id=d['situation_id'],limit=100)
            memory=_compact_generation_memory(prior,max_items=14)
            config.logger.info('[TAOBAI] GENERATE topic=%r level=%s attempt=%d prior=%d',topic,level,attempt,len(prior))
            data=ai.generate_json(_prompt(d,memory),120,profile='newest')
            if isinstance(data,dict):
                data=_normalize_learning_schema(data,level)
                if d.get('open_context'):
                    data['place']=str(data.get('place') or '').strip()
                    data['place_category']=str(data.get('place_category') or '').strip()
                    data['situation']=str(data.get('situation') or '').strip()
                    data['situation_context']=str(data.get('situation_context') or '').strip()
                    place_slug=re.sub(r'[^a-z0-9]+','-',data['place'].lower(),flags=re.UNICODE).strip('-')[:40] or 'place'
                    situation_slug=re.sub(r'[^a-z0-9]+','-',data['situation'].lower(),flags=re.UNICODE).strip('-')[:50] or 'situation'
                    data['place_id']=f'open_{hashlib.sha1(data["place"].encode("utf-8")).hexdigest()[:12]}_{place_slug}'
                    data['situation_id']=f'{data["place_id"]}_{hashlib.sha1(data["situation"].encode("utf-8")).hexdigest()[:10]}_{situation_slug}'
                else:
                    for k in ('place_id','situation_id','place','place_category','situation','situation_context'):
                        data[k]=d[k]
                data['topic']=topic
                data['level']=level
            ok,score,reason=_validate(data,d)
            if not ok:
                learner.record_generation_attempt(cycle_id=cycle_id,level=level,descriptor=d,attempt=attempt,status='rejected_validation',rejection_reason=reason,content=data if isinstance(data,dict) else None)
                continue
            data['category']=data.get('category') or 'custom'
            data['level']=level
            content_hash=_make_hash(data); semantic_hash=_semantic_hash(data)
            exact=next((r for r in prior if r.get('content_hash')==content_hash),None)
            if exact:
                continue
            sim,similar_id=_max_prior_similarity(data,prior)
            if sim>=0.84:
                learner.record_generation_attempt(cycle_id=cycle_id,level=level,descriptor=d,attempt=attempt,status='rejected_duplicate_semantic',content_hash=content_hash,semantic_hash=semantic_hash,similarity_max=sim,content=data,rejection_reason=f'similar_lesson:{similar_id}')
                continue
            staging_root=Path(config.TEMP_DIR)/'lesson_factory_staging'; staging_root.mkdir(parents=True,exist_ok=True)
            staging=Path(tempfile.mkdtemp(prefix=f'custom_{level.lower()}_',dir=staging_root))
            audio_meta=_write_audio_assets(staging,data,level)
            _write_image_asset(staging,data,level)
            if not lesson_audio.is_synchronized(data): raise RuntimeError('lesson audio/transcript synchronization verification failed')
            if not _verify_asset_folder(staging): raise RuntimeError('required lesson assets failed staging verification')
            published=learner.commit_shared_lesson_atomic(level=level,category='custom',theme=d['theme'],title=data.get('title') or d['title'],content=data,content_hash=content_hash,quality_score=score,staging_dir=staging,audio_meta=audio_meta)
            staging=None
            if published:
                learner.record_generation_attempt(cycle_id=cycle_id,level=level,descriptor=d,attempt=attempt,status='published',content_hash=content_hash,semantic_hash=semantic_hash,similarity_max=sim,lesson_id=published.get('id'))
                config.logger.info('[TAOBAI] GENERATED/PUBLISHED id=%s level=%s topic=%r',published.get('id'),level,topic)
                return published
        except tts.TTSExhaustedError as exc:
            config.logger.error('[TAOBAI] TTS pool exhausted topic=%r level=%s attempt=%d; lesson discarded: %s', topic, level, attempt, exc)
            raise
        except Exception as exc:
            config.logger.exception('[TAOBAI] generation failed topic=%r level=%s attempt=%d: %s',topic,level,attempt,exc)
        finally:
            if staging is not None: shutil.rmtree(staging,ignore_errors=True)
    return None

def clean_incomplete_lessons():
    with _CYCLE_LOCK:
        return learner.clean_incomplete_shared_lessons()


def generate_cycle() -> int:


    with _CYCLE_LOCK:
        cycle_id = f"cycle-{int(time.time() * 1000)}-{uuid.uuid4().hex[:8]}"
        created=0
        for level in LEVELS:
            lesson=generate_one(level, cycle_id=cycle_id)
            if not lesson:
                config.logger.warning('[LessonFactory] cycle stopped at level=%s; current lesson was not fully prepared',level)
                break
            created+=1
        config.logger.info('[LessonFactory] cycle complete: created=%d/%d',created,len(LEVELS))
        return created


async def run_scheduler(stop_event: asyncio.Event | None = None) -> None:
    global _SCHEDULER_RUNNING
    startup_delay = max(0, int(config.LESSON_FACTORY_STARTUP_DELAY_SECONDS))
    if startup_delay:
        await asyncio.sleep(startup_delay)
    _SCHEDULER_RUNNING = True
    config.logger.info('[LessonFactory] scheduler started | interval=%s min', learner.get_factory_interval_minutes())
    try:
        while True:
            try:
                await asyncio.to_thread(generate_cycle)
            except asyncio.CancelledError:
                raise
            except Exception:
                config.logger.exception('[LessonFactory] scheduler cycle crashed')


            while True:
                interval = max(5, int(learner.get_factory_interval_minutes())) * 60
                _INTERVAL_CHANGED.clear()
                tasks = [asyncio.create_task(_INTERVAL_CHANGED.wait())]
                if stop_event is not None:
                    tasks.append(asyncio.create_task(stop_event.wait()))
                try:
                    done, pending = await asyncio.wait(
                        tasks, timeout=interval, return_when=asyncio.FIRST_COMPLETED
                    )
                    for task in pending:
                        task.cancel()
                    if pending:
                        await asyncio.gather(*pending, return_exceptions=True)

                    if stop_event is not None and any(
                        task in done and not task.cancelled() and task.result()
                        for task in done
                    ):
                        return
                    if any(task in done and not task.cancelled() and task.result() for task in done):
                        continue
                    break
                except asyncio.CancelledError:
                    for task in tasks:
                        if not task.done():
                            task.cancel()
                    await asyncio.gather(*tasks, return_exceptions=True)
                    raise
    finally:
        _SCHEDULER_RUNNING = False
        config.logger.info('[LessonFactory] scheduler stopped')
