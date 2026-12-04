"""English AI Tutor: lõi chạy trên điện thoại (trong Pyodide).

* Các màn học (commands/, viết theo kiểu Router của appchat) nhận thao tác từ giao diện app
  và trả kết quả qua Transport -> giao diện.
* Yêu cầu /api/* của các trang WebApp được chuyển thẳng tới handler trong system/.
* Vòng nền (nhắc ôn, gửi từ hằng ngày, phân tích phiên nói, sao lưu CSDL) chạy khi app mở.
"""
import asyncio
import base64
import io
import json
import os
import re
import shutil
import sys
import time
import traceback
import uuid
import wave

import appbridge  # JS module registered by worker.js

LOCAL_USER_ID = 1000001
APP_VERSION = 'android-1.0.0 (bot V15 SMART MINDMAP)'
BOT_ROOT = '/app/bot'
STATE = {'first_name': 'Bạn', 'ready': False, 'boot_error': ''}

_APP_ENV = {
    'WEBAPP_BASE_URL': 'https://localhost',
    'REVIEW_REMINDERS': 'on',
    'VOCAB6000_DAILY_PUSH': 'on',
    'VOCAB6000_ACCESS': 'all',
    'VOCAB6000_SMART_AI': 'true',
    'DB_BACKUP_KEEP': '3',
    'LESSON_FACTORY_PREGENERATE_AUDIO': 'false',
    'LESSON_FACTORY_PREGENERATE_IMAGE': 'false',
    'LOG_LEVEL': 'INFO',
}


def _log(*a):
    print('[app]', *a)


# ----------------------------------------------------------------- utilities
def _js_to_bytes(x):
    if x is None or type(x).__name__ in ('JsNull', 'JsUndefined'):
        return None
    if isinstance(x, (bytes, bytearray, memoryview)):
        return bytes(x)
    if hasattr(x, 'to_bytes'):
        return x.to_bytes()
    return bytes(x.to_py())


def _json(x):
    return json.dumps(x, ensure_ascii=False, default=str)


def _sniff_audio_mime(data, default):
    head = bytes(data[:12]) if data else b''
    if head[:4] == b'RIFF' and head[8:12] == b'WAVE':
        return 'audio/wav'
    if head[:4] == b'OggS':
        return 'audio/ogg'
    if head[:4] == b'\x1aE\xdf\xa3':
        return 'audio/webm'
    if head[:3] == b'ID3' or head[:2] in (b'\xff\xfb', b'\xff\xf3', b'\xff\xf2'):
        return 'audio/mpeg'
    if head[4:8] == b'ftyp':
        return 'audio/mp4'
    return default


