"""Learning Hub — tầng điều phối học tập chung (AI Learning Brain, 07/12/2026).

Trách nhiệm (đặc tả docs/specs/01_SPEC_AI_LEARNING_BRAIN.md):
  1. Nhận sự kiện hoàn thành hoạt động học (record_activity) theo một hợp đồng chung, idempotent.
  2. Đọc dữ liệu sẵn có của từng module qua ADAPTER (chỉ đọc) — không nhân bản SRS/FSRS, không ghi đè bảng gốc.
  3. Gom nội dung cần ôn (get_review_queue) — thứ tự ưu tiên là heuristic sản phẩm, ghi rõ ở PRIORITY_*.
  4. Lập kế hoạch học mỗi ngày bằng thuật toán xác định (build_daily_plan) — không cần Gemini, chạy cả khi offline.
  5. Cung cấp tổng quan năng lực/hoạt động (get_overview) và báo cáo tuần/tháng (get_report).

Ranh giới:
  • Module này KHÔNG import UI/DOM, KHÔNG gọi AI. Lời giải thích AI (tùy chọn) nằm ở learning_hub_web.py, có fallback.
  • Không bao giờ nhận chat_id từ client: tầng web truyền config.LOCAL_USER_ID.
  • Mọi adapter lỗi được cô lập: một nguồn hỏng không làm hỏng toàn bộ kết quả (trả lỗi trong `sources`/`errors`).
  • Điểm số giữ thang gốc (score + max_score). skill_profile.score là điểm tổng hợp bằng chứng của gia sư, KHÔNG phải CEFR.
"""
from __future__ import annotations

import json
import math
import os
import re
import sqlite3
import time
from datetime import datetime, timedelta, timezone

from system import learner

ALGORITHM_VERSION = '1'
_SCHEMA_READY = False
DAY = 86400.0

SCHEMA = '''
CREATE TABLE IF NOT EXISTS learning_activity_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL,
    event_id TEXT NOT NULL,
    source_module TEXT NOT NULL,
    source_ref TEXT NOT NULL DEFAULT '',
    activity_type TEXT NOT NULL,
    skill TEXT NOT NULL DEFAULT 'general',
    target_type TEXT NOT NULL DEFAULT '',
    target_key TEXT NOT NULL DEFAULT '',
    outcome TEXT NOT NULL DEFAULT 'completed',
    score REAL,
    max_score REAL,
    duration_seconds REAL,
    level TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    occurred_at REAL NOT NULL,
    created_at REAL NOT NULL,
    UNIQUE(chat_id, event_id)
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_event_source_ref
    ON learning_activity_events(chat_id, source_module, source_ref) WHERE source_ref <> '';
CREATE INDEX IF NOT EXISTS idx_lae_time ON learning_activity_events(chat_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_lae_skill_time ON learning_activity_events(chat_id, skill, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_lae_source ON learning_activity_events(chat_id, source_module, occurred_at DESC);

CREATE TABLE IF NOT EXISTS learning_module_state (
    chat_id INTEGER NOT NULL,
    module TEXT NOT NULL,
    state_json TEXT NOT NULL DEFAULT '{}',
    updated_at REAL NOT NULL,
    PRIMARY KEY(chat_id, module)
);

CREATE TABLE IF NOT EXISTS learning_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL,
    plan_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    daily_minutes INTEGER NOT NULL DEFAULT 20,
    goal TEXT NOT NULL DEFAULT '',
    algorithm_version TEXT NOT NULL DEFAULT '1',
    settings_json TEXT NOT NULL DEFAULT '{}',
    summary TEXT NOT NULL DEFAULT '',
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL,
    UNIQUE(chat_id, plan_date)
);

CREATE TABLE IF NOT EXISTS learning_plan_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    task_key TEXT NOT NULL,
    source_module TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    skill TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    estimated_minutes INTEGER NOT NULL DEFAULT 5,
    priority REAL NOT NULL DEFAULT 0,
    deep_link TEXT NOT NULL DEFAULT '',
    target_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'pending',
    completed_event_id TEXT NOT NULL DEFAULT '',
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL,
    UNIQUE(plan_id, task_key),
    FOREIGN KEY(plan_id) REFERENCES learning_plans(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_learning_plan_tasks_status ON learning_plan_tasks(plan_id, status, priority DESC);

CREATE TABLE IF NOT EXISTS learning_plan_settings (
    chat_id INTEGER PRIMARY KEY,
    daily_minutes INTEGER NOT NULL DEFAULT 20,
    focus_skills TEXT NOT NULL DEFAULT '[]',
    include_new_learning INTEGER NOT NULL DEFAULT 1,
    include_review INTEGER NOT NULL DEFAULT 1,
    updated_at REAL NOT NULL
);
'''

# ----------------------------------------------------------------------------- hợp đồng event
SOURCE_MODULES = ('grammar', 'exam_ielts', 'exam_sat', 'vocab6000', 'vocabulary', 'listening', 'speaking', 'writing',
                  'quiz', 'teacher_live', 'ai_lesson', 'lesson', 'review')
ACTIVITY_TYPES = ('lesson_complete', 'topic_practice_complete', 'grammar_review_complete', 'placement_complete',
                  'quiz_submit', 'review', 'review_session_complete', 'exam_section_complete', 'exam_complete',
                  'drill_complete', 'writing_submit', 'speaking_session_complete', 'listening_complete', 'session_complete')
SKILLS = ('vocabulary', 'grammar', 'listening', 'speaking', 'reading', 'writing', 'pronunciation', 'general', 'math')
ENGLISH_SKILLS = ('vocabulary', 'grammar', 'listening', 'speaking', 'reading', 'writing', 'pronunciation')
OUTCOMES = ('correct', 'incorrect', 'partial', 'completed', 'struggled', 'skipped')
TARGET_TYPES = ('', 'word', 'grammar_topic', 'lesson', 'exam', 'exam_section', 'mistake', 'speaking_topic', 'topic',
                'session', 'drill')
CEFR = ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
_ID_RX = re.compile(r'^[A-Za-z0-9][A-Za-z0-9:_.\-]{5,119}$')
_REF_RX = re.compile(r'^[A-Za-z0-9:_.\-]{0,160}$')
_KEY_RX = re.compile(r'^[A-Za-z0-9:_.\- ]{0,120}$')
# metadata: whitelist khóa + giá trị nhỏ. Không bao giờ lưu audio, transcript, key, token.
METADATA_KEYS = ('correct_count', 'question_count', 'total', 'correct', 'band', 'bands', 'section', 'exam', 'kind', 'mode',
                 'label', 'domain', 'route', 'step', 'mastery', 'next_review_days', 'title', 'topic_level', 'rw', 'math',
                 'criteria', 'attempt_no', 'timed', 'sections')
_FORBIDDEN_META = re.compile(r'(key|token|secret|pass|audio|blob|transcript|cookie|auth|session)', re.I)
METADATA_MAX_BYTES = 2048
CLIENT_IDENTITY_FIELDS = ('chat_id', 'user_id', 'uid', 'telegram_id')

# ----------------------------------------------------------------------------- heuristic sản phẩm (dễ hiệu chỉnh)
# Thứ tự ưu tiên Review Center (đặc tả 7.3): đến hạn > lỗi gần đây > kỹ năng yếu có bằng chứng > đề xuất.
PRIORITY_DUE = 80.0
PRIORITY_RECENT_ERROR = 65.0
PRIORITY_WEAK = 45.0
PRIORITY_RECOMMENDED = 25.0
# Trọng số planner (đặc tả 8.2): thử nghiệm sản phẩm, KHÔNG phải kết quả khoa học.
PLANNER_WEIGHTS = {'review': 40.0, 'weak': 30.0, 'goal': 20.0, 'new': 10.0}
PLANNER_MINUTES = (10, 15, 20, 30, 45, 60)
PLANNER_DEFAULT_MINUTES = 20
# Confidence (đặc tả 9.2) — heuristic nội bộ, không phải đánh giá học thuật:
#   insufficient: < 2 bằng chứng có chấm (ẩn điểm) · low: 2–3 · medium: ≥ 4 và ≥ 2 ngày khác nhau · high: ≥ 8 và ≥ 3 ngày.
CONFIDENCE_RULE = 'insufficient <2 · low 2–3 · medium ≥4 và ≥2 ngày · high ≥8 và ≥3 ngày (đếm bằng chứng có chấm)'
WEAK_SKILL_SCORE = 55.0
WEAK_SKILL_MIN_SCORED = 3

_TEACHER_SKILL_APP = {
    'listening': 'listening', 'speaking_fluency': 'speaking', 'grammar_accuracy': 'grammar',
    'vocabulary_knowledge': 'vocabulary', 'active_vocabulary': 'vocabulary', 'pronunciation': 'pronunciation',
    'reading': 'reading', 'writing': 'writing', 'naturalness': 'speaking', 'conversational_confidence': 'speaking',
}
_TEACHER_SKILL_VI = {
    'listening': 'Nghe hiểu', 'speaking_fluency': 'Nói lưu loát', 'grammar_accuracy': 'Ngữ pháp chính xác',
    'vocabulary_knowledge': 'Vốn từ', 'active_vocabulary': 'Dùng từ chủ động', 'pronunciation': 'Phát âm',
    'reading': 'Đọc hiểu', 'writing': 'Viết', 'naturalness': 'Diễn đạt tự nhiên', 'conversational_confidence': 'Tự tin giao tiếp',
}
_SOURCE_VI = {
    'live': 'Giáo viên Live', 'teacher_live': 'Giáo viên Live', 'tutor': 'Gia sư AI', 'text_teacher': 'Gia sư AI',
    'grammar_page': 'Trang Ngữ pháp', 'telegram_voice': 'Luyện nói', 'telegram_review': 'Ôn tập', 'transcript': 'Phân tích buổi nói',
    'grammar': 'Trang Ngữ pháp', 'exam_ielts': 'Luyện thi IELTS', 'exam_sat': 'Luyện thi SAT', 'vocab6000': '6000 từ',
}
# Hoạt động theo kỹ năng → deep link đã xác minh trong src/index.html / app.js / grammar.js / exam.js
SKILL_ACTIVITY = {
    'speaking': ('speaking', 'tile:menu:speaking', 'Luyện nói một chủ đề', 'Ghi âm và được gia sư chấm, sửa lỗi', 8, 10, 15),
    'pronunciation': ('speaking', 'tile:menu:speaking', 'Luyện nói – chú ý phát âm', 'Ghi âm, nghe lại phần phát âm được sửa', 8, 10, 15),
    'listening': ('listening', 'tile:menu:listening', 'Luyện nghe một bài', 'Nghe đoạn hội thoại và trả lời câu hỏi', 8, 10, 15),
    'writing': ('writing', 'tile:menu:writing', 'Luyện viết một đoạn', 'Viết email/đoạn văn ngắn, gia sư chấm và sửa', 10, 12, 20),
    'grammar': ('grammar', '/webapp/grammar', 'Ngữ pháp: học tiếp một chủ điểm', 'Bài 7 bước có luyện tập xen kẽ', 6, 8, 12),
    'vocabulary': ('vocabulary', 'tile:menu:vocab', 'Dùng từ cùng gia sư', 'Đặt câu với từ đang học, được sửa ngay', 5, 8, 10),
    'reading': ('exam_ielts', '/webapp/exam?exam=ielts', 'Luyện đọc: một phần IELTS Reading', 'Bài đọc học thuật có chấm điểm', 15, 20, 25),
}
_TILE_SKILL = {'speaking': 'speaking', 'listening': 'listening', 'writing': 'writing', 'vocab': 'vocabulary', 'lesson': 'general',
               'roleplay': 'speaking', 'quiz': 'general', 'grammar': 'grammar'}
