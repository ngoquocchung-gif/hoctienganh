# Nâng cấp Phiên dịch Live — 06/12/2026

Giải nén đè vào thư mục gốc dự án (giữ nguyên cấu trúc). Gói chỉ gồm file đã sửa + file mới.

## File mới
- `tools/test_live_interpreter.mjs` — test model + chống vọng (đã thêm vào `npm test`).

## File đã sửa
- `bot/webapp/live_interpreter.js` — model Gemini 4 Live Translate + tự lùi model khi 404; chống vọng: `echoCancellation:'all'`, chế độ nghe Tự động/Loa ngoài/Tai nghe (tự nhận tai nghe), chặn micro thích ứng theo độ trễ loa + đuôi mềm, `skipPlayback()`.
- `bot/webapp/translator.html` — thiết kế lại toàn bộ giao diện (3 vùng: thiết lập · hội thoại bong bóng · thanh điều khiển một nút micro).
- `bot/models.json`, `bot/system/model_registry.py`, `bot/system/config.py`, `bot/env.example` — `gemini-4-live-translate` đứng đầu, 3.5 preview làm dự phòng.
- `tools/test_model_registry.py` — thêm 2 kiểm tra cho Gemini 4 Live Translate.
- `tools/test_all.sh` — chạy thêm `test_live_interpreter.mjs`.
- `context/APP_CODE_MAP.md`, `context/AI_CONTEXT_CORE.md` — cập nhật bản đồ (Mục 5.3, 7.12, 9 / 4.6d, 8).

## Kiểm tra sau khi chép
```
npm test
python3 tools/build.py bot && npx cap sync android
```
Cần thử thật trên điện thoại: nói qua loa ngoài (không đeo tai nghe) ở chế độ Tự động, rồi cắm/kết nối tai nghe.
