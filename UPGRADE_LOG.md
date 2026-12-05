# UPGRADE_LOG — Nâng cấp toàn diện English AI Tutor

Nguồn: `hoctienganh-main.zip` (Chung gửi 05/12/2026, 462 mục, 384 file, ~33 MB giải nén).
Kế hoạch: `KE_HOACH_NANG_CAP_TOAN_DIEN.md` + `PROMPT_CLAUDE_CODE_NANG_CAP.md`.
Môi trường thực hiện: Linux container, Python 3.13, Node 22, Chrome for Testing 158 (Playwright Python cài riêng cho test,
không thêm vào dự án; Chromium của Playwright không tải được nên chạy test với Chrome hệ thống qua một wrapper ngoài dự án).
**Không có:** Android SDK/JDK/Gradle, thiết bị Android, Gemini key thật → mọi thứ cần các thứ này ghi **CHƯA XÁC MINH**.

## Đã đọc trước khi sửa
`CLAUDE.md`, `context/00_READ_FIRST.md`, `context/PROJECT_RULES.md`, `context/AI_CONTEXT_CORE.md`, `context/APP_CODE_MAP.md` (mục lục + các mục liên quan),
`tools/build.py`, `src/worker.js`, `src/app.js` (Server, keys, export/import), `pyshims/app_runtime.py`, các test trong `tools/`.

## Lệch giữa kế hoạch/tài liệu và mã (đã xác minh)
- Kế hoạch (mục 1, GĐ 1.6) nói `src/webapp_overrides/` còn tồn tại. **Trong ZIP này thư mục đã không còn** (`ls src/` chỉ có `assets/` và các file vỏ app),
  `grep -rn webapp_overrides tools src` không có kết quả; `context/*` đã ghi đúng là đã xóa. → GĐ 1.6 không còn việc phải làm.

## Sao lưu
- `English_AI_Tutor_BACKUP_before_upgrade_20261205_160552.zip` (384 file, loại `.git/ node_modules/ www/ build/ .gradle/ __pycache__ test-shots/`; giữ `vendor/`).
  Đã mở lại bằng `zipfile.testzip()` → không lỗi. Lưu ở thư mục dự án dùng chung (`/mnt/project-files/upgrade/`).

---

## GIAI ĐOẠN 0 — Đo nền

### Lệnh đã chạy và kết quả thật (trên mã gốc)
| Lệnh | Kết quả |
|---|---|
| `npm ci` | OK (exit 0) |
| `python3 tools/build.py bot` | OK — `bot.zip 1.3 MB`, `www 26.6 MB`, 7 trang WebApp được vá, không có WARN vá |
| `node tools/test_single_audio.js` | 51 passed, 0 failed |
| `python3 tools/test_live_webapp_audio.py` | 9 passed, 0 failed |
| `python3 tools/test_models.py` | 14/14 đạt |
| `python3 tools/e2e.py` | Lần 1: dừng ở bước "Hướng dẫn sử dụng" (Timeout click `#fGuide`, phần tử chưa hiển thị — có vẻ chập chờn về thời điểm). Lần 2: **28/28 passed**. Ghi nhận là test chập chờn, không do thay đổi nào (chưa sửa gì). |
| `python3 tools/webcheck.py` | `{"pages": 8, "v6": 34, "errors": 0}` |
| `python3 tools/e2e_lesson.py` | ✅ Học hôm nay: tạo bài mới và hiển thị bài, `ERRS []` |

### Số đo nền (`tools/measure.py --label baseline`, máy dev)
- `www/`: **26.59 MB**, 217 file
- `www/bot.zip`: **1.32 MB** (195 file; giải nén 7.98 MB, trong đó dữ liệu 6000 từ 6.89 MB)
- `www/vendor/pyodide/*`: 15.94 MB
- `www/webapp/vocab6000/data`: 6.89 MB, 130 file (trùng với dữ liệu trong bot.zip)

### Thời gian khởi động nền (`tools/measure_boot.py --runs 3 --label baseline`, Chrome headless trên máy dev — KHÔNG phải điện thoại)
- Mở lần đầu: ready TB **3717 ms** (step2 1757, step3 2216, step4 2222, step5 2364)
- Mở lại: ready TB **3503 ms** (step2 1722, step3 2117, step4 2125, step5 2271)
- Thời gian thật trên Android: **CHƯA XÁC MINH**.

### File tạo/sửa
- Mới: `tools/measure.py`, `tools/measure_boot.py`, `UPGRADE_LOG.md`.
- Sửa: `src/worker.js` (trường mới `ms` trong mỗi message `progress`, giữ `step`/`text`), `src/app.js` (log `[boot] step N: X ms`, `[boot] ready: X ms`).

---

## GIAI ĐOẠN 1 — Lưới an toàn & dọn lệch tài liệu

### Thay đổi
1. `package.json`: thêm scripts `build`, `test` (`bash tools/test_all.sh`), `sync` (build + `npx cap sync android`), `measure`. Không đổi dependencies.
2. `tools/test_all.sh` (mới): `py_compile` toàn bộ `bot/ pyshims/ tools/*.py`; `node --check` mọi `src/*.js`, `bot/webapp/**/*.js`, `tools/*.js`;
   `test_runtime_py.py`, `test_models.py`, `test_live_webapp_audio.py`, `test_single_audio.js`, `test_pyodide.mjs`. Thoát ≠ 0 khi có lỗi.
3. `tools/test_runtime_py.py` (mới, CPython): `tune_tts_models` trước/sau 2026-12-18, `scrub_env`, `_sniff_audio_mime`, khứ hồi `pcm16_to_wav`/`wav_to_pcm16k`
   (16 kHz, 24 kHz, stereo), `APP_VERSION`, bản vá build WARN/strict.
   `tools/test_pyodide.mjs` (mới): boot `app_runtime` thật trong Pyodide (Node, qua `tools/node_harness.mjs`) với CSDL tạm; `node_harness.mjs` nay trả thêm `info` và nhận `bootMeta` (tương thích cũ).
4. `.github/workflows/android.yml`: bước **Tests** sau "Build web assets", trước "Capacitor sync"; cài `requests pillow` cho CPython chạy test (chỉ CI, không vào APK). Lỗi → job dừng.
5. `tools/build.py`: `apply_patches()` dùng chung cho `JS_PATCHES`/`HTML_PATCHES`; đoạn gốc không còn → `PatchError` (build thoát mã 1) khi `CI=true` hoặc `STRICT_PATCHES=1`, chạy tay vẫn chỉ WARN.
6. `src/webapp_overrides/`: không tồn tại trong ZIP (xem mục "Lệch"), không còn việc. `grep -rn webapp_overrides tools src bot pyshims` → không có tham chiếu.
7. `APP_VERSION`: `tools/build.py` ghi `shims/app_build.json` (`APP_VERSION_NAME`, `APP_VERSION_CODE` — cùng biến Gradle dùng) vào bot.zip; `worker.js` gửi thêm `build` trong meta của `rt.boot`;
   `app_runtime._app_version()` → `android-<version> (build <mã build>)`; thiếu cả hai → chuỗi cũ `APP_VERSION_FALLBACK`.

### Test đã chạy (kết quả thật)
- `npm test` → ✅ tất cả đạt (py_compile, node --check, test_runtime_py 24/24, test_models 14/14, test_live_webapp_audio 9/9, test_single_audio 51/51, test_pyodide 5/5), ~7 s.
- Build với bản vá cố tình sai (`vip.html` đổi `shuffle(` → `shuffleX(` trong bản sao bot) + `STRICT_PATCHES=1` → `[build] LỖI: không vá được vip.html`, **exit 1**; không đặt cờ → WARN, exit 0.
- `.github/workflows/android.yml` parse YAML OK. Chạy thật trên GitHub Actions: **CHƯA XÁC MINH**.

---

## GIAI ĐOẠN 3 — Bộ chọn model Gemini tự động cho MỌI loại (hạn 18/12/2026)

### Kiểm kê tên model cứng (trước khi sửa; `grep -rnoE "gemini-[0-9a-z.-]+" bot src pyshims tools`)
| Nơi | Loại | Dùng cho |
|---|---|---|
| `bot/env.example` (đóng vào bot.zip thành `bot/.env`) | text, TTS, transcribe, transcribe-live, translation, live-translate | cấu hình gốc của bot |
| `bot/system/config.py` | mặc định text/TTS/transcribe/translate/live-translate, alias TTS, danh sách deprecated | mọi tính năng Python |
| `bot/system/ai.py` `_PRIORITY_MODELS` | text (`3.5-flash-lite`, `3.1-flash-lite`) | ai.generate/generate_json/generate_json_audio |
| `bot/system/tts.py` `STYLE_MODELS` | TTS 3.8 | chọn cổng interactions/generateContent |
| `bot/system/live_audio.py` | live `3.8-live(-extended-thinking)` | một lượt Gemini Live khi gửi voice |
| `pyshims/app_runtime.py` `GEMINI_ROUTED_TEXT`, `GEMINI_TTS_PREFERRED`, `GEMINI_TTS_LEGACY_UNTIL` | text, TTS | `_tune_gemini_models` |
| `tools/build.py` `APP_TTS_ORDER_JS` | TTS legacy (ngày tắt) | vá vip.html |
| `bot/webapp/vip.html` `MODELS`, `TTS_MODELS` | text, TTS | Trang VIP IELTS/SAT gọi Gemini trực tiếp |
| `bot/webapp/vip_lesson_core.js` `TRANSCRIBE_MODEL` | transcribe | căn thời gian audio bài học |
| `bot/webapp/live_translator.js` | transcribe-live, transcribe, text (dịch) | Phiên dịch Live (cấu hình server ưu tiên) |
| `bot/webapp/live_interpreter.js` | live-translate | Phiên dịch hai chiều (cấu hình server ưu tiên) |
| taobai/hoc_homnay (qua `/api/vip/lesson/context|config`), translator (qua `/api/vip/translator/config`), live_teacher.js (qua `/api/vip/teacher/live/setup`) | — | nhận model từ Python, không có tên cứng |
Không có chỗ nào gọi model ảnh/embedding của Gemini (ảnh dùng Cloudflare FLUX) → registry vẫn phân loại 2 loại này cho màn hình/tương lai.

