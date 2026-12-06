"""Bộ chọn model Gemini tự động cho mọi loại (text, TTS, Live, transcribe, live translate, ảnh, embedding).

Tổng quát hóa cách làm của live_model_registry.py:
* Nguồn sự thật: Models API `GET v1beta/models` (phân trang, không tốn token) với key của người học,
  gộp model mà ít nhất một key thấy. Phân loại theo `supportedGenerationMethods` + tên, không đoán.
* Google Search chỉ để gợi ý: tối đa 1 request văn bản / 24 giờ cho TẤT CẢ các loại; mọi ID gợi ý phải
  được `models.get` xác nhận và qua bộ lọc khả năng mới được thêm.
* Xếp hạng "mới nhất trước"; hồ sơ `lite` ưu tiên dòng lite. Model biến mất / 404 → không khả dụng, tự lùi.
* Bộ nhớ đệm 12 giờ trong SQLite (`app_model_registry`); offline → cache → `bot/models.json` (seeds).
* KHÔNG BAO GIỜ gọi TTS hay sinh nội dung khi dò model (chỉ ListModels/models.get + tối đa 1 Search/ngày).

`pick()` không bao giờ gọi mạng. `refresh()` gọi mạng (chạy ở nền sau khi app ready).
"""
from __future__ import annotations

import datetime as _dt
import json
import logging
import os
import re
import threading
import time
from pathlib import Path

_LOG = logging.getLogger('EnglishBot')
API_URL = 'https://generativelanguage.googleapis.com/v1beta/models'
SEARCH_URL = 'https://generativelanguage.googleapis.com/v1beta/interactions'
CATEGORIES = ('text', 'tts', 'live', 'live_translate', 'transcribe', 'transcribe_live', 'image', 'embedding')
PROFILES = ('newest', 'lite')
CACHE_TTL = max(600, int(os.getenv('GEMINI_MODEL_CACHE_TTL', str(12 * 3600)) or 12 * 3600))
SEARCH_INTERVAL = 24 * 3600
UNAVAILABLE_TTL = 6 * 3600
MAX_KEYS = 5
HTTP_TIMEOUT = (4, 15)
_ID_RE = re.compile(r'^gemini-[a-z0-9][a-z0-9._-]{1,119}$', re.I)

# Từ khóa loại trừ khỏi nhóm text-out
_NON_TEXT = ('tts', 'image', 'live', 'transcribe', 'translate', 'embedding', 'robotics', 'computer-use', 'deep-research',
             'nano-banana', 'aqa', 'imagen', 'veo', 'lyria')
# Biến môi trường cũ: chỉ là gợi ý, phải được Models API xác nhận như Live đang làm
ENV_HINTS = {
    'text': ('GEMINI_TEXT_MODELS', 'GEMINI_TRANSLATION_MODEL'),
    'tts': ('GEMINI_TTS_MODELS',),
    'live': ('LIVE_TEACHER_MODEL', 'GEMINI_LIVE_MODELS'),
    'transcribe': ('GEMINI_TRANSCRIBE_MODEL',),
    'transcribe_live': ('GEMINI_TRANSCRIBE_LIVE_MODEL',),
    'live_translate': ('GEMINI_LIVE_TRANSLATE_MODEL',),
    'image': ('GEMINI_IMAGE_MODELS',),
    'embedding': ('GEMINI_EMBEDDING_MODELS',),
}

