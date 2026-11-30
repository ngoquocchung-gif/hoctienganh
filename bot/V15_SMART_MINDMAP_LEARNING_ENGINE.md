# English AI Tutor V15 – Smart Mindmap & Science-based Learning Engine

V15 nâng cấp hệ thống 6000 từ Mindmap (V14) thành một hệ thống học có cá nhân hóa. Mọi bài làm đều được ghi vào **nhật ký học tập**: đúng/sai, thời gian phản hồi, độ tự tin, số gợi ý đã dùng, khoảng cách ôn trước đó. Từ nhật ký này, hệ thống tính ra lịch ôn (SM-2 hoặc FSRS), 5 mức thành thạo, hàng đợi kỹ năng, bản đồ lỗi, lộ trình thích ứng, báo cáo tuần và các chỉ số học tập.

- 6000 từ, mã từ (ID), chủ đề, nhánh và lộ trình 300 ngày **giữ nguyên**.
- Dữ liệu học của người dùng V14 (`v6_progress`, IndexedDB) được giữ và tự nâng cấp. Có test kiểm chứng việc này.
- Các tính năng V13/V14 hoạt động như cũ.

> Phương pháp spaced practice, retrieval, interleaving, dual coding, elaboration… được dùng làm **cơ sở thiết kế**, không phải lời hứa chắc chắn thành công. Hệ thống đo kết quả thực tế (tỷ lệ nhớ, nhớ lại sau ≥7 ngày, dùng từ trong câu/hội thoại) và tự điều chỉnh theo đó.

---

## 1. Bản đồ chức năng theo đặc tả

