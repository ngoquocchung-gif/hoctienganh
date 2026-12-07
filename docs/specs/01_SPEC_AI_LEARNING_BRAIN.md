# ĐẶC TẢ KỸ THUẬT NÂNG CẤP ENGLISH AI TUTOR

## AI Learning Brain · Unified Learning Record · Unified Review Center · AI Study Planner

- **Phiên bản đặc tả:** 1.0
- **Ngày:** 07/12/2026
- **Source baseline:** `hoctienganh-main(6).zip`
- **Mục tiêu:** nâng cấp app hiện tại theo hướng hệ thống học tiếng Anh cá nhân hóa, liên thông dữ liệu, không phá vỡ tính năng hoặc dữ liệu đang hoạt động.
- **Đối tượng triển khai:** Claude Code làm việc trực tiếp trong workspace dự án.

---

# 1. TÓM TẮT QUYẾT ĐỊNH KIẾN TRÚC

## 1.1. Quyết định chính

Xây dựng một tầng điều phối học tập chung, tên kỹ thuật đề xuất là `Learning Hub`, làm lõi cho trải nghiệm `AI Learning Brain`.

Learning Hub có trách nhiệm:

1. Thu nhận sự kiện hoàn thành hoạt động học từ các module.
2. Chuẩn hóa dữ liệu hoạt động theo một hợp đồng chung.
3. Đọc và tổng hợp dữ liệu năng lực, lỗi sai, nội dung đến hạn ôn từ các hệ thống hiện có.
4. Tạo trung tâm ôn tập tổng hợp nhưng không thay thế thuật toán ôn tập gốc của từng module.
5. Tạo kế hoạch học mỗi ngày dựa trên mục tiêu, thời lượng và dữ liệu thực tế.
6. Cung cấp dữ liệu thống nhất cho Trang chủ và Tiến độ.

**Không tạo một ứng dụng mới, không chuyển sang backend VPS, không bắt buộc đăng ký tài khoản, không viết lại các module học hiện tại.**

## 1.2. Những dữ liệu và module hiện có phải tái sử dụng

Source baseline đã có các thành phần sau:

| Thành phần | File / bảng | Vai trò hiện tại | Quyết định nâng cấp |
|---|---|---|---|
| Hồ sơ học viên | `bot/system/learner.py`, bảng `students`, `user_profiles`, `user_settings` | Trình độ, mục tiêu, cài đặt | Giữ nguyên, đọc làm đầu vào |
| Sự kiện học tập của gia sư | `bot/system/teacher_memory.py`, `learning_events` | Sự kiện về kiến thức/khái niệm trong các luồng gia sư | Tái sử dụng; không biến bảng này thành nơi chứa mọi attempt |
| Hồ sơ kỹ năng | `skill_profile`, `skill_evidence` | Điểm và bằng chứng kỹ năng | Tái sử dụng, chuẩn hóa nguồn evidence |
| Khái niệm cần học/ôn | `concept_progress` | Trạng thái hiểu, luyện tập, thành thạo, quên và lịch ôn | Tái sử dụng |
| Lỗi sai lặp lại | `mistake_patterns`, `mistakes` | Ghi nhận và theo dõi lỗi | Tái sử dụng |
| Từ vựng và ngữ pháp app chính | `learner.py`: `vocab`, `vocab_events`, `grammar_topics`, `grammar_events` | Tiến độ và kết quả | Tái sử dụng |
| Nghe, nói, viết | `listening_attempts`, `speaking_sessions`, `speaking_turns`, `writing_attempts` | Kết quả hoạt động | Tạo adapter đọc/ghi khi cần |
| Ôn tập | `bot/system/review_coach.py` | Số lượng và lịch ôn của app chính | Giữ thuật toán hiện tại |
| Từ vựng 6000 | `bot/system/vocab6000.py`, `vocab6000_smart.py` | Lộ trình, hoạt động, SRS/FSRS, lỗi sai | Tích hợp qua adapter; không nhân bản SRS |
| Ngữ pháp WebApp | `bot/webapp/grammar.js` | `localStorage` với `grammar_progress_v1`, `grammar_cfg_v1` | Bổ sung đồng bộ sự kiện sang Learning Hub |
| IELTS/SAT WebApp | `bot/webapp/exam_core.js`, `exam.js`, `exam_ielts.js`, `exam_sat.js` | `localStorage` và IndexedDB `english_coach_exam` | Đồng bộ kết quả khi bài thi/attempt kết thúc |
| Dashboard | `pyshims/app_runtime.py`: `dashboard()`, `insights()` | Tổng hợp dữ liệu cho app shell | Mở rộng tương thích ngược |
| Giao diện tiến độ | `src/app.js` – `Progress` | Hiển thị tổng quan, kỹ năng, tuần, điểm yếu, 6000 từ | Nâng cấp tại chỗ |

## 1.3. Lưu ý quan trọng đã xác minh trong source

- App là Android Capacitor WebView + JavaScript + Web Worker + Pyodide + SQLite trên thiết bị. Không có backend VPS bắt buộc.
- SQLite được lưu bền qua IDBFS. `LOCAL_USER_ID` là định danh người học cục bộ của app; không để client tự gửi `chat_id`/`user_id` tùy ý.
- `teacher_memory.py` đã có `learning_events`, `skill_evidence`, `skill_profile`, `concept_progress`, `mistake_patterns`.
- `skill_profile.score` hiện được cập nhật từ các mức outcome của bằng chứng kỹ năng, không được mặc định coi là điểm CEFR hoặc điểm thi chuẩn hóa.
- Tiến độ Ngữ pháp đang nằm trong `localStorage` (`grammar_progress_v1`) và code hiện tại gửi điểm qua `/api/vip/teacher/progress`. Route đó kiểm tra VIP trong `live_webapp.py`; không được phụ thuộc route VIP để ghi dữ liệu học cơ bản của người dùng miễn phí.
- Lịch sử IELTS/SAT nằm trong `localStorage` và IndexedDB `english_coach_exam`; phải đồng bộ khi hoàn thành attempt, không chỉ đọc SQLite.
- `dashboard()` đã đọc các bảng của app chính và `vocab6000`; `insights()` hiện là truy vấn chỉ đọc. Phải giữ các response field hiện có để không phá app shell.
- `review_coach` và module 6000 từ đã có logic ôn riêng. Learning Hub chỉ tổng hợp danh sách, ưu tiên và deep link; không tự tính lại lịch SRS gốc.
- `plan_driver.py` là cơ chế thử kế hoạch gọi AI / retry model-key; không phải AI Study Planner. Không sửa nhầm chức năng này.

