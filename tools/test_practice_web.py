#!/usr/bin/env python3
"""Test API /api/practice/* (Luyện nói · nghe · viết · kiểm tra – đợt 24). CPython, không cần mạng/API key.

    python3 tools/test_practice_web.py

Chạy trên BẢN SAO bot/system trong thư mục tạm (CSDL tạm). AI/TTS/ảnh được thay bằng hàm giả; kiểm: đường dẫn lưu kết quả vào đúng
bảng cũ (speaking_turns, listening_attempts, writing_attempts, sessions) để Tiến độ/Kế hoạch hôm nay thấy được, đề không lặp,
mã lỗi (400/404/409/422/502) kèm câu tiếng Việt, đáp án bài nghe không lộ khi tạo đề, và không lộ key/payload trong lỗi.
"""
import asyncio
import base64
import json
import os
import shutil
import sys
import tempfile
import types
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
TMP = Path(tempfile.mkdtemp(prefix='practice_'))
shutil.copytree(APP / 'bot' / 'system', TMP / 'system', ignore=shutil.ignore_patterns('__pycache__'))
sys.path[:0] = [str(TMP), str(APP / 'pyshims'), str(APP / 'bot')]   # system từ bản sao; commands từ bot/
sys.modules.setdefault('appbridge', types.ModuleType('appbridge'))
os.environ.setdefault('REVIEW_TZ_OFFSET', '7')

import logging  # noqa: E402
logging.disable(logging.CRITICAL)
from system import config, learner, practice_web as pw  # noqa: E402
from system import ai, image, tts  # noqa: E402
from commands import listening as cmd_listening  # noqa: E402

learner.DB_PATH = TMP / 'test.db'
learner._DB_INITIALIZED = False      # commands.* đã init_db() lúc import với đường dẫn mặc định → khởi tạo lại trên CSDL tạm
learner.init_db()
U = config.LOCAL_USER_ID
results = []


def check(ok, msg):
    results.append(bool(ok))
    print(('  ✓ ' if ok else '  ✗ ') + msg)


class Req:
    def __init__(self, body=None, query=None):
        self._b = body
        self.query = query or {}
        self.content_length = len(json.dumps(body)) if body is not None else None

    async def json(self):
        return self._b if self._b is not None else {}


def call(handler, body=None, query=None):
    r = asyncio.run(handler(Req(body, query)))
    return r.status, r.data


def raw(sql, args=()):
    with learner.LOCK:
        c = learner.db()
        try:
            return [dict(x) for x in c.execute(sql, args).fetchall()]
        finally:
            c.close()


WAV = b'RIFF' + b'\x00' * 6000          # đủ dài để qua kiểm tra "bản ghi quá ngắn"
WAV_B64 = base64.b64encode(WAV).decode()
learner.get_student(U)
learner.update_student(U, level='B1')

print('== Đăng ký route + tiện ích ==')
app = types.SimpleNamespace(router=types.SimpleNamespace(routes=[]))
app.router.add_get = lambda p, h: app.router.routes.append(('GET', p, h))
app.router.add_post = lambda p, h: app.router.routes.append(('POST', p, h))
pw.add_routes(app)
paths = {(m, p) for m, p, _ in app.router.routes}
for m, p in [('GET', '/api/practice/overview'), ('POST', '/api/practice/tts'), ('POST', '/api/practice/speaking/new'), ('POST', '/api/practice/speaking/evaluate'),
             ('POST', '/api/practice/listening/new'), ('POST', '/api/practice/listening/answer'), ('GET', '/api/practice/listening/history'),
             ('POST', '/api/practice/writing/new'), ('POST', '/api/practice/writing/submit'), ('POST', '/api/practice/quiz/start'), ('POST', '/api/practice/quiz/finish')]:
    check((m, p) in paths, f'route {m} {p}')
