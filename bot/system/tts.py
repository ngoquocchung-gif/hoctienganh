import base64, wave, io, random, requests
from system import config, i18n
from system.plan_driver import drive_sync


class TTSExhaustedError(RuntimeError):

    def __init__(self, text='Gemini TTS exhausted all configured key/model pairs'):
        super().__init__(text)

def _pcm16_to_wav(data, sample_rate=24000, channels=1, sample_width=2):
    bio=io.BytesIO()
    with wave.open(bio, 'wb') as wf:
        wf.setnchannels(channels)
        wf.setsampwidth(sample_width)
        wf.setframerate(sample_rate)
        wf.writeframes(data)
    return bio.getvalue()

API_BASE = 'https://generativelanguage.googleapis.com/v1beta'
STYLE_MODELS = ('gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts')
DISCOVERY_TTL = 6 * 3600
UNAVAILABLE_TTL = 3600
_DISCOVERY = {'at': 0.0, 'models': []}
_UNAVAILABLE = {}
_KEY_MODEL_QUOTA = {}


def _now():
    import time
    return time.time()


def _is_quota(msg):
    low = str(msg).lower()
    return 'http 429' in low or 'too_many_requests' in low or 'resource_exhausted' in low or 'quota' in low or 'rate limit' in low


def _is_unavailable(msg):
    low = str(msg).lower()
    return ('http 404' in low or 'not found' in low or 'is not supported' in low or 'not support' in low
            or 'does not support' in low or 'response modalit' in low or 'unknown model' in low)


def _version_key(name):
    import re
    nums = [int(x) for x in re.findall(r'(\d+)', name.split('/')[-1])[:2]] or [0]
    lite = 1 if 'lite' in name else 0
    pro = 1 if 'pro' in name else 0
    return (-nums[0], -(nums[1] if len(nums) > 1 else 0), pro, -lite, name)


def _registry():
    try:
        from system import model_registry
        return model_registry
    except Exception:
        return None


def _is_style_model(model):
    if model in STYLE_MODELS:
        return True
    import re
    m = re.match(r'gemini-(\d+)(?:\.(\d+))?', str(model).lower())
    return bool(m) and (int(m.group(1)), int(m.group(2) or 0)) >= (3, 8)


def discover_tts_models(keys=None, force=False):
    reg = _registry()
    if reg and not force:
        try:
            if reg.candidates('tts')[1] in ('network', 'cache'):
                return reg.pick('tts')
        except Exception:
            pass
    if not force and _DISCOVERY['models'] and _now() - _DISCOVERY['at'] < DISCOVERY_TTL:
        return list(_DISCOVERY['models'])
    found = []
    for key in list(dict.fromkeys(keys or config.GEMINI_KEYS))[:3]:
        try:
            url = API_BASE + '/models?pageSize=1000'
            names = []
            for _page in range(5):
                r = requests.get(url, headers={'x-goog-api-key': key}, timeout=20)
                if r.status_code >= 400:
                    raise RuntimeError(f'ListModels HTTP {r.status_code}: {r.text[:200]}')
                data = r.json()
                for m in data.get('models') or []:
                    name = str(m.get('name') or '').split('/')[-1]
                    if 'tts' in name.lower():
                        names.append(name)
                tok = data.get('nextPageToken')
                if not tok:
                    break
                url = API_BASE + '/models?pageSize=1000&pageToken=' + tok
            found = sorted(set(names), key=_version_key)
            if found:
                break
        except Exception as e:
            config.logger.warning('[TTS] ListModels failed key=...%s: %s', key[-4:], str(e)[:200])
    if found:
        _DISCOVERY.update(at=_now(), models=found)
        config.logger.info('[TTS] models available for this key: %s', ','.join(found))
    return list(_DISCOVERY['models'])


def tts_model_order(style=None, prefer_fast=False):
    reg = _registry()
    if reg:
        try:
            verified = reg.candidates('tts')[1] in ('network', 'cache')
            order = reg.pick('tts', 'lite' if prefer_fast else reg.default_profile('tts')) if verified else []
        except Exception:
            order = []
        if order:
            now = _now()
            ok = [m for m in order if now - _UNAVAILABLE.get(m, 0) > UNAVAILABLE_TTL]
            return ok or order
    configured = list(dict.fromkeys(config.GEMINI_TTS_MODELS))
    available = discover_tts_models()
    if available:
        have = set(available)
        order = [m for m in configured if m in have] + [m for m in available if m not in configured] + [m for m in configured if m not in have]
    else:
        order = configured
    top = [m for m in STYLE_MODELS if m in order]
    if style:
        order = top + [m for m in order if m not in STYLE_MODELS]
    elif not prefer_fast and order[:len(top)] and set(order[:len(top)]) == set(top):
        random.SystemRandom().shuffle(top)
        order = top + order[len(top):]
    elif prefer_fast:
        order = sorted(order, key=lambda m: 0 if 'lite' in m else 1)
    now = _now()
    ok = [m for m in order if now - _UNAVAILABLE.get(m, 0) > UNAVAILABLE_TTL]
    return ok or order


