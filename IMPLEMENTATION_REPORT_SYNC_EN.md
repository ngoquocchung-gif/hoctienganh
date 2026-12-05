# IMPLEMENTATION_REPORT_SYNC_EN.md
Sửa lỗi đồng bộ: chỉ căn được mốc thời gian tiếng Việt, câu tiếng Anh "chưa đồng bộ"
Ngày: 2026-12-05 · Tiếp nối `IMPLEMENTATION_REPORT_SINGLE_AUDIO.md`

## 1. Triệu chứng và nguyên nhân

Ảnh chụp từ máy thật: “Đã đồng bộ 10/34 đoạn”. Mọi bong bóng tiếng Anh đều hiện “chưa đồng bộ”, còn đoạn hướng dẫn và lời dẫn cảnh (tiếng Việt) thì phát được.

Dựng lại đúng bài này (34 đoạn = 11 tiếng Việt + 23 tiếng Anh) rồi giả lập các kiểu transcript:

| Transcript trả về cho phần tiếng Anh | Bản cũ |
|---|---|
| Đúng chữ tiếng Anh | 34/34 |
| Dịch sang tiếng Việt / không có từ tiếng Anh | **11/34, 0 câu tiếng Anh**, khớp với triệu chứng |

Nguyên nhân gồm hai lớp:

1. **Transcribe:** request để trống `language_codes`. Model nhận diện ngôn ngữ theo từng đoạn nói, mà audio chủ yếu là tiếng Việt. Câu tiếng Anh vì thế có thể bị trả về dưới dạng tiếng Việt (dịch hoặc phiên âm) hoặc không có timestamp. Điểm này CHƯA XÁC MINH với response thật, vì không có API key, nhưng khớp đúng triệu chứng.
2. **Code:** `alignLessonTimeline` chỉ khớp theo chữ. Câu nào không khớp chữ thì bị bỏ, kể cả khi hai đoạn tiếng Việt hai bên đã khớp chắc chắn và khoảng thời gian của câu đó đã rõ.

## 2. Thay đổi (chỉ `vip_lesson_core.js`, `lesson_view.js` và test)

Ba lớp, theo thứ tự trong `syncLessonAudio()`:

1. **Gợi ý ngôn ngữ:** lượt Transcribe đầu gửi `language_codes: ['vi-VN','en-US']`. Nếu API trả HTTP 400 thì gửi lại đúng 1 lần không kèm codes, trên cùng file đã upload.
2. **Nghe lại phần tiếng Anh:** chỉ chạy khi còn câu tiếng Anh chưa khớp theo chữ và có PCM.
   - Các cửa sổ giữa hai mốc chắc chắn được cắt từ chính file WAV và ghép thành một WAV nhỏ (có 800 ms lặng giữa các cửa sổ).
   - File ghép được Transcribe với `en-US`, mốc thời gian quy đổi về file gốc, rồi căn lại.
   - Chỉ nhận kết quả mới khi số đoạn khớp chữ tăng. Tối đa thêm 1 lượt Transcribe, **0 TTS**.
3. **Căn theo khoảng lặng thật** cho các đoạn vẫn chưa khớp:
   - Đọc PCM16 của WAV, dùng khung 10 ms và ngưỡng thích ứng theo nền nhiễu/đỉnh để tìm dải lời nói và khoảng lặng.
   - Quy hoạch động chọn k−1 khoảng lặng, với chi phí là log-ratio thời lượng so với ước tính theo âm tiết. Tốc độ đọc được hiệu chỉnh từ các đoạn đã khớp và nhịp trung vị của cả bài.
   - Đoạn được căn theo cách này có `timing_status='estimated'`, `timing_method='gap_fill_audio'` và được phép phát.
   - **Từ chối** (giữ “chưa đồng bộ”) khi gặp một trong các trường hợp sau:
     - không có lời nói trong cửa sổ;
     - độ dài cửa sổ lệch xa ước tính;
     - không đủ khoảng lặng;
     - ở mép audio mà khoảng lặng không rõ (ví dụ audio bị cắt cụt);
     - giả thuyết “TTS bỏ sót 1 câu” giải thích audio tốt hơn giả thuyết “đủ câu”.

Sửa thêm hai điểm liên quan trực tiếp:

- **Hòa điểm của Needleman–Wunsch:** hai đoạn kề nhau cùng kết thúc bằng mấy từ giống nhau (“…the bill.” / “…the bill?”) thì các từ đó từng bị gán sang đoạn bên cạnh. Ở bản cũ, đoạn trước bị cắt mất chữ cuối; ở bản mới, các từ này được trả về đúng đoạn.
- **Biên đoạn:** lấy theo cụm từ khớp lớn nhất (cụm cách nhau > 2 giây là khớp nhầm). Mép đoạn đã khớp được nới tới mép lời nói thật gần nhất, tối đa 350 ms và không lấn sang mốc bên cạnh.

