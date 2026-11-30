from __future__ import annotations

from typing import Any

AUDIO_SCRIPT_VERSION = 2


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
    data["audio_script_version"] = AUDIO_SCRIPT_VERSION
    return lines


def audio_text(data: dict[str, Any]) -> str:
    return "\n\n".join(line["text"] for line in build_audio_script(data))


def is_synchronized(data: dict[str, Any]) -> bool:
    return (
        data.get("audio_script_version") == AUDIO_SCRIPT_VERSION
        and bool(build_audio_script(data))
    )