_LOCK = threading.RLock()
_CONFIG: dict | None = None
_STATE: dict = {
    'catalog': {},        # id -> info (chỉ model đã được Models API xác nhận)
    'at': 0.0,            # thời điểm lấy catalog thành công gần nhất
    'search_at': 0.0,     # thời điểm gửi request Search gần nhất (kể cả lỗi: không thử lại trong 24 giờ)
    'search_ids': {},     # category -> [id] theo thứ tự Search trả (chỉ dùng làm tín hiệu phụ)
    'source': 'seed',     # seed | cache | network
    'checked_at': 0.0,    # lần thử làm mới gần nhất (kể cả offline)
    'last_error': '',
    'tops': {},           # category -> model đứng đầu lần trước (để báo khi app tự chuyển)
    'switches': [],       # [{category, from, to, at, reason}]
}
_UNAVAILABLE: dict[str, float] = {}   # id -> thời điểm đánh dấu (404 / not found / deprecated)
_DEMOTED: dict[str, float] = {}       # id -> thời điểm (model mới lỗi lần đầu: xuống cuối tới lần làm mới sau)
_PROVEN: set[str] = set()             # model đã từng gọi thành công
_PERSIST = {'load': None, 'save': None}   # hàm đọc/ghi cache (SQLite) – mặc định dùng learner.db()


# ------------------------------------------------------------------ cấu hình
_BUILTIN = {
    'seeds': {
        'text': ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
        'tts': ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts'],
        'live': ['gemini-3.8-live'], 'transcribe': ['gemini-3.5-transcribe'], 'transcribe_live': ['gemini-3.5-transcribe-live'],
        'live_translate': ['gemini-4-live-translate', 'gemini-3.5-live-translate-preview'], 'image': ['gemini-nano-banana-2.1'], 'embedding': ['gemini-embedding-2'],
    },
    'family_rank': {'4': ['hydrogen', 'argon']},
    'variant_rank': ['', 'flash', 'pro', 'flash-lite', 'lite'],
    'routed': {}, 'deprecated': [], 'legacy_until': {}, 'default_profile': {'text': 'lite', 'tts': 'lite'},
}


def _config_paths():
    here = Path(__file__).resolve().parent
    env = os.getenv('GEMINI_MODELS_JSON', '').strip()
    return [Path(env)] if env else [here.parent / 'models.json', Path.cwd() / 'models.json']


def load_config(force=False) -> dict:
    global _CONFIG
    if _CONFIG is not None and not force:
        return _CONFIG
    cfg = None
    for p in _config_paths():
        try:
            if p.is_file():
                cfg = json.loads(p.read_text(encoding='utf-8'))
                break
        except Exception as exc:  # pragma: no cover - file hỏng → dùng mặc định
            _LOG.warning('[ModelRegistry] models.json lỗi %s: %s', p, exc)
    merged = json.loads(json.dumps(_BUILTIN))
    if isinstance(cfg, dict):
        for k, v in cfg.items():
            merged[k] = v
    _CONFIG = merged
    return _CONFIG


def set_config(cfg: dict):
    """Cho test: thay cấu hình."""
    global _CONFIG
    _CONFIG = None
    load_config(force=True)
    _CONFIG.update(cfg or {})


# --------------------------------------------------------------- phân loại
def model_id(model: dict) -> str:
    return str((model or {}).get('name') or '').strip().rsplit('/', 1)[-1]


def methods(model: dict) -> set[str]:
    raw = (model or {}).get('supportedGenerationMethods') or (model or {}).get('supported_generation_methods') or (model or {}).get('methods') or []
    return {str(m).replace('-', '').replace('_', '').lower() for m in raw}


def model_info(model: dict) -> dict:
    """Thông tin rút gọn lưu cache (không lưu gì bí mật)."""
    mid = model_id(model) or str(model.get('id') or '')
    info = {'id': mid, 'methods': sorted(methods(model))}
    for src, dst in (('inputTokenLimit', 'input_limit'), ('outputTokenLimit', 'output_limit')):
        v = model.get(src, model.get(dst))
        if isinstance(v, int) and v > 0:
            info[dst] = v
    th = model.get('thinking')
    if isinstance(th, bool):
        info['thinking'] = th
    return info


