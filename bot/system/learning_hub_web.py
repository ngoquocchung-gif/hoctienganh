"""API /api/learning/* của Learning Hub (AI Learning Brain, 07/12/2026).

• Dùng cho mọi người học (KHÔNG qua billing.is_vip / route VIP). Người học = config.LOCAL_USER_ID (live_webapp._current_user),
  client không chọn được chat_id.
• Đăng ký từ live_webapp.add_routes(app) → app_runtime._build_routes() (chỉ lấy /api/*), giống vocab6000_web.
• Lỗi dữ liệu → 400 {ok:false, error, message, field}; lỗi nội bộ → 500 có thông báo tiếng Việt, không lộ payload.
• Lời giải thích AI cho kế hoạch là TÙY CHỌN (người dùng bấm), lỗi/thiếu key/hết quota → câu xác định, không đổi kế hoạch.
"""
import asyncio
import re

from aiohttp import web

from system import config, learning_hub as hub
from system.live_webapp import _current_user, _json_body

_NO_CACHE = {'Cache-Control': 'no-store, no-cache, must-revalidate, max-age=0', 'Pragma': 'no-cache', 'Expires': '0'}
_MAX_EVENT_BODY = 16 * 1024
_MAX_STATE_BODY = 96 * 1024


def _uid(request):
    return int(_current_user(request)['id'])


def _ok(data, status=200):
    return web.json_response(data, status=status, headers=_NO_CACHE)


def _bad(exc):
    return web.json_response(exc.as_dict(), status=400, headers=_NO_CACHE)


def _fail(tag, message):
    config.logger.exception('[LearningHub] %s error', tag)   # không log payload (có thể chứa nội dung học)
    return web.json_response({'ok': False, 'error': 'internal', 'message': message}, status=500, headers=_NO_CACHE)


def _int_q(request, name, default, lo, hi):
    try:
        return max(lo, min(hi, int(request.query.get(name, default))))
    except (TypeError, ValueError):
        return default


async def _guard(tag, message, fn):
    try:
        return await fn()
    except hub.LearningHubError as exc:
        return _bad(exc)
    except web.HTTPException as exc:
        return web.json_response({'ok': False, 'error': 'bad_request', 'message': exc.text or 'Yêu cầu không hợp lệ.'}, status=exc.status)
    except Exception:
        return _fail(tag, message)


async def activity_api(request):
    async def run():
        data = await _json_body(request, _MAX_EVENT_BODY)
        return _ok(await asyncio.to_thread(hub.record_activity, _uid(request), data))
    return await _guard('activity', 'Chưa ghi được hoạt động học. App sẽ thử lại sau.', run)


async def state_api(request):
    async def run():
        data = await _json_body(request, _MAX_STATE_BODY)
        return _ok(await asyncio.to_thread(hub.save_module_state, _uid(request), data.get('module'), data))
    return await _guard('state', 'Chưa đồng bộ được tiến độ.', run)


async def overview_api(request):
    async def run():
        return _ok(await asyncio.to_thread(hub.get_overview, _uid(request), _int_q(request, 'days', 7, 1, 90)))
    return await _guard('overview', 'Chưa đọc được tổng quan học tập.', run)


async def review_api(request):
    async def run():
        return _ok(await asyncio.to_thread(hub.get_review_queue, _uid(request), _int_q(request, 'limit', 50, 1, 200)))
    return await _guard('review', 'Chưa đọc được danh sách ôn tập.', run)


async def report_api(request):
    async def run():
        return _ok(await asyncio.to_thread(hub.get_report, _uid(request), _int_q(request, 'days', 7, 7, 30)))
    return await _guard('report', 'Chưa tạo được báo cáo.', run)


async def plan_get_api(request):
    async def run():
        return _ok(await asyncio.to_thread(hub.get_daily_plan, _uid(request)))
    return await _guard('plan', 'Chưa đọc được kế hoạch hôm nay.', run)


async def plan_post_api(request):
    async def run():
        data = await _json_body(request)
        action = str(data.get('action') or 'ensure')
        if action not in ('ensure', 'rebuild'):
            raise hub.LearningHubError('invalid_action', 'action phải là ensure hoặc rebuild', 'action')
        minutes = data.get('daily_minutes')
        out = await asyncio.to_thread(hub.build_daily_plan, _uid(request), None, minutes, action == 'rebuild')
        return _ok(out)
    return await _guard('plan', 'Chưa lập được kế hoạch hôm nay.', run)


async def task_api(request):
    async def run():
        data = await _json_body(request)
        return _ok(await asyncio.to_thread(hub.update_task_status, _uid(request), data.get('task_id'), data.get('status'),
                                           str(data.get('completed_event_id') or '')))
    return await _guard('task', 'Chưa cập nhật được hoạt động.', run)