_REVIEW_SOURCE = 'telegram_review'   # nguồn mà review_coach (/ontap) ghi vào learning_events


class LearningHubError(ValueError):
    """Lỗi dữ liệu đầu vào có cấu trúc (tầng web trả 400)."""

    def __init__(self, code, message, field=''):
        super().__init__(message)
        self.code = code
        self.message = message
        self.field = field

    def as_dict(self):
        return {'ok': False, 'error': self.code, 'message': self.message, 'field': self.field}


# ============================================================================= schema
def ensure_schema(c=None) -> None:
    """Migration chỉ thêm, idempotent. Gọi từ learner.init_db() trên cùng connection; cờ được app_runtime đặt lại khi nhập DB."""
    global _SCHEMA_READY
    if _SCHEMA_READY and c is None:
        return
    own = c is None
    with learner.LOCK:
        if own:
            c = learner.db()
        try:
            c.executescript(SCHEMA)
            if own:
                c.commit()
        finally:
            if own:
                c.close()
    _SCHEMA_READY = True


def _conn():
    ensure_schema()
    return learner.db()


# ============================================================================= tiện ích
def _tz():
    try:
        h = float(os.environ.get('REVIEW_TZ_OFFSET') or os.environ.get('VOCAB6000_TZ_OFFSET') or 7)
    except ValueError:
        h = 7.0
    return timezone(timedelta(hours=h))


def local_date(ts=None) -> str:
    return datetime.fromtimestamp(time.time() if ts is None else float(ts), _tz()).strftime('%Y-%m-%d')


def day_start(date_str: str) -> float:
    d = datetime.strptime(date_str, '%Y-%m-%d').replace(tzinfo=_tz())
    return d.timestamp()


def _clip(v, n):
    s = re.sub(r'[\x00-\x1f\x7f]', ' ', str(v if v is not None else '')).strip()
    return s[:n]


def _num(v, field, lo=None, hi=None, allow_none=True):
    if v is None or v == '':
        if allow_none:
            return None
        raise LearningHubError('invalid_number', f'Thiếu giá trị số: {field}', field)
    if isinstance(v, bool):
        raise LearningHubError('invalid_number', f'Giá trị số không hợp lệ: {field}', field)
    try:
        x = float(v)
    except (TypeError, ValueError):
        raise LearningHubError('invalid_number', f'Giá trị số không hợp lệ: {field}', field)
    if not math.isfinite(x) or (lo is not None and x < lo) or (hi is not None and x > hi):
        raise LearningHubError('out_of_range', f'Giá trị ngoài phạm vi: {field}', field)
    return x


def _enum(v, allowed, field, default=None):
    s = str(v if v is not None else '').strip().lower()
    if not s and default is not None:
        return default
    if s not in allowed:
        raise LearningHubError('invalid_' + field, f'Giá trị "{field}" không hợp lệ', field)
    return s


def _loads(s, default):
    try:
        v = json.loads(s or '')
        return v if isinstance(v, type(default)) else default
    except Exception:
        return default


def _dumps(v):
    return json.dumps(v, ensure_ascii=False, separators=(',', ':'))


def _clean_meta_value(v):
    if isinstance(v, bool) or v is None:
        return v
    if isinstance(v, (int, float)):
        return v if math.isfinite(float(v)) else None
    if isinstance(v, str):
        return _clip(v, 80)
    return None


def clean_metadata(meta) -> dict:
    """Whitelist khóa; giá trị: số/bool/chuỗi ≤80 ký tự, hoặc dict 1 tầng ≤12 khóa. Khóa nhạy cảm bị bỏ."""
    if meta is None or meta == '':
        return {}
    if not isinstance(meta, dict):
        raise LearningHubError('invalid_metadata', 'metadata phải là object', 'metadata')
    out = {}
    for k, v in list(meta.items())[:40]:
        k = str(k)
        if k not in METADATA_KEYS or _FORBIDDEN_META.search(k):
            continue
        if isinstance(v, dict):
            sub = {}
            for k2, v2 in list(v.items())[:12]:
                k2 = _clip(k2, 30)
                if not k2 or _FORBIDDEN_META.search(k2):
                    continue
                cv = _clean_meta_value(v2)
                if cv is not None:
                    sub[k2] = cv
            if sub:
                out[k] = sub
        else:
            cv = _clean_meta_value(v)
            if cv is not None:
                out[k] = cv
    if len(_dumps(out).encode('utf-8')) > METADATA_MAX_BYTES:
        raise LearningHubError('metadata_too_large', 'metadata quá lớn', 'metadata')
    return out


def normalize_activity(payload, now=None) -> dict:
    """Kiểm tra + chuẩn hóa payload event. Ném LearningHubError khi sai. Bỏ qua chat_id/user_id client gửi."""
    if not isinstance(payload, dict):
        raise LearningHubError('invalid_payload', 'Dữ liệu phải là object JSON')
    now = time.time() if now is None else now
    event_id = str(payload.get('event_id') or '').strip()
    if not _ID_RX.match(event_id):
        raise LearningHubError('invalid_event_id', 'event_id thiếu hoặc sai định dạng (6–120 ký tự A-Z a-z 0-9 : _ . -)', 'event_id')
    source_module = _enum(payload.get('source_module'), SOURCE_MODULES, 'source_module')
    activity_type = _enum(payload.get('activity_type'), ACTIVITY_TYPES, 'activity_type')
    skill = _enum(payload.get('skill'), SKILLS, 'skill', default='general')
    outcome = _enum(payload.get('outcome'), OUTCOMES, 'outcome', default='completed')
    target_type = _enum(payload.get('target_type'), TARGET_TYPES, 'target_type', default='')
    source_ref = str(payload.get('source_ref') or '').strip()
    if not _REF_RX.match(source_ref):
        raise LearningHubError('invalid_source_ref', 'source_ref sai định dạng', 'source_ref')
    target_key = str(payload.get('target_key') or '').strip()
    if not _KEY_RX.match(target_key):
        raise LearningHubError('invalid_target_key', 'target_key sai định dạng', 'target_key')
    level = str(payload.get('level') or '').strip().upper()
    if level and level not in CEFR:
        raise LearningHubError('invalid_level', 'level phải là A1–C2 hoặc để trống', 'level')
    max_score = _num(payload.get('max_score'), 'max_score', 0.0001, 10000)
    score = _num(payload.get('score'), 'score', 0, 10000)
    if score is not None and max_score is None:
        raise LearningHubError('missing_max_score', 'Có score thì phải có max_score (thang gốc)', 'max_score')
    if score is not None and score > max_score + 1e-9:
        raise LearningHubError('out_of_range', 'score lớn hơn max_score', 'score')
    duration = _num(payload.get('duration_seconds'), 'duration_seconds', 0, 6 * 3600)
    occurred = _num(payload.get('occurred_at'), 'occurred_at', 0)
    if occurred is None:
        occurred = now
    elif occurred > 1e11:   # client gửi mili giây → đổi sang giây
        occurred = occurred / 1000.0
    if occurred < now - 30 * DAY or occurred > now + DAY:
        raise LearningHubError('invalid_timestamp', 'occurred_at phải trong vòng 30 ngày qua (giây Unix)', 'occurred_at')
    meta = clean_metadata(payload.get('metadata'))
    return {'event_id': event_id, 'source_module': source_module, 'source_ref': source_ref, 'activity_type': activity_type,
            'skill': skill, 'target_type': target_type, 'target_key': target_key, 'outcome': outcome, 'score': score,
            'max_score': max_score, 'duration_seconds': duration, 'level': level, 'metadata': meta, 'occurred_at': occurred,
            'ignored': [f for f in CLIENT_IDENTITY_FIELDS if f in payload]}


# ============================================================================= ghi event
def record_activity(chat_id, payload, now=None) -> dict:
    """Ghi một event đã chuẩn hóa. Trùng event_id hoặc (source_module, source_ref) → ok + duplicate, không ghi thêm."""
    now = time.time() if now is None else now
    ev = normalize_activity(payload, now)
    uid = int(chat_id)
    duplicate, linked = False, None
    with learner.LOCK:
        c = _conn()
        try:
            try:
                c.execute('INSERT INTO learning_activity_events(chat_id,event_id,source_module,source_ref,activity_type,skill,target_type,'
                          'target_key,outcome,score,max_score,duration_seconds,level,metadata_json,occurred_at,created_at) '
                          'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                          (uid, ev['event_id'], ev['source_module'], ev['source_ref'], ev['activity_type'], ev['skill'],
                           ev['target_type'], ev['target_key'], ev['outcome'], ev['score'], ev['max_score'], ev['duration_seconds'],
                           ev['level'], _dumps(ev['metadata']), ev['occurred_at'], now))
            except sqlite3.IntegrityError:
                duplicate = True
                c.rollback()
            if not duplicate:
                linked = _link_event_to_task(c, uid, ev, now)
            c.commit()
        except Exception:
            c.rollback()
            raise
        finally:
            c.close()
    out = {'ok': True, 'saved': not duplicate, 'duplicate': duplicate, 'event_id': ev['event_id']}
    if linked:
        out['linked_task_id'] = linked
    if ev['ignored']:
        out['ignored_fields'] = ev['ignored']
    return out


def recent_events(chat_id, days=30, limit=200, source_module=None) -> list:
    since = time.time() - days * DAY
    sql = 'SELECT * FROM learning_activity_events WHERE chat_id=? AND occurred_at>=?'
    args = [int(chat_id), since]
    if source_module:
        sql += ' AND source_module=?'
        args.append(source_module)
    sql += ' ORDER BY occurred_at DESC LIMIT ?'
    args.append(int(limit))
    with learner.LOCK:
        c = _conn()
        try:
            rows = c.execute(sql, args).fetchall()
        finally:
            c.close()
    out = []
    for r in rows:
        d = dict(r)
        d['metadata'] = _loads(d.pop('metadata_json', '{}'), {})
        out.append(d)
    return out


# ============================================================================= snapshot trạng thái module WebApp
_GRAMMAR_ID = re.compile(r'^[a-z0-9][a-z0-9\-]{0,63}$')


