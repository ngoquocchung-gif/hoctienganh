#!/usr/bin/env python3
import base64
import json
import os
import shutil
import sqlite3
import sys
import tempfile
import types
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
BOT = APP / 'bot'
sys.path[:0] = [str(BOT), str(APP / 'pyshims')]
sys.modules.setdefault('appbridge', types.ModuleType('appbridge'))
os.chdir(BOT)
from system import config, learner, tts, lesson_audio, lesson_factory, model_registry as reg
import logging
config.logger.setLevel(logging.CRITICAL)

results = []


def check(ok, msg):
    results.append(bool(ok))
    print(('  ✓ ' if ok else '  ✗ ') + msg)


TMP = Path(tempfile.mkdtemp(prefix='gd7_'))
config.DATA_DIR = TMP / 'data'
config.TEMP_DIR = TMP / 'temp'
config.DATA_DIR.mkdir(parents=True)
config.TEMP_DIR.mkdir(parents=True)
learner.DB_PATH = config.DATA_DIR / 'englishbot.db'
learner._DB_INITIALIZED = False
learner.init_db()
if hasattr(reg, 'set_persistence'):
    reg.set_persistence(None)


def cols(path=None):
    c = sqlite3.connect(str(path or learner.DB_PATH))
    out = {r[1] for r in c.execute('PRAGMA table_info(shared_lessons)')}
    c.close()
    return out


NEW_COLS = {'audio_main_path', 'audio_timeline_json', 'audio_format'}

check(NEW_COLS <= cols() and {'audio_en_path', 'audio_vi_path'} <= cols(), 'DB mới: có 3 cột nullable mới, vẫn giữ audio_en_path/audio_vi_path')
c = learner.db()
try:
    learner._migrate_shared_lessons(c)
    learner._migrate_shared_lessons(c)
    c.commit()
    twice = True
except Exception as e:
    twice = repr(e)
c.close()
check(twice is True, 'migration thêm cột chạy thêm 2 lần không lỗi')

OLD_DB = TMP / 'old.db'
c = sqlite3.connect(str(OLD_DB))
c.execute("CREATE TABLE shared_lessons(id INTEGER PRIMARY KEY AUTOINCREMENT, level TEXT NOT NULL, category TEXT, theme TEXT, title TEXT NOT NULL, content_json TEXT NOT NULL, content_hash TEXT UNIQUE NOT NULL, quality_score REAL DEFAULT 0, status TEXT DEFAULT 'published', created_at REAL NOT NULL, published_at REAL, usage_count INTEGER DEFAULT 0, last_used_at REAL, audio_en_path TEXT, audio_vi_path TEXT, audio_voice TEXT, image_path TEXT, place_id TEXT, place TEXT, place_category TEXT, situation_id TEXT, situation TEXT)")
c.execute("INSERT INTO shared_lessons(level,title,content_json,content_hash,created_at,audio_en_path,audio_vi_path,image_path) VALUES('A2','Old','{}','h-old',1,'/x/en.mp3','/x/vi.mp3','/x/i.jpg')")
c.commit()
c.close()
c = sqlite3.connect(str(OLD_DB))
c.row_factory = sqlite3.Row
learner._migrate_shared_lessons(c)
learner._migrate_shared_lessons(c)
c.commit()
row = dict(c.execute('SELECT * FROM shared_lessons WHERE content_hash=?', ('h-old',)).fetchone())
c.close()
check(NEW_COLS <= cols(OLD_DB) and row['audio_en_path'] == '/x/en.mp3' and row['audio_main_path'] is None,
      'DB cũ: thêm cột (2 lần), dữ liệu cũ giữ nguyên, cột mới NULL')

KEYS = ['AIzaKEY_A_0000000000000001', 'AIzaKEY_B_0000000000000002', 'AIzaKEY_C_0000000000000003']
config.GEMINI_KEYS[:] = KEYS
tts.tts_model_order = lambda style=None, prefer_fast=False: ['gemini-tts-x', 'gemini-tts-y']
posts = []
RULE = {'mode': 'ok'}


class Resp:
    def __init__(self, status, data):
        self.status_code = status
        self._d = data
        self.text = json.dumps(data)

    def json(self):
        return self._d


