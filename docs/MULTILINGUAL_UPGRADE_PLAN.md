# Kế hoạch nâng cấp đa ngôn ngữ — Audit giai đoạn 0

Tài liệu này là kết quả **Giai đoạn 0 (Audit và lập bản đồ)** của master prompt "Global Multilingual Upgrade". Chưa có dòng code nào bị sửa. Mọi số liệu dưới đây đo trực tiếp trên source `hoctienganh-main` ngày 08/12/2026 (bằng script đếm, không ước đoán), trừ chỗ ghi `CHƯA XÁC MINH`.

Khi toàn bộ nâng cấp xong, nội dung còn giá trị bảo trì sẽ được chuyển vào `context/AI_CONTEXT_CORE.md`, `context/APP_CODE_MAP.md`, `docs/CHANGELOG.md`, và file này sẽ được xóa theo `PROJECT_RULES.md` mục 6.

---

## 1. Tóm tắt

| Hạng mục | Hiện trạng |
|---|---|
| Ngôn ngữ giao diện | Chỉ tiếng Việt, chuỗi viết thẳng trong code. Không có catalog, không có `t()`, không có cơ chế chọn ngôn ngữ. |
| Nhận diện ngôn ngữ thiết bị | Không có. Không chỗ nào đọc `navigator.language(s)`. |
| Chuỗi tiếng Việt trong code | **8.743** chuỗi literal (≈ **7.556** chuỗi khác nhau) ở **122 file** chạy trong APK (không tính dữ liệu 6000 từ, tài liệu, test). |
| Prompt AI | **≈ 230** chỗ gắn cứng "Vietnamese learner / tiếng Việt" ở 30 file; master prompt Live dạy theo tỉ lệ % tiếng Việt. |
| Trường `*_vi` | ≥ 40 tên trường trong code và JSON trả về từ AI; 15 tên trường trong dữ liệu 6000 từ. |
| Mặc định `vi-VN` | 52 chỗ ở 20 file (TTS, định dạng ngày/số, nhận diện giọng nói). |
| `<html lang>` | 15 trang đều cố định `lang="vi"`. Không có `dir`. |
| Font | `system-ui … "Noto Sans"` — Android WebView có sẵn Noto cho CJK, Arabic, Hebrew, Devanagari, Thai; không cần nhúng font. `CHƯA XÁC MINH` trên máy thật đời cũ. |
| CSS RTL | Chưa có. CSS dùng nhiều `left/right`, `margin-left`… cần chuyển sang logical properties ở các khối chính. |

Kết luận: nền tảng i18n phải được xây từ đầu, nhưng kiến trúc hiện tại (một vỏ app + iframe WebApp + Python Pyodide, có cầu `inpage.js`) cho phép đặt **một catalog dùng chung** cho cả JavaScript và Python mà không phải thêm server hay thư viện.

---

## 2. Bản đồ chuỗi tiếng Việt theo khu vực

| Khu vực | Chuỗi VI | Ghi chú |
|---|---:|---|
| `bot/webapp/` (trang WebApp, trừ 6000 từ) | 4.519 | Gồm cả **dữ liệu dạy học tĩnh**: `teacher_topics.js` (chủ đề hội thoại), `teacher_grammar.js` (64 chủ điểm ngữ pháp), `exam_ielts.js`, `exam_sat.js`. |
| `bot/webapp/vocab6000/modules/` | 1.525 | UI 6000 từ. |
| `bot/system/` | 1.154 | Tin nhắn trả về vỏ app, nhãn, prompt. |
| `src/` (vỏ app) | 922 | `app.js` 477 dòng có tiếng Việt, `guide.js` (hướng dẫn), `premium.js`, `index.html`. |
| `bot/commands/` | 519 | Tin nhắn dạng chat. |
| `pyshims/` | 51 | `app_runtime.py` (nhãn hồ sơ, lỗi). |