---

# 2. MỤC TIÊU SẢN PHẨM

Sau nâng cấp, người học cần trả lời được 4 câu hỏi ngay trong app:

1. Hôm nay tôi cần học gì?
2. Tôi còn nội dung nào đến hạn ôn?
3. Tôi đang mạnh/yếu ở kỹ năng hoặc kiến thức nào?
4. Sau buổi học này, kế hoạch tiếp theo thay đổi ra sao?

## 2.1. Nguyên tắc thiết kế

- **Một người học, một hồ sơ cục bộ:** giữ kiến trúc hiện tại; chưa triển khai tài khoản/cloud sync.
- **Một cách ghi nhận hoạt động:** mọi module phát sự kiện theo cùng một hợp đồng.
- **Một nơi tổng hợp:** dashboard, review center và planner đọc cùng một lớp dịch vụ.
- **Giữ quyền sở hữu dữ liệu cho module gốc:** module 6000 từ vẫn quản lý FSRS/SRS của nó; Ngữ pháp vẫn giữ progress riêng trong giai đoạn chuyển tiếp; Exam vẫn giữ lịch sử bài thi và review detail trong IndexedDB.
- **Không bịa năng lực:** phân biệt trình độ người dùng tự chọn, kết quả placement, điểm bài tập và ước lượng kỹ năng.
- **AI là trợ lý, không phải nguồn chân lý:** kế hoạch cơ bản phải chạy không cần Gemini; AI không được tự bịa score hoặc CEFR.
- **Không tăng chi phí API vô ích:** không gọi AI chỉ để sinh danh sách task có thể xác định bằng quy tắc.
- **Tương thích ngược:** dữ liệu cũ phải giữ nguyên; API cũ phải tiếp tục hoạt động.

## 2.2. Ngoài phạm vi phiên bản này

- Đồng bộ dữ liệu qua cloud hoặc nhiều thiết bị.
- Tạo tài khoản người dùng / hệ thống đăng nhập.
- Viết lại toàn bộ app shell hoặc thiết kế lại toàn bộ UI.
- Thay thế thuật toán SRS/FSRS hiện tại.
- Khẳng định điểm số tự động là chứng chỉ CEFR/IELTS/SAT chính thức.
- Chấm phát âm cấp độ âm vị nếu model/công cụ hiện tại không cung cấp bằng chứng cần thiết.
- Thay đổi AdMob, RevenueCat, giá PRO hoặc chính sách kiếm tiền.
- Thay thế Gemini API key của người dùng hoặc thêm backend trả phí mới.

---

# 3. KIẾN TRÚC ĐÍCH

## 3.1. Sơ đồ tổng quát

```text
ANDROID / CAPACITOR WEBVIEW
│
├── Trang chủ / Học tập / Gia sư AI / Tiến độ / Cá nhân
│       └── src/app.js
│             ├── Home: CTA học hôm nay
│             ├── Learn: lối vào kế hoạch và ôn tập
│             └── Progress: năng lực + hoạt động + điểm yếu + kế hoạch
│
├── WEBAPP / FEATURE PRODUCERS
│       ├── Vocab 6000
│       ├── Grammar
│       ├── IELTS / SAT
│       ├── Listening / Speaking / Writing / Quiz
│       └── Teacher Live / AI Lessons
│             └── Gửi learning activity event khi hoàn thành hoạt động
│
├── APP BRIDGE / RPC
│       ├── src/worker.js
│       ├── pyshims/app_runtime.py
│       └── WebApp fetch('/api/learning/...') qua src/inpage.js
│
└── PYODIDE / PYTHON / SQLITE TRÊN THIẾT BỊ
        ├── Existing source-of-truth tables
        │     ├── learner tables
        │     ├── teacher_memory tables
        │     ├── review_coach tables
        │     └── vocab6000 tables
        │
        └── NEW: bot/system/learning_hub.py
              ├── ensure_schema() – migration chỉ thêm
              ├── record_activity() – ghi sự kiện idempotent
              ├── get_overview() – tổng hợp năng lực/hoạt động
              ├── get_review_queue() – gom nội dung đến hạn
              ├── build_daily_plan() – tạo kế hoạch
              ├── update_task_status() – cập nhật trạng thái
              └── adapters – đọc nguồn dữ liệu hiện có
```

## 3.2. Nguyên tắc ranh giới

- Python/SQLite là lớp điều phối và lưu các event đã chuẩn hóa.
- JavaScript/WebApp tiếp tục giữ dữ liệu UI, cache, nội dung bài và media hiện có.
- WebApp chỉ gửi event kết quả cần thiết; không gửi API key, audio blob, toàn bộ transcript hoặc thông tin nhạy cảm vào event stream.
- `learning_hub.py` không được import ngược UI/DOM.
- Không cho WebApp truyền `chat_id` tùy ý. Runtime xác định local learner ID phía server.
- Tất cả API phải kiểm tra payload, giới hạn kích thước và trả lỗi có cấu trúc.

---

# 4. THIẾT KẾ DỮ LIỆU

## 4.1. Quyết định: thêm event stream tổng hợp, không thay thế bảng hiện có

Tạo bảng mới `learning_activity_events` làm nhật ký sự kiện hoạt động đã chuẩn hóa. Bảng này không thay thế `learning_events` của teacher memory, `v6_events`, `grammar_progress_v1` hay dữ liệu bài thi gốc.

Mục đích của bảng mới là giúp các module có khác biệt cấu trúc vẫn cung cấp một dạng dữ liệu chung cho dashboard và planner.

### Schema đề xuất