check(pw._clean_level('b2') == 'B2' and pw._clean_level('zz', 'A2') == 'A2', '_clean_level chuẩn hóa / dự phòng')
check('giới hạn' in pw._why(RuntimeError('HTTP 429 quota')) and 'quá tải' in pw._why(RuntimeError('503 overloaded')), '_why: 429 / 503 → câu tiếng Việt')
check('sk-secret' not in pw._why(RuntimeError('key=sk-secret failed')), '_why không lộ nội dung lỗi gốc')
check(all(k in pw.SPEAK_PLAN and k in pw.WRITE_TARGET and k in pw.SPEAK_WPM for k in pw.LEVELS), 'đủ kế hoạch cho 6 trình độ A1–C2')
check(len(pw.PICTURE_SCENES) >= 12 and all(len(s) == 3 and len(s[2]) >= 5 for s in pw.PICTURE_SCENES), f'{len(pw.PICTURE_SCENES)} cảnh mô tả ảnh, mỗi cảnh ≥ 5 từ gợi ý')

print('== Tổng quan ==')
st, d = call(pw.overview_api)
check(st == 200 and d['ok'] and d['profile']['level'] == 'B1', 'overview: hồ sơ + trình độ B1')
check(all(k in d for k in ('speaking', 'listening', 'writing', 'quiz', 'plan')), 'overview: đủ 4 kỹ năng + kế hoạch')
check(d['plan']['speak']['prep'] == pw.SPEAK_PLAN['B1'][0] and d['plan']['write']['min'] == pw.WRITE_TARGET['B1'][0], 'overview: kế hoạch theo trình độ B1')
st, d = call(pw.overview_api, query={'skill': 'writing'})
check(st == 200 and 'writing' in d and 'speaking' not in d, 'overview?skill=writing chỉ trả kỹ năng đó')

print('== Giọng đọc mẫu ==')
tts_calls = []
tts.synthesize_fast = lambda text, lang='en-US': (tts_calls.append(text) or b'RIFFfakewav', 'VoiceX')
st, d = call(pw.tts_api, {'text': '  Hello   there  '})
check(st == 200 and d['audio_data'] and d['mime'] == 'audio/wav', 'tts: trả WAV base64')
call(pw.tts_api, {'text': 'Hello there'})
check(len(tts_calls) == 1, 'tts: cùng câu chỉ gọi dịch vụ một lần (cache)')
st, d = call(pw.tts_api, {'text': '   '})
check(st == 400 and d['error'] == 'empty' and d['message'], 'tts: câu rỗng → 400 + thông báo')

print('== Luyện nói: Bài nói mới ==')
cands = [{'title': 'Weekend plans', 'a_prompt_en': 'Tell me about your plans for this weekend and explain why you chose them.', 'prompt_vi': 'Kể về kế hoạch cuối tuần.',
          'followups': ['Who will you meet?', 'What if it rains?'], 'vocabulary': ['plan', 'relax', 'weekend'], 'grammar_focus': 'will / going to'},
         {'title': 'A good teacher', 'a_prompt_en': 'Describe a teacher who helped you learn something important and say what made them special.', 'prompt_vi': 'Tả một thầy cô.',
          'followups': ['Do you still see them?'], 'vocabulary': ['patient', 'explain'], 'grammar_focus': 'past simple'}]
state = {'i': 0, 'fail': False}


def fake_json(prompt, timeout=90, profile=None, max_output_tokens=None):
    if state['fail']:
        raise RuntimeError('HTTP 429 quota exceeded key=AIzaSECRET')
    data = cands[state['i'] % len(cands)]
    state['i'] += 1
    return dict(data)


ai.generate_json = fake_json
st, d = call(pw.speaking_new_api, {'kind': 'task'})
check(st == 200 and d['kind'] == 'task' and d['session_id'] and d['challenge']['title'] == 'Weekend plans', 'speaking/new task: tạo đề + phiên')
check(d['challenge']['followups'] == ['Who will you meet?', 'What if it rains?'] and d['challenge']['vocabulary'][0] == 'plan', 'speaking/new: gợi ý + từ vựng giải mã đúng')
check(d['plan']['prep'] == pw.SPEAK_PLAN['B1'][0] and d['wpm']['low'] == pw.SPEAK_WPM['B1'][0], 'speaking/new: thời gian chuẩn bị + tốc độ theo B1')
sid1 = d['session_id']
st, d2 = call(pw.speaking_new_api, {'kind': 'task'})
check(d2['session_id'] != sid1 and d2['challenge']['title'] == 'A good teacher', 'speaking/new: đề thứ hai khác, phiên mới')
check(raw("SELECT COUNT(*) n FROM speaking_sessions WHERE chat_id=? AND status='active'", (U,))[0]['n'] == 1, 'chỉ một phiên nói đang mở')
state['fail'] = True
st, d = call(pw.speaking_new_api, {'kind': 'task'})
check(st == 502 and d['error'] == 'ai_failed' and 'giới hạn' in d['message'] and 'AIzaSECRET' not in json.dumps(d), 'AI hết lượt → 502 + câu tiếng Việt, không lộ key')
state['fail'] = False