def pcm_b64(seconds=2.0):
    n = int(24000 * seconds)
    return base64.b64encode(b'\x10\x00' * n).decode()


def fake_post(url, headers=None, json=None, timeout=None):
    posts.append({'url': url, 'key': (headers or {}).get('x-goog-api-key'), 'body': json})
    m = RULE['mode']
    if m == 'timeout':
        raise TimeoutError('read timed out')
    if m == 'empty':
        return Resp(200, {'candidates': [{'content': {'parts': [{'text': 'no audio'}]}}]})
    if isinstance(m, int):
        return Resp(m, {'error': {'code': m, 'message': 'Resource has been exhausted (e.g. check quota).' if m == 429 else 'boom'}})
    return Resp(200, {'candidates': [{'content': {'parts': [{'inlineData': {'mimeType': 'audio/L16;codec=pcm;rate=24000', 'data': pcm_b64()}}]}}]})


tts.requests.post = fake_post


def reset_tts(mode='ok'):
    posts.clear()
    tts._KEY_MODEL_QUOTA.clear()
    tts._UNAVAILABLE.clear()
    RULE['mode'] = mode


reset_tts()
wav, voice = tts.synthesize_once('Xin chào.\n\nHello there.', 'vi-VN')
check(len(posts) == 1 and wav[:4] == b'RIFF' and voice and posts[0]['url'].endswith('/models/gemini-tts-x:generateContent'),
      'synthesize_once thành công: đúng 1 request (model đầu tiên), trả WAV')
check(posts[0]['key'] == KEYS[0], 'synthesize_once dùng key đầu tiên còn khả dụng (không xáo, không xoay)')
for mode, label in ((500, 'HTTP 500'), (429, 'HTTP 429'), ('timeout', 'timeout'), ('empty', 'audio rỗng'), (404, 'HTTP 404')):
    reset_tts(mode)
    try:
        tts.synthesize_once('Xin chào.', 'vi-VN')
        err = None
    except Exception as e:
        err = e
    check(len(posts) == 1 and isinstance(err, tts.TTSOnceError) and isinstance(err, tts.TTSExhaustedError),
          f'synthesize_once lỗi {label}: đúng 1 request, ném TTSOnceError, không thử lại')
reset_tts(429)
try:
    tts.synthesize_once('a')
except tts.TTSOnceError:
    pass
RULE['mode'] = 'ok'
posts.clear()
tts.synthesize_once('b')
check(len(posts) == 1 and posts[0]['key'] == KEYS[1], 'sau 429: lần bấm "Tạo lại" kế tiếp vẫn 1 request, bỏ qua key vừa hết lượt')
reset_tts()
try:
    tts.synthesize_once('   ')
    err = None
except Exception as e:
    err = e
check(not posts and isinstance(err, tts.TTSOnceError), 'nội dung rỗng: 0 request')

SPK = [{'speaker': 'S1', 'voice': 'Puck'}, {'speaker': 'S2', 'voice': 'Kore'}]
reset_tts()
wav, voice = tts.synthesize_once('TTS the following conversation between S1 and S2:\nS1: Hi.\nS2: Hello.', 'vi-VN', speakers=SPK, single_text='Hi.\n\nHello.')
conf = posts[0]['body']['generationConfig']['speechConfig']['multiSpeakerVoiceConfig']['speakerVoiceConfigs'] if posts else []
check(len(posts) == 1 and [c['voiceConfig']['prebuiltVoiceConfig']['voiceName'] for c in conf] == ['Puck', 'Kore'] and voice == 'S1=Puck+S2=Kore',
      'synthesize_once nhiều giọng: 1 request multiSpeakerVoiceConfig (nam Puck + nữ Kore)')
reset_tts(400)
try:
    tts.synthesize_once('S1: Hi.\nS2: Hello.', 'vi-VN', speakers=SPK, single_text='Hi.\n\nHello.')
    err = None
except Exception as e:
    err = e