```sql
CREATE TABLE IF NOT EXISTS learning_activity_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL,
    event_id TEXT NOT NULL,
    source_module TEXT NOT NULL,
    source_ref TEXT NOT NULL DEFAULT '',
    activity_type TEXT NOT NULL,
    skill TEXT NOT NULL DEFAULT 'general',
    target_type TEXT NOT NULL DEFAULT '',
    target_key TEXT NOT NULL DEFAULT '',
    outcome TEXT NOT NULL DEFAULT 'completed',
    score REAL,
    max_score REAL,
    duration_seconds REAL,
    level TEXT NOT NULL DEFAULT '',
    metadata_json TEXT NOT NULL DEFAULT '{}',
    occurred_at REAL NOT NULL,
    created_at REAL NOT NULL,
    UNIQUE(chat_id, event_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_event_source_ref
ON learning_activity_events(chat_id, source_module, source_ref)
WHERE source_ref <> '';

CREATE INDEX IF NOT EXISTS idx_learning_events_time
ON learning_activity_events(chat_id, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_learning_events_skill_time
ON learning_activity_events(chat_id, skill, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_learning_events_source
ON learning_activity_events(chat_id, source_module, occurred_at DESC);
```

Ghi chú triển khai:

- Có thể tinh chỉnh schema sau khi Claude kiểm tra source_ref thực tế, nhưng phải giữ idempotency.
- Nếu một event không có source_ref ổn định, client tạo `event_id` UUID và gửi đúng một lần sau thao tác hoàn thành. Retry phải dùng lại event_id cũ.
- Không sử dụng event mới để ghi một attempt nhiều lần khi người dùng mở lại trang.
- `metadata_json` chỉ chứa dữ liệu nhỏ, có whitelist. Không lưu audio/video/blob, API key, token, mật khẩu, transcript đầy đủ hoặc dữ liệu nhạy cảm.
- Số điểm có thể để null. Không biến mọi kết quả thành thang 100 nếu nguồn gốc dùng thang khác.
- `occurred_at` là Unix timestamp giây; UI định dạng theo múi giờ thiết bị.

### Danh mục trường chuẩn

| Trường | Ý nghĩa | Ví dụ |
|---|---|---|
| `event_id` | ID duy nhất/idempotency | UUID |
| `source_module` | Module phát sự kiện | `grammar`, `exam_ielts`, `vocab6000`, `teacher_live` |
| `source_ref` | ID nguồn để chống ghi trùng | `attempt-id`, `topic-id:timestamp` |
| `activity_type` | Loại hoạt động | `lesson_complete`, `quiz_submit`, `review`, `exam_complete` |
| `skill` | Kỹ năng chuẩn hóa | `vocabulary`, `grammar`, `listening`, `speaking`, `reading`, `writing`, `pronunciation`, `general` |
| `target_type` | Loại nội dung | `word`, `grammar_topic`, `lesson`, `exam`, `mistake`, `speaking_topic` |
| `target_key` | Khóa nội dung | ID hoặc key ổn định |
| `outcome` | Kết quả | `correct`, `incorrect`, `partial`, `completed`, `struggled`, `skipped` |
| `score` | Điểm thực tế | số hoặc null |
| `max_score` | Điểm tối đa của cùng thang | số hoặc null |
| `duration_seconds` | Thời gian hoạt động | số hoặc null |
| `level` | CEFR nếu nguồn xác định | `A2`, `B1`; nếu không thì chuỗi rỗng |
| `metadata_json` | Chi tiết nhỏ, không nhạy cảm | `{ "correct_count": 8, "question_count": 10 }` |

## 4.2. Bảng lưu kế hoạch học

Tạo hai bảng mới, migration idempotent:

```sql
CREATE TABLE IF NOT EXISTS learning_plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    chat_id INTEGER NOT NULL,
    plan_date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    daily_minutes INTEGER NOT NULL DEFAULT 20,
    goal TEXT NOT NULL DEFAULT '',
    algorithm_version TEXT NOT NULL DEFAULT '1',
    settings_json TEXT NOT NULL DEFAULT '{}',
    summary TEXT NOT NULL DEFAULT '',
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL,
    UNIQUE(chat_id, plan_date)
);

CREATE TABLE IF NOT EXISTS learning_plan_tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    task_key TEXT NOT NULL,
    source_module TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    skill TEXT NOT NULL DEFAULT 'general',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    estimated_minutes INTEGER NOT NULL DEFAULT 5,
    priority REAL NOT NULL DEFAULT 0,
    deep_link TEXT NOT NULL DEFAULT '',
    target_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'pending',
    completed_event_id TEXT NOT NULL DEFAULT '',
    created_at REAL NOT NULL,
    updated_at REAL NOT NULL,
    UNIQUE(plan_id, task_key),
    FOREIGN KEY(plan_id) REFERENCES learning_plans(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_learning_plan_tasks_status
ON learning_plan_tasks(plan_id, status, priority DESC);
```

Nếu SQLite runtime không bật foreign key ở một số đường import cũ, không được dựa riêng vào cascade để dọn dữ liệu. Kiểm thử rõ ràng.

## 4.3. Bản ghi cấu hình Study Planner

Có thể dùng `learning_plans.settings_json` để lưu cấu hình snapshot. Nếu cần lưu tùy chọn lâu dài, tạo thêm `learning_plan_settings` với khóa theo `chat_id`. Không ghi đè `daily_goal` hiện có vì trường này đang có ý nghĩa riêng trong app.

Cấu hình tối thiểu:

- `daily_minutes`: 10, 15, 20, 30, 45, 60.
- `goal`: đọc từ hồ sơ hiện tại; người dùng có thể chọn mục tiêu ưu tiên cho planner.
- `focus_skills`: danh sách kỹ năng cần tập trung, có thể rỗng.
- `include_new_learning`: true/false.
- `include_review`: true/false.

Mặc định an toàn: 20 phút/ngày khi chưa có cấu hình; phải cho phép người dùng đổi trong giao diện.

## 4.4. Migration và tương thích

