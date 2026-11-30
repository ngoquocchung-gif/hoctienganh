# English AI Tutor V14: Học 6000 từ theo Mindmap

V14 thêm vào bot V13 HOTFIX15 một hệ thống học từ vựng gồm **6000 từ, chia 30 chủ đề, hiển thị dạng mindmap**. Hệ thống chạy được trong Telegram (WebApp + lệnh chat) và chạy được độc lập trên trình duyệt. Toàn bộ tính năng cũ của V13 (giáo viên AI Live, phiên dịch Live, VIP, PayOS/VietQR…) được giữ nguyên. Bộ test cũ vẫn qua hết.

> **V15:** nâng cấp học thông minh (5 chế độ Mindmap, Active Recall, FSRS, Pronunciation Lab, Listening 5 cấp, hội thoại AI, bản đồ lỗi, lộ trình thích ứng). Xem `V15_SMART_MINDMAP_LEARNING_ENGINE.md`.

Tài liệu V13 (`HOTFIX15_V13_LIVE_SPEECH_TRANSLATOR.md`) vẫn áp dụng cho phần còn lại của bot.

---

## 1. Cách dùng nhanh

### Trong Telegram
| Lệnh / nút | Chức năng |
|---|---|
| Nút **🗺️ 6000 từ Mindmap** ở menu chính | Mở WebApp đầy đủ (cần `WEBAPP_BASE_URL`) |
| `/tu6000`, `/mindmap`, `/6000` | Màn hình tổng quan: tiến độ, streak, từ cần ôn, mục tiêu |
| `/tumoi`, `/tuhomnay`, nút "📅 Học hôm nay" | Gửi **toàn bộ** danh sách từ mới hôm nay trong một tin. Nút "📚 Lật thẻ học từng từ" để ôn bằng flashcard và tự chấm Again/Hard/Good/Easy |
| `/ngay 12`, `/baihoc` | Gửi lại toàn bộ bài học của một ngày bất kỳ trong lộ trình (chỉ để xem lại, không đổi tiến độ). `/ngay` không kèm số sẽ hiện nút chọn nhanh các ngày gần đây |
| `/lichtu 20:30` | **Hẹn giờ gửi từ hằng ngày**: đến giờ, bot tự gửi danh sách các từ mới của ngày. `/lichtu` mở bảng chọn giờ và số từ; `/lichtu tat` để tắt |
| Menu Từ vựng → "Lộ trình 6000 từ" / "Học 6000 từ hôm nay" | Lối vào thêm từ menu từ vựng cũ |

### Telegram là kho bài học: không xóa, tìm lại được
- Tin bài học **không bao giờ bị sửa đè hay xóa**: danh sách từ trong ngày, từng thẻ từ, file nghe, bài gửi lại `/ngay`. Chỉ các menu (trang chủ, cài đặt, lịch gửi) mới được cập nhật tại chỗ.
- Khi học bằng flashcard, mỗi từ là **một tin riêng**. Bấm "Xem nghĩa" thì tin đó hiện đầy đủ nội dung. Sau khi chấm, tin được chốt lại (từ, IPA, chủ đề, nghĩa, ví dụ, mức đã chấm, ngày và lần ôn kế tiếp), chỉ giữ nút 🔊 Nghe. Từ tiếp theo được gửi ở tin mới.
- Các nút mở menu từ trong tin bài học (🏠 6000 từ, ⏰ Đổi giờ gửi, 📊 Tiến độ) mở menu ở tin mới, không đè lên bài.
- Mỗi tin bài học có ngày (dd/mm/yyyy) và hashtag để tìm trong ô tìm kiếm của chat: `#tu6000` (mọi bài), `#ngay012` (bài ngày 12 của lộ trình), `#thong_tin_ca_nhan`… (chủ đề), `#A1`…`#C1` (cấp độ, trên thẻ từ), `#nghe` (file nghe danh sách). Bạn cũng có thể gõ thẳng một từ tiếng Anh hoặc nghĩa tiếng Việt để tìm.
- Danh sách trong ngày được nhóm theo chủ đề › nhánh mindmap và có câu ví dụ kèm bản dịch (nếu từ có). Nếu dài thì chia thành "Phần 1/2, 2/2", phần nào cũng có hashtag.