File nặng nhất (số dòng có tiếng Việt): `teacher_topics.js` 478, `src/app.js` 477, `teacher_grammar.js` 320, `vip_lesson_core.js` 190, `src/guide.js` 142, `vocab6000/modules/app.js` 133, `live_webapp.py` 131, `translator.html` 128, `vip.html` 114, `exam_ielts.js` 111, `live_interpreter.js` 110, `teacher_room.js` 108, `commands/vocab6000.py` 103.

Phân loại để xử lý khác nhau:

1. **Chuỗi giao diện** (nút, tiêu đề, lỗi, bảng trượt, toast): ước tính ≈ 4.500 chuỗi → đưa vào Translation Catalog, dịch sẵn offline cho 17 ngôn ngữ nhóm 1.
2. **Nội dung dạy học tĩnh** (tên/mô tả chủ đề, chủ điểm ngữ pháp, mẹo IELTS/SAT, hướng dẫn sử dụng): ≈ 3.000 chuỗi → tên và mô tả ngắn dịch sẵn; phần giải thích dài do AI tạo trực tiếp bằng ngôn ngữ hỗ trợ khi học (đã là luồng AI sẵn).
3. **Chuỗi trong prompt AI**: không dịch; viết lại thành prompt trung lập nhận `support_language` + hồ sơ L1.

---

## 3. Nơi lưu và đọc ngôn ngữ hiện tại

### 3.1 SQLite (`bot/system/learner.py`)

| Trường | Mặc định | Đang được dùng như thế nào |
|---|---|---|
| `user_profiles.native_language` | `'vi'` | Chỉ được ghi khi migrate từ `students.explanation_language`. Gần như không được đọc để quyết định gì. |
| `user_settings.language` | `'vi'` | **Bị dùng sai nghĩa:** `set_profile()` ghi `'en'` khi chọn Immersion, `'vi'` khi chọn Support/Balanced. Đây là chế độ hỗ trợ, không phải ngôn ngữ giao diện. |
| `students.explanation_language` | `'vi'` | Cũng bị gắn với chế độ: Immersion → `'en'`, còn lại → `'vi'`. `language.mode()` đọc `'en'` → Immersion. |
| `students.language_support` | `'support'` | Chế độ Support / Balanced / Immersion — đúng nghĩa, giữ nguyên. |
| `students.correction_mode` | `'Nhẹ nhàng'` | **Giá trị enum là chuỗi tiếng Việt** (`Nhẹ nhàng`, `Giáo viên`, `Sửa kỹ`, `Không sửa khi nói`). `students.goal` cũng vậy (`Giao tiếp`, `Công việc`…). |

Hệ quả cho thiết kế:

- Không được coi `user_settings.language = 'vi'` hoặc `'en'` là ngôn ngữ người dùng đã chọn (đúng yêu cầu master prompt mục IV).
- Không đổi giá trị enum tiếng Việt đã lưu (dữ liệu và backup cũ). Thêm bảng ánh xạ enum → khóa catalog để hiển thị; prompt AI nhận khóa trung lập (`gentle`, `teacher`, `strict`, `conversation`).

### 3.2 localStorage / IndexedDB

- Chưa có khóa ngôn ngữ nào. Các khóa liên quan cần giữ nguyên: `app_onboarded`, `english_coach_live_level`, `english_coach_user_level`, `english_coach_teacher`, `app_theme`, `v6_prefs`, `grammar_*`, `exam_*`.
- IndexedDB cần giữ: `english_ai_tutor_chat`, `english_coach_vip_audio` (v3), `vocab6000` (store `kv`), `english_coach_exam`.

### 3.3 Sao lưu `.eatbackup`

`localStorage.json` trong backup đã chép toàn bộ localStorage (trừ key/token). Nếu khóa ngôn ngữ mới nằm trong localStorage thì tự được sao lưu và khôi phục, không cần đổi định dạng. Cần một test xác nhận.

---

