#!/usr/bin/env python3
"""Test bộ chọn model Gemini tự động (bot/system/model_registry.py) + nối vào ai.py — không cần mạng/key thật.

    python3 tools/test_model_registry.py
"""
import json
import os
import re
import sys
import time
import types
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
BOT = APP / 'bot'
sys.path[:0] = [str(BOT), str(APP / 'pyshims')]
sys.modules.setdefault('appbridge', types.ModuleType('appbridge'))
for k in [k for k in os.environ if k.startswith('GEMINI_MODEL_PIN_')]:
    os.environ.pop(k)
os.chdir(BOT)
from system import config, model_registry as reg, ai  # noqa: E402

results = []


def check(ok, msg):
    results.append(bool(ok))
    print(('  ✓ ' if ok else '  ✗ ') + msg)


def M(mid, methods=('generateContent',), out=65536, thinking=None):
    d = {'name': 'models/' + mid, 'supportedGenerationMethods': list(methods), 'outputTokenLimit': out, 'inputTokenLimit': 1048576}
    if thinking is not None:
        d['thinking'] = thinking
    return d


CATALOG = [
    M('gemini-4-hydrogen', ('generateContent', 'countTokens'), 65536, True),
    M('gemini-4-argon', ('generateContent',), 32768, True),
    M('gemini-3.8-flash', ('generateContent', 'bidiGenerateContent'), 65536, True),
    M('gemini-3.6-flash', ('generateContent',)),
    M('gemini-3.5-flash-lite', ('generateContent',), 8192, False),
    M('gemini-3.1-flash-lite', ('generateContent',), 8192, False),
    M('gemini-3.5-flash', ('generateContent',)),                      # đã chuyển hướng sang 3.6
    M('gemini-3.9-flash-preview', ('generateContent',)),             # preview mới hơn
    M('gemini-3.8-flash-tts', ('generateContent',)),
    M('gemini-3.8-flash-lite-tts', ('generateContent',)),
    M('gemini-3.1-flash-tts-preview', ('generateContent',)),          # legacy tới 18/12/2026
    M('gemini-3.8-live', ('bidiGenerateContent',)),
    M('gemini-3.8-live-extended-thinking', ('bidiGenerateContent',)),
    M('gemini-3.5-transcribe', ('generateContent',)),
    M('gemini-3.5-transcribe-live', ('bidiGenerateContent',)),
    M('gemini-3.5-live-translate-preview', ('bidiGenerateContent',)),
    M('gemini-nano-banana-2.1', ('generateContent',)),
    M('gemini-embedding-2', ('embedContent', 'batchEmbedContents')),
    M('gemini-3.7-robotics-er', ('generateContent',)),
    M('gemini-3.8-no-method', ()),                                    # thiếu method → không thuộc loại nào
    M('imagen-5.0', ('predict',)),
]


class Resp:
    def __init__(self, status, body):
        self.status_code, self._b = status, body
        self.text = json.dumps(body)

    def json(self):
        return self._b


class Net:
    def __init__(self, catalog, search_answer=None, offline=False):
        self.catalog = {m['name'].split('/')[-1]: m for m in catalog}
        self.search_answer = search_answer
        self.offline = offline
        self.calls = []

    def get(self, url, params=None, headers=None, timeout=None):
        self.calls.append(('GET', url))
        if self.offline:
            raise ConnectionError('offline')
        if url.rstrip('/').endswith('/models'):
            items = list(self.catalog.values())
            tok = (params or {}).get('pageToken')
            if not tok:
                return Resp(200, {'models': items[:10], 'nextPageToken': 'p2'})
            return Resp(200, {'models': items[10:]})
        mid = url.rsplit('/', 1)[-1]
        if mid in self.catalog:
            return Resp(200, self.catalog[mid])
        if mid in getattr(self, 'hidden', {}):
            return Resp(200, self.hidden[mid])
        return Resp(404, {'error': {'code': 404, 'message': f'models/{mid} is not found'}})

    def post(self, url, headers=None, json=None, timeout=None):
        self.calls.append(('POST', url, (json or {}).get('model')))
        if self.offline:
            raise ConnectionError('offline')
        if url.endswith('/interactions'):
            if self.search_answer is None:
                return Resp(429, {'error': {'code': 429, 'message': 'quota'}})
            return Resp(200, {'steps': [{'type': 'model_output', 'content': [{'type': 'text', 'text': self.search_answer}]}]})
        return Resp(500, {})