| Mục | Màn hình / lệnh | Đã làm |
|---|---|---|
| II. Mindmap 5 chế độ | `#/mindmap` · `#/reverse` · `#/semantic` · `#/palace` · `#/mymap` (thanh chuyển chế độ ở đầu trang) | Explore (V14). **Reverse**: ẩn toàn bộ/một phần, gợi ý chữ đầu/nghĩa/hình/âm thanh, kéo thả hoặc chạm để đặt từ (dùng được trên điện thoại), tự gõ, chấm điểm, giải thích, lưu nhánh chưa nhớ. **Semantic Network**: 8 loại quan hệ, mỗi liên kết ghi rõ căn cứ, lọc theo loại, luyện quan hệ. **Memory Palace**: 3 mẫu (nhà, trường, đường đi làm) hoặc tự tạo; phòng → vị trí → đồ vật + hình ảnh tưởng tượng + từ; gắn tự động; đi hành trình nhớ lại. **My Knowledge Map**: đã biết / đang học / hay quên / nhóm yếu / dùng chủ động / quan hệ đã hiểu, mặc định thu gọn và chỉ mở khi cần |
| III. Đa giác quan | Trang chi tiết từ, mục **F. Học thông minh** | Từ, IPA, nghĩa, ví dụ, âm thanh (giọng trình duyệt), **hình emoji cho 438 từ cụ thể**, **cử chỉ gợi nhớ (TPR) cho 46 động từ**, liên kết ngữ nghĩa, trọng âm, khác biệt Anh–Mỹ. Từ trừu tượng không gắn hình mà học qua ví dụ, tình huống và mạng ngữ nghĩa |
| IV. Active Recall | `#/recall` | 11 dạng: nhìn từ → nghĩa, nhìn hình → chọn từ, nghe → nhận diện, nghĩa Việt → gõ từ, nhìn hình → gõ từ, điền câu, nghe → viết, chủ đề → nhớ từ liên quan, tạo câu, tự nói câu, trả lời câu hỏi (+ Reverse Mindmap). Không hiện đáp án khi đang nhớ. Gợi ý theo 3 bậc trước khi lộ đáp án. Sau khi trả lời mới hiện đáp án, giải thích, phát âm, ví dụ, chữ sai được tô màu và cách sửa |
| V. Lịch ôn thích ứng | Settings → *Thuật toán ôn* | SM-2 (mặc định) hoặc **FSRS-4.5**. Trạng thái FSRS luôn được tính song song nên đổi qua lại không mất lịch sử. Mức chấm suy ra từ đúng/sai + thời gian + độ tự tin + gợi ý. Mỗi lượt ghi lại số lần học, đúng, sai, thời gian phản hồi, độ tự tin, lịch sử, ngày ôn tiếp và khả năng dùng chủ động. Hàng đợi: hay quên → ưu tiên; biết nghĩa nhưng chưa dùng → bài tạo câu; nghe sai → Listening; phát âm sai → Pronunciation; nhầm từ → bài đối chiếu |
| VI. Interleaving & Contrast | `#/recall?src=mixed`, `#/contrast`, `#/challenge` | Bài xen kẽ nhiều chủ đề. **34 bài đối chiếu** (đủ 8 cặp bắt buộc: say/tell, speak/talk, borrow/lend, bring/take, do/make, much/many, affect/effect, job/work, cùng 26 cặp khác). Mỗi bài có khác biệt nghĩa, ngữ pháp, ngữ cảnh, câu đối chiếu, 4–5 bài chọn từ có giải thích, 2 bài nói. Có chế độ luyện xen kẽ các cặp |
| VII. Elaborative / My Own Examples | `#/examples` | Câu hỏi liên tưởng dựng từ quan hệ thật của từ (liên quan, khác từ dễ nhầm, khi nào dùng, câu về bản thân). AI chấm ngữ pháp, nghĩa, độ tự nhiên 1–5, ngữ cảnh, đưa câu sửa và cách nói tốt hơn. Câu đạt được lưu vào kho ôn |
| VIII. Pronunciation Lab | `#/pronlab` | IPA (51 âm, gợi ý tiếng Việt, đánh dấu âm khó với người Việt), **48 bộ cặp tối thiểu tính từ IPA thật**, trọng âm từ (4198 từ), trọng âm câu, connected speech, nối âm (đánh dấu ‿ tự động từ IPA), weak forms, ngữ điệu (tự nhận diện loại câu), khác biệt Anh–Mỹ (2385 từ), shadowing. Có ghi âm, nghe lại, “mẫu rồi tới tôi”, nghe chậm 0.75x. Đánh giá bằng 2 cách tách bạch: nhận dạng **nội dung** (trình duyệt) và **AI nghe phát âm** (Gemini, chỉ để tham khảo) |
| IX. Progressive Listening | `#/plisten` | 5 cấp (từ → cụm → câu → hội thoại → nói tự nhiên) × 9 bước đúng quy trình. Phụ đề tô sáng theo từng từ khi đọc, UK/US, tốc độ 0.75–1.5x |
| X. AI Conversation Partner | `#/chat` | 10 chế độ, Guided/Free. AI đóng vai và không trả lời thay người học. Gõ “?” để xin gợi ý. Lỗi giải thích bằng tiếng Việt, yêu cầu nói lại khi cần, độ khó tự tăng/giảm. Báo cáo cuối: từ đã dùng (**do máy chủ tự đối chiếu, không tin hoàn toàn vào AI**), từ nên dùng thêm, lỗi ngữ pháp, lỗi dùng từ, độ tự nhiên, khả năng truyền đạt, gợi ý và bài luyện tiếp theo |
| XI. Error Intelligence | `#/errors` | 7 nhóm lỗi. Mỗi lỗi có mã, câu/từ sai, câu/từ đúng, giải thích, bài tập sửa, lịch ôn riêng (1–3–7–14–30 ngày) và trạng thái mới → đang luyện → tiến bộ → đã sửa (đúng ở 3 ngày khác nhau). **“Nguyên nhân có thể” chỉ hiện khi lỗi lặp lại ≥3 lần**, và chỉ dựa trên mẫu ngôn ngữ (mẫu lỗi ngữ pháp, cặp âm khác nhau, cặp từ dễ nhầm), không suy diễn tâm lý |
| XII. Mastery 5 trạng thái | Trang từ, Dashboard, My Map | ENCOUNTERED → RECOGNIZED → RECALLED (tự nhớ đúng ở ≥2 ngày, trong đó có ít nhất 1 lần làm bài khách quan) → PRODUCTIVE (câu được AI chấm đạt) → COMMUNICATIVE (dùng đúng trong hội thoại AI). Nhận biết, nhớ lại, sản sinh, giao tiếp, nghe, phát âm được lưu **riêng**, không gộp thành một điểm |
| XIII. Lộ trình thích ứng | `#/placement` | Kiểm tra đầu vào 5 phần (40 câu nhận biết A1–C1, 5 câu nhớ lại, 5 câu nghe, 1 câu tự viết, hội thoại tùy chọn). Có hiệu chỉnh đoán mò. Cấp đạt ≥7/8 (liên tục từ A1) không bắt học lại, thay bằng ≤10 câu kiểm tra nhanh mỗi ngày. Mỗi ngày điều chỉnh số từ mới (đến hạn, từ yếu, **tỷ lệ nhớ 7 ngày <75% thì giảm một nửa**), độ khó 1–3 theo kết quả, bài nghe/nói. Người học có thể tự đổi mục tiêu và độ khó |
| XIV. Weekly Review | `#/weekly`, lệnh `/tuan` | Đủ 10 mục, so sánh với tuần trước (▲▼) và biểu đồ 6 tuần. Tự gửi vào Telegram mỗi Chủ nhật (theo giờ của lịch gửi từ), giữ lại trong chat, có hashtag `#baocaotuan` |
| XV. Daily Scheduler | `#/session` | 30/45/60 phút: Recall 10 · Từ mới 12 · Mindmap 8 · Nghe & phát âm 10 · Nói 15 · Quiz 5 (tự co giãn). Tỷ lệ nhớ thấp thì chuyển thời gian “từ mới” sang “ôn”. Không có từ mới thì dồn thời gian sang ôn |
| XVI. Learning Analytics | `#/insights` | 10 chỉ số, mỗi chỉ số có công thức và số lượt làm căn cứ. Thiếu dữ liệu thì ghi **“Chưa đủ dữ liệu (cần ≥n)”**. Phân biệt rõ học xong / nhớ lại được / sử dụng được / sử dụng tự nhiên. Có chỉ số “Dùng từ trong tình huống mới” (từ tự dùng đúng trong hội thoại mà không nằm trong danh sách mục tiêu) |
| XVII. UX & gamification | Dashboard | 7 chế độ: Learning, Focus (toàn màn hình), Practice, Listening, Speaking, Review, Challenge (60 giây, kỷ lục cá nhân). 8 huy hiệu tính từ kết quả thật (ví dụ nhớ ≥80% sau 7 ngày), thử thách tuần, kỷ lục cá nhân. Giao diện tiếng Việt, mobile và desktop, sáng/tối |

