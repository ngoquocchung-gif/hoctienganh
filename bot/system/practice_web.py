"""API /api/practice/* – Luyện nói · Luyện nghe · Luyện viết · Kiểm tra (trang riêng, 07/12/2026 – đợt 24).

Các trang `speaking.html`, `listening.html`, `writing.html`, `quiz.html` (bot/webapp) chỉ lo giao diện; việc tạo đề, gọi AI chấm và LƯU kết quả
vẫn do phần Python đã có (commands/speaking|listening|writing|quiz.py + learner.py) nên Tiến độ, Kế hoạch hôm nay, Ôn tập tổng hợp đọc đúng
cùng các bảng cũ (speaking_turns, listening_attempts, writing_attempts, sessions).

• Người học = config.LOCAL_USER_ID (live_webapp._current_user), client không chọn được chat_id; không qua kiểm tra VIP (giống /api/learning/*).
• Đăng ký từ live_webapp.add_routes(app) → app_runtime._build_routes() (chỉ lấy /api/*).
• Lỗi → {ok:false, error, message} (message tiếng Việt, không lộ API key/payload); lỗi người dùng 4xx, lỗi AI/mạng 502.
• Đáp án bài nghe giữ ở máy chủ trong app (trang chỉ nhận đáp án sau khi chọn); đáp án Kiểm tra trả cùng đề để chấm tức thì, không cần mạng từng câu.
"""
import asyncio
import base64
import binascii
import hashlib
import json
import random
import re
import time

from aiohttp import web

from system import config, learner
from system.live_webapp import _current_user, _json_body

_NO_CACHE = {'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0', 'Pragma': 'no-cache', 'Expires': '0'}
LEVELS = ('A1', 'A2', 'B1', 'B2', 'C1', 'C2')
_MAX_AUDIO_BODY = 12 * 1024 * 1024          # ≈ 8 MB âm thanh sau base64 (bản ghi nói ≤ 3 phút, WAV 16 kHz mono ≈ 5,8 MB)
_MAX_TEXT_BODY = 64 * 1024

# Kế hoạch bài nói theo trình độ: (giây chuẩn bị, giây nói tối thiểu, tối đa). Thời gian lập dàn ý trước khi nói giúp lời nói trôi chảy và
# chính xác hơn (planning time – nghiên cứu về nói theo nhiệm vụ), cấp thấp cần nhiều thời gian hơn và bài nói ngắn hơn.
SPEAK_PLAN = {'A1': (45, 15, 40), 'A2': (45, 20, 45), 'B1': (40, 30, 60), 'B2': (30, 45, 80), 'C1': (25, 60, 100), 'C2': (20, 75, 120)}
# Độ dài bài viết khuyến nghị (từ): tối thiểu, tối đa.
WRITE_TARGET = {'A1': (30, 60), 'A2': (50, 90), 'B1': (80, 130), 'B2': (120, 180), 'C1': (160, 240), 'C2': (200, 300)}
# Tốc độ nói tham chiếu (từ/phút) để người học tự so với mức thoải mái của trình độ mình.
SPEAK_WPM = {'A1': (60, 95), 'A2': (75, 110), 'B1': (90, 125), 'B2': (110, 145), 'C1': (125, 160), 'C2': (135, 170)}

