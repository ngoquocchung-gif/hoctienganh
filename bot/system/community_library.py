import copy
import hashlib
import json
import re
import time

from system import config, i18n, language

SCHEMA_VERSION = 1
LEVELS = ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
CONTENT_TYPES = ('lesson', 'listening', 'speaking', 'writing', 'grammar', 'quiz', 'dialogue', 'exam')
RESOURCES = {'lesson': ('image', 'audio'), 'listening': ('audio',), 'speaking': ('audio',), 'dialogue': ('image', 'audio'),
             'writing': (), 'grammar': (), 'quiz': (), 'exam': ()}
EXAM_LEVELS = ('B1', 'B2', 'C1', 'C2')
MIN_QUALITY = 50
MAX_MASTER_BYTES = 240 * 1024
MIN_ENGLISH_CHARS = 120
BACKOFF = (60, 300, 1800, 7200, 43200, 86400)
MAX_ATTEMPTS = len(BACKOFF)
NO_RETRY = {'invalid_content', 'invalid_locale', 'too_large', 'invalid_request', 'forbidden', 'pending_review'}
QUOTA_ERRORS = {'quota_full', 'category_quota_full', 'level_quota_full', 'locale_quota_full', 'audio_quota_full', 'image_quota_full'}
STATUSES = ('local_only', 'sync_pending', 'published', 'duplicate', 'rejected', 'quota_full', 'failed', 'not_eligible')

DROP_KEYS = {
    'audio_timeline', 'audioTimeline', 'audio_script', 'audio_script_version', 'voice_profile', 'voiceProfile', 'audio', 'audioBlob',
    'image', 'image_url', 'image_path', 'image_status', 'image_error', 'image_prompt', 'audio_main_path', 'audio_en_path', 'audio_vi_path',
    'audio_main_url', 'audio_en_url', 'audio_vi_url', 'job_id', 'jobId', 'user_id', 'chat_id', 'student', 'learner', 'learner_name',
    'personal', 'personal_block', 'personal_note', 'brief', 'why_vi', 'for_you', 'progress', 'score', 'scores', 'picks', 'submission',
    'feedback', 'evaluation', 'correction', 'corrections', 'history', 'created_at', 'updated_at', 'usage_count', 'last_used_at',
    'support_lang', 'session_id', 'attempt_id', 'user_answer', 'user_answers', 'transcript_user', 'recording', 'cloud', 'community',
    'personal_plan', 'recall_items',
}
PLACEHOLDER_NAMES = {'bạn', 'you', 'learner', 'student', 'user', 'học viên', 'người học'}

_SUPPORT_KEY = re.compile(r'_vi$')
_PRIVATE = (
    ('email', re.compile(r'[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}', re.I)),
    ('api_key', re.compile(r'AIza[0-9A-Za-z_\-]{20,}')),
    ('api_key', re.compile(r'\bsk-[A-Za-z0-9]{20,}')),
    ('api_key', re.compile(r'\bgsk_[A-Za-z0-9]{20,}')),
    ('token', re.compile(r'\b(?:bearer|token|access_token|api[_-]?key)\s*[:=]\s*[A-Za-z0-9._\-]{16,}', re.I)),
    ('url_secret', re.compile(r'[?&](?:key|token|sig|signature)=[A-Za-z0-9._\-]{12,}', re.I)),
)
_FAKE_MAIL = re.compile(r'@(?:[\w-]+\.)*(?:example\.(?:com|net|org)|[\w-]+\.(?:example|test|invalid))$', re.I)
_STOP = {'the', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'on', 'at', 'is', 'are', 'i', 'you', 'it', 'for', 'with', 'be', 'this', 'that',
         'do', 'can', 'my', 'your', 'we', 'he', 'she', 'they'}
_SCRIPT = {
    'Jpan': re.compile(r'[぀-ヿ一-鿿]'), 'Kore': re.compile(r'[가-힯ᄀ-ᇿ]'),
    'Hans': re.compile(r'[一-鿿]'), 'Hant': re.compile(r'[一-鿿]'), 'Arab': re.compile(r'[؀-ۿݐ-ݿ]'),
    'Hebr': re.compile(r'[֐-׿]'), 'Cyrl': re.compile(r'[Ѐ-ӿ]'), 'Thai': re.compile(r'[฀-๿]'),
    'Deva': re.compile(r'[ऀ-ॿ]'), 'Beng': re.compile(r'[ঀ-৿]'), 'Grek': re.compile(r'[Ͱ-Ͽ]'),
}
_VI_MARKS = re.compile(r'[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]', re.I)