### Bảng tính năng → hồ sơ (Chung xác nhận 05/12/2026; ghi trong `bot/models.json` → `features`)
| Tính năng | Loại | Hồ sơ |
|---|---|---|
| Tạo bài (vip_lesson_core qua `/api/vip/lesson/*`, lesson_factory) | text | **newest** |
| Audio bài học một file (`synthesizeOnce`, đúng 1 request) | tts | **newest** |
| Chấm bài viết (`commands/writing.py` phần chấm) | text | **newest** |
| Giáo viên AI Live, voice Live một lượt | live | **newest** |
| Hội thoại chat, sửa câu nhanh, ngữ pháp, quiz, từ vựng, nghe, chấm nói từ audio, enrich 6000 từ, phân tích transcript nền, dịch, Search tìm model, trang VIP (`vip.html`) | text | **lite** (mặc định của `ai.*`) |
| TTS câu ngắn/từ vựng (`tts.synthesize*`, `vip.html`) | tts | **lite** |
| Transcribe, transcribe-live, live translate | — | newest (mỗi loại hiện chỉ có 1 dòng model) |

### Thay đổi
- **Mới `bot/models.json`**: `seeds` theo loại (tên đã xác minh 05/12/2026 — chỉ gợi ý + dự phòng offline), `family_rank` (`4: hydrogen > argon`),
  `variant_rank`, `routed` (3.5-flash→3.6, 3.7-flash→3.8), `deprecated`, `legacy_until` (2 model TTS cũ: 2026-12-18), `default_profile`, `features`, `thinking`, `voices`.
  `tools/build.py` đóng vào `bot.zip` (`bot/models.json`) và chép `www/models.json`.
- **Mới `bot/system/model_registry.py`**: ListModels phân trang cho tối đa 5 key (gộp), phân loại theo `supportedGenerationMethods` + tên
  (text/tts/live/live_translate/transcribe/transcribe_live/image/embedding), xếp hạng mới nhất trước (major, minor, `family_rank`, ổn định > preview > exp, ngày, biến thể),
  hồ sơ `newest`/`lite`, Search ≤ 1 request/24 giờ cho mọi loại (dùng model text lite rẻ nhất, ghi mốc trước khi gửi nên lỗi/hết quota không thử lại),
  ID Search phải qua `models.get` + đúng loại, cache SQLite `app_model_registry` (CREATE IF NOT EXISTS) TTL 12 giờ, offline → cache → seeds,
  biến môi trường cũ chỉ là gợi ý (khi có catalog chỉ dùng ID Models API xác nhận), `GEMINI_MODEL_PIN_<LOAI>`, đánh dấu không khả dụng (404/not found/deprecated, 6 giờ),
  thử việc (model chưa từng chạy được mà lỗi 400/403/404 → cuối danh sách tới lần làm mới sau), ghi lại lần app tự chuyển model, `apply_to_config()` đưa lựa chọn vào các danh sách config cũ.
- `bot/system/ai.py`: `build_payload()` một chỗ (kẹp `maxOutputTokens` ≤ `outputTokenLimit`, `thinkingConfig` chỉ khi Models API báo `thinking: true`, bỏ trường model từng từ chối);
  400 nhắc đích danh `temperature|thinkingConfig|thinkingLevel|responseMimeType|cachedContent|logprobs` → bỏ đúng trường, gửi lại **1 lần**, nhớ theo model;
  `generate/generate_json/_generate_json_native/generate_conversation` nhận `profile`, `max_output_tokens`; thứ tự model từ registry (giữ thứ tự, chỉ xáo key);
  báo kết quả về registry; `_mark_model_unavailable` đồng bộ registry. Registry lỗi → hành vi cũ (`_PRIORITY_MODELS` + `GEMINI_TEXT_MODELS`).
- `bot/system/tts.py`: `tts_model_order` dùng registry khi đã có danh sách xác minh (mạng/cache), `discover_tts_models` dùng lại catalog của registry; chưa có → cách cũ.
  `_is_style_model()` thay so khớp cứng `STYLE_MODELS` (giữ hằng số cho tương thích). Báo 404/OK về registry.
- `bot/system/live_model_registry.py`: `discover_live_models` (giữ API) gọi sang registry, chỉ trả model ĐÃ XÁC MINH có bidi; gợi ý client phải qua `models.get`; đường cũ giữ làm `_discover_legacy`.
- `bot/system/live_audio.py`: `_model_order` dùng registry (`live/newest`, bản extended-thinking chỉ khi bật cờ như cũ); `_live_config` nhận diện extended-thinking theo tên; báo kết quả.
- `bot/system/live_webapp.py`: payload tạo bài (`_vip_context_payload`, `vip_lesson_config`) lấy `models`/`tts_models` theo hồ sơ `lesson_create`/`lesson_tts` (newest).
- `bot/commands/writing.py` (chấm bài), `bot/system/lesson_factory.py` (2 chỗ): truyền `profile='newest'`.
- `pyshims/app_runtime.py`: lúc boot nạp cache registry + `apply_to_config` (không chặn boot); vòng nền `model-registry` làm mới sau ~6 s và kiểm tra mỗi giờ / khi đổi key;
  hàm mới `models_snapshot()`, `models_refresh()` (nút kiểm tra), `models_report()`; cổng ngày `GEMINI_TTS_LEGACY_UNTIL` giữ làm lớp bảo vệ thứ hai.
- `src/worker.js`: `call` thêm nhánh `models`, `models_refresh`, `models_report` (không đổi message type cũ); message ra mới `models` (bản sao khi registry đổi).
- `src/app.js`: bộ đệm `Models` (localStorage `app_models_snapshot`, không chứa key), `AppHost.models` (`pick/info/report/ready`), màn **Cá nhân → Dịch vụ AI → "Model AI đang dùng"**
  (model từng loại, nguồn, thời điểm kiểm tra/tìm kiếm, cảnh báo khi app đã tự chuyển model, nút **"Kiểm tra model mới ngay"**).
- `src/inpage.js`: `window.AppWebView.models` (`pick(category, profile)`, `first`, `info`, `report`, `ready`); trả `null` ngoài app → trang dùng danh sách cũ.
- `bot/webapp/vip.html`: `modelOrder()`/`ttsOrder()` lấy từ `AppWebView.models` (lite), danh sách cứng chỉ dự phòng; `tools/build.py` sinh `appTtsOrder` (cổng ngày cho danh sách dự phòng) từ `models.json`.
- `bot/webapp/vip_lesson_core.js`: model Transcribe từ `pick('transcribe')` (hằng `TRANSCRIBE_MODEL` giữ làm dự phòng + export), timeline ghi model thật đã dùng;
  `post()` báo OK/400/403/404 về app (không gửi thêm request); kẹp `maxOutputTokens` theo `output_limit`.
- `bot/webapp/live_translator.js`, `live_interpreter.js`: hằng mặc định lấy từ `AppWebView.models` (cấu hình server vẫn ưu tiên).
- Quy tắc audio bài học giữ nguyên: dò model chỉ ListModels/models.get + ≤ 1 Search/ngày (test xác nhận không có request TTS/generateContent khi dò);
  TTS bài học đúng 1 request với model đứng đầu danh sách newest lúc tạo; lỗi → không lùi model/key (test 404 → đúng 1 request, model được báo về registry để lần "Tạo lại audio" sau dùng model kế).

### Test (kết quả thật)
- `python3 tools/test_model_registry.py` (mới) → **54/54**: phân loại từng loại (hydrogen/argon/3.8-flash/3.8-flash-tts/3.8-live, preview, legacy, thiếu method, robotics, imagen);
  mới nhất trước; `lite` chọn lite cũ hơn trước non-lite mới hơn và lùi về newest; model biến mất không được chọn + ghi nhận tự chuyển; 404 → lùi model kế (text) ngay trong yêu cầu;
  offline → seeds, offline sau cache → cache; 400 `thinkingConfig` → gửi lại đúng 1 lần, lần sau không gửi; Search ID bịa bị loại (models.get 404); Search ≤ 1 lần/24 giờ, lỗi không thử lại;
  TTL 12 giờ; PIN; env chỉ là gợi ý; kẹp maxOutputTokens; `www/` chỉ còn tên model ở `models.json`, `vip.html`, `vip_lesson_core.js`, `live_translator.js`, `live_interpreter.js` (fallback có kiểm soát).