# Cảnh cho bài Mô tả hình ảnh: (tả cảnh tiếng Anh dùng để vẽ ảnh, tiếng Việt, từ vựng gợi ý [(từ, nghĩa)]).
PICTURE_SCENES = [
    ('A busy street market in the morning with fruit stalls, a seller weighing oranges and customers carrying bags',
     'Một khu chợ đông người buổi sáng: sạp trái cây, người bán đang cân cam, khách xách túi đi mua sắm.',
     [('stall', 'sạp hàng'), ('seller', 'người bán'), ('weigh', 'cân'), ('customer', 'khách hàng'), ('bag', 'túi'), ('crowded', 'đông đúc')]),
    ('A modern office where a woman presents a chart to three colleagues sitting around a table with laptops',
     'Một văn phòng hiện đại: một chị đang trình bày biểu đồ cho ba đồng nghiệp ngồi quanh bàn có máy tính xách tay.',
     [('present', 'trình bày'), ('chart', 'biểu đồ'), ('colleague', 'đồng nghiệp'), ('laptop', 'máy tính xách tay'), ('meeting', 'cuộc họp'), ('focused', 'tập trung')]),
    ('A family having a picnic in a green park, a dog running after a ball and children flying a kite',
     'Một gia đình đi dã ngoại ở công viên xanh: chú chó chạy theo quả bóng, bọn trẻ đang thả diều.',
     [('picnic', 'dã ngoại'), ('blanket', 'tấm trải'), ('kite', 'con diều'), ('chase', 'đuổi theo'), ('grass', 'cỏ'), ('cheerful', 'vui vẻ')]),
    ('A small cafe on a rainy day, a barista making coffee and a student studying by the window',
     'Một quán cà phê nhỏ ngày mưa: nhân viên đang pha cà phê, một bạn sinh viên ngồi học bên cửa sổ.',
     [('barista', 'người pha chế'), ('rainy', 'có mưa'), ('window', 'cửa sổ'), ('cozy', 'ấm cúng'), ('mug', 'cốc'), ('study', 'học bài')]),
    ('A train station platform with travellers holding suitcases, a departure board and a train arriving',
     'Sân ga tàu: hành khách kéo vali, bảng giờ tàu chạy và một đoàn tàu đang vào ga.',
     [('platform', 'sân ga'), ('suitcase', 'va li'), ('departure board', 'bảng giờ tàu'), ('arrive', 'đến nơi'), ('passenger', 'hành khách'), ('wait', 'chờ')]),
    ('A kitchen where a father and his daughter are cooking noodles together, vegetables on the counter',
     'Trong bếp, bố và con gái đang cùng nấu mì, rau củ bày trên kệ bếp.',
     [('cook', 'nấu ăn'), ('noodles', 'mì'), ('counter', 'kệ bếp'), ('vegetables', 'rau củ'), ('stir', 'khuấy'), ('apron', 'tạp dề')]),
    ('A beach at sunset with people swimming, a couple walking along the sand and a fishing boat far away',
     'Bãi biển lúc hoàng hôn: người đang bơi, một cặp đôi đi dạo trên cát, xa xa có chiếc thuyền đánh cá.',
     [('sunset', 'hoàng hôn'), ('sand', 'cát'), ('wave', 'sóng'), ('fishing boat', 'thuyền đánh cá'), ('couple', 'cặp đôi'), ('peaceful', 'yên bình')]),
    ('A school classroom where a teacher points at the whiteboard and students raise their hands',
     'Một lớp học: cô giáo chỉ lên bảng trắng, học sinh giơ tay phát biểu.',
     [('whiteboard', 'bảng trắng'), ('raise a hand', 'giơ tay'), ('desk', 'bàn học'), ('uniform', 'đồng phục'), ('lesson', 'bài học'), ('eager', 'háo hức')]),
    ('A small clinic where a doctor talks to a young patient while a nurse writes notes at a desk',
     'Một phòng khám nhỏ: bác sĩ trò chuyện với một bệnh nhân trẻ, y tá ghi chép ở bàn.',
     [('doctor', 'bác sĩ'), ('patient', 'bệnh nhân'), ('nurse', 'y tá'), ('check-up', 'khám sức khỏe'), ('notes', 'ghi chú'), ('reassure', 'trấn an')]),
    ('A busy airport check-in counter with passengers queuing, a clerk weighing a suitcase and a child sitting on a trolley',
     'Quầy làm thủ tục ở sân bay đông người: hành khách xếp hàng, nhân viên cân va li, một em bé ngồi trên xe đẩy.',
     [('queue', 'xếp hàng'), ('check-in', 'làm thủ tục'), ('luggage', 'hành lý'), ('trolley', 'xe đẩy'), ('clerk', 'nhân viên'), ('impatient', 'sốt ruột')]),
    ('A supermarket aisle where a man compares two boxes of cereal while a woman pushes a trolley with a toddler',
     'Lối đi trong siêu thị: một người đàn ông so sánh hai hộp ngũ cốc, một người phụ nữ đẩy xe có em bé.',
     [('aisle', 'lối đi'), ('shelf', 'kệ hàng'), ('compare', 'so sánh'), ('trolley', 'xe đẩy'), ('toddler', 'em bé tập đi'), ('label', 'nhãn')]),
    ('A city park in autumn with a runner, an old man feeding pigeons and two friends taking a selfie',
     'Công viên thành phố mùa thu: một người chạy bộ, ông cụ cho chim bồ câu ăn, hai người bạn chụp ảnh tự sướng.',
     [('autumn', 'mùa thu'), ('fallen leaves', 'lá rụng'), ('pigeon', 'chim bồ câu'), ('selfie', 'ảnh tự sướng'), ('jog', 'chạy bộ'), ('bench', 'ghế đá')]),
    ('A computer room at a school where students work in pairs and a teacher helps one of them',
     'Phòng máy tính ở trường: học sinh làm việc theo cặp, thầy giáo giúp một bạn.',
     [('screen', 'màn hình'), ('keyboard', 'bàn phím'), ('in pairs', 'theo cặp'), ('help', 'giúp đỡ'), ('concentrate', 'tập trung'), ('project', 'dự án')]),
    ('A small bakery early in the morning with a baker taking bread out of the oven and a customer waiting at the counter',
     'Tiệm bánh nhỏ buổi sáng sớm: thợ làm bánh lấy bánh mì ra khỏi lò, một khách chờ ở quầy.',
     [('bakery', 'tiệm bánh'), ('oven', 'lò nướng'), ('loaf', 'ổ bánh mì'), ('golden', 'vàng ươm'), ('counter', 'quầy'), ('smell', 'mùi thơm')]),
    ('A rainy bus stop with people holding umbrellas, a bus arriving and a boy reading a book',
     'Trạm xe buýt ngày mưa: mọi người cầm ô, xe buýt đang đến, một cậu bé đọc sách.',
     [('umbrella', 'cái ô'), ('bus stop', 'trạm xe buýt'), ('puddle', 'vũng nước'), ('soaked', 'ướt sũng'), ('commuter', 'người đi làm'), ('gloomy', 'ảm đạm')]),
    ('A family dinner at home with grandparents, parents and children sharing dishes and laughing',
     'Bữa tối gia đình: ông bà, bố mẹ và các con cùng chia sẻ món ăn và cười nói.',
     [('dishes', 'các món ăn'), ('share', 'chia sẻ'), ('grandparents', 'ông bà'), ('chopsticks', 'đũa'), ('laugh', 'cười'), ('warm', 'ấm áp')]),
]
PICTURE_HINTS = ['There is / There are…', 'In the background…', 'On the left / right…', 'He / She is + V-ing…', 'It looks like…', 'I think they feel… because…']