def classify(model: dict) -> set[str]:
    """Loại của model theo khả năng thật (supportedGenerationMethods) + tên. Model không phải gemini-* bị bỏ."""
    mid = (model_id(model) or str(model.get('id') or '')).lower()
    if not mid.startswith('gemini-'):
        return set()
    m = methods(model)
    gen = 'generatecontent' in m
    bidi = 'bidigeneratecontent' in m
    out = set()
    if 'embedcontent' in m or 'batchembedcontents' in m:
        if 'embedding' in mid or not gen:
            out.add('embedding')
            return out
    if 'translate' in mid:
        if bidi:
            out.add('live_translate')
        return out
    if 'transcribe' in mid:
        if bidi:
            out.add('transcribe_live')
        if gen:
            out.add('transcribe')
        return out
    if 'tts' in mid:
        if gen:
            out.add('tts')
        return out
    if 'image' in mid or 'nano-banana' in mid:
        if gen:
            out.add('image')
        return out
    if bidi and 'live' in mid or (bidi and not gen):
        out.add('live')
        return out
    if gen and not any(tok in mid for tok in _NON_TEXT):
        out.add('text')
    if bidi and not any(tok in mid for tok in ('tts', 'image')):
        out.add('live')
    return out


def filter_category(models: list[dict], category: str) -> list[str]:
    return [model_id(m) or m.get('id') for m in models if category in classify(m)]


# ----------------------------------------------------------------- xếp hạng
_DATE_RE = re.compile(r'(?:^|-)((?:20\d{2})-?\d{2}(?:-?\d{2})?|\d{2}-\d{2})(?:$|-)')


def _variant(mid: str) -> str:
    low = mid.lower()
    if 'flash-lite' in low:
        return 'flash-lite'
    if 'lite' in low:
        return 'lite'
    if 'pro' in re.split(r'[-.]', low):
        return 'pro'
    if 'flash' in low:
        return 'flash'
    return ''


def version_key(mid: str, family_rank: dict | None = None, search_order: list | None = None) -> tuple:
    """Khóa sắp xếp tăng dần = cũ → mới. Dùng sorted(..., reverse=True) để có mới nhất trước.

    (major, minor, hạng họ trong cùng thế hệ, ổn định > preview > experimental, ngày trong tên, biến thể, tên)
    `gemini-4-hydrogen` → major 4, minor 0. Họ không có trong family_rank xếp sau họ đã biết cùng thế hệ.
    """
    cfg = load_config()
    family_rank = family_rank if family_rank is not None else cfg.get('family_rank') or {}
    low = mid.lower()
    m = re.match(r'gemini-(\d+)(?:\.(\d+))?(?:-([a-z][a-z0-9]*))?', low)
    major = int(m.group(1)) if m else -1
    minor = int(m.group(2) or 0) if m and m.group(2) else 0
    word = (m.group(3) or '') if m else ''
    fam = family_rank.get(str(major)) or []
    if word and word in fam:
        fam_score = len(fam) - fam.index(word) + 1      # họ đã biết: thứ tự trong models.json
    elif word in ('flash', 'pro', 'lite', 'live', 'tts', 'transcribe', 'embedding', 'image', ''):
        fam_score = 1 if fam else 0                       # dòng flash/pro… thường
    else:
        fam_score = 0                                     # họ lạ: sau họ đã biết
        if search_order and mid in search_order:
            fam_score = 0.5 - search_order.index(mid) / (len(search_order) * 4 + 1)
    stability = 0 if re.search(r'(^|-)(exp|experimental)(-|$)', low) else (1 if 'preview' in low else 2)
    dm = _DATE_RE.search(low)
    date = int(re.sub(r'\D', '', dm.group(1))) if dm else 0
    variants = cfg.get('variant_rank') or ['', 'flash', 'pro', 'flash-lite', 'lite']
    v = _variant(low)
    vscore = -(variants.index(v) if v in variants else len(variants))
    return (major, minor, fam_score, stability, date, vscore, low)


def rank(ids, family_rank=None, search_order=None) -> list[str]:
    ids = list(dict.fromkeys(i for i in ids if i))
    return sorted(ids, key=lambda i: version_key(i, family_rank, search_order), reverse=True)


def apply_profile(ranked: list[str], profile: str) -> list[str]:
    """newest: giữ thứ tự mới nhất trước. lite: model có 'lite' (mới nhất trước) rồi mới tới phần còn lại."""
    if profile == 'lite':
        lite = [m for m in ranked if 'lite' in m.lower()]
        return lite + [m for m in ranked if m not in lite]
    return list(ranked)