- `node tools/test_single_audio.js` → **54 passed** (51 cũ + 3 case registry: Transcribe lấy model từ AppWebView.models; TTS bài học 404 → đúng 1 request, không lùi, báo về app; kẹp token).
- `python3 tools/test_models.py` → 14/14 (không đổi kỳ vọng). `node tools/test_pyodide.mjs` → 7/7 (thêm `models_snapshot`, `models_report`).
- Sau build: `e2e.py` **28/28** (Gemini giả lập: thấy `gemini-4-hydrogen:generateContent` cho chấm bài viết hồ sơ newest), `webcheck.py` 0 lỗi, `e2e_lesson.py` OK.
- **CHƯA XÁC MINH**: ListModels/Search/models.get với key thật; `gemini-4-hydrogen` có thực sự xuất hiện trong ListModels của key người dùng; trường `thinking` trong Model resource;
  Interactions API + `google_search` trả đúng định dạng; chạy trên thiết bị Android.
- Hạn chế đã biết: `gemini-nano-banana-2.1` không có số thế hệ dạng `gemini-<n>` nên xếp sau `gemini-3.1-flash-lite-image` (app chưa dùng model ảnh Gemini).

## GIAI ĐOẠN 2 — Ổn định & an toàn dữ liệu (làm sau GĐ3 vì GĐ3 có hạn 18/12/2026)

### Thay đổi
1. **Timeout RPC** (`src/app.js`): `Server.rpc(type, payload, transfer, timeoutMs)`; mặc định `call` 60 s, `http` 180 s, `update` 300 s (lệnh chat có thể gọi AI);
   API tạo bài/AI (`/api/vip/*`, `/api/v6/s/chat/turn|elaborate|sentence|pron|placement`, `/api/v6/word/*/enrich`…) 300 s; `import_db` 180 s, `export_db`/`models_refresh` 120 s, `test_image` 180 s.
   Hết giờ → reject "Gia sư chưa trả lời sau N giây. Kiểm tra mạng rồi thử lại." + xóa khỏi `waits`; phản hồi muộn bị bỏ qua.
   `src/worker.js` `mainThreadRequest`: hết giờ `meta.timeout_ms + 15 s` (mặc định 180 s) → `{error:'timeout'}` (Python `_cf_error` đã đọc được trường `error`).
2. **Phục hồi worker**: `worker.onerror`/`fatal` sau ready → reject mọi `waits`, terminate, tự tạo Worker mới + gửi lại `boot`/keys tối đa 2 lần/10 phút; lần 3 hiện sheet
   "Gia sư gặp lỗi — Khởi động lại" (nút bấm mới khởi động). `onReady` có cờ `readyOnce`: lần khởi động lại không gắn lại listener `backButton/pause/resume`, không chạy lại quảng cáo/`/start`.
   Worker gửi `fatal` khi lỗi Pyodide "fatally failed" (trước đây mọi lời gọi sau đó chỉ lỗi lẻ tẻ). Lỗi trước ready giữ nguyên hành vi cũ (`bootError`).
   Lỗi Python gửi về giao diện chỉ còn dòng cuối của traceback (bỏ `ValueError:`), log vẫn giữ bản đầy đủ.
3. **Flush thông minh** (`src/worker.js`): bỏ ép `dirty = true` mỗi 15 s. Interval 15 s giờ chỉ so **chữ ký mtime/size** các file trong `/app/bot/data` (MEMFS, rẻ) → khác mới `syncfs`
   (bắt cả vòng nền Python ghi CSDL mà không báo). `appbridge.post('dirty', …)` chỉ `markDirty()`, không gửi sang giao diện. Giữ flush khi `pause`/`pagehide`, thêm `visibilitychange` (ẩn app);
   `import_db` luôn `syncfs` ngay cả khi lỗi (để bản khôi phục cũng được lưu). Chọn 15 s thay cho 60 s gợi ý: kiểm tra chữ ký rẻ, giữ cửa sổ mất dữ liệu tối đa như cũ.
4. **`import_db` an toàn** (`pyshims/app_runtime.py`): (a) `PRAGMA integrity_check` = ok; (b) phải có bảng `students`, `vocab`; (c) `backup.backup_now('preimport')` (lỗi → dừng, chưa ghi gì);
   (d) ghi đè, giữ nguyên logic `sqlite_sequence` của `app_messages`; (e) reset cờ `_DB_INITIALIZED`/`_BILLING_DB_READY`/`_SCHEMA_READY`/`_SCHEMA_READY_FOR`/`_INIT` của mọi module `system.*`
   rồi chạy lại `learner.init_db`, `billing.init_db`, `teacher_memory.ensure_schema`, `vocab6000(.smart).init_db`, `translator_history.ensure_schema`, `_ensure_app_tables`, `get_student(LOCAL_USER_ID)`;
   (f) lỗi ở (d)/(e) → khôi phục từ bản `preimport`, báo "Nhập dữ liệu lỗi, đã giữ nguyên dữ liệu cũ (…)". Không đổi bảng/cột nào.
5. `navigator.storage.persist()` gọi một lần trong `main()` (bọc try, chỉ log kết quả).
6. **Sao lưu đầy đủ `.eatbackup`** — `src/backup_pack.js` (mới, JS thuần, không dependency; build chép sang `www/`, `index.html` nạp trước `app.js`):
   file ZIP chuẩn (deflate-raw qua `CompressionStream` nếu có, không thì store; CRC32 kiểm tra khi đọc) gồm `manifest.json` (format/format_version/build/thời gian/số bản ghi),
   `englishbot.db`, `idb/english_ai_tutor_chat.json`, `idb/english_coach_vip_audio.json` (store `audio` chỉ khi tick "Kèm audio bài học"), `idb/vocab6000.json`,
   `blobs/…` (Blob/ArrayBuffer/TypedArray của bản ghi, JSON chỉ giữ tham chiếu), `localStorage.json` **trừ** `english_coach_gemini_key(s)`, `app_groq_keys`, `app_cloudflare`
   và mọi key khớp `/key|token|secret|password|passwd|credential/i` (lọc cả lúc xuất lẫn lúc nhập).
   "Xuất bản sao lưu" mở sheet: **Sao lưu đầy đủ** hoặc **Chỉ tiến độ học (.db, kiểu cũ)**; Capacitor Filesystem ghi từng khúc 3 MB (`writeFile` + `appendFile`) rồi Share như cũ.
   "Khôi phục dữ liệu" tự nhận dạng: `.db` → đường cũ (qua `import_db` an toàn); ZIP → kiểm tra manifest → `import_db` trước (lỗi thì dừng, chưa đụng IndexedDB)
   → IndexedDB `put` gộp (không xóa bản ghi không có trong file; DB chưa có thì tạo đúng lược đồ trong file; DB trên máy **cũ hơn** bản trong file thì bỏ qua phần đó và báo, không tự nâng cấp hộ)
   → localStorage gộp → khởi động lại. ID DOM cũ giữ nguyên (`fExport`, `fImport`, `fFile`); thêm `bkAudio`, `bkFull`, `bkDb` trong sheet. `guide.js` cập nhật 2 bước sao lưu/khôi phục.
7. **inpage FormData**: đã grep — không trang nào gửi FormData qua `/api/` → giữ hành vi cũ cho trường chuỗi, gặp Blob thì `console.warn` (theo đúng nhánh "không có trang nào dùng file").

### Test (kết quả thật)
- `node tools/test_rpc_timeout.mjs` (mới) → **24/24**: chạy đúng mã cắt từ `app.js`/`worker.js` trong vm với Worker giả không trả lời + đồng hồ giả:
  hết giờ đúng loại (60/180/300/120 s, `timeoutMs` riêng), xóa khỏi `waits`, phản hồi muộn bị bỏ qua, worker lỗi → reject hết + tự khởi động lại 2 lần rồi hiện sheet, lỗi trước ready không lặp;
  bridge timeout `timeout_ms+15 s`/180 s → `{error:'timeout'}`; lỗi traceback → câu tiếng Việt.
- `node tools/test_pyodide.mjs` → **16/16** (thêm 9): file hỏng bị từ chối, dữ liệu giữ nguyên, chưa tạo bản sao lưu; CSDL lạ bị từ chối; file kiểu cũ (students/vocab thiếu cột)
  nhập được, số dòng khớp, có cột mới (`daily_minutes`, `topic`, `audio_token`) + bảng mới; đúng 1 bản `preimport`; dashboard chạy; lỗi giữa chừng → khôi phục bản trước.
- `node tools/test_backup_pack.mjs` (mới) → **16/16**: CRC32 chuẩn, ZIP nén/không nén khứ hồi từng byte, python `zipfile.testzip()` mở được, byte hỏng → lỗi CRC,
  Blob audio/TypedArray/Date khứ hồi, lọc key bí mật, manifest, từ chối ZIP lạ / định dạng mới hơn.
- `python3 tools/e2e_backup.py` (mới, Playwright + Chrome hệ thống) → **17/17**: máy A tạo dữ liệu mọi phần → xuất `.eatbackup` (kèm audio) + `.db`; file không chứa API key;
  máy B (hồ sơ trình duyệt mới) nhập `.eatbackup` → SQLite 5/5 từ yêu thích, IndexedDB đủ (chat, 6000 từ, 2 bài + 2 audio đúng kích thước/MIME/nội dung), localStorage về, key không bị chép;
  máy C nhập `.db` cũ → đủ tiến độ; `.eatbackup` hỏng → báo lỗi, dữ liệu giữ nguyên; không lỗi JS.
- Hồi quy: `bash tools/test_all.sh` → tất cả đạt; `e2e.py` **28/28**; `test_single_audio.js` 54/54; build OK.
- Kiểm tra thêm: MEMFS cập nhật mtime khi SQLite ghi (chữ ký đổi sau INSERT, ổn định khi không ghi) — chạy trong Pyodide/Node.
- **CHƯA XÁC MINH**: trên điện thoại Android thật (Capacitor `Filesystem.appendFile` với file lớn, Share `.eatbackup`, bộ chọn tệp nhận đuôi lạ, `navigator.storage.persist()` trong WebView);
  worker chết do hết bộ nhớ thật (test mới giả lập `onerror`/`fatal`); flush khi app bị hệ điều hành kill.