## 4. Prompt AI gắn cứng người học Việt

Số lần xuất hiện chữ "Vietnamese" theo file:

| File | Số chỗ | Nội dung |
|---|---:|---|
| `bot/system/live_teacher.py` | 44 | `LIVE_VI_SHARE`, `level_rule()`, `opening_text()`, tool mô tả, lời chào. |
| `bot/system/lesson_factory.py` | 16 | Sinh bài học AI, schema JSON `*_vi`. |
| `bot/webapp/vip.html` | 14 | Prompt bài học, TTS hai giọng vi/en. |
| `bot/system/vocab6000_ai.py` | 14 | Giải thích từ, ví dụ dịch. |
| `bot/system/teacher.py` | 14 | Gia sư chat. |
| `bot/system/language.py` | 14 | Ba chế độ hỗ trợ gắn cứng tiếng Việt. |
| `bot/system/practice_web.py` | 12 | Chấm nói / viết / nghe / quiz, JSON `explanation_vi`… |
| `bot/commands/writing.py` | 11 | |
| `bot/webapp/live_translator.js` | 9 | Phiên dịch (cặp ngôn ngữ đã có sẵn, chỉ cần bỏ mặc định vi). |
| `bot/system/prompts/live_teacher_master.txt` | 9 | Mục 4 "Language selection" theo % tiếng Việt; mục lỗi "Vietnamese-to-English interference". |
| `bot/system/vip_lesson.py` | 7 | |
| `bot/webapp/exam_core.js`, `exam_ielts.js` | 10 | Chấm IELTS/SAT. |
| `bot/system/vocab6000.py`, `commands/listening.py` | 11 | |
| 17 file khác | 1–2 mỗi file | `ai.py`, `transcript_analysis.py`, `live_audio.py`, `lesson_engine.py`, `teacher_memory.py`, các `commands/*.py`… |

Hướng sửa (Giai đoạn 4): một hàm duy nhất `language_context(student)` trả về `{ui, support, support_name_en, mode, l1_profile}` dùng chung cho mọi prompt. Tỉ lệ A1 85 % → C1 5 % giữ nguyên nhưng đổi thành "% ngôn ngữ hỗ trợ". `LIVE_VI_SHARE` và `LiveLevel.LEVELS[].vi` đổi tên nghĩa thành "support share" nhưng giữ khóa cũ để không phá hợp đồng.

---

## 5. Trường `*_vi`

### 5.1 Trong JSON trả về từ AI và giữa Python ↔ WebApp

Nhiều nhất: `meaning_vi` 104, `explanation_vi` 96, `name_vi` 55, `prompt_vi` 42, `context_vi` 26, `introduction_vi` 25, `example_vi` 25, `instruction_vi` 22, `explain_vi` 20, `title_vi` 19, `why_vi` 18, `tips_vi` 17, `scene_vi` 15, `label_vi` 15, `hint_vi` 14, `study_guide_vi` 11 … (≥ 40 tên).

Quyết định thiết kế: **giữ nguyên tên trường** làm hợp đồng (bài học cũ trong IndexedDB `english_coach_vip_audio` và lịch sử đều dùng các tên này). Ngữ nghĩa mới: trường `*_vi` chứa văn bản bằng **ngôn ngữ hỗ trợ**, kèm trường mới `support_lang` ở cấp bài/response để biết đó là ngôn ngữ gì. Bài cũ không có `support_lang` → hiểu là `vi`. Cách này tránh phải viết lại toàn bộ renderer và không làm hỏng dữ liệu cũ.

### 5.2 Trong dữ liệu 6000 từ (`bot/webapp/vocab6000/data/`)

`name_vi`, `meaning_vi`, `example_vi`, `explain_vi`, `hard_for_vi` (độ khó phát âm riêng cho người Việt trong `smart/pron.json`), `prompt_vi`, `hint_vi`, `explanation_vi`, `q_vi`, `a_vi`, `title_vi`, `intro_vi`, `steps_vi`, `rules_vi`, `rule_vi`. Mỗi từ có ≈ 11 câu dịch tiếng Việt (ví dụ, câu hỏi, câu trả lời).