def save_module_state(chat_id, module, data, now=None) -> dict:
    """Snapshot tiến độ của module chỉ lưu ở WebApp (hiện tại: Ngữ pháp `grammar_progress_v1`).
    Không phải event, không tăng số liệu; Review Center/Planner đọc để biết chủ điểm đến hạn."""
    now = time.time() if now is None else now
    module = _enum(module, ('grammar',), 'module')
    if not isinstance(data, dict):
        raise LearningHubError('invalid_payload', 'Dữ liệu phải là object JSON')
    items = data.get('items')
    if not isinstance(items, list) or len(items) > 200:
        raise LearningHubError('invalid_items', 'items phải là danh sách ≤ 200 phần tử', 'items')
    clean = []
    seen = set()
    for it in items:
        if not isinstance(it, dict):
            continue
        tid = str(it.get('id') or '').strip()
        if not _GRAMMAR_ID.match(tid) or tid in seen:
            continue
        seen.add(tid)
        lv = str(it.get('level') or '').upper()

        def ts(v):
            x = _num(v, 'ts', 0)
            if x is None:
                return None
            return x / 1000.0 if x > 1e11 else x
        try:
            clean.append({'id': tid, 'title': _clip(it.get('title'), 80), 'level': lv if lv in CEFR else '',
                          'm': int(round(_num(it.get('m'), 'm', 0, 100) or 0)), 'next': ts(it.get('next')),
                          'last': ts(it.get('last')), 'n': int(_num(it.get('n'), 'n', 0, 100000) or 0)})
        except LearningHubError:
            continue
    extra = {}
    cfg = data.get('cfg') if isinstance(data.get('cfg'), dict) else {}
    lv = str(cfg.get('level') or '').upper()
    if lv in CEFR:
        extra['placement_level'] = lv
        extra['placed'] = bool(cfg.get('placed'))
    total = data.get('total')
    if isinstance(total, int) and 0 < total <= 1000:
        extra['total_topics'] = total
    prev = get_module_state(chat_id, module) or {}
    prev_items = {it.get('id'): it for it in prev.get('items', []) if isinstance(it, dict)}
    for it in clean:   # vỏ app gửi snapshot không có tên chủ điểm → giữ tên/trình độ từ lần trang Ngữ pháp gửi trước
        old = prev_items.get(it['id']) or {}
        if not it['title'] and old.get('title'):
            it['title'] = old['title']
        if not it['level'] and old.get('level'):
            it['level'] = old['level']
    for k in ('placement_level', 'placed', 'total_topics'):
        if k not in extra and k in prev:
            extra[k] = prev[k]
    state = {'items': clean, **extra}
    with learner.LOCK:
        c = _conn()
        try:
            c.execute('INSERT INTO learning_module_state(chat_id,module,state_json,updated_at) VALUES(?,?,?,?) '
                      'ON CONFLICT(chat_id,module) DO UPDATE SET state_json=excluded.state_json, updated_at=excluded.updated_at',
                      (int(chat_id), module, _dumps(state), now))
            c.commit()
        finally:
            c.close()
    return {'ok': True, 'module': module, 'items': len(clean)}


def get_module_state(chat_id, module):
    with learner.LOCK:
        c = _conn()
        try:
            r = c.execute('SELECT state_json, updated_at FROM learning_module_state WHERE chat_id=? AND module=?',
                          (int(chat_id), module)).fetchone()
        finally:
            c.close()
    if not r:
        return None
    st = _loads(r['state_json'], {})
    st['updated_at'] = r['updated_at']
    return st


# ============================================================================= adapter đọc nguồn sẵn có
def _q(c, sql, args=()):
    try:
        return c.execute(sql, args).fetchall()
    except sqlite3.Error:
        return []


def _safe(errors, name, fn, default):
    try:
        return fn()
    except Exception as exc:   # một nguồn lỗi không làm hỏng toàn bộ
        errors[name] = f'{type(exc).__name__}: {exc}'[:200]
        return default


def _v6_state(chat_id, now, with_quota=False):
    """Số từ 6000 đến hạn + từ mới hôm nay, đọc thẳng bảng của vocab6000 (không đổi lịch SM-2/FSRS)."""
    from system import vocab6000 as v6
    v6.init_db()
    with learner.LOCK:
        c = learner.db()
        try:
            r = c.execute('SELECT COUNT(*) n, MIN(next_review) m FROM v6_progress WHERE chat_id=? AND reviews>0 '
                          'AND next_review IS NOT NULL AND next_review<=?', (int(chat_id), now)).fetchone()
            day = v6.today(now)
            d = c.execute('SELECT new_count, review_count, seconds FROM v6_daily WHERE chat_id=? AND day=?', (int(chat_id), day)).fetchone()
            started = c.execute('SELECT COUNT(*) n FROM v6_progress WHERE chat_id=? AND reviews>0', (int(chat_id),)).fetchone()['n']
        finally:
            c.close()
    out = {'due': int(r['n'] or 0), 'oldest_due': r['m'], 'learned_today': int(d['new_count']) if d else 0,
           'reviewed_today': int(d['review_count']) if d else 0, 'started': int(started or 0)}
    try:
        goal = int(v6.get_settings(chat_id)['daily_goal'])
    except Exception:
        goal = 20
    out['goal'] = out['quota'] = goal
    if with_quota:
        try:   # hạn mức thích ứng thật của module (cần dữ liệu từ vựng); lỗi → dùng mục tiêu ngày
            out['quota'] = int(v6.today_session(chat_id, now)['new_quota'])
        except Exception:
            out['quota'] = goal
    return out


def _grammar_items(chat_id):
    st = get_module_state(chat_id, 'grammar')
    return st


def _skill_rows(chat_id):
    from system import teacher_memory as tm
    tm.ensure_schema()
    with learner.LOCK:
        c = learner.db()
        try:
            prof = [dict(r) for r in _q(c, 'SELECT * FROM skill_profile WHERE chat_id=?', (int(chat_id),))]
            ev = _q(c, "SELECT skill, outcome, created_at FROM skill_evidence WHERE chat_id=? AND outcome<>'observation'", (int(chat_id),))
            src = _q(c, "SELECT target_key, source, COUNT(*) n FROM learning_events WHERE chat_id=? AND target_type='skill' "
                        "GROUP BY target_key, source", (int(chat_id),))
        finally:
            c.close()
    days, sources = {}, {}
    for r in ev:
        days.setdefault(r['skill'], set()).add(local_date(r['created_at']))
    for r in src:
        if r['source']:
            sources.setdefault(r['target_key'], set()).add(_SOURCE_VI.get(r['source'], r['source']))
    return prof, days, sources


def confidence_for(scored: int, active_days: int) -> str:
    if scored < 2:
        return 'insufficient'
    if scored >= 8 and active_days >= 3:
        return 'high'
    if scored >= 4 and active_days >= 2:
        return 'medium'
    return 'low'


def skill_estimates(chat_id) -> dict:
    """Hồ sơ năng lực từ skill_profile/skill_evidence (đúng ý nghĩa hiện có: điểm tổng hợp bằng chứng 0–100 của gia sư)."""
    prof, days, sources = _skill_rows(chat_id)
    out = {}
    for r in prof:
        key = r['skill']
        if key not in _TEACHER_SKILL_APP or not int(r.get('evidence_count') or 0):
            continue
        scored = int(r.get('scored_count') or 0)
        nd = len(days.get(key, ()))
        conf = confidence_for(scored, nd)
        show = conf != 'insufficient'
        out[key] = {'label': _TEACHER_SKILL_VI.get(key, key), 'app_skill': _TEACHER_SKILL_APP[key],
                    'score': round(float(r.get('score') or 0)) if show else None,
                    'estimated_level': (r.get('level_estimate') or None) if conf in ('medium', 'high') else None,
                    'evidence_count': int(r.get('evidence_count') or 0), 'scored_count': scored, 'active_days': nd,
                    'confidence': conf, 'sources': sorted(sources.get(key, ())), 'updated_at': r.get('updated_at')}
    return out


def _activity_rows(chat_id, since, until):
    """Hoạt động đã hoàn thành trong [since, until): (ts|None, day, module, skill, count, duration|None).
    Nguồn: event stream mới + bảng kết quả sẵn có của từng module (đọc, không ghi lại → không đếm đôi)."""
    uid = int(chat_id)
    rows = []
    with learner.LOCK:
        c = _conn()
        try:
            for r in _q(c, 'SELECT occurred_at t, source_module m, skill s, duration_seconds d FROM learning_activity_events '
                           'WHERE chat_id=? AND occurred_at>=? AND occurred_at<?', (uid, since, until)):
                rows.append((r['t'], None, r['m'], r['s'], 1, r['d']))
            simple = (
                ('vocabulary', 'vocabulary', 'SELECT created_at t FROM vocab_events WHERE chat_id=? AND created_at>=? AND created_at<?'),
                ('grammar_chat', 'grammar', 'SELECT created_at t FROM grammar_events WHERE chat_id=? AND created_at>=? AND created_at<?'),
                ('listening', 'listening', 'SELECT completed_at t FROM listening_attempts WHERE chat_id=? AND completed_at>=? AND completed_at<?'),
                ('speaking', 'speaking', 'SELECT created_at t FROM speaking_turns WHERE chat_id=? AND created_at>=? AND created_at<?'),
                ('writing', 'writing', 'SELECT submitted_at t FROM writing_attempts WHERE chat_id=? AND submitted_at>=? AND submitted_at<?'),
                ('lesson', 'general', "SELECT completed_at t FROM lesson_history WHERE chat_id=? AND status='completed' AND completed_at>=? AND completed_at<?"),
            )
            for module, skill, sql in simple:
                for r in _q(c, sql, (uid, since, until)):
                    if r['t']:
                        rows.append((r['t'], None, module, skill, 1, None))
            for r in _q(c, "SELECT ended_at t, duration_sec d FROM teacher_sessions WHERE chat_id=? AND status IN ('ended','summarized') "
                           "AND learner_turns>=1 AND ended_at>=? AND ended_at<?", (uid, since, until)):
                rows.append((r['t'], None, 'teacher_live', 'speaking', 1, r['d']))
            d0, d1 = local_date(since), local_date(until - 1)
            for r in _q(c, 'SELECT day, new_count, review_count, seconds FROM v6_daily WHERE chat_id=? AND day>=? AND day<=?', (uid, d0, d1)):
                n = int(r['new_count'] or 0) + int(r['review_count'] or 0)
                if n:
                    rows.append((None, r['day'], 'vocab6000', 'vocabulary', n, float(r['seconds'] or 0) or None))
        finally:
            c.close()
    return rows