check(len(posts) == 3 and isinstance(err, tts.TTSOnceError) and posts[2]['body']['contents'][0]['parts'][0]['text'] == 'Hi.\n\nHello.',
      'synthesize_once nhiều giọng bị 400: thử dạng interactions rồi 1 giọng, tối đa 3 request')
reset_tts(500)
try:
    tts.synthesize_once('S1: Hi.\nS2: Hello.', 'vi-VN', speakers=SPK)
except Exception:
    pass
check(len(posts) == 1, 'synthesize_once nhiều giọng lỗi 500: không thử lại (1 request)')
G = lesson_audio.speaker_genders({'situations': [{'dialogue': [{'speaker': 'Mr. Brown', 'text': 'Hi.'}, {'speaker': 'Anna', 'text': 'Hello.'}]},
                                                 {'dialogue': [{'speaker': 'Tom', 'gender': 'female', 'text': 'x'}, {'speaker': 'Q', 'text': 'y'}]}]})
check(G == {'Mr. Brown': 'male', 'Anna': 'female', 'Tom': 'male', 'Q': 'female'}, f'giới tính: tên rõ nam/nữ thắng field gender sai, thiếu thì khác giới người kia ({G})')
fix = {'situations': [{'dialogue': [{'speaker': 'Anna', 'gender': 'male', 'text': 'Hi.'}, {'speaker': 'Waiter Tom', 'gender': 'female', 'text': 'Hello.'},
                                    {'speaker': 'You', 'gender': 'female', 'text': 'Thanks.'}]}]}
lesson_audio.fill_speaker_genders(fix)
check([t['gender'] for t in fix['situations'][0]['dialogue']] == ['female', 'male', 'female'], 'fill_speaker_genders ghi lại gender đúng theo tên vào nội dung bài')
check(all(lesson_audio.guess_gender(n) == '' for n in lesson_audio.UNISEX_NAMES), 'tên trung tính không bị đoán giới')
check('Do not use unisex names' in open(lesson_factory.__file__, encoding='utf-8').read(), 'prompt cấm tên trung tính')
same = {'title': 'x', 'situations': [{'title': 's', 'dialogue': [{'speaker': 'Lisa', 'gender': 'female', 'text': 'Hi.'}, {'speaker': 'Emma', 'gender': 'female', 'text': 'Hello.'}]}]}
cast = lesson_audio.speaker_cast(lesson_audio.build_main_script(same))
check(cast and all(x['voice'] in lesson_audio.FEMALE_VOICES for x in cast['speakers']) and cast['speakers'][0]['voice'] != cast['speakers'][1]['voice']
      and cast['tags'][-2] != cast['tags'][-1], 'hai người cùng giới nữ: hai giọng nữ khác nhau')
check(lesson_audio.speaker_cast(lesson_audio.build_main_script({'title': 'x', 'introduction_vi': 'Chào.'})) is None, 'không có hội thoại 2 người: không dùng nhiều giọng')
emo = {'title': 'x', 'situations': [{'title': 's', 'dialogue': [
    {'speaker': 'Tom', 'gender': 'male', 'emotion': 'Worried', 'delivery': 'quietly, a bit fast', 'text': 'Oh no, I lost my key...'},
    {'speaker': 'Anna', 'gender': 'female', 'emotion': 'sympathetic', 'text': "Really? Don't worry."}]}]}
emo_script = lesson_audio.build_main_script(emo)
emo_cast = lesson_audio.speaker_cast(emo_script)
emo_lines = emo_cast['text'].split('\n') if emo_cast else []
check([s.get('cue') for s in emo_script['segments'] if s['type'] == 'dialogue_line'] == ['worried, quietly, a bit fast', 'sympathetic']
      and '[' not in emo_script['ttsText'] and emo_lines[:1] == [lesson_audio.DIRECTOR_NOTE]
      and 'S1: [worried, quietly, a bit fast] Oh no, I lost my key...' in emo_lines and "S2: [sympathetic] Really? Don't worry." in emo_lines,
      'biểu cảm: emotion/delivery thành nhãn [..] trước câu thoại trong request TTS, ttsText giữ nguyên')