### Telegram
| Lệnh | Mới ở V15 |
|---|---|
| `/tuan` (`/baocaotuan`) | Báo cáo tuần + so sánh tuần trước. Tự gửi vào Chủ nhật nếu đã bật `/lichtu` |
| Chấm thẻ trong `/tumoi` | Được ghi vào nhật ký học tập như trên WebApp (cùng mức thành thạo, cùng thuật toán) |

---

## 2. Dữ liệu mới (`webapp/vocab6000/data/smart/`, 508 KB)

| File | Nội dung | Nguồn / căn cứ |
|---|---|---|
| `relations.json` | 4.524 liên kết, 2.577 từ: 906 đồng nghĩa, 546 trái nghĩa, 1.158 họ từ, 354 cụm động từ, 356 thành ngữ, 76 dễ nhầm, 1.128 cùng ngữ cảnh | **WordNet 3.0** (Princeton, giấy phép dùng tự do) cho đồng/trái nghĩa. Chỉ giữ cặp có nghĩa tiếng Việt trùng nhau. Đã đọc duyệt toàn bộ ~560 cặp đồng nghĩa và 270 cặp trái nghĩa, chặn tay ~90 cặp sai nghĩa. Các loại còn lại lấy từ chính bộ 6000 từ hoặc bài đối chiếu biên soạn. Mỗi liên kết kèm căn cứ (định nghĩa WordNet, câu ví dụ, mã bài) |
| `visuals.json` | 438 từ có emoji, 46 động từ có cử chỉ | Tên chuẩn Unicode/CLDR của emoji trùng với từ + bổ sung biên soạn. Chỉ dùng emoji đến phiên bản 13 để máy cũ hiển thị được. Đã loại cặp sai nghĩa (turkey🇹🇷, cancer♋, football🏈 → ⚽…) |
| `contrast.json` | 34 bài, 136 bài tập | Biên soạn. Mọi đáp án được kiểm tra là dạng của từ trong bài |
| `pron.json` | 51 âm vị, 48 bộ cặp tối thiểu, trọng âm 4.198 từ, khác biệt UK/US 2.385 từ, 7 bài lý thuyết | Tính từ IPA đã kiểm chứng (Britfone/CMUdict/WikiPron). Bài lý thuyết là kiến thức ngữ âm chuẩn |

Trong quá trình làm, phân tích phát âm đã phát hiện và **sửa 62 phiên âm** bị lỗi. Trong đó 37 từ US và 10 từ UK có hai trọng âm chính (thirteen, information, formulate…), cùng các lỗi suy từ hậu tố (-ally bị nhân đôi âm l, -ably bị lặp đuôi, justly mất trọng âm). Mã từ, nghĩa, chủ đề và lộ trình không đổi (có test xác nhận).

