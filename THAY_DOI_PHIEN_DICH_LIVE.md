# Phiên dịch Live — 06/12/2026 (bản 2: sửa chậm và đứt quãng)

Giải nén đè vào thư mục gốc dự án (giữ nguyên cấu trúc). Gói chỉ gồm file đã sửa + file mới so với bản gốc,
đã gồm luôn bản nâng cấp trước (model Gemini 4, chống vọng, giao diện mới), nên không cần chép gói cũ.

## Nguyên nhân chậm / đứt quãng đã tìm thấy và sửa
1. Micro bị chặn ngay khi máy bắt đầu đọc bản dịch. Live Translate dịch song song nên lúc đó người nói thường
   chưa nói xong → phần sau của câu bị cắt, bản dịch đứt đoạn. Nay: đang nói dở thì micro nghe tiếp; chỉ khi không
   ai nói micro mới nghỉ, và nói chen rõ ràng là micro mở lại ngay (giữ lại ~0,4 s đầu câu để không mất chữ).
2. Chặn im lặng (chỉ gửi khi có tiếng nói) làm Gemini thiếu đoạn im lặng sau câu để chốt bản dịch → phần cuối câu ra
   chậm hoặc đợi tới câu sau. Nay gửi liên tục (lúc micro nghỉ gửi im lặng). Có tùy chọn "Tiết kiệm quota" nếu cần.
3. Đuôi chống vọng tới 1,6 s và giữ chờ bản dịch 1,5 s mỗi khi có câu của phiên kia. Nay đuôi 0,3 s + độ trễ loa;
   giữ chờ 0,7 s và chỉ khi có đường vọng thật (loa ngoài, câu kia đang đọc).
4. Câu của người thứ hai phải đợi Gemini đóng câu trước (tới 1,6 s) mới được đọc. Nay chỉ đợi 0,45 s sau âm thanh cuối.
5. Câu thật mới đến (chưa có chữ) có thể bị xóa nhầm là tiếng vọng khi đang có câu khác. Nay chỉ xóa khi có bằng chứng rõ.
6. Bộ đệm phát 160 ms quá mỏng với mạng di động → giật. Nay 200 ms, tự nới theo độ trễ mạng thực tế (tối đa 700 ms),
   sang câu mới thì thu dần lại.
7. Lúc đang kết nối/thức dậy không dồn mấy giây im lặng gửi lên nữa (chỉ giữ ≤ 0,5 s trước tiếng nói).

## File mới
- `tools/test_live_interpreter.mjs` — 58 kiểm tra (model, chống vọng, độ trễ, tích hợp WebSocket giả), đã thêm vào `npm test`.

## File đã sửa
- `bot/webapp/live_interpreter.js` — các sửa ở trên + model Gemini 4 Live Translate tự lùi khi 404, khử vọng hệ thống,
  chế độ nghe Tự động/Loa ngoài/Tai nghe, nút Bỏ qua.
- `bot/webapp/translator.html` — giao diện mới; thêm tùy chọn "Tiết kiệm quota" (mặc định tắt), trạng thái
  "Đang đọc · micro nghỉ" chỉ hiện khi micro thật sự nghỉ, thống kê chống vọng/bộ đệm mới.
- `bot/system/config.py`, `bot/env.example` — `LIVE_INTERPRETER_SILENCE_GATE` mặc định `false`; model `gemini-4-live-translate`.
- `bot/models.json`, `bot/system/model_registry.py` — `gemini-4-live-translate` đứng đầu, 3.5 preview dự phòng.
- `tools/test_model_registry.py`, `tools/test_all.sh` — kiểm tra thêm.
- `context/APP_CODE_MAP.md`, `context/AI_CONTEXT_CORE.md` — cập nhật (Mục 5.3, 7.12, 9 / 4.6d).

## Kiểm tra sau khi chép
```
npm test
python3 tools/build.py bot && npx cap sync android
```
Nếu `.env` của bạn có `LIVE_INTERPRETER_SILENCE_GATE=true` thì không sao: tùy chọn trong app (Tiết kiệm quota, mặc định tắt) được ưu tiên.
Thử thật trên điện thoại: dùng loa ngoài, nói một câu dài liên tục (bản dịch bắt đầu đọc khi bạn chưa nói xong), rồi thử nói chen khi máy đang đọc.
Nếu còn chậm, mở ⋯ → Nhật ký kỹ thuật và gửi cho tôi.