def activity_summary(chat_id, days=7, now=None) -> dict:
    now = time.time() if now is None else now
    days = max(1, min(90, int(days)))
    since = day_start(local_date(now)) - (days - 1) * DAY
    rows = _activity_rows(chat_id, since, now + 1)
    by_skill, by_module, active, per_day = {}, {}, set(), {}
    secs, sec_sources = 0.0, set()
    for t, day, module, skill, n, dur in rows:
        d = day or local_date(t)
        active.add(d)
        per_day[d] = per_day.get(d, 0) + n
        by_module[module] = by_module.get(module, 0) + n
        by_skill[skill] = by_skill.get(skill, 0) + n
        if dur:
            secs += float(dur)
            sec_sources.add(module)
    return {'days': days, 'since': since, 'active_days': len(active), 'total': sum(by_module.values()),
            'by_skill': by_skill, 'by_module': by_module, 'per_day': dict(sorted(per_day.items())),
            'tracked_minutes': round(secs / 60) if secs else 0, 'tracked_minutes_sources': sorted(sec_sources)}


# ============================================================================= Review Center
def _item(item_id, module, skill, category, title, reason, priority, deep_link, *, subtitle='', count=None, due_at=None,
          minutes=None, target=None, group_link='') -> dict:
    return {'item_id': item_id, 'source_module': module, 'skill': skill, 'category': category, 'title': title,
            'subtitle': subtitle, 'reason': reason, 'priority': round(min(99.0, max(0.0, priority)), 1), 'due_at': due_at,
            'count': count, 'estimated_minutes': minutes, 'deep_link': deep_link, 'group_link': group_link, 'target': target or {}}


def _overdue_days(due_at, now):
    try:
        return max(0.0, (now - float(due_at)) / DAY) if due_at else 0.0
    except (TypeError, ValueError):
        return 0.0


def _rv_review_coach(chat_id, now):
    from system import review_coach
    cnt = review_coach.due_counts(chat_id, now)
    out = []
    if cnt.get('mistakes'):
        n = int(cnt['mistakes'])
        out.append(_item('review_coach:mistakes', 'review', 'general', 'mistakes', f'Ôn {n} lỗi hay lặp lại', 'due',
                         PRIORITY_DUE + min(10, n), 'cmd:/ontap', subtitle='Lỗi gia sư đã ghi nhớ, đến lúc ôn lại',
                         count=n, minutes=max(2, min(10, math.ceil(n * 0.8)))))
    if cnt.get('vocabulary'):
        n = int(cnt['vocabulary'])
        out.append(_item('review_coach:vocab', 'review', 'vocabulary', 'vocabulary', f'Ôn {n} từ đã học với gia sư', 'due',
                         PRIORITY_DUE + min(8, n / 2), 'cmd:/ontap', subtitle='Từ trong sổ từ vựng của gia sư đến hạn ôn',
                         count=n, minutes=max(2, min(10, math.ceil(n * 0.5)))))
    return out


def _rv_vocab6000(chat_id, now):
    s = _v6_state(chat_id, now)
    if not s['due']:
        return []
    n = s['due']   # đếm đúng điều kiện "đến hạn" của vocab6000.today_session
    return [_item('vocab6000:due', 'vocab6000', 'vocabulary', 'vocabulary', f'Ôn {n} từ 6000 đến hạn', 'due',
                  PRIORITY_DUE + min(10, n / 10) + min(5, _overdue_days(s['oldest_due'], now)), '/webapp/tu6000/#/review',
                  subtitle='Lộ trình 6000 từ · lịch ôn của module', count=n, due_at=s['oldest_due'],
                  minutes=max(3, min(15, math.ceil(n / 4))))]


def _rv_grammar(chat_id, now):
    st = _grammar_items(chat_id)
    if not st:
        return []
    out = []
    for it in st.get('items', []):
        nx, m = it.get('next'), int(it.get('m') or 0)
        lv = it.get('level') or ''
        if not lv:
            mlv = re.match(r'^g-([abc][12])-', it['id'])
            lv = mlv.group(1).upper() if mlv else ''
        title = it.get('title') or ('Chủ điểm ngữ pháp ' + lv).strip()
        target = {'topic_id': it['id'], 'level': lv, 'mastery': m}
        if nx and nx <= now:
            out.append(_item('grammar:' + it['id'], 'grammar', 'grammar', 'grammar', title, 'due',
                             PRIORITY_DUE + min(8, _overdue_days(nx, now)) + (5 if m < 50 else 0),
                             '/webapp/grammar?topic=' + it['id'], subtitle=(lv + ' · ' if lv else '') + f'Nắm vững {m}% · đến hạn ôn',
                             due_at=nx, minutes=3, target=target, group_link='/webapp/grammar#/review'))
        elif int(it.get('n') or 0) >= 1 and m < 50:
            out.append(_item('grammar:' + it['id'], 'grammar', 'grammar', 'grammar', title, 'weak_area',
                             PRIORITY_WEAK + (50 - m) / 5, '/webapp/grammar?topic=' + it['id'],
                             subtitle=(lv + ' · ' if lv else '') + f'Nắm vững {m}% (dưới 50%)', minutes=6, target=target))
    return out


def _rv_teacher(chat_id, now):
    """Lỗi/khái niệm đến hạn mà phiên /ontap không xử lý (phát âm, nghe, thiếu ví dụ) → ôn cùng giáo viên Live."""
    from system import review_coach, teacher_memory as tm
    tm.ensure_schema()
    nt = tuple(review_coach._NOT_TEXT)
    ph = ','.join('?' * len(nt))
    out = []
    with learner.LOCK:
        c = learner.db()
        try:
            pats = _q(c, f"SELECT id,label,error_type,occurrences,next_review_at FROM mistake_patterns WHERE chat_id=? AND next_review_at<=? "
                         f"AND status NOT IN ('merged','mastered') AND (error_type IN ({ph}) OR COALESCE(example_wrong,'')='' "
                         f"OR COALESCE(example_correct,'')='') ORDER BY occurrences DESC LIMIT 8", (int(chat_id), now, *nt))
            cons = _q(c, "SELECT id,label,kind,state,next_review_at FROM concept_progress WHERE chat_id=? AND next_review_at<=? "
                         "AND state<>'mastered' ORDER BY CASE state WHEN 'forgotten' THEN 0 WHEN 'practicing' THEN 1 ELSE 2 END, "
                         "next_review_at LIMIT 8", (int(chat_id), now))
        finally:
            c.close()
    for r in pats:
        pron = r['error_type'] in ('pronunciation', 'word_stress', 'sentence_stress')
        out.append(_item(f"teacher:pattern:{r['id']}", 'teacher_live', 'pronunciation' if pron else 'general',
                         'speaking' if pron else 'mistakes', r['label'] or 'Lỗi cần ôn', 'due',
                         PRIORITY_DUE - 5 + min(8, int(r['occurrences'] or 0)), '/webapp/vip?teacher=1',
                         subtitle=f"Lặp lại {int(r['occurrences'] or 0)} lần · ôn cùng giáo viên Live", due_at=r['next_review_at'],
                         target={'pattern_id': r['id']}))
    cat = {'grammar': 'grammar', 'vocabulary': 'vocabulary', 'expression': 'vocabulary', 'pronunciation': 'speaking', 'listening': 'listening'}
    for r in cons:
        k = r['kind'] or 'other'
        out.append(_item(f"teacher:concept:{r['id']}", 'teacher_live', cat.get(k, 'general') if cat.get(k) != 'speaking' else 'pronunciation',
                         cat.get(k, 'mistakes'), r['label'] or 'Kiến thức cần ôn', 'due',
                         PRIORITY_DUE - 8 + (6 if r['state'] == 'forgotten' else 0), '/webapp/vip?teacher=1',
                         subtitle=('Đã quên · ' if r['state'] == 'forgotten' else '') + 'ôn cùng giáo viên Live',
                         due_at=r['next_review_at'], target={'concept_id': r['id']}))
    return out


_SKILL_LINK = {'vocabulary': 'tile:menu:vocab', 'grammar': '/webapp/grammar', 'listening': 'tile:menu:listening',
               'speaking': 'tile:menu:speaking', 'writing': 'tile:menu:writing', 'pronunciation': 'tile:menu:speaking',
               'reading': '/webapp/exam?exam=ielts'}
_SKILL_VI = {'vocabulary': 'Từ vựng', 'grammar': 'Ngữ pháp', 'listening': 'Nghe', 'speaking': 'Nói', 'writing': 'Viết',
             'pronunciation': 'Phát âm', 'reading': 'Đọc', 'general': 'Tổng hợp', 'math': 'Toán (SAT)'}


def _rv_lesson_errors(chat_id, now):
    """Câu sai gần đây trong bài học (lesson_review_queue, 14 ngày) — chỉ đọc, không đánh dấu xong."""
    with learner.LOCK:
        c = learner.db()
        try:
            rows = _q(c, "SELECT skill, COUNT(*) n, MIN(due_at) d FROM lesson_review_queue WHERE chat_id=? AND status='due' "
                         "AND due_at<=? AND created_at>=? GROUP BY skill", (int(chat_id), now, now - 14 * DAY))
        finally:
            c.close()
    out = []
    for r in rows:
        sk = r['skill']
        if sk not in _SKILL_LINK:
            continue
        n = int(r['n'] or 0)
        out.append(_item('lesson_errors:' + sk, 'lesson', sk, sk if sk in ('vocabulary', 'grammar', 'listening', 'speaking', 'writing') else 'mistakes',
                         f'{_SKILL_VI[sk]}: {n} câu sai gần đây', 'recent_error', PRIORITY_RECENT_ERROR + min(10, n * 2),
                         _SKILL_LINK[sk], subtitle='Từ các bài học và câu trả lời trong 14 ngày qua', count=n, due_at=r['d'], minutes=8))
    return out


def _rv_skills(chat_id, now):
    est = skill_estimates(chat_id)
    out = []
    for key, s in est.items():
        if s['score'] is None or s['scored_count'] < WEAK_SKILL_MIN_SCORED or s['score'] >= WEAK_SKILL_SCORE:
            continue
        app = s['app_skill']
        out.append(_item('skill:' + key, 'teacher_live', app, app if app in ('vocabulary', 'grammar', 'listening', 'speaking', 'writing') else 'speaking',
                         f"{s['label']} đang yếu", 'weak_area', PRIORITY_WEAK + (WEAK_SKILL_SCORE - s['score']) / 4,
                         _SKILL_LINK.get(app, 'tile:menu:speaking'),
                         subtitle=f"Điểm bằng chứng {s['score']}/100 · {s['scored_count']} lần chấm · độ tin cậy {s['confidence']}",
                         minutes=10, target={'skill': key, 'app_skill': app}))
    return out