SAVED = {}
reg.set_persistence(load=lambda: SAVED.get('state'), save=lambda st: SAVED.__setitem__('state', json.loads(json.dumps(st))))


def fresh(net):
    reg.reset_state()
    reg._requests = lambda: net
    return net


KEYS = ['AIzaFAKEKEY_ONE_123456789', 'AIzaFAKEKEY_TWO_123456789']

# ------------------------------------------------------------ phân loại
by = {m['name'].split('/')[-1]: reg.classify(m) for m in CATALOG}
check(by['gemini-4-hydrogen'] == {'text'}, f'phân loại: gemini-4-hydrogen → text ({by["gemini-4-hydrogen"]})')
check(by['gemini-3.8-flash-tts'] == {'tts'}, 'phân loại: *-tts → tts (không lọt vào text)')
check(by['gemini-3.8-live'] == {'live'}, 'phân loại: bidiGenerateContent → live')
check(by['gemini-3.5-transcribe'] == {'transcribe'} and by['gemini-3.5-transcribe-live'] == {'transcribe_live'}, 'phân loại: transcribe / transcribe_live')
check(by['gemini-3.5-live-translate-preview'] == {'live_translate'}, 'phân loại: live translate')
check(by['gemini-nano-banana-2.1'] == {'image'}, 'phân loại: ảnh')
check(by['gemini-embedding-2'] == {'embedding'}, 'phân loại: embedding (embedContent)')
check(by['gemini-3.7-robotics-er'] == set(), 'phân loại: robotics bị loại khỏi text')
check(by['gemini-3.8-no-method'] == set() and by['imagen-5.0'] == set(), 'phân loại: thiếu method / không phải gemini-* → không thuộc loại nào')
check('text' in by['gemini-3.8-flash'] and 'live' in by['gemini-3.8-flash'], 'phân loại: model text có bidi cũng được tính cho live (theo API)')

# ------------------------------------------------------------ xếp hạng
r = reg.rank(['gemini-3.8-flash', 'gemini-4-argon', 'gemini-3.6-flash', 'gemini-4-hydrogen', 'gemini-4-carbon', 'gemini-3.8-flash-preview'])
check(r[:2] == ['gemini-4-hydrogen', 'gemini-4-argon'], f'xếp hạng: thế hệ 4 trước, hydrogen > argon theo family_rank → {r}')
check(r.index('gemini-4-carbon') == 2, 'xếp hạng: họ lạ cùng thế hệ (carbon) sau họ đã biết, nhưng trước thế hệ 3')
check(r.index('gemini-3.8-flash') < r.index('gemini-3.8-flash-preview') < r.index('gemini-3.6-flash'), 'xếp hạng: ổn định > preview, 3.8 > 3.6')
check(reg.version_key('gemini-4-hydrogen')[:2] == (4, 0), 'gemini-4-hydrogen được hiểu là major 4')

# ------------------------------------------------------------ offline → seed
net = fresh(Net(CATALOG, offline=True))
reg.refresh(KEYS)
check(reg.summary()['source'] == 'seed', 'offline lần đầu: nguồn = danh sách dự phòng models.json')
check(reg.pick('text', 'newest')[0] == 'gemini-4-hydrogen', f'offline: text newest từ seeds → {reg.pick("text", "newest")[:3]}')
check(reg.pick('text', 'lite', today='2026-12-05')[0] == 'gemini-3.5-flash-lite', 'offline: text lite từ seeds → lite mới nhất')
check(all(c[0] == 'GET' for c in net.calls), 'offline: không gửi request nào ngoài ListModels')

# ------------------------------------------------------------ catalog thật (giả lập) + Search
net = fresh(Net(CATALOG, search_answer=json.dumps({'text': ['gemini-4-hydrogen', 'gemini-9-fabricated'], 'tts': ['gemini-3.8-flash-tts'],
                                                  'live': ['gemini-3.8-live']})))