### Lịch gửi từ hằng ngày
- Đặt bằng `/lichtu 20:30` (nhận cả `7h`, `7h15`, `20 giờ 30`), bằng nút **⏰ Lịch gửi từ hằng ngày** trong `/tu6000`, hoặc trong Settings của WebApp.
- Số từ mỗi lần gửi bằng mục tiêu/ngày (10, 15, 20, 25 hoặc 30), chọn ngay trong bảng lịch.
- Mỗi tin có: số thứ tự, từ, IPA theo giọng đã chọn, cấp CEFR, từ loại và nghĩa tiếng Việt. Kèm 3 nút: **📚 Lật thẻ học từng từ** (mở flashcard ở tin mới, danh sách vẫn giữ nguyên), **🔊 Nghe cả danh sách** (file đọc bằng Gemini TTS) và **⏰ Đổi giờ gửi**. Nếu danh sách dài quá giới hạn của Telegram, bot tự chia thành nhiều tin.
- Mỗi ngày gửi đúng 1 lần. Nếu bot tắt đúng lúc đến giờ, bot gửi bù khi chạy lại trong cùng ngày. Nếu đặt một giờ đã qua trong hôm nay thì lần gửi đầu là ngày mai. Nút **📨 Gửi ngay** gửi danh sách ngay lập tức.
- Danh sách tuân theo lộ trình và cơ chế tự giảm: nếu hôm nay đã học một phần thì bot gửi các từ còn lại; nếu có quá nhiều từ cần ôn thì số từ mới giảm (tin nhắn ghi rõ lý do).
- Giờ tính theo `VOCAB6000_TZ_OFFSET` (mặc định UTC+7). Quản trị viên có thể tắt tính năng cho mọi người bằng `VOCAB6000_DAILY_PUSH=off`.

Tiến độ học trong chat (`/tumoi`) và trong WebApp dùng chung một bảng dữ liệu nếu người học bấm **"Đồng ý đồng bộ"** ở lần mở đầu.

### Chạy độc lập (không cần bot)
```bash
cd webapp/vocab6000
python -m http.server 8080
# mở http://localhost:8080
# Không dùng cổng 8000: đó là cổng của bot (PAYOS_WEBHOOK_PORT)
```
Ở chế độ này tiến độ lưu trong IndexedDB của trình duyệt. Không có dữ liệu nào gửi lên máy chủ. Nút Sao lưu/Khôi phục xuất ra file JSON.

---

## 2. Dữ liệu từ vựng

| Hạng mục | Kết quả |
|---|---|
| Tổng số headword | **6000**, không trùng, không tính dạng chia (works/worked) là từ riêng |
| Chủ đề | 30 chủ đề × **200 từ** |
| Nhánh mindmap | 305 nhánh (8–13 nhánh/chủ đề, 8–32 từ/nhánh) |
| CEFR | A1 **900** · A2 **1200** · B1 **1500** · B2 **1500** · C1 **900** (khớp đúng chỉ tiêu) |
| Gói giao tiếp | 30 chủ đề × (20 mẫu câu, 10 câu hỏi + 10 trả lời, 5 hội thoại, 3 tình huống, 1 bài kiểm tra 10 câu) đều có bản dịch tiếng Việt |
| Ví dụ biên soạn sẵn | 1463 từ có câu ví dụ + bản dịch + tình huống; 959 từ có mẫu câu nói |
| Lộ trình | 300 ngày × 20 từ, mỗi từ xuất hiện đúng 1 lần |

Mỗi từ có: id, word, IPA UK/US, từ loại, CEFR (+ nguồn xác định CEFR), tần suất (wordfreq), chủ đề, nhánh, nghĩa chính và nghĩa phụ tiếng Việt, ghi chú dùng, register, word family, cụm liên quan, ví dụ/hội thoại tham chiếu (nếu có).

### Nguồn và giấy phép
| Dữ liệu | Nguồn | Giấy phép |
|---|---|---|
| CEFR A1–B2 | CEFR-J Wordlist 1.5 | CC BY-SA 4.0 (ghi công: Tono Lab, TUFS) |
| CEFR C1 | Octanove Vocabulary Profile C1/C2 | CC BY-SA 4.0 |
| IPA UK | Britfone 3.0.1 | MIT |
| IPA US | CMU Pronouncing Dictionary | BSD |
| IPA bổ sung | WikiPron (Wiktionary) | CC BY-SA |
| Tần suất | wordfreq | CC BY-SA 4.0 (dữ liệu) |
| Nghĩa tiếng Việt, phân chủ đề/nhánh, gói giao tiếp | Biên soạn cho dự án | thuộc dự án |