check(lesson_audio.line_cue({'emotion': 'nervous', 'delivery': 'Nervous, speaking fast'}) == 'nervous, speaking fast'
      and lesson_audio.line_cue({'emotion': 'happy'}) == 'happy' and lesson_audio.line_cue({}) == '', 'biểu cảm: không lặp cảm xúc đã có trong cách nói')
from system import vip_lesson
raw_v = {'title': 'Cafe', 'introduction_vi': 'Hôm nay học gọi đồ uống.', 'introduction_en': 'Order a drink.', 'place': 'Cafe', 'situation': 'Ordering a drink', 'situation_context': 'At the counter',
         'vocabulary': [{'word': w, 'meaning_vi': 'nghĩa', 'example': f'I like {w}.'} for w in ('tea', 'milk', 'cup', 'sugar', 'cake', 'menu')],
         'situations': [{'title': f'S{i}', 'context_vi': 'Ở quầy.', 'dialogue': [
             {'speaker': 'Linh' if j % 2 else 'Barista Tom', 'gender': ('F' if j % 2 else 'Male'), 'emotion': 'Curious!', 'delivery': 'politely <b>', 'text': 'Can I have some tea, please?'} for j in range(5)]}
             for i in range(4)]}
_ok_v, _why_v, data_v, _ = vip_lesson.repair_and_validate(raw_v, {'level': 'A1', 'open_context': True})
turns_v = [t for st in data_v.get('situations') or [] for t in st.get('dialogue') or []]
check(len(turns_v) == 20 and all(t.get('gender') == ('female' if t['speaker'] == 'Linh' else 'male') and t.get('emotion') == 'curious' and t.get('delivery') == 'politely b'
                                  for t in turns_v + data_v.get('dialogue', [])),
      'bài VIP: giữ và chuẩn hóa gender, emotion, delivery của từng câu thoại')


def lesson(title, level):
    sits = []
    for i in range(3):
        sits.append({'title': f'Scene {i + 1}', 'context_vi': f'Bối cảnh {i + 1} của {title}.', 'context_en': f'Context {i + 1}.',
                     'dialogue': [{'speaker': 'Waiter' if j % 2 else 'Guest', 'text': f'{title} line {i + 1}.{j + 1}, could you help me please?'} for j in range(6)]})
    flat = [dict(t) for s in sits for t in s['dialogue']]
    return {'title': title, 'level': level, 'introduction_vi': f'Hôm nay học {title}.', 'introduction_en': f'Today: {title}.',
            'vocabulary': [{'word': w, 'meaning_vi': 'nghĩa', 'example': f'I use {w}.'} for w in ('menu', 'bill', 'order', 'table')],
            'situations': sits, 'dialogue': flat, 'grammar_point': {'title': 'Would like', 'examples': ['I would like tea.']},
            'practice_question': {'q': 'x'}, 'speaking_prompt': {'prompt_1': 'What do you order?'}, 'image_scene': 'a restaurant', 'lesson_tip': 'Smile.'}


GEN = {'title': 'Ordering food', 'level': 'A1'}


def fake_generate_json(prompt, *a, **k):
    return lesson(GEN['title'], GEN['level'])


def fake_validate(data, d):
    lesson_audio.attach_audio_script(data)
    return True, 90.0, ''


lesson_factory.ai.generate_json = fake_generate_json
lesson_factory._validate = fake_validate
lesson_factory.image.lesson_image = lambda scene, level: b'\xff\xd8' + b'J' * 4000
config.LESSON_FACTORY_PREGENERATE_AUDIO = True
config.LESSON_FACTORY_PREGENERATE_IMAGE = True
config.LESSON_AUDIO_MODE = 'single'

reset_tts()
GEN.update(title='Ordering food', level='A1')
pub = lesson_factory.generate_one('A1')
check(bool(pub) and len(posts) == 1, f'bài kho mới (A1): cả pipeline gửi đúng 1 request TTS (đếm được {len(posts)})')
row = learner.get_shared_lesson(int(pub['id'])) if pub else {}
main = Path(row.get('audio_main_path') or '/nonexistent')
check(main.name == 'lesson_main.wav' and main.is_file() and main.read_bytes()[:4] == b'RIFF' and not row.get('audio_en_path') and not row.get('audio_vi_path'),
      'bài mới lưu đúng 1 file lesson_main.wav (đuôi .wav thật), không có lesson_en.mp3/guide_vi.mp3')