def _find_audio(obj):
    if isinstance(obj, dict):
        inline = obj.get('inlineData') or obj.get('inline_data')
        if isinstance(inline, dict) and inline.get('data'):
            return inline['data'], str(inline.get('mimeType') or inline.get('mime_type') or '')
        if obj.get('data') and (obj.get('type') == 'audio' or 'audio' in str(obj.get('mime_type') or obj.get('mimeType') or '')):
            return obj['data'], str(obj.get('mime_type') or obj.get('mimeType') or '')
        for k in ('output_audio', 'outputs', 'output', 'steps', 'content', 'candidates', 'parts'):
            if k in obj:
                got = _find_audio(obj[k])
                if got:
                    return got
        for v in obj.values():
            if isinstance(v, (dict, list)):
                got = _find_audio(v)
                if got:
                    return got
    elif isinstance(obj, list):
        for v in obj:
            got = _find_audio(v)
            if got:
                return got
    return None


def _to_wav(audio_bytes, mime=''):
    if not audio_bytes:
        raise RuntimeError('Giọng đọc AI trả audio rỗng')
    if audio_bytes[:4] == b'RIFF':
        return audio_bytes
    import re
    m = re.search(r'rate=(\d+)', mime or '')
    return _pcm16_to_wav(audio_bytes, sample_rate=int(m.group(1)) if m else 24000)


def _decode(found):
    if not found:
        raise RuntimeError('Giọng đọc AI không trả audio')
    b64, mime = found
    try:
        raw = base64.b64decode(b64)
    except Exception as e:
        raise RuntimeError(f'Audio giọng đọc AI không hợp lệ (base64): {e}') from e
    return _to_wav(raw, mime)


def _interactions_request(text, model, voice, style=None):
    content_item = {'type': 'text', 'text': text}
    if style and _is_style_model(model):
        content_item['annotations'] = [{'type': 'speech_metadata', 'style': style}]
    payload = {'model': model, 'input': [{'type': 'user_input', 'content': [content_item]}],
               'response_format': {'type': 'audio', 'mime_type': 'audio/wav', 'sample_rate': 24000},
               'generation_config': {'speech_config': [{'voice': voice}]}}
    return API_BASE + '/interactions', payload


