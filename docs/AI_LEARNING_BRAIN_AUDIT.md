# AI LEARNING BRAIN — AUDIT SOURCE (Phase 0)

- **Ngày:** 07/12/2026
- **Source:** `hoctienganh-main.zip` (bản người dùng tải lên 07/12/2026, đã có trang `exam.html`, `grammar.html`).
- **Phạm vi:** đọc source thật trước khi sửa; bảng dưới là bằng chứng để chọn điểm tích hợp. Nội dung chưa kiểm chứng ghi `CHƯA XÁC MINH`.

## 1. Baseline

| Mục | Kết quả |
|---|---|
| Git | ZIP không có `.git/`; tạo repo tạm cục bộ làm mốc so sánh (commit `baseline`), không đưa vào bàn giao |
| `npm test` (= `bash tools/test_all.sh`) trước khi sửa | **Đạt toàn bộ** (gồm `test_pyodide.mjs` 51/51) |
| Android SDK/JDK | Không có trong container → build Gradle **CHƯA XÁC MINH** |
| Playwright | Không kiểm tra/không dùng (test trình duyệt không chạy) |

## 2. Vòng đời database và schema

- `learner.db()` mở kết nối mới mỗi lần, `PRAGMA foreign_keys=ON`, WAL; khóa chung `learner.LOCK` (RLock).
- `learner.init_db()` (cờ `_DB_INITIALIZED`) tạo bảng app chính rồi gọi `teacher_memory.ensure_schema(c)` → `transcript_analysis.ensure_schema(c)` + `review_coach.ensure_schema(c)` trên **cùng connection**.
- `app_runtime.boot()` gọi `learner.init_db()`, `billing.init_db()`, `teacher_memory.ensure_schema()`, `vocab6000.init_db()`, `vocab6000_smart.init_db()`.
- `app_runtime.import_db()` → `_reset_schema_flags()` đặt lại các cờ tên `_DB_INITIALIZED`, `_SCHEMA_READY`, `_INIT`… của mọi `system.*` rồi `_run_schema_init()` (gọi lại `learner.init_db()`).
- **Quyết định:** `learning_hub.ensure_schema(c)` được gọi trong `learner.init_db()` ngay sau `teacher_memory.ensure_schema(c)` (cùng mẫu, cùng connection); cờ đặt tên `_SCHEMA_READY` để `_reset_schema_flags()` tự đặt lại khi nhập dữ liệu. Module cũng tự gọi `ensure_schema()` lười trong `_conn()` (phòng đường import cũ).
- `students.daily_minutes INTEGER DEFAULT 20` **đã có sẵn** (giáo viên Live ghi qua `update_learner_profile` field `daily_study_minutes`). `user_settings.daily_goal` = số **bài**/ngày (Cá nhân). Planner dùng bảng riêng `learning_plan_settings`; nếu người dùng chưa chọn thì đọc `students.daily_minutes` (nếu thuộc 10/15/20/30/45/60) làm giá trị mặc định, **không ghi** vào hai trường cũ.

## 3. Bảng/nguồn dữ liệu tái sử dụng

| Nguồn | Bảng/khóa | Ghi bởi | Learning Hub dùng thế nào |
|---|---|---|---|
| Hồ sơ | `students` (level, target_level, goal, daily_minutes, 5 điểm 0–10) | settings, set_profile, teacher | Chỉ đọc |
| Bằng chứng kỹ năng | `skill_profile`, `skill_evidence` (10 kỹ năng teacher; score = trung bình trượt của outcome 85/60/30) | `teacher_memory.record_skill_evidence` (Live, `/api/vip/teacher/progress`) | Chỉ đọc; confidence tính từ `scored_count` + số ngày có evidence; nguồn lấy từ `learning_events` (target_type `skill`) |
| Khái niệm/lỗi | `concept_progress`, `mistake_patterns` | teacher_memory | Chỉ đọc (Review Center) |
| Ôn tập app chính | `review_coach.due_counts()` (mistake_patterns có ví dụ + `vocab.next_review`) | review_coach / `/ontap` | Đọc số đến hạn, deep link `cmd:/ontap` |
| Bài học | `lesson_history`, `lesson_skill_mastery`, `lesson_review_queue` | lesson flow, teacher progress | Đọc (hoạt động, câu sai gần đây) |
| Kỹ năng chat | `vocab_events`, `grammar_events`, `listening_attempts`, `speaking_turns`, `writing_attempts` | các command | Adapter đọc (đã có sẵn kết quả, KHÔNG phát event thêm để tránh đếm đôi) |
| Teacher Live | `teacher_sessions` (status ended/summarized, duration_sec) | teacher_memory | Adapter đọc |
| 6000 từ | `v6_progress` (SM-2/FSRS), `v6_daily` (new/review/seconds), `v6_settings` | `vocab6000`, `vocab6000_smart` | Adapter đọc; không ghi, không đổi lịch |
| Ngữ pháp WebApp | localStorage `grammar_progress_v1` `{id:{m,step,next(ms),last,n}}` | `grammar.js record()` | Event + snapshot trạng thái gửi sang Python |
| Luyện thi | localStorage `exam_history_v1`, IndexedDB `english_coach_exam/reviews` | `exam.js finishExam()` | Event sau khi history + review đã lưu |

## 4. Bảng module