Do có dữ liệu CC BY-SA, nếu phát hành lại **bộ dữ liệu** thì cần giữ ghi công và cùng giấy phép.

### Ghi chú về độ chính xác (cần biết)
- **CEFR**: 5515 từ lấy trực tiếp từ danh sách CEFR-J/Octanove. 265 từ không có trong danh sách được xếp cấp theo tần suất, dùng ngưỡng hiệu chỉnh từ median của chính CEFR-J. 220 phrasal verb/idiom (chủ đề 29) được xếp cấp theo thang biên tập. Trường `cefr_basis` ghi rõ cách xếp cấp của từng từ (`list` / `frequency` / `editorial`).
- **IPA**: không tự bịa. 5773 từ có IPA UK, 5960 từ có IPA US. Trường `ipa_source` ghi nguồn cho từng từ; các trường hợp ghép từ WikiPron, suy ra từ gốc + hậu tố, hoặc đọc theo tên chữ cái (TV, ATM…) đều được ghi chú. Khoảng 227 từ (chủ yếu là cụm nhiều từ/idiom) chưa có IPA UK, 40 từ chưa có IPA US. Ứng dụng ẩn ô IPA khi không có dữ liệu.
- **Âm thanh**: không có file audio thu sẵn. WebApp dùng Web Speech API của thiết bị và hiển thị tên giọng thực tế đang dùng (UK/US). Trong chat, bot dùng TTS sẵn có.
- **Ví dụ AI**: với từ chưa có ví dụ biên soạn, người dùng có thể bấm "Bổ sung bằng AI". Gemini sinh ví dụ/collocations. Kết quả phải qua bước kiểm tra (câu ví dụ phải chứa đúng từ hoặc dạng chia của nó, đúng định dạng), được gắn nhãn **AI** và cache dùng chung cho mọi người học. Có giới hạn số lần/giờ.

---

## 3. Chức năng WebApp (13 màn hình)

1. **Dashboard**: số từ đã học/đang học/thành thạo, streak, từ cần ôn hôm nay, gợi ý tiếp theo, tiến độ 300 ngày.
2. **Mindmap**: cây 5 cấp (gốc → chủ đề → nhánh → từ → chi tiết). Có mở/thu, zoom/pan/pinch, tìm node, tô sáng, lọc CEFR/chủ đề/trạng thái, chế độ Focus, Reset. Màu CEFR: A1 xanh lá, A2 xanh dương, B1 vàng, B2 cam, C1 tím.
3. **Chủ đề**: 30 chủ đề, % hoàn thành từng chủ đề.
4. **Chi tiết từ**: IPA UK/US, nghe 0.75–1.5x, nghĩa, ví dụ, word family, luyện nói.
5. **Giao tiếp**: mẫu câu, hỏi-đáp, hội thoại, tình huống, bài kiểm tra, roleplay.
6. **Nghe**: 7 dạng bài (nghe chọn từ, nghe chọn nghĩa, chính tả, điền câu, sắp xếp, hội thoại, tình huống), giọng UK/US, tốc độ 0.75–1.5x.
7. **Nói**: ghi âm, nghe lại, shadowing, trả lời câu hỏi, roleplay. Nhận dạng giọng nói (nếu trình duyệt hỗ trợ) chỉ dùng để so khớp chữ. App ghi rõ đây **không phải chấm phát âm**. Bản ghi âm không gửi đi đâu.
8. **Flashcards**: 5 chế độ (EN→VI, VI→EN, nghe→từ, ví dụ khuyết từ, cụm từ). Nguồn thẻ: chủ đề, CEFR, từ mới, từ yếu, ngẫu nhiên, yêu thích. Tự chấm Again/Hard/Good/Easy.
9. **Ôn tập hôm nay**: thẻ đến hạn theo SM-2 + từ mới theo lộ trình.
10. **Quiz**: 7 dạng, 10/20/50 câu, có giải thích, thống kê câu sai, lưu lịch sử, gợi ý ôn lại từ sai.
11. **Thống kê**: biểu đồ theo ngày/tuần/tháng, kỹ năng, chủ đề, CEFR.
12. **Yêu thích**.
13. **Cài đặt**: mục tiêu 10–30 từ/ngày, giọng UK/US, giao diện sáng/tối/tự động, nơi lưu dữ liệu (đồng ý/thu hồi đồng bộ), sao lưu/khôi phục.