check(not (main.parent / 'lesson_en.mp3').exists() and not (main.parent / 'guide_vi.mp3').exists(), 'thư mục bài mới không có file mp3 cũ')
tl = json.loads(row.get('audio_timeline_json') or '{}')
script = lesson_audio.build_main_script(row.get('content') or {})
sent_text = posts[0]['body']['contents'][0]['parts'][0]['text'] if posts else ''
check(row.get('audio_format') == 'wav' and tl.get('transcribe_status') == 'pending' and tl.get('audio_script_version') == 3
      and [s['id'] for s in tl.get('script_segments') or []] == [s['id'] for s in script['segments']],
      'audio_format=wav, timeline "pending" kèm script_segments trùng script v3 của bài đã lưu')
sent_lines = sent_text.split('\n')[1:]
check(len(sent_lines) == len(script['segments']) and all(l[4:] == seg['text'] for l, seg in zip(sent_lines, script['segments']))
      and isinstance((row.get('content') or {}).get('study_guide_vi'), dict),
      'văn bản gửi TTS = script v3 (hướng dẫn Việt + hội thoại Anh); bài có study_guide_vi khớp lời đọc')
multi = (((posts[0]['body'].get('generationConfig') or {}).get('speechConfig') or {}).get('multiSpeakerVoiceConfig') or {}).get('speakerVoiceConfigs') if posts else None
voices = {c['speaker']: c['voiceConfig']['prebuiltVoiceConfig']['voiceName'] for c in multi or []}
tag_of = {seg['speaker']: l[:2] for l, seg in zip(sent_lines, script['segments']) if seg['type'] == 'dialogue_line'}
check(len(voices) == 2 and voices.get('S1') in lesson_audio.MALE_VOICES and voices.get('S2') in lesson_audio.FEMALE_VOICES
      and tag_of.get('Waiter') == 'S1' and tag_of.get('Guest') == 'S2',
      f'hội thoại 2 người: 1 request multi-speaker, Waiter giọng nam, Guest giọng nữ ({voices}, {tag_of})')
check(all(t.get('gender') in ('male', 'female') for s in (row.get('content') or {}).get('situations') or [] for t in s.get('dialogue') or []),
      'bài kho lưu gender cho từng câu thoại')
check(tl.get('audio_duration_ms', 0) > 1000, f'độ dài audio đọc từ WAV: {tl.get("audio_duration_ms")} ms')
check(learner.shared_lesson_assets_ready(row), 'bài mới (main + ảnh) được coi là đủ asset')

reset_tts(500)
GEN.update(title='Paying the bill', level='B2')
pub2 = lesson_factory.generate_one('B2')
c = learner.db()
n_b2 = c.execute("SELECT COUNT(*) FROM shared_lessons WHERE level='B2'").fetchone()[0]
c.close()
staging_root = Path(config.TEMP_DIR) / 'lesson_factory_staging'
check(pub2 is None and len(posts) == 1 and n_b2 == 0, f'lỗi TTS: bỏ bài, KHÔNG thử lại (tổng {len(posts)} request TTS cho 3 lượt attempt)')
check(not any(staging_root.iterdir()) if staging_root.exists() else True, 'lỗi TTS: thư mục staging được dọn')

legacy_dir = Path(config.DATA_DIR) / 'lesson_assets' / '50'
legacy_dir.mkdir(parents=True)
for n in ('lesson_en.mp3', 'guide_vi.mp3', 'lesson.jpg'):
    (legacy_dir / n).write_bytes(b'x' * 3000)
old_content = dict(lesson('Old lesson', 'A2'), place='Cafe', place_id='p1', situation='Ordering', situation_id='s1')
c = learner.db()
c.execute("""INSERT INTO shared_lessons(id,level,title,content_json,content_hash,status,created_at,published_at,audio_en_path,audio_vi_path,image_path)
             VALUES(50,'A2','Old lesson',?,'hash-old-50','published',1,1,?,?,?)""",
          (json.dumps(old_content), str(legacy_dir / 'lesson_en.mp3'), str(legacy_dir / 'guide_vi.mp3'), str(legacy_dir / 'lesson.jpg')))