QUIZ_TOPICS = {  # khóa lưu trong quiz_question_bank → (tên hiển thị, mô tả cho AI) – giữ nguyên khóa của quiz.py
    'vocab': 'vocabulary', 'grammar': 'grammar', 'listening': 'listening comprehension', 'mixed': 'mixed English skills',
}
QUIZ_LABELS = {'vocab': 'Từ vựng', 'grammar': 'Ngữ pháp', 'listening': 'Nghe hiểu', 'mixed': 'Tổng hợp'}

_LOCKS = {}
_TTS_CACHE = {}


# ------------------------------------------------------------------ tiện ích
def _uid(request):
    return int(_current_user(request)['id'])


def _ok(data=None, status=200):
    body = {'ok': True}
    if data:
        body.update(data)
    return web.json_response(body, status=status, headers=_NO_CACHE)


def _err(error, message, status=400):
    return web.json_response({'ok': False, 'error': error, 'message': message}, status=status, headers=_NO_CACHE)


def _why(exc):
    """Câu giải thích tiếng Việt cho lỗi AI/mạng (không lộ key hay nội dung)."""
    t = str(exc or '')
    low = t.lower()
    if re.search(r'429|quota|rate.?limit|resource_exhausted|hết lượt', low):
        return 'API key đang chạm giới hạn sử dụng. Đợi khoảng 1 phút rồi thử lại, hoặc thêm một key ở dự án khác trong Cá nhân → Dịch vụ AI.'
    if re.search(r'overloaded|503|unavailable|high demand|quá tải', low):
        return 'Máy chủ AI của Google đang quá tải. Đợi 1–2 phút rồi thử lại.'
    if re.search(r'no gemini key|chưa có key|thiếu key|api.?key|401|403|permission', low):
        return 'API key chưa đúng hoặc chưa được nhập. Kiểm tra trong Cá nhân → Dịch vụ AI.'
    if re.search(r'fetch|network|mạng|timed? ?out|timeout|econn|offline|connection', low):
        return 'Không kết nối được tới Google. Kiểm tra Internet rồi thử lại.'
    return 'AI chưa trả về kết quả dùng được. Bấm Thử lại nhé.'


def _clean_level(value, fallback='A2'):
    v = str(value or '').strip().upper()
    return v if v in LEVELS else (fallback if fallback in LEVELS else 'A2')


def _student(uid):
    s = learner.get_student(uid)
    s = dict(s)
    s['level'] = _clean_level(s.get('level'), config.DEFAULT_LEVEL)
    return s


def _lock(name):
    lk = _LOCKS.get(name)
    if lk is None:
        lk = _LOCKS[name] = asyncio.Lock()
    return lk


def _rows(sql, args=()):
    with learner.LOCK:
        c = learner.db()
        try:
            return [dict(r) for r in c.execute(sql, args).fetchall()]
        finally:
            c.close()


def _loads(value, default):
    try:
        v = json.loads(value) if isinstance(value, str) else value
        return v if isinstance(v, type(default)) else default
    except Exception:
        return default


def _num(v, lo=0.0, hi=10.0):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    if x != x:
        return None
    return max(lo, min(hi, x))


def _scores(raw, keys):
    out = {}
    if isinstance(raw, dict):
        for k in keys:
            x = _num(raw.get(k))
            if x is not None:
                out[k] = round(x, 1)
    return out


def _str_list(v, n, width=160):
    if not isinstance(v, list):
        return []
    return [str(x).strip()[:width] for x in v[:n] if str(x or '').strip()]


def _b64_audio(raw):
    s = str(raw or '')
    if ',' in s[:80] and s.startswith('data:'):
        s = s.split(',', 1)[1]
    try:
        return base64.b64decode(s, validate=False)
    except (binascii.Error, ValueError):
        return b''


def _audio_mime(data):
    head = bytes(data[:4])
    if head == b'RIFF':
        return 'audio/wav'
    if head[:3] == b'ID3' or (len(head) >= 2 and head[0] == 0xFF and (head[1] & 0xE0) == 0xE0):
        return 'audio/mpeg'
    if head == b'OggS':
        return 'audio/ogg'
    return 'audio/mpeg'


def _image_mime(data):
    head = bytes(data[:4])
    if head[:2] == b'\xff\xd8':
        return 'image/jpeg'
    if head == b'\x89PNG':
        return 'image/png'
    if head == b'RIFF':
        return 'image/webp'
    return 'image/png'


def _ch_list(ch, key, n, width):
    """Đề lấy từ kho (claim_*) trả về dạng *_json, đề mới tạo trả về danh sách đã giải mã – nhận cả hai."""
    v = ch.get(key)
    if not isinstance(v, list):
        v = _loads(ch.get(key + '_json'), [])
    return _str_list(v, n, width)


async def _guard(tag, fn):
    try:
        return await fn()
    except web.HTTPException as exc:
        return web.json_response({'ok': False, 'error': 'bad_request', 'message': exc.text or 'Yêu cầu không hợp lệ.'}, status=exc.status, headers=_NO_CACHE)
    except _UserError as exc:
        return _err(exc.code, exc.message, exc.status)
    except Exception as exc:
        config.logger.exception('[Practice] %s failed: %s', tag, str(exc)[:300])
        return _err('ai_failed', _why(exc), 502)


class _UserError(Exception):
    def __init__(self, code, message, status=400):
        super().__init__(message)
        self.code, self.message, self.status = code, message, status