Ngoài ra có tìm kiếm toàn cục (không cần gõ dấu), giao diện mobile (thanh điều hướng dưới) và desktop.

### Thuật toán ôn tập (SM-2)
- Mức nhớ **chỉ thay đổi** khi người học tự đánh giá hoặc làm bài kiểm tra.
- Again: ôn lại sau 10 phút, ease −0.2, ease không xuống dưới 1.3.
- Lần 1: Hard 1 ngày / Good 1 ngày / Easy 4 ngày. Lần 2: 3 / 6 / 8 ngày. Từ lần 3: nhân hệ số ease.
- Trạng thái: new → learning (<6 ngày) → review (6–21 ngày) → mastered (≥21 ngày).
- Python (`system/vocab6000.py`) và JavaScript (`spaced-repetition.js`) dùng cùng một công thức, có test đối chiếu.
- **Tự giảm từ mới**: nếu số thẻ đến hạn > 2× mục tiêu hoặc có > 25 từ đang yếu thì từ mới giảm còn một nửa (tối thiểu 5 từ). Nếu > 3× mục tiêu hoặc > 40 từ yếu thì tạm dừng từ mới để ôn trước.

---

## 4. Kỹ thuật

### File mới / thay đổi
```
system/vocab6000.py         dữ liệu, SM-2, tiến độ, thống kê, sao lưu, bổ sung AI
system/vocab6000_web.py     route WebApp + API /api/v6/*
system/live_webapp.py       (+1 dòng) đăng ký route V14
commands/vocab6000.py       /tu6000 /mindmap /6000 /tumoi, callback v6:*
commands/handlers.py, commands/common.py, system/menu.py, bot.py   gắn router, menu, trợ giúp, init_db
webapp/vocab6000/           index.html, assets/css, modules/*.js, data/ (JSON 6000 từ, ~6.4 MB)
tools/vocab6000_build/      pipeline tái tạo dữ liệu (xem mục 5)
tests/test_v14_*.py, tests/vocab6000/*.js
```

### API (tất cả xác thực bằng Telegram initData HMAC)
| Method | Đường dẫn | Mục đích |
|---|---|---|
| GET | `/webapp/tu6000/` | Trang WebApp (file tĩnh, chặn path traversal) |
| GET | `/api/v6/state` | Tiến độ + cài đặt + dashboard |
| POST | `/api/v6/review` | Lưu đánh giá Again/Hard/Good/Easy |
| POST | `/api/v6/favorite` | Đánh dấu yêu thích |
| GET/POST | `/api/v6/settings` | Mục tiêu, giọng, lịch gửi từ (`push_enabled`, `push_time`) |
| POST | `/api/v6/quiz` · `/api/v6/skill` · `/api/v6/time` | Kết quả quiz, kỹ năng, thời gian học |
| GET | `/api/v6/word/{id}/enrich` · `/cached` | Bổ sung ví dụ AI (có cache, giới hạn) |
| GET/POST | `/api/v6/backup` | Xuất/nhập sao lưu |

### Bảng SQLite mới (tự tạo khi khởi động, không đụng bảng cũ)
`v6_progress`, `v6_settings`, `v6_daily`, `v6_quiz_results`, `v6_skill_events`, `v6_enrich`, `v6_push` (lịch gửi từ).

### Biến môi trường mới (`.env.example`)
| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `VOCAB6000_ACCESS` | `all` | `all` cho mọi người, `vip` chỉ VIP |
| `VOCAB6000_TZ_OFFSET` | `7` | Múi giờ tính "ngày học" và giờ gửi từ |
| `VOCAB6000_DAILY_PUSH` | `on` | Bật/tắt tính năng tự gửi từ hằng ngày |
| `VOCAB6000_AI_ENRICH` | `true` | Bật/tắt bổ sung ví dụ bằng Gemini |
| `VOCAB6000_ENRICH_PER_HOUR` | `60` | Giới hạn lượt bổ sung/người/giờ |
| `VOCAB6000_ENRICH_CONCURRENCY` | `2` | Số yêu cầu Gemini song song |

### Quyền riêng tư
- Chế độ mặc định khi chưa đồng ý: chỉ lưu trên thiết bị.
- Khi đồng ý đồng bộ, chỉ gửi: từ đã học, kết quả ôn/kiểm tra, mục tiêu, thời gian học. Không gửi ghi âm.
- Người học có thể thu hồi đồng bộ trong Cài đặt.

