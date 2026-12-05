"""Discover Gemini Live model IDs using Gemini + Google Search, then verify with Models API.

Google Search is used only for discovery. A candidate is never selected until
Google's Models API confirms that the exact ID supports bidiGenerateContent.
"""
from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
from typing import Iterable

import requests

_LOG = logging.getLogger("EnglishBot")
_API_URL = "https://generativelanguage.googleapis.com/v1beta/models"
_CACHE_TTL = max(300, int(os.getenv("GEMINI_LIVE_MODEL_CACHE_TTL", "21600") or 21600))
_HTTP_TIMEOUT = (4, 12)
_CACHE_LOCK = threading.Lock()
_CACHE: dict[str, object] = {"at": 0.0, "ttl": _CACHE_TTL, "models": []}

_MODEL_ID_RE = re.compile(r"\b(gemini-[a-z0-9][a-z0-9._-]{1,119})\b", re.I)
_NON_TUTOR_TOKENS = ("translate", "transcribe", "tts")


def _model_id(model: dict) -> str:
    name = str(model.get("name") or "").strip()
    return name.rsplit("/", 1)[-1]


def _methods(model: dict) -> set[str]:
    methods = model.get("supportedGenerationMethods") or model.get("supported_generation_methods") or []
    return {str(method).replace("-", "").replace("_", "").lower() for method in methods}


def _is_live_audio_model(model: dict) -> bool:
    """Use the API capability, not a guessed naming convention, as truth."""
    model_id = _model_id(model).lower()
    if not model_id.startswith("gemini-"):
        return False
    if any(token in model_id for token in _NON_TUTOR_TOKENS):
        return False
    return bool(_methods(model) & {"bidigeneratecontent"})


def _version_key(model_id: str) -> tuple:
    match = re.search(r"gemini-(\d+)(?:\.(\d+))?", model_id.lower())
    major = int(match.group(1)) if match else 0
    minor = int(match.group(2) or 0) if match else 0
    is_preview = "preview" in model_id.lower()
    return major, minor, not is_preview, model_id.lower()


def _catalog_for_key(api_key: str) -> tuple[dict[str, dict], bool]:
    """Fetch every page of Models.list. Returns (models_by_id, request_succeeded)."""
    found: dict[str, dict] = {}
    page_token = None
    succeeded = False
    for _ in range(20):
        params = {"key": api_key, "pageSize": 100}
        if page_token:
            params["pageToken"] = page_token
        try:
            response = requests.get(_API_URL, params=params, timeout=_HTTP_TIMEOUT)
            if response.status_code != 200:
                _LOG.warning("[Gemini-Live-Discovery] Models list failed status=%s", response.status_code)
                break
            payload = response.json()
            succeeded = True
        except Exception as exc:
            _LOG.warning("[Gemini-Live-Discovery] Models list error: %s", type(exc).__name__)
            break
        for model in payload.get("models") or []:
            if isinstance(model, dict):
                model_id = _model_id(model)
                if model_id:
                    found[model_id] = model
        page_token = payload.get("nextPageToken")
        if not page_token:
            break
    return found, succeeded