reg.refresh(KEYS, now=1_000_000)
gets = [c for c in net.calls if c[0] == 'GET']
posts = [c for c in net.calls if c[0] == 'POST']
check(reg.summary()['source'] == 'network', 'ListModels thành công: nguồn = network')
check(len(posts) == 1 and posts[0][1].endswith('/interactions'), f'Search: đúng 1 request văn bản cho TẤT CẢ loại ({len(posts)})')
check(posts[0][2] == 'gemini-3.5-flash-lite', f'Search dùng model text rẻ nhất (lite) → {posts[0][2]}')
check(not any('tts' in str(c[2] or '') or ':generateContent' in c[1] for c in posts), 'dò model KHÔNG gọi TTS / generateContent')
check('gemini-9-fabricated' not in reg.pick('text', 'newest'), 'Search trả ID bịa → bị loại vì models.get 404')
check(any(c[1].endswith('/gemini-9-fabricated') for c in gets), 'ID Search chưa có trong catalog được models.get kiểm tra')
check(len([c for c in gets if c[1].endswith('/models')]) == 4, 'ListModels phân trang cho từng key (2 key × 2 trang)')
text_new = reg.pick('text', 'newest', today='2026-12-05')
check(text_new[:3] == ['gemini-4-hydrogen', 'gemini-4-argon', 'gemini-3.9-flash-preview'], f'text newest: mới nhất trước → {text_new[:4]}')
check('gemini-3.5-flash' not in text_new, 'model đã chuyển hướng (3.5-flash → 3.6-flash) bị bỏ')
check('gemini-3.7-robotics-er' not in text_new and 'gemini-3.8-flash-tts' not in text_new, 'text không lẫn robotics/tts')
lite = reg.pick('text', 'lite', today='2026-12-05')
check(lite[:2] == ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'] and lite[2] == 'gemini-4-hydrogen',
      f'lite: lite cũ hơn đứng trước model không-lite mới hơn, hết lite mới tới newest → {lite[:4]}')
tts_before = reg.pick('tts', 'newest', today='2026-12-17')
tts_after = reg.pick('tts', 'newest', today='2026-12-18')
check('gemini-3.1-flash-tts-preview' in tts_before and 'gemini-3.1-flash-tts-preview' not in tts_after, 'TTS cũ: còn tới 17/12, từ 18/12/2026 không còn được chọn')
check(reg.pick('tts', 'lite', today='2026-12-18')[0] == 'gemini-3.8-flash-lite-tts', 'TTS câu ngắn (lite) → gemini-3.8-flash-lite-tts')
check(reg.pick('live', 'newest')[0] in ('gemini-3.8-live', 'gemini-3.8-live-extended-thinking', 'gemini-3.8-flash'), f'live → {reg.pick("live")[:3]}')
check(reg.pick('transcribe')[0] == 'gemini-3.5-transcribe' and reg.pick('live_translate')[0] == 'gemini-3.5-live-translate-preview', 'transcribe / live_translate có model')
check(reg.classify(M('gemini-4-live-translate', ('bidiGenerateContent',))) == {'live_translate'}
      and reg.rank(['gemini-3.5-live-translate-preview', 'gemini-4-live-translate'])[0] == 'gemini-4-live-translate',
      'live_translate: gemini-4-live-translate (Stable) xếp trước 3.5 preview')
check(reg.load_config()['seeds']['live_translate'][0] == 'gemini-4-live-translate', 'seeds live_translate: Gemini 4 Live Translate đứng đầu (dự phòng offline)')
check(reg.output_limit('gemini-3.5-flash-lite') == 8192 and reg.supports_thinking('gemini-4-hydrogen') is True, 'lưu khả năng model: outputTokenLimit, thinking')

