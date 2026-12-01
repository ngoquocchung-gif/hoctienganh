#!/usr/bin/env python3
"""Kiểm tra thứ tự dùng model Gemini trong app (không cần mạng, chạy bằng Python thường):
- bỏ tên model văn bản Google đã chuyển hướng (gemini-3.5-flash → 3.6, gemini-3.7-flash → 3.8)
- giọng đọc: luôn thử model 3.8 trước, model cũ chỉ dự phòng tới ngày Google tắt, sau đó bỏ hẳn
- tts.synthesize thật của bot (mạng giả lập) đi đúng thứ tự trên

    python3 tools/test_models.py
"""
import os, sys, types, json, importlib
from pathlib import Path

APP = Path(__file__).resolve().parent.parent
BOT = APP / 'bot'
sys.path[:0] = [str(BOT), str(APP / 'pyshims')]
sys.modules['appbridge'] = types.ModuleType('appbridge')
os.environ.setdefault('BOT_TOKEN_0', '1:test')
import app_runtime as rt  # noqa: E402

results = []


def check(ok, msg):
    results.append(bool(ok))
    print(('✅' if ok else '❌'), msg)


# --- danh sách văn bản
text = ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.7-flash', 'gemini-3.8-flash',
        'gemini-3.6-flash', 'gemini-flash-lite-latest', 'gemini-flash-latest']
tuned = rt.tune_text_models(text)
check(tuned == ['gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-3.6-flash',
                'gemini-flash-lite-latest', 'gemini-flash-latest'], f'Model văn bản: bỏ 3.5-flash/3.7-flash bị chuyển hướng → {tuned}')
check(rt.tune_text_models(['gemini-3.7-flash']) == ['gemini-3.7-flash'], 'Giữ 3.7-flash nếu danh sách không có 3.8-flash')

# --- danh sách giọng đọc
tts_list = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts']
before = rt.tune_tts_models(tts_list, today='2026-12-01')
after = rt.tune_tts_models(tts_list, today='2026-12-18')
check(before[:2] == ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'] and set(before[2:]) == set(tts_list[2:]), f'TTS trước 18/12: 3.8 trước, model cũ cuối → {before}')
check(after == ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'], f'TTS từ 18/12: bỏ model cũ → {after}')
check(rt.tune_tts_models(['gemini-2.5-flash-preview-tts'], today='2026-12-20') == ['gemini-2.5-flash-preview-tts'], 'Chỉ còn model cũ thì vẫn giữ (không để danh sách rỗng)')

# --- tts.synthesize thật của bot với mạng giả lập
os.chdir(BOT)
from system import config, tts  # noqa: E402
config.GEMINI_KEYS[:] = ['AIzaFAKEKEY_ONE_123456789', 'AIzaFAKEKEY_TWO_123456789']
config.GEMINI_TTS_MODELS[:] = list(tts_list)
calls = []
mode = {'fail_modern': False}


class FakeResp:
    def __init__(self, status, body):
        self.status_code, self._b = status, body
        self.text = json.dumps(body)

    def json(self):
        return self._b


def fake_post(url, headers=None, json=None, timeout=None):
    model = json['model']
    calls.append(model)
    if mode['fail_modern'] and '3.8' in model:
        return FakeResp(429, {'error': {'code': 429, 'status': 'RESOURCE_EXHAUSTED'}})
    import base64
    return FakeResp(200, {'output_audio': {'data': base64.b64encode(b'RIFF' + b'\0' * 100).decode()}})


tts.requests = types.SimpleNamespace(post=fake_post)
rt._tune_gemini_models()
firsts = set()
for _ in range(40):
    calls.clear()
    tts.synthesize('Hello there, how are you today?')
    firsts.add(calls[0])
check(firsts <= {'gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'} and len(firsts) == 2,
      f'tts.synthesize (40 lần): lần gọi đầu luôn là model 3.8, vẫn chia đều 2 model → {sorted(firsts)}')
calls.clear()
tts.synthesize_vietnamese('Xin chào bạn')
check(calls and '3.8' in calls[0], f'synthesize_vietnamese cũng đi qua thứ tự mới → {calls[:1]}')
check(config.GEMINI_TTS_MODELS == rt.tune_tts_models(tts_list), 'Danh sách model được trả lại nguyên vẹn sau mỗi lần đọc')

mode['fail_modern'] = True
calls.clear()
real_today = rt._today
rt._today = lambda: '2026-12-01'
tts.synthesize('Fallback please')
modern_calls = [c for c in calls if '3.8' in c]
check(len(modern_calls) == 4 and '3.8' not in calls[-1] and calls.index(calls[-1]) == 4,
      f'Trước 18/12, 3.8 hết lượt: thử đủ 2 model × 2 key rồi mới sang model cũ → {calls}')
rt._today = lambda: '2026-12-19'
calls.clear()
try:
    tts.synthesize('After shutdown')
    ok = False
except tts.TTSExhaustedError:
    ok = True
check(ok and all('3.8' in c for c in calls), f'Từ 19/12: không gọi model cũ nữa (đã bị tắt) → {calls}')
rt._today = real_today

print(f'\n{sum(results)}/{len(results)} kiểm tra đạt')
sys.exit(0 if all(results) else 1)