def _rv_exam(chat_id, now):
    """Đề xuất luyện lại phần IELTS có band thấp nhất (cần ≥ 2 phần có điểm trong 60 ngày). Từng câu sai: CHƯA TÍCH HỢP."""
    evs = [e for e in recent_events(chat_id, days=60, limit=300, source_module='exam_ielts')
           if e['activity_type'] == 'exam_section_complete' and e['score'] is not None and e['skill'] in ENGLISH_SKILLS]
    latest = {}
    for e in evs:   # mới nhất trước
        latest.setdefault(e['skill'], e)
    if len(latest) < 2:
        return []
    sk, e = min(latest.items(), key=lambda kv: kv[1]['score'])
    vi = {'listening': 'Listening', 'reading': 'Reading', 'writing': 'Writing', 'speaking': 'Speaking'}.get(sk, sk)
    return [_item('exam_ielts:' + sk, 'exam_ielts', sk, 'exam', f'IELTS {vi}: luyện lại phần yếu nhất', 'recommended',
                  PRIORITY_RECOMMENDED + 5, '/webapp/exam?exam=ielts',
                  subtitle=f"Band ước tính gần nhất {e['score']:.1f}/9 (điểm mô phỏng, không phải kết quả thi chính thức)",
                  minutes=20, target={'section': sk})]


REVIEW_SOURCES = (('review_coach', _rv_review_coach), ('vocab6000', _rv_vocab6000), ('grammar', _rv_grammar),
                  ('teacher_live', _rv_teacher), ('lesson', _rv_lesson_errors), ('skills', _rv_skills), ('exam', _rv_exam))


def get_review_queue(chat_id, limit=50, now=None, sources=None) -> dict:
    now = time.time() if now is None else now
    limit = max(1, min(200, int(limit or 50)))
    items, status, errors = [], {}, {}
    for name, fn in (sources or REVIEW_SOURCES):
        got = _safe(errors, name, lambda fn=fn: fn(chat_id, now), None)
        if got is None:
            status[name] = 'error'
            continue
        status[name] = 'ok' if got else 'no_data'
        items.extend(got)
    seen, uniq = set(), []
    for it in sorted(items, key=lambda x: (-x['priority'], x['due_at'] or now)):
        if it['item_id'] in seen:
            continue
        seen.add(it['item_id'])
        uniq.append(it)
    groups = {'due': 0, 'improve': 0, 'recommended': 0}
    by_module, by_category, total_due = {}, {}, 0
    for it in uniq:
        g = 'due' if it['reason'] == 'due' else 'recommended' if it['reason'] == 'recommended' else 'improve'
        it['group'] = g
        groups[g] += 1
        by_category[it['category']] = by_category.get(it['category'], 0) + 1
        if it['reason'] == 'due':
            n = int(it['count'] or 1)
            total_due += n
            by_module[it['source_module']] = by_module.get(it['source_module'], 0) + n
    return {'ok': True, 'generated_at': now, 'total_due': total_due, 'by_module': by_module, 'by_category': by_category,
            'groups': groups, 'items': uniq[:limit], 'truncated': len(uniq) > limit, 'sources': status, 'errors': errors}


# ============================================================================= Study Planner
def _student(chat_id):
    try:
        return learner.get_student(chat_id) or {}
    except Exception:
        return {}


def get_plan_settings(chat_id) -> dict:
    with learner.LOCK:
        c = _conn()
        try:
            r = c.execute('SELECT * FROM learning_plan_settings WHERE chat_id=?', (int(chat_id),)).fetchone()
        finally:
            c.close()
    st = _student(chat_id)
    if r:
        return {'daily_minutes': int(r['daily_minutes']), 'focus_skills': [s for s in _loads(r['focus_skills'], []) if s in ENGLISH_SKILLS],
                'include_new_learning': bool(r['include_new_learning']), 'include_review': bool(r['include_review']),
                'goal': st.get('goal') or '', 'source': 'user', 'choices': list(PLANNER_MINUTES)}
    dm = st.get('daily_minutes')
    try:
        dm = int(dm)
    except (TypeError, ValueError):
        dm = None
    return {'daily_minutes': dm if dm in PLANNER_MINUTES else PLANNER_DEFAULT_MINUTES, 'focus_skills': [],
            'include_new_learning': True, 'include_review': True, 'goal': st.get('goal') or '',
            'source': 'profile' if dm in PLANNER_MINUTES else 'default', 'choices': list(PLANNER_MINUTES)}


def set_plan_settings(chat_id, data, now=None) -> dict:
    now = time.time() if now is None else now
    if not isinstance(data, dict):
        raise LearningHubError('invalid_payload', 'Dữ liệu phải là object JSON')
    cur = get_plan_settings(chat_id)
    if 'daily_minutes' in data:
        try:
            dm = int(data['daily_minutes'])
        except (TypeError, ValueError):
            dm = None
        if dm not in PLANNER_MINUTES:
            raise LearningHubError('invalid_daily_minutes', 'Thời lượng phải là 10, 15, 20, 30, 45 hoặc 60 phút', 'daily_minutes')
        cur['daily_minutes'] = dm
    if 'focus_skills' in data:
        fs = data['focus_skills']
        if not isinstance(fs, list) or len(fs) > 3 or any(s not in ENGLISH_SKILLS for s in fs):
            raise LearningHubError('invalid_focus_skills', 'focus_skills: tối đa 3 kỹ năng hợp lệ', 'focus_skills')
        cur['focus_skills'] = list(dict.fromkeys(fs))
    for k in ('include_new_learning', 'include_review'):
        if k in data:
            if not isinstance(data[k], bool):
                raise LearningHubError('invalid_' + k, f'{k} phải là true/false', k)
            cur[k] = data[k]
    with learner.LOCK:
        c = _conn()
        try:
            c.execute('INSERT INTO learning_plan_settings(chat_id,daily_minutes,focus_skills,include_new_learning,include_review,updated_at) '
                      'VALUES(?,?,?,?,?,?) ON CONFLICT(chat_id) DO UPDATE SET daily_minutes=excluded.daily_minutes, '
                      'focus_skills=excluded.focus_skills, include_new_learning=excluded.include_new_learning, '
                      'include_review=excluded.include_review, updated_at=excluded.updated_at',
                      (int(chat_id), cur['daily_minutes'], _dumps(cur['focus_skills']), int(cur['include_new_learning']),
                       int(cur['include_review']), now))
            c.commit()
        finally:
            c.close()
    return get_plan_settings(chat_id)


def _cand(key, category, module, activity, skill, title, desc, mn, pref, mx, item_priority, link, target=None, why=''):
    return {'task_key': key, 'category': category, 'source_module': module, 'activity_type': activity, 'skill': skill,
            'title': title, 'description': desc, 'min': int(mn), 'pref': int(pref), 'max': int(mx),
            'priority': PLANNER_WEIGHTS[category] + min(9.9, max(0.0, item_priority) / 10.0), 'deep_link': link,
            'target': target or {}, 'why': why}


_GOAL_RULES = ((('thi', 'ielts', 'exam', 'toeic', 'sat'), 'reading'),
               (('công việc', 'business', 'văn phòng'), 'writing'),
               (('giao tiếp', 'nói', 'du lịch', 'conversation', 'travel', 'fluency', 'speaking'), 'speaking'))


def goal_skill(goal):
    """Mục tiêu trong hồ sơ (chuỗi tiếng Việt của PROFILE_CHOICES/goal tự do) → kỹ năng ưu tiên; None = học toàn diện."""
    g = str(goal or '').lower()
    for words, skill in _GOAL_RULES:
        if any(w in g for w in words):
            return skill
    return None


def _plan_candidates(chat_id, settings, now):
    """Ứng viên task: chỉ từ dữ liệu thật (Review Center, kỹ năng yếu có bằng chứng) + hoạt động theo mục tiêu.
    Trả (candidates, facts) — facts dùng để viết lời giải thích xác định."""
    errors = {}
    cands = []
    q = get_review_queue(chat_id, limit=200, now=now)
    items = q['items']
    facts = {'due_total': q['total_due'], 'weak': [], 'provisional': False, 'review_errors': q['errors']}
    if settings['include_review']:
        rc = [i for i in items if i['source_module'] == 'review' and i['reason'] == 'due']
        if rc:
            n = sum(int(i['count'] or 0) for i in rc)
            cands.append(_cand('review:app', 'review', 'review', 'review_session_complete', 'general', f'Ôn {n} mục lỗi & từ đến hạn',
                               'Phiên ôn nhanh với gia sư: lỗi hay lặp lại và từ trong sổ', 3, min(10, max(3, math.ceil(n * 0.7))), 12,
                               max(i['priority'] for i in rc), 'cmd:/ontap', {'count': n}, 'đến hạn ôn'))
        v6 = next((i for i in items if i['item_id'] == 'vocab6000:due'), None)
        if v6:
            n = int(v6['count'] or 0)
            cands.append(_cand('review:vocab6000', 'review', 'vocab6000', 'review', 'vocabulary', f'Ôn {n} từ 6000 đến hạn',
                               'Ôn đúng lúc sắp quên giúp nhớ lâu', 3, max(3, min(12, math.ceil(n / 4))), 15, v6['priority'],
                               '/webapp/tu6000/#/review', {'count': n}, 'đến hạn ôn'))
        gd = [i for i in items if i['source_module'] == 'grammar' and i['reason'] == 'due']
        if gd:
            n = len(gd)
            cands.append(_cand('review:grammar', 'review', 'grammar', 'grammar_review_complete', 'grammar',
                               f'Ôn {n} chủ điểm ngữ pháp đến hạn', 'Ôn xen kẽ các chủ điểm, lịch ôn tự giãn cách', 3,
                               min(8, 3 + n), 10, max(i['priority'] for i in gd), '/webapp/grammar#/review',
                               {'count': n, 'topics': [i['target'].get('topic_id') for i in gd[:6]]}, 'đến hạn ôn'))
    # Kỹ năng yếu có bằng chứng (tối đa 2 được chọn ở bước xếp lịch)
    weak_seen = set()
    for i in items:
        if i['reason'] not in ('weak_area', 'recent_error') or i['source_module'] == 'exam_ielts':
            continue
        sk = 'speaking' if i['skill'] == 'pronunciation' and i['item_id'].startswith('skill:') else i['skill']
        if sk not in SKILL_ACTIVITY or sk in weak_seen:
            continue
        weak_seen.add(sk)
        module, link, title, desc, mn, pref, mx = SKILL_ACTIVITY[sk]
        target = {'skill': sk, 'evidence': i['item_id']}
        if sk == 'grammar' and i['source_module'] == 'grammar' and i['target'].get('topic_id'):
            link = '/webapp/grammar?topic=' + i['target']['topic_id']
            title = 'Ngữ pháp: luyện lại ' + i['title']
            target['topic_id'] = i['target']['topic_id']
        facts['weak'].append(i['title'])
        cands.append(_cand('weak:' + sk, 'weak', module, 'practice', sk, title, desc + ' · ' + i['subtitle'], mn, pref, mx,
                           i['priority'], link, target, 'củng cố điểm yếu có bằng chứng'))
    # Mục tiêu + học mới
    goal = settings.get('goal') or ''
    goal_skills = []
    gs = goal_skill(goal)
    if gs:
        goal_skills.append(gs)
    for s in settings.get('focus_skills') or []:
        if s not in goal_skills:
            goal_skills.insert(0, s)
    for gs in goal_skills[:2]:
        if gs not in SKILL_ACTIVITY or ('weak:' + gs) in {c['task_key'] for c in cands}:
            continue
        module, link, title, desc, mn, pref, mx = SKILL_ACTIVITY[gs]
        bonus = 8 if gs in (settings.get('focus_skills') or []) else 0
        cands.append(_cand('goal:' + gs, 'goal', module, 'practice', gs, title, desc, mn, pref, mx, 20 + bonus * 5, link,
                           {'skill': gs, 'goal': goal}, 'theo mục tiêu "' + goal + '"' if goal else 'kỹ năng bạn chọn tập trung'))
    if settings['include_new_learning']:
        v6s = _safe(errors, 'vocab6000', lambda: _v6_state(chat_id, now, with_quota=True), None)
        if v6s:
            rem = max(0, int(v6s['quota']) - int(v6s['learned_today']))
            if rem:
                cands.append(_cand('new:vocab6000', 'new', 'vocab6000', 'lesson_complete', 'vocabulary', f'Học {rem} từ mới (6000 từ)',
                                   'Từ mới theo chủ đề, có Mindmap', 4, max(4, min(10, math.ceil(rem / 2.5))), 12, 10,
                                   '/webapp/tu6000/#/learn', {'count': rem, 'learned_at_plan': v6s['learned_today']}, 'học mới mỗi ngày'))
        gst = _grammar_items(chat_id)
        done = sum(1 for it in (gst or {}).get('items', []) if int(it.get('m') or 0) >= 80)
        total = (gst or {}).get('total_topics') or 64
        if done < total and 'weak:grammar' not in {c['task_key'] for c in cands}:
            cands.append(_cand('new:grammar', 'new', 'grammar', 'topic_practice_complete', 'grammar', 'Ngữ pháp: học tiếp một chủ điểm',
                               'Bài 7 bước theo lộ trình A1 → C2', 6, 8, 12, 8, '/webapp/grammar', {}, 'học mới theo lộ trình'))
        cands.append(_cand('new:lesson', 'new', 'lesson', 'lesson_complete', 'general', 'Bài học theo trình độ',
                           'Gia sư soạn bài theo trình độ và mục tiêu của bạn', 8, 10, 15, 6 if goal != 'Học toàn diện' else 15,
                           'tile:menu:lesson', {}, 'học mới theo trình độ'))
    act = _safe(errors, 'activity', lambda: activity_summary(chat_id, 14, now), {'total': 0})
    facts['provisional'] = not facts['due_total'] and not facts['weak'] and not act.get('total')
    facts['errors'] = errors
    return cands, facts