def pcm16_to_wav(pcm, rate):
    bio = io.BytesIO()
    with wave.open(bio, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(int(rate))
        wf.writeframes(bytes(pcm))
    return bio.getvalue()


def wav_to_pcm16k(data):
    """Return mono 16-bit 16 kHz PCM from a WAV file (the app records WAV)."""
    with wave.open(io.BytesIO(bytes(data)), 'rb') as wf:
        ch, sw, rate = wf.getnchannels(), wf.getsampwidth(), wf.getframerate()
        frames = wf.readframes(wf.getnframes())
    if sw != 2:
        raise RuntimeError('WAV must be 16-bit')
    import array
    a = array.array('h')
    a.frombytes(frames)
    if ch > 1:
        a = array.array('h', (sum(a[i:i + ch]) // ch for i in range(0, len(a), ch)))
    if rate != 16000:
        n = int(len(a) * 16000 / rate)
        step = rate / 16000.0
        a = array.array('h', (a[min(len(a) - 1, int(i * step))] for i in range(n)))
    return a.tobytes()


# --------------------------------------------------------------- subprocess
class _Completed:
    def __init__(self, args, rc=0, out=b'', err=b''):
        self.args, self.returncode, self.stdout, self.stderr = args, rc, out, err

    def check_returncode(self):
        return None


def _fake_run(cmd, *a, input=None, check=False, **kw):
    """Emulate the ffmpeg invocations used by the bot (no ffmpeg on device).

    Audio stays WAV (Android plays it natively); a WAV written to an .mp3 path is
    still detected correctly by the player because the UI sniffs the bytes.
    """
    args = [str(x) for x in (cmd if isinstance(cmd, (list, tuple)) else str(cmd).split())]
    if not args or 'ffmpeg' not in os.path.basename(args[0]):
        raise RuntimeError(f'subprocess is not available on device: {args[:1]}')
    src = args[args.index('-i') + 1] if '-i' in args else None
    dst = args[-1]
    if src in (None, 'pipe:0') or dst == 'pipe:1':
        return _Completed(args, 0, bytes(input or b''), b'')
    if src != dst:
        shutil.copyfile(src, dst)
    return _Completed(args, 0, b'', b'')


# ------------------------------------------------------------- transport/UI
def _ensure_app_tables(c):
    c.execute('''CREATE TABLE IF NOT EXISTS app_messages(
        id INTEGER PRIMARY KEY AUTOINCREMENT, chat_id INTEGER NOT NULL, kind TEXT NOT NULL,
        text TEXT, caption TEXT, parse_mode TEXT, markup_json TEXT, filename TEXT, deleted INTEGER DEFAULT 0,
        created_at REAL NOT NULL, edited_at REAL)''')
    c.execute('''CREATE TABLE IF NOT EXISTS app_kv(key TEXT PRIMARY KEY, value TEXT NOT NULL)''')


def _last_message_id(c):
    """Số thứ tự tin lớn nhất đã từng cấp (kể cả tin đã xóa)."""
    try:
        r = c.execute("SELECT seq FROM sqlite_sequence WHERE name='app_messages'").fetchone()
        seq = int(r[0]) if r else 0
    except Exception:
        seq = 0
    try:
        r = c.execute('SELECT MAX(id) FROM app_messages').fetchone()
        seq = max(seq, int(r[0] or 0))
    except Exception:
        pass
    return seq


class Transport:
    """Outgoing bot messages -> chat UI. Message rows live in SQLite (app_messages)."""

    def __init__(self, learner):
        self.learner = learner
        self.uploads = {}
        c = learner.db()
        _ensure_app_tables(c)
        c.commit()
        c.close()

    def _row(self, message_id):
        c = self.learner.db()
        try:
            r = c.execute('SELECT * FROM app_messages WHERE id=?', (int(message_id or 0),)).fetchone()
            return dict(r) if r else None
        finally:
            c.close()

    def view(self, row):
        return {
            'id': int(row['id']), 'chat_id': int(row['chat_id']), 'kind': row['kind'], 'text': row['text'],
            'caption': row['caption'], 'parse_mode': row['parse_mode'],
            'reply_markup': json.loads(row['markup_json']) if row['markup_json'] else None,
            'filename': row['filename'], 'date': row['created_at'], 'edited': row['edited_at'],
        }

    def make_message(self, view, bot):
        from appchat import types as T
        kind = view.get('kind')
        msg = T.Message(
            message_id=view['id'], chat=T.Chat(id=view['chat_id'], type='private'),
            from_user=T.User(id=bot.id if bot else 1, is_bot=True, first_name='English AI Tutor'),
            text=view.get('text') if kind == 'text' else None,
            caption=view.get('caption') if kind != 'text' else None,
            reply_markup=view.get('reply_markup'), parse_mode=view.get('parse_mode'), bot=bot, date=view.get('date'),
        )
        if kind == 'voice':
            msg.voice = T.Voice(file_id=f'm{view["id"]}')
        elif kind == 'audio':
            msg.audio = T.Voice(file_id=f'm{view["id"]}')
        elif kind == 'photo':
            msg.photo = [T.Voice(file_id=f'm{view["id"]}')]
        elif kind == 'document':
            msg.document = T.Voice(file_id=f'm{view["id"]}')
        return msg

    async def send(self, chat_id, payload, data=None):
        now = time.time()
        c = self.learner.db()
        try:
            cur = c.execute('INSERT INTO app_messages(chat_id,kind,text,caption,parse_mode,markup_json,filename,created_at) VALUES(?,?,?,?,?,?,?,?)',
                            (int(chat_id), payload['kind'], payload.get('text'), payload.get('caption'), payload.get('parse_mode'),
                             _json(payload['reply_markup']) if payload.get('reply_markup') else None, payload.get('filename'), now))
            c.commit()
            mid = cur.lastrowid
        finally:
            c.close()
        view = self.view(self._row(mid))
        extra = {k: payload.get(k) for k in ('title', 'performer') if payload.get(k)}
        if data:
            extra['mime'] = _sniff_audio_mime(data, '') or _image_mime(data)
        appbridge.post('chat', _json({'op': 'send', 'msg': {**view, **extra}}), data if data else None)
        await asyncio.sleep(0)
        return view

    async def edit(self, chat_id, message_id, fields, what):
        from appchat.exceptions import ChatBadRequest
        row = self._row(message_id)
        if not row or row['deleted']:
            raise ChatBadRequest('Bad Request: message to edit not found')
        if what == 'text' and row['kind'] != 'text':
            raise ChatBadRequest('Bad Request: there is no text in the message to edit')
        if what == 'caption' and row['kind'] == 'text':
            raise ChatBadRequest('Bad Request: there is no caption in the message to edit')
        new = dict(row)
        if 'text' in fields:
            new['text'] = fields['text']
        if 'caption' in fields:
            new['caption'] = fields['caption']
        if 'parse_mode' in fields and what != 'markup':
            new['parse_mode'] = fields['parse_mode']
        new['markup_json'] = _json(fields['reply_markup']) if fields.get('reply_markup') else None
        if (new['text'], new['caption'], new['markup_json']) == (row['text'], row['caption'], row['markup_json']):
            raise ChatBadRequest('Bad Request: message is not modified: specified new message content and reply markup are exactly the same as a current content and reply markup of the message')
        now = time.time()
        c = self.learner.db()
        try:
            c.execute('UPDATE app_messages SET text=?, caption=?, parse_mode=?, markup_json=?, edited_at=? WHERE id=?',
                      (new['text'], new['caption'], new['parse_mode'], new['markup_json'], now, int(message_id)))
            c.commit()
        finally:
            c.close()
        view = self.view(self._row(message_id))
        appbridge.post('chat', _json({'op': 'edit', 'msg': view}), None)
        await asyncio.sleep(0)
        return view

    async def delete(self, chat_id, message_id):
        from appchat.exceptions import ChatBadRequest
        row = self._row(message_id)
        if not row or row['deleted']:
            raise ChatBadRequest('Bad Request: message to delete not found')
        c = self.learner.db()
        try:
            c.execute('UPDATE app_messages SET deleted=1 WHERE id=?', (int(message_id),))
            c.commit()
        finally:
            c.close()
        appbridge.post('chat', _json({'op': 'delete', 'id': int(message_id)}), None)
        return True

    async def callback_answer(self, cb_id, text, alert):
        appbridge.post('chat', _json({'op': 'cb_answer', 'cb_id': cb_id, 'text': text, 'alert': alert}), None)

    def get_upload(self, file_id):
        return self.uploads.get(str(file_id))


def _image_mime(data):
    h = bytes(data[:12])
    if h[:3] == b'\xff\xd8\xff':
        return 'image/jpeg'
    if h[:8] == b'\x89PNG\r\n\x1a\n':
        return 'image/png'
    if h[:4] == b'RIFF' and h[8:12] == b'WEBP':
        return 'image/webp'
    return 'application/octet-stream'


# Bot gốc chạy trên máy chủ nên báo "Hãy báo quản trị viên". Trong app, người học tự thêm token (không bắt buộc).
CF_HELP_MSG = ('Chưa bật ảnh minh họa: cần thêm Cloudflare API token và Account ID (miễn phí, khoảng 5 phút) '
               'trong tab Cá nhân → Dịch vụ AI. Bài học vẫn dùng đầy đủ, không cần ảnh.')


# ------------------------------------------------------------------ patches
def _apply_patches():
    import subprocess
    subprocess.run = _fake_run

    # Thông báo thiếu Cloudflare của bot viết cho máy chủ ("báo quản trị viên"); trong app người dùng tự thêm ở Cài đặt
    try:
        from system import vip_lesson as _vl
        _orig_update_job = _vl.update_job

        def update_job(user_id, job_id, **kw):
            err = kw.get('image_error')
            if err and 'Cloudflare' in err and 'quản trị' in err:
                kw['image_error'] = CF_HELP_MSG
            return _orig_update_job(user_id, job_id, **kw)
        _vl.update_job = update_job
    except Exception as e:  # pragma: no cover
        print('[app] patch vip_lesson.update_job failed:', e)

    async def to_thread(func, *args, **kwargs):
        override = _ASYNC_OVERRIDES.get(func)
        if override is not None:
            return await override(*args, **kwargs)
        res = func(*args, **kwargs)
        await asyncio.sleep(0)
        return res
    asyncio.to_thread = to_thread

    from system import config, billing, ai, image, live_audio, learner, live_webapp, vocab6000_web

    # Người học trên máy: mọi tính năng mở bằng API key của chính người học (bản A).
    config.LOCAL_USER_ID = LOCAL_USER_ID
    config.LOCAL_USER_NAME = STATE['first_name']

    billing.reserve_ai = lambda chat_id, units=1: None
    billing.refund_ai = lambda reservation: None
    billing.consume_ai = lambda chat_id, units=1: True
    _orig_quota = billing.quota_status

    def quota_status(chat_id):
        try:
            q = dict(_orig_quota(chat_id))
        except Exception:
            q = {'vip': True, 'subscription': None}
        q.update({'limit': 999999, 'remaining': 999999, 'used': q.get('used', 0)})
        return q
    billing.quota_status = quota_status

    # Audio sent from the app is WAV; tell Gemini the right mime type.
    orig_call = ai._call

    def _call(prompt, model, key, audio_bytes=None, audio_mime=None, *a, **k):
        if audio_bytes:
            audio_mime = _sniff_audio_mime(audio_bytes, audio_mime or 'audio/ogg')
        return orig_call(prompt, model, key, audio_bytes, audio_mime, *a, **k)
    ai._call = _call

    # Gemini Live one-shot (bot uses google-genai websockets) -> worker WebSocket.
    live_audio.voice_audio_to_pcm = lambda b: wav_to_pcm16k(b) if bytes(b[:4]) == b'RIFF' else bytes(b)
    live_audio.pcm24_to_ogg = lambda pcm: pcm16_to_wav(pcm, 24000)

    async def _run_one(audio_bytes, model, key, system_instruction=None):
        pcm = live_audio.voice_audio_to_pcm(audio_bytes)
        setup = {'setup': {'model': f'models/{model}', 'generationConfig': {'responseModalities': ['AUDIO']},
                           'systemInstruction': {'parts': [{'text': system_instruction or live_audio._SYSTEM_PROMPT}]},
                           'inputAudioTranscription': {}, 'outputAudioTranscription': {}}}
        cfg = live_audio._live_config(model, system_instruction)
        if cfg.get('thinking_config'):
            setup['setup']['generationConfig']['thinkingConfig'] = {'thinkingLevel': cfg['thinking_config']['thinking_level']}
        res = await appbridge.request('live_oneshot', _json({'key': key, 'setup': setup, 'timeout_ms': 12000}), pcm)
        meta = json.loads(res.json)
        if meta.get('error'):
            raise RuntimeError(meta['error'])
        audio = _js_to_bytes(res.bytes) or b''
        out_text = (meta.get('output_text') or meta.get('text') or '').strip() or None
        in_text = (meta.get('input_text') or '').strip() or None
        if not audio and not out_text:
            raise RuntimeError('Gemini Live returned no audio/text before timeout')
        return (pcm16_to_wav(audio, meta.get('rate') or 24000) if audio else b''), out_text, in_text
    live_audio._run_one = _run_one
    live_audio.genai = True
    live_audio.types = True

    # Cloudflare FLUX: api.cloudflare.com has no CORS -> native HTTP on the main thread.
    async def generate_image_async(prompt, creds=None):
        creds = creds or image._available_credentials()
        if not creds:
            # Chuỗi 'CLOUDFLARE_API_TOKEN' để live_webapp dừng thử lại và hiện thông báo thiếu cấu hình
            raise RuntimeError('Thiếu CLOUDFLARE_API_TOKEN + Account ID (Cá nhân → Dịch vụ AI).')
        last = None
        for idx, token, account_id in creds:
            url = f'https://api.cloudflare.com/client/v4/accounts/{account_id}/ai/run/{config.CLOUDFLARE_IMAGE_MODEL}'
            import random
            form = {'prompt': prompt[:8000], 'width': '1024', 'height': '1024', 'seed': str(random.randint(0, 2147483647))}
            res = await appbridge.request('native_http', _json({'url': url, 'method': 'POST', 'multipart': form,
                                                                 'headers': {'Authorization': f'Bearer {token}'}, 'timeout_ms': 150000}), None)
            meta = json.loads(res.json)
            if meta.get('status') == 200:
                try:
                    data = json.loads(meta.get('body') or '{}')
                except Exception:
                    data = {}
                img = (data.get('result') or {}).get('image')
                if isinstance(img, str) and img:
                    if img.startswith('data:image') and ',' in img:
                        img = img.split(',', 1)[1]
                    raw = base64.b64decode(img)
                    if raw:
                        return raw
                last = RuntimeError('Cloudflare không trả dữ liệu ảnh hợp lệ.')
            else:
                last = RuntimeError(_cf_error(meta))
                image._mark_cooldown(idx)
        raise last or RuntimeError('Image generation failed')
    STATE['generate_image_async'] = generate_image_async

    async def lesson_image_async(content, level):
        return await generate_image_async(image.make_image_prompt(content, level))

    _ASYNC_OVERRIDES[image.generate_image] = generate_image_async
    _ASYNC_OVERRIDES[image.lesson_image] = lesson_image_async

    # Lời báo lỗi ảnh trả thẳng về trang Tạo bài / Học hôm nay
    try:
        from system import live_webapp as _lw
        _orig_gen = _lw._vip_generate_image

        async def _vip_generate_image(user_id, job_id, prompt):
            ok, msg = await _orig_gen(user_id, job_id, prompt)
            if not ok and msg and 'Cloudflare' in msg and 'quản trị' in msg:
                msg = CF_HELP_MSG
            return ok, msg
        _lw._vip_generate_image = _vip_generate_image
    except Exception as e:  # pragma: no cover
        print('[app] patch _vip_generate_image failed:', e)

    _tune_gemini_models()


_ASYNC_OVERRIDES = {}

# ---- Danh sách model Gemini (đối chiếu trang Deprecations của Google, 01/12/2026) ----
# Google tự chuyển model cũ sang model mới: gọi model cũ = gọi model mới → bỏ khỏi vòng thử để không gọi trùng.
GEMINI_ROUTED_TEXT = {'gemini-3.5-flash': 'gemini-3.6-flash', 'gemini-3.7-flash': 'gemini-3.8-flash'}
# Giọng đọc thế hệ 3.8 (bản chính thức) luôn được thử trước.
GEMINI_TTS_PREFERRED = ('gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts')
# Model đọc cũ Google tắt từ ngày này (sớm nhất): trước đó chỉ dùng khi 3.8 lỗi, sau đó bỏ hẳn.
GEMINI_TTS_LEGACY_UNTIL = {'gemini-3.1-flash-tts-preview': '2026-12-18', 'gemini-2.5-flash-preview-tts': '2026-12-18'}


def _today():
    return time.strftime('%Y-%m-%d')


def tune_text_models(models):
    models = list(dict.fromkeys(m.strip() for m in models if m and m.strip()))
    return [m for m in models if not (m in GEMINI_ROUTED_TEXT and GEMINI_ROUTED_TEXT[m] in models)]


def tune_tts_models(models, today=None):
    today = today or _today()
    models = list(dict.fromkeys(m.strip() for m in models if m and m.strip()))
    modern = [m for m in GEMINI_TTS_PREFERRED if m in models] + [m for m in models if m not in GEMINI_TTS_PREFERRED and m not in GEMINI_TTS_LEGACY_UNTIL]
    legacy = [m for m in models if m in GEMINI_TTS_LEGACY_UNTIL and today < GEMINI_TTS_LEGACY_UNTIL[m]]
    return (modern + legacy) if modern else (legacy or models)


def _tune_gemini_models():
    """Bot gốc trộn ngẫu nhiên 4 model đọc (2 model sắp bị tắt) và giữ 2 tên model đã được Google chuyển hướng.
    Trong app: giọng 3.8 luôn trước, model cũ chỉ là dự phòng tới ngày tắt; bỏ tên model bị chuyển hướng."""
    from system import config
    config.GEMINI_TEXT_MODELS[:] = tune_text_models(config.GEMINI_TEXT_MODELS) or list(config.GEMINI_TEXT_MODELS)
    config.GEMINI_TTS_MODELS[:] = tune_tts_models(config.GEMINI_TTS_MODELS)
    # tts.synthesize tự hỏi Google các model TTS đang có (ListModels) và xoay vòng mọi model × key × 2 cổng API.
    _log('Gemini text models:', ','.join(config.GEMINI_TEXT_MODELS), '| TTS:', ','.join(config.GEMINI_TTS_MODELS))


def _cf_error(meta):
    """Lỗi Cloudflare → câu dễ hiểu (giữ 'HTTP <mã>' để bot nhận biết lỗi không nên thử lại)."""
    st = meta.get('status')
    body = str(meta.get('body') or meta.get('error') or '')
    try:
        d = json.loads(body)
        errs = d.get('errors') or []
        msg = '; '.join(f"{e.get('code')}: {e.get('message')}" for e in errs if isinstance(e, dict)) or body
    except Exception:
        msg = body
    hint = ''
    if st in (401, 403) or '10000' in msg or 'Authentication' in msg:
        hint = 'Token sai hoặc thiếu quyền Workers AI. Tạo lại token bằng nút "Create a Workers AI API Token".'
    elif st == 404 or '7003' in msg or 'Could not route' in msg or 'No route' in msg:
        hint = 'Account ID không đúng (sao chép lại Account ID ở trang Workers AI).'
    elif st == 429 or '4006' in msg or 'neurons' in msg.lower() or 'limit' in msg.lower():
        hint = 'Đã hết hạn mức Workers AI miễn phí hôm nay, thử lại vào ngày mai.'
    elif not st:
        hint = 'Không kết nối được tới Cloudflare (kiểm tra Internet).'
    return f"Cloudflare HTTP {st or '—'}: {hint + ' ' if hint else ''}{msg[:220]}"


async def test_image(payload_json='{}'):
    """Nút "Thử tạo ảnh" trong tab Cá nhân: tạo một ảnh nhỏ bằng token/Account ID đang nhập, trả về ảnh thu nhỏ."""
    d = json.loads(payload_json or '{}')
    tok, acc = str(d.get('token') or '').strip(), str(d.get('account') or '').strip()
    gen = STATE.get('generate_image_async')
    if not gen:
        return _json({'ok': False, 'error': 'App chưa khởi động xong, thử lại sau vài giây.'})
    if not tok or not acc:
        return _json({'ok': False, 'error': 'Hãy nhập cả Cloudflare API token và Account ID.'})
    t0 = time.time()
    try:
        raw = await gen('A friendly cartoon red apple on a white kitchen table, soft daylight, simple educational illustration, no text', [(0, tok, acc)])
        from system import vip_lesson
        mime, _ext = vip_lesson.check_image(raw)
        thumb = raw
        try:
            import io
            from PIL import Image
            with Image.open(io.BytesIO(bytes(raw))) as im:
                size = im.size
                im = im.convert('RGB')
                im.thumbnail((320, 320))
                buf = io.BytesIO(); im.save(buf, 'JPEG', quality=82); thumb = buf.getvalue(); mime = 'image/jpeg'
        except Exception:
            size = None
        return _json({'ok': True, 'seconds': round(time.time() - t0, 1), 'bytes': len(raw), 'size': size,
                      'thumb': 'data:%s;base64,%s' % (mime, base64.b64encode(thumb).decode('ascii'))})
    except Exception as e:
        return _json({'ok': False, 'error': str(e)[:400], 'seconds': round(time.time() - t0, 1)})


_PENDING_KEYS = {}


def set_keys(payload_json):
    """Keys live in the app (localStorage); refresh the bot config lists in place."""
    d = json.loads(payload_json or '{}')
    if not STATE['ready'] and 'system.config' not in sys.modules:
        # config must only be imported after boot() has set the app environment
        _PENDING_KEYS.clear()
        _PENDING_KEYS.update(d)
        if str(d.get('first_name') or '').strip():
            STATE['first_name'] = str(d['first_name']).strip()[:60]
        return _json({'pending': True})
    from system import config
    gem = [k.strip() for k in d.get('gemini') or [] if isinstance(k, str) and len(k.strip()) >= 20]
    config.GEMINI_KEYS[:] = list(dict.fromkeys(gem))
    config.GROQ_KEYS[:] = [k.strip() for k in d.get('groq') or [] if isinstance(k, str) and k.strip()]
    cf = []
    for i, pair in enumerate(d.get('cloudflare') or []):
        tok, acc = str(pair.get('token') or '').strip(), str(pair.get('account') or '').strip()
        if tok and acc:
            cf.append((i, tok, acc))
    config.CLOUDFLARE_CREDENTIALS[:] = cf
    config.CLOUDFLARE_TOKENS[:] = [t for _, t, _ in cf]
    config.CLOUDFLARE_ACCOUNT_ID = cf[0][2] if cf else ''
    name = str(d.get('first_name') or '').strip()
    if name:
        STATE['first_name'] = name[:60]
        config.LOCAL_USER_NAME = STATE['first_name']
    return _json({'gemini': len(config.GEMINI_KEYS), 'groq': len(config.GROQ_KEYS), 'cloudflare': len(cf)})


# ------------------------------------------------------------------ routers
def _app_router():
    """Màn VIP của bản A: mọi tính năng mở bằng API key của người học, không có thanh toán."""
    from appchat import Router, F
    from appchat.filters import Command
    from appchat.types import InlineKeyboardMarkup, InlineKeyboardButton, WebAppInfo
    from system import config
    r = Router(name='app')
    base = config.WEBAPP_BASE_URL

    def text():
        return ('👑 <b>BẢN ỨNG DỤNG · MỞ KHÓA ĐẦY ĐỦ</b>\n\n'
                'Ứng dụng chạy hoàn toàn trên điện thoại của bạn, không cần máy chủ.\n'
                'Mọi tính năng VIP (giáo viên AI Live, phiên dịch Live, IELTS & SAT, hội thoại AI, tạo bài & hình ảnh, '
                '6000 từ Mindmap) đều mở bằng <b>Gemini API key của chính bạn</b>.\n\n'
                '🔑 Key chỉ lưu trên máy này. Lấy key miễn phí tại aistudio.google.com/apikey.')

    def markup():
        return InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text='🔑 Quản lý Gemini API key', web_app=WebAppInfo(url=f'{base}/webapp/api-key'))],
            [InlineKeyboardButton(text='🏠 Menu chính', callback_data='menu:home')],
        ])

    async def _show(c):
        await c.answer()
        try:
            await c.message.edit_text(text(), reply_markup=markup(), parse_mode='HTML')
        except Exception:
            await c.message.answer(text(), reply_markup=markup(), parse_mode='HTML')

    for data in ('menu:vip', 'vip:plans', 'vip:status', 'vip:last', 'vip:quota', 'vip:taobai'):
        r.callback_query(F.data == data)(_show)
    r.callback_query(F.data.startswith('vip:plan:'))(_show)
    r.callback_query(F.data.startswith('vip:check:'))(_show)

    @r.message(Command('vip'))
    async def cmd_vip(m):
        await m.answer(text(), reply_markup=markup(), parse_mode='HTML')

    @r.message(Command('taobai'))
    async def cmd_taobai(m):
        await m.answer('📝 <b>TẠO BÀI & HÌNH ẢNH</b>', parse_mode='HTML', reply_markup=InlineKeyboardMarkup(inline_keyboard=[
            [InlineKeyboardButton(text='📝 Mở Tạo bài & hình ảnh', web_app=WebAppInfo(url=f'{base}/webapp/taobai'))]]))

    def _unknown_command(m):
        t = (getattr(m, 'text', None) or '').strip()
        if not t.startswith('/') or len(t) < 2 or not KNOWN_COMMANDS:
            return False
        word = t[1:].split(maxsplit=1)[0].split('@', 1)[0].lower()
        return word not in KNOWN_COMMANDS

    @r.message(_unknown_command)
    async def cmd_unknown(m):
        word = (m.text or '').split(maxsplit=1)[0]
        await m.answer(f'🤔 Không có lệnh {word} trong ứng dụng.\n\nGõ /help để xem hướng dẫn, hoặc chọn bài ở Trang chủ.', parse_mode=None,
                       reply_markup=InlineKeyboardMarkup(inline_keyboard=[[InlineKeyboardButton(text='🏠 Menu chính', callback_data='menu:home')]]))

    @r.message(Command('backup'))
    async def cmd_backup(m):
        from system import backup
        res = await asyncio.to_thread(backup.backup_now, 'manual')
        await m.answer(f'💾 Đã sao lưu dữ liệu học tập trên máy.\n{res}', parse_mode=None)
    return r