# ------------------------------------------------------------------ tổng quan + thống kê
def _skill_stats(uid, skill):
    if skill == 'speaking':
        s = learner.speaking_stats(uid)
        recent = _rows("SELECT t.score, s.title, s.mode, t.created_at FROM speaking_turns t JOIN speaking_sessions s ON s.id=t.session_id "
                       "WHERE t.chat_id=? AND t.score IS NOT NULL ORDER BY t.id DESC LIMIT 12", (uid,))
        return {'turns': s['turns'], 'sessions': s['sessions'], 'avg': round(s['avg_score'], 1), 'best': round(s['best_score'], 1), 'recent': recent}
    if skill == 'listening':
        s = learner.listening_stats(uid)
        recent = _rows("SELECT title, topic, level, score, completed_at FROM listening_attempts WHERE chat_id=? AND status='completed' ORDER BY id DESC LIMIT 12", (uid,))
        return {'attempts': s['attempts'], 'completed': s['completed'], 'avg': round(s['avg']), 'best': round(s['best']), 'recent': recent}
    if skill == 'writing':
        s = learner.writing_stats(uid)
        recent = _rows("SELECT title, mode, score, created_at FROM writing_attempts WHERE chat_id=? AND status='completed' ORDER BY id DESC LIMIT 12", (uid,))
        return {'attempts': s['attempts'], 'completed': s['completed'], 'avg': round(s['avg'], 1), 'best': round(s['best'], 1), 'recent': recent}
    if skill == 'quiz':
        row = _rows("SELECT COUNT(*) n, AVG(score) avg, MAX(score) best FROM sessions WHERE chat_id=? AND mode='quiz'", (uid,))[0]
        recent = _rows("SELECT summary, score, created_at FROM sessions WHERE chat_id=? AND mode='quiz' ORDER BY id DESC LIMIT 12", (uid,))
        return {'rounds': int(row['n'] or 0), 'avg': round(float(row['avg'] or 0)), 'best': round(float(row['best'] or 0)), 'recent': recent}
    return {}


async def overview_api(request):
    async def run():
        uid = _uid(request)
        skill = str(request.query.get('skill') or '').lower()
        s = _student(uid)
        out = {'profile': {'level': s['level'], 'target_level': s.get('target_level') or 'B1', 'goal': s.get('goal') or '', 'name': config.LOCAL_USER_NAME or ''}}
        for sk in (skill,) if skill in ('speaking', 'listening', 'writing', 'quiz') else ('speaking', 'listening', 'writing', 'quiz'):
            out[sk] = await asyncio.to_thread(_skill_stats, uid, sk)
        out['plan'] = {'speak': dict(zip(('prep', 'min', 'max'), SPEAK_PLAN[s['level']])), 'write': dict(zip(('min', 'max'), WRITE_TARGET[s['level']])),
                       'wpm': dict(zip(('low', 'high'), SPEAK_WPM[s['level']]))}
        return _ok(out)
    return await _guard('overview', run)


# ------------------------------------------------------------------ giọng đọc mẫu
async def tts_api(request):
    async def run():
        data = await _json_body(request, _MAX_TEXT_BODY)
        text = re.sub(r'\s+', ' ', str(data.get('text') or '')).strip()
        if not text:
            raise _UserError('empty', 'Chưa có câu để đọc.')
        text = text[:600]
        key = hashlib.sha1(text.encode('utf-8')).hexdigest()
        hit = _TTS_CACHE.get(key)
        if hit is None:
            from system import tts
            wav, voice = await asyncio.to_thread(tts.synthesize_fast, text, 'en-US')
            hit = _TTS_CACHE[key] = (base64.b64encode(wav).decode('ascii'), str(voice or ''))
            while len(_TTS_CACHE) > 24:
                _TTS_CACHE.pop(next(iter(_TTS_CACHE)))
        return _ok({'audio_data': hit[0], 'mime': 'audio/wav', 'voice': hit[1]})
    return await _guard('tts', run)


# ------------------------------------------------------------------ NÓI
def _challenge_dict(ch):
    ch = ch or {}
    return {
        'id': ch.get('id'), 'title': ch.get('title') or '', 'prompt_en': ch.get('prompt_en') or '', 'prompt_vi': ch.get('prompt_vi') or '',
        'followups': _ch_list(ch, 'followups', 4, 200), 'vocabulary': _ch_list(ch, 'vocabulary', 8, 60),
        'grammar_focus': ch.get('grammar_focus') or '', 'level': ch.get('level') or '',
    }