| Module | Source of truth | Event hiện có | Event cần bổ sung | Deep link (đã xác minh) | Rủi ro |
|---|---|---|---|---|---|
| Ngữ pháp WebApp | `grammar_progress_v1` (localStorage) | `POST /api/vip/teacher/progress` (route **VIP-gated**; app tự cấp VIP nội bộ lúc boot nên hiện vẫn chạy) | `learning_activity_events` qua `POST /api/learning/activity` (không VIP) + snapshot `POST /api/learning/state` | `/webapp/grammar`, `#/review`, `?topic=<id>` (grammar.js `route()`) | Python không đọc được localStorage → cần snapshot; giữ nguyên call VIP cũ để không đổi hành vi skill evidence |
| IELTS | `exam_history_v1` + IDB `reviews` | Không | 1 event/phần có điểm, sau `EX.reviews.put()` trong `finishExam()` | `/webapp/exam`, `?exam=ielts` | `finishExam` có cờ `A.finished` + kiểm tra `EX.active` (chống gọi lại); `event_id = exam:<A.id>:<phần>` |
| SAT | như trên | Không | R&W (skill `reading`) và Math (skill `math`, không tính là kỹ năng tiếng Anh) tách riêng; drill 1 event | `/webapp/exam`, `?exam=sat` | Điểm giữ thang gốc (200–800 / số câu đúng) |
| Vocab 6000 | `v6_progress`, `v6_daily` | `v6_events` (smart), `v6_daily` | Không cần event mới: adapter đọc `v6_daily` + đếm `v6_progress` đến hạn | `/webapp/tu6000/#/review`, `#/learn` (app.js đã dùng) | Không đụng SM-2/FSRS |
| Từ vựng/Ngữ pháp chat | `vocab`, `grammar_topics` + `*_events` | Có | Không (adapter đọc) | `cmd:/ontap`, `tile:menu:vocab`, `tile:menu:grammar` | — |
| Nghe | `listening_attempts.completed_at` | Có | Không | `tile:menu:listening` | — |
| Nói | `speaking_turns` | Có (mỗi lượt) | Không | `tile:menu:speaking` | Mỗi lượt không phải đánh giá toàn kỹ năng → chỉ đếm hoạt động |
| Viết | `writing_attempts.submitted_at` | Có | Không | `tile:menu:writing` | — |
| Teacher Live | `teacher_sessions`, `skill_evidence` | Có | Không (tránh nhân đôi skill evidence) | `/webapp/vip?teacher=1` | Live có giới hạn lượt PRO → planner không tự xếp task Live |
| Bài học AI / bài theo trình độ | `lesson_history` (status completed) | Có | Không | `tile:menu:lesson`, `/webapp/hoc-homnay?tab=today` | Mở bài ≠ hoàn thành (chỉ tính `completed`) |

## 5. Route và bảo mật

- `_current_user()` trong `live_webapp.py` luôn trả `config.LOCAL_USER_ID` (app một người học, không có session ngoài). Header `X-App-Session` chỉ được gửi theo thói quen, không kiểm tra. → Route mới dùng `_current_user()`; bỏ qua mọi `chat_id`/`user_id` client gửi.
- Route VIP: `vip_teacher_progress` kiểm tra `billing.is_vip`. Không dùng cho Learning Hub. Không bỏ guard.
- `app_runtime._build_routes()` chỉ nhận route `/api/*` từ `live_webapp.add_routes(app)` → đăng ký `learning_hub_web.add_routes(app)` ở cuối hàm này (giống `vocab6000_web`).
- `src/inpage.js` chuyển mọi `fetch('/api/…')` cùng origin về `AppHost.apiFetch` → worker `http` (POST tự `markDirty`). App shell gọi `Server.http` trực tiếp → **không cần thêm RPC/không đổi protocol worker**.
- `AppPro.beforeApi` chỉ chặn `POST /api/vip/teacher/live/setup` → không ảnh hưởng `/api/learning/*`. `HTTP_LONG` không khớp `/api/learning` → timeout mặc định 180 s.

## 6. Điểm phát event đã truy vết

- `grammar.js record(id, score, label)`: gọi khi tổng kết luyện tập (`summary`, trừ nhánh `skipRecord` đã có bản ghi), "Tự đặt câu" (AI chấm), ôn tập (`review()` mỗi chủ điểm). Mỗi lần = một lượt hoàn thành. ID ổn định: `grammar:<topic>:<p.last>`.
- `exam.js ctxFor(A).finishExam()`: sau `EX.history.add(rec)` + `await EX.reviews.put(...)`; autosave = `EX.active.save()`, thoát tạm = `exit()`, đổi phần = `finishSection()` → không phát event ở các điểm này.

## 7. Migration plan

1. Thêm `learning_activity_events`, `learning_module_state`, `learning_plans`, `learning_plan_tasks`, `learning_plan_settings` bằng `CREATE TABLE/INDEX IF NOT EXISTS`.
2. Không đổi/xóa bảng, cột, key localStorage, IndexedDB cũ. Key mới: `learning_events_pending_v1` (hàng chờ gửi lại).
3. Không di chuyển dữ liệu lịch sử; không suy đoán điểm cũ.
4. Backup `.db`/`.eatbackup` chứa toàn bộ SQLite → bảng mới tự đi kèm; `_reset_schema_flags()` chạy lại migration sau khi nhập.

## 8. Chưa xác minh

- Hành vi trên thiết bị Android thật, build Gradle/Capacitor sync (không có SDK).
- Test trình duyệt Playwright (e2e) không chạy trong container này.
- Exam: chi tiết từng câu sai nằm trong IndexedDB `reviews`; Review Center **CHƯA TÍCH HỢP** từng câu (chỉ đề xuất luyện lại phần có band thấp nhất dựa trên event).
