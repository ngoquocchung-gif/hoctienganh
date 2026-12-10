from __future__ import annotations

import re
from typing import Any

from system import i18n

AUDIO_SCRIPT_VERSION = 3
LEGACY_AUDIO_SCRIPT_VERSION = 2
AUDIO_TIMELINE_VERSION = 2
SINGLE_TTS_MAX_CHARS = 9000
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


def _gs(value: Any) -> str:
    if value is None:
        return ""
    return " ".join(str(value).split())


_DOT_END = re.compile(r'[.!?…:。！？：।؟]["”\')」』]?$')


def _gdot(value: Any) -> str:
    t = _gs(value)
    return t + "." if t and not _DOT_END.search(t) else t


def narration(data: dict[str, Any]) -> dict[str, str]:
    code = _gs(data.get("support_lang")) or "vi"
    info = i18n.info(code) or {}
    spoken = info.get("spoken") or i18n.info("en")["spoken"]
    return {"code": code, "voice": info.get("voice") or code, "step": spoken["step"], "challenge": spoken["challenge"]}


MALE_VOICES = ("Puck", "Charon", "Orus", "Fenrir", "Iapetus", "Algieba")
FEMALE_VOICES = ("Kore", "Aoede", "Leda", "Achernar", "Zephyr", "Despina")
SPEAKER_TAGS = ("S1", "S2")
DIRECTOR_NOTE = ("TTS the following conversation between S1 and S2. Perform it like two real people talking in real life, not like reading a text: "
                 "natural rhythm, real feelings, reactions, small hesitations and pauses. Act out the feeling given in [square brackets] "
                 "before a line and never read the bracketed words aloud. The teacher's explanations and scene descriptions stay warm, calm and clear.")
NARRATOR_SPEAKERS = ("teacher", "narrator")
FEMALE_NAME_WORDS = "mrs|ms|miss|madam|ma'am|lady|woman|girl|mother|mom|mum|wife|sister|daughter|aunt|grandma|grandmother|queen|princess|waitress|actress|hostess|stewardess|businesswoman|saleswoman|policewoman|anna|emma|lisa|sarah|mary|linda|lucy|kate|katie|amy|sophie|sophia|sofia|olivia|emily|jessica|jennifer|laura|julia|julie|nina|mia|lily|rose|grace|chloe|hannah|alice|helen|maria|anne|jane|susan|rachel|rebecca|claire|ella|zoe|eva|sara|nancy|karen|amanda|megan|natalie|victoria|isabella|charlotte|amelia|ava|abigail|elizabeth|jenny|tina|diana|fiona|lucia|elena|anya|olga|fatima|aisha|priya|ananya|yuki|sakura|aiko|hana|mei|lan|mai|hoa|hương|huong|thảo|thao|ngọc|ngoc|trang|thu|thúy|thuy|phương|phuong|vy|nhung|hằng|quỳnh|quynh|uyên|uyen|yến|hạnh|hanh|nga|loan|trinh|my|nhi|tuyết|tuyet|ánh|oanh"
MALE_NAME_WORDS = "mr|sir|man|boy|father|dad|husband|brother|son|uncle|grandpa|grandfather|king|prince|waiter|actor|host|steward|businessman|salesman|policeman|john|tom|david|james|michael|peter|paul|mark|mike|ben|jack|daniel|robert|william|richard|kevin|brian|jason|ryan|eric|adam|leo|max|harry|oliver|noah|liam|lucas|ethan|henry|george|nick|steve|tony|frank|luke|matthew|andrew|joseph|thomas|charles|edward|jake|joe|bob|bill|dan|ian|owen|kyle|carlos|juan|pedro|luis|diego|marco|paolo|hans|ivan|sergei|omar|ali|ahmed|raj|arjun|rahul|ken|kenji|hiro|takeshi|nam|minh|hùng|hung|tuấn|tuan|dũng|quang|huy|khoa|hoàng|hoang|phong|thắng|thang|đức|duc|việt|viet|trung|tùng|tung|sơn|cường|cuong|hiếu|hieu|đạt|dat|kiên|kien|toàn|toan|vinh|lâm|lam"
UNISEX_NAMES = ("Alex", "Sam", "Chris", "Taylor", "Jordan", "Kim", "Pat", "Robin", "Jamie", "Casey", "Linh", "Hà", "Dung", "Khánh", "An", "Thanh", "Bảo")
_FEMALE_HINT = re.compile(r"\b(" + FEMALE_NAME_WORDS + r")\b", re.I)
_MALE_HINT = re.compile(r"\b(" + MALE_NAME_WORDS + r")\b", re.I)