Theo master prompt mục X: **không sửa JSON gốc**. Thêm lớp *Localized Vocabulary Content* (xem 8.5).

---

## 6. `vi-VN` cố định, TTS và nhận diện giọng nói

| File | Số chỗ | Việc cần làm |
|---|---:|---|
| `bot/webapp/vip_lesson_core.js` | 9 | Giọng phần giải thích lấy theo ngôn ngữ hỗ trợ. |
| `src/app.js` | 7 | `toLocaleDateString('vi-VN')`, `toLocaleString('vi-VN')` → formatter theo locale giao diện. |
| `bot/webapp/vip.html` | 7 | TTS hai giọng. |
| `bot/system/lesson_audio.py` | 6 | Timeline audio: đoạn `guide-*` gắn `vi-VN`. |
| `src/premium.js` | 4 | Định dạng giá/ngày. |
| `bot/system/tts.py` | 2 | `synthesize_once(language='vi-VN')`, `synthesize_vietnamese`. |
| `src/ads.js`, `src/inpage.js`, `vocab6000/modules/home.js` | 2 mỗi file | |
| 11 file khác | 1 mỗi file | `practice_core.js`, `grammar.js`, `exam_*.js`, `hoc_homnay.html`, `taobai.html`, `translator.html`, `lesson_factory.py`, `vocab6000/modules/quiz.js`, `examples.js`. |

Nhận diện giọng nói (`src/inpage.js` → plugin `speech-recognition`) mặc định `en-US` — **đúng**, giữ nguyên cho luyện nói. Chỉ thêm khả năng nhận ngôn ngữ hỗ trợ ở những chỗ người học được phép hỏi bằng tiếng mẹ đẻ.

Phiên dịch Live đã hỗ trợ 81 mã ngôn ngữ (`config.LIVE_TRANSLATE_SUPPORTED_LANGUAGES`), nhưng hướng mặc định là `en-vi` / `vi-en`. Chỉ cần đổi mặc định sang ngôn ngữ hỗ trợ.

---

## 7. Build và hợp đồng phải giữ

- `tools/build.py` chép `src/*.js|css|html` (danh sách cố định ở hàm `main()`), `bot/webapp/` → `www/webapp/`, đóng `bot/system` + `bot/commands` + `pyshims` vào `bot.zip`. Thư mục `data/` bị bỏ khỏi `bot.zip`.
  - Catalog mới phải nằm ở nơi cả hai phía đọc được → đặt ở `bot/i18n/` (Python đọc trong `bot.zip`) và để `build.py` chép thêm sang `www/i18n/` cho JavaScript. Cần sửa `build_bot_zip()` (thêm `i18n` vào danh sách thư mục) và `main()` (chép thư mục, thêm `i18n.js` vào danh sách file).
- Hợp đồng RPC `app.js ↔ worker.js ↔ app_runtime.py`: không đổi tên message. Ngôn ngữ truyền cho Python qua **meta của `boot`** (đã có `tz_offset`, `build`, `www`) + một route nhẹ `/api/i18n/locale` để đổi lúc chạy.
- WebApp gọi API qua `inpage.js`; thêm header `X-App-Lang: <ui>;<support>` giống cách `X-App-Teacher` đang làm, để Python biết ngôn ngữ mà không đổi payload của từng API.
- DOM ID, `data-*`, selector mà test E2E dùng: giữ nguyên. Gắn thêm thuộc tính `data-i18n` thay vì đổi cấu trúc.
- Quy tắc dự án: **không viết comment trong code**, không để code chết, sửa nhỏ nhất có thể.

---

## 8. Thiết kế đề xuất

### 8.1 File mới

