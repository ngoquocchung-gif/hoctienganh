import base64, wave, io, random, requests, os
from pathlib import Path
# Pillow nạp lười trong embed_cover (app: Pillow không nạp lúc boot).
from system import config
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
# Model đọc mới (3.8) nhận "style" qua interactions; các model khác đọc bằng generateContent (ổn định, có ở mọi key).
STYLE_MODELS = ('gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts')
DISCOVERY_TTL = 6 * 3600
UNAVAILABLE_TTL = 3600
_DISCOVERY = {'at': 0.0, 'models': []}
_UNAVAILABLE = {}          # model -> thời điểm biết model không dùng được (404 / không hỗ trợ audio)
_KEY_MODEL_QUOTA = {}      # (key, model) -> thời điểm bị 429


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
    # mới hơn trước; cùng đời thì flash-lite (nhanh, nhiều lượt miễn phí) → flash → pro
    return (-nums[0], -(nums[1] if len(nums) > 1 else 0), pro, -lite, name)


def _registry():
    try:
        from system import model_registry
        return model_registry
    except Exception:
        return None


def _is_style_model(model):
    """Model đọc thế hệ 3.8 trở lên nhận "style" qua interactions (STYLE_MODELS giữ cho tương thích)."""
    if model in STYLE_MODELS:
        return True
    import re
    m = re.match(r'gemini-(\d+)(?:\.(\d+))?', str(model).lower())
    return bool(m) and (int(m.group(1)), int(m.group(2) or 0)) >= (3, 8)


def discover_tts_models(keys=None, force=False):
    """Hỏi Google (ListModels) xem key hiện có những model TTS nào. Lưu 6 giờ. Không lỗi nếu mạng hỏng.
    Bộ chọn model (model_registry) đã có danh sách từ Models API → dùng luôn, không gọi ListModels lần nữa."""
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
    """Thứ tự thử. Ưu tiên bộ chọn model tự động (Models API, mới nhất trước; câu ngắn/nhanh → hồ sơ lite).
    Registry lỗi → cách cũ: model cấu hình (đã có trên key) → model TTS khác Google đang cung cấp → model cấu hình chưa thấy."""
    reg = _registry()
    if reg:
        try:
            # Chỉ khi registry đã có danh sách Models API xác nhận (mạng/cache); chưa có → cách cũ (tự ListModels)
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
        random.SystemRandom().shuffle(top)    # chia đều lượt dùng giữa các model 3.8
        order = top + order[len(top):]
    elif prefer_fast:
        order = sorted(order, key=lambda m: 0 if 'lite' in m else 1)
    now = _now()
    ok = [m for m in order if now - _UNAVAILABLE.get(m, 0) > UNAVAILABLE_TTL]
    return ok or order


def _find_audio(obj):
    """Tìm (base64, mime) audio trong mọi kiểu JSON Gemini trả về (interactions mới/cũ, generateContent)."""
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
    # KHÔNG gửi header "Api-Revision": Google không cho header này qua CORS → WebView của app báo "Failed to fetch".
    return API_BASE + '/interactions', payload