- Thêm bảng qua `CREATE TABLE IF NOT EXISTS` hoặc migration có version riêng.
- Không đổi tên/xóa bảng hay cột hiện có.
- Không đổi `localStorage` key cũ hoặc IndexedDB database/store/keyPath hiện tại.
- Không di chuyển dữ liệu lịch sử hàng loạt trong lần nâng cấp đầu tiên.
- `learning_activity_events` chỉ nhận các event mới và những event cũ có thể đọc lại một cách an toàn, không tự suy đoán điểm lịch sử.
- Test chạy migration hai lần liên tiếp phải cho cùng schema.
- Test backup/restore phải giữ nguyên event, plan và task mới.

---

# 5. HỢP ĐỒNG SERVICE / API

Tên API có thể điều chỉnh để khớp runtime thực tế, nhưng logic và payload phải được giữ.

## 5.1. Python service

Tạo `bot/system/learning_hub.py` với API hàm tối thiểu:

```python
ensure_schema(c=None)
record_activity(chat_id, payload) -> dict
get_overview(chat_id, days=7) -> dict
get_review_queue(chat_id, limit=50) -> dict
build_daily_plan(chat_id, plan_date=None, daily_minutes=None, force=False) -> dict
get_daily_plan(chat_id, plan_date=None) -> dict
update_task_status(chat_id, task_id, status, completed_event_id='') -> dict
```

Đây là hợp đồng mục tiêu. Claude phải kiểm tra import graph và vòng đời database trước khi chọn nơi gọi `ensure_schema()`.

## 5.2. Ghi hoạt động – POST `/api/learning/activity`

Payload mẫu:

```json
{
  "event_id": "uuid-generated-on-client",
  "source_module": "grammar",
  "source_ref": "present-perfect:attempt-123",
  "activity_type": "topic_practice_complete",
  "skill": "grammar",
  "target_type": "grammar_topic",
  "target_key": "present-perfect",
  "outcome": "completed",
  "score": 82,
  "max_score": 100,
  "duration_seconds": 240,
  "level": "B1",
  "metadata": {
    "correct_count": 8,
    "question_count": 10
  },
  "occurred_at": 1796600000
}
```

Response mẫu:

```json
{
  "ok": true,
  "saved": true,
  "duplicate": false,
  "event_id": "uuid-generated-on-client"
}
```

Yêu cầu:

- Client không truyền `chat_id`; backend lấy `LOCAL_USER_ID`.
- Validate `source_module`, `activity_type`, `skill`, `outcome`, numeric range, độ dài chuỗi và metadata.
- Retry trùng event phải trả `ok: true`, `duplicate: true`, không tăng số liệu lần nữa.
- API nội bộ của app phải dùng đúng cơ chế session/header hiện có. Không mở endpoint public không xác thực.
- Không đặt endpoint này sau `billing.is_vip`. Ghi nhận tiến độ học cơ bản phải dùng được cả người miễn phí.
- Không tái sử dụng route VIP `/api/vip/teacher/progress` làm API chung.

## 5.3. Tổng quan – RPC hoặc GET `/api/learning/overview`

Nên mở rộng `dashboard()` / `insights()` để giữ tương thích, hoặc tạo service mới rồi cho hàm cũ gọi vào.

Response mục tiêu:

```json
{
  "ok": true,
  "generated_at": 1796600000,
  "profile": {
    "current_level": "A2",
    "target_level": "B1",
    "goal": "conversation",
    "assessed_level": null,
    "assessed_level_source": null
  },
  "skills": {
    "speaking": {
      "score": 63,
      "estimated_level": "A2",
      "evidence_count": 5,
      "confidence": "medium",
      "updated_at": 1796590000
    }
  },
  "activity": {
    "days": 7,
    "active_days": 4,
    "by_skill": {},
    "by_module": {}
  },
  "review": {
    "total_due": 12,
    "by_module": {}
  },
  "weak_areas": [],
  "data_coverage": {
    "grammar": "connected",
    "exam": "connected",
    "vocab6000": "connected",
    "speaking": "partial"
  }
}
```

Response chỉ là schema minh họa; field cũ của `dashboard()` / `insights()` không được xóa hoặc đổi kiểu.

## 5.4. Review queue

Dữ liệu mỗi mục ôn tối thiểu:

```json
{
  "item_id": "grammar:present-perfect",
  "source_module": "grammar",
  "skill": "grammar",
  "title": "Present Perfect",
  "reason": "due",
  "priority": 80,
  "due_at": 1796600000,
  "deep_link": "/webapp/grammar#/review",
  "target": { "topic_id": "present-perfect" }
}
```

- `reason`: `due`, `weak_area`, `recent_error`, `recommended`.
- `deep_link` chỉ trỏ tới route đã xác minh trong source.
- Mỗi module có adapter riêng.
- Nếu một module không truy cập được thì trả lỗi ở đúng nhóm, không làm hỏng toàn response.
- Không hiển thị số lượng ôn giả tạo khi không có dữ liệu.

## 5.5. Study Plan API

Các thao tác:

- Lấy kế hoạch hôm nay.
- Tạo kế hoạch hôm nay nếu chưa có.
- Tạo lại khi người dùng yêu cầu rõ ràng.
- Đánh dấu task hoàn thành/bỏ qua/đang học.
- Liên kết task với `event_id` sau khi module phát event.

Plan generation phải idempotent: gọi lại cùng ngày không tạo nhiều plan/task trùng. Mặc định không tự ghi đè task đã hoàn thành.

---

# 6. THIẾT KẾ ADAPTER THEO MODULE

Claude phải mở source từng module trước khi sửa. Bảng sau là phạm vi xuất phát, không thay thế việc truy vết caller/callee thực tế.