| File | Vai trò |
|---|---|
| `bot/i18n/registry.json` | **Language Registry**: 40 locale (BCP-47), tên bản địa, tên tiếng Anh, script, `dir`, fallback, trạng thái (`full` / `partial` / `fallback`), locale giọng đọc, ghi chú xưng hô. |
| `bot/i18n/<locale>.json` | **Translation Catalog** phẳng theo khóa ổn định (`home.title`, `settings.language`…). Placeholder `{name}`, số nhiều theo `Intl.PluralRules` (`key.one`, `key.other`…). `en.json` là bản gốc; `vi.json` lấy đúng chuỗi hiện tại để người dùng Việt không thấy khác biệt. |
| `bot/i18n/l1/<lang>.json` | **Hồ sơ người học theo tiếng mẹ đẻ** cho 17 ngôn ngữ nhóm 1: lỗi giao thoa điển hình (ngữ pháp, phát âm, từ vựng), âm khó, phong cách xưng hô. Prompt AI dùng thay cho các dòng "Vietnamese interference". |
| `src/i18n.js` | **Localization Runtime + Locale Resolver** cho vỏ app: thứ tự (1) lựa chọn thủ công → (2) `navigator.language` → (3) `navigator.languages` → (4) `en`. `t(key, vars)`, `fmt.date/time/number/percent` bằng `Intl`, đặt `<html lang dir>`, áp `data-i18n*`, phát sự kiện `app-lang` để đổi ngay không cần khởi động lại. |
| `bot/system/i18n.py` | Runtime phía Python: `t(key, **vars)`, `language_context(student)`, ánh xạ enum tiếng Việt cũ → khóa trung lập. |
| `bot/webapp/vocab6000/modules/l10n.js` | **Localized Vocabulary Content** (xem 8.5). |

### 8.2 Lưu lựa chọn ngôn ngữ

- localStorage `app_lang` = `{lang: 'auto' | '<locale>', v: 2, seen}` (từ 21/12/2026: một ngôn ngữ sử dụng cho cả giao diện và giải thích; bản đầu lưu `ui`/`support` riêng). `auto` = theo thiết bị. Nằm trong localStorage nên tự vào `.eatbackup`.
- SQLite: `user_settings.language` từ nay chỉ là **ngôn ngữ giao diện**; `user_profiles.native_language` là **ngôn ngữ hỗ trợ**. App đồng bộ hai trường này mỗi khi đổi. `students.explanation_language` chỉ còn giữ `vi`/`en` cho tương thích (không ghi mã khác).
- `set_profile()` không còn ghi `language`/`explanation_language` theo chế độ hỗ trợ.

### 8.3 Nâng cấp bản cũ (người dùng đã có `app_onboarded`)

- Không onboarding lại.
- Chưa có `app_lang` → coi như **chưa từng chọn**: tự nhận theo thiết bị. Máy tiếng Việt → vẫn tiếng Việt như cũ; máy tiếng Anh/khác → theo thiết bị.
- Giữ nguyên `language_support` (Support/Balanced/Immersion).
- Không đọc mặc định `'vi'` cũ của SQLite làm bằng chứng lựa chọn.

### 8.4 Onboarding và cài đặt (Giai đoạn 2)

- Onboarding lần đầu: bước chọn ngôn ngữ (đã chọn sẵn theo thiết bị) trước bước API key.
- Cá nhân → mục **Ngôn ngữ**: "Ngôn ngữ giao diện" (Theo thiết bị / danh sách), "Ngôn ngữ giải thích" (Giống giao diện / danh sách), chế độ hỗ trợ. Danh sách hiện tên bản địa + nhãn "Bản dịch một phần" cho ngôn ngữ nhóm 2.

### 8.5 Localized Vocabulary Content (Giai đoạn 5)