KNOWN_COMMANDS = set()
DP = None
TRANSPORT = None
BOT = None
ROUTES = []


def _build_dispatcher():
    global DP, BOT
    import appchat
    from appchat import Dispatcher
    from commands import (home, lesson, speaking, writing, listening, roleplay, vocab, grammar, quiz,
                          settings, chat, review, vocab6000 as v6cmd)
    from system.middleware import ChatContextMiddleware
    dp = Dispatcher()
    # Router của app đứng đầu: xử lý các nút VIP (menu:vip, vip:*) và lệnh riêng của app.
    dp.include_router(_app_router())
    # Thứ tự các màn học (màn đứng trước được xử lý trước).
    for mod in (home, lesson, speaking, writing, listening, roleplay, v6cmd, vocab, grammar, quiz, settings):
        dp.include_router(mod.router)
    dp.include_router(review.router)
    dp.include_router(chat.router)
    dp.update.outer_middleware(ChatContextMiddleware())
    from appchat.filters import Command as _Cmd
    KNOWN_COMMANDS.clear()
    KNOWN_COMMANDS.update({'start', 'menu'})
    for _fn, _filters in dp.iter_handlers('message'):
        for _f in _filters:
            if isinstance(_f, _Cmd):
                KNOWN_COMMANDS.update(_f.commands)
    DP = dp
    BOT = appchat.Bot('local')