---

## 5. Tái tạo dữ liệu

```bash
pip install ortools wordfreq cmudict
cd tools/vocab6000_build
BMIN=8 BMAX=32 python build_data.py ../../webapp/vocab6000/data
python build_packs.py ../../webapp/vocab6000/data
```
- `src/topics.txt`: 30 chủ đề và các nhánh. `src/assign_*.txt`: từ, nhánh, nghĩa tiếng Việt. `src/alt*.txt`: chủ đề thay thế. `src/packs/*.txt`: gói giao tiếp.
- `srcdata/`: CEFR-J, Octanove, Britfone, WikiPron (đã kèm sẵn).
- Bộ giải ILP (OR-Tools SCIP) chọn 6000 từ sao cho mỗi chủ đề đúng 200 từ, CEFR đúng chỉ tiêu, mỗi nhánh 8–32 từ và ưu tiên từ thông dụng.
- Chạy lại cho ra kết quả giống hệt dữ liệu đang có (đã kiểm tra).

---

## 6. Báo cáo kiểm định

Môi trường: Python 3.13, Node 22, Chrome headless (Playwright), aiohttp 3.14.

| Bộ kiểm thử | Kết quả |
|---|---|
| Toàn bộ pytest (cũ + mới) | **284 passed, 1 skipped** (bản V13 gốc: 223 passed) |
| `test_v14_vocab6000_push.py` (24 test) | qua: đọc giờ, gửi hôm nay/ngày mai, mỗi ngày 1 lần, gửi bù, bot dự phòng khi bị chặn, chia tin < 4096 ký tự, đúng số từ theo mục tiêu, `/lichtu`, các nút, API; tin bài học không bị sửa đè, có ngày + hashtag, `/ngay` gửi lại đủ 300 ngày đều dưới 4096 ký tự |
| `test_v14_vocab6000_data.py` (14 test) | qua: số lượng, quota CEFR, nhánh, trùng lặp, lộ trình, gói giao tiếp |
| `test_v14_vocab6000_core.py` (15 test) | qua: SM-2 Python = JS, API, xác thực initData, chặn path traversal, chế độ VIP, kiểm tra + cache + giới hạn bổ sung AI |
| `tests/vocab6000/*.js` (23 test qua `test_v14_vocab6000_js_suite.py`) | qua: vocabulary-validation, duplicate-check, data-integrity, functional-tests |
| `test_v14_vocab6000_e2e.py` (3 kịch bản trình duyệt) | qua: đồng ý đồng bộ → 3 flashcard → quiz 10 câu lưu vào SQLite → tải lại vẫn còn; chế độ độc lập lưu IndexedDB; mindmap tìm "kitchen" mở nhánh, mobile 390px + dark mode không tràn ngang; bật lịch gửi từ trong Settings lưu đúng vào máy chủ |
| Smoke test 21 màn hình/route | 21/21 hiển thị bình thường, không có lỗi JavaScript |

Những lỗi phát hiện và đã sửa trong lúc kiểm thử:
- IPA UK lấy từ WikiPron chọn nhầm biến thể có âm /r/ cuối âm tiết (giọng rhotic), ví dụ formality, pharmacist, dinosaur. Đã ưu tiên biến thể RP và khử /r/ sau nguyên âm. Âm tʃ/dʒ bị tách đôi khi đặt trọng âm (armchair, energetic) cũng đã được sửa.
- Nguồn IPA ghi sai thành Britfone/CMU cho các từ dựng từ WikiPron hoặc suy ra từ gốc từ. Đã ghi đúng từng trường hợp.
- Khởi tạo bảng V14 không nhận ra khi đổi file DB. Đã sửa để theo dõi theo đường dẫn DB.

Chưa kiểm chứng được trong môi trường này:
- Chạy với bot token và Gemini key thật trong Telegram (đã giả lập initData hợp lệ và mock Gemini).
- Giọng Web Speech cụ thể trên từng điện thoại. Chất lượng phụ thuộc giọng cài sẵn trên máy.

Lưu ý có sẵn từ V13: `tests/test_vietqr_bank_details.py` ghi vào `data/englishbot.db` thật khi chạy test (không dùng DB tạm). Nên chạy pytest trên bản sao dự án hoặc sao lưu DB trước.
