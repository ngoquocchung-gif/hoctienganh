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

def _wav_from_api(text, key, model, voice, style=None):
    legacy_pcm = model in {
        'gemini-3.1-flash-tts-preview',
        'gemini-2.5-flash-preview-tts',
    }
    response_format={'type':'audio'}
    if not legacy_pcm:
        response_format['mime_type']='audio/wav'
        response_format['sample_rate']=24000
    content_item={'type':'text','text':text}
    if style and model in {'gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts'}:
        content_item['annotations']=[{'type':'speech_metadata','style':style}]
    payload={'model':model,'input':[{'type':'user_input','content':[content_item]}],'response_format':response_format,'generation_config':{'speech_config':[{'voice':voice}]}}
    r=requests.post('https://generativelanguage.googleapis.com/v1beta/interactions',headers={'x-goog-api-key':key,'Content-Type':'application/json','Api-Revision':'2026-05-20'},json=payload,timeout=180)
    if r.status_code>=400: raise RuntimeError(f'TTS HTTP {r.status_code}: {r.text[:300]}')
    data=r.json()


    audio=None
    output_audio=data.get('output_audio')
    if isinstance(output_audio,dict) and output_audio.get('data'):
        audio=output_audio['data']

    if not audio:
        for step in data.get('steps',[]) or []:
            if not isinstance(step,dict):
                continue
            for c in step.get('content',[]) or []:
                if isinstance(c,dict) and c.get('type')=='audio' and c.get('data'):
                    audio=c['data']
                    break
            if audio:
                break


    if not audio:
        for c in data.get('content',[]) or []:
            if isinstance(c,dict) and c.get('type')=='audio' and c.get('data'):
                audio=c['data']
                break

    if not audio:
        raise RuntimeError('Gemini TTS không trả audio')

    try:
        audio_bytes=base64.b64decode(audio)
    except Exception as e:
        raise RuntimeError(f'Gemini TTS audio base64 không hợp lệ: {e}') from e
    if legacy_pcm:
        if not audio_bytes:
            raise RuntimeError('Gemini TTS PCM rỗng')
        return _pcm16_to_wav(audio_bytes, sample_rate=24000, channels=1, sample_width=2)
    return audio_bytes

def synthesize(text, language='en-US', style=None):
    if not config.GEMINI_KEYS:
        raise TTSExhaustedError('No Gemini TTS keys configured')
    keys=list(config.GEMINI_KEYS)
    models=list(config.GEMINI_TTS_MODELS)
    if not models:
        raise TTSExhaustedError('No Gemini TTS models configured')
    if style:
        preferred=['gemini-3.8-flash-tts','gemini-3.8-flash-lite-tts']
        models=[m for m in preferred if m in models] + [m for m in models if m not in preferred]
        models=models[:]
    else:
        random.SystemRandom().shuffle(models)
    voices=list(config.GEMINI_TTS_VOICES)
    rng=random.SystemRandom()
    rng.shuffle(keys)
    voice=rng.choice(voices or ['Kore'])
    last=None
    attempted=0
    total=len(keys) * len(models)


    for key in keys:
        for model in models:
            attempted += 1
            try:
                data=_wav_from_api(text,key,model,voice,style=style)
                if len(data)>44:
                    config.logger.info('[TTS] Gemini OK model=%s key=...%s voice=%s attempt=%d/%d language=%s', model, key[-4:], voice, attempted, total, language)
                    return data,voice
                raise RuntimeError('Gemini TTS trả audio rỗng')
            except Exception as e:
                last=e
                msg=str(e)
                if 'HTTP 429' in msg or 'too_many_requests' in msg.lower() or 'quota' in msg.lower() or 'rate limit' in msg.lower():
                    config.logger.warning('[TTS] quota/429 model=%s key=...%s; skip pair %d/%d', model, key[-4:], attempted, total)
                else:
                    config.logger.warning('[TTS] fail model=%s key=...%s: %s | pair %d/%d', model, key[-4:], msg[:300], attempted, total)
    raise TTSExhaustedError(
        f'Gemini TTS không tạo được audio sau khi đã thử toàn bộ {total} tổ hợp key/model'
        + (f': {last}' if last else '')
    )


def synthesize_fast(text, language='en-US'):
    if not config.GEMINI_KEYS:
        raise TTSExhaustedError('No Gemini TTS keys configured')
    models = list(config.GEMINI_TTS_MODELS)
    if not models:
        raise TTSExhaustedError('No Gemini TTS models configured')
    keys = list(dict.fromkeys(config.GEMINI_KEYS))
    random.SystemRandom().shuffle(keys)

    keys = keys[:4]
    preferred = [
        'gemini-3.8-flash-lite-tts',
        'gemini-3.8-flash-tts',
        'gemini-3.1-flash-tts-preview',
        'gemini-2.5-flash-preview-tts',
    ]
    models = [m for m in preferred if m in models] + [m for m in models if m not in preferred]
    voice = random.SystemRandom().choice(list(config.GEMINI_TTS_VOICES) or ['Kore'])
    last = None
    attempted = 0
    total = len(keys) * len(models)
    unavailable = set()
    for model in models:
        if model in unavailable:
            continue
        for key in keys:
            attempted += 1
            try:
                data = _wav_from_api(text, key, model, voice)
                if len(data) > 44:
                    config.logger.info('[TTS-Fast] Gemini OK model=%s key=...%s voice=%s pair=%d/%d language=%s', model, key[-4:], voice, attempted, total, language)
                    return data, voice
                raise RuntimeError('Gemini TTS returned empty audio')
            except Exception as e:
                last = e
                msg = str(e)


                if 'HTTP 404' in msg or 'not found' in msg.lower():
                    unavailable.add(model)
                    config.logger.warning('[TTS-Fast] model unavailable model=%s; skip remaining keys', model)
                    break
                if 'HTTP 429' in msg or 'too_many_requests' in msg.lower() or 'quota' in msg.lower() or 'rate limit' in msg.lower():
                    config.logger.warning('[TTS-Fast] quota/429 model=%s key=...%s; skip pair %d/%d', model, key[-4:], attempted, total)
                else:
                    config.logger.warning('[TTS-Fast] fail model=%s key=...%s: %s | pair %d/%d', model, key[-4:], msg[:250], attempted, total)
    raise TTSExhaustedError(f'Interactive Gemini TTS exhausted after {attempted} attempts' + (f': {last}' if last else ''))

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