def _build_routes():
    from aiohttp import web
    from system import live_webapp
    app = web.Application()
    live_webapp.add_routes(app)
    for method, path, handler in app.router.routes:
        if not path.startswith('/api/'):
            continue
        names, rx = [], '^'
        for part in re.split(r'(\{[^}]+\})', path):
            if part.startswith('{'):
                inner = part[1:-1]
                name, _, pat = inner.partition(':')
                names.append(name)
                rx += f'(?P<{name}>{pat or "[^/]+"})'
            else:
                rx += re.escape(part)
        ROUTES.append((method, re.compile(rx + '$'), handler))


# ------------------------------------------------------------------ boot
def boot(meta_json):
    meta = json.loads(meta_json or '{}')
    for k, v in _APP_ENV.items():
        os.environ[k] = v
    os.environ['REVIEW_TZ_OFFSET'] = os.environ['VOCAB6000_TZ_OFFSET'] = str(meta.get('tz_offset', 7))
    sys.path[:0] = ['/app/shims', BOT_ROOT]
    os.chdir(BOT_ROOT)
    import appchat.types as T
    _apply_patches()
    from system import learner, billing, teacher_memory, vocab6000, vocab6000_smart, translator_history  # noqa
    learner.init_db()
    billing.init_db()
    teacher_memory.ensure_schema()
    vocab6000.init_db()
    vocab6000_smart.init_db()
    global TRANSPORT
    TRANSPORT = Transport(learner)
    T.TRANSPORT = TRANSPORT
    T.DEFAULT_PARSE_MODE = 'Markdown'
    sub = billing.get_subscription(LOCAL_USER_ID)
    if not billing.is_vip(LOCAL_USER_ID) or not sub or float(sub.get('expires_at') or 0) - time.time() < 3650 * 86400:
        billing.grant_vip(LOCAL_USER_ID, '1y', days=36500, granted_by=0)
    learner.get_student(LOCAL_USER_ID)
    learner.set_user_identity(LOCAL_USER_ID, username=None, display_name=STATE['first_name'], full_name=STATE['first_name'])
    _build_dispatcher()
    _build_routes()
    STATE['ready'] = True
    if _PENDING_KEYS:
        set_keys(_json(_PENDING_KEYS))
    return _json({'ok': True, 'version': APP_VERSION, 'user_id': LOCAL_USER_ID, 'routes': len(ROUTES)})