## GIAI ĐOẠN 4 — Khởi động nhanh

### Thay đổi
1. **Boot song song** (`src/worker.js`): `fetch('bot.zip')` bắt đầu ngay đầu `boot()` cùng lúc `loadPyodide`; `loadPackage` chạy cùng lúc `mount IDBFS → syncfs(true)`;
   thứ tự bắt buộc giữ nguyên (dữ liệu nạp xong rồi mới import `app_runtime`); 5 bước `progress` giữ nguyên.
2. **Pillow nạp lười**: `bot/system/tts.py` bỏ `from PIL import Image` cấp module (chuyển vào `embed_cover`); worker chỉ nạp `sqlite3, ssl, requests`;
   `app_runtime.ensure_pillow()` (async, `pyodide_js.loadPackage('pillow')`) gọi đầu `generate_image_async` (dùng cho "Thử tạo ảnh" và ảnh bài học).
   `vip_lesson.check_image` vốn đã bỏ qua bước verify nếu không có PIL nên không có đường đồng bộ nào hỏng → không cần nạp nền sau ready. Wheel pillow vẫn nằm trong `www/vendor/pyodide`.
3. **Bỏ dữ liệu 6000 từ khỏi `bot.zip`**: `build_bot_zip()` không đóng `bot/webapp/vocab6000/data/**`. `_apply_patches()` thay `vocab6000._json` bằng `_v6_reader`:
   ưu tiên file local (bot VPS/test), không có thì `pyodide.http.open_url(<www>/webapp/vocab6000/data/<tên>)` (XHR đồng bộ trong worker), cache theo tên file.
   URL gốc `www` truyền từ worker qua `boot` meta (trường mới `www`, cập nhật cả worker + runtime). Đã rà: chỉ `vocab6000._json` đọc thư mục này; `vocab6000_smart._smart` đi qua `v6._json`.
4. **Hoãn vòng nền**: `rt.start_background()` chạy sau `ready` + 8 s (`BACKGROUND_DELAY_MS`), logic vòng nền không đổi.
5. **Bỏ thăm dò key 3 s**: `pushKeys()` khi lưu Cài đặt/onboarding (đã có), sự kiện `storage`, `resume` (mới), đóng WebApp (mới, mọi màn); interval 30 s làm lưới an toàn.
   `pushKeys`/`Server.send` an toàn khi worker đang dừng (sau lỗi chờ người dùng bấm khởi động lại).
- `tools/node_harness.mjs`: nạp gói giống worker (không pillow), tùy chọn `copyVocabData`, `beforeBoot`.

### Số đo (máy dev, Chrome headless — KHÔNG phải điện thoại)
| | Nền (GĐ0) | Sau GĐ4 |
|---|---|---|
| `bot.zip` | 1,32 MB (195 file, giải nén 7,98 MB) | **0,33 MB** (68 file, giải nén 1,15 MB) |
| `www/` | 26,59 MB | 25,65 MB |
| Mở lần đầu → ready (TB 3 lần) | 3717 ms | **3479 ms** |
| Mở lại → ready | 3503 ms | **3402 ms** |
| Bước gói+dữ liệu (step2→4) | ~465 ms | ~342 ms |
- Phần còn lại chủ yếu là `loadPyodide` (~1,8 s) và `rt.boot` (import bot + `init_db`, ~1,27 s) — không đổi trong giai đoạn này.
- Thời gian trên Android thật: **CHƯA XÁC MINH**.

### Test (kết quả thật)
- `node tools/test_pyodide.mjs` → **24/24** (thêm 8): boot không có dữ liệu 6000 từ local; Pillow không nạp lúc boot; `index()`/`topic_words()`/`smart/` đọc qua HTTP (open_url giả đọc file thật), cache không tải lại; dashboard phần 6000 từ chạy; `ensure_pillow()` nạp được.
- Build OK; `tools/measure.py --label gd4`; `tools/measure_boot.py --runs 3 --label gd4`.
- `webcheck.py` → 8 trang + 34 màn 6000 từ, **0 lỗi** (đọc dữ liệu qua XHR thật trong worker); `e2e.py` **28/28** (6000 từ: danh sách, Mindmap chế độ server, Học từ ghi DB, Tiến độ);
  `e2e_image.py` **6/6** (Thử tạo ảnh có kích thước 512×512 → Pillow nạp lười chạy); `e2e_backup.py` 17/17; `bash tools/test_all.sh` đạt.

## GIAI ĐOẠN 5 — Không chặn worker khi gọi AI

### Thay đổi
1. **Một logic thử model/key cho cả đồng bộ và async** (không nhân bản): `bot/system/plan_driver.py` (mới) có `drive_sync`/`drive_async` chạy "kế hoạch thử" viết dạng generator
   (yield bộ tham số, nhận `('ok', kết quả)` hoặc `('err', lỗi)`).
   - `ai.py`: `_attempt_loop` (lùi model khi 404, bỏ key còn lại khi 503 HIGH_DEMAND, báo registry), `_text_plan`, `_audio_plan`; tách phần thuần `_retry_without_field`,
     `_parse_call_response`, `_parse_json_reply`, `_feedback_prompt`, `_conversation_prompt`, hằng `JSON_ONLY_NATIVE/TEXT`, `AUDIO_TIMEOUT`.
     `generate`, `_generate_json_native`, `generate_json`, `generate_json_audio`, `transcribe_and_feedback`, `generate_conversation`, `_call` giữ nguyên chữ ký và hành vi
     (`_call` vẫn gọi `requests.post` như cũ). Khác biệt nhỏ có chủ đích: chấm bài nói (`generate_json_audio`) giờ cũng bỏ các key còn lại của model đã báo 404/503 (trước đây vẫn thử tiếp cùng model).
   - `tts.py`: `_wav_plan` (2 cổng interactions/generateContent × giọng), `_rotate_plan` (model × key, nghỉ 10 phút cặp 429), `_interactions_request`/`_generate_request`/`_tts_response`/`_post_tts`,
     `SYNTH_ARGS`; `synthesize*`/`_rotate`/`_wav_from_api`/`_via_*` giữ chữ ký.
2. **Bản async trong `pyshims/app_runtime.py`** (`_install_async_ai`): `_http_json` dùng `pyodide.http.pyfetch` (header `x-goog-api-key`, body JSON, `asyncio.wait_for` + `AbortController` hủy fetch khi hết giờ);
   lỗi: HTTP → cùng chuỗi `Gemini HTTP <mã>: …`/`TTS HTTP <mã>: …` như bản đồng bộ; hết giờ → `… request timed out after Ns`; mất mạng → `… network error: …`.
   Đăng ký vào `_ASYNC_OVERRIDES`: `ai.generate`, `generate_json`, `_generate_json_native`, `generate_conversation`, `generate_json_audio`, `transcribe_and_feedback`,
   `tts.synthesize`, `synthesize_fast`, `synthesize_vietnamese` → mọi `await asyncio.to_thread(<hàm đó>, …)` (16 chỗ trong `bot/commands`) chạy async. Chỗ gọi đồng bộ trực tiếp giữ bản sync.
   Vẫn đoán mime audio (`_sniff_audio_mime`) như `_call` override cũ. Không áp cho audio bài kho (GĐ7). Bật mặc định; tắt bằng `APP_ASYNC_AI=0`.
   Bản async không dùng `_ai_slot` (semaphore luồng) vì worker một luồng — giữ semaphore qua `await` có thể chặn cả vòng sự kiện.

### Test (kết quả thật)
- `node tools/test_pyodide.mjs` → **31/31** (thêm 7), dùng **pyfetch thật** tới máy chủ Gemini giả chạy bằng Node:
  Gemini chậm 5 s → trong lúc chờ `GET /api/v6/state` trả 200 sau **40 ms**; `generate_json` async trả đúng sau ~5,04 s, key đi qua header; 404 → lùi `gemini-4-hydrogen → gemini-4-argon` và đánh dấu model;
  chuỗi lỗi HTTP 500 của bản async **giống hệt** bản đồng bộ; hết giờ 1 s → "Gemini request timed out after 1s"; `tts.synthesize_fast` async trả WAV + giọng.
- Hồi quy bản đồng bộ: `test_models.py` 14/14 (xoay TTS 40 lần chia đều 2 model, 429, model tắt…), `test_model_registry.py` 54/54 (404 lùi model, 400 thinkingConfig gửi lại 1 lần), `test_runtime_py.py` 24/24.
- Sau build: `e2e.py` **28/28** (chấm bài viết, chat, TTS… đi qua bản async; Playwright chặn & giả lập Gemini), `e2e_lesson.py` OK, `bash tools/test_all.sh` đạt.
- **CHƯA XÁC MINH**: trên Android WebView thật (CORS của pyfetch tới generativelanguage.googleapis.com giống fetch của WebApp nên kỳ vọng chạy được); e2e trên Chrome không phân biệt được yêu cầu nào đi đường async
  (Chrome mới có JSPI nên cả `requests` đồng bộ cũng hiện là `fetch`) — bằng chứng đường async là test Node ở trên.

## GIAI ĐOẠN 6 — Tiết kiệm quota/token