async def _picture_new(uid, level):
    recent = await asyncio.to_thread(learner.recent_speaking_challenges, uid, level, 'picture', 10)
    seen = ' '.join((r.get('title') or '') for r in recent)
    pool = [i for i, sc in enumerate(PICTURE_SCENES) if sc[0][:60] not in seen] or list(range(len(PICTURE_SCENES)))
    idx = random.SystemRandom().choice(pool)
    scene_en, scene_vi, vocab = PICTURE_SCENES[idx]
    title = f'Mô tả hình ảnh — {scene_en[:60]}'
    prompt_en = f'Describe the picture in English: what you can see, who the people are and what they are doing. Scene: {scene_en}.'
    challenge = None
    try:
        h = learner._speaking_hash(level, 'picture', title, prompt_en)
        challenge = learner.get_speaking_challenge_by_hash(h) or learner.create_speaking_challenge(
            level, 'picture', title, prompt_en, 'Hãy mô tả bức tranh bằng tiếng Anh: có những gì, ai đang làm gì, ở đâu.',
            [], [w for w, _ in vocab], 'Present continuous / There is - There are')
    except Exception as exc:
        config.logger.warning('[Practice] picture challenge not saved: %s', str(exc)[:200])
    if challenge:
        sid = learner.start_speaking_session(uid, challenge, mode='picture')
    else:
        sid = learner.start_speaking_session(uid, None, mode='picture', title='Mô tả hình ảnh')
    image_b64, image_note, image_mime = '', '', ''
    if config.CLOUDFLARE_CREDENTIALS:
        try:
            from system import image
            img = await asyncio.to_thread(image.lesson_image, scene_en, level)
            image_b64 = base64.b64encode(img).decode('ascii')
            image_mime = _image_mime(img)
        except Exception as exc:
            config.logger.warning('[Practice] picture generation failed: %s', str(exc)[:300])
            image_note = 'Chưa vẽ được ảnh lúc này, hãy dùng phần mô tả bằng chữ bên dưới.'
    else:
        image_note = 'Chưa có Cloudflare token để vẽ ảnh (thêm ở Cá nhân → Dịch vụ AI), nên bạn hãy hình dung cảnh bằng lời mô tả.'
    return {
        'session_id': sid, 'kind': 'picture', 'level': level,
        'challenge': {'id': (challenge or {}).get('id'), 'title': 'Mô tả hình ảnh', 'prompt_en': prompt_en,
                      'prompt_vi': 'Hãy mô tả bức tranh bằng tiếng Anh: có những gì, ai đang làm gì, ở đâu.',
                      'followups': [], 'vocabulary': [w for w, _ in vocab], 'grammar_focus': 'There is / are · hiện tại tiếp diễn', 'level': level},
        'scene_vi': scene_vi, 'scene_en': scene_en, 'vocab': [{'word': w, 'meaning': m} for w, m in vocab], 'hints': PICTURE_HINTS,
        'image_data': image_b64, 'image_mime': image_mime, 'image_note': image_note,
    }


async def speaking_new_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_TEXT_BODY)
        kind = 'picture' if str(data.get('kind') or '') == 'picture' else 'task'
        level = _student(uid)['level']
        async with _lock('speaking_new'):
            if kind == 'picture':
                out = await _picture_new(uid, level)
            else:
                from commands import speaking as cmd
                ch = await cmd._new_challenge(uid, 'free')
                sid = learner.start_speaking_session(uid, ch, mode='free')
                out = {'session_id': sid, 'kind': 'task', 'level': level, 'challenge': _challenge_dict(ch)}
        out['plan'] = dict(zip(('prep', 'min', 'max'), SPEAK_PLAN[level]))
        out['wpm'] = dict(zip(('low', 'high'), SPEAK_WPM[level]))
        return _ok(out)
    return await _guard('speaking_new', run)


_SPEAK_EXTRA = (
    ' Also include these extra keys in the SAME JSON object: "scores" (object with numeric 0-10 values for grammar, vocabulary, pronunciation, fluency '
    'and task, where task = how well the answer addresses the speaking task), "highlights" (array of at most 2 short Vietnamese strings naming what '
    'the learner did well) and "next_focus" (ONE short Vietnamese sentence: the single most valuable thing to improve next). Be honest with numbers: '
    'an answer under 10 words cannot score above 4, under 20 words above 6.')


