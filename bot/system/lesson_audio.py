from __future__ import annotations

import re
from typing import Any

# v3: script MỘT file audio (hướng dẫn tiếng Việt + hội thoại tiếng Anh), cùng thứ tự/định dạng với
#     buildLessonAudioScript trong bot/webapp/vip_lesson_core.js (ID đoạn khớp với LessonView).
# v2: script cũ chỉ gồm hội thoại tiếng Anh (lesson_en.mp3). Các hàm v2 bên dưới giữ nguyên hành vi.
AUDIO_SCRIPT_VERSION = 3
LEGACY_AUDIO_SCRIPT_VERSION = 2
AUDIO_TIMELINE_VERSION = 2          # trùng AUDIO_TIMELINE_VERSION của vip_lesson_core.js
SINGLE_TTS_MAX_CHARS = 9000         # trùng SINGLE_AUDIO_DEFAULTS.single_tts_max_chars (không tự chia nhỏ)
CHARS_PER_SECOND = 14


def _text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def build_audio_script(data: dict[str, Any]) -> list[dict[str, str]]:
    source = data.get("audio_script")
    if isinstance(source, list):
        lines = []
        for item in source:
            if not isinstance(item, dict):
                continue
            text = _text(item.get("text"))
            if not text:
                continue
            lines.append({
                "speaker": _text(item.get("speaker")) or "Speaker",
                "text": text,
            })
        if lines:
            return lines

    source = data.get("dialogue")
    lines = []
    if isinstance(source, list):
        for item in source:
            if not isinstance(item, dict):
                continue
            text = _text(item.get("text"))
            if not text:
                continue
            lines.append({
                "speaker": _text(item.get("speaker")) or "Speaker",
                "text": text,
            })
    if lines:
        return lines


    for situation in data.get("situations") or []:
        if not isinstance(situation, dict):
            continue
        for item in situation.get("dialogue") or []:
            if not isinstance(item, dict):
                continue
            text = _text(item.get("text"))
            if text:
                lines.append({
                    "speaker": _text(item.get("speaker")) or "Speaker",
                    "text": text,
                })
    return lines


def attach_audio_script(data: dict[str, Any]) -> list[dict[str, str]]:
    lines = build_audio_script({"dialogue": data.get("dialogue")})
    data["audio_script"] = lines
    data["audio_script_version"] = LEGACY_AUDIO_SCRIPT_VERSION
    return lines


def audio_text(data: dict[str, Any]) -> str:
    return "\n\n".join(line["text"] for line in build_audio_script(data))


def is_synchronized(data: dict[str, Any]) -> bool:
    return (
        data.get("audio_script_version") == LEGACY_AUDIO_SCRIPT_VERSION
        and bool(build_audio_script(data))
    )


# ---------------------------------------------------------------- v3: một file audio chung
def _gs(value: Any) -> str:
    """Giống gs() của vip_lesson_core.js: gộp mọi khoảng trắng thành một dấu cách, cắt hai đầu."""
    if value is None:
        return ""
    return " ".join(str(value).split())


_DOT_END = re.compile(r'[.!?…:]["”\')]?$')


def _gdot(value: Any) -> str:
    """Giống gDot() của JS: thêm dấu chấm nếu câu chưa kết thúc bằng dấu câu."""
    t = _gs(value)
    return t + "." if t and not _DOT_END.search(t) else t