### Thay đổi
1. `bot/system/ai.py` → `_attempt_loop` (dùng chung đồng bộ + async):
   - **429**: lỗi nêu tên model (`model: <id>`/`PerModel`) → chỉ nghỉ cặp (model, key); không nêu → **key nghỉ** và bỏ key đó cho mọi model còn lại của yêu cầu.
     Thời gian nghỉ lấy từ "Please retry in Ns"/`retryDelay` (15–600 s), mặc định 60 s. Mọi key/cặp đang nghỉ → không gửi request, báo "Gemini HTTP 429: mọi key đang tạm nghỉ…".
   - **Key sai** (HTTP 401; 400/403 có `API_KEY_INVALID`/"API key not valid"/…) → bỏ key ngay (nghỉ 10 phút), không thử model khác với key đó.
   - **Trần số lần thử** mỗi yêu cầu: `min(số key × 2, 6)`, đổi bằng `GEMINI_MAX_ATTEMPTS`. Lỗi model vĩnh viễn (404) **không tính vào trần** (không tốn quota, cần để lùi sang model còn sống).
   - Giữ `_PRIORITY_MODELS`, xử lý 503 HIGH_DEMAND, đánh dấu model không khả dụng như cũ.
2. **thinkingConfig**: mặc định `thinkingLevel = low` (`models.json → thinking.default_level`; `GEMINI_THINKING_LEVEL` ưu tiên, `off` để tắt);
   chỉ gửi khi Models API báo `thinking=true` hoặc tên khớp `thinking.supported_patterns` (mặc định `gemini-3+`/`gemini-4…`; không gửi cho 2.5);
   400 nhắc `thinkingConfig` → gửi lại 1 lần không có trường đó và ghi nhớ theo model (cơ chế GĐ3).
3. **maxOutputTokens theo tác vụ** (chỉ caller chắc chắn ngắn): đề bài viết/nói (`writing.py`, `speaking.py`) 4096; chấm câu/hội thoại 6000 từ (`vocab6000_ai._call_json`) 4096;
   nhận xét bài nói (`generate_json_audio`, `AUDIO_MAX_TOKENS`) 4096. Tạo bài dài, chấm bài viết dài, quiz, bài nghe giữ mặc định 32.768.
4. **Bộ đếm lượt gọi AI**: `bot/system/ai_usage.py` (mới) — bảng `app_ai_usage(day, feature, model, ok, fail)` tạo bằng `CREATE TABLE IF NOT EXISTS`, chỉ số đếm, giữ 60 ngày,
   không tạo CSDL mới nếu chưa có (test/công cụ); ghi từ `_attempt_loop` (text/json/speaking_audio) và `tts._rotate_plan` (tts/tts_fast).
   WebApp gọi Gemini trực tiếp → `AppWebView.usage.count()` (inpage) → `AppHost.usage` → localStorage `app_ai_usage_js` theo ngày (giữ 14 ngày):
   `vip_lesson_core.js` `post()` (lesson_text / lesson_tts / transcribe), `vip.html` `callGemini`/`tts` (webapp_text / webapp_tts).
   Cá nhân → **"Thống kê sử dụng AI (7 ngày)"** (`#fUsageBox`, mở ra mới tải): tổng, theo ngày, theo tính năng; worker thêm `call` `ai_usage` → `app_runtime.ai_usage()`.
- Sửa lỗi phát hiện trong lúc test: `model_registry.supports_thinking()` dùng `model_id()` (nhận dict) cho chuỗi → sẽ làm hỏng mọi lời gọi AI; đã sửa trước khi commit.

### Test (kết quả thật)
- `python3 tools/test_quota.py` (mới) → **17/17**: 429 mọi key (3 key) → 3 request, mỗi key ≤ 1 lần; gọi lại ngay → 0 request; 429 nêu tên model → cùng key sang model kế, nghỉ theo "retry in 39.4s";
  key sai → dùng đúng 1 lần rồi bỏ (10 yêu cầu sau chỉ dùng key tốt); 5 key toàn lỗi 500 → dừng ở 6 request; `GEMINI_MAX_ATTEMPTS=2` → 2; 3 model 404 vẫn tới model thứ 4;
  thinking "low" cho 3.x, không cho 2.5, `off` tắt; 400 thinkingConfig → gửi lại đúng 1 lần, lần sau không gửi; trần 4096 cho tác vụ ngắn; `app_ai_usage` đếm đúng, không chứa prompt/key; không tạo CSDL khi chưa có.
- Hồi quy: `bash tools/test_all.sh` đạt (test_models 14/14, registry 54/54, pyodide 31/31, single_audio 54/54…); build OK; `e2e.py` **28/28**;
  kiểm tra màn Thống kê trên Chrome: 2 lượt JSON từ Python + 1 lượt TTS từ WebApp hiện đúng, không lỗi JS (ảnh `test-shots/gd6_usage.png`).
- **CHƯA XÁC MINH**: chuỗi lỗi 429/401/403 thật của Gemini (dựa theo định dạng tài liệu công khai); mẫu `supported_patterns` cho các model 3.5/3.6/3.8/4 với key thật (sai thì chỉ tốn 1 request/model/phiên rồi tự nhớ).

## GIAI ĐOẠN 7 — Bài kho dùng một file audio + timeline

### Truy vết (trước khi sửa)
- Trong **app** (`_APP_ENV`: `LESSON_FACTORY_PREGENERATE_AUDIO/IMAGE=false`): `lesson_factory.generate_one` dừng ngay ở kiểm tra cờ (`must be true`), `generate_custom` **không có nơi gọi** →
  **audio bài kho không bao giờ được tạo trong app**; kho bài trong app chỉ có bài nếu được đưa sẵn vào CSDL/thư mục `lesson_assets`. Đường tạo audio bài kho chỉ chạy ở chế độ bot/máy chủ (cờ bật).
- Đường cũ: `_write_audio_assets` gọi `tts.synthesize` (xoay key×model) cho hội thoại → `lesson_en.mp3`, rồi `voice_coach.lesson_guidance` → `synthesize_vietnamese` → `guide_vi.mp3` (2 lần TTS, có xoay/thử lại).
- Trang xem: `live_webapp` đã có sẵn `audio_main` (`_shared_main_audio`, `audio_main_url`), `hoc_homnay.openWarehouseLesson` đã có nhánh `audio_main_url` → `LessonView.setLessonAudio`; chưa có ai ghi các khóa đó.
- **Quan trọng**: `learner.clean_incomplete_shared_lessons()` (chạy cả lúc app khởi động) **xóa** bài thiếu `audio_en_path`/`audio_vi_path` → nếu chỉ thêm file mới mà không sửa chỗ này, bài một file sẽ bị xóa.

### Thay đổi
1. `learner._migrate_shared_lessons`: thêm cột **nullable** `audio_main_path TEXT`, `audio_timeline_json TEXT`, `audio_format TEXT` (cơ chế `PRAGMA table_info` + `ALTER TABLE ADD COLUMN` có sẵn). Không xóa/đổi cột cũ.
2. `lesson_audio.py`: `AUDIO_SCRIPT_VERSION = 3` cho script một file (`build_main_script`, `prepare_main_script`, `preflight_main_script`, `pending_timeline`) — **port 1:1** `buildLessonAudioScript` của
   `vip_lesson_core.js` (giới thiệu Việt → hook/các bước/lời khuyên/thử thách → bối cảnh + hội thoại Anh; ID đoạn giống LessonView; nối `\n\n`; giới hạn 9000 ký tự, không chia nhỏ).
   Hàm v2 (`build_audio_script`, `attach_audio_script`, `audio_text`, `is_synchronized`) giữ nguyên hành vi (hằng `LEGACY_AUDIO_SCRIPT_VERSION = 2`).
   Bài chưa có `study_guide_vi` → ghi lời hướng dẫn của `voice_coach` vào bài (`ensure_study_guide`) để trang bài học hiển thị **đúng lời audio đọc** (LessonView dựng phần hướng dẫn từ `study_guide_vi`).
   `voice_coach.lesson_guide_parts()` (mới) tách 3 phần; `lesson_guidance()` ghép lại — **đã so 3000 bài ngẫu nhiên: kết quả giống hệt bản cũ**.
3. `tts.synthesize_once(text, language, style)`: **đúng 1 HTTP request** — model đầu danh sách, key đầu tiên chưa vừa 429 với model đó, một giọng, một cổng API; không chia nhỏ, không xoay, không thử lại.
   Lỗi → `TTSOnceError` (lớp con của `TTSExhaustedError` ⇒ `generate_one` bỏ bài ngay, **không** sang attempt khác). Đếm vào `app_ai_usage` là `lesson_tts`.
4. `lesson_factory._write_audio_assets`: mặc định (`LESSON_AUDIO_MODE=single`, mới trong `config.py`; `legacy` để quay về 2 file) ghi **một** `lesson_main.wav` (đuôi .wav thật),
   trả `audio_meta` (định dạng, giọng, timeline "pending" kèm `script_segments` = đúng các đoạn đã gửi TTS) → `commit_shared_lesson_atomic(..., audio_meta=)` ghi 3 cột mới.
5. Timeline: **WebApp căn** (không viết lại thuật toán bằng Python). `hoc_homnay.openWarehouseLesson`: bài có `audio_main_url` và timeline "pending" → `syncWarehouseAudio` gọi
   `VipLessonCore.syncLessonAudio` (Files API + Transcribe, **0 TTS**) trên `script_segments` đã lưu → `POST /api/lesson/<id>/timeline` (route mới, `live_webapp.lesson_timeline_save`,
   kiểm tra định dạng, chỉ ghi `audio_timeline_json`, 400/404/409 khi sai). Mở lại → dùng timeline đã lưu. Nút "Căn lại thời gian" (đã có trong LessonView) → căn lại thủ công. Không có key → nghe cả bài, nhắc thêm key.
