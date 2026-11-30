import base64
import json
import random
import requests
from system import config, billing, quota, error_taxonomy

GEMINI_URL = 'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent'


def _call(prompt, model, key, audio_bytes=None, audio_mime=None, timeout=90, json_mode=False):
    parts = [{'text': prompt}]
    if audio_bytes:
        parts.append({
            'inline_data': {
                'mime_type': audio_mime or 'audio/ogg',
                'data': base64.b64encode(audio_bytes).decode(),
            }
        })
    payload = {
        'contents': [{'role': 'user', 'parts': parts}],
        'generationConfig': {
            'temperature': 0.35 if json_mode else 0.7,
            'maxOutputTokens': getattr(config, 'GEMINI_JSON_MAX_OUTPUT_TOKENS', 32768) if json_mode else 4096,
            **({'responseMimeType': 'application/json'} if json_mode else {}),
        },
    }
    r = requests.post(
        GEMINI_URL.format(model=model),
        headers={'x-goog-api-key': key},
        json=payload,
        timeout=timeout,
    )
    if r.status_code == 400 and 'temperature' in r.text.lower():
        payload['generationConfig'].pop('temperature', None)
        r = requests.post(GEMINI_URL.format(model=model), headers={'x-goog-api-key': key}, json=payload, timeout=timeout)
    if r.status_code >= 400:
        raise RuntimeError(f'Gemini HTTP {r.status_code}: {r.text[:500]}')
    data = r.json()
    texts = []
    for cand in data.get('candidates', []):
        for part in cand.get('content', {}).get('parts', []):
            if part.get('text'):
                texts.append(part['text'])
    out = '\n'.join(texts).strip()
    if not out:
        raise RuntimeError('Gemini không trả text')
    finish_reasons = [c.get('finishReason') for c in data.get('candidates', []) if c.get('finishReason')]
    if 'MAX_TOKENS' in finish_reasons:
        raise RuntimeError('Gemini output bị cắt do MAX_TOKENS; yêu cầu lesson JSON dài hơn giới hạn hiện tại')
    return out


import threading
import time
from contextlib import contextmanager

AI_CONCURRENCY = threading.BoundedSemaphore(getattr(config, 'AI_MAX_CONCURRENT', 20))

@contextmanager
def _ai_slot():
    acquired = AI_CONCURRENCY.acquire(timeout=getattr(config, 'AI_MAX_QUEUE_WAIT', 120))
    if not acquired:
        raise RuntimeError('AI_BUSY_RETRY_LATER')
    try:
        yield
    finally:
        AI_CONCURRENCY.release()

_MODEL_UNAVAILABLE = {}
_MODEL_UNAVAILABLE_LOCK = threading.RLock()
_MODEL_UNAVAILABLE_TTL = 6 * 60 * 60
_PRIORITY_MODELS = ('gemini-3.5-flash-lite', 'gemini-3.1-flash-lite')


def _is_model_unavailable(model):
    now = time.monotonic()
    with _MODEL_UNAVAILABLE_LOCK:
        marked_at = _MODEL_UNAVAILABLE.get(model)
        if marked_at is None:
            return False
        if now - marked_at >= _MODEL_UNAVAILABLE_TTL:
            _MODEL_UNAVAILABLE.pop(model, None)
            return False
        return True


def _mark_model_unavailable(model, reason):
    with _MODEL_UNAVAILABLE_LOCK:
        first = model not in _MODEL_UNAVAILABLE
        _MODEL_UNAVAILABLE[model] = time.monotonic()
    if first:
        config.logger.warning(
            '[AI] Gemini model=%s marked unavailable for %dh | %s',
            model, _MODEL_UNAVAILABLE_TTL // 3600, reason,
        )


def _is_permanent_model_error(exc):
    msg = str(exc).lower()
    return (
        'http 404' in msg
        or 'not_found' in msg
        or 'not found' in msg
        or 'no longer available' in msg
        or 'model not found' in msg
        or 'does not exist' in msg
    )


def _attempts(models, keys):
    models = [m for m in dict.fromkeys(models) if not _is_model_unavailable(m)]
    keys = list(dict.fromkeys(keys))
    rng = random.SystemRandom()
    rng.shuffle(keys)

    priority = [m for m in _PRIORITY_MODELS if m in models]
    remaining = [m for m in models if m not in priority]
    rng.shuffle(remaining)
    ordered_models = priority + remaining

    pairs = []
    for model in ordered_models:
        model_keys = list(keys)
        rng.shuffle(model_keys)
        pairs.extend((model, key) for key in model_keys)
    return pairs