# --------------------------------------------------------- incoming updates
def learner_db():
    from system import learner
    return learner.db()


def _user():
    from appchat import types as T
    return T.User(id=LOCAL_USER_ID, is_bot=False, first_name=STATE['first_name'], username=None, language_code='vi')


def _chat():
    from appchat import types as T
    return T.Chat(id=LOCAL_USER_ID, type='private', first_name=STATE['first_name'])


async def handle_update(update_json, data=None):
    """Called by the worker for every chat action. Returns JSON summary."""
    from appchat import types as T
    u = json.loads(update_json)
    kind = u.get('kind')
    handled = False
    cb_id = ''
    try:
        if kind == 'message':
            text = str(u.get('text') or '')
            msg = T.Message(message_id=int(u.get('id') or 0), chat=_chat(), from_user=_user(), text=text, bot=BOT)
            handled = await DP.feed('message', msg)
        elif kind == 'voice':
            raw = _js_to_bytes(data) or b''
            fid = 'voice_' + uuid.uuid4().hex
            TRANSPORT.uploads = {k: v for k, v in list(TRANSPORT.uploads.items())[-5:]}
            TRANSPORT.uploads[fid] = raw
            voice = T.Voice(file_id=fid, file_unique_id=fid, duration=int(u.get('duration') or 1),
                            mime_type=_sniff_audio_mime(raw, 'audio/wav'), file_size=len(raw))
            msg = T.Message(message_id=int(u.get('id') or 0), chat=_chat(), from_user=_user(), voice=voice, bot=BOT)
            handled = await DP.feed('message', msg)
        elif kind in ('callback', 'tile'):
            cb_id = str(u.get('cb_id') or uuid.uuid4().hex)
            if kind == 'tile':
                # Home-screen tile = the same callback as the bot's main-menu button. The handler edits an
                # (invisible) anchor message, like any other screen of the app.
                c = learner_db()
                try:
                    cur = c.execute('INSERT INTO app_messages(chat_id,kind,text,parse_mode,created_at) VALUES(?,?,?,?,?)',
                                    (LOCAL_USER_ID, 'text', '⏳', None, time.time()))
                    c.commit()
                    u['message_id'] = cur.lastrowid
                finally:
                    c.close()
            row = TRANSPORT._row(u.get('message_id'))
            if row:
                message = TRANSPORT.make_message(TRANSPORT.view(row), BOT)
            else:
                message = T.Message(message_id=int(u.get('message_id') or 0), chat=_chat(), from_user=_user(), text=' ', bot=BOT)
            cb = T.CallbackQuery(id=cb_id, data=str(u.get('data') or ''), message=message, from_user=_user(), bot=BOT,
                                 chat_instance='local')
            handled = await DP.feed('callback_query', cb)
            if not cb._answered:
                await cb.answer()
        return _json({'ok': True, 'handled': bool(handled)})
    except Exception as exc:
        tb = traceback.format_exc()
        print(tb)
        if cb_id:
            appbridge.post('chat', _json({'op': 'cb_answer', 'cb_id': cb_id, 'text': None, 'alert': False}), None)
        return _json({'ok': False, 'error': f'{type(exc).__name__}: {exc}', 'trace': tb[-2000:]})