6. Phát: có `audio_main_path` → player một file + timeline (đã có); chỉ có `audio_en/vi` → **y như cũ**. Telegram (`commands/lesson.py`): bài chỉ có audio chung → gửi 1 file audio.
7. Kiểm tra asset nhận **bộ cũ (en+vi+jpg) hoặc bộ mới (main+jpg)**: `learner.staged_asset_kind`, `_verify_asset_folder`, `commit_shared_lesson_atomic`, `shared_lesson_assets_ready`,
   `clean_incomplete_shared_lessons`, `reconcile_factory_inventory_from_filesystem`, `repair_shared_lesson_assets` (audio chung chỉ xét đường dẫn đã lưu + file chuẩn, không quét cả DATA_DIR), `_lesson_asset_paths`, `set_shared_lesson_asset`.

### Test (kết quả thật)
- `python3 tools/test_lesson_single_audio.py` (mới) → **31/31**: migration chạy thêm 2 lần không lỗi, DB cũ giữ dữ liệu; `synthesize_once` thành công = 1 request; lỗi 500/429/404/timeout/audio rỗng = **1 request, không thử lại**;
  `generate_one` thành công = **1 request TTS cho cả pipeline**, chỉ có `lesson_main.wav`, văn bản gửi TTS = script v3, timeline pending đúng ID; TTS lỗi = bỏ bài, **tổng 1 request cho 3 lượt attempt**, staging được dọn;
  bài cũ hai file vẫn đủ asset, không bị gán audio chung; dọn bài: giữ bài mới + bài cũ, xóa bài thiếu audio; lưu timeline không đụng file audio; đối chiếu thư mục nhận `lesson_main.wav`.
- `python3 tools/test_live_webapp_audio.py` → **19/19** (thêm 10: cột `audio_timeline_json`/`audio_format`, POST timeline hợp lệ/400×5/409 bài cũ/404, route đã đăng ký).
- `node tools/test_single_audio.js` → **58/58** (thêm 4: script Python v3 **trùng từng ký tự** với `buildLessonAudioScript` cho bài đầy đủ / chỉ dialogue gốc / dấu câu–khoảng trắng lạ; căn bài kho trên `script_segments` → 0 TTS, đủ đoạn).
- `node tools/test_pyodide.mjs` → **37/37** (thêm 6, runtime thật): CSDL app có 3 cột mới; GET chi tiết bài một file → `audio_main_url` + timeline pending; tải audio 200 `audio/wav`; POST timeline 200; mở lại trả timeline đã lưu; sai định dạng 400.
- `python3 /tmp/devtools/pwrun.py tools/e2e_warehouse_audio.py` (mới, Chrome) → **8/8**: mở bài kho → player một file, timeline 10/10 đoạn; **TTS=0**, Transcribe=1; POST timeline alignment=ok, không chứa key;
  mọi đoạn hướng dẫn/hội thoại có chỗ hiển thị; mở lại không Transcribe lại; bài kho cũ giữ player hai file; không lỗi console (ảnh `test-shots/gd7_warehouse_audio.png`).
- Hồi quy: build OK; `bash tools/test_all.sh` đạt; `e2e.py` **28/28**; `e2e_lesson.py` OK; `webcheck.py` 8 trang + 34 màn 6000 từ, **0 lỗi**.
- **CHƯA XÁC MINH**: tạo audio bài kho bằng Gemini TTS thật (một request ~1500 ký tự Việt+Anh) và Transcribe thật trên audio đó; Telegram gửi file WAV bằng `send_audio` (Telegram có thể hiện như tệp);
  chế độ `LESSON_AUDIO_MODE=legacy` (đường cũ không đổi, cần ffmpeg — không chạy trong container).

## GIAI ĐOẠN 8 — Bảo mật

### Thay đổi
1. `src/app.js` `nativeHttp`: allowlist `NATIVE_HTTP_HOSTS = ['api.cloudflare.com', 'docs.google.com']`, chỉ `https:` (grep: chỉ `app_runtime.generate_image_async` gọi `native_http`, tới api.cloudflare.com;
   báo cáo Google Form gọi CapacitorHttp trực tiếp, không qua cầu nối). Host khác → `{error}` + `console.warn`, **không gửi**.
2. **Rà chỗ chèn HTML** (`innerHTML`/`insertAdjacentHTML`/`outerHTML`, ~110 chỗ): src/app.js 33, vip.html 28, teacher_room.js 11, hoc_homnay.html 9, taobai.html 8, voice.html 6, translator.html 5, pretty.js 3,
   lesson_view.js 2, inpage.js/guide.js/api-key.html/vocab6000 util.js/home.js 1. Kết quả: nội dung AI/người dùng đều đã qua `esc()` (vip.html, teacher_room, voice, hoc_homnay, taobai, lesson_view…),
   tin nhắn gia sư qua `sanitizeHtml()` (template trơ + danh sách thẻ, href chỉ http/https/mailto) hoặc `markdown()` (escape trước, link chỉ https) trước khi tới `Pretty`; số/điểm band qua `Number()`.
   Gia cố 4 chỗ còn lại (rủi ro thấp): `zoom()` escape `src`; ảnh thử Cloudflare chỉ nhận `data:image/…;base64`; `api-key.html` `mask()` escape (khóa do người dùng nhập); `translator.html` mã ngôn ngữ phát hiện chỉ giữ `[\w-]`.
3. **CSP** `src/index.html`: `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'` (giao diện dùng nhiều thuộc tính style); `img/media-src 'self' data: blob:`;
   `connect-src 'self' blob: data: https://generativelanguage.googleapis.com wss://generativelanguage.googleapis.com https://docs.google.com https://api.cloudflare.com`; `frame-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'self'`.
   index.html không có script inline/onclick nên không cần `unsafe-inline` cho script. Worker Pyodide có CSP riêng (theo phản hồi worker.js) nên không bị thẻ này chặn; AdMob là lớp native.
   WebApp (7 trang, có script inline): chỉ thêm `connect-src` (self, blob, data, Gemini https+wss) + `object-src 'none'` + `base-uri 'self'`, không đặt `script-src`.
4. Log `[py]` và lỗi đưa vào `Chat.noteError`/báo cáo đi qua `redactSecrets()` (AIza…, `?key=`/`access_token=`/`token=`, `Bearer …`); `Report` dùng chung hàm này.
5. Công cụ test: `e2e.py`/`crawl.py` thay `page.wait_for_function(chuỗi)` bằng `wait_js()` (poll qua `page.evaluate`) vì CSP mới (không `unsafe-eval`) chặn cách Playwright biên dịch biểu thức chuỗi — đây là hạn chế của công cụ test, không phải của app.

### Test (kết quả thật)
- `node tools/test_security.mjs` (mới) → **28/28**: che key trong URL WebSocket Live/Bearer/access_token, log thường giữ nguyên; `Server.onMessage` in log `[py]` và `Chat.noteError` không lộ key;
  allowlist: cho phép 2 host https, chặn http, tên miền giả (`api.cloudflare.com.evil.test`), host lạ, URL hỏng; host lạ **không gửi request** + có warn; mọi host app_runtime gọi qua `native_http` nằm trong danh sách;
  CSP index.html (object-src none, không unsafe-inline/unsafe-eval cho script, connect-src đủ host), 7 trang WebApp có CSP; zoom/ảnh thử/mask đã gia cố.
- Sau build (CSP bật): `e2e.py` **28/28**, không lỗi JS/CSP trong console (gồm iframe WebApp); `e2e_backup.py` **17/17**; `e2e_image.py` **6/6** (Cloudflare qua `native_http`); `e2e_lesson.py` OK, không lỗi;
  `e2e_warehouse_audio.py` **8/8** (Files API + Transcribe chạy dưới CSP WebApp); `webcheck.py` 8 trang + 34 màn, **0 lỗi**; `bash tools/test_all.sh` đạt.
- **CHƯA XÁC MINH**: CSP trên Android WebView thật (Capacitor tiêm cầu nối bằng mã native nên kỳ vọng không bị chặn; AdMob native). Nếu thấy lỗi "Refused to …" trên máy thật: xóa thẻ meta CSP trong `src/index.html` là quay về như cũ.

## GIAI ĐOẠN 9 — Trải nghiệm người dùng

### Trace
- Cài đặt (`renderSettings`, nhóm `sAi`/`sData`) chưa có chỗ xem dung lượng; IndexedDB `english_coach_vip_audio` (store `audio`, keyPath `jobId`) giữ audio mọi bài AI mãi mãi.
- Mở lại một bài không còn bản ghi audio (`hoc_homnay.html`/`taobai.html` → `showStoredAudio(jobId, null)`) đã sẵn hiện nút **"Tạo lại audio"** (chỉ chạy khi người dùng bấm, 1 request TTS) → dọn audio không cần sửa WebApp.
- `inpage.js` `showAlert/showConfirm/showPopup` dùng `alert/confirm` của WebView (chặn luồng JS, giao diện hệ thống). Trang `api-key.html` đã có nút kiểm tra key (`models?pageSize=1`) nhưng chỉ báo "không hợp lệ hoặc bị khóa (HTTP 4xx)".
- Python đã có `error_taxonomy.py` (giữ nguyên, không đụng).