Giao diện (`lesson_view.js`):

- Đoạn `estimated` không bị làm mờ, phát được và được tô sáng khi phát toàn bài.
- Dòng “Đã đồng bộ X/Y” đếm theo `summary.playable`.

Timeline (`AUDIO_TIMELINE_VERSION` 1 → 2):

- `summary` thêm các trường `estimated`, `playable`, `by_language`, `gap_fill`.
- Thêm `english_pass`, `transcribe_language_codes`, `audio_activity` và `transcript_words` (dạng gọn `[từ, start_ms, end_ms]`, tối đa 8000 từ, dùng để chẩn đoán).
- Không đổi schema IndexedDB. Bản app cũ đọc timeline v2 sẽ coi `estimated` là chưa phát được, nên vẫn an toàn.

Log mới (đã redact key):

```
[audio] job=… transcribe_http=2 tts_http_request_count_in_sync=0 matched=… estimated=… playable=34/34 vi=11/11 en=23/23 gap_source=audio english_pass=completed(used 11->34)
```

## 3. Kiểm thử đã chạy

| Lệnh | Kết quả |
|---|---|
| `node tools/test_single_audio.js` | **51 passed, 0 failed** (36 cũ + 15 mới). Chạy 15 test mới trên code cũ: 13 fail, tức là các test này tái hiện đúng lỗi. |
| `python3 -I tools/test_live_webapp_audio.py` | 9 passed, 0 failed |
| `node tools/browser_test_single_audio.js` trên Chrome thật | **26 passed, 0 failed** (24 cũ + 2 mới cho đoạn `estimated`). Môi trường không cài được Playwright nên test chạy qua một lớp thay thế tối thiểu dựa trên CDP, không thuộc dự án. |
| `node --check` mọi JS + script nhúng trong 2 HTML, `py_compile` | OK |

Đánh giá thêm ngoài bộ test, không đóng gói:

- **Giọng đọc thật (ffmpeg flite, 3 giọng, 2 dải khoảng nghỉ):** transcript không có chữ tiếng Anh nào, vẫn đạt 23/23 câu tiếng Anh. Sai số chỉ nằm trong phần đệm 120/180 ms, không cắt chữ, không lấn câu.
- **100 bài tổng hợp (seed riêng, nhịp đọc từng câu lệch ±35%, khoảng nghỉ trong câu có thể dài hơn khoảng nghỉ giữa câu):**
  - Chỉ căn theo khoảng lặng: 98,2% câu tiếng Anh phát được; 97/100 bài có câu bị TTS bỏ sót không gán lệch câu nào.
  - Có lượt nghe lại tiếng Anh thành công: 100% câu khớp theo chữ, 0 đoạn gán sai.
- **Hiệu năng:** audio 8,4 phút (142 đoạn) mất khoảng 80 ms để dò khoảng lặng và 88 ms để căn (Node trên máy chủ).

## 4. Giới hạn còn lại

1. **Chưa thử với Gemini thật.** Chưa xác minh `language_codes` nhiều mã có được chấp nhận không (đã có fallback cho lỗi 400), và Transcribe trả gì cho phần tiếng Anh. Mỗi lần đồng bộ đều ghi log `vi=…/… en=…/…`, kèm `transcript_words` trong timeline để đối chiếu.
2. **Căn theo khoảng lặng cần WAV PCM16.** Gemini TTS trả PCM nên app luôn đóng gói thành WAV. Nếu audio là MP3/OGG thì chỉ dùng được khoảng trống giữa các từ Transcribe; không có từ thì không căn và không bịa.
3. **Ca khó:** khoảng nghỉ trong câu dài bằng khoảng nghỉ giữa câu, và lượt nghe lại tiếng Anh cũng lỗi. Khi đó có thể lệch một câu (khoảng 2% trong mô phỏng khó nhất).
4. **Bộ nhớ:** khi đồng bộ, app giữ thêm bản `Uint8Array` của WAV và file ghép (khoảng 20–45 MB với bài 8 phút). Chưa thử trên Android WebView máy yếu.
5. **Bài đã tạo trước bản này** vẫn mang timeline cũ (10/34). Mở bài và bấm **“Căn lại thời gian”** để chạy lại: tối đa 2 lượt Transcribe, 0 TTS.