print('== Luyện nói: Mô tả hình ảnh ==')
config.CLOUDFLARE_CREDENTIALS = []
st, d = call(pw.speaking_new_api, {'kind': 'picture'})
check(st == 200 and d['kind'] == 'picture' and d['scene_vi'] and len(d['vocab']) >= 5 and len(d['hints']) >= 4, 'picture: cảnh + từ gợi ý + câu mở đầu')
check(d['image_data'] == '' and 'Cloudflare' in d['image_note'], 'picture: chưa có token Cloudflare → ghi chú, không lỗi')
config.CLOUDFLARE_CREDENTIALS = [(1, 'tok', 'acc')]
JPG = b'\xff\xd8\xff\xe0' + b'\x00' * 100
image.lesson_image = lambda content, level: JPG
seen = set()
for _ in range(10):
    st, d = call(pw.speaking_new_api, {'kind': 'picture'})
    seen.add(d['scene_en'])
check(st == 200 and d['image_mime'] == 'image/jpeg' and base64.b64decode(d['image_data']) == JPG, 'picture: có ảnh → JPEG base64')
check(len(seen) >= 8, f'picture: 10 lượt liên tiếp ra {len(seen)} cảnh khác nhau (không lặp ngay)')


def boom(content, level):
    raise RuntimeError('network down')


image.lesson_image = boom
st, d = call(pw.speaking_new_api, {'kind': 'picture'})
check(st == 200 and d['image_data'] == '' and d['image_note'] and d['scene_vi'], 'picture: vẽ ảnh lỗi → vẫn dùng được bằng mô tả chữ')
check(raw("SELECT mode FROM speaking_sessions WHERE chat_id=? ORDER BY id DESC LIMIT 1", (U,))[0]['mode'] == 'picture', 'phiên mô tả ảnh lưu mode=picture')

print('== Luyện nói: chấm bài ==')
ai.generate_json = fake_json
call(pw.speaking_new_api, {'kind': 'task'})
sess = learner.get_active_speaking_session(U)
fb = {'transcript': 'I go to market yesterday and buy some fruits for my family because they like it', 'corrected': 'I went to the market yesterday and bought some fruit for my family because they like it.',
      'natural_version': 'Yesterday I went to the market to buy fruit for my family.', 'grammar_feedback': 'Dùng quá khứ đơn.', 'vocabulary_feedback': 'Từ vựng ổn.',
      'pronunciation_feedback': 'Rõ ràng.', 'fluency_feedback': 'Khá trôi chảy.', 'encouragement': 'Làm tốt lắm!', 'retry_sentence': 'Yesterday I went to the market.',
      'score_10': 6.5, 'cefr_estimate': 'A2', 'scores': {'grammar': 5, 'vocabulary': 6.5, 'pronunciation': 7, 'fluency': 6, 'task': 7, 'bogus': 9},
      'highlights': ['Kể được đủ ý'], 'next_focus': 'Luyện quá khứ đơn.',
      'mistakes': [{'learner_said': 'I go', 'corrected': 'I went', 'error_type': 'tense', 'pattern': 'past simple', 'explanation': 'Hành động đã xảy ra.', 'impact': 'noticeable'}],
      'pronunciation_issues': [{'word': 'fruits', 'issue': 'thiếu âm cuối', 'tip': 'Đọc rõ /s/', 'confidence': 'high'}]}
sent = {}


