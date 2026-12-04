import base64, wave, io, random, requests, os
from pathlib import Path
from PIL import Image
from system import config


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


def discover_tts_models(keys=None, force=False):
    """Hỏi Google (ListModels) xem key hiện có những model TTS nào. Lưu 6 giờ. Không lỗi nếu mạng hỏng."""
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
    """Thứ tự thử: model cấu hình (đã có trên key) → model TTS khác Google đang cung cấp → model cấu hình chưa thấy."""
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
        raise RuntimeError('Gemini TTS trả audio rỗng')
    if audio_bytes[:4] == b'RIFF':
        return audio_bytes
    import re
    m = re.search(r'rate=(\d+)', mime or '')
    return _pcm16_to_wav(audio_bytes, sample_rate=int(m.group(1)) if m else 24000)


def _decode(found):
    if not found:
        raise RuntimeError('Gemini TTS không trả audio')
    b64, mime = found
    try:
        raw = base64.b64decode(b64)
    except Exception as e:
        raise RuntimeError(f'Gemini TTS audio base64 không hợp lệ: {e}') from e
    return _to_wav(raw, mime)


def _via_interactions(text, key, model, voice, style=None):
    content_item = {'type': 'text', 'text': text}
    if style and model in STYLE_MODELS:
        content_item['annotations'] = [{'type': 'speech_metadata', 'style': style}]
    payload = {'model': model, 'input': [{'type': 'user_input', 'content': [content_item]}],
               'response_format': {'type': 'audio', 'mime_type': 'audio/wav', 'sample_rate': 24000},
               'generation_config': {'speech_config': [{'voice': voice}]}}
    # KHÔNG gửi header "Api-Revision": Google không cho header này qua CORS → WebView của app báo "Failed to fetch".
    r = requests.post(API_BASE + '/interactions', headers={'x-goog-api-key': key, 'Content-Type': 'application/json'}, json=payload, timeout=180)
    if r.status_code >= 400:
        raise RuntimeError(f'TTS HTTP {r.status_code}: {r.text[:300]}')
    return _decode(_find_audio(r.json()))


def _via_generate(text, key, model, voice, style=None):
    payload = {'contents': [{'role': 'user', 'parts': [{'text': text}]}],
               'generationConfig': {'responseModalities': ['AUDIO'],
                                    'speechConfig': {'voiceConfig': {'prebuiltVoiceConfig': {'voiceName': voice}}}}}
    r = requests.post(f'{API_BASE}/models/{model}:generateContent', headers={'x-goog-api-key': key, 'Content-Type': 'application/json'}, json=payload, timeout=180)
    if r.status_code >= 400:
        raise RuntimeError(f'TTS HTTP {r.status_code}: {r.text[:300]}')
    return _decode(_find_audio(r.json()))


def _wav_from_api(text, key, model, voice, style=None):
    """Một model + một key: thử cả 2 cổng API của Gemini (interactions và generateContent)."""
    ways = (_via_interactions, _via_generate) if model in STYLE_MODELS else (_via_generate, _via_interactions)
    last = None
    for way in ways:
        for v in dict.fromkeys([voice, 'Kore']):
            try:
                return way(text, key, model, v, style)
            except Exception as e:
                last = e
                msg = str(e)
                if _is_quota(msg):
                    raise
                if 'voice' in msg.lower() and v != 'Kore':
                    continue          # giọng không có ở model này → thử giọng Kore
                break
    raise last


def _rotate(text, language, style, tag, prefer_fast=False, max_keys=None):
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
            try:
                data = _wav_from_api(text, key, model, voice, style=style)
                if len(data) > 44:
                    config.logger.info('[%s] Gemini OK model=%s key=...%s voice=%s attempt=%d/%d language=%s', tag, model, key[-4:], voice, attempted, total, language)
                    return data, voice
                raise RuntimeError('Gemini TTS trả audio rỗng')
            except Exception as e:
                last = e; msg = str(e)
                if _is_quota(msg):
                    _KEY_MODEL_QUOTA[(key, model)] = _now()
                    config.logger.warning('[%s] quota/429 model=%s key=...%s; next pair %d/%d', tag, model, key[-4:], attempted, total)
                    reasons.append(f'{model}: hết lượt (429)')
                    continue
                if _is_unavailable(msg):
                    _UNAVAILABLE[model] = _now()
                    config.logger.warning('[%s] model unavailable model=%s: %s', tag, model, msg[:200])
                    reasons.append(f'{model}: không dùng được')
                    break                     # model này không có → sang model khác
                config.logger.warning('[%s] fail model=%s key=...%s: %s | pair %d/%d', tag, model, key[-4:], msg[:300], attempted, total)
                reasons.append(f'{model}: {msg[:80]}')
    if not attempted and _KEY_MODEL_QUOTA:
        _KEY_MODEL_QUOTA.clear()              # mọi cặp đều đang tạm nghỉ → lần sau thử lại từ đầu
        raise TTSExhaustedError('Gemini TTS: mọi model đều vừa báo hết lượt (HTTP 429 quota). Thử lại sau ít phút.')
    raise TTSExhaustedError(
        f'Gemini TTS không tạo được audio sau {attempted} lần thử ({len(models)} model × {len(keys)} key)'
        + (f': {last}' if last else '') + (' | ' + '; '.join(reasons[-6:]) if reasons else ''))


def synthesize(text, language='en-US', style=None):
    return _rotate(text, language, style, 'TTS')


def synthesize_fast(text, language='en-US'):
    return _rotate(text, language, None, 'TTS-Fast', prefer_fast=True, max_keys=4)

def synthesize_vietnamese(text):
    return synthesize(text, language='vi-VN')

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

    im=Image.open(io.BytesIO(image_bytes)).convert('RGB'); im.thumbnail((640,640)); bio=io.BytesIO(); im.save(bio,'JPEG',quality=88,optimize=True)
    tags=ID3(str(mp3_path)); tags.delall('APIC'); tags.add(APIC(encoding=3,mime='image/jpeg',type=3,desc='Cover',data=bio.getvalue())); tags.save(str(mp3_path))
    wav_path.unlink(missing_ok=True)
    return str(mp3_path)