### Thay đổi
1. **Cá nhân → Dữ liệu → "Dung lượng & dữ liệu"** (`<details id="fStorageBox">`, đo khi mở): `navigator.storage.estimate()`; worker `call` mới **`storage_info`** (`pyshims/app_runtime.py` + nhánh trong `src/worker.js`, chỉ đọc kích thước)
   → CSDL (gồm -wal/-shm/-journal), `/app/bot/data/vip_lessons`, `/app/bot/data/backups` (+ số tệp), `lesson_assets`, còn lại; `EatBackup.idbUsage()` cho `english_coach_vip_audio` (audio/lessons), `english_ai_tutor_chat`, `vocab6000`.
2. **Dọn audio bài cũ hơn N ngày** (30/60/90/180, mặc định 60): `EatBackup.previewPruneAudio` → hộp xác nhận (số bài + dung lượng, nút đỏ "Xóa audio" / "Giữ lại") → `EatBackup.pruneAudio`
   **chỉ xóa bản ghi store `audio`** (audio + timeline) của bài có `createdAt` (của bản ghi audio, thiếu thì lấy của bài) cũ hơn N ngày; store `lessons` (nội dung + ảnh) giữ nguyên. Không đổi tên/phiên bản DB, không mở DB chưa có.
   Nút **"Xuất sao lưu đầy đủ"** gọi `exportFull(true)` (kèm audio).
3. **Kiểm tra key không tốn token**: nút `#fKeyCheck` (nhóm Dịch vụ AI) → `checkGeminiKey()` gọi `GET …/v1beta/models?pageSize=1` cho từng key, key đi trong header `x-goog-api-key` (không trên URL), hết giờ 15 s;
   hiện ✅/❌ + key che (`•••• 1234`) + lý do tiếng Việt. Trang `api-key.html` dùng cùng bảng lỗi khi có (`AppWebView.friendlyError`), giữ câu cũ làm dự phòng, offline → báo ngay.
4. **Bảng lỗi chung `friendlyGeminiError(status, body)`** (`src/app.js`, đưa ra `AppHost.friendlyGeminiError` và `window.AppWebView.friendlyError` trong `inpage.js`): mất mạng/offline, 400 key sai / key hết hạn,
   chặn vùng (`User location is not supported`), 401, 403 (chưa bật API / bị khóa / key bị giới hạn / chung), 404, 429, 5xx, 400 khác (trích lý do đã che key). Chỉ dùng để **hiển thị**; không thay chuỗi lỗi mà logic/test đang so khớp.
5. **Kiểm tra mạng** `blockOffline()`: `navigator.onLine === false` → hộp thoại báo ngay, không gọi — áp cho Kiểm tra key, Kiểm tra model mới, Thử tạo ảnh (Cloudflare), Ghi âm bài nói (`Recorder.start`).
6. **Hộp thoại**: `dialog()` dùng sheet của app (z-index 20, nằm trên WebApp 15) → `AppHost.dialog.{alert, confirm, popup}`; `inpage.js` `showAlert/showConfirm/showPopup` dùng sheet khi có, không có thì `alert/confirm` như cũ.
   Sheet bị đóng/thay thế (chạm nền, nút Back, sheet khác mở) → callback nhận `cancel`/`false`, không treo.

### Test (kết quả thật)
- `node tools/test_ux.mjs` (mới, vào `test_all.sh`) → **45/45**: 19 ca bảng lỗi (gồm body đã parse/null, che key, offline); `blockOffline`; `checkGeminiKey` đúng URL `models?pageSize=1`, key trong header, 400/lỗi mạng/hết giờ/offline;
  vỏ app nối đủ (AppHost, nút, 2 bước dọn, offline ở 4 thao tác); nạp `inpage.js` thật trong vm: có `AppHost.dialog` → không gọi alert/confirm, callback đúng; host cũ → fallback như trước.
- `node tools/test_backup_pack.mjs` → **19/19** (thêm `valueBytes`); `node tools/test_pyodide.mjs` → **38/38** (thêm `storage_info()` trên runtime thật).
- `python3 /tmp/devtools/pwrun.py tools/e2e_ux.py` (mới, Chrome) → **20/20**: mục Dung lượng đủ số liệu, đếm đúng 4 bài có audio; hộp xác nhận nêu "3 bài … Nội dung bài vẫn còn"; "Giữ lại" không xóa;
  "Xóa audio" chỉ còn audio bài 5 ngày (xóa cả bài 2 file cũ và bản ghi audio thiếu `createdAt`), 4 bài + 4 ảnh còn nguyên; đo lại sau khi dọn; kiểm tra key ✅/❌ + lý do, chỉ 2 request `models?pageSize=1`, key không lộ;
  offline → báo ngay, 0 request; WebApp `showPopup`/`showConfirm` hiện bằng sheet, callback đúng, chạm nền → false; `api-key.html` hiện lý do tiếng Việt; không có alert gốc, không lỗi JS/CSP. Ảnh `test-shots/ux_*.png`.
- Hồi quy: build OK; `bash tools/test_all.sh` đạt; `e2e.py` **28/28**; `e2e_backup.py` **17/17**; `webcheck.py` 8 trang + 34 màn, **0 lỗi**.
- **CHƯA XÁC MINH**: `navigator.storage.estimate()` và sự kiện offline trên Android WebView thật; nội dung lỗi Google thật cho key bị chặn vùng/hết hạn (bảng lỗi dựa trên định dạng lỗi công khai của Google, test bằng mẫu).

## GIAI ĐOẠN 10 — Giảm kích thước APK

### Trace / đo
- `android/app/src/main/res` **2,8 MB**: 11 `drawable*/splash.png` = **1,92 MB** (chỉ `styles.xml` → `AppTheme.NoActionBarLaunch` `android:background=@drawable/splash` tham chiếu; `capacitor.config.json` không có plugin SplashScreen);
  15 icon mipmap PNG = 0,75 MB. `core-splashscreen` đã có trong `build.gradle`, theme khởi động đã kế thừa `Theme.SplashScreen` nhưng chưa dùng thuộc tính của nó. `BridgeActivity` tự `setTheme(AppTheme.NoActionBar)` trong `onCreate`.
- **ssl**: Node harness (cùng gói với worker) — có ssl: sau boot `ssl`/`_ssl` có trong `sys.modules` (requests/urllib3 import tùy chọn), `_hashlib` không; **không ssl**: boot OK, import toàn bộ `system.*` + `commands.*` không lỗi,
  `hashlib` dùng `_sha1`/`_sha2` có sẵn. Không file Python nào `import ssl`. requests 2.32 bắt `ImportError` khi không có ssl; urllib3 2.5 trên Pyodide gửi HTTPS bằng backend emscripten (fetch/XHR của trình duyệt).
  Chạy thử bản build **không ssl** (bản sao www trong /tmp, không sửa www/): `test_pyodide` **38/38**, `e2e.py` **28/28** (Python gọi Gemini generateContent/TTS/interactions/models qua requests), `e2e_image` **6/6**, `e2e_lesson` OK.
  Khởi động A/B cùng phiên Chrome (4 lần mỗi bản, trung vị): có ssl **3436 ms**, không ssl **3117 ms** (≈ −0,3 s).