_CUE_JUNK = re.compile(r"[^\w\s,'-]|_|\d")


def cue_text(value: Any) -> str:
    t = " ".join(_CUE_JUNK.sub(" ", _gs(value)).split()).strip(" ,-'").lower()
    return t[:48].rsplit(" ", 1)[0] if len(t) > 48 else t


def line_cue(turn: Any) -> str:
    if not isinstance(turn, dict):
        return ""
    e, d = cue_text(turn.get("emotion")), cue_text(turn.get("delivery"))
    if not e or e in d:
        return d
    if not d or d in e:
        return e
    return f"{e}, {d}"


def norm_gender(value: Any) -> str:
    v = _gs(value).lower()
    if v[:1] in ("f", "w") or v in ("nữ", "nu", "girl"):
        return "female"
    if v[:1] == "m" or v in ("nam", "boy"):
        return "male"
    return ""


def guess_gender(name: Any) -> str:
    n = _gs(name)
    if not n:
        return ""
    f = _FEMALE_HINT.search(n)
    m = _MALE_HINT.search(n)
    if f and not m:
        return "female"
    if m and not f:
        return "male"
    if f and m:
        return "female" if f.start() < m.start() else "male"
    return ""


def _is_narrator(name: Any) -> bool:
    return _gs(name).lower() in NARRATOR_SPEAKERS


def _declared_genders(data: dict[str, Any]) -> dict[str, str]:
    out: dict[str, str] = {}

    def take(name: Any, gender: Any) -> None:
        key, g = _gs(name).lower(), norm_gender(gender)
        if key and g and key not in out:
            out[key] = g

    for holder in (data.get("characters"), data.get("speakers")):
        for c in holder if isinstance(holder, list) else []:
            if isinstance(c, dict):
                take(c.get("name") or c.get("speaker"), c.get("gender"))
    for st in data.get("situations") if isinstance(data.get("situations"), list) else []:
        if not isinstance(st, dict):
            continue
        for c in st.get("speakers") if isinstance(st.get("speakers"), list) else []:
            if isinstance(c, dict):
                take(c.get("name") or c.get("speaker"), c.get("gender"))
        for t in st.get("dialogue") if isinstance(st.get("dialogue"), list) else []:
            if isinstance(t, dict):
                take(t.get("speaker"), t.get("gender"))
    for t in data.get("dialogue") if isinstance(data.get("dialogue"), list) else []:
        if isinstance(t, dict):
            take(t.get("speaker"), t.get("gender"))
    return out


def _turn_lists(data: dict[str, Any]) -> list[list[dict[str, Any]]]:
    groups = []
    for st in data.get("situations") if isinstance(data.get("situations"), list) else []:
        if isinstance(st, dict) and isinstance(st.get("dialogue"), list):
            groups.append([t for t in st["dialogue"] if isinstance(t, dict)])
    if isinstance(data.get("dialogue"), list):
        groups.append([t for t in data["dialogue"] if isinstance(t, dict)])
    return groups


def speaker_genders(data: dict[str, Any]) -> dict[str, str]:
    data = data if isinstance(data, dict) else {}
    known = _declared_genders(data)
    out: dict[str, str] = {}
    for turns in _turn_lists(data):
        order: list[str] = []
        for t in turns:
            name = _gs(t.get("speaker"))
            if name and not _is_narrator(name) and name not in order:
                order.append(name)
        for name in order:
            if name in out:
                continue
            out[name] = guess_gender(name) or known.get(name.lower()) or ""
        for name in order:
            if out[name]:
                continue
            others = [out[x] for x in order if x != name and out[x]]
            out[name] = ("female" if others[0] == "male" else "male") if others else ("male" if order.index(name) % 2 == 0 else "female")
    return out


def fill_speaker_genders(data: dict[str, Any]) -> dict[str, str]:
    genders = speaker_genders(data)
    for turns in _turn_lists(data):
        for t in turns:
            g = genders.get(_gs(t.get("speaker")))
            if g:
                t["gender"] = g
    return genders


def _pick(pool: tuple[str, ...], seed: str, avoid: str = "") -> str:
    import hashlib
    choices = [v for v in pool if v != avoid] or list(pool)
    return choices[int(hashlib.sha1(seed.encode("utf-8")).hexdigest(), 16) % len(choices)]


