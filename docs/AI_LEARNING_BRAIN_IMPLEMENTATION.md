# AI LEARNING BRAIN — NHẬT KÝ TRIỂN KHAI

- **Ngày:** 07/12/2026 · **Đặc tả:** `docs/specs/01_SPEC_AI_LEARNING_BRAIN.md` · **Audit:** `docs/AI_LEARNING_BRAIN_AUDIT.md`
- **Source gốc:** `hoctienganh-main.zip` (07/12/2026, đợt 11). ZIP không có `.git` → so sánh bằng repo tạm cục bộ (không bàn giao).

## Trạng thái phase

| Phase | Trạng thái | Ghi chú |
|---|---|---|
| 0 – Audit | DONE | `docs/AI_LEARNING_BRAIN_AUDIT.md`; baseline `npm test` đạt toàn bộ |
| 1 – Learning Hub data/service | DONE | `learning_hub.py`, 5 bảng mới, idempotent, adapter cô lập lỗi |
| 2 – Event producer | DONE (có phạm vi) | Ngữ pháp WebApp, IELTS/SAT phát event; module có bảng SQLite riêng dùng adapter đọc (xem "Quyết định") |
| 3 – Unified Review Center | DONE | 7 nguồn, ưu tiên heuristic có test, sheet có lọc/nhóm |
| 4 – AI Study Planner | DONE | Xác định, không cần key; "Vì sao…" AI tùy chọn + fallback |
| 5 – Hồ sơ năng lực/UI | DONE | Học tập, Tiến độ, Trang chủ; `insights.learning` |
| 6 – Test/build/docs/ZIP | DONE (trừ Android) | Gradle/Capacitor sync **CHƯA XÁC MINH** (không có SDK/JDK) |

## Quyết định kiến trúc

1. **Không thêm RPC worker.** Vỏ app gọi `/api/learning/*` bằng `Server.http` (cùng đường với WebApp) → `src/worker.js` không đổi; POST tự `markDirty` để lưu bền.
2. **Route không VIP.** `learning_hub_web.py` dùng `_current_user()` (luôn `LOCAL_USER_ID`). Không đụng guard của `/api/vip/teacher/progress`; `grammar.js` vẫn gọi route cũ như trước (không đổi hành vi gia sư) và gọi thêm Learning Hub.
3. **Event chỉ cho nguồn chưa có trong SQLite** (Ngữ pháp WebApp, Luyện thi). Từ vựng/ngữ pháp chat, nghe, nói, viết, bài học, Teacher Live, 6000 từ đã có bảng kết quả → đọc bằng adapter, không phát event thêm (tránh đếm đôi, tránh nhân đôi `skill_evidence`). Learning Hub không ghi `skill_evidence/skill_profile`.
4. **Ảnh chụp tiến độ Ngữ pháp** (`learning_module_state`): Python không đọc được localStorage. Trang Ngữ pháp gửi khi mở trang/sau mỗi lượt; vỏ app cũng gửi từ localStorage cùng origin (kèm tên chủ điểm từ `webapp/teacher_grammar.js`) để tiến độ có từ trước vẫn hiện trong Ôn tập tổng hợp.
5. **Planner**: thuật toán xác định (`select_tasks`), trọng số trong `PLANNER_WEIGHTS`. Một plan/ngày; kế hoạch đã có chỉ được *thêm* mục mới đến hạn khi còn thời lượng (`_top_up_due`), không thì trả `missing_due` để UI gợi ý "Tạo lại". Đổi thời lượng hoặc "Tạo lại" → chọn lại task pending/in_progress, giữ completed/skipped.
6. **Hoàn thành task chỉ khi có bằng chứng**: event của module, dữ liệu adapter (lượt nói/nghe/viết/bài học/ôn 6000 từ/phiên /ontap sau thời điểm tạo task), hoặc người dùng tự đánh dấu (`completed_event_id='manual'`). Mở task = `in_progress`.
7. **Thời lượng/ngày** lưu riêng `learning_plan_settings`; mặc định đọc `students.daily_minutes` (đã có sẵn, giáo viên Live ghi) nếu hợp lệ, không ghi đè trường cũ nào.
8. **Không bịa năng lực**: `skill_profile.score` hiển thị là "điểm bằng chứng 0–100", ẩn khi < 2 lần chấm; `estimated_level` chỉ hiện khi confidence ≥ medium; `assessed_level` = null (chưa có placement tổng thể); điểm IELTS/SAT giữ thang gốc, không quy đổi thành điểm kỹ năng; "tiến bộ" chỉ khi có ≥ 2 mốc cùng thang mỗi kỳ.
9. **AI**: chỉ dùng cho nút "Vì sao kế hoạch này?" (người dùng bấm). Kiểm tra đầu ra: mã CEFR/con số không có trong dữ liệu → bỏ, dùng câu xác định.