SCHEMA = '''
CREATE TABLE IF NOT EXISTS community_items(
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  local_ref TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'master',
  content_type TEXT NOT NULL,
  cefr TEXT NOT NULL DEFAULT '',
  support_lang TEXT NOT NULL DEFAULT '',
  learning_lang TEXT NOT NULL DEFAULT 'en',
  title TEXT NOT NULL DEFAULT '',
  content_hash TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  origin TEXT NOT NULL DEFAULT 'created',
  cloud_master_id TEXT,
  cloud_sync_status TEXT NOT NULL DEFAULT 'local_only',
  content_version INTEGER NOT NULL DEFAULT 1,
  library_locale TEXT NOT NULL DEFAULT '',
  asset_manifest_version INTEGER NOT NULL DEFAULT 0,
  localization_id TEXT NOT NULL DEFAULT '',
  audio_id TEXT NOT NULL DEFAULT '',
  attempts INTEGER NOT NULL DEFAULT 0,
  next_retry_at REAL NOT NULL DEFAULT 0,
  last_error TEXT NOT NULL DEFAULT '',
  created_at REAL NOT NULL,
  updated_at REAL NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_community_items_status ON community_items(cloud_sync_status, next_retry_at);
CREATE INDEX IF NOT EXISTS idx_community_items_cloud ON community_items(cloud_master_id);
CREATE TABLE IF NOT EXISTS community_meta(key TEXT PRIMARY KEY, value TEXT NOT NULL, updated_at REAL NOT NULL);
'''

_SCHEMA_READY = False


def ensure_schema(c):
    global _SCHEMA_READY
    if _SCHEMA_READY:
        return
    c.executescript(SCHEMA)
    _SCHEMA_READY = True


def _db():
    from system import learner
    c = learner.db()
    ensure_schema(c)
    return c