async def speaking_evaluate_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_AUDIO_BODY)
        audio = _b64_audio(data.get('audio_data') or data.get('audio'))
        if len(audio) < 2000:
            raise _UserError('no_audio', 'Bản ghi quá ngắn. Hãy nói rõ hơn và ghi lại.')
        seconds = _num(data.get('seconds'), 0, 600) or 0.0
        from system import ai, language, live_teacher, teacher_memory
        student = _student(uid)
        active = await asyncio.to_thread(learner.get_active_speaking_session, uid)
        want = data.get('session_id')
        if not active or (want and int(want) != int(active['id'])):
            raise _UserError('session_expired', 'Phiên luyện nói đã hết hiệu lực. Bấm "Bài mới" để bắt đầu lại.', 409)
        instruction = language.feedback_prompt(student)
        if active.get('prompt_en'):
            instruction += ('\n\nThe learner is currently practicing this speaking challenge:\nTitle: %s\nTask: %s\nGrammar focus: %s\n'
                            'Evaluate whether the answer addresses the task, but do not punish creative valid answers.'
                            % (active.get('title', ''), active.get('prompt_en', ''), active.get('grammar_focus', '')))
        instruction += _SPEAK_EXTRA
        try:
            ctx = await asyncio.to_thread(live_teacher.feedback_context, uid)
        except Exception:
            ctx = ''
        result = await asyncio.to_thread(ai.generate_json_audio, ai._feedback_prompt(instruction, ctx), audio, _audio_mime(audio))
        if not isinstance(result, dict):
            raise RuntimeError('invalid feedback')
        transcript = str(result.get('transcript') or '').strip()
        words = len(re.findall(r"[A-Za-z']+", transcript))
        if words < 2:
            raise _UserError('no_speech', 'Chưa nghe rõ lời nói. Hãy ghi lại ở nơi yên tĩnh hơn, nói gần micro hơn.', 422)
        score = _num(result.get('score_10'))
        mode = active.get('mode') or 'free'
        turn_id = None
        try:
            turn_id = learner.create_speaking_turn(active['id'], uid, result, mode=mode, challenge_id=active.get('challenge_id'))
            stats = learner.speaking_stats(uid)
            learner.update_student(uid, speaking=stats['avg_score'], sessions=int(student.get('sessions') or 0) + 1)
        except Exception as exc:
            config.logger.warning('[Practice] speaking persistence failed: %s', str(exc)[:300])
            stats = {'turns': 0, 'sessions': 0, 'avg_score': 0.0, 'best_score': 0.0}
        memory = None
        try:
            memory = await asyncio.to_thread(teacher_memory.record_voice_feedback, uid, result, private=True)
        except Exception as exc:
            config.logger.warning('[Practice] learner memory update failed: %s', str(exc)[:200])
        wpm = round(words / seconds * 60) if seconds >= 3 else None
        out = {
            'turn_id': turn_id, 'transcript': transcript, 'words': words, 'seconds': round(seconds, 1), 'wpm': wpm,
            'wpm_band': dict(zip(('low', 'high'), SPEAK_WPM[student['level']])),
            'score': round(score, 1) if score is not None else None, 'cefr': str(result.get('cefr_estimate') or '')[:3],
            'scores': _scores(result.get('scores'), ('grammar', 'vocabulary', 'pronunciation', 'fluency', 'task')),
            'corrected': str(result.get('corrected') or '').strip(), 'natural': str(result.get('natural_version') or result.get('corrected') or '').strip(),
            'retry_sentence': str(result.get('retry_sentence') or result.get('natural_version') or result.get('corrected') or '').strip(),
            'feedback': {k: str(result.get(k + '_feedback') or '').strip() for k in ('grammar', 'vocabulary', 'pronunciation', 'fluency')},
            'encouragement': str(result.get('encouragement') or '').strip(), 'highlights': _str_list(result.get('highlights'), 2, 200),
            'next_focus': str(result.get('next_focus') or '').strip()[:240],
            'mistakes': [{'said': str(m.get('learner_said') or '')[:160], 'fix': str(m.get('corrected') or '')[:160], 'why': str(m.get('explanation') or '')[:240],
                          'type': str(m.get('error_type') or '')[:40], 'impact': str(m.get('impact') or '')[:20]}
                         for m in (result.get('mistakes') or [])[:3] if isinstance(m, dict) and (m.get('learner_said') or m.get('corrected'))],
            'pron': [{'word': str(p.get('word') or '')[:40], 'issue': str(p.get('issue') or '')[:200], 'tip': str(p.get('tip') or '')[:240]}
                     for p in (result.get('pronunciation_issues') or [])[:2] if isinstance(p, dict) and p.get('word')],
            'memory': {'saved': bool(memory and memory.get('saved')), 'recurring': bool(memory and any(x.get('recurring') for x in (memory.get('mistakes') or [])))},
            'stats': {'turns': stats['turns'], 'sessions': stats['sessions'], 'avg': round(stats['avg_score'], 1), 'best': round(stats['best_score'], 1)},
        }
        return _ok(out)
    return await _guard('speaking_evaluate', run)


# ------------------------------------------------------------------ NGHE
def _public_questions(questions):
    return [{'question': q.get('question', ''), 'options': list(q.get('options') or [])} for q in questions or []]


async def listening_new_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_TEXT_BODY)
        level = _clean_level(data.get('level'), _student(uid)['level'])
        from commands import listening as cmd
        async with _lock('listening_new'):
            try:
                attempt_id, title, topic, situation, mp3 = await cmd._generate(uid, level)
            except cmd.ListeningError as exc:
                raise _UserError('generate_failed', str(exc), 502)
        learner.start_listening_attempt(attempt_id)
        att = learner.get_listening_attempt(attempt_id)
        return _ok({
            'attempt_id': attempt_id, 'title': title, 'topic': topic, 'situation': situation, 'level': att['level'],
            'audio_data': base64.b64encode(mp3).decode('ascii'), 'mime': _audio_mime(mp3),
            'questions': _public_questions(att['questions']), 'vocabulary': att['vocabulary'], 'words': len(str(att.get('transcript') or '').split()),
        })
    return await _guard('listening_new', run)


async def listening_answer_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_TEXT_BODY)
        try:
            attempt_id = int(data.get('attempt_id'))
        except (TypeError, ValueError):
            raise _UserError('bad_attempt', 'Bài nghe không hợp lệ.')
        answer = str(data.get('answer') or '').strip().upper()[:1]
        att = learner.get_listening_attempt(attempt_id)
        if not att or int(att['chat_id']) != uid:
            raise _UserError('not_found', 'Không tìm thấy bài nghe này.', 404)
        if att['status'] == 'completed':
            raise _UserError('finished', 'Bài này đã hoàn thành.', 409)
        idx = int(att.get('current_index') or 0)
        if data.get('index') is not None and int(data.get('index')) != idx:
            raise _UserError('out_of_sync', 'Câu hỏi đã chuyển. Hãy tải lại bài.', 409)
        q = att['questions'][idx] if idx < len(att['questions']) else None
        if not q or answer not in ('A', 'B', 'C', 'D'):
            raise _UserError('bad_answer', 'Đáp án không hợp lệ.')
        correct = answer == q['answer']
        res = learner.record_listening_answer(attempt_id, answer, correct)
        out = {'correct': correct, 'right': q['answer'], 'explanation': q.get('explanation') or '', 'completed': bool(res['completed']),
               'score': round(res['score']), 'correct_count': res['correct_count'], 'next_index': res['current_index']}
        if res['completed']:
            learner.update_listening_score(uid, res['score'])
            learner.add_session(uid, 'listening', res['score'], f"{att['title']} — {res['score']:.0f}%")
            out['transcript'] = att.get('transcript') or ''
            out['vocabulary'] = att.get('vocabulary') or []
            out['stats'] = _skill_stats(uid, 'listening')
        return _ok(out)
    return await _guard('listening_answer', run)