def _search_with_gemini(api_key: str, search_model_id: str) -> list[str]:
    """Ask a Gemini model to use the official Google Search tool via Interactions API."""
    url = "https://generativelanguage.googleapis.com/v1beta/interactions"
    prompt = (
        "Use Google Search now. Find the newest officially announced Google Gemini "
        "model IDs that support the Gemini Live API for real-time, bidirectional "
        "audio conversation (BidiGenerateContent). Search official Google AI for "
        "Developers and Google Cloud documentation first. Exclude translation, "
        "transcription, speech-to-text and text-to-speech-only models. Do not infer "
        "IDs from product names and do not invent IDs. Return only a JSON object "
        '{"candidate_model_ids":["exact-model-id", ...]}. '
        "Include exact API model IDs only when supported by official sources."
    )
    try:
        response = requests.post(
            url,
            headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
            json={
                "model": search_model_id,
                "input": prompt,
                "tools": [{"type": "google_search"}],
            },
            timeout=(5, 30),
        )
        if response.status_code != 200:
            _LOG.warning(
                "[Gemini-Live-Search] Interactions search failed model=%s status=%s",
                search_model_id, response.status_code,
            )
            return []
        payload = response.json()
        text_parts: list[str] = []
        # Current Interactions API returns model text in model_output steps.
        for step in payload.get("steps") or []:
            if not isinstance(step, dict) or step.get("type") != "model_output":
                continue
            for block in step.get("content") or []:
                if isinstance(block, dict) and block.get("type") == "text":
                    text_parts.append(str(block.get("text") or ""))
        if not text_parts and payload.get("output_text"):
            text_parts.append(str(payload.get("output_text")))
        answer = "\n".join(text_parts)
        ids: list[str] = []
        try:
            cleaned = answer.strip()
            cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", cleaned, flags=re.I)
            parsed = json.loads(cleaned)
            values = parsed.get("candidate_model_ids", []) if isinstance(parsed, dict) else []
            if isinstance(values, list):
                ids.extend(str(value).strip() for value in values)
        except Exception:
            pass
        ids.extend(_MODEL_ID_RE.findall(answer))
        return list(dict.fromkeys(
            value.rsplit("/", 1)[-1].strip().lower()
            for value in ids
            if re.fullmatch(r"gemini-[a-z0-9][a-z0-9._-]{1,119}", value.rsplit("/", 1)[-1].strip(), re.I)
        ))
    except Exception as exc:
        _LOG.warning("[Gemini-Live-Search] Interactions request error: %s", type(exc).__name__)
        return []


def _verify_model(api_key: str, model_id: str) -> dict | None:
    """Fetch one exact model resource and require the Live bidi method."""
    if not re.fullmatch(r"gemini-[a-z0-9][a-z0-9._-]{1,119}", model_id, re.I):
        return None
    try:
        response = requests.get(
            f"{_API_URL}/{model_id}",
            params={"key": api_key},
            timeout=_HTTP_TIMEOUT,
        )
        if response.status_code != 200:
            return None
        model = response.json()
        if isinstance(model, dict) and _is_live_audio_model(model):
            return model
    except Exception as exc:
        _LOG.debug("[Gemini-Live-Discovery] Model verification failed id=%s error=%s", model_id, type(exc).__name__)
    return None


def discover_live_models(
    api_keys: Iterable[str] = (),
    *,
    extra_candidates: Iterable[str] = (),
    force_refresh: bool = False,
) -> list[str]:
    """API cũ, nay gọi sang bộ chọn model chung (system.model_registry): Models API là nguồn sự thật,
    Google Search tối đa 1 lần/24 giờ cho mọi loại, ID gợi ý phải qua models.get. Chỉ trả model ĐÃ XÁC MINH
    có bidiGenerateContent (không bao giờ trả danh sách dự phòng chưa xác minh). Registry lỗi → cách cũ bên dưới.

    `extra_candidates` are untrusted hints from the browser and are accepted
    only after an exact Models API detail lookup confirms bidiGenerateContent.
    """
    try:
        return _discover_via_registry(api_keys, extra_candidates=extra_candidates, force_refresh=force_refresh)
    except Exception as exc:  # pragma: no cover - registry hỏng: giữ đường cũ
        _LOG.warning("[Gemini-Live-Discovery] model_registry lỗi, dùng cách cũ: %s", exc)
    return _discover_legacy(api_keys, extra_candidates=extra_candidates, force_refresh=force_refresh)


def _discover_via_registry(api_keys: Iterable[str] = (), *, extra_candidates: Iterable[str] = (), force_refresh: bool = False) -> list[str]:
    from system import model_registry as reg
    keys = list(dict.fromkeys(str(key).strip() for key in api_keys if str(key).strip()))
    if not keys:
        return []
    if force_refresh or reg.needs_refresh():
        reg.refresh(keys, force=force_refresh)
    if reg.candidates("live")[1] not in ("network", "cache"):
        return []
    models = reg.pick("live", "newest")
    hints = [str(item or "").strip().removeprefix("models/").lower() for item in extra_candidates]
    added = False
    for model_id in dict.fromkeys(h for h in hints if h):
        if model_id in models or reg.is_unavailable(model_id):
            continue
        for key in keys:
            model = reg.verify(key, model_id)
            if model and _is_live_audio_model(model):
                with reg._LOCK:
                    reg._STATE["catalog"][model_id] = reg.model_info(model)
                added = True
                break
    if added:
        reg.save_cache()
        models = reg.pick("live", "newest")   # gợi ý không bao giờ vượt model mới hơn đã xác minh
    return [m for m in models if not any(tok in m.lower() for tok in _NON_TUTOR_TOKENS)]