def _today():
    return time.strftime('%Y-%m-%d')


def _legacy_ok(mid: str, today: str | None = None) -> bool:
    until = (load_config().get('legacy_until') or {}).get(mid)
    return not until or (today or _today()) < until


def _routed_drop(ids: list[str]) -> list[str]:
    routed = load_config().get('routed') or {}
    have = set(ids)
    return [m for m in ids if not (m in routed and routed[m] in have)]


# ------------------------------------------------------------------- đánh dấu
def is_unavailable(mid: str) -> bool:
    with _LOCK:
        at = _UNAVAILABLE.get(mid)
        if at is None:
            return False
        if time.time() - at >= UNAVAILABLE_TTL:
            _UNAVAILABLE.pop(mid, None)
            return False
        return True


def mark_unavailable(mid: str, reason: str = ''):
    if not mid:
        return
    with _LOCK:
        first = mid not in _UNAVAILABLE
        _UNAVAILABLE[mid] = time.time()
    if first:
        _LOG.warning('[ModelRegistry] model=%s không khả dụng: %s', mid, str(reason)[:200])
        _note_switches(reason='unavailable')


def _status_of(status, message='') -> int:
    try:
        return int(status)
    except Exception:
        m = re.search(r'HTTP (\d{3})', str(message or ''))
        return int(m.group(1)) if m else 0


def is_gone_error(message: str) -> bool:
    low = str(message or '').lower()
    return ('http 404' in low or 'not_found' in low or 'not found' in low or 'no longer available' in low
            or 'does not exist' in low or 'deprecated' in low or 'unknown model' in low)


def report(mid: str, ok: bool, status=0, message: str = ''):
    """Kết quả một lần gọi model (Python hoặc JS báo về). Không gọi mạng.

    404/not found/deprecated → không khả dụng (tự lùi model kế). Model chưa từng chạy được mà lỗi không tạm thời
    (400/403/404) → hạ xuống cuối danh sách tới lần làm mới sau (thử việc).
    """
    if not mid:
        return
    mid = str(mid).strip().removeprefix('models/')
    st = _status_of(status, message)
    with _LOCK:
        if ok:
            _PROVEN.add(mid)
            _DEMOTED.pop(mid, None)
            return
    if st == 404 or is_gone_error(message):
        mark_unavailable(mid, message or f'HTTP {st}')
    if st in (400, 403, 404) and mid not in _PROVEN:
        with _LOCK:
            _DEMOTED[mid] = time.time()


# ------------------------------------------------------------------- chọn
def _env_hints(category: str) -> list[str]:
    out = []
    for name in ENV_HINTS.get(category, ()):
        for item in os.getenv(name, '').split(','):
            item = item.strip().removeprefix('models/')
            if item and _ID_RE.match(item):
                out.append(item)
    return out


def default_profile(category: str) -> str:
    return (load_config().get('default_profile') or {}).get(category) or 'newest'


def feature_profile(feature: str) -> tuple[str, str]:
    f = (load_config().get('features') or {}).get(feature) or {}
    return f.get('category') or 'text', f.get('profile') or 'newest'


def candidates(category: str, today: str | None = None) -> tuple[list[str], str]:
    """Danh sách model của loại (chưa áp hồ sơ) + nguồn: network/cache (đã xác nhận) hoặc seed (dự phòng)."""
    cfg = load_config()
    deprecated = set(cfg.get('deprecated') or [])
    with _LOCK:
        catalog = dict(_STATE['catalog'])
        source = _STATE['source'] if catalog else 'seed'
        search_order = list((_STATE.get('search_ids') or {}).get(category) or [])
    if catalog:
        ids = [mid for mid, info in catalog.items() if category in classify({'name': mid, **info})]
        # Gợi ý từ biến môi trường chỉ được dùng khi Models API đã xác nhận (có trong catalog đúng loại)
    else:
        ids = list((cfg.get('seeds') or {}).get(category) or []) + _env_hints(category)
    ids = [m for m in ids if m not in deprecated and _legacy_ok(m, today)]
    ids = _routed_drop(ids)
    return rank(ids, cfg.get('family_rank') or {}, search_order), source