# ------------------------------------------------------------ Search ≤ 1 lần / 24 giờ
n0 = len([c for c in net.calls if c[0] == 'POST'])
reg.refresh(KEYS, force=True, now=1_000_000 + 3600)
reg.refresh(KEYS, force=True, now=1_000_000 + 12 * 3600)
n1 = len([c for c in net.calls if c[0] == 'POST'])
check(n1 == n0, f'Search không chạy lại trong 24 giờ (dù làm mới bắt buộc 2 lần) → {n1 - n0} request')
reg.refresh(KEYS, force=True, now=1_000_000 + 24 * 3600 + 1)
check(len([c for c in net.calls if c[0] == 'POST']) == n1 + 1, 'Search chạy lại sau 24 giờ')
net.search_answer = None   # hết quota
before = len([c for c in net.calls if c[0] == 'POST'])
reg.refresh(KEYS, force=True, now=1_000_000 + 48 * 3600 + 2)
reg.refresh(KEYS, force=True, now=1_000_000 + 48 * 3600 + 60)
check(len([c for c in net.calls if c[0] == 'POST']) == before + 1, 'Search lỗi/hết quota → bỏ qua, không thử lại')

# ------------------------------------------------------------ cache 12 giờ
calls = len(net.calls)
reg.refresh(KEYS, now=1_000_000 + 48 * 3600 + 120)
check(len(net.calls) == calls, 'trong TTL 12 giờ: refresh không gửi request (dùng cache)')

# ------------------------------------------------------------ model biến mất / 404 / thử việc
net.catalog.pop('gemini-4-hydrogen')
reg.refresh(KEYS, force=True, now=1_000_000 + 49 * 3600)
check('gemini-4-hydrogen' not in reg.pick('text', 'newest'), 'model biến mất khỏi catalog → không được chọn')
check(any(s['from'] == 'gemini-4-hydrogen' for s in reg.summary()['switches']), 'ghi nhận app đã tự chuyển model (hiện ở Cá nhân)')
reg.report('gemini-4-argon', False, 404, 'models/gemini-4-argon is not found')
check(reg.pick('text', 'newest')[0] != 'gemini-4-argon', '404 lúc gọi → đánh dấu không khả dụng, tự lùi model kế')
reg.report('gemini-3.9-flash-preview', False, 400, 'Invalid argument')
check(reg.pick('text', 'newest')[-1] == 'gemini-3.9-flash-preview', 'model mới lỗi 400 lần đầu (thử việc) → xuống cuối danh sách')
reg.refresh(KEYS, force=True, now=1_000_000 + 50 * 3600)
check(reg.pick('text', 'newest')[0] == 'gemini-3.9-flash-preview', 'thử việc chỉ tới lần làm mới sau')

# ------------------------------------------------------------ cache SQLite giả: offline → cache
saved = SAVED.get('state')
reg.reset_state()
reg._requests = lambda: Net([], offline=True)
check(reg.load_cache() and reg.summary()['source'] == 'cache', 'mở lại app: nạp ngay bản cache (không chặn boot)')
reg.refresh(KEYS, now=1_000_000 + 80 * 3600)
check(reg.summary()['source'] == 'cache' and reg.pick('text', 'newest')[0] == 'gemini-4-argon' and 'gemini-4-hydrogen' not in reg.pick('text', 'newest'),
      'offline sau khi có cache → dùng cache (model đã biến mất vẫn không được chọn)')

# ------------------------------------------------------------ ghim / biến môi trường
os.environ['GEMINI_MODEL_PIN_TEXT'] = 'gemini-3.6-flash'
check(reg.pick('text', 'lite')[0] == 'gemini-3.6-flash', 'GEMINI_MODEL_PIN_TEXT ghim cứng model khi gỡ lỗi')
os.environ.pop('GEMINI_MODEL_PIN_TEXT')
os.environ['GEMINI_TEXT_MODELS'] = 'gemini-0.1-fake,gemini-3.6-flash'
check('gemini-0.1-fake' not in reg.pick('text', 'newest'), 'GEMINI_TEXT_MODELS chỉ là gợi ý: ID không được Models API xác nhận bị bỏ')
os.environ.pop('GEMINI_TEXT_MODELS')

