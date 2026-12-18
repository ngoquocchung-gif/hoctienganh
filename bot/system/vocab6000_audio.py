import base64
import hashlib
import io
import json
import re
import threading
import time
import wave

from system import config, learner, tts, vocab6000 as v6
from system.community_library import BACKOFF, MAX_ATTEMPTS, NO_RETRY, QUOTA_ERRORS

ACCENTS = ('us', 'uk')
LANG = {'us': 'en-US', 'uk': 'en-GB'}
KEY_RE = re.compile(r'^d(\d{3})(us|uk)([0-9a-f]{12})$')
LEAD_MS = 200
GAP_MS = 450
TAIL_MS = 300
PAD_WIN = 3
MIN_WORD_MS = 120
MAX_WORD_MS = 3200
MAX_BYTES = 6 * 1024 * 1024
MAX_DAYS = 3
SYNTH_TRIES = 2

SCHEMA = '''
CREATE TABLE IF NOT EXISTS v6_list_audio(
  key TEXT PRIMARY KEY, day INTEGER NOT NULL, accent TEXT NOT NULL, word_ids TEXT NOT NULL, segs TEXT NOT NULL DEFAULT '[]',
  voice TEXT NOT NULL DEFAULT '', path TEXT NOT NULL, bytes INTEGER NOT NULL DEFAULT 0, duration_ms INTEGER NOT NULL DEFAULT 0,
  origin TEXT NOT NULL DEFAULT 'created', cloud_status TEXT NOT NULL DEFAULT '', cloud_attempts INTEGER NOT NULL DEFAULT 0,
  cloud_next_retry REAL NOT NULL DEFAULT 0, created_at REAL NOT NULL);
CREATE TABLE IF NOT EXISTS v6_word_clip(
  word_id TEXT NOT NULL, accent TEXT NOT NULL, key TEXT NOT NULL, start_ms INTEGER NOT NULL, end_ms INTEGER NOT NULL,
  PRIMARY KEY(word_id, accent));
CREATE INDEX IF NOT EXISTS idx_v6_word_clip_key ON v6_word_clip(key);
'''
_INIT = False
_INIT_LOCK = threading.Lock()
_BUILD_LOCK = threading.Lock()


def init_db():
    global _INIT
    key = str(getattr(learner, 'DB_PATH', ''))
    if _INIT == key:
        return
    with _INIT_LOCK:
        if _INIT == key:
            return
        c = learner.db()
        try:
            c.executescript(SCHEMA)
            c.commit()
        finally:
            c.close()
        _INIT = key


def _conn():
    init_db()
    return learner.db()


def _dir():
    d = config.DATA_DIR / 'v6_list_audio'
    d.mkdir(parents=True, exist_ok=True)
    return d


def accent_of(chat_id):
    a = str(v6.get_settings(chat_id).get('accent') or 'us')
    return a if a in ACCENTS else 'us'


def day_ids(day):
    days = v6.plan()['days']
    day = int(day)
    if not 1 <= day <= len(days):
        raise ValueError('day')
    return [x for x in days[day - 1]['new'] if v6.word(x)]


def key_for(day, accent):
    if accent not in ACCENTS:
        raise ValueError('accent')
    digest = hashlib.sha256(','.join(day_ids(day)).encode('utf-8')).hexdigest()[:12]
    return f'd{int(day):03d}{accent}{digest}'


def parse_key(key):
    m = KEY_RE.match(str(key or ''))
    if not m:
        return None
    try:
        day, accent = int(m.group(1)), m.group(2)
        return (day, accent) if key_for(day, accent) == key else None
    except ValueError:
        return None


def days_for(word_ids):
    out = []
    for wid in word_ids:
        d = v6.word_day(wid)
        if d and d not in out:
            out.append(d)
    return out


def speech_text(words):
    return '. <long pause> '.join(words) + '.'


def _wav(pcm, rate, channels):
    buf = io.BytesIO()
    with wave.open(buf, 'wb') as w:
        w.setnchannels(channels)
        w.setsampwidth(2)
        w.setframerate(rate)
        w.writeframes(bytes(pcm))
    return buf.getvalue()


def duration_ms(data):
    read = tts.read_pcm(data)
    if not read:
        return 0
    frames, (rate, channels) = read
    return round(len(frames) / (2 * channels) * 1000 / rate)