- `vi`: đọc dữ liệu gốc như hiện tại, không gọi AI.
- Ngôn ngữ khác: khi mở một nhóm từ, gom các từ chưa có bản dịch thành **lô ≤ 20 từ**, gọi một request Gemini (qua route mới `/api/v6/l10n`, tính vào `ai_usage`), lưu IndexedDB `vocab6000` store `kv` với khóa `l10n:<locale>:<wordId>:<dataVersion>`.
- Từ tiếng Anh, IPA, ví dụ tiếng Anh, collocation không bao giờ gửi đi để "dịch"; chỉ sinh nghĩa, giải thích, bản dịch ví dụ.
- Offline / không có key: hiện nghĩa tiếng Anh (`en`) và thông báo "chưa có bản dịch".
- Có nút xóa cache bản dịch, không ảnh hưởng tiến độ hay SRS.
- `hard_for_vi` → thay bằng dữ liệu từ `bot/i18n/l1/<lang>.json` cho các âm khó theo tiếng mẹ đẻ.

### 8.6 RTL (Arabic nhóm 1; Hebrew, Persian, Urdu nhóm 2)

`<html dir="rtl">`, chuyển các khối chính trong `src/app.css`, `bot/webapp/app-ui.css`, `teacher_room.css`, `practice.css`, `vocab6000/assets/css/*.css` sang logical properties; câu tiếng Anh trong nội dung RTL được bọc `dir="ltr"` / `<bdi>` (đa số đã có `lang="en"`).

---

## 9. Ngôn ngữ

**Nhóm 1 — dịch đầy đủ (17):** vi, en, es, pt-BR, fr, de, it, ja, ko, zh-Hans, zh-Hant, id, th, tr, ru, ar, hi.

**Nhóm 2 — khung sẵn, dùng ngôn ngữ dự phòng, gắn nhãn "Partially localized" (23):** pt-PT (→ pt-BR), nl, pl, uk, he, fa, ur, bn, ms, fil, sw, ro, el, cs, sv, da, no, fi, hu, bg, hr, sr, sk. Fallback của nhóm 2 là `en`, trừ pt-PT → pt-BR → en. AI vẫn giải thích bằng đúng ngôn ngữ đó (Gemini hỗ trợ), chỉ phần giao diện tĩnh là dự phòng.

Biến thể vùng (en-GB/en-US, fr-CA, es-419, zh-Hans/Hant) xử lý bằng fallback theo chuỗi, không nhân đôi catalog.

---

## 10. Danh sách file phải sửa theo giai đoạn

**Giai đoạn 1 – Nền tảng:** `tools/build.py`, `src/index.html`, `src/app.js` (LS, boot meta), `src/inpage.js` (cầu `AppWebView.i18n`, header `X-App-Lang`), `src/worker.js` (chuyển meta), `pyshims/app_runtime.py` (`boot`, `profile_settings`, `set_profile`), `bot/system/learner.py` (chỉ đọc/ghi đúng nghĩa, không đổi schema), `bot/system/language.py`, file mới ở 8.1.

**Giai đoạn 2 – Onboarding & cài đặt:** `src/app.js` (onboarding, Prof, sheet Ngôn ngữ), `src/app.css`, `src/index.html`.

**Giai đoạn 3 – Giao diện chính:** `src/app.js`, `src/index.html`, `src/guide.js`, `src/premium.js`, `src/ads.js`, `src/pretty.js`, `src/backup_pack.js`, `src/privacy.html`, `bot/system/menu.py`, `bot/commands/*.py`, `bot/system/live_webapp.py`, `learning_hub*.py`, `situations.py`, `review_coach.py`, `voice_coach.py`, `lesson_engine.py`, `pyshims/app_runtime.py`, catalog 17 ngôn ngữ.

**Giai đoạn 4 – AI Teaching Engine:** `bot/system/language.py`, `live_teacher.py`, `prompts/live_teacher_master.txt`, `teacher.py`, `teacher_memory.py`, `lesson_factory.py`, `vip_lesson.py`, `practice_web.py`, `transcript_analysis.py`, `ai.py`, `bot/commands/*.py`, `bot/webapp/live_teacher.js`, `vip.html`, `vip_lesson_core.js`, `exam_core.js`, `bot/i18n/l1/*.json`.

