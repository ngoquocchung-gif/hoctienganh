#!/usr/bin/env python3
import array
import asyncio
import base64
import io
import json
import math
import random
import sys
import tempfile
import types
import wave
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
TMP = Path(tempfile.mkdtemp(prefix='v6audio_'))
sys.dont_write_bytecode = True
sys.path[:0] = [str(APP / 'bot'), str(APP / 'pyshims')]
sys.modules.setdefault('appbridge', types.ModuleType('appbridge'))

import logging
logging.disable(logging.CRITICAL)
from system import config, learner

learner.DB_PATH = TMP / 'test.db'
learner._DB_INITIALIZED = False
config.DATA_DIR = TMP / 'data'
config.GEMINI_KEYS = []
learner.init_db()

from system import tts, vocab6000 as v6, vocab6000_audio as la, vocab6000_audio_web as web_api

results = []


def check(ok, msg, extra=''):
    results.append(bool(ok))
    print(('  ✓ ' if ok else '  ✗ ') + msg + (f'  [{extra}]' if extra and not ok else ''))


RATE = 24000


def wav_of(samples, rate=RATE):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(array.array('h', samples).tobytes())
    return buf.getvalue()


def speech(words, gap_ms=650, seed=7, inner_dip=True):
    rnd = random.Random(seed)
    out, truth = [], []
    out += [0] * int(RATE * 0.3)
    for i, word in enumerate(words):
        dur = 0.22 + 0.055 * len(word)
        start = len(out)
        for k, part in enumerate(word.split(' ')):
            if k:
                out += [rnd.randint(-40, 40) for _ in range(int(RATE * 0.09))] if inner_dip else []
            n = int(RATE * dur * max(1, len(part)) / max(1, len(word.replace(' ', ''))))
            out += [int(9000 * math.sin(j / 7.0) * (0.6 + 0.4 * rnd.random())) for j in range(n)]
        truth.append((start * 1000 // RATE, len(out) * 1000 // RATE))
        if i < len(words) - 1:
            out += [rnd.randint(-30, 30) for _ in range(int(RATE * gap_ms / 1000))]
    out += [0] * int(RATE * 0.4)
    return wav_of(out), truth


calls = []


def fake_synth(text, lang):
    calls.append((text, lang))
    words = [x.strip(' .') for x in text.split('<long pause>')]
    return speech(words)[0], 'Achernar'


def flat_synth(text, lang):
    calls.append((text, lang))
    return wav_of([int(8000 * math.sin(j / 5.0)) for j in range(RATE * 8)]), 'Kore'


def loud_at(data, ms):
    frames, (rate, ch) = tts.read_pcm(data)
    s = array.array('h')
    s.frombytes(frames)
    i = int(rate * ms / 1000)
    win = s[max(0, i - 120):i + 120]
    return max(abs(x) for x in win) if win else 0


print('== khóa theo ngày lộ trình (dùng chung mọi ngôn ngữ giải thích)')
ids1 = la.day_ids(1)
k1 = la.key_for(1, 'us')
check(len(ids1) == 20, 'ngày 1 của lộ trình có đúng 20 từ', len(ids1))
check(la.KEY_RE.match(k1) and la.parse_key(k1) == (1, 'us'), 'khóa audio = ngày + giọng + băm danh sách từ', k1)
check(la.key_for(1, 'uk') != k1 and la.parse_key(la.key_for(1, 'uk')) == (1, 'uk'), 'Anh-Anh và Anh-Mỹ là hai audio riêng')
check(la.parse_key(k1[:-1] + ('0' if k1[-1] != '0' else '1')) is None, 'khóa sai băm bị từ chối')
check('vi' not in k1 and 'support' not in json.dumps(la.message_meta({'key': k1, 'day': 1, 'accent': 'us', 'word_ids': ids1, 'segs': []})), 'khóa và dữ liệu không chứa ngôn ngữ giải thích')
check(la.days_for(ids1[5:] + la.day_ids(2)[:3]) == [1, 2], 'danh sách 20 từ trải 2 ngày → 2 audio theo thứ tự')

print('== tạo audio, căn từng từ')
words1 = [v6.word(x)['word'] for x in ids1]
_, truth = speech(words1)
rec = la.ensure(1, 'us', fake_synth)
check(len(calls) == 1 and calls[0][1] == 'en-US' and calls[0][0].count('<long pause>') == 19, '1 lần gọi TTS, 20 từ ngăn bằng khoảng nghỉ dài', calls[:1])
check(rec and len(rec['segs']) == 20 and rec['cloud_status'] == '' and rec['origin'] == 'created', 'tách được đủ 20 đoạn, chờ gửi lên cộng đồng', rec and len(rec['segs']))
data = la.read_audio(k1)
segs = rec['segs']
check(all(a[1] <= b[0] for a, b in zip(segs, segs[1:])), 'các đoạn nối tiếp, không chồng lên nhau')
check(all(max(loud_at(data, s + (e - s) * k // 4) for k in (1, 2, 3)) > 2000 for s, e in segs), 'mỗi đoạn là tiếng nói của đúng một từ (bấm từ nào phát đúng từ đó)')
gaps = [b[0] - a[1] for a, b in zip(segs, segs[1:])]
check(all(gap >= la.GAP_MS - 5 for gap in gaps) and all(loud_at(data, (a[1] + b[0]) // 2) < 300 for a, b in zip(segs, segs[1:])), 'giữa hai từ là khoảng lặng đều nhau', gaps[:3])
lens_ok = all(abs((e - s) - (t[1] - t[0]) - 2 * la.PAD_WIN * 20) <= 40 for (s, e), t in zip(segs, truth))
check(lens_ok, 'độ dài từng đoạn khớp độ dài từ gốc (+ đệm 60 ms hai đầu, kể cả từ 2 chữ như "last name")')
rec2 = la.ensure(1, 'us', fake_synth)
check(len(calls) == 1 and rec2['key'] == k1, 'bấm lại "Nghe cả danh sách" dùng audio đã có, không gọi TTS lần nữa')
clips = la.clips(ids1[:3])
check(set(clips) == set(ids1[:3]) and clips[ids1[0]]['us']['key'] == k1 and clips[ids1[0]]['us']['s'] == segs[0][0], 'chỉ mục từ → đoạn cho thẻ học từng từ')
meta = la.message_meta(rec)['v6list']
check(meta['key'] == k1 and len(meta['words']) == 20 and meta['words'][3]['w'] == words1[3] and meta['words'][3]['s'] == segs[3][0], 'tin nhắn audio kèm danh sách từ + mốc thời gian')
check(la.missing_keys(ids1 + la.day_ids(2)[:2], 'us') == [{'key': la.key_for(2, 'us'), 'day': 2, 'accent': 'us'}], 'chỉ báo thiếu audio của ngày chưa có')

print('== không tách được → vẫn có audio nghe cả bài, không gửi cộng đồng')
calls.clear()
rec3 = la.ensure(2, 'us', flat_synth)
check(len(calls) == la.SYNTH_TRIES, 'thử tạo lại 1 lần khi không tách được từng từ', len(calls))
check(rec3['segs'] == [] and rec3['cloud_status'] == 'skip' and not la.clips(la.day_ids(2)), 'không có đoạn → không ghi chỉ mục, không gửi lên cộng đồng')
check(la.message_meta(rec3)['v6list']['words'][0].get('s') is None, 'tin nhắn vẫn có danh sách từ nhưng không có mốc thời gian')

print('== hàng chờ gửi lên cộng đồng')
box = la.outbox(3)
check([x['key'] for x in box] == [k1] and box[0]['word_ids'] == ids1 and base64.b64decode(box[0]['data'])[:4] == b'RIFF', 'chỉ audio đã tách đoạn mới vào hàng chờ')
r = la.record_result(k1, {'ok': False, 'error': 'network_error'})
check(r['cloud_status'] == '' and r['cloud_attempts'] == 0 and r['cloud_next_retry'] > 0, 'mất mạng → thử lại sau, không tính lần')
r = la.record_result(k1, {'ok': False, 'error': 'audio_quota_full'})
check(r['cloud_status'] == 'quota_full', 'kho chung đầy → dừng gửi')
r = la.record_result(k1, {'ok': False, 'error': 'duplicate'})
check(r['cloud_status'] == 'published' and la.outbox(3) == [], 'đã có người gửi trước → coi như đã lên cộng đồng')

print('== nhận audio của người khác (mọi ngôn ngữ dùng chung)')
ids3 = la.day_ids(3)
w3 = [v6.word(x)['word'] for x in ids3]
d3, truth3 = speech(w3, seed=3)
built = la.split_words(d3, w3)
k3 = la.key_for(3, 'uk')
good = {'key': k3, 'day': 3, 'accent': 'uk', 'word_ids': ids3, 'segs': built[1], 'voice': 'Kore'}
bad = []
for name, m in [('khóa sai', dict(good, key=k3[:-2] + '00')), ('thiếu từ', dict(good, word_ids=ids3[:-1])),
                ('đoạn sai', dict(good, segs=built[1][:-1])), ('đoạn chồng nhau', dict(good, segs=[[0, 900]] * 20))]:
    try:
        la.import_shared(m, built[0])
        bad.append(name)
    except ValueError:
        pass
try:
    la.import_shared(good, b'not audio')
    bad.append('không phải WAV')
except ValueError:
    pass
check(not bad, 'từ chối audio cộng đồng sai khóa/thiếu từ/đoạn sai/không phải WAV', bad)
rec4 = la.import_shared(good, built[0])
check(rec4['origin'] == 'downloaded' and rec4['cloud_status'] == 'published' and la.clips([ids3[0]])[ids3[0]]['uk']['key'] == k3, 'audio tải về được dùng ngay cho thẻ học, không gửi lại')

print('== API cho WebApp 6000 từ và app')


class Req:
    def __init__(self, query=None, body=None, match=None):
        self.query = query or {}
        self._b = body
        self.match_info = match or {}
        self.method = 'GET' if body is None else 'POST'
        self.content_length = len(json.dumps(body)) if body is not None else None

    async def json(self):
        return self._b


def call(fn, **kw):
    r = asyncio.run(fn(Req(**kw)))
    if getattr(r, 'path', None):
        return r.status, Path(r.path).read_bytes(), r.headers
    return r.status, json.loads(r.body if isinstance(r.body, str) else r.body.decode()), r.headers


st, j, _ = call(web_api.api_clips, query={'ids': ','.join(ids1[:2] + la.day_ids(4)[:1])})
check(st == 200 and set(j['clips']) == set(ids1[:2]) and [x['day'] for x in j['want']] == [4], 'GET /api/v6/word_audio: đoạn có sẵn + ngày cần tải từ cộng đồng', j.get('want'))
st, body, hdr = call(web_api.api_file, match={'key': k1})
check(st == 200 and body[:4] == b'RIFF' and hdr.get('Content-Type') == 'audio/wav', 'GET /api/v6/list_audio/{key} trả file WAV')
st, j, _ = call(web_api.api_file, match={'key': '../../etc'})
check(st == 404, 'khóa lạ → 404, không đọc file ngoài thư mục')
ids5 = la.day_ids(5)
d5 = speech([v6.word(x)['word'] for x in ids5], seed=5)[0]
b5 = la.split_words(d5, [v6.word(x)['word'] for x in ids5])
st, j, _ = call(web_api.api_import, body={'meta': {'key': la.key_for(5, 'us'), 'word_ids': ids5, 'segs': b5[1]}, 'wav_b64': base64.b64encode(b5[0]).decode()})
check(st == 200 and j['words'] == 20, 'POST /api/v6/list_audio/import nhận audio cộng đồng', j)
st, j, _ = call(web_api.api_import, body={'meta': {'key': la.key_for(6, 'us'), 'word_ids': la.day_ids(6), 'segs': b5[1]}, 'wav_b64': 'xx$$'})
check(st == 400, 'base64 hỏng → 400')
la.record_result(k1, {'ok': True})
st, j, _ = call(web_api.api_outbox, query={'limit': '2'})
check(st == 200 and j['items'] == [], 'GET /api/v6/list_audio/outbox rỗng khi đã gửi hết')
(config.DATA_DIR / 'v6_list_audio' / f'{k3}.wav').unlink()
check(la.get(k3) is None and not la.clips([ids3[0]]), 'file audio mất (khôi phục sao lưu) → tự dọn chỉ mục, thẻ học quay về giọng máy')

print('== nút "Nghe cả danh sách" trong tin Từ vựng hôm nay')
from appchat import types as T
from commands import vocab6000 as cmd


class Msg:
    def __init__(self):
        self.chat = types.SimpleNamespace(id=config.LOCAL_USER_ID)
        self.sent = []

    async def answer_audio(self, audio, caption=None, **kw):
        self.sent.append({'name': audio.filename, 'data': T._file_bytes(audio), 'caption': caption, **kw})


class Cb:
    def __init__(self, data):
        self.data = data
        self.message = Msg()
        self.alerts = []

    async def answer(self, text=None, show_alert=False, **kw):
        self.alerts.append((text, show_alert))


tts.synthesize = fake_synth
calls.clear()
cb = Cb('v6:listaudio')
asyncio.run(cmd.cb(cb))
sent = cb.message.sent
today_ids = [w['id'] for w in v6.daily_words(config.LOCAL_USER_ID)['words']]
k_today = la.key_for(v6.word_day(today_ids[0]), la.accent_of(config.LOCAL_USER_ID))
check(len(sent) == 1 and sent[0]['name'] == f'v6list-{k_today}.wav' and sent[0]['data'][:4] == b'RIFF', 'gửi 1 audio cho 20 từ của ngày lộ trình hôm nay', [x['name'] for x in sent])
m = (sent[0].get('meta') or {}).get('v6list') if sent else {}
check(m and [w['id'] for w in m['words']] == la.day_ids(m['day']) and all('s' in w for w in m['words']), 'tin nhắn mang danh sách từ + mốc thời gian để bấm từng từ')
check(not cb.alerts and len(calls) == 0, 'ngày 1 đã có audio → không gọi TTS', (cb.alerts, len(calls)))

print(f'\n{sum(results)}/{len(results)} passed')
sys.exit(0 if all(results) else 1)