def select_tasks(cands, budget, settings=None, exclude_keys=()):
    """Chọn + phân bổ thời gian xác định. Dung sai: max(2 phút, 10 % budget). 3–5 task tùy budget."""
    budget = max(0, int(budget))
    tol = max(2, int(round(budget * 0.1)))
    cap = budget + tol
    max_tasks = 3 if budget <= 15 else 4 if budget <= 30 else 5
    pool = sorted((c for c in cands if c['task_key'] not in exclude_keys), key=lambda c: (-c['priority'], c['task_key']))
    has_core = any(c['category'] in ('review', 'weak') for c in pool)
    chosen, used, n_weak, n_new = [], 0, 0, 0
    for c in pool:
        if len(chosen) >= max_tasks:
            break
        if c['category'] == 'weak' and n_weak >= 2:
            continue
        if c['category'] in ('goal', 'new') and has_core and n_new >= 1:
            continue
        m = c['pref']
        if used + m > cap:
            m = max(c['min'], cap - used)
            if used + m > cap:
                continue
        chosen.append(dict(c, minutes=m))
        used += m
        if c['category'] == 'weak':
            n_weak += 1
        if c['category'] in ('goal', 'new'):
            n_new += 1
    if not chosen and pool and budget > 0:
        c = pool[0]
        chosen.append(dict(c, minutes=min(c['min'], cap)))
        used = chosen[0]['minutes']
    # còn dư thời gian → kéo dài task theo thứ tự ưu tiên tới mức tối đa của task
    progress = True
    while used < budget and progress:
        progress = False
        for t in chosen:
            if used >= budget:
                break
            if t['minutes'] < t['max']:
                t['minutes'] += 1
                used += 1
                progress = True
    return chosen, used


def _plan_summary(facts, tasks, budget, used):
    if not tasks:
        return 'Hôm nay chưa có gì cần làm thêm. Bạn có thể học tự do hoặc tăng thời lượng để nhận thêm hoạt động.'
    parts = []
    if facts.get('provisional'):
        parts.append('Kế hoạch khởi động (tạm thời): app chưa có đủ dữ liệu học của bạn nên chọn các hoạt động cân bằng.')
    if facts.get('due_total'):
        parts.append(f"Có {facts['due_total']} mục đến hạn ôn nên ôn tập được xếp trước.")
    if facts.get('weak'):
        parts.append('Củng cố: ' + ', '.join(facts['weak'][:2]) + '.')
    parts.append(f'Tổng khoảng {used} phút cho mục tiêu {budget} phút/ngày.')
    return ' '.join(parts)


def _task_row(r) -> dict:
    d = dict(r)
    d['target'] = _loads(d.pop('target_json', '{}'), {})
    return d


def _close_old_plans(c, chat_id, plan_date, now):
    for p in c.execute("SELECT id FROM learning_plans WHERE chat_id=? AND plan_date<? AND status='active'", (chat_id, plan_date)).fetchall():
        c.execute("UPDATE learning_plans SET status='closed', updated_at=? WHERE id=?", (now, p['id']))


def build_daily_plan(chat_id, plan_date=None, daily_minutes=None, force=False, now=None) -> dict:
    """Tạo kế hoạch hôm nay nếu chưa có (idempotent). force=True: giữ task completed/skipped, thay task pending/in_progress."""
    now = time.time() if now is None else now
    uid = int(chat_id)
    pdate = plan_date or local_date(now)
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', str(pdate)):
        raise LearningHubError('invalid_plan_date', 'plan_date phải có dạng YYYY-MM-DD', 'plan_date')
    if daily_minutes is not None:
        set_plan_settings(uid, {'daily_minutes': daily_minutes}, now)
    settings = get_plan_settings(uid)
    with learner.LOCK:
        c = _conn()
        try:
            _close_old_plans(c, uid, pdate, now)
            c.commit()
            row = c.execute('SELECT * FROM learning_plans WHERE chat_id=? AND plan_date=?', (uid, pdate)).fetchone()
        finally:
            c.close()
    changed_minutes = bool(row) and int(row['daily_minutes']) != settings['daily_minutes']
    if row and not force and not changed_minutes:
        sync_plan_progress(uid, pdate, now)
        extra = _top_up_due(uid, row, settings, now)
        out = get_daily_plan(uid, pdate)
        out.update(extra)
        return out
    # 1) đọc toàn bộ dữ liệu TRƯỚC khi mở giao dịch ghi (tránh khóa chéo giữa các connection)
    cands, facts = _plan_candidates(uid, settings, now)
    with learner.LOCK:
        c = _conn()
        try:
            kept = []
            if row:
                plan_id = row['id']
                c.execute("DELETE FROM learning_plan_tasks WHERE plan_id=? AND status IN ('pending','in_progress')", (plan_id,))
                kept = [dict(r) for r in c.execute('SELECT * FROM learning_plan_tasks WHERE plan_id=?', (plan_id,)).fetchall()]
            else:
                cur = c.execute('INSERT OR IGNORE INTO learning_plans(chat_id,plan_date,status,daily_minutes,goal,algorithm_version,'
                                'settings_json,summary,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
                                (uid, pdate, 'active', settings['daily_minutes'], settings['goal'], ALGORITHM_VERSION,
                                 _dumps({k: settings[k] for k in ('daily_minutes', 'focus_skills', 'include_new_learning', 'include_review')}),
                                 '', now, now))
                plan_id = cur.lastrowid if cur.rowcount else c.execute(
                    'SELECT id FROM learning_plans WHERE chat_id=? AND plan_date=?', (uid, pdate)).fetchone()['id']
            spent = sum(int(t['estimated_minutes']) for t in kept if t['status'] == 'completed')
            budget = max(0, settings['daily_minutes'] - spent)
            chosen, used = select_tasks(cands, budget, settings, exclude_keys={t['task_key'] for t in kept})
            for t in chosen:
                target = dict(t['target'])
                target['why'] = t['why']
                target['category'] = t['category']
                c.execute('INSERT OR IGNORE INTO learning_plan_tasks(plan_id,task_key,source_module,activity_type,skill,title,description,'
                          'estimated_minutes,priority,deep_link,target_json,status,completed_event_id,created_at,updated_at) '
                          'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                          (plan_id, t['task_key'], t['source_module'], t['activity_type'], t['skill'], _clip(t['title'], 120),
                           _clip(t['description'], 240), int(t['minutes']), round(t['priority'], 2), t['deep_link'],
                           _dumps(target), 'pending', '', now, now))
            summary = _plan_summary(facts, kept + chosen, settings['daily_minutes'], used + spent)
            c.execute("UPDATE learning_plans SET status='active', daily_minutes=?, goal=?, settings_json=?, summary=?, updated_at=? WHERE id=?",
                      (settings['daily_minutes'], settings['goal'],
                       _dumps({**{k: settings[k] for k in ('daily_minutes', 'focus_skills', 'include_new_learning', 'include_review')},
                               'provisional': facts['provisional']}), summary, now, plan_id))
            c.commit()
        except Exception:
            c.rollback()
            raise
        finally:
            c.close()
    sync_plan_progress(uid, pdate, now)
    out = get_daily_plan(uid, pdate)
    out['rebuilt'] = bool(row)
    return out