def generate(prompt, timeout=90, _quota_reserved=False):
    if not config.GEMINI_KEYS:
        raise RuntimeError('Chưa có GEMINI_KEY_0... hoặc GEMINI_API_KEY')
    chat_id = quota.get_chat_id()
    reservation = None if _quota_reserved else billing.reserve_ai(chat_id)
    last = None
    attempts = _attempts(config.GEMINI_TEXT_MODELS, config.GEMINI_KEYS)
    config.logger.info(
        '[AI] Gemini pool: %d key(s) x %d model(s) = %d attempts | priority=%s',
        len(config.GEMINI_KEYS), len(config.GEMINI_TEXT_MODELS), len(attempts),
        ','.join(_PRIORITY_MODELS),
    )
    skipped = set()
    for model, key in attempts:
        if model in skipped or _is_model_unavailable(model):
            continue
        try:
            with _ai_slot():
                out = _call(prompt, model, key, timeout=timeout)
            config.logger.info('[AI] Gemini OK model=%s key=...%s', model, key[-4:])
            return out
        except Exception as exc:
            last = exc
            if _is_permanent_model_error(exc):
                _mark_model_unavailable(model, str(exc).replace('\n', ' ')[:300])
                skipped.add(model)
                continue
            msg = str(exc)
            if 'HTTP 503' in msg and ('HIGH_DEMAND' in msg.upper() or 'high demand' in msg.lower() or 'UNAVAILABLE' in msg.upper()):
                skipped.add(model)
                config.logger.warning('[AI] Gemini model=%s marked temporarily unavailable (503 HIGH_DEMAND); skip remaining keys for this model', model)
                continue
            config.logger.warning('[AI] Gemini fail model=%s key=...%s: %s', model, key[-4:], exc)
    if reservation: billing.refund_ai(reservation)
    raise last or RuntimeError('Gemini thất bại')

def generate_json(prompt, timeout=90):
    chat_id = quota.get_chat_id()
    reservation = billing.reserve_ai(chat_id)
    raw = None
    try:
        try:
            raw = _generate_json_native(prompt + "\n\nChỉ trả về đúng một JSON object hợp lệ, không Markdown.", timeout)
        except Exception:
            raw = generate(prompt + "\n\nChỉ trả về JSON hợp lệ, không Markdown.", timeout, _quota_reserved=True)
        raw = raw.strip().removeprefix('```json').removesuffix('```').strip()
        try:
            parsed = json.loads(raw)
        except Exception as exc:
            a = raw.find('{'); b = raw.rfind('}')
            if a >= 0 and b > a:
                try:
                    parsed = json.loads(raw[a:b + 1])
                except Exception:
                    a = raw.find('['); b = raw.rfind(']')
                    if a >= 0 and b > a:
                        parsed = json.loads(raw[a:b + 1])
                    else:
                        raise exc
            else:
                a = raw.find('['); b = raw.rfind(']')
                if a >= 0 and b > a:
                    parsed = json.loads(raw[a:b + 1])
                else:
                    raise exc
        if isinstance(parsed, list) and len(parsed) == 1 and isinstance(parsed[0], dict):
            return parsed[0]
        return parsed
    except Exception:
        billing.refund_ai(reservation)
        raise

def _generate_json_native(prompt, timeout=90):
    if not config.GEMINI_KEYS:
        raise RuntimeError('Chưa có GEMINI_KEY_0... hoặc GEMINI_API_KEY')
    last = None
    attempts = _attempts(config.GEMINI_TEXT_MODELS, config.GEMINI_KEYS)
    config.logger.info(
        '[AI] Gemini JSON pool: %d key(s) x %d model(s) = %d attempts',
        len(config.GEMINI_KEYS), len(config.GEMINI_TEXT_MODELS), len(attempts),
    )
    skipped = set()
    for model, key in attempts:
        if model in skipped or _is_model_unavailable(model):
            continue
        try:
            with _ai_slot():
                out = _call(prompt, model, key, timeout=timeout, json_mode=True)
            config.logger.info('[AI] Gemini JSON OK model=%s key=...%s', model, key[-4:])
            return out
        except Exception as exc:
            last = exc
            if _is_permanent_model_error(exc):
                _mark_model_unavailable(model, str(exc).replace('\n', ' ')[:300])
                skipped.add(model)
                continue
            msg = str(exc)
            if 'HTTP 503' in msg and ('HIGH_DEMAND' in msg.upper() or 'high demand' in msg.lower() or 'UNAVAILABLE' in msg.upper()):
                skipped.add(model)
                continue
            config.logger.warning('[AI] Gemini JSON fail model=%s key=...%s: %s', model, key[-4:], exc)
    raise last or RuntimeError('Gemini JSON thất bại')


_FEEDBACK_SCHEMA = (
    'Return JSON with exactly these keys: transcript, corrected, natural_version, grammar_feedback, vocabulary_feedback, '
    'pronunciation_feedback, fluency_feedback, encouragement, retry_sentence, score_10, cefr_estimate, mistakes, pronunciation_issues.\n'
    '- score_10: overall speaking quality from 0 to 10. cefr_estimate: a cautious CEFR estimate (A1-C2) of the speaking in this '
    'answer, or "" if the answer is too short to judge.\n'
    '- mistakes: array (max 3) with only the meaningful errors, each {"learner_said": the exact words from the transcript, '
    '"corrected": the corrected words, "error_type": one of grammar|tense|article|preposition|word_choice|collocation|'
    'sentence_structure|word_order|unnatural_expression|vietnamese_interference|other, "pattern": a short stable English label '
    'for the underlying issue, "explanation": one short sentence, "impact": blocks_meaning|noticeable|minor}. [] if none. '
    'Acceptable informal spoken English is not an error.\n'
    '- pronunciation_issues: array (max 2) of clear intelligibility problems actually heard in the audio, each {"word": the word, '
    '"type": final_consonant|consonant_cluster|vowel|consonant|word_stress|sentence_stress|intonation|connected_speech|other, '
    '"issue": what you heard, "tip": how to fix it (mouth or tongue position if useful), "confidence": low|medium|high}. '
    'Do not include accent differences that do not hurt intelligibility, possible transcription errors or acceptable alternative '
    'pronunciations. [] if none or if the audio is not clear enough.'
)