def fake_audio(prompt, audio, mime='audio/ogg'):
    sent.update(prompt=prompt, audio=audio, mime=mime)
    return dict(fb)


ai.generate_json_audio = fake_audio
st, d = call(pw.speaking_evaluate_api, {'audio_data': WAV_B64, 'seconds': 14.5, 'session_id': sess['id']})
check(st == 200 and d['ok'] and d['score'] == 6.5 and d['cefr'] == 'A2', 'evaluate: điểm + CEFR')
check(sent['mime'] == 'audio/wav' and sent['audio'].startswith(b'RIFF'), 'evaluate: gửi AI đúng định dạng WAV')
check('Weekend' in sent['prompt'] or 'A good teacher' in sent['prompt'] or 'speaking challenge' in sent['prompt'], 'evaluate: prompt có đề bài đang luyện')
check(set(d['scores']) == {'grammar', 'vocabulary', 'pronunciation', 'fluency', 'task'}, 'evaluate: chỉ giữ 5 tiêu chí hợp lệ (bỏ khóa lạ)')
check(d['words'] == 16 and d['wpm'] == round(16 / 14.5 * 60), f"evaluate: số từ {d['words']}, tốc độ {d['wpm']} từ/phút")
check(d['mistakes'][0]['said'] == 'I go' and d['pron'][0]['word'] == 'fruits' and d['next_focus'] == 'Luyện quá khứ đơn.', 'evaluate: lỗi + phát âm + trọng tâm tiếp theo')
check(raw('SELECT COUNT(*) n FROM speaking_turns WHERE chat_id=?', (U,))[0]['n'] == 1 and learner.speaking_stats(U)['avg_score'] == 6.5, 'evaluate: lưu vào speaking_turns (Tiến độ đọc được)')
check(learner.get_student(U)['speaking'] == 6.5, 'evaluate: cập nhật điểm Nói của người học')
check(d['stats']['turns'] == 1 and d['stats']['best'] == 6.5, 'evaluate: trả thống kê mới')
st, d = call(pw.speaking_evaluate_api, {'audio_data': WAV_B64, 'seconds': 3, 'session_id': sess['id'] + 99})
check(st == 409 and d['error'] == 'session_expired', 'evaluate: sai phiên → 409')
st, d = call(pw.speaking_evaluate_api, {'audio_data': base64.b64encode(b'RIFF1234').decode(), 'session_id': sess['id']})
check(st == 400 and d['error'] == 'no_audio', 'evaluate: bản ghi quá ngắn → 400')
fb['transcript'] = '...'
st, d = call(pw.speaking_evaluate_api, {'audio_data': WAV_B64, 'seconds': 3, 'session_id': sess['id']})
check(st == 422 and d['error'] == 'no_speech', 'evaluate: không nghe được lời → 422')
check(raw('SELECT COUNT(*) n FROM speaking_turns WHERE chat_id=?', (U,))[0]['n'] == 1, 'evaluate: lượt lỗi không bị lưu')


def audio_fail(prompt, audio, mime='audio/ogg'):
    raise RuntimeError('Gemini audio failed: HTTP 503 overloaded')


ai.generate_json_audio = audio_fail
st, d = call(pw.speaking_evaluate_api, {'audio_data': WAV_B64, 'seconds': 5, 'session_id': sess['id']})
check(st == 502 and 'quá tải' in d['message'], 'evaluate: AI quá tải → 502 + câu tiếng Việt')

print('== Luyện nghe ==')
QS = [{'question': f'Question {i}?', 'options': ['alpha', 'beta', 'gamma', 'delta'], 'answer': 'BCDA'[i], 'explanation': f'Vì {i}.'} for i in range(4)]
VOC = [{'word': 'delay', 'meaning': 'trễ'}]


async def fake_generate(chat_id, level=None):
    aid = learner.create_listening_attempt(chat_id, 0, level or 'B1', 'At the station', 'travel', 'A train is late', 'The train is late again. ' * 10, QS, VOC, 'VoiceY')
    return aid, 'At the station', 'travel', 'A train is late', b'ID3\x03fakemp3'