def _top_up_due(uid, row, settings, now) -> dict:
    """Kế hoạch đã có trong ngày: nội dung ĐẾN HẠN mới xuất hiện (vd. vừa đồng bộ Ngữ pháp) được THÊM vào nếu còn
    ngân sách thời gian; không xóa/đổi task cũ, không vượt dung sai. Không đủ chỗ → trả 'missing_due' để UI gợi ý "Tạo lại"."""
    if not settings.get('include_review', True) or row['status'] == 'closed':
        return {'added': [], 'missing_due': []}
    errors = {}
    got = _safe(errors, 'candidates', lambda: _plan_candidates(uid, settings, now), None)
    if not got:
        return {'added': [], 'missing_due': []}
    due = sorted((c for c in got[0] if c['category'] == 'review'), key=lambda c: -c['priority'])
    with learner.LOCK:
        c = _conn()
        try:
            tasks = [dict(r) for r in c.execute('SELECT task_key, status, estimated_minutes FROM learning_plan_tasks WHERE plan_id=?', (row['id'],)).fetchall()]
            keys = {t['task_key'] for t in tasks}
            budget = int(row['daily_minutes'])
            cap = budget + max(2, int(round(budget * 0.1)))
            max_tasks = (3 if budget <= 15 else 4 if budget <= 30 else 5) + 1
            used = sum(int(t['estimated_minutes']) for t in tasks if t['status'] != 'skipped')
            active = sum(1 for t in tasks if t['status'] != 'skipped')
            added, missing = [], []
            for cd in due:
                if cd['task_key'] in keys:
                    continue
                if used + cd['min'] <= cap and active < max_tasks:
                    m = min(cd['pref'], cap - used)
                    target = dict(cd['target'], why=cd['why'] + ' (mới đến hạn)', category=cd['category'])
                    c.execute('INSERT OR IGNORE INTO learning_plan_tasks(plan_id,task_key,source_module,activity_type,skill,title,description,'
                              'estimated_minutes,priority,deep_link,target_json,status,completed_event_id,created_at,updated_at) '
                              'VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
                              (row['id'], cd['task_key'], cd['source_module'], cd['activity_type'], cd['skill'], _clip(cd['title'], 120),
                               _clip(cd['description'], 240), int(m), round(cd['priority'], 2), cd['deep_link'], _dumps(target), 'pending', '', now, now))
                    used += m
                    active += 1
                    added.append(cd['task_key'])
                else:
                    missing.append(cd['title'])
            if added:
                _refresh_plan_status(c, row['id'], now)
                c.commit()
        finally:
            c.close()
    return {'added': added, 'missing_due': missing}


def get_daily_plan(chat_id, plan_date=None) -> dict:
    """Chỉ đọc. plan=None nếu chưa tạo."""
    uid = int(chat_id)
    pdate = plan_date or local_date()
    with learner.LOCK:
        c = _conn()
        try:
            p = c.execute('SELECT * FROM learning_plans WHERE chat_id=? AND plan_date=?', (uid, pdate)).fetchone()
            tasks = [_task_row(r) for r in c.execute('SELECT * FROM learning_plan_tasks WHERE plan_id=? ORDER BY '
                                                     "CASE status WHEN 'completed' THEN 2 WHEN 'skipped' THEN 3 ELSE 0 END, priority DESC, id",
                                                     (p['id'],)).fetchall()] if p else []
        finally:
            c.close()
    settings = get_plan_settings(uid)
    if not p:
        return {'ok': True, 'plan_date': pdate, 'plan': None, 'tasks': [], 'totals': None, 'settings': settings}
    plan = dict(p)
    plan['settings'] = _loads(plan.pop('settings_json', '{}'), {})
    done = [t for t in tasks if t['status'] == 'completed']
    totals = {'tasks': len(tasks), 'completed': len(done), 'skipped': sum(1 for t in tasks if t['status'] == 'skipped'),
              'pending': sum(1 for t in tasks if t['status'] in ('pending', 'in_progress')),
              'minutes': sum(int(t['estimated_minutes']) for t in tasks if t['status'] != 'skipped'),
              'completed_minutes': sum(int(t['estimated_minutes']) for t in done)}
    nxt = next((t for t in tasks if t['status'] in ('in_progress', 'pending')), None)
    return {'ok': True, 'plan_date': pdate, 'plan': plan, 'tasks': tasks, 'totals': totals, 'next_task': nxt, 'settings': settings,
            'provisional': bool(plan['settings'].get('provisional'))}


TASK_STATUSES = ('pending', 'in_progress', 'completed', 'skipped')


def update_task_status(chat_id, task_id, status, completed_event_id='', now=None) -> dict:
    """Người dùng đổi trạng thái task. completed không bao giờ bị đặt lại (đặc tả 13.5)."""
    now = time.time() if now is None else now
    status = _enum(status, TASK_STATUSES, 'status')
    try:
        tid = int(task_id)
    except (TypeError, ValueError):
        raise LearningHubError('invalid_task_id', 'task_id không hợp lệ', 'task_id')
    ev = _clip(completed_event_id, 120)
    with learner.LOCK:
        c = _conn()
        try:
            r = c.execute('SELECT t.* FROM learning_plan_tasks t JOIN learning_plans p ON p.id=t.plan_id WHERE t.id=? AND p.chat_id=?',
                          (tid, int(chat_id))).fetchone()
            if not r:
                raise LearningHubError('task_not_found', 'Không tìm thấy hoạt động trong kế hoạch', 'task_id')
            if r['status'] == 'completed' and status != 'completed':
                return {'ok': True, 'changed': False, 'task': _task_row(r), 'message': 'Hoạt động đã hoàn thành, giữ nguyên.'}
            if r['status'] == status:
                return {'ok': True, 'changed': False, 'task': _task_row(r)}
            cev = r['completed_event_id']
            if status == 'completed':
                cev = ev or 'manual'
            c.execute('UPDATE learning_plan_tasks SET status=?, completed_event_id=?, updated_at=? WHERE id=?', (status, cev, now, tid))
            _refresh_plan_status(c, r['plan_id'], now)
            c.commit()
            r = c.execute('SELECT * FROM learning_plan_tasks WHERE id=?', (tid,)).fetchone()
        finally:
            c.close()
    return {'ok': True, 'changed': True, 'task': _task_row(r)}


def _refresh_plan_status(c, plan_id, now):
    rows = c.execute('SELECT status FROM learning_plan_tasks WHERE plan_id=?', (plan_id,)).fetchall()
    p = c.execute('SELECT status FROM learning_plans WHERE id=?', (plan_id,)).fetchone()
    if not p or p['status'] == 'closed':
        return
    st = [r['status'] for r in rows]
    new = 'completed' if st and all(s in ('completed', 'skipped') for s in st) and 'completed' in st else 'active'
    if new != p['status']:
        c.execute('UPDATE learning_plans SET status=?, updated_at=? WHERE id=?', (new, now, plan_id))


def _task_matches(task, ev):
    t = task['target'] if isinstance(task.get('target'), dict) else _loads(task.get('target_json'), {})
    key = task['task_key']
    m, a = ev['source_module'], ev['activity_type']
    if key == 'review:grammar':
        return m == 'grammar' and a == 'grammar_review_complete'
    if task['source_module'] == 'grammar':
        if m != 'grammar' or a not in ('topic_practice_complete', 'placement_complete', 'grammar_review_complete'):
            return False
        topic = t.get('topic_id')
        return not topic or topic == ev['target_key']
    if task['source_module'] == 'exam_ielts':
        return m in ('exam_ielts', 'exam_sat') and (task['skill'] not in ENGLISH_SKILLS or ev['skill'] == task['skill'])
    return task['source_module'] == m and m not in ('review', 'vocab6000', 'lesson', 'speaking', 'listening', 'writing', 'vocabulary')


def _link_event_to_task(c, chat_id, ev, now):
    p = c.execute("SELECT id FROM learning_plans WHERE chat_id=? AND plan_date=? AND status IN ('active','completed')",
                  (chat_id, local_date(ev['occurred_at']))).fetchone()
    if not p:
        return None
    for r in c.execute("SELECT * FROM learning_plan_tasks WHERE plan_id=? AND status IN ('pending','in_progress') ORDER BY priority DESC, id",
                       (p['id'],)).fetchall():
        task = _task_row(r)
        if r['created_at'] <= ev['occurred_at'] + 5 and _task_matches(task, ev):
            c.execute("UPDATE learning_plan_tasks SET status='completed', completed_event_id=?, updated_at=? WHERE id=?",
                      (ev['event_id'], now, r['id']))
            _refresh_plan_status(c, p['id'], now)
            return r['id']
    return None


def _adapter_done(chat_id, task, now):
    """Hoàn thành dựa trên dữ liệu thật của module không phát event (6000 từ, phiên /ontap, kỹ năng chat, bài học)."""
    key, since, t = task['task_key'], float(task['created_at']), task['target']
    uid = int(chat_id)
    if key == 'review:vocab6000':
        s = _v6_state(uid, now)
        if s['reviewed_today'] and (s['due'] == 0 or s['reviewed_today'] >= int(t.get('count') or 0)):
            return 'adapter:vocab6000:review'
        return None
    if key == 'new:vocab6000':
        s = _v6_state(uid, now)
        need = int(t.get('count') or 0) + int(t.get('learned_at_plan') or 0)
        return 'adapter:vocab6000:learn' if need and s['learned_today'] >= need else None
    with learner.LOCK:
        c = learner.db()
        try:
            if key == 'review:app':
                n = c.execute('SELECT COUNT(*) n FROM learning_events WHERE chat_id=? AND source=? AND created_at>=?',
                              (uid, _REVIEW_SOURCE, since)).fetchone()['n'] if _has_table(c, 'learning_events') else 0
                if not n:
                    return None
                from system import review_coach
                left = review_coach.due_counts(uid, now)['total']
                return 'adapter:review_coach' if left == 0 or n >= int(t.get('count') or 0) else None
            link = task['deep_link']
            tile = link[len('tile:menu:'):] if link.startswith('tile:menu:') else ''
            sql = {
                'speaking': 'SELECT COUNT(*) n FROM speaking_turns WHERE chat_id=? AND created_at>=?',
                'roleplay': 'SELECT COUNT(*) n FROM speaking_turns WHERE chat_id=? AND created_at>=?',
                'listening': 'SELECT COUNT(*) n FROM listening_attempts WHERE chat_id=? AND completed_at>=?',
                'writing': 'SELECT COUNT(*) n FROM writing_attempts WHERE chat_id=? AND submitted_at>=?',
                'vocab': 'SELECT COUNT(*) n FROM vocab_events WHERE chat_id=? AND created_at>=?',
                'lesson': "SELECT COUNT(*) n FROM lesson_history WHERE chat_id=? AND status='completed' AND completed_at>=?",
            }.get(tile)
            if sql:
                rows = _q(c, sql, (uid, since))
                if rows and int(rows[0]['n'] or 0) > 0:
                    return 'adapter:' + tile
        finally:
            c.close()
    return None


def _has_table(c, name):
    return bool(c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone())


def sync_plan_progress(chat_id, plan_date=None, now=None) -> int:
    """Đối chiếu task đang chờ với dữ liệu module (chỉ đánh dấu completed khi có bằng chứng). Trả số task vừa hoàn thành."""
    now = time.time() if now is None else now
    uid = int(chat_id)
    pdate = plan_date or local_date(now)
    with learner.LOCK:
        c = _conn()
        try:
            p = c.execute('SELECT id FROM learning_plans WHERE chat_id=? AND plan_date=?', (uid, pdate)).fetchone()
            tasks = [_task_row(r) for r in c.execute("SELECT * FROM learning_plan_tasks WHERE plan_id=? AND status IN ('pending','in_progress')",
                                                     (p['id'],)).fetchall()] if p else []
        finally:
            c.close()
    if not tasks:
        return 0
    errors = {}
    done = {}
    for t in tasks:
        ev = _safe(errors, t['task_key'], lambda t=t: _adapter_done(uid, t, now), None)
        if ev:
            done[t['id']] = ev
    if not done:
        return 0
    with learner.LOCK:
        c = _conn()
        try:
            for tid, ev in done.items():
                c.execute("UPDATE learning_plan_tasks SET status='completed', completed_event_id=?, updated_at=? "
                          "WHERE id=? AND status IN ('pending','in_progress')", (ev + ':' + pdate, now, tid))
            _refresh_plan_status(c, p['id'], now)
            c.commit()
        finally:
            c.close()
    return len(done)