def lesson_dialogue_scenes(data: dict[str, Any]) -> list[dict[str, Any]]:
    """Giống lessonDialogueScenes() của JS: situations[].dialogue[] nếu có ít nhất một câu, nếu không thì dialogue[] gốc."""
    data = data if isinstance(data, dict) else {}
    sits = data.get("situations") if isinstance(data.get("situations"), list) else []
    scenes: list[dict[str, Any]] = []
    total = 0
    for i, st in enumerate(sits):
        if not isinstance(st, dict):
            continue
        turns = []
        for j, t in enumerate(st.get("dialogue") if isinstance(st.get("dialogue"), list) else []):
            if isinstance(t, dict) and _gs(t.get("text")):
                turns.append({"speaker": _gs(t.get("speaker")), "text": _gs(t.get("text")), "line_index": j})
        total += len(turns)
        scenes.append({"situation_index": i, "context_vi": _gs(st.get("context_vi")), "context_en": _gs(st.get("context_en")),
                       "turns": turns, "source": "situations"})
    if not total and isinstance(data.get("dialogue"), list):
        turns = []
        for j, t in enumerate(data["dialogue"]):
            if isinstance(t, dict) and _gs(t.get("text")):
                turns.append({"speaker": _gs(t.get("speaker")), "text": _gs(t.get("text")), "line_index": j})
        scenes = [{"situation_index": 0, "context_vi": "", "context_en": "", "turns": turns, "source": "dialogue"}] if turns else []
    return scenes


def study_guide(data: dict[str, Any]) -> dict[str, Any] | None:
    """Phần 'ai' của lessonGuide() trong JS: study_guide_vi có hook/speaking_coach/steps."""
    ai = data.get("study_guide_vi") if isinstance(data, dict) else None
    if not isinstance(ai, dict):
        return None
    steps = []
    for x in ai.get("steps") if isinstance(ai.get("steps"), list) else []:
        st = {"title": _gs(x.get("title")), "action": _gs(x.get("action"))} if isinstance(x, dict) else {"title": "", "action": _gs(x)}
        if st["title"] or st["action"]:
            steps.append(st)
    if not (_gs(ai.get("hook")) or _gs(ai.get("speaking_coach")) or steps):
        return None
    return {"hook": _gs(ai.get("hook")), "steps": steps, "coach": _gs(ai.get("speaking_coach")), "challenge": _gs(ai.get("challenge"))}


def ensure_study_guide(data: dict[str, Any], student: dict[str, Any] | None = None) -> dict[str, Any]:
    """Bài chưa có study_guide_vi: ghi lời hướng dẫn của voice_coach vào bài, để trang bài học hiển thị
    đúng lời mà audio đọc (LessonView dựng phần hướng dẫn từ study_guide_vi)."""
    guide = study_guide(data)
    if guide:
        return guide
    from system import voice_coach
    parts = voice_coach.lesson_guide_parts(data, student or {})
    data["study_guide_vi"] = {
        "approach": "Hướng dẫn của gia sư",
        "hook": _gs(parts.get("hook")),
        "steps": [],
        "speaking_coach": _gs(parts.get("coach")),
        "challenge": _gs(parts.get("challenge")),
    }
    return study_guide(data) or {"hook": "", "steps": [], "coach": "", "challenge": ""}


