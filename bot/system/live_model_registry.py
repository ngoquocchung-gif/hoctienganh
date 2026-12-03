"""Discover and rank Gemini Live API models available to configured API keys.

The registry deliberately uses Google's Models list instead of hard-coding a
future model ID. Only model names that identify a Live audio model are eligible.
"""
from __future__ import annotations

import logging
import os
import re
import threading
import time
from typing import Iterable

import requests

_LOG = logging.getLogger("EnglishBot")
_API_URL = "https://generativelanguage.googleapis.com/v1beta/models"
_CACHE_TTL = max(60, int(os.getenv("GEMINI_LIVE_MODEL_CACHE_TTL", "900") or 900))
_CACHE_LOCK = threading.Lock()
_CACHE: dict[str, object] = {"at": 0.0, "models": []}

# Known compatible fallbacks are used only when discovery is unavailable or
# does not return any Live models for the configured credentials.
_KNOWN_FALLBACKS = (
    "gemini-3.8-live",
    "gemini-2.5-flash-native-audio-preview-12-2025",
)


def _model_id(model: dict) -> str:
    name = str(model.get("name") or "").strip()
    return name.rsplit("/", 1)[-1]


def _is_live_audio_model(model: dict) -> bool:
    model_id = _model_id(model).lower()
    if not model_id.startswith("gemini-") or "live" not in model_id:
        return False
    # Keep speech translation/transcription out of the conversational tutor.
    if any(token in model_id for token in ("translate", "transcribe", "tts")):
        return False
    methods = model.get("supportedGenerationMethods") or model.get("supported_generation_methods") or []
    if methods and not any(str(method).lower() in {"bidigeneratecontent", "bidi_generate_content"} for method in methods):
        # Some model catalog responses omit this field for preview models. If
        # present, however, it must explicitly advertise the Live method.
        return False
    return True


def _version_key(model_id: str) -> tuple:
    # Compare major/minor versions numerically, then prefer stable names over
    # dated/older preview variants only when their version is equal.
    match = re.search(r"gemini-(\d+)(?:\.(\d+))?", model_id.lower())
    major = int(match.group(1)) if match else 0
    minor = int(match.group(2) or 0) if match else 0
    is_extended = "extended-thinking" in model_id.lower()
    is_preview = "preview" in model_id.lower()
    return major, minor, not is_extended, not is_preview, model_id


def discover_live_models(api_keys: Iterable[str] = (), *, extra_candidates: Iterable[str] = (), force_refresh: bool = False) -> list[str]:
    """Return accessible Live audio model IDs, newest first.

    Models.list is queried using server-side keys. Results are cached briefly;
    API keys are never stored in the cache or returned to the browser.
    """
    now = time.time()
    extra_candidates = list(extra_candidates)
    with _CACHE_LOCK:
        if not force_refresh and _CACHE["models"] and now - float(_CACHE["at"]) < _CACHE_TTL:
            cached = list(_CACHE["models"])
            if not extra_candidates:
                return cached
            valid_extra = []
            for candidate in extra_candidates:
                model_id = str(candidate or "").strip().removeprefix("models/")
                if (re.fullmatch(r"gemini-\d+(?:\.\d+)?-[a-z0-9-]*live[a-z0-9-]*", model_id, re.I)
                        and not any(token in model_id.lower() for token in ("translate", "transcribe", "tts", "extended-thinking"))):
                    valid_extra.append(model_id)
            return sorted(set(cached + valid_extra), key=_version_key, reverse=True)

    keys = list(dict.fromkeys(str(key).strip() for key in api_keys if str(key).strip()))
    found: set[str] = set()
    for key in keys:
        page_token = None
        for _ in range(10):
            params = {"key": key, "pageSize": 100}
            if page_token:
                params["pageToken"] = page_token
            try:
                response = requests.get(_API_URL, params=params, timeout=(4, 10))
                if response.status_code != 200:
                    _LOG.warning("[Gemini-Live-Discovery] Models list failed status=%s", response.status_code)
                    break
                payload = response.json()
            except Exception as exc:
                _LOG.warning("[Gemini-Live-Discovery] Models list error: %s", type(exc).__name__)
                break
            for model in payload.get("models") or []:
                if isinstance(model, dict) and _is_live_audio_model(model):
                    model_id = _model_id(model)
                    if model_id:
                        found.add(model_id)
            page_token = payload.get("nextPageToken")
            if not page_token:
                break

    client_candidates = []
    for candidate in extra_candidates:
        model_id = str(candidate or "").strip().removeprefix("models/")
        if (re.fullmatch(r"gemini-\d+(?:\.\d+)?-[a-z0-9-]*live[a-z0-9-]*", model_id, re.I)
                and not any(token in model_id.lower() for token in ("translate", "transcribe", "tts", "extended-thinking"))):
            client_candidates.append(model_id)

    # Merge the browser key's catalog with server-key discovery. A browser
    # key may have Live access even when the bot's server key does not.
    models = sorted(found.union(client_candidates), key=_version_key, reverse=True)

    # A manually configured model remains a fallback, not a pin: automatic
    # discovery always gets first choice so new releases are picked up.
    configured = os.getenv("LIVE_TEACHER_MODEL", "").strip().removeprefix("models/")
    env_models = [
        item.strip().removeprefix("models/")
        for item in os.getenv("GEMINI_LIVE_MODELS", "").split(",")
        if item.strip()
    ]
    # Extended-thinking variants have different tool scheduling semantics;
    # they are deliberately opt-in rather than automatic fallbacks.
    fallbacks = ([configured] if configured else []) + env_models + list(_KNOWN_FALLBACKS)
    fallbacks = [m for m in fallbacks if "extended-thinking" not in m.lower()]
    models = list(dict.fromkeys(models + fallbacks))
    # Cache only server-discovered/global fallback models. Browser-key-specific
    # candidates must not leak into another user's model preference list.
    cache_models = list(dict.fromkeys(sorted(found, key=_version_key, reverse=True) + fallbacks))
    with _CACHE_LOCK:
        _CACHE.update(at=now, models=cache_models)
    return list(models)