def speaker_cast(script: dict[str, Any], narrator_gender: str = "female", narrator_voice: str = "", seed: str = "") -> dict[str, Any] | None:
    segs = [s for s in (script or {}).get("segments") or [] if isinstance(s, dict)]
    lines = [s for s in segs if s.get("type") == "dialogue_line" and not _is_narrator(s.get("speaker"))]
    names: list[str] = []
    for s in lines:
        n = _gs(s.get("speaker"))
        if n and n not in names:
            names.append(n)
    if len(names) < 2:
        return None
    gender_of = {n: next((norm_gender(s.get("gender")) for s in lines if _gs(s.get("speaker")) == n and norm_gender(s.get("gender"))), "") or guess_gender(n) or ("male" if i % 2 == 0 else "female")
                 for i, n in enumerate(names)}
    present = set(gender_of.values())
    narrator_gender = norm_gender(narrator_gender) or "female"
    seed = seed or "|".join(names)
    if len(present) == 2:
        slot_gender = {"S1": "male", "S2": "female"}
        voice = {"S1": _pick(MALE_VOICES, seed + "|m"), "S2": _pick(FEMALE_VOICES, seed + "|f")}
    else:
        g = present.pop()
        pool = MALE_VOICES if g == "male" else FEMALE_VOICES
        first = _pick(pool, seed + "|1")
        slot_gender = {"S1": g, "S2": g}
        voice = {"S1": first, "S2": _pick(pool, seed + "|2", avoid=first)}
    narrator_tag = next((t for t in SPEAKER_TAGS if slot_gender[t] == narrator_gender), "S1")
    if narrator_voice and slot_gender[narrator_tag] == narrator_gender and narrator_voice not in voice.values():
        voice[narrator_tag] = narrator_voice
    tags: list[str] = []
    scene_map: dict[Any, dict[str, str]] = {}
    for s in segs:
        name = _gs(s.get("speaker"))
        if s.get("type") != "dialogue_line" or _is_narrator(name) or not name:
            tags.append(narrator_tag)
            continue
        key = (s.get("section_id"), s.get("situation_index"))
        m = scene_map.setdefault(key, {})
        if name not in m:
            want = next((t for t in SPEAKER_TAGS if slot_gender[t] == gender_of.get(name)), SPEAKER_TAGS[len(m) % 2])
            used = set(m.values())
            if want in used and len(used) < 2:
                want = next(t for t in SPEAKER_TAGS if t not in used)
            m[name] = want
        tags.append(m[name])
    speakers = [{"speaker": t, "voice": voice[t], "gender": slot_gender[t]} for t in SPEAKER_TAGS]
    body = "\n".join(f"{tag}: " + (f"[{s['cue']}] " if s.get("type") == "dialogue_line" and _gs(s.get("cue")) else "") + s["text"]
                     for tag, s in zip(tags, segs))
    text = DIRECTOR_NOTE + "\n" + body
    return {"speakers": speakers, "tags": tags, "text": text,
            "cast": {n: {"gender": gender_of[n]} for n in names}}


def lesson_dialogue_scenes(data: dict[str, Any]) -> list[dict[str, Any]]:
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
                turns.append({"speaker": _gs(t.get("speaker")), "text": _gs(t.get("text")), "cue": line_cue(t), "line_index": j})
        total += len(turns)
        scenes.append({"situation_index": i, "context_vi": _gs(st.get("context_vi")), "context_en": _gs(st.get("context_en")),
                       "turns": turns, "source": "situations"})
    if not total and isinstance(data.get("dialogue"), list):
        turns = []
        for j, t in enumerate(data["dialogue"]):
            if isinstance(t, dict) and _gs(t.get("text")):
                turns.append({"speaker": _gs(t.get("speaker")), "text": _gs(t.get("text")), "cue": line_cue(t), "line_index": j})
        scenes = [{"situation_index": 0, "context_vi": "", "context_en": "", "turns": turns, "source": "dialogue"}] if turns else []
    return scenes


def study_guide(data: dict[str, Any]) -> dict[str, Any] | None:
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
    guide = study_guide(data)
    if guide:
        return guide
    from system import voice_coach
    parts = voice_coach.lesson_guide_parts(data, student or {})
    data["study_guide_vi"] = {
        "approach": "Hướng dẫn của gia sư" if narration(data)["code"] == "vi" else "",
        "hook": _gs(parts.get("hook")),
        "steps": [],
        "speaking_coach": _gs(parts.get("coach")),
        "challenge": _gs(parts.get("challenge")),
    }
    return study_guide(data) or {"hook": "", "steps": [], "coach": "", "challenge": ""}