| Module | Nguồn dữ liệu hiện tại | Điểm phát event mục tiêu | Điều kiện ghi |
|---|---|---|---|
| Từ vựng app chính | `vocab_events`, `vocab` | Khi một lượt quiz/review hoàn tất | Có kết quả thực; không phát event cho render/mở thẻ |
| Ngữ pháp app chính | `grammar_events`, `grammar_topics` | Khi submit bài hoặc review | Chỉ một event/lượt hoàn thành |
| Listening | `listening_attempts` | Khi attempt hoàn tất | Ghi kết quả cuối, thời lượng nếu có |
| Speaking | `speaking_sessions`, `speaking_turns` | Khi session/challenge kết thúc | Không biến mỗi partial turn thành một lần đánh giá toàn kỹ năng |
| Writing | `writing_attempts` | Khi nộp bài | Giữ điểm gốc/tiêu chí riêng; không quy đổi mù sang CEFR |
| Teacher Live | `teacher_sessions`, `skill_evidence`, `mistake_patterns` | Khi có đánh giá đủ tin cậy/kết thúc session | Không ghi trùng với evidence hiện có |
| Vocab 6000 | `v6_events`, `v6_errors`, `v6_fsrs`, `v6_progress` và API WebApp | Sau hoạt động học/ôn hoàn tất | Dùng event/adapter; không nhân bản lịch FSRS |
| Grammar WebApp A1–C2 | `localStorage grammar_progress_v1` | Trong hàm ghi kết quả `record()` sau khi lưu progress | Gửi event tới API local miễn phí; giữ localStorage làm nguồn cũ trong chuyển tiếp |
| IELTS/SAT | `EX.history`, IndexedDB `english_coach_exam` | `finishExam()` sau khi tính điểm cuối và lưu review | Chỉ ghi một event khi attempt hoàn thành; không ghi lúc autosave/thoát tạm |
| AI lesson | `lesson_history`, `shared_lessons`, kho chat | Khi bài học/lesson được đánh dấu hoàn tất (nếu có tiêu chí rõ) | Không coi việc mở bài là đã học xong |

## 6.1. Xử lý IELTS/SAT

- IELTS section có thể có nhiều kỹ năng; lưu một event cho từng section có kết quả, cùng `source_ref` có hậu tố ổn định theo section, hoặc một event exam tổng kèm metadata section. Claude chọn sau khi đọc cấu trúc kết quả thật.
- SAT cần giữ riêng R&W và Math; không ép SAT Math vào kỹ năng tiếng Anh.
- Điểm SAT và IELTS vẫn lưu theo thang gốc; bảng event hỗ trợ `score` và `max_score`, nhưng không dùng điểm này làm điểm kỹ năng tổng hợp nếu không có adapter có căn cứ.
- Không tuyên bố điểm mô phỏng là kết quả thi chính thức.

## 6.2. Xử lý Ngữ pháp WebApp

- Giữ nguyên `grammar_progress_v1` và `grammar_cfg_v1`.
- Thêm gọi API local sau khi `record()` lưu thành công.
- Không dùng route VIP để ghi tiến độ cơ bản.
- Nếu API local lỗi/offline, không làm hỏng bài học; lưu event pending ở localStorage/IndexedDB với ID ổn định và retry có giới hạn khi app sẵn sàng.
- Khi retry phải dùng cùng `event_id`, tránh ghi trùng.

## 6.3. Xử lý WebApp exam

- Chỉ đồng bộ sau khi `finishExam()` đã hoàn tất và ghi vào history/reviews.
- Phải đảm bảo kết quả được ghi một lần ngay cả khi hàm bị gọi lại hoặc app resume.
- Nếu API local tạm lỗi, giữ pending event ở local storage; không sửa/xóa dữ liệu attempt gốc.

---

# 7. UNIFIED REVIEW CENTER

## 7.1. Mục tiêu

Tạo một danh sách tổng hợp tất cả nội dung người học nên ôn, có thứ tự ưu tiên và đường dẫn mở đúng module gốc.

## 7.2. Nguồn dữ liệu

1. `review_coach` – nội dung đến hạn của app chính.
2. `teacher_memory.due_reviews()` / `review_items()` – lỗi và khái niệm cần ôn.
3. Vocab 6000 – due list từ SRS/FSRS module.
4. Grammar WebApp – `grammar_progress_v1` được đồng bộ hoặc snapshot sang service.
5. Exam – lỗi/câu hỏi đánh dấu review từ các attempt đã lưu, nếu dữ liệu hiện có hỗ trợ xác định chính xác.

## 7.3. Nguyên tắc ưu tiên

Mức ưu tiên là heuristic sản phẩm, phải ghi rõ trong code/tài liệu và có test:

1. Nội dung đã đến hạn.
2. Lỗi có tác động cao, lặp lại nhiều lần.
3. Nội dung vừa trả lời sai hoặc quên.
4. Nội dung kỹ năng đang yếu nhưng có đủ evidence.
5. Nội dung mới được đề xuất để cân bằng kỹ năng.

Không đưa một mục vào hàng đợi chỉ vì AI suy đoán. Phải có nguồn dữ liệu và lý do hiển thị.

## 7.4. Tương tác

- Tab lọc: Tất cả / Từ vựng / Ngữ pháp / Nghe / Nói / Viết / Lỗi sai / Luyện thi.
- Nhóm: Đến hạn / Cần cải thiện / Đề xuất.
- Mỗi item có tên, lý do, module gốc, thời lượng ước tính nếu có và nút bắt đầu.
- Bấm vào mở đúng route hiện có.
- Khi học xong, module gốc cập nhật tiến độ và event; Review Center đọc lại trạng thái mới.
- Không đánh dấu mastered chỉ vì người dùng bấm mở task.

## 7.5. Không làm

- Không xóa trạng thái SRS của module gốc.
- Không tự tạo chu kỳ ôn mới song song.
- Không gộp hai item trùng target/source nếu không có khóa xác định.
- Không hiển thị item không có deep link hợp lệ như thể có thể mở được.

---

# 8. AI STUDY PLANNER

## 8.1. Mục tiêu

Tạo kế hoạch mỗi ngày dựa trên:

- Mục tiêu học của người dùng.
- Trình độ đang đặt trong hồ sơ.
- Thời lượng học mỗi ngày.
- Nội dung đến hạn ôn.
- Kỹ năng có bằng chứng yếu.
- Hoạt động gần đây và lịch sử hoàn thành.
- Module có sẵn và có thể mở được.

## 8.2. Cách lập kế hoạch

**Phiên bản đầu tiên dùng thuật toán xác định (deterministic), không bắt buộc gọi Gemini.**

Quy tắc đề xuất:

1. Tạo danh sách candidate từ Review Center.
2. Ưu tiên due items trước.
3. Chọn thêm tối đa 1–2 hoạt động củng cố kỹ năng yếu.
4. Nếu còn thời gian, đưa vào một hoạt động mới theo mục tiêu người dùng.
5. Không vượt quá `daily_minutes` quá nhiều; cho phép sai số tối đa 10% hoặc 2 phút (lấy ngưỡng lớn hơn).
6. Giới hạn số task để người học không bị quá tải; mặc định 3–5 task.
7. Nếu thiếu dữ liệu, tạo kế hoạch khởi động cân bằng và ghi rõ đây là kế hoạch tạm thời.
8. Nếu user chưa có API key hoặc offline, planner vẫn phải chạy.

Tỷ trọng ưu tiên có thể bắt đầu bằng heuristic: due/review 40%, weakness 30%, user goal 20%, new learning 10%. Đây là trọng số sản phẩm để thử nghiệm, không phải kết quả khoa học; phải để trong cấu hình nội bộ và dễ hiệu chỉnh.

## 8.3. AI tùy chọn

AI có thể tạo một lời giải thích ngắn vì sao kế hoạch được đề xuất hoặc gợi ý cách duy trì động lực. AI không được:

- Tự tạo task không tồn tại trong module.
- Tự đặt điểm kỹ năng/CEFR.
- Thay đổi lịch SRS.
- Đánh dấu task hoàn thành.
- Ghi đè kế hoạch đã hoàn thành.

Nếu AI trả JSON sai hoặc lỗi quota, dùng nội dung template và kế hoạch deterministic.

## 8.4. Cập nhật kế hoạch

- Hoàn thành task: liên kết event vào task, chuyển trạng thái completed.
- Bỏ qua: lưu `skipped`, không tự coi là thất bại học tập.
- Chưa hoàn thành cuối ngày: đóng plan ngày đó với trạng thái phù hợp; hôm sau tạo plan mới từ dữ liệu hiện tại.
- Người dùng yêu cầu tạo lại: bảo toàn task đã hoàn thành, chỉ thay task còn pending/in_progress sau khi xác nhận hành động ở UI.
- Không tự sinh lại vô hạn khi refresh trang.

---

# 9. HỒ SƠ NĂNG LỰC VÀ BÁO CÁO

## 9.1. Phân biệt các loại trình độ/điểm

UI phải tách biệt:

- `current_level`: trình độ do người dùng chọn trong hồ sơ.
- `target_level`: mục tiêu người dùng chọn.
- `assessed_level`: kết quả từ placement/test có phương pháp và nguồn.
- `skill_profile.score`: điểm tổng hợp evidence của hệ thống hiện tại, không phải chứng chỉ CEFR.
- `exam_score`: điểm bài thi/attempt theo thang riêng.

Không tự ghi đè trình độ người dùng chọn bằng score của một quiz ngắn.

## 9.2. Mỗi kỹ năng hiển thị

- Điểm/ước lượng nếu có dữ liệu hợp lệ.
- Mức confidence: `insufficient`, `low`, `medium`, `high`.
- Số evidence thực tế.
- Lần cập nhật gần nhất.
- Nguồn: Grammar, IELTS, Teacher Live, Vocab 6000…
- Gợi ý hành động có thể truy cập.

Mức confidence là heuristic nội bộ, phải giải thích rõ và không trình bày như đánh giá chuẩn học thuật. Có thể dùng số evidence và số ngày/nguồn khác nhau; Claude cần ghi rõ quy tắc thực tế trong code/docs.

## 9.3. Báo cáo tuần/tháng

- Số ngày hoạt động.
- Thời gian học chỉ khi có dữ liệu duration đáng tin.
- Số hoạt động theo module/kỹ năng.
- Số nội dung ôn đến hạn/đã hoàn thành.
- Kỹ năng tiến bộ dựa trên evidence so sánh được.
- Lỗi sai lặp lại và xu hướng giải quyết.
- Kế hoạch tuần tới.

Không suy ra thời gian học từ số lần mở màn hình. Không gọi một kỹ năng là “tiến bộ” nếu không có hai mốc evidence cùng thang đo hoặc chỉ số tương thích.

---

# 10. GIAO DIỆN VÀ VỊ TRÍ TÍCH HỢP

## 10.1. Giữ nguyên 5 khu vực chính

1. Trang chủ.
2. Học tập.
3. Gia sư AI.
4. Tiến độ.
5. Cá nhân.

Không thêm tab thứ sáu trong phiên bản này.

## 10.2. Trang chủ

- Không khôi phục lại các thẻ/khu vực đã chủ động bỏ trong redesign gần đây nếu không có lý do UX rõ ràng.
- Có thể dùng CTA `#ctaToday` hiện có để dẫn đến hoạt động đầu tiên trong Study Plan.
- Nếu thêm summary, chỉ thêm một khối gọn và kiểm tra màn nhỏ; không làm trang chủ quá dài.

## 10.3. Học tập

- Bổ sung entry point rõ ràng vào `Kế hoạch hôm nay` và `Ôn tập tổng hợp`.
- Đặt ở khu vực lộ trình hoặc lối tắt phù hợp hiện hữu.
- Không tạo thêm 8–10 tile mới.

## 10.4. Tiến độ

Mở rộng `Progress.render()` hiện có, giữ các phần cũ:

- Tổng quan.
- Năng lực theo kỹ năng.
- Hoạt động 7 ngày.
- Điểm cần cải thiện.
- Lộ trình 6000 từ.

Bổ sung:

- Độ tin cậy/nguồn của năng lực.
- Ôn tập tổng hợp.
- Tóm tắt kế hoạch hôm nay/tuần.
- Nút truy cập chi tiết.

Không hiển thị chart hoặc KPI khi không có dữ liệu. Có empty state dễ hiểu.

## 10.5. Thiết kế UI

- Tôn trọng design token và CSS hiện tại.
- Responsive Android màn hình hẹp.
- Không dùng màu chỉ để trang trí trạng thái; phải có text/label.
- Không làm các tiến độ dạng phần trăm khi mẫu số không rõ.
- Loading, empty, offline, error và retry state phải có.
- Không được để API fail làm trắng màn Tiến độ.