def build_main_script(data: dict[str, Any]) -> dict[str, Any]:
    """Script một file audio, cùng thứ tự/ID/định dạng với buildLessonAudioScript() của vip_lesson_core.js:
    giới thiệu Việt → hướng dẫn (hook, các bước, lời khuyên nói, thử thách) → từng tình huống (bối cảnh + hội thoại Anh).
    Chỉ đọc nội dung thật; các đoạn nối bằng '\n\n'."""
    data = data if isinstance(data, dict) else {}
    segs: list[dict[str, Any]] = []

    def add(seg: dict[str, Any]) -> None:
        seg["text"] = _gdot(seg["text"])
        if not _gs(seg["text"]):
            return
        seg["sequence"] = len(segs) + 1
        segs.append(seg)

    if _gs(data.get("introduction_vi")):
        add({"id": "guide-intro", "type": "guide_intro", "language": "vi-VN", "section_id": "guide", "speaker": "Teacher",
             "text": _gs(data.get("introduction_vi")), "source_path": "introduction_vi"})
    g = study_guide(data)
    if g:
        src = "study_guide_vi"
        if g["hook"]:
            add({"id": "guide-hook", "type": "guide_hook", "language": "vi-VN", "section_id": "guide", "speaker": "Teacher",
                 "text": g["hook"], "source_path": src + ".hook"})
        for i, st in enumerate(g["steps"]):
            add({"id": f"guide-step-{i + 1}", "type": "guide_step", "language": "vi-VN", "section_id": "guide", "speaker": "Teacher",
                 "step_index": i, "text": f"Bước {i + 1}" + (f", {st['title']}" if st["title"] else "") + ": " + _gdot(st["action"]),
                 "source_path": f"{src}.steps[{i}]"})
        if g["coach"]:
            add({"id": "guide-coach", "type": "guide_coach", "language": "vi-VN", "section_id": "guide", "speaker": "Teacher",
                 "text": g["coach"], "source_path": src + ".speaking_coach"})
        if g["challenge"]:
            add({"id": "guide-challenge", "type": "guide_challenge", "language": "vi-VN", "section_id": "guide", "speaker": "Teacher",
                 "text": "Thử thách cuối bài: " + _gdot(g["challenge"]), "source_path": src + ".challenge"})
    for sc in lesson_dialogue_scenes(data):
        si = sc["situation_index"]
        section = "dialogue" if sc["source"] == "dialogue" else f"situation-{si + 1}"
        if sc["source"] == "situations" and (sc["context_vi"] or sc["context_en"]):
            key = "context_vi" if sc["context_vi"] else "context_en"
            add({"id": f"ctx-s{si + 1}", "type": "dialogue_context", "language": "vi-VN" if sc["context_vi"] else "en-US",
                 "section_id": section, "speaker": "Narrator", "situation_index": si,
                 "text": sc[key], "source_path": f"situations[{si}].{key}"})
        for t in sc["turns"]:
            li = t["line_index"]
            add({"id": f"dlg-root-l{li + 1}" if sc["source"] == "dialogue" else f"dlg-s{si + 1}-l{li + 1}",
                 "type": "dialogue_line", "language": "en-US", "section_id": section, "speaker": t["speaker"],
                 "situation_index": si, "line_index": li, "text": t["text"],
                 "source_path": f"dialogue[{li}]" if sc["source"] == "dialogue" else f"situations[{si}].dialogue[{li}]"})
    tts_text = "\n\n".join(x["text"] for x in segs)
    return {"version": AUDIO_SCRIPT_VERSION, "audio_script_version": AUDIO_SCRIPT_VERSION, "segments": segs,
            "ttsText": tts_text, "charCount": len(tts_text),
            "expectedDurationHint": round(len(tts_text) / CHARS_PER_SECOND * 1000)}


def prepare_main_script(data: dict[str, Any], student: dict[str, Any] | None = None) -> dict[str, Any]:
    ensure_study_guide(data, student)
    return build_main_script(data)


def preflight_main_script(script: dict[str, Any], max_chars: int = SINGLE_TTS_MAX_CHARS) -> str:
    """'' nếu gửi được trong MỘT request TTS; ngược lại là lý do (không tự chia nhỏ)."""
    if not script or not script.get("segments") or not _gs(script.get("ttsText")):
        return "Bài học không có lời hướng dẫn hay hội thoại để đọc."
    if int(script.get("charCount") or 0) > max_chars:
        return f"Bài học quá dài để tạo trong một lần đọc ({script.get('charCount')} ký tự, tối đa {max_chars})."
    return ""


def pending_timeline(script: dict[str, Any], duration_ms: int = 0) -> dict[str, Any]:
    """Timeline 'chờ căn': WebApp sẽ gọi Transcribe + alignLessonTimeline (vip_lesson_core.js) rồi lưu lại qua
    POST /api/lesson/<id>/timeline. Giữ script_segments = đúng các đoạn đã gửi TTS để căn cho khớp."""
    return {"audio_timeline_version": AUDIO_TIMELINE_VERSION, "audio_script_version": AUDIO_SCRIPT_VERSION,
            "transcribe_status": "pending", "alignment_status": "pending", "audio_duration_ms": int(duration_ms or 0),
            "segments": [], "summary": None,
            "script_segments": [{k: v for k, v in seg.items()} for seg in (script or {}).get("segments") or []]}