def canonical(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'))


def content_hash(value):
    return hashlib.sha256(canonical(value).encode('utf-8')).hexdigest()


def is_support_key(key):
    return isinstance(key, str) and bool(_SUPPORT_KEY.search(key))


def support_paths(doc):
    out = {}

    def walk(v, path, inside):
        if isinstance(v, str):
            if inside and v.strip():
                out[path] = v
        elif isinstance(v, list):
            for i, x in enumerate(v):
                walk(x, f'{path}.{i}' if path else str(i), inside)
        elif isinstance(v, dict):
            for k, x in v.items():
                walk(x, f'{path}.{k}' if path else str(k), inside or is_support_key(k))

    walk(doc, '', False)
    return out


def learning_text(doc):
    parts = []

    def walk(v, inside):
        if isinstance(v, str):
            if not inside:
                parts.append(v)
        elif isinstance(v, list):
            for x in v:
                walk(x, inside)
        elif isinstance(v, dict):
            for k, x in v.items():
                walk(x, inside or is_support_key(k))

    walk(doc, False)
    return ' '.join(parts)


def all_strings(doc):
    out = []

    def walk(v):
        if isinstance(v, str):
            out.append(v)
        elif isinstance(v, list):
            for x in v:
                walk(x)
        elif isinstance(v, dict):
            for x in v.values():
                walk(x)

    walk(doc)
    return out


def _fnv(text, seed):
    h = seed & 0xffffffff
    for ch in text:
        h ^= ord(ch)
        h = (h * 16777619) & 0xffffffff
    return h


def simhash(text):
    toks = [w for w in re.findall(r"[a-z']{2,}", str(text or '').lower()) if w not in _STOP]
    feats = {}
    for i, t in enumerate(toks):
        f = f'{t} {toks[i + 1]}' if i + 1 < len(toks) else t
        feats[f] = feats.get(f, 0) + 1
        feats[t] = feats.get(t, 0) + 1
    v = [0] * 64
    for f, w in feats.items():
        hi, lo = _fnv(f, 2166136261), _fnv(f, 84696351)
        for b in range(32):
            v[b] += w if (hi >> b) & 1 else -w
            v[32 + b] += w if (lo >> b) & 1 else -w
    hi = sum(1 << b for b in range(32) if v[b] > 0)
    lo = sum(1 << b for b in range(32) if v[32 + b] > 0)
    return f'{hi:08x}{lo:08x}'


def hamming(a, b):
    if not a or not b or len(a) != 16 or len(b) != 16:
        return 64
    return bin(int(a, 16) ^ int(b, 16)).count('1')


def private_hits(text, names=()):
    t = str(text or '')
    hits = []
    for name, rx in _PRIVATE:
        found = rx.findall(t)
        if name == 'email' and all(_FAKE_MAIL.search(m) for m in found):
            continue
        if found:
            hits.append(name)
    for n in names:
        n = str(n or '').strip()
        if len(n) >= 3 and re.search(r'(?<!\w)' + re.escape(n) + r'(?!\w)', t, re.I):
            hits.append('personal_reference')
            break
    return sorted(set(hits))


def redact_mail(doc):
    if isinstance(doc, dict):
        return {k: redact_mail(v) for k, v in doc.items()}
    if isinstance(doc, list):
        return [redact_mail(x) for x in doc]
    if isinstance(doc, str):
        return _PRIVATE[0][1].sub(lambda m: m.group(0) if _FAKE_MAIL.search(m.group(0)) else 'contact@example.com', doc)
    return doc


def strip_personal(doc):
    if isinstance(doc, dict):
        return {k: strip_personal(v) for k, v in doc.items() if k not in DROP_KEYS and not str(k).startswith('_')}
    if isinstance(doc, list):
        return [strip_personal(x) for x in doc]
    return doc


def canonical_locale(code):
    return i18n.match(code) if code else None


def _clean(v, n):
    return re.sub(r'\s+', ' ', str(v or '')).strip()[:n]


def master_payload(content_type, content, cefr, support_lang, title='', category='', topic='', summary='', quality=0, names=()):
    if content_type not in CONTENT_TYPES:
        return None, 'content_type'
    cefr = str(cefr or '').upper()
    if cefr not in LEVELS:
        return None, 'cefr'
    if content_type == 'exam' and cefr not in EXAM_LEVELS:
        return None, 'cefr'
    support = canonical_locale(support_lang)
    if not support:
        return None, 'support_lang'
    if not isinstance(content, dict):
        return None, 'content'
    clean = redact_mail(strip_personal(copy.deepcopy(content)))
    title = redact_mail(_clean(title or clean.get('title'), 160))
    if not title:
        return None, 'title'
    english = learning_text(clean)
    if len(re.sub(r'\s+', '', english)) < MIN_ENGLISH_CHARS:
        return None, 'too_short'
    hits = private_hits('\n'.join(all_strings(clean)) + '\n' + title, names)
    if hits:
        return None, 'private:' + ','.join(hits)
    if len(canonical(clean).encode('utf-8')) > MAX_MASTER_BYTES:
        return None, 'too_large'
    try:
        q = float(quality)
    except (TypeError, ValueError):
        q = 0.0
    if q <= 0:
        q = estimate_quality(content_type, clean)
    if q < MIN_QUALITY:
        return None, 'quality'
    return {
        'content_type': content_type, 'schema_version': SCHEMA_VERSION, 'cefr': cefr,
        'category': _clean(category or clean.get('category'), 60), 'topic': _clean(topic or clean.get('situation') or clean.get('theme'), 120),
        'title': title, 'summary': _clean(summary or clean.get('introduction_en') or clean.get('prompt_en') or '', 300),
        'learning_lang': 'en', 'source_support_lang': support, 'source_content': clean, 'quality_score': round(min(100.0, q), 1),
    }, ''


def estimate_quality(content_type, doc):
    if content_type == 'lesson':
        keys = ('vocabulary', 'situations', 'grammar_point', 'quiz', 'introduction_en')
        have = sum(1 for k in keys if doc.get(k))
        return 40 + 12 * have
    if content_type == 'quiz':
        qs = doc.get('questions') if isinstance(doc.get('questions'), list) else []
        ok = [q for q in qs if isinstance(q, dict) and q.get('question') and q.get('options')]
        return 90 if len(ok) >= 5 else 60 if len(ok) >= 3 else 30
    return 75 if len(all_strings(doc)) >= 4 else 40


def placeholder_names():
    out = set(PLACEHOLDER_NAMES)
    try:
        for loc in i18n.locales():
            v = i18n._catalog(loc.get('code'), 'app').get('app.app_keys.ban')
            if v:
                out.add(str(v).strip().casefold())
    except Exception:
        pass
    return out


def names_to_hide():
    skip = placeholder_names()
    out = set()
    try:
        from system import learner
        c = learner.db()
        try:
            for table, col in (('users', 'display_name'), ('users', 'username'), ('students', 'name')):
                try:
                    for row in c.execute(f'SELECT {col} AS n FROM {table} WHERE {col} IS NOT NULL LIMIT 20').fetchall():
                        if row['n'] and len(str(row['n']).strip()) >= 3 and str(row['n']).strip().casefold() not in skip:
                            out.add(str(row['n']).strip())
                except Exception:
                    continue
        finally:
            c.close()
    except Exception:
        return []
    return sorted(out)


def get_meta(key, default=''):
    c = _db()
    try:
        row = c.execute('SELECT value FROM community_meta WHERE key=?', (key,)).fetchone()
        return row['value'] if row else default
    finally:
        c.close()


def set_meta(key, value):
    c = _db()
    try:
        c.execute('INSERT INTO community_meta(key,value,updated_at) VALUES(?,?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value, updated_at=excluded.updated_at',
                  (key, str(value), time.time()))
        c.commit()
    finally:
        c.close()


def consent():
    return get_meta('consent', 'unset')


def set_consent(state):
    state = state if state in ('granted', 'denied', 'unset') else 'unset'
    set_meta('consent', state)
    set_meta('consent_at', time.time())
    if state != 'granted':
        c = _db()
        try:
            c.execute("UPDATE community_items SET cloud_sync_status='local_only', updated_at=? WHERE cloud_sync_status='sync_pending'", (time.time(),))
            c.commit()
        finally:
            c.close()
    return state


def _row(r):
    d = dict(r)
    try:
        d['payload'] = json.loads(d.pop('payload_json') or '{}')
    except Exception:
        d['payload'] = {}
    return d


def enqueue(local_ref, payload, kind='master', origin='created', status=None):
    now = time.time()
    digest = content_hash(payload.get('source_content') if kind == 'master' else payload)
    st = status or ('sync_pending' if consent() == 'granted' else 'local_only')
    c = _db()
    try:
        old = c.execute('SELECT * FROM community_items WHERE local_ref=?', (local_ref,)).fetchone()
        if old and old['cloud_sync_status'] != 'not_eligible':
            return _row(old)
        if old:
            c.execute('DELETE FROM community_items WHERE local_ref=?', (local_ref,))
        twin = c.execute("SELECT cloud_master_id, cloud_sync_status FROM community_items WHERE content_hash=? AND kind=? AND cloud_master_id IS NOT NULL LIMIT 1",
                         (digest, kind)).fetchone()
        cloud = twin['cloud_master_id'] if twin else None
        if twin:
            st = 'duplicate'
        c.execute('''INSERT INTO community_items(local_ref,kind,content_type,cefr,support_lang,learning_lang,title,content_hash,payload_json,origin,
                     cloud_master_id,cloud_sync_status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)''',
                  (local_ref, kind, payload.get('content_type') or kind, payload.get('cefr') or '', payload.get('source_support_lang') or payload.get('support_lang') or '',
                   payload.get('learning_lang') or 'en', payload.get('title') or '', digest, json.dumps(payload, ensure_ascii=False), origin, cloud, st, now, now))
        c.commit()
        return _row(c.execute('SELECT * FROM community_items WHERE local_ref=?', (local_ref,)).fetchone())
    finally:
        c.close()


def mark_not_eligible(local_ref, content_type, reason, title=''):
    now = time.time()
    c = _db()
    try:
        c.execute('''INSERT INTO community_items(local_ref,kind,content_type,title,cloud_sync_status,last_error,created_at,updated_at)
                     VALUES(?, 'master', ?, ?, 'not_eligible', ?, ?, ?)
                     ON CONFLICT(local_ref) DO UPDATE SET last_error=excluded.last_error, updated_at=excluded.updated_at
                     WHERE community_items.cloud_sync_status='not_eligible' ''', (local_ref, content_type, _clean(title, 160), str(reason)[:200], now, now))
        c.commit()
    finally:
        c.close()


def offer(local_ref, content_type, content, cefr, support_lang, **meta):
    try:
        payload, reason = master_payload(content_type, content, cefr, support_lang, names=names_to_hide(), **meta)
        if not payload:
            mark_not_eligible(local_ref, content_type, reason, meta.get('title') or (content or {}).get('title') or '')
            return {'ok': False, 'status': 'not_eligible', 'reason': reason}
        item = enqueue(local_ref, payload)
        return {'ok': True, 'status': item['cloud_sync_status'], 'id': item['id'], 'cloud_master_id': item.get('cloud_master_id')}
    except Exception as exc:
        config.logger.warning('[Community] offer %s failed: %s', local_ref, str(exc)[:200])
        return {'ok': False, 'status': 'local_only', 'reason': 'error'}


def offer_shared_lesson(row):
    if not row:
        return None
    content = row.get('content') if isinstance(row.get('content'), dict) else {}
    if not content:
        try:
            content = json.loads(row.get('content_json') or '{}')
        except Exception:
            content = {}
    support = content.get('support_lang') or language.language_context().get('support') or 'en'
    res = offer(f"shared:{int(row['id'])}", 'lesson', content, row.get('level'), support, title=row.get('title') or '',
                category=row.get('category') or '', topic=row.get('theme') or '', quality=row.get('quality_score') or 0)
    if res and res.get('ok'):
        _link_shared(int(row['id']), res.get('cloud_master_id'), res.get('status'))
    return res


def _link_shared(shared_id, cloud_id, status):
    from system import learner
    with learner.LOCK:
        c = learner.db()
        try:
            c.execute('UPDATE shared_lessons SET cloud_master_id=COALESCE(?,cloud_master_id), cloud_sync_status=? WHERE id=?', (cloud_id, status, shared_id))
            c.commit()
        except Exception:
            pass
        finally:
            c.close()


def _list(v, n=12):
    return [x for x in (v if isinstance(v, list) else []) if isinstance(x, (str, dict))][:n]


def practice_doc(kind, item):
    g = item.get
    if kind in ('writing', 'speaking'):
        doc = {'title': g('title') or '', 'mode': g('mode') or '', 'prompt_en': g('prompt_en') or '', 'prompt_vi': g('prompt_vi') or '',
               'vocabulary': _list(g('vocabulary')), 'grammar_focus': g('grammar_focus') or ''}
        doc['requirements' if kind == 'writing' else 'followups'] = _list(g('requirements') if kind == 'writing' else g('followups'))
        return doc
    if kind == 'listening':
        return {'title': g('title') or '', 'topic': g('topic') or '', 'situation': g('situation') or '', 'transcript': g('transcript') or '',
                'questions': _list(g('questions'), 20), 'vocabulary': _list(g('vocabulary'), 20)}
    if kind == 'quiz':
        qs = []
        for q in _list(g('questions'), 30):
            if isinstance(q, dict) and q.get('question') and isinstance(q.get('options'), list):
                qs.append({'question': q['question'], 'options': q['options'], 'answer': q.get('answer'), 'explanation_vi': q.get('explanation') or q.get('explanation_vi') or ''})
        return {'title': g('title') or g('label') or 'Quiz', 'topic': g('topic') or '', 'questions': qs}
    return dict(item)


def offer_practice(kind, item, level, support_lang=None):
    if not isinstance(item, dict):
        return None
    support = support_lang or language.language_context().get('support') or 'en'
    doc = practice_doc(kind, item)
    ref_id = item.get('id') or content_hash(doc)[:16]
    return offer(f'practice:{kind}:{ref_id}', kind, doc, item.get('level') or level, support,
                 title=doc.get('title') or kind, topic=doc.get('topic') or doc.get('situation') or '')


def offer_vocab(lang, version, entries):
    lang = canonical_locale(lang)
    if not lang or not entries or consent() != 'granted':
        return 0
    n = 0
    for wid, data in entries.items():
        if str(wid).startswith('t:') or not isinstance(data, dict) or not data.get('meaning'):
            continue
        content = {k: data.get(k) for k in ('meaning', 'other', 'note', 'example') if data.get(k)}
        if private_hits('\n'.join(all_strings(content))):
            continue
        enqueue(f'vocab:{lang}:{wid}:{version}', {'word_id': wid, 'version': int(version) if str(version).isdigit() else 1,
                                                    'support_lang': lang, 'learning_lang': 'en', 'content': content, 'content_type': 'vocab'}, kind='vocab')
        n += 1
    return n


def due(limit=5, now=None):
    now = now or time.time()
    if consent() != 'granted':
        return []
    c = _db()
    try:
        rows = c.execute("SELECT * FROM community_items WHERE cloud_sync_status='sync_pending' AND next_retry_at<=? ORDER BY kind='vocab', id LIMIT ?",
                         (now, max(1, min(40, int(limit))))).fetchall()
        return [_row(r) for r in rows]
    finally:
        c.close()


def _next_midnight(now):
    return (int(now // 86400) + 1) * 86400 + 300


def record_result(item_id, result, now=None):
    now = now or time.time()
    result = result if isinstance(result, dict) else {}
    err = str(result.get('error') or '')
    c = _db()
    try:
        row = c.execute('SELECT * FROM community_items WHERE id=?', (int(item_id),)).fetchone()
        if not row:
            return None
        attempts = int(row['attempts'] or 0) + 1
        fields = {'attempts': attempts, 'updated_at': now, 'last_error': err[:200]}
        cloud = result.get('master_lesson_id')
        if result.get('ok') or err == 'duplicate':
            fields.update(cloud_sync_status='published' if result.get('ok') else 'duplicate', next_retry_at=0, last_error='' if result.get('ok') else 'duplicate')
            if cloud:
                fields['cloud_master_id'] = cloud
            if result.get('content_version'):
                fields['content_version'] = int(result['content_version'])
        elif err in QUOTA_ERRORS:
            fields.update(cloud_sync_status='quota_full', next_retry_at=0)
        elif err in NO_RETRY:
            fields.update(cloud_sync_status='rejected', next_retry_at=0, last_error=(err + ':' + str(result.get('reason') or ''))[:200])
        elif err == 'rate_limited':
            fields.update(cloud_sync_status='sync_pending', next_retry_at=now + 3600)
        elif err == 'daily_limit':
            fields.update(cloud_sync_status='sync_pending', next_retry_at=_next_midnight(now))
        elif err == 'paused':
            fields.update(cloud_sync_status='sync_pending', next_retry_at=now + 6 * 3600)
        elif attempts >= MAX_ATTEMPTS:
            fields.update(cloud_sync_status='failed', next_retry_at=0)
        else:
            fields.update(cloud_sync_status='sync_pending', next_retry_at=now + BACKOFF[min(attempts - 1, len(BACKOFF) - 1)])
        sets = ', '.join(f'{k}=?' for k in fields)
        c.execute(f'UPDATE community_items SET {sets} WHERE id=?', (*fields.values(), int(item_id)))
        c.commit()
        out = _row(c.execute('SELECT * FROM community_items WHERE id=?', (int(item_id),)).fetchone())
    finally:
        c.close()
    ref = out.get('local_ref') or ''
    if ref.startswith('shared:') and out.get('cloud_sync_status') in ('published', 'duplicate', 'quota_full', 'rejected', 'failed'):
        _link_shared(int(ref.split(':', 1)[1]), out.get('cloud_master_id'), out['cloud_sync_status'])
    return out


def retry(local_ref):
    if consent() != 'granted':
        return None
    c = _db()
    try:
        c.execute("UPDATE community_items SET cloud_sync_status='sync_pending', attempts=0, next_retry_at=0, updated_at=? WHERE local_ref=? AND cloud_sync_status IN ('failed','local_only')",
                  (time.time(), local_ref))
        c.commit()
        row = c.execute('SELECT * FROM community_items WHERE local_ref=?', (local_ref,)).fetchone()
        return _row(row) if row else None
    finally:
        c.close()


def set_sharing(state):
    return {'consent': set_consent(state)}


def record_download(info):
    mid = str(info.get('master_lesson_id') or '')
    if not re.match(r'^master_[a-z0-9_]{3,80}$', mid):
        raise ValueError('master_lesson_id')
    locale = canonical_locale(info.get('locale')) or ''
    ref = str(info.get('local_ref') or f'cl:{mid}:{locale}')[:120]
    now = time.time()
    c = _db()
    try:
        c.execute('''INSERT INTO community_items(local_ref,kind,content_type,cefr,support_lang,title,origin,cloud_master_id,cloud_sync_status,content_version,
                     library_locale,asset_manifest_version,localization_id,audio_id,created_at,updated_at)
                     VALUES(?, 'master', ?, ?, ?, ?, 'downloaded', ?, 'published', ?, ?, ?, ?, ?, ?, ?)
                     ON CONFLICT(local_ref) DO UPDATE SET content_version=excluded.content_version, library_locale=excluded.library_locale,
                     asset_manifest_version=excluded.asset_manifest_version, localization_id=excluded.localization_id, audio_id=excluded.audio_id,
                     title=excluded.title, updated_at=excluded.updated_at''',
                  (ref, str(info.get('content_type') or 'lesson')[:20], str(info.get('cefr') or '')[:2], locale, _clean(info.get('title'), 160), mid,
                   int(info.get('content_version') or 1), locale, int(info.get('asset_manifest_version') or 0), str(info.get('localization_id') or '')[:200],
                   str(info.get('audio_id') or '')[:80], now, now))
        c.commit()
        return _row(c.execute('SELECT * FROM community_items WHERE local_ref=?', (ref,)).fetchone())
    finally:
        c.close()


def items(origin=None, limit=200):
    c = _db()
    try:
        q = 'SELECT * FROM community_items WHERE kind=\'master\''
        args = []
        if origin in ('created', 'downloaded'):
            q += ' AND origin=?'
            args.append(origin)
        q += ' ORDER BY updated_at DESC LIMIT ?'
        args.append(max(1, min(500, int(limit))))
        out = []
        for r in c.execute(q, args).fetchall():
            d = _row(r)
            d.pop('payload', None)
            out.append(d)
        return out
    finally:
        c.close()


def summary():
    c = _db()
    try:
        rows = c.execute("SELECT cloud_sync_status AS s, COUNT(*) AS n FROM community_items WHERE kind='master' AND origin='created' GROUP BY cloud_sync_status").fetchall()
        return {r['s']: r['n'] for r in rows}
    finally:
        c.close()


def apply_overlay(doc, overlay):
    out = copy.deepcopy(doc)
    for path, value in (overlay or {}).items():
        parts = str(path).split('.')
        if not any(is_support_key(p) for p in parts):
            continue
        cur = out
        ok = True
        for p in parts[:-1]:
            if isinstance(cur, list) and p.isdigit() and int(p) < len(cur):
                cur = cur[int(p)]
            elif isinstance(cur, dict) and p in cur:
                cur = cur[p]
            else:
                ok = False
                break
        last = parts[-1]
        if not ok or not isinstance(value, str):
            continue
        if isinstance(cur, list) and last.isdigit() and int(last) < len(cur) and isinstance(cur[int(last)], str):
            cur[int(last)] = value
        elif isinstance(cur, dict) and isinstance(cur.get(last), str):
            cur[last] = value
    return out


def script_ok(locale, values, min_len=4):
    info = i18n.info(locale) or {}
    vals = [v for v in values if isinstance(v, str) and len(v.strip()) >= min_len]
    if not vals:
        return False, 'empty'
    rx = _SCRIPT.get(info.get('script') or '') or (_SCRIPT['Hans'] if locale in ('zh-Hans', 'zh-Hant') else None)
    if rx and sum(1 for v in vals if rx.search(v)) / len(vals) < 0.6:
        return False, 'wrong_script'
    if locale != 'vi' and sum(1 for v in vals if _VI_MARKS.search(v)) / len(vals) > 0.2:
        return False, 'mixed_language'
    return True, ''


def validate_overlay(master, overlay, locale, source_locale=None):
    src = support_paths(master)
    problems = []
    if not isinstance(overlay, dict):
        return False, ['overlay'], 0
    extra = [k for k in overlay if k not in src]
    missing = [k for k in src if not isinstance(overlay.get(k), str) or not overlay[k].strip()]
    if extra:
        problems.append('protected_paths')
    if missing:
        problems.append('incomplete')
    long_ = [k for k in src if isinstance(overlay.get(k), str) and len(overlay[k]) > len(src[k]) * 4 + 300]
    if long_:
        problems.append('length')
    values = [overlay[k] for k in src if isinstance(overlay.get(k), str)]
    ok, why = script_ok(locale, values)
    if not ok:
        problems.append(why)
    if source_locale and source_locale != locale and src:
        same = sum(1 for k in src if isinstance(overlay.get(k), str) and overlay[k].strip() == src[k].strip() and re.search(r'[^\W\d_]{4,}', src[k]))
        if same / len(src) > 0.3:
            problems.append('untranslated')
    if private_hits('\n'.join(values)):
        problems.append('private_data')
    score = max(0, 100 - 25 * len(problems) - (40 if missing else 0))
    return not problems, problems, score


def _localize_prompt(meta, items, locale, source_locale):
    ctx = dict(language.language_context(), support=locale, support_name_en=i18n.name_of(locale, 'en'),
               support_native=i18n.name_of(locale, 'native'), l1_profile=language.l1_profile(locale))
    name = ctx['support_name_en']
    src_name = i18n.name_of(source_locale, 'en') if source_locale else 'the source language'
    return f'''{language.prompt_block(ctx=ctx, areas=('grammar', 'vocabulary', 'pronunciation'), limit=3)}

You are an experienced native {name}-speaking teacher of English. Rewrite the teacher explanations of an English lesson for {language.learner_phrase(ctx)}.
The lesson: "{meta.get('title', '')}" (CEFR {meta.get('cefr', '')}, {meta.get('content_type', 'lesson')}).
English learning content of the lesson (context only, never change it): {json.dumps(meta.get('english', '')[:1500], ensure_ascii=False)}
Each item has "p" (an id you must copy unchanged) and "s" (a teacher explanation written in {src_name}).
Write "t": the same teaching idea expressed naturally in {name}, the way a good {name}-speaking teacher explains it to a learner at this CEFR level.
Think about how {name} speakers think and the mistakes they typically make; do not translate word by word and do not pass through another language.
Keep every English word, phrase, example sentence, answer letter, IPA and quoted English exactly as written. Never add information that is not in "s".
Items:
{json.dumps(items, ensure_ascii=False)}
Return JSON {{"items": [{{"p": "...", "t": "..."}}], "title": "<lesson title explained in {name}, keep English words>", "summary": "<one sentence in {name}>"}}.'''


def localize(master, meta, locale, source_locale, generate=None, chunk=60):
    locale = canonical_locale(locale)
    if not locale:
        raise ValueError('invalid_locale')
    if source_locale and locale == canonical_locale(source_locale):
        return {'ok': True, 'source_locale': True, 'overlay': {}, 'problems': [], 'quality_score': 100}
    if generate is None:
        from system import ai

        def generate(prompt):
            return ai.generate_json(prompt, 180, max_output_tokens=8192)
    src = support_paths(master)
    keys = list(src)
    meta = dict(meta or {}, english=learning_text(master))
    overlay, title, summary_text = {}, '', ''
    for attempt in range(2):
        todo = [k for k in keys if k not in overlay]
        if not todo:
            break
        for i in range(0, len(todo), chunk):
            part = todo[i:i + chunk]
            raw = generate(_localize_prompt(meta, [{'p': k, 's': src[k]} for k in part], locale, source_locale))
            rows = raw.get('items') if isinstance(raw, dict) else raw
            for it in rows if isinstance(rows, list) else []:
                if isinstance(it, dict) and it.get('p') in src and isinstance(it.get('t'), str) and it['t'].strip():
                    overlay[it['p']] = it['t'].strip()[:len(src[it['p']]) * 4 + 300]
            if isinstance(raw, dict):
                title = title or _clean(raw.get('title'), 160)
                summary_text = summary_text or _clean(raw.get('summary'), 300)
    ok, problems, score = validate_overlay(master, overlay, locale, canonical_locale(source_locale))
    return {'ok': ok, 'overlay': overlay, 'title': title, 'summary': summary_text, 'problems': problems, 'quality_score': score,
            'missing': [k for k in keys if k not in overlay][:10]}