cmd_listening._generate = fake_generate
st, d = call(pw.listening_new_api, {'level': 'B2'})
check(st == 200 and d['level'] == 'B2' and d['attempt_id'] and d['mime'] == 'audio/mpeg' and d['audio_data'], 'listening/new: bài + âm thanh mp3')
check(len(d['questions']) == 4 and all(set(q) == {'question', 'options'} for q in d['questions']), 'listening/new: câu hỏi KHÔNG kèm đáp án/giải thích')
check('transcript' not in d and 'train is late again' not in json.dumps(d), 'listening/new: chưa lộ bản ghi chữ')
aid = d['attempt_id']
check(learner.get_listening_attempt(aid)['status'] == 'active', 'listening/new: bài chuyển sang active')
st, d = call(pw.listening_answer_api, {'attempt_id': aid, 'index': 0, 'answer': 'b'})
check(st == 200 and d['correct'] and d['right'] == 'B' and d['explanation'] == 'Vì 0.' and not d['completed'] and d['next_index'] == 1, 'answer: đúng câu 1 (chữ thường được chấp nhận)')
st, d = call(pw.listening_answer_api, {'attempt_id': aid, 'index': 0, 'answer': 'A'})
check(st == 409 and d['error'] == 'out_of_sync', 'answer: gửi lại câu cũ → 409 (không ghi đôi)')
st, d = call(pw.listening_answer_api, {'attempt_id': aid, 'index': 1, 'answer': 'A'})
check(st == 200 and not d['correct'] and d['right'] == 'C', 'answer: sai câu 2 → trả đáp án đúng')
st, d = call(pw.listening_answer_api, {'attempt_id': aid, 'index': 2, 'answer': 'Z'})
check(st == 400 and d['error'] == 'bad_answer', 'answer: đáp án ngoài A–D → 400')
call(pw.listening_answer_api, {'attempt_id': aid, 'index': 2, 'answer': 'D'})
st, d = call(pw.listening_answer_api, {'attempt_id': aid, 'index': 3, 'answer': 'A'})
check(st == 200 and d['completed'] and d['score'] == 75 and d['correct_count'] == 3, 'answer: hoàn thành 3/4 = 75%')
check('train is late again' in d['transcript'] and d['vocabulary'][0]['word'] == 'delay' and d['stats']['completed'] == 1, 'answer: cuối bài mới mở bản ghi chữ + từ vựng + thống kê')
check(raw("SELECT summary FROM sessions WHERE chat_id=? AND mode='listening'", (U,))[0]['summary'].startswith('At the station'), 'answer: lưu phiên listening (Tiến độ)')
check(learner.get_student(U)['listening'] > 0, 'answer: cập nhật điểm Nghe của người học')
st, d = call(pw.listening_answer_api, {'attempt_id': aid, 'index': 3, 'answer': 'A'})
check(st == 409 and d['error'] == 'finished', 'answer: bài đã xong → 409')
other = learner.create_listening_attempt(42, 0, 'A1', 't', 't', 's', 'x ' * 30, QS, VOC, '')
st, d = call(pw.listening_answer_api, {'attempt_id': other, 'index': 0, 'answer': 'A'})
check(st == 404, 'answer: bài của người khác → 404')
st, d = call(pw.listening_answer_api, {'attempt_id': 'abc', 'answer': 'A'})
check(st == 400 and d['error'] == 'bad_attempt', 'answer: mã bài sai → 400')


async def gen_fail(chat_id, level=None):
    raise cmd_listening.ListeningError('API key đã hết lượt tạo giọng đọc (TTS) trong hôm nay.')


cmd_listening._generate = gen_fail
st, d = call(pw.listening_new_api, {})
check(st == 502 and d['error'] == 'generate_failed' and 'giọng đọc' in d['message'], 'listening/new: lỗi TTS → 502 + lời giải thích gốc')
st, d = call(pw.listening_history_api)
check(st == 200 and d['stats']['completed'] == 1 and d['stats']['recent'][0]['title'] == 'At the station', 'listening/history: lịch sử bài đã làm')