# ------------------------------------------------------------ ai.py: lùi model khi 404, 400 thinkingConfig gửi lại 1 lần
net = fresh(Net(CATALOG, search_answer='{}'))
reg.refresh(KEYS, now=2_000_000)
config.GEMINI_KEYS[:] = ['AIzaFAKEKEY_ONE_123456789']
config.GEMINI_THINKING_LEVEL = 'low'
sent = []


def fake_post(url, headers=None, json=None, timeout=None):
    model = url.split('/models/')[1].split(':')[0]
    sent.append((model, __import__('json').loads(__import__('json').dumps(json))))
    if model == 'gemini-3.5-flash-lite':
        return Resp(404, {'error': {'code': 404, 'message': f'models/{model} is not found'}})
    if model == 'gemini-3.1-flash-lite':
        return Resp(200, {'candidates': [{'content': {'parts': [{'text': 'OK lite'}]}, 'finishReason': 'STOP'}]})
    if 'thinkingConfig' in (json.get('generationConfig') or {}):
        return Resp(400, {'error': {'code': 400, 'message': 'Unknown name "thinkingConfig": Cannot find field.'}})
    return Resp(200, {'candidates': [{'content': {'parts': [{'text': 'OK ' + model}]}, 'finishReason': 'STOP'}]})


ai.requests.post = fake_post
out = ai.generate('hello')
check(out == 'OK lite' and [s[0] for s in sent] == ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'],
      f'ai.generate (hồ sơ lite mặc định): 404 → lùi model kế ngay trong yêu cầu → {[s[0] for s in sent]}')
check(reg.is_unavailable('gemini-3.5-flash-lite'), 'ai.py báo 404 về registry → model bị đánh dấu không khả dụng')
sent.clear()
out = ai.generate('hello', profile='newest')
check(out == 'OK gemini-4-hydrogen' and len(sent) == 2 and 'thinkingConfig' in sent[0][1]['generationConfig']
      and 'thinkingConfig' not in sent[1][1]['generationConfig'], '400 thinkingConfig → gửi lại đúng 1 lần không có trường đó')
sent.clear()
ai.generate('hello again', profile='newest')
check(len(sent) == 1 and 'thinkingConfig' not in sent[0][1]['generationConfig'], 'ghi nhớ theo model: lần sau không gửi thinkingConfig')
p = ai.build_payload('x', 'gemini-3.1-flash-lite', json_mode=True)
check(p['generationConfig']['maxOutputTokens'] == 8192 and 'thinkingConfig' not in p['generationConfig'],
      'kẹp maxOutputTokens ≤ outputTokenLimit; không gửi thinkingConfig cho model khai báo không hỗ trợ')
config.GEMINI_THINKING_LEVEL = ''

# ------------------------------------------------------------ apply_to_config
reg.apply_to_config(config)
check(config.GEMINI_TEXT_MODELS[0] == reg.pick('text')[0] and config.GEMINI_TRANSCRIBE_MODEL == 'gemini-3.5-transcribe',
      'apply_to_config: danh sách cấu hình cũ dùng chung lựa chọn của registry')

# ------------------------------------------------------------ www/ sau build: tên model chỉ còn ở fallback có kiểm soát
WWW = APP / 'www'
if (WWW / 'index.html').exists():
    allowed = {'models.json', 'webapp/vip.html', 'webapp/vip_lesson_core.js', 'webapp/live_translator.js', 'webapp/live_interpreter.js', 'webapp/exam_core.js'}  # exam_core.js: dự phòng ngoài app như vip.html (07/12/2026)
    found = set()
    for f in WWW.rglob('*'):
        if f.is_file() and f.suffix in ('.js', '.html', '.json') and 'vendor' not in f.parts:
            if re.search(r'gemini-\d', f.read_text(encoding='utf-8', errors='ignore')):
                found.add(f.relative_to(WWW).as_posix())
    check(found <= allowed, f'www/: tên model Gemini chỉ còn ở fallback có kiểm soát + models.json → {sorted(found)}')
else:
    print('  (bỏ qua kiểm tra www/: chưa build)')

print(f'\n{sum(results)}/{len(results)} kiểm tra đạt')
sys.exit(0 if all(results) else 1)