# ============================================================================= Overview + báo cáo
def _profile(chat_id):
    st = _student(chat_id)
    prof = {'current_level': (st.get('level') or 'A1'), 'target_level': (st.get('target_level') or 'B1'), 'goal': st.get('goal') or '',
            'assessed_level': None, 'assessed_level_source': None, 'assessments': []}
    g = get_module_state(chat_id, 'grammar') or {}
    if g.get('placed') and g.get('placement_level'):
        prof['assessments'].append({'domain': 'grammar', 'level': g['placement_level'], 'source': 'Kiểm tra trình độ ngữ pháp (12 câu)',
                                    'note': 'Chỉ phản ánh ngữ pháp, không phải trình độ tổng thể'})
    return prof


def _weak_areas(chat_id, review):
    out = []
    from system import teacher_memory as tm
    try:
        for p in tm.recurring_mistakes(chat_id, limit=4):
            out.append({'kind': 'mistake', 'title': p.get('label') or p.get('pattern') or 'Lỗi lặp lại', 'detail': f"lặp lại {p.get('occurrences', 0)} lần",
                        'source': 'Gia sư / Giáo viên'})
    except Exception:
        pass
    for it in review.get('items', []):
        if it['reason'] in ('weak_area', 'recent_error'):
            out.append({'kind': it['reason'], 'title': it['title'], 'detail': it['subtitle'], 'source': it['source_module'],
                        'deep_link': it['deep_link']})
    return out[:8]


def get_overview(chat_id, days=7, now=None) -> dict:
    now = time.time() if now is None else now
    errors = {}
    review = _safe(errors, 'review', lambda: get_review_queue(chat_id, now=now), {'total_due': 0, 'by_module': {}, 'items': [], 'sources': {}})
    act = _safe(errors, 'activity', lambda: activity_summary(chat_id, days, now), {})
    skills = _safe(errors, 'skills', lambda: skill_estimates(chat_id), {})
    plan = _safe(errors, 'plan', lambda: get_daily_plan(chat_id), {'plan': None})
    g = _safe(errors, 'grammar_state', lambda: get_module_state(chat_id, 'grammar'), None)
    exam_n = _safe(errors, 'exam', lambda: len(recent_events(chat_id, 90, 5, 'exam_ielts')) + len(recent_events(chat_id, 90, 5, 'exam_sat')), 0)
    srcs = review.get('sources', {})
    coverage = {
        'grammar': 'connected' if g else 'not_synced',
        'exam': 'connected' if exam_n else 'no_data',
        'vocab6000': 'error' if srcs.get('vocab6000') == 'error' else 'connected',
        'review_coach': 'error' if srcs.get('review_coach') == 'error' else 'connected',
        'teacher_live': 'connected',
        'speaking': 'partial', 'listening': 'connected', 'writing': 'connected',
    }
    return {'ok': True, 'generated_at': now, 'profile': _safe(errors, 'profile', lambda: _profile(chat_id), {}),
            'skills': skills, 'confidence_rule': CONFIDENCE_RULE, 'activity': act,
            'review': {'total_due': review.get('total_due', 0), 'by_module': review.get('by_module', {}),
                       'groups': review.get('groups', {}), 'top': review.get('items', [])[:3]},
            'weak_areas': _safe(errors, 'weak', lambda: _weak_areas(chat_id, review), []),
            'plan': {'exists': bool(plan.get('plan')), 'totals': plan.get('totals'), 'next_task': plan.get('next_task'),
                     'summary': (plan.get('plan') or {}).get('summary', '')},
            'data_coverage': coverage, 'errors': errors}


def _evidence_values(chat_id, since, until):
    from system import teacher_memory as tm
    vals = {}
    with learner.LOCK:
        c = learner.db()
        try:
            for r in _q(c, "SELECT skill, outcome FROM skill_evidence WHERE chat_id=? AND created_at>=? AND created_at<?", (int(chat_id), since, until)):
                v = tm._OUTCOME_VALUE.get(r['outcome'])
                if v is not None:
                    vals.setdefault(r['skill'], []).append(v)
        finally:
            c.close()
    return vals


def get_report(chat_id, days=7, now=None) -> dict:
    """Báo cáo tuần (7) / tháng (30). 'Tiến bộ' chỉ khi có ≥ 2 bằng chứng cùng thang ở mỗi kỳ (đặc tả 9.3)."""
    now = time.time() if now is None else now
    days = 30 if int(days or 7) >= 30 else 7
    errors = {}
    cur = _safe(errors, 'activity', lambda: activity_summary(chat_id, days, now), {})
    since = cur.get('since') or now - days * DAY
    prev_rows = _safe(errors, 'activity_prev', lambda: _activity_rows(chat_id, since - days * DAY, since), [])
    prev_by_module = {}
    for _t, _d, module, _s, n, _dur in prev_rows:
        prev_by_module[module] = prev_by_module.get(module, 0) + n
    progress = []
    a = _safe(errors, 'evidence', lambda: _evidence_values(chat_id, since, now + 1), {})
    b = _safe(errors, 'evidence_prev', lambda: _evidence_values(chat_id, since - days * DAY, since), {})
    for sk in sorted(set(a) & set(b)):
        if len(a[sk]) >= 2 and len(b[sk]) >= 2:
            x, y = sum(a[sk]) / len(a[sk]), sum(b[sk]) / len(b[sk])
            progress.append({'skill': sk, 'label': _TEACHER_SKILL_VI.get(sk, sk), 'current': round(x), 'previous': round(y),
                             'trend': 'up' if x - y >= 5 else 'down' if y - x >= 5 else 'flat', 'scale': 'bằng chứng gia sư 0–100',
                             'n_current': len(a[sk]), 'n_previous': len(b[sk])})
    exams = _safe(errors, 'exam', lambda: recent_events(chat_id, 120, 400, 'exam_ielts'), [])
    by_sec = {}
    for e in exams:
        if e['activity_type'] == 'exam_section_complete' and e['score'] is not None:
            by_sec.setdefault(e['skill'], []).append(e)
    for sk, lst in by_sec.items():
        if len(lst) >= 2 and lst[0]['occurred_at'] >= since:
            progress.append({'skill': 'ielts_' + sk, 'label': 'IELTS ' + sk.title(), 'current': lst[0]['score'], 'previous': lst[1]['score'],
                             'trend': 'up' if lst[0]['score'] > lst[1]['score'] else 'down' if lst[0]['score'] < lst[1]['score'] else 'flat',
                             'scale': 'band mô phỏng /9 (không phải kết quả chính thức)', 'n_current': 1, 'n_previous': 1})
    reviews_done = 0
    rd = cur.get('by_module', {})
    with learner.LOCK:
        c = learner.db()
        try:
            r = _q(c, 'SELECT COUNT(*) n FROM learning_events WHERE chat_id=? AND source=? AND created_at>=?', (int(chat_id), _REVIEW_SOURCE, since))
            reviews_done += int(r[0]['n']) if r else 0
            r = _q(c, 'SELECT COALESCE(SUM(review_count),0) n FROM v6_daily WHERE chat_id=? AND day>=?', (int(chat_id), local_date(since)))
            reviews_done += int(r[0]['n']) if r else 0
            plans = _q(c, "SELECT COUNT(DISTINCT p.id) plans, SUM(CASE WHEN t.status='completed' THEN 1 ELSE 0 END) done, "
                          "SUM(CASE WHEN t.status='skipped' THEN 1 ELSE 0 END) skipped, COUNT(t.id) total FROM learning_plans p "
                          "LEFT JOIN learning_plan_tasks t ON t.plan_id=p.id WHERE p.chat_id=? AND p.plan_date>=?",
                          (int(chat_id), local_date(since)))
        finally:
            c.close()
    reviews_done += sum(1 for e in recent_events(chat_id, days, 500, 'grammar') if e['activity_type'] == 'grammar_review_complete')
    pl = dict(plans[0]) if plans else {}
    queue = _safe(errors, 'review', lambda: get_review_queue(chat_id, now=now), {'total_due': 0, 'items': []})
    from system import teacher_memory as tm
    recurring = _safe(errors, 'mistakes', lambda: tm.recurring_mistakes(chat_id, limit=5), [])
    mastered = _safe(errors, 'mastered', lambda: tm.recently_mastered(chat_id, limit=5), [])
    nxt = []
    if queue.get('total_due'):
        nxt.append(f"Ôn {queue['total_due']} mục đến hạn trước khi học mới.")
    weak = [i['title'] for i in queue.get('items', []) if i['reason'] in ('weak_area', 'recent_error')][:2]
    if weak:
        nxt.append('Ưu tiên củng cố: ' + ', '.join(weak) + '.')
    if not cur.get('active_days'):
        nxt.append('Bắt đầu lại nhẹ nhàng: 10–15 phút mỗi ngày theo Kế hoạch hôm nay.')
    elif cur.get('active_days', 0) < min(days, 4):
        nxt.append(f"Tuần tới thử học ít nhất {min(5, cur['active_days'] + 1)} ngày.")
    return {'ok': True, 'days': days, 'generated_at': now, 'activity': cur, 'previous_by_module': prev_by_module,
            'tracked_minutes_note': 'Chỉ tính thời lượng các nguồn có ghi thời gian thật (không suy ra từ số lần mở màn hình).',
            'reviews': {'due_now': queue.get('total_due', 0), 'done_in_period': reviews_done},
            'progress': progress, 'recurring_mistakes': recurring, 'recently_mastered': mastered,
            'plans': {'plans': int(pl.get('plans') or 0), 'tasks': int(pl.get('total') or 0), 'completed': int(pl.get('done') or 0),
                      'skipped': int(pl.get('skipped') or 0)},
            'next_steps': nxt, 'errors': errors}


def dashboard_summary(chat_id) -> dict:
    """Khối gọn cho app_runtime.insights() (field mới 'learning', chỉ đọc; không tạo kế hoạch)."""
    errors = {}
    q = _safe(errors, 'review', lambda: get_review_queue(chat_id, limit=3), {'total_due': 0, 'by_module': {}})
    p = _safe(errors, 'plan', lambda: get_daily_plan(chat_id), {'plan': None})
    nxt = p.get('next_task') or {}
    return {'review_due': q.get('total_due', 0), 'review_by_module': q.get('by_module', {}),
            'plan': {'exists': bool(p.get('plan')), 'totals': p.get('totals'),
                     'next_task': {k: nxt.get(k) for k in ('id', 'title', 'deep_link', 'estimated_minutes')} if nxt else None},
            'errors': errors}