print('== Luyện viết ==')
wc = {'title': 'A letter to a friend', 'prompt_en': 'Write a short email to a friend about your new job and invite them to visit.', 'prompt_vi': 'Viết email cho bạn.',
      'requirements': ['Greet the friend', 'Describe the job', 'Invite them'], 'vocabulary': ['colleague', 'schedule'], 'grammar_focus': 'present perfect'}
ai.generate_json = lambda prompt, timeout=90, profile=None, max_output_tokens=None: dict(wc)
st, d = call(pw.writing_new_api, {'mode': 'email'})
check(st == 200 and d['mode'] == 'email' and d['mode_label'] == 'Email' and d['level'] == 'B1', 'writing/new: đề email, nhãn tiếng Việt')
check(d['challenge']['requirements'] == wc['requirements'] and d['target'] == {'min': 80, 'max': 130}, 'writing/new: yêu cầu + độ dài khuyến nghị B1')
wid = d['attempt_id']
st, d = call(pw.writing_new_api, {'mode': 'nonsense'})
check(st == 200 and d['mode'] == 'paragraph', 'writing/new: dạng bài lạ → paragraph')
st, d = call(pw.writing_submit_api, {'attempt_id': wid, 'text': 'Hi'})
check(st == 400 and d['error'] == 'too_short', 'submit: bài quá ngắn → 400')
res = {'corrected': 'Dear Tom, I have a new job at a bank.', 'natural_version': 'Hi Tom, I just started a new job at a bank.', 'grammar_feedback': 'Chú ý thì hiện tại hoàn thành.',
       'vocabulary_feedback': 'Từ vựng tốt.', 'structure_feedback': 'Có mở bài.', 'style_feedback': 'Thân mật.', 'spelling_feedback': 'Đúng chính tả.',
       'strengths': 'Rõ ý.', 'improvements': 'Thêm lời mời.', 'model_answer': 'Hi Tom, ...', 'next_task': 'Viết lại có lời mời.', 'score_10': 6.0, 'cefr_estimate': 'A2',
       'criteria': {'task': 6, 'grammar': 5, 'vocabulary': 7, 'structure': 6, 'spelling': 9, 'weird': 1},
       'errors': [{'wrong': 'I has', 'right': 'I have', 'type': 'grammar', 'why': 'Chủ ngữ I đi với have.'}, {'wrong': 'bank', 'right': 'the bank', 'type': 'grammar', 'why': 'Thiếu mạo từ.'}]}
prompts = []


def fake_write(prompt, timeout=90, profile=None, max_output_tokens=None):
    prompts.append(prompt)
    return dict(res)


ai.generate_json = fake_write
TEXT = 'Dear Tom, I has a new job at bank. It is far from my house but I like my colleagues very much. Please come and visit me next month.'
st, d = call(pw.writing_submit_api, {'attempt_id': wid, 'text': TEXT})
check(st == 200 and d['score'] == 6.0 and d['cefr'] == 'A2' and d['previous'] is None, 'submit: điểm + CEFR')
check(set(d['criteria']) == {'task', 'grammar', 'vocabulary', 'structure', 'spelling'}, 'submit: chỉ giữ 5 tiêu chí hợp lệ')
check(len(d['errors']) == 2 and d['errors'][0]['wrong'] == 'I has' and d['errors'][0]['right'] == 'I have', 'submit: danh sách lỗi sai→đúng')
check(d['words'] == len(TEXT.replace(',', '').replace('.', '').split()), f"submit: đếm từ ({d['words']})")
check('80-130' in prompts[0], 'submit: prompt nêu độ dài khuyến nghị đúng trình độ')
check(learner.writing_stats(U)['completed'] == 1 and learner.get_writing_attempt(wid)['submission'] == TEXT, 'submit: lưu writing_attempts (Tiến độ đọc được)')
check(learner.get_student(U)['writing'] == 6.0, 'submit: cập nhật điểm Viết của người học')
ms = raw("SELECT category,wrong,correct FROM mistakes WHERE chat_id=? AND category LIKE 'writing_%'", (U,))
check(len(ms) == 2 and ms[0]['wrong'] == 'I has' and ms[0]['correct'] == 'I have', 'submit: lưu từng lỗi cụ thể vào sổ lỗi (không lưu cả bài)')
res['score_10'] = 7.5
st, d = call(pw.writing_submit_api, {'attempt_id': wid, 'text': TEXT + ' I hope to see you soon.'})
check(st == 200 and d['previous'] == 6.0 and d['attempt_id'] != wid and d['score'] == 7.5, 'submit: viết lại đề cũ → lượt mới, kèm điểm lần trước')
check('REVISION' in prompts[-1] and '6.0' in prompts[-1], 'submit: prompt biết đây là bản sửa')
check(learner.get_writing_attempt(wid)['score'] == 6.0 and learner.writing_stats(U)['completed'] == 2, 'submit: điểm lần đầu được giữ, thống kê có 2 lượt')
res_bad = ['not', 'a', 'dict']
ai.generate_json = lambda *a, **k: res_bad
st, d = call(pw.writing_submit_api, {'attempt_id': wid, 'text': TEXT})
check(st == 502 and d['error'] == 'ai_failed' and d['message'], 'submit: AI trả sai định dạng → 502')
st, d = call(pw.writing_submit_api, {'attempt_id': 99999, 'text': TEXT})
check(st == 404, 'submit: không có bài → 404')