def pick(category: str, profile: str | None = None, today: str | None = None) -> list[str]:
    """Danh sách ID theo thứ tự ưu tiên cho loại + hồ sơ. Không gọi mạng. Rỗng chỉ khi không có gì để thử."""
    if category not in CATEGORIES:
        category = 'text'
    profile = profile if profile in PROFILES else default_profile(category)
    ranked, _src = candidates(category, today)
    ordered = apply_profile(ranked, profile)
    alive = [m for m in ordered if not is_unavailable(m)]
    with _LOCK:
        demoted = {m for m in alive if m in _DEMOTED}
    ordered = [m for m in alive if m not in demoted] + [m for m in alive if m in demoted]
    pin = os.getenv(f'GEMINI_MODEL_PIN_{category.upper()}', '').strip().removeprefix('models/')
    if pin:
        ordered = [pin] + [m for m in ordered if m != pin]
    return ordered


def info(mid: str) -> dict:
    with _LOCK:
        return dict(_STATE['catalog'].get(mid) or {})


def output_limit(mid: str, default: int | None = None):
    return info(mid).get('output_limit') or default


def supports_thinking(mid: str):
    """True/False theo Models API; chưa có catalog thì theo models.json → thinking.supported_patterns; None khi không rõ."""
    v = info(mid).get('thinking')
    if isinstance(v, bool):
        return v
    pats = (load_config().get('thinking') or {}).get('supported_patterns') or []
    name = str(mid or '').strip().rsplit('/', 1)[-1]
    for pat in pats:
        try:
            if re.search(pat, name):
                return True
        except re.error:
            continue
    return None


def default_thinking_level() -> str:
    """Mức thinking mặc định: biến môi trường GEMINI_THINKING_LEVEL (off/none = tắt) → models.json → 'low'."""
    env = os.getenv('GEMINI_THINKING_LEVEL')
    if env is not None and env.strip():
        v = env.strip().lower()
        return '' if v in ('off', 'none', '0', 'false') else v
    return str((load_config().get('thinking') or {}).get('default_level') or 'low').lower()


def _note_switches(reason='refresh'):
    """Ghi lại khi model đứng đầu của một loại đổi vì model cũ bị tắt/biến mất (hiển thị ở Cá nhân)."""
    now = time.time()
    with _LOCK:
        tops = _STATE.setdefault('tops', {})
        catalog = _STATE['catalog']
    for cat in CATEGORIES:
        for prof in PROFILES:
            lst = pick(cat, prof)
            new = lst[0] if lst else ''
            slot = f'{cat}:{prof}'
            old = tops.get(slot)
            if old and new and old != new:
                gone = is_unavailable(old) or (catalog and old not in catalog) or not _legacy_ok(old)
                if gone:
                    with _LOCK:
                        sw = list(_STATE.get('switches') or [])
                        if not any(s.get('from') == old and s.get('to') == new for s in sw[:5]):
                            _STATE['switches'] = ([{'category': cat, 'profile': prof, 'from': old, 'to': new, 'at': now, 'reason': reason}] + sw)[:20]
            if new:
                tops[slot] = new


# ------------------------------------------------------------------- mạng
def _requests():
    import requests  # noqa: WPS433 – nạp lười (Pyodide: requests được vá bởi pyodide_http)
    return requests