## File

**Tạo mới**
- `bot/system/learning_hub.py` – service, schema, adapter, review queue, planner, overview, report.
- `bot/system/learning_hub_web.py` – route `/api/learning/*`.
- `bot/webapp/learning_events.js` – `window.LearningEvents` (hàng chờ + retry).
- `tools/test_learning_hub.py` – 94 kiểm tra (CPython + Node).
- `tools/e2e_learning_hub.py` – 29 kiểm tra trình duyệt (sáng/tối, 360 px).
- `docs/AI_LEARNING_BRAIN_AUDIT.md`, `docs/AI_LEARNING_BRAIN_IMPLEMENTATION.md`, `docs/specs/01_SPEC_AI_LEARNING_BRAIN.md`.

**Sửa**
- `bot/system/learner.py` – 2 dòng: gọi `learning_hub.ensure_schema(c)` trong `init_db()`.
- `bot/system/live_webapp.py` – 3 dòng: đăng ký `learning_hub_web.add_routes(app)`.
- `pyshims/app_runtime.py` – `insights()` thêm field `learning` (field cũ giữ nguyên).
- `bot/webapp/grammar.js` – event sau `record()`/placement, `syncHub()` ảnh chụp.
- `bot/webapp/exam_core.js` – `EX.learning()`; `bot/webapp/exam.js` – gọi ở cuối `finishExam()`.
- `bot/webapp/grammar.html`, `bot/webapp/exam.html` – nạp `learning_events.js`.
- `src/app.js` – `LearnHub` (sheet Kế hoạch/Ôn tập/Báo cáo, `#pgHub`, CTA Trang chủ, lối vào Học tập), listener `data-lp`.
- `src/index.html` – `#lPlan`, `#lReview` trong Lộ trình mỗi ngày.
- `src/app.css` – khối `.lp-*` (chỉ dùng token có sẵn).
- `tools/test_all.sh` – thêm `test_learning_hub.py`; `tools/test_pyodide.mjs` – mục Learning Hub trong runtime thật.
- `README.md`, `context/AI_CONTEXT_CORE.md`, `context/APP_CODE_MAP.md`, `DANH_SACH_THAY_DOI_07-12-2026.txt`.

**Không sửa (dù liên quan)**: `src/worker.js` (không cần RPC mới), `src/inpage.js` (cầu nối fetch đã đủ), `src/backup_pack.js` (bảng mới nằm trong `englishbot.db`; key localStorage mới không phải bí mật nên tự đi theo sao lưu), `tools/build.py` (build tự chép file mới), `review_coach.py`/`vocab6000*.py`/`teacher_memory.py` (chỉ đọc), `src/tokens.css`, `android/`.

## Dữ liệu và tương thích