### Thay đổi
1. **Splash** → core-splashscreen: `AppTheme.NoActionBarLaunch` dùng `windowSplashScreenBackground=@color/splash_background` (#2B6CB0 = màu nền của `ic_launcher_foreground`, mới trong `values/splash.xml`),
   `windowSplashScreenAnimatedIcon=@mipmap/ic_launcher_foreground`, `postSplashScreenTheme=@style/AppTheme.NoActionBar`; bỏ `android:background=@drawable/splash`. Xóa 11 `splash.png` (không còn tham chiếu) và 10 thư mục `drawable-land/port-*` rỗng.
   Android 7–11: thư viện vẽ nền màu + biểu tượng qua `windowBackground` (không cần ảnh riêng). `MainActivity` không đổi.
2. **Icon mipmap → WebP lossless** (`exact`, giống từng điểm ảnh, kiểm bằng so sánh bytes), giữ tên resource, xóa PNG cùng tên. `tools/make_icons.py` ghi WebP và thôi tạo splash.png.
3. **Bỏ `ssl` + `libopenssl`** khỏi `loadPackage` (`src/worker.js`) và `PYODIDE_FILES` (`tools/build.py`) — file vẫn còn trong `vendor/pyodide/` (không sửa vendor). `tools/node_harness.mjs` nạp cùng bộ gói (`EAT_WITH_SSL=1` để so sánh).
4. Không bật `minifyEnabled/shrinkResources` (tùy chọn): điều kiện "chỉ giữ nếu assembleRelease chạy được" không kiểm được ở đây.

### Số đo
| | Trước | Sau |
|---|---|---|
| `android/app/src/main/res` | 2,8 MB | **0,64 MB** (splash −1,92 MB; mipmap 745 KB → 526 KB) |
| `www/` (`tools/measure.py`) | 25,65 MB (GĐ4) / 26,59 MB (gốc) | **24,12 MB** |
| `www/vendor/pyodide` | 15,94 MB | **14,37 MB** (−1,57 MB) |
| Khởi động (A/B cùng phiên) | 3436 ms | **3117 ms** |
- Ước tính APK giảm khoảng 3,5–3,7 MB (res + 2 gói ssl). **Kích thước APK/AAB thật: CHƯA XÁC MINH** — container không tải được Android SDK (dl.google.com bị chặn) nên không chạy được Gradle.

### Test (kết quả thật)
- `python3 tools/test_packaging.py` (mới, vào `test_all.sh`) → **18/18**: mọi gói worker/app_runtime nạp (+ phụ thuộc theo pyodide-lock) có file trong PYODIDE_FILES; không nạp/không chép ssl; Python không import ssl/_hashlib; harness = worker;
  12 file XML res + manifest đúng cú pháp; không trùng resource (.png + .webp); 15 tham chiếu @drawable/@mipmap/@color/@style đều có (gồm màu/theme của thư viện Capacitor, `smallIcon` thông báo); theme splash đủ 3 thuộc tính; không còn splash.png;
  15 icon WebP lossless (VP8L) đọc được, đúng kích thước theo mật độ. `make_icons.py` chạy được trên bản sao (ra WebP, không còn PNG).
- Hồi quy trên bản build mới: `bash tools/test_all.sh` đạt (test_pyodide **38/38** không ssl); `e2e.py` **28/28**; `e2e_ux.py` **20/20**; `e2e_backup.py` **17/17**; `e2e_warehouse_audio.py` **8/8**; `webcheck.py` 8 trang + 34 màn, **0 lỗi**.
- **CHƯA XÁC MINH**: `gradlew assembleDebug/assembleRelease` (aapt2 link) và giao diện splash trên máy thật (Android 12+ hệ thống cắt biểu tượng theo hình tròn giống icon launcher; Android 7–11 hiện nguyên ô vuông xanh trên nền cùng màu);
  Pyodide không ssl trên Android WebView thật (cùng mã urllib3/emscripten như Chrome nên kỳ vọng giống). Nếu lỗi: thêm lại `'ssl'` vào `loadPackage` + 2 file vào `PYODIDE_FILES`; splash: khôi phục `styles.xml` + splash.png từ bản backup.

## GIAI ĐOẠN 11 — Tài liệu, báo cáo, đóng gói

- `context/APP_CODE_MAP.md`: cập nhật Mục 1 (sơ đồ, luồng khởi động, vùng lưu), 2.2–2.3, 4.2, 5.5, 6.4, 7.7, 7.13, 7.21, 7.23, 8.1, 9 (bảng test mới), 10.1 (call/message/timeout), 10.4 (allowlist), 10.6 (CSP, mới); ghi chú cập nhật ở đầu file.
- `context/AI_CONTEXT_CORE.md`: sửa 2, 4.2, 4.7, 8; thêm 4.8–4.14 (RPC/khởi động lại worker, sao lưu `.eatbackup`, model registry, AI async/quota, schema mới, bảo mật, gói Pyodide/Android).
- `README.md`: `npm test`, định dạng sao lưu, model tự chọn, lưu ý `ssl`/`PYODIDE_FILES`, test mới.
- `IMPLEMENTATION_REPORT_UPGRADE.md` (mới): theo PROJECT_RULES §8 + hướng dẫn kiểm tra trên điện thoại.
- Đóng gói: ZIP toàn dự án + `upgrade.patch` (diff so với `66256b5`) trong thư mục dự án dùng chung `upgrade/`.

---

## ĐỢT BỔ SUNG 06/12/2026 — Gộp "trình độ Live" + Học ngữ pháp A1–C2 với giáo viên

Yêu cầu của Chung (06/12/2026): đưa bản `English_AI_Tutor_live_level_20261205.zip` (nâng cấp riêng, chưa đồng bộ) vào bản đã nâng cấp; thêm phần ngữ pháp A1 → C2 trong "Gặp giáo viên", giáo viên Live hội thoại trực tiếp, hướng dẫn tỉ mỉ cấu trúc và cách dùng.

### Gộp bản live level (commit b29e5f3)
- So bản tải lên với gốc `66256b5`: 8 file khác. 4 file chỉ bản live level sửa → lấy nguyên (`bot/system/live_teacher.py`, `bot/webapp/live_teacher.js`, `teacher_room.js`, `teacher_room.css`). 3 file cả hai bên cùng sửa → gộp 3 chiều `git merge-file`, không xung đột (`vip.html`, `voice.html`, `context/AI_CONTEXT_CORE.md`). `context/APP_CODE_MAP.md` xung đột ở phần ghi chú đầu file → giữ cả hai dòng ghi chú.
- Không đổi hợp đồng nào của bản nâng cấp: `client_context.live_level` là trường mới tùy chọn; localStorage mới `english_coach_live_level` (chỉ thêm).

### Học ngữ pháp với giáo viên
- **Trace:** `vip.html?teacher=1` → `teacher_topics.js` + `teacher_room.js`; `TeacherRoom.liveTopic()` → `payload()` → `client_context.conversation_topic` → `POST /api/vip/teacher/live/setup` → `live_teacher.build_system_instruction` → `topic_rule()`. Thêm ngữ pháp theo đúng đường này, không thêm route/API/bảng mới.
- **Mới** `bot/webapp/teacher_grammar.js`: 64 chủ điểm (A1 14 · A2 14 · B1 12 · B2 10 · C1 8 · C2 6), mỗi chủ điểm có mô tả, cấu trúc, mục tiêu, câu ví dụ Anh–Việt, lỗi người Việt hay mắc.
- `vip.html`: nút `#trOpenGrammar` "Học ngữ pháp với giáo viên" + thẻ `<script src="teacher_grammar.js">` (trước `teacher_room.js`). Không đổi id/route cũ.
- `teacher_room.js` (thêm, không viết lại): sheet `#trGrammar` (tab A1…C2 + Gần đây, tìm không dấu ưu tiên nguyên cụm), thẻ chi tiết dùng chung `#trDetail`, `payload()` nhánh `kind:'grammar'`, `?grammar=<id|level>`, "Chủ đề khác" quay về danh sách ngữ pháp, Esc đóng; `TeacherRoom.openGrammar/openGrammarTopic`. localStorage mới: `tr_gram_recent_v1`, `tr_gram_lv_v1`.
- `teacher_room.css`: `.tr-call-cta.grammar`, `.tr-g-note`, `.tr-g-form`, `.tr-g-mis`.
- `live_teacher.py`: `topic_rule()` nhận `kind == 'grammar'` → khối "GRAMMAR LESSON" 7 bước (khởi động → cách dùng + câu hỏi kiểm tra → cấu trúc từng phần → so sánh + lỗi người Việt và lý do → luyện có kiểm soát 6–10 câu → luyện tự do → tóm tắt); ngôn ngữ giảng theo khối LEVEL AND LANGUAGE nếu người học chọn trình độ, không thì theo trình độ chủ điểm (A1–A2 tiếng Việt là chính, B1 song ngữ, B2–C2 tiếng Anh). `GRAMMAR_LEVELS = APP_LEVELS + ('C2',)`; `APP_LEVELS` giữ nguyên. Kind `talk`/`roleplay`: instruction y hệt trước (so sánh với bản HEAD trên 5 trường hợp).

### Test (kết quả thật, 06/12/2026)
- `python3 tools/test_teacher_grammar.py` (mới, có trong `npm test`): 30/30 — dữ liệu, payload, `topic_rule` (7 bước, C2, chèn lệnh vẫn trong ngoặc kép, cắt độ dài), talk/roleplay giữ nguyên, `chosen_live_level`/`level_rule`/`vad_config`.
- `node tools/test_pyodide.mjs`: 42/42 (thêm 4 kiểm tra `build_system_instruction` trên runtime thật: không chọn trình độ → không có khối LEVEL/GRAMMAR; chủ điểm C2 → có GRAMMAR LESSON; A1 + ngữ pháp → có cả hai khối; chủ đề trò chuyện không đổi).
- `bash tools/test_all.sh`: tất cả đạt (423 kiểm tra).
- `python3 tools/e2e_teacher_grammar.py` (mới, Chrome headless): 19/19 — nút trên trang chính, 6 tab đúng số chủ điểm, tìm kiếm, thẻ chi tiết nổi trên danh sách, chọn trình độ A1, bấm học → `liveTopic()` kind grammar + `live_level` A1 (Live được thay bằng hàm giả, không gọi mạng), "Gần đây", "Chủ đề khác", Esc, `?grammar=<id>`, nút trình độ ở `voice.html`, không lỗi JS/CSP.
- `tools/e2e.py` 28/28, `webcheck.py` 0 lỗi (8 trang + 34 màn 6000 từ), `e2e_noauth.py` 0 lỗi, `e2e_ux.py`, `e2e_backup.py`, `e2e_warehouse_audio.py` đều đạt.
- **CHƯA XÁC MINH:** buổi học ngữ pháp thật với Gemini Live (cần key thật + điện thoại); chất lượng giảng thực tế phụ thuộc model Live.

### Sửa sau lần chạy CI đầu tiên trên GitHub (06/12/2026, run #92)
- Log Chung gửi: bước **Tests** dừng vì `test_lesson_single_audio.py` và `test_quota.py` lỗi `ModuleNotFoundError: No module named 'dotenv'` (máy chạy GitHub chỉ cài `requests pillow`; container dev có sẵn python-dotenv nên không lộ ra). 14 bước test còn lại đạt, gồm `test_packaging.py` (26 file PNG cũ đã xóa đúng).
- Sửa: hai test thêm `pyshims/` vào `sys.path` như các test khác (dùng `dotenv` giả của app). Không đổi mã app.
- Kiểm chứng: chạy `bash tools/test_all.sh` trong venv sạch chỉ có `requests` + `pillow` (giống CI) → tất cả đạt. Các bước sau Tests (Capacitor sync, Gradle build APK/AAB) chưa từng chạy với tài nguyên Android mới → **CHƯA XÁC MINH** cho tới lần chạy CI tiếp theo.