def fetch_catalog(api_key: str) -> tuple[dict, bool]:
    """Toàn bộ trang Models.list cho một key → ({id: model}, thành_công). Không tốn token."""
    found, ok, token = {}, False, None
    req = _requests()
    for _ in range(20):
        params = {'pageSize': 1000}
        if token:
            params['pageToken'] = token
        try:
            r = req.get(API_URL, params=params, headers={'x-goog-api-key': api_key}, timeout=HTTP_TIMEOUT)
            if r.status_code != 200:
                _STATE['last_error'] = f'ListModels HTTP {r.status_code}'
                break
            payload = r.json()
            ok = True
        except Exception as exc:
            _STATE['last_error'] = f'ListModels {type(exc).__name__}'
            break
        for m in payload.get('models') or []:
            if isinstance(m, dict) and model_id(m):
                found[model_id(m)] = m
        token = payload.get('nextPageToken')
        if not token:
            break
    return found, ok


def verify(api_key: str, mid: str) -> dict | None:
    """models.get một ID chính xác. Trả model khi tồn tại, None khi 404/lỗi."""
    mid = str(mid or '').strip().removeprefix('models/')
    if not _ID_RE.match(mid):
        return None
    try:
        r = _requests().get(f'{API_URL}/{mid}', headers={'x-goog-api-key': api_key}, timeout=HTTP_TIMEOUT)
        if r.status_code != 200:
            return None
        m = r.json()
        return m if isinstance(m, dict) and model_id(m) else None
    except Exception:
        return None


_SEARCH_PROMPT = (
    'Use Google Search now. Find the newest officially released Google Gemini API model IDs, from official Google AI for '
    'Developers / Google Cloud documentation and changelogs only. Group them by capability: text output (generateContent), '
    'text-to-speech, Live API real-time audio (BidiGenerateContent), speech transcription, image generation, embeddings. '
    'Do not infer IDs from product names and do not invent IDs. Return only one JSON object: '
    '{"text":[],"tts":[],"live":[],"transcribe":[],"image":[],"embedding":[]} with exact API model IDs, newest first.'
)


def search_candidates(api_key: str, search_model: str) -> dict:
    """1 request Interactions + google_search. Trả {category: [id]}. Lỗi → {} (không thử lại)."""
    try:
        r = _requests().post(SEARCH_URL, headers={'x-goog-api-key': api_key, 'Content-Type': 'application/json'},
                             json={'model': search_model, 'input': _SEARCH_PROMPT, 'tools': [{'type': 'google_search'}]},
                             timeout=(5, 40))
        if r.status_code != 200:
            _LOG.warning('[ModelRegistry] Search HTTP %s model=%s', r.status_code, search_model)
            return {}
        payload = r.json()
    except Exception as exc:
        _LOG.warning('[ModelRegistry] Search lỗi %s', type(exc).__name__)
        return {}
    parts = []
    for step in payload.get('steps') or []:
        if isinstance(step, dict) and step.get('type') == 'model_output':
            for block in step.get('content') or []:
                if isinstance(block, dict) and block.get('type') == 'text':
                    parts.append(str(block.get('text') or ''))
    if not parts and payload.get('output_text'):
        parts.append(str(payload['output_text']))
    for out in payload.get('outputs') or []:
        if isinstance(out, dict) and out.get('text'):
            parts.append(str(out['text']))
    text = '\n'.join(parts).strip()
    text = re.sub(r'^```(?:json)?\s*|\s*```$', '', text, flags=re.I)
    try:
        a, b = text.find('{'), text.rfind('}')
        data = json.loads(text[a:b + 1]) if a >= 0 and b > a else {}
    except Exception:
        data = {}
    res = {}
    for cat, ids in (data.items() if isinstance(data, dict) else []):
        if isinstance(ids, list):
            clean = [str(i).strip().rsplit('/', 1)[-1].lower() for i in ids]
            res[str(cat)] = [i for i in dict.fromkeys(clean) if _ID_RE.match(i)][:15]
    return res