Tái tạo dữ liệu: `build_data.py` → `build_packs.py` → `build_smart.py`. Bước cuối cần `pip install nltk emoji` và WordNet (`python -m nltk.downloader wordnet`). Kết quả giống hệt từng byte giữa các lần chạy (đã kiểm tra với nhiều `PYTHONHASHSEED`).

---

## 3. Kỹ thuật

```
system/vocab6000_smart.py      nhật ký sự kiện, FSRS, mastery, hàng đợi, lỗi, placement, tuần, chỉ số, huy hiệu, palace, sao lưu v2
system/vocab6000_ai.py         chấm câu, câu hỏi liên tưởng, hội thoại AI, đánh giá phát âm (giới hạn lượt, quota, dự phòng)
system/vocab6000_smart_web.py  API /api/v6/s/*
system/vocab6000_pron.py       tách âm vị IPA
webapp/vocab6000/modules/      engine.js (bản JS khớp 1-1 với Python) + 16 module giao diện mới
tools/vocab6000_build/         build_smart.py, smart_relations.py, smart_visuals.py, smart_contrast.py, smart_pron.py, src/contrast.txt, src/pron_lessons.json
```

**Bảng mới** (tự tạo, không sửa bảng cũ): `v6_events`, `v6_fsrs`, `v6_smart`, `v6_errors`, `v6_sentences`, `v6_palace`, `v6_weekly`, `v6_chat`.

**API mới** (đều xác thực Telegram initData): `GET /api/v6/s/state` · `POST /events` · `/settings` · `/errors` · `/placement` · `GET /weekly` · `GET /analytics` · `/palace` · `/sentence` · `GET /elaborate/{id}` · `POST /chat/start|turn|end` · `GET /chat/history` · `POST /pron`.

**AI**: API key chỉ nằm trên máy chủ, frontend không chứa key. Bật/tắt bằng `VOCAB6000_SMART_AI`. Giới hạn lượt/người/giờ: `VOCAB6000_SENTENCE_PER_HOUR` (40), `VOCAB6000_CHAT_TURNS_PER_HOUR` (60), `VOCAB6000_PRON_PER_HOUR` (30). Lượt AI tính vào quota tháng sẵn có của bot. Hết quota thì báo HTTP 402 kèm hướng dẫn /vip. Đầu ra AI luôn được kiểm tra cấu trúc trước khi dùng.

**Khi không có API**: câu tự đặt được lưu “chưa kiểm chứng” (có danh sách tự kiểm, câu mẫu) và không được tính là đã dùng được từ. Hội thoại chuyển sang đóng vai theo kịch bản. Phát âm vẫn ghi âm, nghe lại và nhận dạng nội dung bằng trình duyệt.

**Đồng nhất 2 chế độ**: chế độ máy chủ và chế độ lưu trên máy dùng cùng công thức. Test đối chiếu Python ↔ JS chạy trên 3 bộ dữ liệu ngẫu nhiên (900 sự kiện/40 ngày, 300 bước FSRS, 384 tổ hợp chấm mức, 40 bước lỗi), tất cả trùng khớp.

**Sao lưu v2** gồm cả nhật ký, lỗi, FSRS, câu tự đặt, cung điện trí nhớ và cài đặt. Bản sao lưu v1 vẫn khôi phục được. Chế độ gộp không nhân đôi dữ liệu.

---

## 4. Báo cáo kiểm thử

Toàn bộ pytest: **328 passed, 1 skipped** (V14: 284; 44 test mới, trong đó 4 kịch bản trình duyệt Chrome và 3 bộ đối chiếu Python↔JS).