def _generate_request(text, model, voice, style=None):
    payload = {'contents': [{'role': 'user', 'parts': [{'text': text}]}],
               'generationConfig': {'responseModalities': ['AUDIO'],
                                    'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}}}
    return f'{API_BASE}/models/{model}:generateContent', payload


TTS_REQUESTS = {'interactions': _interactions_request, 'generate': _generate_request}
TTS_TIMEOUT = 180


def _tts_response(status, text, data=None):
    """Phản hồi TTS → WAV (dùng chung bản đồng bộ và bản async của app)."""
    if status >= 400:
        raise RuntimeError(f'TTS HTTP {status}: {text[:300]}')
    return _decode(_find_audio(data))


def _post_tts(way, text, key, model, voice, style=None):
    url, payload = TTS_REQUESTS[way](text, model, voice, style)
    r = requests.post(url, headers={'x-goog-api-key': key, 'Content-Type': 'application/json'}, json=payload, timeout=TTS_TIMEOUT)
    if r.status_code >= 400:
        return _tts_response(r.status_code, r.text)
    return _tts_response(r.status_code, '', r.json())


def _via_interactions(text, key, model, voice, style=None):
    return _post_tts('interactions', text, key, model, voice, style)


def _via_generate(text, key, model, voice, style=None):
    return _post_tts('generate', text, key, model, voice, style)


def _wav_plan(model, voice):
    """Một model + một key: thử cả 2 cổng API của Gemini (interactions và generateContent). yield (cổng, giọng)."""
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
                continue          # giọng không có ở model này → thử giọng Kore
            break
    raise last


def _wav_from_api(text, key, model, voice, style=None):
    return drive_sync(_wav_plan(model, voice), lambda way, v: _post_tts(way, text, key, model, v, style))


def _rotate_plan(text, language, style, tag, prefer_fast=False, max_keys=None):
    """Xoay model × key cho TTS câu ngắn/từ vựng. yield (model, key, giọng); return (wav, giọng)."""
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
                continue                      # cặp key/model vừa hết lượt → bỏ qua 10 phút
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
                break                     # model này không có → sang model khác
            config.logger.warning('[%s] fail model=%s key=...%s: %s | pair %d/%d', tag, model, key[-4:], msg[:300], attempted, total)
            reasons.append(f'{model}: {msg[:80]}')
    if not attempted and _KEY_MODEL_QUOTA:
        _KEY_MODEL_QUOTA.clear()              # mọi cặp đều đang tạm nghỉ → lần sau thử lại từ đầu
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


SYNTH_ARGS = {
    'synthesize': lambda text, language='en-US', style=None: (text, language, style, 'TTS', False, None),
    'synthesize_fast': lambda text, language='en-US': (text, language, None, 'TTS-Fast', True, 4),
    'synthesize_vietnamese': lambda text: (text, 'vi-VN', None, 'TTS', False, None),
}


class TTSOnceError(TTSExhaustedError):
    """Lỗi của request TTS duy nhất (synthesize_once). Không thử lại; giao diện cho người dùng bấm "Tạo lại audio"."""


def _once_target(style=None):
    """Chọn đúng MỘT model (đầu danh sách) + MỘT key (key đầu tiên chưa vừa hết lượt với model đó) + MỘT giọng + MỘT cổng."""
    if not config.GEMINI_KEYS:
        raise TTSOnceError('No Gemini TTS keys configured')
    models = tts_model_order(style)
    if not models:
        raise TTSOnceError('No Gemini TTS models configured')
    model = models[0]
    now = _now()
    key = next((k for k in dict.fromkeys(config.GEMINI_KEYS) if now - _KEY_MODEL_QUOTA.get((k, model), 0) >= 600), None)
    if key is None:
        raise TTSOnceError('Giọng đọc AI: mọi key vừa báo hết lượt (HTTP 429). Thử lại sau ít phút.')
    voice = random.SystemRandom().choice(list(config.GEMINI_TTS_VOICES) or ['Kore'])
    way = 'interactions' if _is_style_model(model) else 'generate'
    return model, key, voice, way


def synthesize_once(text, language='vi-VN', style=None):
    """Audio MỘT file cho cả bài: đúng 1 HTTP request TTS — một model, một key, một cổng, một giọng.
    Không chia nhỏ, không xoay key/model, không tự thử lại. Lỗi → TTSOnceError (người dùng tự xác nhận "Tạo lại audio").
    Trả (wav, giọng)."""
    text = str(text or '').strip()
    if not text:
        raise TTSOnceError('Giọng đọc AI: không có nội dung để đọc')
    model, key, voice, way = _once_target(style)
    try:
        wav = _post_tts(way, text, key, model, voice, style)
        if not wav or len(wav) <= 44:
            raise RuntimeError('Giọng đọc AI trả audio rỗng')
    except Exception as e:
        msg = str(e)
        _usage('TTS-Once', model, False)
        if _is_quota(msg):
            _KEY_MODEL_QUOTA[(key, model)] = _now()
        elif _is_unavailable(msg):
            _UNAVAILABLE[model] = _now()
            reg = _registry()
            if reg:
                reg.report(model, False, 0, msg)
        config.logger.warning('[TTS-Once] fail model=%s key=...%s chars=%d language=%s (1 request, no retry): %s',
                              model, key[-4:], len(text), language, msg[:300])
        raise TTSOnceError(f'Giọng đọc AI lỗi (đã gửi 1 lần, không tự thử lại) model={model}: {msg[:300]}') from e
    _usage('TTS-Once', model, True)
    reg = _registry()
    if reg:
        reg.report(model, True)
    config.logger.info('[TTS-Once] OK model=%s key=...%s voice=%s chars=%d language=%s http_requests=1',
                       model, key[-4:], voice, len(text), language)
    return wav, voice


def synthesize(text, language='en-US', style=None):
    return _rotate(*SYNTH_ARGS['synthesize'](text, language, style))


def synthesize_fast(text, language='en-US'):
    return _rotate(*SYNTH_ARGS['synthesize_fast'](text, language))

def synthesize_vietnamese(text):
    return _rotate(*SYNTH_ARGS['synthesize_vietnamese'](text))

def embed_cover(wav_bytes,image_bytes,out_path):
    from mutagen.id3 import ID3, APIC, TIT2
    import subprocess
    wav_path=Path(out_path).with_suffix('.wav'); mp3_path=Path(out_path)
    wav_path.write_bytes(wav_bytes)
    try:
        import imageio_ffmpeg
        ffmpeg=imageio_ffmpeg.get_ffmpeg_exe()
    except Exception:
        ffmpeg='ffmpeg'
    subprocess.run([ffmpeg,'-y','-loglevel','error','-i',str(wav_path),'-codec:a','libmp3lame','-b:a','128k',str(mp3_path)],check=True,timeout=120)

    from PIL import Image
    im=Image.open(io.BytesIO(image_bytes)).convert('RGB'); im.thumbnail((640,640)); bio=io.BytesIO(); im.save(bio,'JPEG',quality=88,optimize=True)
    tags=ID3(str(mp3_path)); tags.delall('APIC'); tags.add(APIC(encoding=3,mime='image/jpeg',type=3,desc='Cover',data=bio.getvalue())); tags.save(str(mp3_path))
    wav_path.unlink(missing_ok=True)
    return str(mp3_path)