async def settings_api(request):
    async def run():
        uid = _uid(request)
        if request.method == 'POST':
            data = await _json_body(request)
            return _ok({'ok': True, 'settings': await asyncio.to_thread(hub.set_plan_settings, uid, data)})
        return _ok({'ok': True, 'settings': await asyncio.to_thread(hub.get_plan_settings, uid)})
    return await _guard('settings', 'Chưa lưu được cài đặt kế hoạch.', run)


# ------------------------------------------------------------------ lời giải thích AI (tùy chọn)
_CEFR_RX = re.compile(r'\b(A1|A2|B1|B2|C1|C2)\b')
_NUM_RX = re.compile(r'\d+')


def _fallback_explain(plan):
    p = plan.get('plan') or {}
    tasks = [t for t in plan.get('tasks') or [] if t['status'] in ('pending', 'in_progress')]
    if not p:
        return 'Chưa có kế hoạch hôm nay.'
    if not tasks:
        return 'Bạn đã xong kế hoạch hôm nay. Nghỉ ngơi hợp lý cũng là một phần của việc học!'
    first = tasks[0]
    return (p.get('summary') or '') + f" Bắt đầu với “{first['title']}” – việc nhỏ làm trước giúp giữ nhịp học mỗi ngày."


def _valid_ai_text(text, allowed_text):
    """Không để AI tự đặt điểm/CEFR/con số mới: mọi mã CEFR và con số phải có sẵn trong dữ liệu đưa vào."""
    t = re.sub(r'\s+', ' ', str(text or '')).strip().strip('"')
    if not (20 <= len(t) <= 600):
        return None
    allowed_lv = set(_CEFR_RX.findall(allowed_text))
    allowed_num = set(_NUM_RX.findall(allowed_text))
    if any(lv not in allowed_lv for lv in _CEFR_RX.findall(t)) or any(n not in allowed_num for n in _NUM_RX.findall(t)):
        return None
    return t


async def explain_api(request):
    async def run():
        uid = _uid(request)
        plan = await asyncio.to_thread(hub.get_daily_plan, uid)
        fallback = _fallback_explain(plan)
        if not plan.get('plan'):
            return _ok({'ok': True, 'source': 'template', 'text': fallback})
        student = await asyncio.to_thread(hub._student, uid)
        lines = [f"- {t['title']} ({t['estimated_minutes']} phút; lý do: {t['target'].get('why', '')})"
                 for t in plan['tasks'] if t['status'] in ('pending', 'in_progress')][:5]
        facts = (f"Trình độ người học tự chọn: {student.get('level') or 'A1'}; mục tiêu: {student.get('goal') or 'chưa đặt'}.\n"
                 f"Kế hoạch hôm nay ({plan['plan']['daily_minutes']} phút):\n" + '\n'.join(lines))
        prompt = ('Bạn là trợ lý học tiếng Anh cho người Việt. Dựa DUY NHẤT vào dữ liệu dưới đây, viết 2–3 câu tiếng Việt '
                  'giải thích ngắn gọn vì sao kế hoạch này hợp lý và một lời động viên. KHÔNG thêm hoạt động mới, KHÔNG nêu điểm số, '
                  'KHÔNG đánh giá trình độ, KHÔNG dùng con số hay mã trình độ không có trong dữ liệu. Chỉ trả về đoạn văn.\n\n' + facts)
        try:
            from system import ai
            raw = await asyncio.to_thread(ai.generate, prompt, 30, profile='lite', max_output_tokens=300)
            text = _valid_ai_text(raw, facts)
        except Exception as exc:
            config.logger.info('[LearningHub] explain fallback: %s', type(exc).__name__)
            text = None
        if not text:
            return _ok({'ok': True, 'source': 'template', 'text': fallback})
        return _ok({'ok': True, 'source': 'ai', 'text': text})
    return await _guard('explain', 'Chưa tạo được lời giải thích.', run)


def add_routes(app):
    app.router.add_post('/api/learning/activity', activity_api)
    app.router.add_post('/api/learning/state', state_api)
    app.router.add_get('/api/learning/overview', overview_api)
    app.router.add_get('/api/learning/review', review_api)
    app.router.add_get('/api/learning/report', report_api)
    app.router.add_get('/api/learning/plan', plan_get_api)
    app.router.add_post('/api/learning/plan', plan_post_api)
    app.router.add_post('/api/learning/plan/task', task_api)
    app.router.add_post('/api/learning/plan/explain', explain_api)
    app.router.add_get('/api/learning/settings', settings_api)
    app.router.add_post('/api/learning/settings', settings_api)