async def listening_history_api(request):
    async def run():
        uid = _uid(request)
        return _ok({'stats': await asyncio.to_thread(_skill_stats, uid, 'listening')})
    return await _guard('listening_history', run)


# ------------------------------------------------------------------ VIẾT
WRITE_MODES = {'paragraph': 'Đoạn văn', 'email': 'Email', 'opinion': 'Nêu quan điểm', 'story': 'Kể chuyện', 'practical': 'Viết thực tế'}


async def writing_new_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_TEXT_BODY)
        mode = str(data.get('mode') or 'paragraph')
        if mode not in WRITE_MODES:
            mode = 'paragraph'
        from commands import writing as cmd
        async with _lock('writing_new'):
            ch = await cmd._new_challenge(uid, mode)
            attempt_id = learner.start_writing_attempt(uid, ch)
        level = _clean_level(ch.get('level'), _student(uid)['level'])
        lo, hi = WRITE_TARGET[level]
        return _ok({'attempt_id': attempt_id, 'mode': mode, 'mode_label': WRITE_MODES[mode], 'level': level, 'target': {'min': lo, 'max': hi},
                    'challenge': {'id': ch.get('id'), 'title': ch.get('title') or '', 'prompt_en': ch.get('prompt_en') or '', 'prompt_vi': ch.get('prompt_vi') or '',
                                  'requirements': _ch_list(ch, 'requirements', 6, 200), 'vocabulary': _ch_list(ch, 'vocabulary', 8, 60),
                                  'grammar_focus': ch.get('grammar_focus') or ''}})
    return await _guard('writing_new', run)


def _writing_prompt(student, attempt, submission, prev):
    lo, hi = WRITE_TARGET[student['level']]
    revise = ''
    if prev:
        revise = ('\nThis is a REVISION. The learner\'s previous version scored %s/10. Reward real improvements, and say in "improvements" what is still weak.\n' % prev)
    return f'''You are an expert English writing coach for a Vietnamese learner.
Level: {student['level']}
Goal: {student['goal']}
Task: {attempt['prompt_en']}
Recommended length for this level: {lo}-{hi} words.
{revise}
Learner submission:
{submission}

Evaluate the writing fairly for the stated level. Do not rewrite the entire text unless needed for correction. Return exactly one JSON object with:
corrected: minimally corrected version preserving the learner's meaning
natural_version: more natural version, only if useful
grammar_feedback: concise Vietnamese explanation of meaningful grammar issues
vocabulary_feedback: concise Vietnamese feedback on word choice and useful alternatives
structure_feedback: concise Vietnamese feedback on organization, cohesion and paragraph structure
style_feedback: concise Vietnamese feedback on tone/register appropriate to the task
spelling_feedback: concise Vietnamese feedback on spelling/punctuation
strengths: concise Vietnamese description of 2-3 strengths
improvements: concise Vietnamese description of 2-3 priorities
model_answer: a strong example appropriate to the learner level, not excessively advanced
next_task: one short targeted retry task based on the learner's weaknesses
score_10: overall score from 0 to 10
criteria: object with numeric 0-10 values for task (does it answer the task and requirements), grammar, vocabulary, structure (organisation and linking), spelling (spelling and punctuation)
errors: array (max 6) of the most useful corrections, each {{"wrong": exact words from the submission, "right": corrected words, "type": one of grammar|vocabulary|spelling|punctuation|word_order|style, "why": one short Vietnamese sentence}}. [] if none.
cefr_estimate: cautious CEFR estimate (A1-C2) of this text

Be specific. Do not invent errors. Keep English examples in English and explanations in Vietnamese. A text under 15 words cannot score above 4.'''