def build_main_script(data: dict[str, Any]) -> dict[str, Any]:
    data = data if isinstance(data, dict) else {}
    segs: list[dict[str, Any]] = []
    nar = narration(data)
    genders = speaker_genders(data)

    def add(seg: dict[str, Any]) -> None:
        seg["text"] = _gdot(seg["text"])
        if not _gs(seg["text"]):
            return
        seg["sequence"] = len(segs) + 1
        segs.append(seg)

    if _gs(data.get("introduction_vi")):
        add({"id": "guide-intro", "type": "guide_intro", "language": nar["voice"], "section_id": "guide", "speaker": "Teacher",
             "text": _gs(data.get("introduction_vi")), "source_path": "introduction_vi"})
    g = study_guide(data)
    if g:
        src = "study_guide_vi"
        if g["hook"]:
            add({"id": "guide-hook", "type": "guide_hook", "language": nar["voice"], "section_id": "guide", "speaker": "Teacher",
                 "text": g["hook"], "source_path": src + ".hook"})
        for i, st in enumerate(g["steps"]):
            add({"id": f"guide-step-{i + 1}", "type": "guide_step", "language": nar["voice"], "section_id": "guide", "speaker": "Teacher",
                 "step_index": i, "text": nar["step"].replace("{n}", str(i + 1)) + (f", {st['title']}" if st["title"] else "") + ": " + _gdot(st["action"]),
                 "source_path": f"{src}.steps[{i}]"})
        if g["coach"]:
            add({"id": "guide-coach", "type": "guide_coach", "language": nar["voice"], "section_id": "guide", "speaker": "Teacher",
                 "text": g["coach"], "source_path": src + ".speaking_coach"})
        if g["challenge"]:
            add({"id": "guide-challenge", "type": "guide_challenge", "language": nar["voice"], "section_id": "guide", "speaker": "Teacher",
                 "text": nar["challenge"] + ": " + _gdot(g["challenge"]), "source_path": src + ".challenge"})
    for sc in lesson_dialogue_scenes(data):
        si = sc["situation_index"]
        section = "dialogue" if sc["source"] == "dialogue" else f"situation-{si + 1}"
        if sc["source"] == "situations" and (sc["context_vi"] or sc["context_en"]):
            key = "context_vi" if sc["context_vi"] else "context_en"
            add({"id": f"ctx-s{si + 1}", "type": "dialogue_context", "language": nar["voice"] if sc["context_vi"] else "en-US",
                 "section_id": section, "speaker": "Narrator", "situation_index": si,
                 "text": sc[key], "source_path": f"situations[{si}].{key}"})
        for t in sc["turns"]:
            li = t["line_index"]
            add({"id": f"dlg-root-l{li + 1}" if sc["source"] == "dialogue" else f"dlg-s{si + 1}-l{li + 1}",
                 "type": "dialogue_line", "language": "en-US", "section_id": section, "speaker": t["speaker"], "gender": genders.get(t["speaker"], ""), "cue": t["cue"],
                 "situation_index": si, "line_index": li, "text": t["text"],
                 "source_path": f"dialogue[{li}]" if sc["source"] == "dialogue" else f"situations[{si}].dialogue[{li}]"})
    tts_text = "\n\n".join(x["text"] for x in segs)
    return {"version": AUDIO_SCRIPT_VERSION, "audio_script_version": AUDIO_SCRIPT_VERSION, "segments": segs,
            "ttsText": tts_text, "charCount": len(tts_text),
            "expectedDurationHint": round(len(tts_text) / CHARS_PER_SECOND * 1000)}


def prepare_main_script(data: dict[str, Any], student: dict[str, Any] | None = None) -> dict[str, Any]:
    ensure_study_guide(data, student)
    fill_speaker_genders(data)
    return build_main_script(data)


def preflight_main_script(script: dict[str, Any], max_chars: int = SINGLE_TTS_MAX_CHARS) -> str:
    if not script or not script.get("segments") or not _gs(script.get("ttsText")):
        return i18n.tr("bot.audio.no_script")
    if int(script.get("charCount") or 0) > max_chars:
        return i18n.tr("bot.audio.too_long", chars=script.get("charCount"), max=max_chars)
    return ""


def pending_timeline(script: dict[str, Any], duration_ms: int = 0) -> dict[str, Any]:
    return {"audio_timeline_version": AUDIO_TIMELINE_VERSION, "audio_script_version": AUDIO_SCRIPT_VERSION,
            "transcribe_status": "pending", "alignment_status": "pending", "audio_duration_ms": int(duration_ms or 0),
            "segments": [], "summary": None,
            "script_segments": [{k: v for k, v in seg.items()} for seg in (script or {}).get("segments") or []]}