**Giai đoạn 5 – 6000 từ:** `bot/webapp/vocab6000/modules/*.js` (≈ 30 module, ưu tiên `app.js`, `learn.js`, `mindmap.js`, `storage.js`, `vocabulary.js`, `examples.js`, `search.js`, `quiz.js`, `recall.js`, `errors.js`, `knowledge.js`, `conversation.js`, `placement.js`, `dashboard.js`, `pronlab.js`), `bot/system/vocab6000*.py`, `bot/commands/vocab6000.py`, module mới `l10n.js`.

**Giai đoạn 6 – Audio & voice:** `bot/system/tts.py`, `lesson_audio.py`, `live_audio.py`, `src/inpage.js`, `bot/webapp/vip.html`, `vip_lesson_core.js`, `lesson_view.js`, `vocab6000/modules/audio.js`, `live_translator.js`, `live_interpreter.js`, `translator.html`, `bot/system/config.py` (hướng dịch mặc định).

**Giai đoạn 7 – Các WebApp còn lại:** 15 trang HTML + JS đi kèm: `vip.html`, `voice.html`, `translator.html`, `taobai.html`, `hoc_homnay.html`, `api-key.html`, `exam.*`, `grammar.*`, `speaking.*`, `listening.*`, `writing.*`, `quiz.*`, `practice_core.js`, `teacher_room.js`, `teacher_topics.js`, `teacher_grammar.js`, `lesson_view.js`, CSS RTL.

**Giai đoạn 8 – QA:** test mới `tools/test_i18n.py` (catalog đủ khóa, placeholder khớp, không còn chuỗi VI ngoài `vi.json`), `tools/test_i18n.mjs` (resolver, fallback, formatter), mở rộng `e2e_ux.py`, `e2e_contrast.py`, `e2e_backup.py` cho đổi ngôn ngữ / RTL / sao lưu; chạy 10 bài test bắt buộc.

**Giai đoạn 9 – Tài liệu & đóng gói:** `context/AI_CONTEXT_CORE.md`, `context/APP_CODE_MAP.md`, `docs/CHANGELOG.md`, `README.md`, `docs/HUONG_DAN_SU_DUNG.md`, `docs/play/NOI_DUNG_TRANG_CUA_HANG.md` (thêm mô tả cửa hàng đa ngôn ngữ), `android/app/src/main/res/values-*/strings.xml` (tên app theo ngôn ngữ, tùy chọn).

---

## 11. Rủi ro và giới hạn

1. **Khối lượng dịch:** ≈ 4.500 chuỗi giao diện × 16 ngôn ngữ ≈ 72.000 bản dịch, cộng ≈ 3.000 chuỗi nội dung tĩnh. Bản dịch do AI viết theo ngữ cảnh, không dịch máy từng từ, nhưng **nên có người bản ngữ rà** ít nhất các thị trường chính (es, pt-BR, ja, ko, de, fr) trước khi phát hành.
2. **Độ dài chữ:** tiếng Đức, Pháp, Nga dài hơn tiếng Việt 20–40 %; nút và tab cần cho phép xuống dòng hoặc rút gọn nhãn. Kiểm bằng `e2e_ux.py` ở `de` và `ru`.
3. **Chi phí AI:** dịch 6000 từ theo lô tiêu thụ quota Gemini của người dùng; giới hạn lô và chỉ dịch khi mở nhóm từ.
4. **Kiểm thử Android thật:** môi trường hiện tại không có Android SDK. Test trình duyệt (Playwright) và test tĩnh chạy được; build APK cần GitHub Actions hiện có.
5. **Phạm vi file đã đọc:** audit dựa trên 200 file source đã tải về (toàn bộ `src/`, `bot/`, `pyshims/`, `context/`, `docs/`, `tools/build.py`, một tệp mẫu mỗi loại dữ liệu 6000 từ). Các test trong `tools/` và `vendor/pyodide/` sẽ được tải khi cần chạy test.
6. `CHƯA XÁC MINH`: hiển thị font CJK/Arabic trên Android WebView đời cũ (Android 8–9).