- Bảng mới: `learning_activity_events`, `learning_module_state`, `learning_plans`, `learning_plan_tasks`, `learning_plan_settings` (`CREATE TABLE/INDEX IF NOT EXISTS`). Không đổi/xóa bảng, cột hiện có.
- Giữ nguyên localStorage `grammar_progress_v1`, `grammar_cfg_v1`, `grammar_why_*`, `exam_history_v1`, `exam_active_v1`, `exam_*_cfg`, IndexedDB `english_coach_exam/reviews`. Key mới: `learning_events_pending_v1`.
- Sao lưu/khôi phục: bảng mới nằm trong SQLite → đi theo `.db`/`.eatbackup`; `import_db` → `_reset_schema_flags()` đặt lại `learning_hub._SCHEMA_READY` → migration chạy lại. Đã test (CPython: backup API SQLite; Pyodide: `export_db` → `import_db`).
- `dashboard()` không đổi; `insights()` chỉ thêm `learning`.

## Test (chạy thật trong container, 07/12/2026)

| Lệnh | Kết quả | Ghi chú |
|---|---|---|
| `bash tools/test_all.sh` (= `npm test`) trước khi sửa | Đạt toàn bộ | baseline |
| `python3 -m py_compile bot/system/learning_hub.py bot/system/learning_hub_web.py pyshims/app_runtime.py` | Đạt | |
| `node --check` src/app.js, worker.js, inpage.js, grammar.js, exam*.js, learning_events.js | Đạt | trong `test_all.sh` (mọi file JS) |
| `python3 tools/test_learning_hub.py` | 94 passed, 0 failed | |
| `python3 tools/test_runtime_py.py` | Đạt | |
| `node tools/test_pyodide.mjs` | 65 passed, 0 failed | 51 cũ + 14 mới |
| `bash tools/test_all.sh` sau khi sửa | ✅ tất cả đều đạt | |
| `python3 tools/build.py bot` | Đạt – `www/` + `bot.zip` 0.4 MB (có `learning_hub*.py`) | cảnh báo sẵn có: thiếu `node_modules` AdMob |
| `python3 tools/e2e_learning_hub.py` | 29 passed, 0 failed | Chromium headless, Gemini giả |
| `python3 tools/e2e_contrast.py`, `e2e_backup.py` (17/17), `webcheck.py` | Đạt | |
| `python3 tools/e2e.py` | Dừng ở bước "VIP: IELTS & SAT" | **Lỗi có sẵn** – chạy trên bản gốc chưa sửa cũng dừng đúng bước này (test còn tìm nút `/webapp/vip` trong khi đợt 11 đã chuyển sang `/webapp/exam`). Các bước trước đó đều đạt. Ngoài phạm vi, chưa sửa |
| `python3 tools/e2e_ux.py` | 1 lỗi `friendlyError(429)` | **Lỗi có sẵn** – bản gốc cũng lỗi y hệt (câu thông báo 429 đã đổi ở đợt 11). Ngoài phạm vi |
| Capacitor sync / Gradle | **CHƯA XÁC MINH** | Container không có Android SDK/JDK |

## Rủi ro / chưa xác minh

- Chạy trên thiết bị Android thật và APK: CHƯA XÁC MINH.
- Exam: Review Center chưa lấy từng câu sai trong IndexedDB `reviews` (**CHƯA TÍCH HỢP**); hiện chỉ đề xuất luyện lại phần IELTS có band thấp nhất khi có ≥ 2 phần có điểm. Muốn làm: thêm adapter phía WebApp gửi ảnh chụp câu sai (id câu, dạng, phần) qua `/api/learning/state`.
- AI lesson (`lesson_history`) chỉ được tính khi `status='completed'`; bài học AI trong WebApp (IndexedDB `english_coach_vip_audio`) không có tiêu chí hoàn thành rõ → **CHƯA TÍCH HỢP** event.
- `lesson_review_queue` không được Learning Hub đánh dấu xong (chỉ đọc 14 ngày gần nhất) để không đổi hành vi module gốc.
- Ngưỡng ưu tiên/trọng số planner/confidence là heuristic sản phẩm, cần hiệu chỉnh theo dữ liệu dùng thật.
- 6000 từ: hạn mức từ mới thích ứng đọc qua `vocab6000.today_session` (cần dữ liệu từ vựng qua HTTP như `dashboard()`); lỗi → dùng mục tiêu ngày.