# ------------------------------------------------------------ HTTP (WebApp)
class _Headers(dict):
    def __init__(self, src):
        super().__init__({str(k).lower(): str(v) for k, v in (src or {}).items()})

    def get(self, k, d=None):
        return super().get(str(k).lower(), d)

    def __getitem__(self, k):
        return super().__getitem__(str(k).lower())

    def __contains__(self, k):
        return super().__contains__(str(k).lower())


class _Query(dict):
    def getall(self, k, d=None):
        v = self.get(k)
        return [v] if v is not None else (d or [])


class FakeRequest:
    def __init__(self, method, path, query, headers, body, match_info):
        self.method = method
        self.path = path
        self.query = _Query(query)
        self.rel_url = path
        self.headers = _Headers(headers)
        self._body = body or b''
        self.match_info = match_info
        self.content_length = len(self._body) if self._body else None
        self.can_read_body = bool(self._body)
        self.app = {}

    async def json(self):
        return json.loads(self._body.decode('utf-8') if self._body else 'null')

    async def text(self):
        return self._body.decode('utf-8', 'replace')

    async def read(self):
        return self._body


async def handle_http(req_json, body=None):
    """Dispatch an /api/* request to the bot's aiohttp handler. Returns JS [meta_json, Uint8Array]."""
    from pyodide.ffi import to_js
    meta, data = await _handle_http(req_json, body)
    return to_js([meta, to_js(bytes(data or b''))])