---

## 12. Mâu thuẫn giữa tài liệu dự án và yêu cầu nâng cấp

- `PROJECT_RULES.md` mục 6 cấm tạo file báo cáo theo đợt trong `docs/`; master prompt yêu cầu tạo đúng file này. Giữ file trong lúc nâng cấp, xóa ở Giai đoạn 9 sau khi chuyển nội dung vào `context/` và `CHANGELOG.md`.
- `PROJECT_RULES.md` mục 11 yêu cầu ZIP toàn bộ dự án; chủ dự án yêu cầu ZIP **chỉ các file đã sửa và file mới**, giữ nguyên cấu trúc thư mục. Làm theo yêu cầu của chủ dự án.

## 13. Tiến độ GĐ7 (cập nhật 09/12/2026)

Đã xong: `hoc_homnay.html` (chuỗi của trang, khóa `hh.*`), Xưởng tạo bài `taobai.html` (khóa `hh.*` + `tb.*`), thông báo của `vip_lesson_core.js` (khóa `vc.*`), trình đọc bài `lesson_view.js` (khóa `lv.*`), `quiz`, `listening`, `speaking`, `writing`, `api-key`, `exam_core.js`, `practice_core.js`, Luyện thi (`exam.js`, `exam_ielts.js`, `exam_sat.js`, `exam.html`, khóa `ex.*`), Ngữ pháp (`grammar.js`, `grammar.html`, khóa `gr.*`) và dữ liệu `teacher_grammar.js` (khóa `gd.*`), dữ liệu `teacher_topics.js` (khóa `td.*`, 815 khóa), thông báo máy chủ của `bot/system/practice_web.py`, thông báo máy chủ của bài học AI và Kho bài học (`live_webapp.py`, `vip_lesson.py`, khóa `bot.lesson_web.*`), màn Gặp giáo viên: khung trang `vip.html` (khóa `tc.*`) và phòng học `teacher_room.js` (khóa `rm.*`), tên mức và trạng thái cuộc gọi `live_teacher.js` (khóa `lt.*`), hướng dẫn, ưu tiên, độ khó, ghi chú cá nhân từ `bot/system/teacher.py` (khóa `bot.teacher.*`), màn Hội thoại AI Live `voice.html` (khóa `vl.*`), Phiên dịch Live `translator.html` + `live_interpreter.js` (khóa `tl.*`), phụ đề `live_translator.js` (`lc.*`) và thông báo `live_webapp.py` (`bot.live_web.*`) (17 ngôn ngữ). Các khối Luyện thi cũ trong `vip.html` không còn đi tới được (trang chuyển sang `exam.html`) nên không dịch; CSS logical cho RTL; nhãn nút trong `guide.sections` của thẻ ghi nhớ, Luyện nói, Luyện viết, API key.

Còn lại (số chuỗi tiếng Việt khác nhau, đo bằng quét mã, gồm cả chuỗi có thể là dữ liệu hoặc prompt nên cần rà từng chuỗi):

| Nhóm | File | Số chuỗi |
|---|---|---|
| (không còn) | Bước 3.4 đã hoàn tất ở đợt 14 | 0 |

Còn lại ngoài các trang: nhãn giáo viên trong `guide.sections`; thông báo máy chủ của giáo viên và Phiên dịch Live trong `bot/system/live_webapp.py` (làm cùng nhóm Giáo viên / Live); nghĩa tiếng Việt của cảnh Mô tả hình ảnh chưa có bản cho ngôn ngữ khác (đang hiện cảnh tiếng Anh).