def _generate_request(text, model, voice, style=None):
    payload = {'contents': [{'role': 'user', 'parts': [{'text': text}]}],
               'generationConfig': {'responseModalities': ['AUDIO'],
                                    'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}}}
    return f'{API_BASE}/models/{model}:generateContent', payload


TTS_REQUESTS = {'interactions': _interactions_request, 'generate': _generate_request}
TTS_TIMEOUT = 180


def _tts_response(status, text, data=None):
    if status >= 400:
        raise RuntimeError(f'TTS HTTP {status}: {text[:300]}')
    return _decode(_find_audio(data))


def _post_tts(way, text, key, model, voice, style=None):
    url, payload = TTS_REQUESTS[way](text, model, voice, style)
    r = requests.post(url, headers={'x-goog-api-key': key, 'Content-Type': 'application/json'}, json=payload, timeout=TTS_TIMEOUT)
    if r.status_code >= 400:
        return _tts_response(r.status_code, r.text)
    return _tts_response(r.status_code, '', r.json())






def _wav_plan(model, voice):
    ways = ('interactions', 'generate') if _is_style_model(model) else ('generate', 'interactions')
    last = None
    for way in ways:
        for v in dict.fromkeys([voice, 'Kore']):
            kind, value = yield way, v
            if kind == 'ok':
                return value
            last = value
            msg = str(value)
            if _is_quota(msg):
                raise value
            if 'voice' in msg.lower() and v != 'Kore':
                continue
            break
    raise last


def _wav_from_api(text, key, model, voice, style=None):
    return drive_sync(_wav_plan(model, voice), lambda way, v: _post_tts(way, text, key, model, v, style))


def _rotate_plan(text, language, style, tag, prefer_fast=False, max_keys=None):
    if not config.GEMINI_KEYS:
        raise TTSExhaustedError('No Gemini TTS keys configured')
    models = tts_model_order(style, prefer_fast)
    if not models:
        raise TTSExhaustedError('No Gemini TTS models configured')
    rng = random.SystemRandom()
    keys = list(dict.fromkeys(config.GEMINI_KEYS)); rng.shuffle(keys)
    if max_keys:
        keys = keys[:max_keys]
    voice = rng.choice(list(config.GEMINI_TTS_VOICES) or ['Kore'])
    total = len(keys) * len(models); attempted = 0; last = None; reasons = []
    now = _now()
    for model in models:
        for key in keys:
            if now - _KEY_MODEL_QUOTA.get((key, model), 0) < 600:
                continue
            attempted += 1
            kind, value = yield model, key, voice
            if kind == 'ok':
                data = value
                if len(data) > 44:
                    config.logger.info('[%s] Gemini OK model=%s key=...%s voice=%s attempt=%d/%d language=%s', tag, model, key[-4:], voice, attempted, total, language)
                    _usage(tag, model, True)
                    reg = _registry()
                    if reg:
                        reg.report(model, True)
                    return data, voice
                value = RuntimeError('Giọng đọc AI trả audio rỗng')
            e = value
            last = e; msg = str(e)
            _usage(tag, model, False)
            if _is_quota(msg):
                reg = _registry()
                if reg and reg.is_no_free_error(0, msg):
                    reg.report(model, False, 429, msg)
                _KEY_MODEL_QUOTA[(key, model)] = _now()
                config.logger.warning('[%s] quota/429 model=%s key=...%s; next pair %d/%d', tag, model, key[-4:], attempted, total)
                reasons.append(f'{model}: hết lượt (429)')
                continue
            if _is_unavailable(msg):
                _UNAVAILABLE[model] = _now()
                reg = _registry()
                if reg:
                    reg.report(model, False, 0, msg)
                config.logger.warning('[%s] model unavailable model=%s: %s', tag, model, msg[:200])
                reasons.append(f'{model}: không dùng được')
                break
            config.logger.warning('[%s] fail model=%s key=...%s: %s | pair %d/%d', tag, model, key[-4:], msg[:300], attempted, total)
            reasons.append(f'{model}: {msg[:80]}')
    if not attempted and _KEY_MODEL_QUOTA:
        _KEY_MODEL_QUOTA.clear()
        raise TTSExhaustedError('Giọng đọc AI: mọi model đều vừa báo hết lượt (HTTP 429 quota). Thử lại sau ít phút.')
    raise TTSExhaustedError(
        f'Giọng đọc AI không tạo được audio sau {attempted} lần thử ({len(models)} model × {len(keys)} key)'
        + (f': {last}' if last else '') + (' | ' + '; '.join(reasons[-6:]) if reasons else ''))


def _usage(tag, model, ok):
    try:
        from system import ai_usage
        ai_usage.record({'TTS': 'tts', 'TTS-Fast': 'tts_fast', 'TTS-Once': 'lesson_tts'}.get(tag, str(tag).lower()), model, ok)
    except Exception:
        pass


def _rotate(text, language, style, tag, prefer_fast=False, max_keys=None):
    return drive_sync(_rotate_plan(text, language, style, tag, prefer_fast, max_keys),
                      lambda model, key, voice: _wav_from_api(text, key, model, voice, style=style))


def support_voice():
    return (i18n.info(i18n.support()) or {}).get('voice') or 'en-US'


SYNTH_ARGS = {
    'synthesize': lambda text, language='en-US', style=None: (text, language, style, 'TTS', False, None),
    'synthesize_fast': lambda text, language='en-US': (text, language, None, 'TTS-Fast', True, 4),
    'synthesize_support': lambda text, language=None: (text, language or support_voice(), None, 'TTS', False, None),
}


class TTSOnceError(TTSExhaustedError):

    def __init__(self, text='', status='failed', http_requests=0, model=''):
        super().__init__(text)
        self.status = status
        self.http_requests = http_requests
        self.model = model


TTS_STATS = {'lesson_synthesis_requests': 0}


def _lesson_target(skip=()):
    if not config.GEMINI_KEYS:
        raise TTSOnceError('No Gemini TTS keys configured')
    models = [m for m in tts_model_order(True) if _is_style_model(m) and m not in skip]
    if not models:
        raise TTSOnceError('Giọng đọc AI: không có model TTS hỗ trợ siêu dữ liệu người nói theo từng lượt (cần Gemini 3.8 TTS trở lên)')
    model = models[0]
    now = _now()
    key = next((k for k in dict.fromkeys(config.GEMINI_KEYS) if now - _KEY_MODEL_QUOTA.get((k, model), 0) >= 600), None)
    if key is None:
        raise TTSOnceError('Giọng đọc AI: mọi key vừa báo hết lượt (HTTP 429). Thử lại sau ít phút.', model=model)
    return model, key


def _check_plan(plan):
    turns = plan.get('turns') if isinstance(plan, dict) else None
    if not turns or any(not str(t.get('text') or '').strip() for t in turns):
        raise TTSOnceError('Giọng đọc AI: không có nội dung để đọc')
    speakers = plan.get('speakers') or []
    if plan.get('mode') == 'multi':
        tags = [s.get('speaker') for s in speakers]
        if tags != ['S1', 'S2'] or len({s.get('voice') for s in speakers}) != 2 or not all(s.get('voice') for s in speakers):
            raise TTSOnceError('Giọng đọc AI: cấu hình hai giọng không hợp lệ')
        if any(t.get('speaker') not in tags for t in turns):
            raise TTSOnceError('Giọng đọc AI: có lượt đọc chưa gán người nói')
    elif plan.get('mode') != 'single' or not plan.get('voice') or len(speakers) != 1:
        raise TTSOnceError('Giọng đọc AI: cấu hình một giọng không hợp lệ')


def lesson_request(plan, model):
    multi = plan['mode'] == 'multi'
    content = []
    for t in plan['turns']:
        meta = {'type': 'speech_metadata'}
        if multi:
            meta['speaker'] = t['speaker']
        if str(t.get('style') or '').strip():
            meta['style'] = str(t['style']).strip()
        item = {'type': 'text', 'text': t['text']}
        if len(meta) > 1:
            item['annotations'] = [meta]
        content.append(item)
    speech = {'speakers': [{'speaker': s['speaker'], 'voice': s['voice']} for s in plan['speakers']]} if multi else [{'voice': plan['voice']}]
    return API_BASE + '/interactions', {'model': model, 'input': [{'type': 'user_input', 'content': content}],
                                        'response_format': {'type': 'audio'}, 'generation_config': {'speech_config': speech}}


def synthesize_lesson(plan, language=None, _skip=()):
    _check_plan(plan)
    model, key = _lesson_target(_skip)
    url, payload = lesson_request(plan, model)
    voice = '+'.join(f"{s['speaker']}={s['voice']}" for s in plan['speakers']) if plan['mode'] == 'multi' else plan['voice']
    chars = sum(len(t['text']) for t in plan['turns'])
    TTS_STATS['lesson_synthesis_requests'] += 1
    try:
        r = requests.post(url, headers={'x-goog-api-key': key, 'Content-Type': 'application/json'}, json=payload, timeout=TTS_TIMEOUT)
    except Exception as e:
        _usage('TTS-Once', model, False)
        config.logger.warning('[TTS-Once] status=unknown model=%s key=...%s synthesis_requests=1 (not resent automatically): %s', model, key[-4:], str(e)[:200])
        raise TTSOnceError(f'Giọng đọc AI chưa rõ kết quả (đã gửi 1 lần, không tự gửi lại) model={model}: {str(e)[:200]}', 'unknown', 1, model) from e
    try:
        wav = _tts_response(r.status_code, r.text, None) if r.status_code >= 400 else _tts_response(r.status_code, '', r.json())
        if not wav or len(wav) <= 44:
            raise RuntimeError('Giọng đọc AI trả audio rỗng')
    except Exception as e:
        msg = str(e)
        _usage('TTS-Once', model, False)
        reg = _registry()
        no_free = bool(reg and r.status_code in (400, 403, 429) and reg.is_no_free_error(r.status_code, msg))
        if no_free:
            reg.report(model, False, r.status_code, msg)
            config.logger.warning('[TTS-Once] model=%s không có gói miễn phí (bị từ chối trước khi tạo audio) → thử model kế', model)
            if len(_skip) < 4:
                return synthesize_lesson(plan, language, tuple(_skip) + (model,))
        if _is_quota(msg):
            _KEY_MODEL_QUOTA[(key, model)] = _now()
        elif _is_unavailable(msg):
            _UNAVAILABLE[model] = _now()
            if reg:
                reg.report(model, False, 0, msg)
        config.logger.warning('[TTS-Once] status=failed model=%s key=...%s mode=%s chars=%d language=%s synthesis_requests=1: %s',
                              model, key[-4:], plan['mode'], chars, language, msg[:300])
        raise TTSOnceError(f'Giọng đọc AI lỗi (đã gửi 1 lần, không tự thử lại, không lùi về một giọng) model={model}: {msg[:300]}', 'failed', 1, model) from e
    _usage('TTS-Once', model, True)
    reg = _registry()
    if reg:
        reg.report(model, True)
    config.logger.info('[TTS-Once] OK model=%s key=...%s mode=%s voice=%s turns=%d chars=%d language=%s synthesis_requests=1',
                       model, key[-4:], plan['mode'], voice, len(plan['turns']), chars, language)
    return wav, {'model': model, 'voice': voice, 'mode': plan['mode'], 'synthesis_requests': 1, 'status': 'ok'}


def synthesize(text, language='en-US', style=None):
    return _rotate(*SYNTH_ARGS['synthesize'](text, language, style))


def synthesize_fast(text, language='en-US'):
    return _rotate(*SYNTH_ARGS['synthesize_fast'](text, language))

def synthesize_support(text, language=None):
    return _rotate(*SYNTH_ARGS['synthesize_support'](text, language))


synthesize_vietnamese = synthesize_support