def refresh(keys, force: bool = False, allow_search: bool = True, now: float | None = None) -> dict:
    """Làm mới catalog (ListModels mọi key, tối đa 5 key) + tối đa 1 Search/24 giờ. Không gọi TTS/sinh nội dung
    ngoài đúng 1 request Search khi tới hạn. Lỗi mạng → giữ cache/seed, không ném lỗi."""
    now = now or time.time()
    keys = [k for k in dict.fromkeys(str(k).strip() for k in (keys or []) if str(k).strip())][:MAX_KEYS]
    with _LOCK:
        prev_catalog = dict(_STATE['catalog']) if _STATE['source'] in ('network', 'cache') else {}
        fresh = _STATE['catalog'] and now - float(_STATE['at'] or 0) < CACHE_TTL and _STATE['source'] == 'network'
    if fresh and not force:
        return summary()
    _STATE['checked_at'] = now
    if not keys:
        _STATE['last_error'] = 'no_key'
        return summary()
    merged, working = {}, []
    for k in keys:
        cat, ok = fetch_catalog(k)
        if ok:
            working.append(k)
            for mid, m in cat.items():
                merged.setdefault(mid, m)
    if not working:
        _LOG.warning('[ModelRegistry] Không lấy được danh sách model (offline/key lỗi) → dùng %s', _STATE['source'])
        return summary()
    catalog = {mid: model_info(m) for mid, m in merged.items() if classify(m)}
    search_ids = dict(_STATE.get('search_ids') or {})
    searched = False
    if allow_search and now - float(_STATE.get('search_at') or 0) >= SEARCH_INTERVAL:
        # Model text rẻ nhất đang hoạt động: dòng lite mới nhất trước
        with _LOCK:
            _STATE['catalog'] = catalog
            _STATE['source'] = 'network'
        order = pick('text', 'lite')
        if order:
            _STATE['search_at'] = now        # ghi trước khi gửi: lỗi/hết quota cũng không thử lại trong 24 giờ
            searched = True
            found = search_candidates(working[0], order[0])
            for cat, ids in found.items():
                if cat not in CATEGORIES:
                    continue
                accepted = []
                for mid in ids:
                    if mid in catalog:
                        if cat in classify({'name': mid, **catalog[mid]}):
                            accepted.append(mid)
                        continue
                    m = verify(working[0], mid)
                    if m and cat in classify(m):
                        catalog[mid] = model_info(m)
                        accepted.append(mid)
                search_ids[cat] = accepted
    with _LOCK:
        gone = [m for m in prev_catalog if m not in catalog]
        _STATE.update(catalog=catalog, at=now, source='network', search_ids=search_ids, last_error='')
        _DEMOTED.clear()                    # thử việc: hạ hạng chỉ tới lần làm mới sau
    for m in gone:
        _LOG.info('[ModelRegistry] model=%s không còn trong danh sách của Google', m)
    _note_switches(reason='refresh')
    save_cache()
    _LOG.info('[ModelRegistry] %d model / %d key%s | text=%s | tts=%s | live=%s', len(catalog), len(working),
              ' | search' if searched else '', ','.join(pick('text')[:3]), ','.join(pick('tts')[:2]), ','.join(pick('live')[:2]))
    return summary()


def needs_refresh(now: float | None = None) -> bool:
    now = now or time.time()
    with _LOCK:
        return not _STATE['catalog'] or _STATE['source'] != 'network' or now - float(_STATE['at'] or 0) >= CACHE_TTL


# ------------------------------------------------------------------- cache
def _db_load():
    from system import learner
    c = learner.db()
    try:
        _ensure_table(c)
        r = c.execute("SELECT value FROM app_model_registry WHERE key='state'").fetchone()
        return json.loads(r[0]) if r else None
    finally:
        c.close()


def _db_save(state):
    from system import learner
    c = learner.db()
    try:
        _ensure_table(c)
        c.execute('INSERT OR REPLACE INTO app_model_registry(key, value, updated_at) VALUES(?,?,?)',
                  ('state', json.dumps(state, ensure_ascii=False), time.time()))
        c.commit()
    finally:
        c.close()


def _ensure_table(c):
    c.execute('CREATE TABLE IF NOT EXISTS app_model_registry(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at REAL)')


def set_persistence(load=None, save=None):
    _PERSIST['load'], _PERSIST['save'] = load, save