print('== Kiểm tra (quiz) ==')
batch = [{'question': f'Q{i}: choose the right word', 'options': ['a', 'b', 'c', 'd'], 'answer': i % 4, 'explanation': f'Giải thích {i}'} for i in range(24)]
learner.save_quiz_batch('B1', 'grammar', batch)
ai.generate_json = lambda *a, **k: (_ for _ in ()).throw(AssertionError('không được gọi AI khi kho còn đủ câu'))
st, d = call(pw.quiz_start_api, {'topic': 'grammar', 'count': 10})
check(st == 200 and d['label'] == 'Ngữ pháp' and len(d['questions']) == 10, 'quiz/start: 10 câu từ kho, không gọi AI')
check(len({q['id'] for q in d['questions']}) == 10 and all(isinstance(q['answer'], int) and 0 <= q['answer'] < len(q['options']) for q in d['questions']), 'quiz/start: câu không trùng, đáp án là chỉ số hợp lệ')
st, d = call(pw.quiz_start_api, {'topic': 'unknown', 'count': 3})
check(st == 502 and d['error'] in ('ai_failed', 'empty_bank'), 'quiz/start: kho trống + AI lỗi → lỗi rõ ràng')
mixed = [{'question': f'M{i}: pick one', 'options': ['w', 'x', 'y', 'z'], 'answer': 1, 'explanation': ''} for i in range(24)]
ai.generate_json = lambda *a, **k: mixed
st, d = call(pw.quiz_start_api, {'topic': 'mixed', 'count': 8})
check(st == 200 and len(d['questions']) == 8 and d['label'] == 'Tổng hợp', 'quiz/start: kho trống → xin AI một lô rồi lấy đủ 8 câu')
st, d = call(pw.quiz_finish_api, {'topic': 'grammar', 'total': 10, 'correct': 7})
check(st == 200 and d['score'] == 70 and d['stats']['rounds'] == 1, 'quiz/finish: 7/10 = 70%, thống kê 1 lượt')
check(raw("SELECT summary,score FROM sessions WHERE chat_id=? AND mode='quiz'", (U,))[0]['summary'] == 'Ngữ pháp — 7/10', 'quiz/finish: lưu phiên quiz (Tiến độ)')
st, d = call(pw.quiz_finish_api, {'topic': 'grammar', 'total': 10, 'correct': 99})
check(st == 200 and d['score'] == 100, 'quiz/finish: số đúng vượt tổng bị chặn về tổng')
st, d = call(pw.quiz_finish_api, {'topic': 'grammar', 'total': 'x', 'correct': 1})
check(st == 400 and d['error'] == 'bad_result', 'quiz/finish: dữ liệu sai → 400')

shutil.rmtree(TMP, ignore_errors=True)
bad = results.count(False)
print(f'\n{len(results) - bad}/{len(results)} kiểm tra đạt')
sys.exit(1 if bad else 0)