---

# 11. AN TOÀN, QUYỀN RIÊNG TƯ VÀ CHI PHÍ

- Dữ liệu Learning Hub ở SQLite cục bộ và nằm trong backup DB hiện tại.
- Không gửi dữ liệu học tập lên dịch vụ ngoài nếu người dùng không thực hiện một tác vụ AI cần gửi dữ liệu đó.
- Không lưu API key trong bảng event/plan.
- Không log payload có key, token, transcript, audio hay nội dung cá nhân nhạy cảm.
- Dùng whitelist metadata; giới hạn JSON size và chuỗi.
- Không cho API client chọn `chat_id`.
- Không tạo thêm quyền Android.
- Không thêm package/service trả phí.
- Không gọi Gemini để tổng hợp dashboard, đếm hoạt động hoặc lập task cơ bản.
- Bất kỳ lời giải thích AI nào phải có fallback khi offline/quota.

---

# 12. KẾ HOẠCH TRIỂN KHAI THEO PHASE

## Phase 0 – Baseline audit và thiết kế tích hợp

Mục tiêu: xác minh code thực tế trước khi sửa.

Công việc:

1. Đọc `CLAUDE.md` và toàn bộ 4 file trong `context/`.
2. Kiểm tra `git status`, source baseline, test baseline.
3. Truy vết cách `learner.init_db()` khởi tạo schema và `teacher_memory.ensure_schema()`.
4. Truy vết event producer/consumer của từng module.
5. Xác minh route local trong `app_runtime` và `live_webapp`; phân biệt route VIP.
6. Lập mapping field và deep link.
7. Ghi rõ điểm chưa xác minh.

Đầu ra: `docs/AI_LEARNING_BRAIN_AUDIT.md`.

Điều kiện qua phase: chưa sửa source nghiệp vụ khi chưa có bản đồ luồng và migration plan.

## Phase 1 – Learning Hub data/service

Công việc:

1. Thêm `bot/system/learning_hub.py`.
2. Thêm schema `learning_activity_events`, `learning_plans`, `learning_plan_tasks` hoặc điều chỉnh hợp lý sau audit.
3. Tạo migration idempotent.
4. Tạo validate/normalize/event idempotency.
5. Tạo overview/review/plan service với adapter riêng.
6. Thêm test migration, duplicate event, invalid payload, missing module tables.

Điều kiện qua phase:

- Migration chạy hai lần không lỗi.
- Dữ liệu cũ không đổi.
- Duplicate event không tăng count.
- Một adapter lỗi không làm chết service toàn cục.

## Phase 2 – Kết nối module phát sinh hoạt động

Ưu tiên:

1. Grammar WebApp.
2. IELTS/SAT WebApp.
3. Vocab 6000.
4. Vocabulary/grammar/listening/speaking/writing app chính.
5. Teacher Live và AI lesson khi có outcome đủ rõ.

Công việc:

- Tạo client helper gửi event/retry.
- Event được phát sau thao tác hoàn thành, không phát khi render hoặc autosave.
- Dùng source_ref/event_id ổn định.
- Giữ dữ liệu gốc và fallback offline.
- Không route qua API VIP cho chức năng học cơ bản.

Điều kiện qua phase:
- Mỗi module tạo đúng một event cho một lần hoàn thành.
- Có test retry/offline/idempotency.
- Existing lesson/attempt history vẫn hoạt động.

## Phase 3 – Unified Review Center

Công việc:

1. Adapter đọc due counts/list từ từng module.
2. Tạo queue chuẩn hóa.
3. Sắp xếp ưu tiên dựa trên dữ liệu thật.
4. Thêm deep link đã xác minh.
5. Tạo UI gọn và filter cơ bản.
6. Refresh queue sau khi người học quay lại từ module.

Điều kiện qua phase:
- Không tạo SRS thứ hai.
- Due item không bị mất hoặc tự đánh dấu hoàn thành.
- Link mở đúng module.
- Module lỗi không làm mất queue ở module khác.

## Phase 4 – AI Study Planner

Công việc:

1. Thiết lập daily_minutes và mục tiêu.
2. Xây candidate tasks từ review queue + weak skills + goal.
3. Xếp hạng và phân bổ thời gian deterministic.
4. Lưu plan/task trong SQLite.
5. Cập nhật trạng thái khi event hoàn thành.
6. Tạo lại plan có bảo toàn task đã hoàn thành.
7. AI explanation tùy chọn, fallback deterministic.

Điều kiện qua phase:
- Một ngày chỉ có một plan active.
- Không lặp task khi refresh.
- Không vượt budget ngoài dung sai.
- Không cần Gemini key vẫn lập được kế hoạch.

## Phase 5 – Hồ sơ năng lực / dashboard / UI

Công việc:

1. Mở rộng `dashboard()`/`insights()` không phá field cũ.
2. Dùng `skill_profile` và `skill_evidence` theo đúng ý nghĩa hiện có.
3. Hiển thị data coverage/confidence.
4. Mở rộng Progress và entry point ở Home/Learn.
5. Empty/offline/error states.
6. Kiểm tra theme sáng/tối và responsive.

Điều kiện qua phase:
- Không bịa level/score.
- Không hiển thị điểm kỹ năng khi chưa đủ dữ liệu.
- Các khu vực cũ vẫn hiện đúng.

## Phase 6 – Kiểm thử, cập nhật context và đóng gói

- Test Python syntax, JS syntax.
- Unit tests mới.
- Existing `npm test`.
- Pyodide runtime tests.
- Browser/e2e tests nếu môi trường có Playwright.
- Build web bằng `python3 tools/build.py bot`.
- Capacitor sync/build Android nếu có SDK/JDK.
- Test backup/restore và migration trên bản DB fixture copy.
- Cập nhật `context/APP_CODE_MAP.md`, `context/AI_CONTEXT_CORE.md`, README/docs liên quan.
- Cập nhật changelog/implementation log.
- Tạo ZIP toàn bộ source project theo `context/PROJECT_RULES.md`.

