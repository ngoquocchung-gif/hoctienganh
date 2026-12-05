"""Chạy "kế hoạch thử" viết dạng generator (thêm 05/12/2026, nâng cấp GĐ5).

Logic chọn/lùi model–key (ai.py, tts.py) viết MỘT lần dưới dạng generator: mỗi lần `yield` một bộ tham số cần thử
(ví dụ (model, key)), nhận lại ('ok', kết quả) hoặc ('err', exception), cuối cùng `return` kết quả hoặc `raise`.
- drive_sync: bản đồng bộ (requests) — bot trên VPS và đường gọi đồng bộ trong app.
- drive_async: bản async (app Android gọi Gemini bằng pyfetch, không chặn worker).
Hai bản cùng một logic nên kết quả và chuỗi lỗi giống nhau.
"""


def drive_sync(plan, call):
    try:
        item = next(plan)
        while True:
            try:
                res = ('ok', call(*item))
            except Exception as exc:
                res = ('err', exc)
            item = plan.send(res)
    except StopIteration as stop:
        return stop.value


async def drive_async(plan, acall):
    try:
        item = next(plan)
        while True:
            try:
                res = ('ok', await acall(*item))
            except Exception as exc:
                res = ('err', exc)
            item = plan.send(res)
    except StopIteration as stop:
        return stop.value
