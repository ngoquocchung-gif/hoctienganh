# Luyện thi tốt nghiệp THPT môn Tiếng Anh (chỉ PRO, chỉ người có tiếng mẹ đẻ tiếng Việt)

Tài liệu mô tả đúng những gì đã triển khai. Phần chưa xác minh ghi ở mục 8. Chi tiết kỹ thuật cho người bảo trì: `context/AI_CONTEXT_CORE.md` mục 4.17b, `context/APP_CODE_MAP.md` mục 5.4b và 7.28.

## 1. Ai thấy mục này

Cần đủ **cả hai** điều kiện:

1. **Ngôn ngữ mẹ đẻ là Tiếng Việt** (`AppI18n.native() === 'vi'`). Đặt ở câu hỏi "Tiếng mẹ đẻ của bạn là gì?" khi cài app, hoặc **Cá nhân → Ngôn ngữ → Ngôn ngữ mẹ đẻ**. Ngôn ngữ giao diện, ngôn ngữ máy hay vị trí KHÔNG được dùng để quyết định. Người dùng cũ đã tự chọn Tiếng Việt được chuyển sang native = vi một lần; người để "theo máy" phải tự chọn.
2. **Gói PRO còn hiệu lực** (dùng khóa Luyện thi `exam` có sẵn, không có cơ chế trả phí mới). Người native = vi mà chưa PRO thấy thẻ có huy hiệu PRO; bấm vào mở trang gói PRO với lời mời riêng, **gói 3 tháng được chọn sẵn** (vừa một đợt ôn thi; các chỗ khác vẫn chọn sẵn 12 tháng). Trang gói, thẻ PRO ở Cá nhân và Hướng dẫn sử dụng (mục "Luyện thi tốt nghiệp THPT") đều nhắc THPT, chỉ với người có tiếng mẹ đẻ Tiếng Việt.

Người có tiếng mẹ đẻ khác: không thấy thẻ, không có chữ THPT trong mục Luyện thi, mở link trực tiếp (`/webapp/exam?exam=thpt`, `#/thpt`, `#/history/thpt`, bài chữa THPT cũ) chỉ nhận thông báo "Mục này không dành cho ngôn ngữ mẹ đẻ bạn đã chọn." (theo ngôn ngữ giao diện) và quay về trang chính; app không gọi AI, không tạo dữ liệu. Dữ liệu và bài đang làm dở vẫn được giữ; đổi lại Tiếng Việt là dùng tiếp (đồng hồ thi thử không bị đặt lại).

Giao diện THPT luôn là tiếng Việt, kể cả khi giao diện app đang là English. Câu hỏi, phương án và bài đọc giữ tiếng Anh như đề thật.

## 2. Cách dùng (người học)

Đường vào: **Gia sư AI → Luyện thi → Luyện thi tốt nghiệp THPT**, hoặc trong trang Luyện thi bấm thẻ **Tốt nghiệp THPT**.

### Thi thử – "THI THỬ ĐỀ THI TỐT NGHIỆP THPT"

1. Bấm **BẮT ĐẦU THI**. AI soạn 6 phần của một đề mới (tối đa 2 phần cùng lúc). Phần nào lỗi thì chỉ phần đó cần **Tạo lại phần lỗi**; đề chỉ mở khi đủ 40 câu và qua bước kiểm tra.
2. Màn sẵn sàng cho biết số câu từng phần. Bấm **Bắt đầu tính giờ 50 phút** khi đã sẵn sàng (giờ chưa chạy trước đó).
3. Trong phòng thi: chọn đáp án là được lưu ngay, app không tự chuyển câu; 🔖 **Đánh dấu**; **Xóa đáp án đã chọn**; bấm chỗ trống (1), (2)… trong đoạn văn để tới câu đó; nút **▦** mở bảng 40 câu (chưa làm / đã làm / đánh dấu); bàn phím: A–D hoặc 1–4 chọn đáp án, ← → chuyển câu.
4. Đồng hồ theo giờ thật: tắt app, tải lại hay mở lại sau đều tiếp tục đúng thời gian còn lại. Còn 10 và 5 phút có nhắc. Hết giờ bài được nộp tự động (kể cả khi mở lại app sau giờ kết thúc).
5. **Nộp bài**: nếu còn câu trống, app báo số câu chưa làm và hỏi lại.

### Luyện tập – "LUYỆN TẬP THEO DẠNG CÂU HỎI"

Chọn một trong 8 dạng: Sắp xếp câu và đoạn văn · Đọc điền từ · Đọc hiểu · Thông báo và quảng cáo · Flyer và Leaflet · Từ vựng theo ngữ cảnh · Ngữ pháp trong ngữ cảnh · Luyện tập tổng hợp. Chọn 5/10/15/20 câu và cách xem đáp án:

- **Xem giải thích ngay sau mỗi câu**: chọn đáp án → **Kiểm tra đáp án** → biết đúng/sai và đọc lời giải.
- **Làm hết rồi mới xem kết quả**: như làm bài thật.

Không giới hạn thời gian; kết quả luyện tập lưu riêng với lịch sử thi thử.

### Kết quả và chữa bài

- Điểm thang 10 (mỗi câu đúng 0,25 điểm, câu bỏ trống 0 điểm), số câu đúng/sai/bỏ trống, tỷ lệ đúng, thời gian làm bài, kết quả theo từng phần, dạng câu còn yếu (kèm nút **Luyện**).
- Chữa từng câu bằng tiếng Việt: đáp án bạn chọn và đáp án đúng, giải thích, vì sao các phương án khác sai, câu trích dẫn làm bằng chứng trong bài đọc, từ vựng/ngữ pháp quan trọng; xem lại văn bản có tô màu đáp án. Lọc: Sai / Bỏ trống / Đánh dấu / theo từng phần.
- **Làm lại N câu sai**: tạo ngay bài luyện từ các câu sai và bỏ trống, không gọi AI.
- Trang THPT: điểm gần nhất, mục tiêu (chọn được 5–10, app tính còn thiếu bao nhiêu câu), trung bình 3 đề, biểu đồ điểm, phân tích điểm yếu, lịch sử thi thử và luyện tập.

Mọi đề có nhãn: *"Đề luyện tập mô phỏng cấu trúc đề thi tốt nghiệp THPT môn Tiếng Anh của Việt Nam. Nội dung do AI tạo, không phải đề thi chính thức của Bộ GD&ĐT."*

## 3. Cấu trúc đề (cấu hình ở `TH.FORMAT` trong `bot/webapp/exam_thpt.js`)

40 câu · 50 phút · 4 phương án A–D, 1 đáp án đúng · 0,25 điểm/câu · thang 10. Đánh số liên tục 1–40.

| Phần | Số câu | Nội dung |
|---|---|---|
| Sắp xếp câu, hội thoại, đoạn văn (`ordering`) | 5 | Hội thoại 3 lượt, hội thoại 5 lượt, thư/email, đoạn văn |
| Đọc điền từ vào đoạn văn (`cloze`) | 5 | Từ vựng + ngữ pháp trong ngữ cảnh |
| Đọc hiểu bài 1 (`reading_1`) | 10 | Ý chính, chi tiết, NOT mentioned, từ đồng/trái nghĩa, quy chiếu, diễn đạt lại, suy luận, đoạn văn |
| Đọc hiểu bài 2 (`reading_2`) | 8 | Chèn câu [I]–[IV], quy chiếu, từ vựng, diễn đạt lại, suy luận, mục đích/thái độ, tóm tắt |
| Thông báo / quảng cáo / flyer (`notice`) | 6 | Điền từ trên văn bản ngắn |
| Leaflet / văn bản thông tin (`leaflet`) | 6 | Điền từ trên văn bản thông tin |

Hai bố cục, thi thử lần lượt xen kẽ: **A** (tham chiếu mã đề 1102): Điền từ → Thông báo → Leaflet → Đọc hiểu 1 → Đọc hiểu 2 → Sắp xếp; **B** (tham chiếu mã đề 1116): Sắp xếp → Điền từ → Đọc hiểu 1 → Đọc hiểu 2 → Thông báo → Leaflet. Chỉ mô phỏng cấu trúc; nội dung do AI viết mới, prompt cấm chép/dịch đề chính thức.

Đổi cấu trúc: sửa `TH.FORMAT` (số câu từng phần, thứ tự bố cục). `TH.checkFormat()` phải không báo lỗi (nếu lỗi, app không tạo đề thi thử). Đổi số câu Đọc hiểu thì xem thêm danh sách dạng câu `RMIX`.

## 4. AI tạo đề và kiểm tra

- Gọi Gemini bằng API key của người dùng qua `EX.ai` (xoay key/model có sẵn), mỗi phần một prompt riêng, kết quả JSON. AI không được trả HTML; mọi nội dung hiển thị đều được escape.
- Mỗi phần qua bộ kiểm tra: đủ và đúng số chỗ trống `(n) ______`, 4 phương án khác nhau, đúng 1 đáp án A–D, lời giải tiếng Việt không nói một đáp án khác với key, câu đọc hiểu có câu bằng chứng trích từ bài, đủ 4 vị trí [I]–[IV] cho câu chèn, độ dài bài đọc hợp lý, đáp án đúng không lộ vì luôn dài nhất, phương án sắp xếp là hoán vị hợp lệ và khác nhau. Phần sai bị loại và AI được gọi lại.
- Ghép đề: đánh số 1–40, trải đều đáp án A/B/C/D (giữ đúng lời giải từng phương án), kiểm tra lại toàn đề; hai bài đọc quá giống nhau thì tạo lại bài 2.
- Phần đã đạt được lưu nháp (6 giờ) để lần thử lại chỉ tạo phần còn thiếu.