---

# 13. KIỂM THỬ VÀ TIÊU CHÍ NGHIỆM THU

## 13.1. Database/migration

- DB mới: tạo schema thành công.
- DB cũ: migration thành công, dữ liệu hiện hữu giữ nguyên.
- Chạy migration 2–3 lần: không lỗi, không nhân bản index/bảng.
- Backup rồi restore: learning event/plan/task được phục hồi.
- Không tạo đường migration phá hủy.

## 13.2. Event ingestion

- Payload hợp lệ lưu thành công.
- Payload thiếu/invalid bị từ chối có thông báo.
- Gửi cùng event_id 2 lần: chỉ có một record.
- Client gửi chat_id giả: bị bỏ qua/từ chối; backend vẫn dùng local learner.
- Metadata quá lớn hoặc có trường cấm: bị loại/giới hạn.

## 13.3. Module integration

- Grammar practice: lưu local progress và gửi activity event.
- Grammar offline/API error: bài học vẫn hoàn thành, event pending có retry.
- IELTS complete: event một lần; autosave không sinh event.
- SAT complete: giữ domain Math và R&W riêng; không trộn thành skill tiếng Anh tổng hợp.
- Vocab 6000: thống kê không tạo duplicate, không thay lịch FSRS.
- Teacher Live: không nhân đôi skill evidence.

## 13.4. Review Center

- Gộp due item từ các nguồn hiện có.
- Có lỗi ở một nguồn không chặn nguồn khác.
- Bấm deep link mở đúng route.
- Task không được đánh dấu mastered chỉ vì mở.

## 13.5. Study Planner

- Plan có thể tạo không cần API key/mạng.
- Lặp GET/generate không tạo duplicate.
- Task completed vẫn completed sau refresh.
- Task skipped không bị tính là completed.
- Task budget hợp lý với daily_minutes.
- Tái lập kế hoạch bảo toàn task đã hoàn thành.

## 13.6. UI và tương thích

- 5 tab hiện tại không đổi.
- Home/Learn/Progress không lỗi khi dữ liệu rỗng.
- API cũ `dashboard`/`insights` vẫn tương thích.
- Không có lỗi console/worker mới.
- Không làm hỏng route WebApp, Android Back hoặc iframe bridge.

## 13.7. Build/test

Phải chạy và ghi kết quả thực tế, tối thiểu:

```bash
python3 -m py_compile bot/system/learning_hub.py
node --check src/app.js
node --check src/inpage.js
python3 tools/test_runtime_py.py
npm test
python3 tools/build.py bot
```

Ngoài ra chạy test mới được thêm cho Learning Hub. Nếu `npm test` hoặc build timeout/fail do môi trường, phải ghi đúng command, output/lỗi và không tuyên bố đạt.

---

# 14. FILE VÀ KHU VỰC DỰ KIẾN CÓ THỂ THAY ĐỔI

Danh sách định hướng, Claude phải xác minh trước khi sửa:

### Có thể tạo mới

- `bot/system/learning_hub.py`
- `tools/test_learning_hub.py`
- Có thể thêm test JS cho event helper / event pending queue.
- Có thể thêm UI/API resource nếu audit chứng minh cần.
- `docs/AI_LEARNING_BRAIN_AUDIT.md`
- `docs/AI_LEARNING_BRAIN_IMPLEMENTATION.md`

### Có thể sửa

- `bot/system/learner.py` – chỉ khi cần tích hợp schema/bootstrap; thay đổi tối thiểu.
- `bot/system/live_webapp.py` hoặc module route phù hợp – API local mới, không VIP-gated.
- `pyshims/app_runtime.py` – RPC overview/plan/queue và compatibility.
- `src/worker.js` – chỉ nếu cần RPC mới, giữ protocol hiện tại.
- `src/inpage.js` – chỉ khi event helper/bridge cần bổ sung.
- `src/app.js` – Home/Learn/Progress.
- `bot/webapp/grammar.js` – event producer.
- `bot/webapp/exam.js` / `exam_core.js` / `exam_ielts.js` / `exam_sat.js` – event producer đúng thời điểm hoàn tất.
- Module Vocab 6000 liên quan sau audit.
- `tools/test_all.sh` – thêm test mới vào suite.
- `context/AI_CONTEXT_CORE.md`, `context/APP_CODE_MAP.md`, `README.md` hoặc docs tương ứng.

### Không sửa tùy tiện

- `src/backup_pack.js`, `src/worker.js` protocol, `tools/build.py`, `android/`, `src/tokens.css`.
- Không chỉnh binary/vendored/Generated files trực tiếp nếu có source tái tạo.
- Không xóa database cũ, localStorage keys cũ, IndexedDB stores cũ.

---

# 15. ĐẦU RA BẮT BUỘC

Sau khi triển khai xong, workspace cần có:

1. Source code Learning Hub.
2. Event integration cho các module đã xác minh và có thể hoàn thành an toàn.
3. Unified Review Center.
4. AI Study Planner deterministic với AI explanation tùy chọn.
5. Hồ sơ năng lực/Progress Dashboard mở rộng.
6. Migration không phá dữ liệu.
7. Test mới + kết quả test hiện có.
8. Tài liệu audit/implementation.
9. `context/APP_CODE_MAP.md` và `context/AI_CONTEXT_CORE.md` đã cập nhật nếu trách nhiệm/luồng/schema thay đổi.
10. ZIP toàn bộ source đã cập nhật và kiểm tra mở được.

Nếu một module không thể tích hợp an toàn trong snapshot hiện tại, không tạo adapter giả. Ghi rõ `CHƯA TÍCH HỢP`, lý do, file/luồng còn thiếu và cách hoàn thiện ở đợt sau.

---

# 16. NGUYÊN TẮC KẾT LUẬN

Thành công không được đo bằng số file mới hoặc số dòng code. Thành công được đo bằng việc người học thực sự có một hệ thống thống nhất: hoạt động học được ghi nhận đúng, dữ liệu cũ được giữ nguyên, nội dung đến hạn được gom đúng, kế hoạch học có thể thực thi và báo cáo không bịa năng lực.