def _discover_legacy(
    api_keys: Iterable[str] = (),
    *,
    extra_candidates: Iterable[str] = (),
    force_refresh: bool = False,
) -> list[str]:
    now = time.time()
    with _CACHE_LOCK:
        if not force_refresh and _CACHE["models"] and now - float(_CACHE["at"]) < float(_CACHE.get("ttl", _CACHE_TTL)):
            return list(_CACHE["models"])

    keys = list(dict.fromkeys(str(key).strip() for key in api_keys if str(key).strip()))
    if not keys:
        return []

    verified_by_id: dict[str, dict] = {}
    working_keys: list[tuple[str, dict[str, dict]]] = []
    for key in keys:
        catalog, ok = _catalog_for_key(key)
        if ok:
            working_keys.append((key, catalog))
            for model_id, model in catalog.items():
                if _is_live_audio_model(model):
                    verified_by_id[model_id] = model

    # Gemini Search discovery: use the newest catalogued text-generation model
    # first; the search model itself is selected dynamically from Google's catalog.
    search_order: list[str] = []
    for key, catalog in working_keys:
        text_models = [
            model_id for model_id, model in catalog.items()
            if "generatecontent" in _methods(model)
        ]
        # Pick the newest available text-capable Gemini model, not a stale
        # hard-coded search-model name from the app configuration.
        ordered = sorted(text_models, key=_version_key, reverse=True)
        for model_id in ordered[:5]:
            if model_id not in search_order:
                search_order.append(model_id)
        # Search once per discovery refresh; first key with a usable model wins.
        if search_order:
            search_key = key
            break
    else:
        search_key = ""

    search_ids: list[str] = []
    if search_key:
        for search_model_id in search_order:
            search_ids = _search_with_gemini(search_key, search_model_id)
            if search_ids:
                _LOG.info(
                    "[Gemini-Live-Search] Gemini model=%s discovered candidate IDs=%s",
                    search_model_id, search_ids[:10],
                )
                break

    # Search may discover an ID absent from Models.list; verify it directly.
    for candidate in search_ids:
        if candidate in verified_by_id:
            continue
        for key in keys:
            model = _verify_model(key, candidate)
            if model:
                verified_by_id[candidate] = model
                break

    # Configured/client-provided IDs are hints only. Never trust naming patterns
    # or client assertions: require an exact authenticated Models API lookup.
    configured_candidates = [
        item.strip().removeprefix("models/").lower()
        for item in os.getenv("GEMINI_LIVE_MODELS", "").split(",")
        if item.strip()
    ]
    configured_single = os.getenv("LIVE_TEACHER_MODEL", "").strip().removeprefix("models/")
    if configured_single:
        configured_candidates.insert(0, configured_single)
    candidate_hints = list(dict.fromkeys(
        [str(item or "").strip().removeprefix("models/").lower() for item in extra_candidates]
        + configured_candidates
    ))
    for model_id in candidate_hints:
        if not model_id or model_id in verified_by_id:
            continue
        for key in keys:
            model = _verify_model(key, model_id)
            if model:
                verified_by_id[model_id] = model
                break

    # Search order is the primary ranking signal; verified catalogue models
    # are appended by numeric version as a safe fallback.
    ranked_search = [model_id for model_id in search_ids if model_id in verified_by_id]
    remaining = sorted(
        [model_id for model_id in verified_by_id if model_id not in ranked_search],
        key=_version_key, reverse=True,
    )
    # Manual/client hints are never allowed to outrank a newer verified model.
    models = list(dict.fromkeys(ranked_search + remaining))

    if models:
        _LOG.info("[Gemini-Live-Discovery] Verified Live model priority=%s", models[:10])
        with _CACHE_LOCK:
            _CACHE.update(at=now, ttl=(_CACHE_TTL if ranked_search else min(_CACHE_TTL, 900)), models=models)
    elif not force_refresh:
        # Do not cache discovery failures; the next attempt may recover.
        _LOG.warning("[Gemini-Live-Discovery] No verified bidiGenerateContent model found")
    return models