async def _handle_http(req_json, body=None):
    from aiohttp import web
    from urllib.parse import urlsplit, parse_qsl
    r = json.loads(req_json)
    method = str(r.get('method') or 'GET').upper()
    parts = urlsplit(r.get('url') or '/')
    path = parts.path
    query = dict(parse_qsl(parts.query, keep_blank_values=True))
    raw = _js_to_bytes(body) or b''
    handler, match = None, None
    for m, rx, h in ROUTES:
        mm = rx.match(path)
        if mm and (m == method or m == '*' or (m == 'GET' and method == 'HEAD')):
            handler, match = h, mm.groupdict()
            break
    if handler is None:
        return _json({'status': 404, 'headers': {'Content-Type': 'application/json'}}), json.dumps({'ok': False, 'message': 'Not found'}).encode()
    req = FakeRequest(method, path, query, r.get('headers') or {}, raw, match)
    try:
        resp = handler(req)
        if asyncio.iscoroutine(resp) or hasattr(resp, '__await__'):
            resp = await resp
    except web.HTTPException as exc:
        body = json.dumps({'ok': False, 'message': exc.text or exc.__class__.__name__}, ensure_ascii=False).encode()
        return _json({'status': exc.status, 'headers': {'Content-Type': 'application/json'}}), body
    except Exception as exc:
        print(traceback.format_exc())
        body = json.dumps({'ok': False, 'message': f'{type(exc).__name__}: {exc}'[:500]}, ensure_ascii=False).encode()
        return _json({'status': 500, 'headers': {'Content-Type': 'application/json'}}), body
    headers = dict(getattr(resp, 'headers', {}) or {})
    if isinstance(resp, web.FileResponse):
        with open(resp.path, 'rb') as f:
            data = f.read()
        ctype = headers.get('Content-Type') or _sniff_audio_mime(data, '') or _image_mime(data)
        headers['Content-Type'] = ctype
        return _json({'status': resp.status, 'headers': headers}), data
    payload = resp.body
    if isinstance(payload, str):
        payload = payload.encode('utf-8')
    headers.setdefault('Content-Type', (resp.content_type or 'application/json') + ('; charset=utf-8' if 'json' in (resp.content_type or 'json') or 'text' in (resp.content_type or '') else ''))
    return _json({'status': resp.status, 'headers': headers}), payload or b''


# ---------------------------------------------------------------- background
_TASKS = []


def start_background():
    """Vòng nền chạy khi app mở: sao lưu CSDL, nhắc ôn, gửi từ hằng ngày, phân tích phiên nói."""
    from system import backup, transcript_analysis
    from commands import review as review_commands, vocab6000 as v6cmd
    if _TASKS:
        return 'already'
    loop = asyncio.get_event_loop()
    bots = [BOT]

    async def guarded(name, coro_fn):
        try:
            await coro_fn()
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            print(f'[background] {name} stopped: {exc}')

    _TASKS.append(loop.create_task(guarded('db-backup', backup.run_loop)))
    _TASKS.append(loop.create_task(guarded('review-reminders', lambda: review_commands.reminder_loop(bots))))
    _TASKS.append(loop.create_task(guarded('vocab6000-daily-push', lambda: v6cmd.push_loop(bots))))
    if transcript_analysis.enabled():
        _TASKS.append(loop.create_task(guarded('transcript-analysis', transcript_analysis.run_loop)))
    return 'started'


def notification_plan():
    """Upcoming moments when the bot would message the learner (for Android notifications)."""
    out = {'push': None, 'review': None}
    try:
        from system import vocab6000 as v6
        st = v6.get_push(LOCAL_USER_ID)
        if st and st.get('enabled') and st.get('time'):
            out['push'] = {'time': st.get('time'), 'tz_offset': v6.TZ_OFFSET_HOURS, 'last_sent_day': st.get('last_sent_day')}
    except Exception as exc:
        out['push_error'] = str(exc)
    try:
        from system import review_coach as rc, learner
        settings = learner.get_user_account(LOCAL_USER_ID) or {}
        enabled = int(settings.get('notifications_enabled') if settings.get('notifications_enabled') is not None else 1)
        if rc.enabled() and enabled:
            out['review'] = {'hour': rc.REMINDER_HOUR, 'tz_offset': rc.TZ.utcoffset(None).total_seconds() / 3600}
    except Exception as exc:
        out['review_error'] = str(exc)
    return _json(out)