def split_words(data, words):
    read = tts.read_pcm(data)
    if not read or not words:
        return None
    frames, (rate, channels) = read
    found = tts.pause_bounds(frames, rate, channels, list(words), min_gap=8, min_cut=12)
    if not found:
        return None
    bounds, win, n = found
    frame = 2 * channels
    pieces = [frames[max(0, a - PAD_WIN) * win * frame:min(n, b + PAD_WIN) * win * frame] for a, b in bounds]
    for p in pieces:
        ms = len(p) / frame * 1000 / rate
        if not MIN_WORD_MS <= ms <= MAX_WORD_MS:
            return None

    def silence(ms):
        return bytes(round(rate * ms / 1000) * frame)

    out = bytearray(silence(LEAD_MS))
    segs = []
    for i, p in enumerate(pieces):
        start = len(out) // frame
        out += p
        segs.append([round(start * 1000 / rate), round(len(out) // frame * 1000 / rate)])
        out += silence(GAP_MS if i < len(pieces) - 1 else TAIL_MS)
    return _wav(out, rate, channels), segs, round(len(out) // frame * 1000 / rate)


def _row(r):
    if not r:
        return None
    d = dict(r)
    d['word_ids'] = json.loads(d.get('word_ids') or '[]')
    d['segs'] = json.loads(d.get('segs') or '[]')
    return d


def _drop(c, key):
    c.execute('DELETE FROM v6_word_clip WHERE key=?', (key,))
    c.execute('DELETE FROM v6_list_audio WHERE key=?', (key,))


def get(key):
    c = _conn()
    try:
        rec = _row(c.execute('SELECT * FROM v6_list_audio WHERE key=?', (str(key or ''),)).fetchone())
        if rec and not _path(rec).exists():
            _drop(c, rec['key'])
            c.commit()
            rec = None
        return rec
    finally:
        c.close()


def _path(rec):
    return _dir() / f"{rec['key']}.wav"


def read_audio(key):
    rec = get(key)
    return _path(rec).read_bytes() if rec else None


def file_path(key):
    rec = get(key)
    return _path(rec) if rec else None


def save(key, day, accent, ids, data, segs, voice='', origin='created', now=None):
    now = time.time() if now is None else now
    status = 'published' if origin == 'downloaded' else ('' if segs else 'skip')
    path = _dir() / f'{key}.wav'
    path.write_bytes(data)
    c = _conn()
    try:
        _drop(c, key)
        c.execute('''INSERT INTO v6_list_audio(key,day,accent,word_ids,segs,voice,path,bytes,duration_ms,origin,cloud_status,created_at)
                     VALUES(?,?,?,?,?,?,?,?,?,?,?,?)''',
                  (key, int(day), accent, json.dumps(list(ids)), json.dumps(segs), str(voice or '')[:60], path.name, len(data),
                   duration_ms(data), origin, status, now))
        for wid, (s, e) in zip(ids, segs or []):
            c.execute('INSERT OR REPLACE INTO v6_word_clip(word_id,accent,key,start_ms,end_ms) VALUES(?,?,?,?,?)', (wid, accent, key, int(s), int(e)))
        c.commit()
    finally:
        c.close()
    return get(key)


def ensure(day, accent, synth=None):
    key = key_for(day, accent)
    rec = get(key)
    if rec:
        return rec
    with _BUILD_LOCK:
        rec = get(key)
        if rec:
            return rec
        ids = day_ids(day)
        words = [v6.word(x)['word'] for x in ids]
        synth = synth or tts.synthesize
        built, data, voice = None, None, ''
        for _ in range(SYNTH_TRIES):
            data, voice = synth(speech_text(words), LANG[accent])
            built = split_words(data, words)
            if built:
                break
            config.logger.warning('[Vocab6000] list audio %s: không tách được từng từ, tạo lại', key)
        if built:
            data, segs, _ = built
        else:
            segs = []
        return save(key, day, accent, ids, data, segs, voice, 'created')


def clips(word_ids=None):
    c = _conn()
    try:
        if word_ids:
            ids = list(dict.fromkeys(str(x) for x in word_ids))[:400]
            rows = c.execute(f"SELECT * FROM v6_word_clip WHERE word_id IN ({','.join('?' * len(ids))})", ids).fetchall()
        else:
            rows = c.execute('SELECT * FROM v6_word_clip').fetchall()
    finally:
        c.close()
    live = {k: bool(get(k)) for k in {r['key'] for r in rows}}
    out = {}
    for r in rows:
        if live[r['key']]:
            out.setdefault(r['word_id'], {})[r['accent']] = {'key': r['key'], 's': r['start_ms'], 'e': r['end_ms']}
    return out


def missing_keys(word_ids, accent):
    out = []
    for day in days_for(word_ids)[:MAX_DAYS]:
        key = key_for(day, accent)
        if not get(key):
            out.append({'key': key, 'day': day, 'accent': accent})
    return out


def message_meta(rec):
    words = []
    for i, wid in enumerate(rec['word_ids']):
        w = v6.word(wid)
        item = {'id': wid, 'w': w['word'] if w else wid}
        if i < len(rec['segs']):
            item['s'], item['e'] = rec['segs'][i]
        words.append(item)
    return {'v6list': {'key': rec['key'], 'day': rec['day'], 'accent': rec['accent'], 'words': words}}


def _valid_segs(segs, count, total_ms):
    if not isinstance(segs, list) or len(segs) != count:
        return False
    last = -1
    for seg in segs:
        if not (isinstance(seg, (list, tuple)) and len(seg) == 2 and all(isinstance(x, int) for x in seg)):
            return False
        s, e = seg
        if s < last or not MIN_WORD_MS // 2 <= e - s <= MAX_WORD_MS + 400 or e > total_ms + 50:
            return False
        last = e
    return True


def import_shared(meta, data, now=None):
    meta = meta if isinstance(meta, dict) else {}
    parsed = parse_key(meta.get('key'))
    if not parsed:
        raise ValueError('key')
    day, accent = parsed
    ids = day_ids(day)
    if list(meta.get('word_ids') or []) != ids:
        raise ValueError('word_ids')
    if not data or len(data) > MAX_BYTES or not tts.read_pcm(data):
        raise ValueError('audio')
    segs = [[int(x) for x in s] if isinstance(s, (list, tuple)) and all(isinstance(x, (int, float)) for x in s) else s for s in (meta.get('segs') or [])]
    if not _valid_segs(segs, len(ids), duration_ms(data)):
        raise ValueError('segs')
    have = get(meta['key'])
    if have:
        return have
    return save(meta['key'], day, accent, ids, data, segs, str(meta.get('voice') or '')[:60], 'downloaded', now)


def outbox(limit=1, now=None):
    now = time.time() if now is None else now
    c = _conn()
    try:
        rows = [_row(r) for r in c.execute("""SELECT * FROM v6_list_audio WHERE origin='created' AND cloud_status='' AND cloud_next_retry<=?
                                              ORDER BY created_at LIMIT ?""", (now, max(1, min(3, int(limit))))).fetchall()]
    finally:
        c.close()
    out = []
    for r in rows:
        path = _path(r)
        if not path.exists():
            get(r['key'])
            continue
        out.append({'key': r['key'], 'day': r['day'], 'accent': r['accent'], 'word_ids': r['word_ids'], 'segs': r['segs'],
                    'voice': r['voice'], 'duration_ms': r['duration_ms'], 'mime': 'audio/wav',
                    'data': base64.b64encode(path.read_bytes()).decode('ascii')})
    return out


def _next_midnight(now):
    return (int(now // 86400) + 1) * 86400


def record_result(key, result, now=None):
    now = time.time() if now is None else now
    result = result if isinstance(result, dict) else {}
    err = str(result.get('error') or '')
    c = _conn()
    try:
        row = c.execute('SELECT * FROM v6_list_audio WHERE key=?', (str(key or ''),)).fetchone()
        if not row:
            return None
        attempts = int(row['cloud_attempts'] or 0) + 1
        fields = {'cloud_attempts': attempts}
        if result.get('ok') or err == 'duplicate':
            fields.update(cloud_status='published', cloud_next_retry=0)
        elif err in QUOTA_ERRORS:
            fields.update(cloud_status='quota_full', cloud_next_retry=0)
        elif err in NO_RETRY and err != 'pending_review':
            fields.update(cloud_status='rejected', cloud_next_retry=0)
        elif err == 'daily_limit':
            fields.update(cloud_attempts=attempts - 1, cloud_next_retry=_next_midnight(now))
        elif err == 'rate_limited':
            fields.update(cloud_attempts=attempts - 1, cloud_next_retry=now + 3600)
        elif err in ('paused', 'disabled', 'network_error'):
            fields.update(cloud_attempts=attempts - 1, cloud_next_retry=now + (6 * 3600 if err == 'paused' else 600))
        elif attempts >= MAX_ATTEMPTS:
            fields.update(cloud_status='failed', cloud_next_retry=0)
        else:
            fields.update(cloud_next_retry=now + BACKOFF[min(attempts - 1, len(BACKOFF) - 1)])
        sets = ', '.join(f'{k}=?' for k in fields)
        c.execute(f'UPDATE v6_list_audio SET {sets} WHERE key=?', (*fields.values(), row['key']))
        c.commit()
        out = _row(c.execute('SELECT * FROM v6_list_audio WHERE key=?', (row['key'],)).fetchone())
        return {k: out[k] for k in ('key', 'cloud_status', 'cloud_attempts', 'cloud_next_retry')}
    finally:
        c.close()