c.execute("""INSERT INTO shared_lessons(id,level,title,content_json,content_hash,status,created_at,published_at,image_path)
             VALUES(51,'A2','Broken',?,'hash-broken-51','published',1,1,?)""", (json.dumps(old_content), str(legacy_dir / 'lesson.jpg')))
c.commit()
c.close()
old = learner.get_shared_lesson(50)
check(learner.shared_lesson_assets_ready(old), 'bài cũ hai file (en+vi+ảnh) vẫn đủ asset')
rep = learner.repair_shared_lesson_assets(old)
check(not rep.get('audio_main_path') and rep.get('audio_en_path', '').endswith('lesson_en.mp3'), 'repair bài cũ: giữ en/vi, không tự gán audio chung')
check(not learner.shared_lesson_assets_ready(learner.get_shared_lesson(51)), 'bài thiếu audio (chỉ ảnh) vẫn không đủ asset')

stage_new = TMP / 'stage_new'
stage_new.mkdir()
(stage_new / 'lesson_main.wav').write_bytes(b'R' * 3000)
(stage_new / 'lesson.jpg').write_bytes(b'J' * 3000)
stage_bad = TMP / 'stage_bad'
stage_bad.mkdir()
(stage_bad / 'lesson_en.mp3').write_bytes(b'x' * 3000)
(stage_bad / 'lesson.jpg').write_bytes(b'J' * 3000)
check(lesson_factory._verify_asset_folder(legacy_dir) and lesson_factory._verify_asset_folder(stage_new) and not lesson_factory._verify_asset_folder(stage_bad),
      '_verify_asset_folder: nhận bộ cũ (en+vi+jpg) hoặc bộ mới (main+jpg), từ chối bộ thiếu')
check(learner.staged_asset_kind(legacy_dir) == 'legacy' and learner.staged_asset_kind(stage_new) == 'main', 'staged_asset_kind phân biệt bộ cũ / bộ mới')

learner.clean_incomplete_shared_lessons()
ids = {r['id'] for r in learner.db().execute('SELECT id FROM shared_lessons').fetchall()}
check(int(pub['id']) in ids and 50 in ids and 51 not in ids, 'dọn bài thiếu asset: giữ bài mới (main+ảnh) và bài cũ (en+vi+ảnh), xóa bài thiếu audio')

timeline = {'audio_timeline_version': 2, 'transcribe_status': 'completed', 'alignment_status': 'ok', 'segments': [{'id': 'guide-intro', 'start_ms': 0, 'end_ms': 900}]}
check(learner.save_shared_lesson_timeline(int(pub['id']), timeline) is True
      and json.loads(learner.get_shared_lesson(int(pub['id']))['audio_timeline_json'])['alignment_status'] == 'ok',
      'save_shared_lesson_timeline ghi cột audio_timeline_json của bài một file')
check(learner.save_shared_lesson_timeline(50, timeline) is False and not learner.get_shared_lesson(50).get('audio_timeline_json'),
      'bài cũ (không có audio chung): không ghi timeline')
check(main.is_file() and main.read_bytes()[:4] == b'RIFF', 'lưu timeline không đụng file audio')

os.unlink(str(main.parent / 'lesson_main.wav'))
c = learner.db()
c.execute('UPDATE shared_lessons SET audio_main_path=NULL WHERE id=?', (int(pub['id']),))
c.commit()
c.close()
(main.parent / 'lesson_main.wav').write_bytes(b'R' * 3000)
res = learner.reconcile_factory_inventory_from_filesystem()
check(learner.get_shared_lesson(int(pub['id'])).get('audio_main_path', '').endswith('lesson_main.wav') and int(pub['id']) not in [m['id'] for m in res['missing_assets']],
      'đối chiếu thư mục: nhận lesson_main.wav là đủ audio, ghi lại audio_main_path')

shutil.rmtree(TMP, ignore_errors=True)
print(f'\n{sum(results)} passed, {len(results) - sum(results)} failed')
sys.exit(0 if all(results) else 1)