## 5. Dữ liệu (chỉ trên máy)

| Nơi | Nội dung |
|---|---|
| localStorage `exam_active_v1` | Bài đang làm (dùng chung với IELTS/SAT; một bài dở tại một thời điểm) |
| localStorage `exam_active_hold_v1` | Bài THPT đang làm được cất giữ khi người dùng (đã đổi tiếng mẹ đẻ khác) bắt đầu IELTS/SAT |
| localStorage `exam_history_v1` | Tóm tắt kết quả (THPT tối đa 120 bài, tính riêng với IELTS/SAT) |
| IndexedDB `english_coach_exam` / `reviews` | Bài đã nộp để chữa lại (THPT tối đa 40 bài, tính riêng) |
| localStorage `exam_thpt_draft_v1`, `exam_thpt_used_v1`, `exam_thpt_cfg` | Nháp phần đã tạo, tiêu đề đã dùng (tránh lặp chủ đề), mục tiêu điểm + bố cục lần trước |
| SQLite `learning_activity_events` | Learning Hub, nguồn `exam_thpt`: thi thử → mỗi kỹ năng một sự kiện (đọc hiểu, từ vựng, ngữ pháp, sắp xếp câu → `writing`) + điểm tổng /10; luyện tập → `drill_complete`. Chỉ ghi khi đã nộp bài, không trùng |

Sao lưu `.eatbackup` mang theo các khóa `exam_*` và IndexedDB như các phần Luyện thi khác.

## 6. Các file

| File | Vai trò |
|---|---|
| `bot/webapp/exam_thpt.js` | Toàn bộ THPT: cấu trúc, prompt, kiểm tra đề, phòng thi, chấm điểm, chữa bài, trang THPT |
| `bot/webapp/exam.js`, `exam_core.js`, `exam.html`, `exam.css` | Định tuyến + chặn theo tiếng mẹ đẻ, `EX.ai`/lưu trữ/Learning Hub, thứ tự nạp script, giao diện `thpt-*` |
| `src/app.js`, `src/app.css` | Thẻ THPT ở Gia sư AI (`Thpt.sync`), chặn URL (`examBlocked`), dòng "Ngôn ngữ mẹ đẻ" |
| `src/i18n.js` | `native()`, `setNative()`, `normLang()`, chuyển đổi người dùng cũ |
| `src/premium.js` | Lời mời PRO riêng cho THPT, chọn sẵn gói 3 tháng (`Wall.isThpt`), quyền lợi + dòng bảng so sánh THPT (`nativeVi`) |
| `src/guide.js` | Mục Hướng dẫn "Luyện thi tốt nghiệp THPT" + dòng ở Gia sư AI/Gói PRO (`vi: true`, lọc bằng `Guide.visible`) |
| `bot/system/learning_hub.py` | Nguồn `exam_thpt` |
| `tools/test_thpt.mjs`, `tools/e2e_thpt.py`, `tools/thpt_fixtures.py` | Test (không cần key thật; dữ liệu giả không phải đề thật) |

## 7. Kiểm thử

- `node --no-warnings tools/test_thpt.mjs` (trong `npm test`): 12 trường hợp tiếng mẹ đẻ, cấu trúc, bộ kiểm tra đề, tạo đề 6 phần (≤ 2 cùng lúc, chỉ tạo lại phần lỗi), đánh số, chấm điểm, làm lại câu sai, Learning Hub (kiểm bằng `learning_hub.normalize_activity` thật), giữ bài, ma trận PRO × tiếng mẹ đẻ × URL.
- `python3 tools/e2e_thpt.py` (Playwright, chạy khi `RUN_E2E=1 npm test`): luồng thi thử đầy đủ trên trình duyệt, tải lại giữa giờ, hết giờ, luyện tập, chống XSS, đổi tiếng mẹ đẻ, khóa PRO, giao diện English, chế độ tối, máy tính.

## 8. Chưa xác minh

- Chưa gọi Gemini thật: chất lượng, độ khó và độ sát đề thật của câu hỏi AI tạo; tỉ lệ đạt kiểm tra ngay lần đầu; thời gian tạo đủ đề.
- Chưa chạy trên điện thoại Android thật (WebView, bàn phím ảo, app chạy nền khi đang thi).
- Nội dung do AI tạo chưa có giáo viên thẩm định.