def dashboard():
    """Numbers for the home screen (all read from the bot's own tables)."""
    from system import learner, review_coach, vocab6000 as v6
    out = {'name': STATE['first_name']}
    try:
        st = learner.progress(LOCAL_USER_ID)
        out.update({k: st.get(k) for k in ('level', 'target_level', 'goal', 'streak', 'sessions', 'speaking', 'grammar',
                                             'vocabulary', 'listening', 'writing', 'vocab_count', 'mistakes')})
    except Exception as exc:
        out['error'] = str(exc)
    try:
        out['due'] = review_coach.due_counts(LOCAL_USER_ID)
    except Exception:
        out['due'] = {'total': 0}
    try:
        t = v6.today_session(LOCAL_USER_ID)
        rows = v6.progress_rows(LOCAL_USER_ID)
        out['v6'] = {'learned_today': t['learned_today'], 'quota': t['new_quota'], 'goal': t['goal'], 'due': len(t['due']),
                     'plan_day': t['plan_day'], 'started': sum(1 for r in rows if r['reviews'])}
    except Exception as exc:
        out['v6'] = {'error': str(exc)}
    return _json(out)


def insights():
    """Số liệu cho màn Tiến độ / Cá nhân của app (CHỈ ĐỌC các bảng sẵn có của bot, không ghi, không đổi schema).
    Mỗi khối có try riêng: bảng nào chưa có (người mới) thì khối đó rỗng, màn hình tự ẩn phần tương ứng."""
    from system import learner
    uid = LOCAL_USER_ID
    out = {'profile': {}, 'week': {}, 'weak': {}, 'today_lesson': None}
    week = 7 * 86400
    now = time.time()
    try:
        s = learner.get_student(uid) or {}
        out['profile'] = {k: s.get(k) for k in ('level', 'target_level', 'goal', 'teacher_style', 'correction_mode',
                                                 'explanation_language', 'language_support', 'daily_minutes')}
    except Exception as exc:
        out['profile_error'] = str(exc)

    def q(c, sql, args=()):
        try:
            return c.execute(sql, args).fetchall()
        except Exception:
            return []

    with learner.LOCK:
        c = learner.db()
        try:
            # Hoạt động theo kỹ năng: tuần này (0–7 ngày) và tuần trước (7–14 ngày)
            sources = {
                'vocabulary': ('vocab_events', 'created_at', ''),
                'grammar': ('grammar_events', 'created_at', ''),
                'listening': ('listening_attempts', 'completed_at', ''),
                'speaking': ('speaking_turns', 'created_at', ''),
                'writing': ('writing_attempts', 'submitted_at', ''),
                'lessons': ('lesson_history', 'created_at', ''),
                'mistakes': ('mistakes', 'created_at', ''),
            }
            acts, days = {}, set()
            for key, (table, col, _) in sources.items():
                rows = q(c, f'SELECT {col} AS t FROM {table} WHERE chat_id=? AND {col} IS NOT NULL AND {col}>=?', (uid, now - 2 * week))
                cur = sum(1 for r in rows if r['t'] >= now - week)
                acts[key] = {'this': cur, 'last': len(rows) - cur}
                if key != 'mistakes':
                    days.update(time.strftime('%Y-%m-%d', time.localtime(r['t'])) for r in rows if r['t'] >= now - week)
            out['week'] = {'activity': acts, 'active_days': len(days)}
            # Điểm yếu thật sự được ghi nhận
            out['weak']['vocab'] = [dict(r) for r in q(c, "SELECT word, meaning, wrong, correct FROM vocab WHERE chat_id=? AND (status='weak' OR wrong>correct) ORDER BY wrong DESC LIMIT 6", (uid,))]
            out['weak']['grammar'] = [dict(r) for r in q(c, "SELECT title, wrong, correct FROM grammar_topics WHERE chat_id=? AND (status='weak' OR wrong>correct) ORDER BY wrong DESC LIMIT 5", (uid,))]
            out['weak']['patterns'] = [dict(r) for r in q(c, "SELECT label, skill, error_type, occurrences, example_wrong, example_correct FROM mistake_patterns WHERE chat_id=? AND status NOT IN ('merged','mastered') ORDER BY occurrences DESC, last_seen_at DESC LIMIT 8", (uid,))]
            out['weak']['mistake_categories'] = [dict(r) for r in q(c, "SELECT COALESCE(NULLIF(category,''),'other') AS category, COUNT(*) AS n FROM mistakes WHERE chat_id=? GROUP BY 1 ORDER BY n DESC LIMIT 6", (uid,))]
            r = q(c, 'SELECT title, status, category FROM lesson_history WHERE chat_id=? AND lesson_date=? ORDER BY id DESC LIMIT 1', (uid, time.strftime('%Y-%m-%d')))
            out['today_lesson'] = dict(r[0]) if r else None
        finally:
            c.close()
    return _json(out)


def export_db():
    from system import learner
    c = learner.db()
    try:
        path = '/tmp/english_ai_tutor_backup.db'
        if os.path.exists(path):
            os.remove(path)
        import sqlite3
        dst = sqlite3.connect(path)
        c.backup(dst)
        dst.close()
    finally:
        c.close()
    with open(path, 'rb') as f:
        return f.read()


def import_db(data):
    from system import learner
    raw = _js_to_bytes(data)
    if not raw or raw[:16] != b'SQLite format 3\x00':
        raise ValueError('File không phải CSDL SQLite của English AI Tutor')
    import sqlite3
    tmp = '/tmp/import.db'
    with open(tmp, 'wb') as f:
        f.write(raw)
    src = sqlite3.connect(tmp)
    dst = learner.db()
    try:
        # Kho bài (IndexedDB của giao diện) lưu tin theo số thứ tự. Bản sao lưu cũ có số thứ tự thấp hơn:
        # nếu để nguyên, tin mới sẽ lấy lại số của bài đã lưu và ghi đè lên chúng. Giữ số tiếp nối số cũ.
        before = _last_message_id(dst)
        src.backup(dst)
        _ensure_app_tables(dst)
        if before > _last_message_id(dst):
            if dst.execute("SELECT 1 FROM sqlite_sequence WHERE name='app_messages'").fetchone():
                dst.execute("UPDATE sqlite_sequence SET seq=? WHERE name='app_messages'", (before,))
            else:
                dst.execute("INSERT INTO sqlite_sequence(name, seq) VALUES('app_messages', ?)", (before,))
        dst.commit()
    finally:
        dst.close()
        src.close()
    return 'ok'