def transcribe_and_feedback(audio_bytes, language_instruction=None, learner_context=''):
    policy = language_instruction or "Explain feedback briefly in Vietnamese, keep corrected English examples in English, then encourage an English retry."
    prompt = ('You are an English speaking coach for a Vietnamese learner. The attached audio is the learner speaking English. '
              'First transcribe what the learner said as accurately as possible. Assess grammar, vocabulary, fluency and pronunciation '
              'conservatively; do not claim exact phoneme errors unless the audio supports the observation. If the audio quality is '
              'insufficient for pronunciation analysis, say so briefly. Distinguish a real pronunciation problem from a likely '
              'transcription error, an accent difference, a grammatical error and an acceptable alternative pronunciation; prioritise '
              'intelligibility, not accent. '
              + _FEEDBACK_SCHEMA + ' '
              + 'For "pattern" use one of these canonical labels exactly when it fits, otherwise a short new English label: '
              + error_taxonomy.prompt_list() + '. '
              + (str(learner_context).strip() + ' ' if learner_context else '')
              + policy + ' Do not translate every English sentence. Correct only meaningful errors and keep corrected English examples in English.')
    return generate_json_audio(prompt, audio_bytes)


def _parse_json_object(raw):
    cleaned = (raw or '').strip()
    if cleaned.startswith('```'):
        cleaned = cleaned.removeprefix('```json').removeprefix('```').strip()
        if cleaned.endswith('```'):
            cleaned = cleaned[:-3].strip()
    try:
        value = json.loads(cleaned)
        if isinstance(value, dict):
            return value
    except Exception:
        pass


    decoder = json.JSONDecoder()
    for i, ch in enumerate(cleaned):
        if ch != '{':
            continue
        try:
            value, _end = decoder.raw_decode(cleaned[i:])
            if isinstance(value, dict):
                return value
        except Exception:
            continue
    raise ValueError('Gemini returned invalid speaking feedback JSON')


def generate_json_audio(prompt, audio_bytes, audio_mime='audio/ogg'):
    if not config.GEMINI_KEYS:
        raise RuntimeError('No Gemini key')


    models = [m for m in _PRIORITY_MODELS if m in config.GEMINI_TEXT_MODELS]
    models += [m for m in config.GEMINI_TEXT_MODELS if m not in models]
    models = [m for m in models if not _is_model_unavailable(m)][:2]
    if not models:
        models = list(config.GEMINI_TEXT_MODELS)[:2]

    keys = list(dict.fromkeys(config.GEMINI_KEYS))
    random.SystemRandom().shuffle(keys)
    attempts = [(m, k) for m in models for k in keys[:2]]
    last = None

    for model, key in attempts:
        try:
            raw = _call(
                prompt + '\n\nChỉ trả về đúng một JSON object hợp lệ, không Markdown.',
                model,
                key,
                audio_bytes,
                audio_mime or 'audio/ogg',
                timeout=25,
                json_mode=True,
            )
            result = _parse_json_object(raw)
            config.logger.info('[AI-Audio] Gemini OK model=%s key=...%s', model, key[-4:])
            return result
        except Exception as exc:
            last = exc
            if _is_permanent_model_error(exc):
                _mark_model_unavailable(model, str(exc).replace('\n', ' ')[:300])
                continue
            msg = str(exc)
            if 'HTTP 503' in msg and ('HIGH_DEMAND' in msg.upper() or 'UNAVAILABLE' in msg.upper()):
                _mark_model_unavailable(model, msg[:300])
            config.logger.warning('[AI-Audio] Gemini fail model=%s key=...%s: %s', model, key[-4:], str(exc)[:300])

    raise last or RuntimeError('Gemini audio failed')


def generate_conversation(prompt, history=None, timeout=90):
    history = list(history or [])[-12:]
    context_lines = []
    for item in history:
        role = 'Learner' if item.get('role') == 'user' else 'Tutor'
        context_lines.append(f'{role}: {item.get("content", "")}')
    context = '\n'.join(context_lines)
    full_prompt = f'''{prompt}

Recent conversation context:
{context or '(new conversation)'}

Return exactly these three sections:
REPLY:
A natural conversational reply. Keep it appropriate for the learner's level.
CORRECTION:
Only include a correction if the learner made a meaningful English mistake. Otherwise write NONE.
NEXT:
One short natural question or invitation that keeps the conversation going. Do not turn it into a grammar exercise unless useful.'''
    return generate(full_prompt, timeout)