def load_cache() -> bool:
    try:
        st = (_PERSIST['load'] or _db_load)()
    except Exception as exc:
        _LOG.warning('[ModelRegistry] đọc cache lỗi: %s', exc)
        return False
    if not isinstance(st, dict) or not isinstance(st.get('catalog'), dict):
        return False
    with _LOCK:
        _STATE['catalog'] = {k: v for k, v in st['catalog'].items() if isinstance(v, dict)}
        _STATE['at'] = float(st.get('at') or 0)
        _STATE['search_at'] = float(st.get('search_at') or 0)
        _STATE['search_ids'] = st.get('search_ids') or {}
        _STATE['tops'] = st.get('tops') or {}
        _STATE['switches'] = st.get('switches') or []
        _STATE['source'] = 'cache' if _STATE['catalog'] else 'seed'
    return bool(_STATE['catalog'])


def save_cache():
    with _LOCK:
        st = {k: _STATE.get(k) for k in ('catalog', 'at', 'search_at', 'search_ids', 'tops', 'switches')}
    try:
        (_PERSIST['save'] or _db_save)(st)
    except Exception as exc:
        _LOG.warning('[ModelRegistry] ghi cache lỗi: %s', exc)


def reset_state():
    """Cho test."""
    with _LOCK:
        _STATE.update(catalog={}, at=0.0, search_at=0.0, search_ids={}, source='seed', checked_at=0.0, last_error='', tops={}, switches=[])
        _UNAVAILABLE.clear()
        _DEMOTED.clear()
        _PROVEN.clear()


# ---------------------------------------------------------------- tóm tắt
def summary() -> dict:
    """Bản sao gửi lên vỏ app / WebApp (AppWebView.models) và màn Cá nhân. Không có key."""
    with _LOCK:
        catalog = dict(_STATE['catalog'])
        out = {'at': _STATE['at'], 'checked_at': _STATE['checked_at'], 'search_at': _STATE['search_at'],
               'source': _STATE['source'] if catalog else 'seed', 'error': _STATE['last_error'],
               'switches': list(_STATE.get('switches') or [])[:10]}
    cats = {}
    for cat in CATEGORIES:
        cats[cat] = {p: pick(cat, p) for p in PROFILES}
        cats[cat]['default'] = default_profile(cat)
    out['categories'] = cats
    out['current'] = {cat: (pick(cat) or [''])[0] for cat in CATEGORIES}
    out['unavailable'] = sorted(m for m in list(_UNAVAILABLE) if is_unavailable(m))
    out['info'] = {m: {k: v for k, v in i.items() if k in ('output_limit', 'input_limit', 'thinking')}
                   for m, i in catalog.items() if any(m in cats[c][p] for c in cats for p in PROFILES)}
    out['legacy_until'] = dict(load_config().get('legacy_until') or {})
    return out


def apply_to_config(config_module=None):
    """Đưa lựa chọn của registry vào các danh sách cấu hình cũ (sửa tại chỗ) để mọi nơi đang đọc config dùng chung."""
    try:
        cfg = config_module
        if cfg is None:
            from system import config as cfg  # noqa
    except Exception:
        return
    text = pick('text', default_profile('text'))
    if text and isinstance(getattr(cfg, 'GEMINI_TEXT_MODELS', None), list):
        cfg.GEMINI_TEXT_MODELS[:] = text
    tts = pick('tts', default_profile('tts'))
    if tts and isinstance(getattr(cfg, 'GEMINI_TTS_MODELS', None), list):
        cfg.GEMINI_TTS_MODELS[:] = tts
    for attr, cat, prof in (('GEMINI_TRANSCRIBE_MODEL', 'transcribe', None), ('GEMINI_TRANSCRIBE_LIVE_MODEL', 'transcribe_live', None),
                            ('GEMINI_LIVE_TRANSLATE_MODEL', 'live_translate', None), ('GEMINI_TRANSLATION_MODEL', 'text', 'lite')):
        lst = pick(cat, prof)
        if lst and hasattr(cfg, attr):
            setattr(cfg, attr, lst[0])