| # | Hạng mục đặc tả | Test |
|---|---|---|
| 1 | Mindmap | smoke 38 màn hình; e2e mobile/dark không tràn ngang |
| 2 | Reverse Mindmap | e2e kéo/chạm đặt từ → chấm → ghi `reverse_map` → lưu nhánh |
| 3 | Memory Map | `test_palace_validation_and_limits`; e2e tạo mẫu → gắn tự động → lưu → đi hành trình → ghi `palace_recall` |
| 4 | Active Recall | e2e 5 câu ghi kèm thời gian phản hồi; gõ sai → lỗi; `test_grade_mapping…` |
| 5 | Spaced Repetition | `test_fsrs_properties`, `test_schedule_switch_sm2_fsrs…`, đối chiếu Python↔JS chuỗi 300 bước |
| 6 | Interleaving | `interleave`; e2e bài đối chiếu ghi `contrast_choice`; `test_contrast_lessons` |
| 7 | Pronunciation | `test_pronunciation_data` (mọi cặp tối thiểu khác đúng 1 âm), `test_pronunciation_evaluation`, `test_single_words_have_exactly_one_primary_stress` |
| 8 | Listening | smoke 5 cấp; `test_skill_queues` (nghe sai → hàng đợi nghe → nghe đúng thì ra khỏi hàng đợi) |
| 9 | AI Conversation | `test_conversation_flow_and_report`, `…without_ai`; e2e giao diện với AI giả lập (gửi → sửa lỗi → báo cáo) |
| 10 | Error Tracking | `test_error_lifecycle…`, `test_no_cause_before_three…`, `test_language_error_with_taxonomy_pattern` |
| 11 | Adaptive Learning | `test_placement_scoring…`, `test_retention_reduces_new_words`, e2e làm placement đủ 4 phần |
| 12 | Dashboard | `test_analytics_has_formulas…`, `test_weekly_report…`, `test_weekly_push_once_on_sunday` |
| 13 | Backup & Restore | `test_backup_v2_roundtrip_and_v1_compat` (máy chủ); e2e xuất/nhập ở chế độ máy cục bộ không nhân đôi |
| – | Tiến độ sau đóng/mở | e2e tải lại trang: số sự kiện khớp máy chủ; chế độ máy cục bộ còn nguyên sau khi tải lại |
| – | Không mất dữ liệu khi nâng cấp | `test_upgrade_from_v14_database_keeps_progress` (DB V14 thật); e2e trạng thái IndexedDB V14 → V15 giữ mục tiêu, yêu thích, tiến độ |

### Đã hoạt động / giới hạn / cần API ngoài

**Hoạt động không cần API ngoài**: 5 chế độ mindmap, Active Recall 11 dạng, SM-2/FSRS, mastery, hàng đợi kỹ năng, Contrast, Pronunciation Lab (trừ phần AI nghe), Listening 5 cấp, bản đồ lỗi (lỗi từ vựng/nghe/nhầm/phát âm), placement phần 1–3, buổi học, báo cáo tuần, chỉ số, huy hiệu, Challenge, Memory Palace, sao lưu.

**Cần Gemini (đã có sẵn trong bot), chỉ chạy khi mở trong Telegram + bật đồng bộ**: chấm câu tự đặt và câu trả lời liên tưởng, hội thoại AI, AI nghe phát âm, phát hiện lỗi ngữ pháp/cấu trúc/giao tiếp. Mức PRODUCTIVE và COMMUNICATIVE chỉ đạt được khi có AI, vì không có cách kiểm chứng câu nào khác.

**Giới hạn cần biết**:
- **Hình ảnh**: chỉ có emoji cho 438 từ cụ thể. Không có ảnh chụp hay video, vì môi trường dựng không truy cập được kho ảnh có giấy phép (đặc tả cho phép không bắt buộc).
- **Âm thanh**: dùng giọng đọc của trình duyệt. Cấp 5 “Natural English” là giọng tổng hợp đọc nhanh và liền mạch, chưa phải bản thu người thật.
- **Đánh giá phát âm**: Gemini nghe và nhận xét, chỉ mang tính tham khảo; “tỷ lệ khớp” là so khớp nội dung, không phải điểm phát âm chuẩn hóa. Muốn chấm theo âm vị cần dịch vụ chuyên dụng (ví dụ Azure Pronunciation Assessment), chưa tích hợp.
- **FSRS** dùng bộ tham số mặc định FSRS-4.5, chưa có bộ tối ưu tham số riêng cho từng người học.
- **Phụ đề đồng bộ theo từ** phụ thuộc vào việc trình duyệt có phát sự kiện ranh giới từ hay không; nếu không, cả dòng sẽ được tô sáng.
- **Hội thoại AI** là dạng văn bản (có nút nói qua nhận dạng giọng của trình duyệt và AI đọc câu trả lời), không phải hội thoại giọng nói thời gian thực. Giáo viên Gemini Live của V13 vẫn là phần riêng.
- Nhánh hay quên (Reverse), kỷ lục cá nhân và đánh dấu khối đã làm trong buổi học lưu trên từng thiết bị, không đồng bộ qua máy chủ.
- Chưa chạy với bot token và Gemini key thật. AI được giả lập trong test; giao diện hội thoại và chấm câu đã chạy thật trong Chrome với AI giả lập.