async def writing_submit_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_TEXT_BODY)
        text = str(data.get('text') or '').strip()
        if len(text) < 15:
            raise _UserError('too_short', 'Bài viết còn quá ngắn. Hãy viết thêm vài câu rồi chấm.')
        if len(text) > 12000:
            raise _UserError('too_long', 'Bài viết quá dài cho một lượt chấm. Hãy chia thành đoạn nhỏ hơn.')
        try:
            attempt_id = int(data.get('attempt_id'))
        except (TypeError, ValueError):
            raise _UserError('bad_attempt', 'Bài viết không hợp lệ.')
        attempt = learner.get_writing_attempt(attempt_id)
        if not attempt or int(attempt['chat_id']) != uid:
            raise _UserError('not_found', 'Không tìm thấy bài viết này.', 404)
        student = _student(uid)
        prev = None
        if attempt['status'] == 'completed':   # viết lại cùng đề: mở lượt mới để điểm lần đầu vẫn được giữ
            prev = attempt.get('score')
            ch = learner.get_writing_challenge(attempt.get('challenge_id')) if attempt.get('challenge_id') else None
            attempt_id = learner.start_writing_attempt(uid, ch or {'id': attempt.get('challenge_id'), 'level': attempt.get('level'), 'mode': attempt.get('mode'),
                                                                       'title': attempt.get('title'), 'prompt_en': attempt.get('prompt_en')})
            attempt = learner.get_writing_attempt(attempt_id)
        from system import ai
        result = await asyncio.to_thread(ai.generate_json, _writing_prompt(student, attempt, text, prev), 90, 'newest')
        if not isinstance(result, dict):
            raise RuntimeError('invalid writing feedback')
        saved = learner.save_writing_feedback(attempt_id, text, result)
        score = float(saved.get('score') or 0)
        learner.update_writing_score(uid, score)
        errors = [e for e in (result.get('errors') or [])[:6] if isinstance(e, dict) and e.get('wrong')]
        try:
            if errors:      # lưu đúng cụm sai/đúng để Ôn tập hiển thị có ích (thay vì cả bài cho từng nhóm lỗi)
                for e in errors:
                    learner.add_mistake(uid, 'writing_' + (str(e.get('type') or 'grammar')[:20] or 'grammar'), str(e['wrong'])[:200], str(e.get('right') or '')[:200], str(e.get('why') or '')[:240])
            else:
                for cat, key in (('grammar', 'grammar_feedback'), ('vocabulary', 'vocabulary_feedback'), ('structure', 'structure_feedback'),
                                 ('style', 'style_feedback'), ('spelling', 'spelling_feedback')):
                    if str(result.get(key) or '').strip():
                        learner.add_mistake(uid, 'writing_' + cat, text, result.get('corrected', ''), result.get(key, ''))
        except Exception as exc:
            config.logger.debug('[Practice] add_mistake skipped: %s', exc)
        out = {
            'attempt_id': attempt_id, 'score': round(score, 1), 'previous': prev, 'words': len(re.findall(r"[A-Za-z']+", text)),
            'cefr': str(result.get('cefr_estimate') or '')[:3],
            'criteria': _scores(result.get('criteria'), ('task', 'grammar', 'vocabulary', 'structure', 'spelling')),
            'corrected': saved.get('corrected', ''), 'natural': saved.get('natural_version', ''), 'model_answer': saved.get('model_answer', ''),
            'feedback': {k: saved.get(k + '_feedback', '') for k in ('grammar', 'vocabulary', 'structure', 'style', 'spelling')},
            'strengths': saved.get('strengths', ''), 'improvements': saved.get('improvements', ''), 'next_task': saved.get('next_task', ''),
            'errors': [{'wrong': str(e.get('wrong') or '')[:200], 'right': str(e.get('right') or '')[:200], 'type': str(e.get('type') or '')[:20], 'why': str(e.get('why') or '')[:240]}
                       for e in (result.get('errors') or [])[:6] if isinstance(e, dict) and e.get('wrong')],
            'stats': _skill_stats(uid, 'writing'),
        }
        return _ok(out)
    return await _guard('writing_submit', run)


# ------------------------------------------------------------------ KIỂM TRA
async def quiz_start_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_TEXT_BODY)
        key = str(data.get('topic') or 'mixed')
        if key not in QUIZ_TOPICS:
            key = 'mixed'
        try:
            count = max(5, min(20, int(data.get('count') or 10)))
        except (TypeError, ValueError):
            count = 10
        student = _student(uid)
        level = student['level']
        from commands import quiz as cmd
        from system import ai
        async with _lock('quiz_start'):
            if learner.quiz_bank_stats(level, key)['fresh'] < count:      # còn ít câu chưa dùng → xin AI thêm một lô mới
                try:
                    batch = await asyncio.to_thread(ai.generate_json, cmd._question_prompt(level, QUIZ_TOPICS[key], cmd._BATCH_SIZE), 120)
                    learner.save_quiz_batch(level, key, cmd._normalize_batch(batch))
                except Exception as exc:
                    if learner.quiz_bank_count(level, key) < 5:
                        raise
                    config.logger.warning('[Practice] quiz refill skipped: %s', str(exc)[:200])
            used, questions = [], []
            for _ in range(count):
                q = learner.get_quiz_question(level, key, used)
                if not q:
                    break
                used.append(int(q['id']))
                questions.append({'id': q['id'], 'question': q['question'], 'options': q['options'], 'answer': int(q['answer']), 'explanation': q.get('explanation') or ''})
        if len(questions) < 5:
            raise _UserError('empty_bank', 'Chưa tạo đủ câu hỏi. Bấm Thử lại nhé.', 502)
        return _ok({'topic': key, 'label': QUIZ_LABELS[key], 'level': level, 'questions': questions})
    return await _guard('quiz_start', run)


async def quiz_finish_api(request):
    async def run():
        uid = _uid(request)
        data = await _json_body(request, _MAX_TEXT_BODY)
        key = str(data.get('topic') or 'mixed')
        if key not in QUIZ_TOPICS:
            key = 'mixed'
        try:
            total = max(1, min(40, int(data.get('total'))))
            right = max(0, min(total, int(data.get('correct'))))
        except (TypeError, ValueError):
            raise _UserError('bad_result', 'Kết quả không hợp lệ.')
        pct = right / total * 100
        learner.add_session(uid, 'quiz', pct, f'{QUIZ_LABELS[key]} — {right}/{total}')
        return _ok({'score': round(pct), 'stats': _skill_stats(uid, 'quiz')})
    return await _guard('quiz_finish', run)


def add_routes(app):
    app.router.add_get('/api/practice/overview', overview_api)
    app.router.add_post('/api/practice/tts', tts_api)
    app.router.add_post('/api/practice/speaking/new', speaking_new_api)
    app.router.add_post('/api/practice/speaking/evaluate', speaking_evaluate_api)
    app.router.add_post('/api/practice/listening/new', listening_new_api)
    app.router.add_post('/api/practice/listening/answer', listening_answer_api)
    app.router.add_get('/api/practice/listening/history', listening_history_api)
    app.router.add_post('/api/practice/writing/new', writing_new_api)
    app.router.add_post('/api/practice/writing/submit', writing_submit_api)
    app.router.add_post('/api/practice/quiz/start', quiz_start_api)
    app.router.add_post('/api/practice/quiz/finish', quiz_finish_api)
