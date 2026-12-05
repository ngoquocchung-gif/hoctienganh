# ENGLISH AI TUTOR — AI CONTEXT CORE

> Tài liệu định hướng đọc mã cho AI/Claude Code. Được tổng hợp từ source ZIP `hoctienganh-main(5).zip`, kiểm tra ngày 05/12/2026.
> Mục tiêu: khi sửa một tính năng, đọc tài liệu này + đúng các file phụ thuộc; không nạp toàn bộ repository vào context.

## 1. Quy tắc sử dụng tài liệu này

1. Đọc file này đầu tiên trong mọi yêu cầu nâng cấp/sửa lỗi.
2. Xác định khu vực chức năng trong mục 6; chỉ đọc các file nguồn tương ứng và những dependency được gọi trực tiếp.
3. Không sửa file chỉ vì AI chưa hiểu. Trước khi sửa, phải truy vết nơi định nghĩa, nơi gọi, nơi build/copy và nơi kiểm thử.
4. Không coi tài liệu này là mô tả bất biến tuyệt đối. Chỉ cập nhật tài liệu khi kiến trúc, hợp đồng tích hợp, nguồn dữ liệu hoặc quy trình build thực sự thay đổi.
5. Source code luôn là sự thật cuối cùng. Nếu source khác tài liệu, ghi nhận sai lệch, xác minh luồng thực tế rồi mới sửa tài liệu.

## 2. Kiến trúc thực tế

Đây là Android app độc lập, kiến trúc chính:

```text
Android native shell (Capacitor)
  └─ WebView: src/index.html + app.js + CSS + plugin JS
       ├─ app.js: giao diện chính, điều hướng 5 tab, trạng thái, host WebApp/iframe
       ├─ worker.js: Web Worker chạy Pyodide + SQLite; lưu bền SQLite qua IDBFS
       │    └─ bot.zip được tools/build.py đóng từ bot/ + pyshims/
       │         ├─ pyshims/app_runtime.py: entrypoint/runtime adapter của app
       │         ├─ pyshims/appchat/: Router/Dispatcher/message compatibility layer
       │         └─ bot/commands + bot/system: tính năng và nghiệp vụ Python
       ├─ WebApp iframe: HTML/JS/CSS từ bot/webapp/ và các override
       │    ├─ src/inpage.js: tạo window.AppWebView; chuyển fetch('/api/...') về app
       │    └─ app.js/AppHost: nhận request iframe, gửi tới worker/app_runtime.handle_http
       └─ Capacitor plugins: AdMob, TTS, Speech Recognition, Filesystem, Notifications, Share

Build:
  tools/build.py → tạo www/ (đầu ra sinh tự động)
  npx cap sync android → đồng bộ www + plugin vào Android
  Gradle/GitHub Actions → APK/AAB
```

### Các lớp dữ liệu/lưu trữ không được nhầm lẫn

- SQLite của gia sư: nằm trong `/app/bot/data` bên Pyodide; worker mount IDBFS để lưu qua lần mở app.
- Lịch sử tin nhắn/kho bài của vỏ app: IndexedDB `english_ai_tutor_chat`, object store `msgs` trong `src/app.js`.
- Cài đặt và API key trên máy: localStorage do `src/app.js` quản lý (ví dụ các key Gemini, Cloudflare, tên người học).
- Dữ liệu 6000 từ: các JSON trong `bot/webapp/vocab6000/data/`; không phải source logic Python.
- Không phải app chạy backend VPS. Python chạy trên thiết bị qua Pyodide; các dịch vụ AI bên ngoài được gọi qua Internet bằng API key người dùng.

## 3. File duy nhất cần đọc trong mọi yêu cầu

**`context/AI_CONTEXT_CORE.md` — file này.**

Không có source-code file nào vừa phải được đọc cho mọi thay đổi, vừa có thể cam kết không bao giờ cần sửa. Các file nền tảng như `src/app.js`, `pyshims/app_runtime.py`, `tools/build.py` đều là code đang chạy và có thể cần nâng cấp khi thay đổi kiến trúc hoặc tích hợp.

## 4. Những hợp đồng kiến trúc quan trọng

### 4.1 Nguồn gốc và build artifact

- `bot/` là nguồn Python và WebApp gốc được build đưa vào ứng dụng.
- `src/` là nguồn vỏ app, cầu nối, CSS, worker, guide, quảng cáo và override.
- `pyshims/` là lớp tương thích/runtime để mã Python bot chạy trong Pyodide.
- `vendor/pyodide/` là runtime và wheel đã đóng gói; không sửa thủ công nếu không thay phiên bản/runtime/thư viện.
- `www/`, `bot.zip`, APK/AAB, `node_modules/`, thư mục Gradle build và cache là đầu ra/phụ thuộc sinh tự động; không sửa trực tiếp. Sửa nguồn rồi build lại.

### 4.2 Luồng khởi động Python

- `src/app.js` tạo Worker `worker.js` và gửi `boot`.
- `src/worker.js` nạp Pyodide, các package SQLite/SSL/requests/Pillow, mount IDBFS, tải `bot.zip`, đăng ký module JS `appbridge`, import `app_runtime` và gọi `boot()`.
- `pyshims/app_runtime.py` thiết lập môi trường, khởi tạo database, learner/billing/teacher memory/vocab6000, dựng dispatcher và đăng ký API routes.
- Không tự ý đổi tên message types hoặc payload giữa `app.js` ↔ `worker.js` ↔ `app_runtime.py`; phải kiểm tra cả ba đầu.

### 4.3 Luồng API của WebApp

- WebApp được nhúng bằng iframe trong `src/app.js`.
- `src/inpage.js` cung cấp `window.AppWebView` và chuyển `fetch('/api/...')` từ iframe thành request nội bộ qua host app.
- `src/app.js` nhận request từ iframe, chuyển thành `Server.http(...)`.
- Worker gọi `app_runtime.handle_http(...)`; route được dựng từ `live_webapp.add_routes(app)` (trong đó có tích hợp route 6000 từ).
- Khi thêm/sửa API, kiểm tra đủ: JS/HTML gọi API → inpage bridge → AppHost/Server → worker → app_runtime → handler Python → định dạng response.

### 4.4 Route WebApp và build

- `bot/system/live_webapp.py` đăng ký các route `/webapp/...` và `/api/...`; file này còn gọi đăng ký route 6000 từ.
- `tools/build.py` có `ROUTE_MAP` để đổi URL `/webapp/...` sang file tĩnh trong `www/webapp` khi build; đây không phải route API của Python.
- Thêm WebApp mới thường cần rà `bot/system/live_webapp.py`, `tools/build.py:ROUTE_MAP`, link/điểm mở trong `src/app.js` hoặc nơi gọi, và test tương ứng.
- `tools/build.py` copy `bot/webapp/` sang `www/webapp/`, chèn `inpage.js`, áp CSS theme và các patch, sau đó chép các file `src/webapp_overrides/` đè lên đường dẫn tương ứng.
- Với 6000 từ, file override trong `src/webapp_overrides/vocab6000/` có thể ghi đè bản gốc cùng đường dẫn trong `bot/webapp/vocab6000/`. Khi sửa giao diện 6000 từ, phải kiểm tra cả hai vị trí để không sửa nhầm file không được dùng.

### 4.5 Giao diện chính

- `src/index.html` chứa DOM/shell và các ID mà `src/app.js`, CSS và E2E tests phụ thuộc.
- `src/app.js` điều khiển điều hướng 5 khu vực (Trang chủ, Học tập, Gia sư AI, Tiến độ, Cá nhân), màn con, kho bài, WebApp iframe, cài đặt và bridge.
- `src/tokens.css` là Design System tokens; `src/app.css` định nghĩa component/layout vỏ app.
- `src/pretty.js` hiển thị nội dung tin nhắn/học liệu từ bot; `src/guide.js` là nguồn nội dung hướng dẫn; `src/ads.js` là logic AdMob phía frontend.
- Trước khi đổi DOM ID, `data-view`, `data-tile`, `data-cmd`, `data-webapp`, `data-guide`, kiểm tra code và tests dùng chúng.

### 4.6 Dữ liệu cũ và tính tương thích

- SQLite, backup và các dữ liệu học đã tạo là dữ liệu người dùng; không thay schema/column/enum tùy tiện.
- README ghi rõ một số tên cũ như `users.telegram_id`, `vip_lessons.telegram_sent_at`, `telegram_voice`, `telegram_review` vẫn cần giữ để dữ liệu/backup cũ đọc được.
- Trước khi đổi schema: đọc `bot/system/learner.py`, `bot/system/backup.py`, các nơi query/insert/update liên quan và thiết kế migration có thể chạy trên database đã tồn tại.
- IDBFS, IndexedDB, localStorage là ba vùng lưu độc lập; xác định đúng vùng trước khi sửa backup/restore/xóa dữ liệu.
- IndexedDB `english_coach_vip_audio` (trang `taobai.html`, `hoc_homnay.html`) đang ở **version 3**; store `audio` (keyPath `jobId`) chứa cả `viBlob`/`enBlob` của bài cũ và `audioBlob` + `audioTimeline` của bài mới trong cùng record. Không xóa store/field cũ; nâng version phải idempotent. Timeline của bài trên máy chỉ lưu ở record này (nguồn chuẩn), không lưu vào lesson JSON. `audio_timeline_version` hiện là **2** (thêm trạng thái `estimated`; mọi nơi kiểm tra "phát được" phải dùng `VipLessonCore.segmentPlayable()` thay vì so `timing_status === 'matched'`).

### 4.7 Model Gemini / TTS

- Cấu hình model gốc nằm trong `bot/env.example`; app điều chỉnh danh sách trong `pyshims/app_runtime.py` (`_tune_gemini_models`, `GEMINI_ROUTED_TEXT`, `GEMINI_TTS_PREFERRED`, `GEMINI_TTS_LEGACY_UNTIL`).
- `tools/build.py` có `APP_TTS_ORDER_JS` và `HTML_PATCHES` để đồng bộ thứ tự model TTS trong một số WebApp. Tránh cập nhật Python mà bỏ sót JS hoặc ngược lại.
- Khi thay model: kiểm tra `bot/system/ai.py`, `bot/system/tts.py`, `bot/system/live_model_registry.py`, `pyshims/app_runtime.py`, `tools/build.py`, `bot/env.example`, các trang WebApp hard-code model và `tools/test_models.py` tùy phạm vi.
- **Audio bài học AI (từ 2026-12-05):** mỗi lần tạo audio = **đúng 1 HTTP request TTS** (`synthesizeOnce` trong `vip_lesson_core.js`): không chunk, không ghép, không tự retry/xoay key/model/payload sau khi đã gửi; timeout/mất mạng ghi `ttsStatus=unknown`. Sau đó gọi `gemini-3.5-transcribe` (Files API + `v1beta/interactions`, `mode.type=verbatim`, `timestamp_granularities=['word']`, gợi ý `language_codes=['vi-VN','en-US']`; API trả 400 thì gửi lại 1 lần không kèm codes) để căn thời gian; Transcribe tính riêng, retry riêng không gọi TTS. Nếu còn câu tiếng Anh chưa khớp theo chữ (Transcribe có thể dịch/phiên âm tiếng Anh sang tiếng Việt), `syncLessonAudio` cắt đúng các khoảng đó từ WAV và Transcribe lại với `en-US` (tối đa thêm 1 lượt, 0 TTS); đoạn vẫn chưa khớp thì căn theo khoảng lặng thật giữa hai mốc chắc chắn (`timing_status='estimated'`, phát được). Không bịa thời gian khi không có bằng chứng (không có lời nói trong cửa sổ, cửa sổ lệch độ dài, nghi TTS bỏ sót câu). "Tạo lại audio" chỉ khi người dùng bấm xác nhận 2 lần. Không đưa lại chunking vào luồng này.

## 5. Các tài liệu hiện có: mức độ tin cậy và cách dùng

| File | Cách dùng |
|---|---|
| `README.md` | Tổng quan kiến trúc, cấu trúc, build, kiểm thử và hợp đồng tích hợp. Đọc khi bắt đầu dự án; đối chiếu code nếu có điểm khác. |
| `docs/UI_REDESIGN_REPORT.md` | Mô tả giao diện sau đợt redesign 04/12/2026; hữu ích cho navigation, DOM, tính năng và tests. Đây là báo cáo theo thời điểm, không phải luật bất biến. |
| `docs/UI_REDESIGN_AUDIT.md` | Audit **trước** redesign. Dùng để hiểu lịch sử/ID cần giữ; một số phần mô tả giao diện cũ nên không dùng làm mô tả UI hiện tại. |
| `docs/QUANG_CAO_ADMOB.md` | Chỉ đọc khi sửa AdMob/kiếm tiền/quyền riêng tư quảng cáo. |
| `docs/HUONG_DAN_SU_DUNG.md` | Tài liệu hướng dẫn người dùng, được sinh từ `src/guide.js`; không sửa trực tiếp nếu nội dung nguồn nằm trong guide.js. |
| `docs/play/HUONG_DAN_CH_PLAY.md`, `docs/play/NOI_DUNG_TRANG_CUA_HANG.md` | Chỉ đọc khi phát hành Google Play / sửa listing / Data Safety. |
| `docs/privacy-policy.md`, `src/privacy.html`, `docs/play/website/privacy-policy.html` | Đối chiếu riêng từng bản chính sách quyền riêng tư khi thay đổi xử lý dữ liệu. |

## 6. Bản đồ file cần đọc theo loại thay đổi

### A. Khởi động, runtime, lỗi app không chạy

Đọc:
- `src/app.js` (Server.start, RPC, xử lý worker messages, onReady)
- `src/worker.js` (boot, queue, message protocol, IDBFS, appbridge)
- `pyshims/app_runtime.py` (boot, dispatcher, route registration, handle_update, handle_http)
- `tools/build.py` (tạo bot.zip và www)
- `bot/requirements.txt`, `vendor/pyodide/package.json`, `tools/node_harness.mjs` nếu lỗi liên quan dependency/Pyodide.

### B. Sửa màn hình chính, điều hướng, dashboard, kho bài, settings

Đọc:
- `src/index.html`, `src/app.js`, `src/app.css`, `src/tokens.css`
- `src/pretty.js` nếu liên quan render câu trả lời/bài học
- `src/guide.js` nếu liên quan hướng dẫn
- `docs/UI_REDESIGN_REPORT.md`
- `tools/e2e.py`, `tools/e2e_contrast.py` (và `tools/e2e_ads.py` nếu liên quan quảng cáo).

### C. Sửa một kỹ năng hội thoại (từ vựng/ngữ pháp/nghe/nói/viết/quiz/chat/ôn tập)

Đọc file tương ứng trong `bot/commands/` trước; sau đó lần theo import sang `bot/system/`.
- Dùng `bot/commands/common.py` khi luồng dùng helper chung.
- Dùng `bot/system/learner.py` khi đọc/ghi tiến độ, hồ sơ, kết quả học, lịch sử hoặc database.
- Dùng `bot/system/ai.py`, `bot/system/teacher.py`, `bot/system/situations.py`, `bot/system/review_coach.py`, `bot/system/srs.py` khi tính năng thực sự gọi các module đó.
- Dùng `pyshims/appchat/` khi thay đổi Router/Dispatcher/message/filter compatibility; không nạp cả thư mục nếu chỉ sửa nội dung một màn.

### D. Giáo viên AI / Live / bộ nhớ giáo viên

Đọc tùy phần:
- `bot/system/live_teacher.py`, `live_audio.py`, `live_model_registry.py`
- `bot/system/teacher.py`, `teacher_memory.py`, `transcript_analysis.py`, `voice_coach.py`
- `bot/system/live_webapp.py` (API và trang WebApp)
- `bot/webapp/vip.html`, `live_teacher.js`, `teacher_room.js`, `teacher_topics.js`, `teacher_room.css`
- `bot/system/prompts/live_teacher_master.txt` nếu thay hành vi/role/prompt của giáo viên.

### E. Phiên dịch / live interpreter / lịch sử dịch

Đọc:
- `bot/webapp/translator.html`, `live_translator.js`, `live_interpreter.js`
- `bot/system/live_webapp.py`, `bot/system/translator_history.py`, `bot/system/live_model_registry.py`
- `src/inpage.js`, `src/app.js`, `pyshims/app_runtime.py` nếu có đổi bridge/audio/native HTTP.

### F. TTS, ghi âm, nhận dạng giọng, audio playback

Đọc:
- `bot/system/tts.py`, `bot/system/live_audio.py`, `bot/system/voice_coach.py`
- `src/app.js` (recording/audio player/native plugins), `src/worker.js` nếu đi qua worker
- `bot/webapp/voice.html`, các file `live_*.js` tương ứng
- `android/app/src/main/AndroidManifest.xml`, `package.json`, `android/app/build.gradle` nếu đổi plugin/quyền native
- `pyshims/app_runtime.py`, `tools/build.py`, `tools/test_models.py` nếu đổi model/format TTS.

### G. Hệ thống 6000 từ / Mindmap / dữ liệu từ vựng

Đọc theo phạm vi:
- Python: `bot/system/vocab6000.py`, `vocab6000_smart.py`, `vocab6000_ai.py`, `vocab6000_pron.py`, `vocab6000_web.py`, `vocab6000_smart_web.py`, `bot/commands/vocab6000.py`
- Frontend: `bot/webapp/vocab6000/` (chỉ các module/page liên quan)
- Override: `src/webapp_overrides/vocab6000/`
- Data: `bot/webapp/vocab6000/data/` (chỉ JSON/topic cụ thể, không nạp toàn bộ data vào context)
- Integration: `bot/system/live_webapp.py`, `tools/build.py`, `src/inpage.js` nếu API/route/build thay đổi.

### H. Bài học AI / tạo bài / hình ảnh / thư viện bài VIP

Đọc:
- `bot/system/lesson_factory.py`, `vip_lesson.py`, `lesson_engine.py`, `lesson_audio.py`, `image.py`
- `bot/system/live_webapp.py`
- `bot/webapp/hoc_homnay.html`, `taobai.html`, `vip.html`, `vip_lesson_core.js`, `lesson_view.js`, `lesson_view.css`
- `pyshims/app_runtime.py`, `src/inpage.js`, `tools/build.py` nếu đổi API, Cloudflare native HTTP, route hoặc quá trình build.

### I. AdMob, freemium, thông báo quảng cáo

Đọc:
- `src/ads.js`, `docs/QUANG_CAO_ADMOB.md`
- `src/app.js` (điểm gọi/điều kiện chặn quảng cáo)
- `package.json`, `package-lock.json`, `capacitor.config.json`
- `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle`
- `.github/workflows/android.yml` nếu giá trị cấu hình/secret đi từ CI.

### J. Android native, Capacitor plugin, quyền, icon, splash

Đọc:
- `capacitor.config.json`, `package.json`, `package-lock.json`
- `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`
- `android/app/src/main/java/vn/englishcoach/aitutor/MainActivity.java` nếu có logic native riêng
- resource liên quan trong `android/app/src/main/res/`
- `.github/workflows/android.yml` và `android/variables.gradle` nếu đổi build.

### K. CI/CD, APK/AAB, ký ứng dụng

Đọc:
- `.github/workflows/android.yml`, `.github/workflows/keystore.yml`
- `android/app/build.gradle`, `android/gradle.properties`, `android/variables.gradle`
- `package.json`, `package-lock.json`, `capacitor.config.json`, `tools/build.py`
- `docs/play/HUONG_DAN_CH_PLAY.md`.

### L. Hướng dẫn người dùng / chính sách / nội dung Play Store

- Nội dung hướng dẫn: sửa `src/guide.js`, sau đó `node tools/gen_guide.mjs` để sinh `docs/HUONG_DAN_SU_DUNG.md`.
- Privacy: đọc cả `src/privacy.html` và `docs/play/website/privacy-policy.html`; build tạo `www/privacy.html` từ template.
- Play Store: `docs/play/HUONG_DAN_CH_PLAY.md`, `docs/play/NOI_DUNG_TRANG_CUA_HANG.md`, `tools/make_store_assets.py` nếu thay asset.

## 7. Những file/folder không nên đưa vào context thường xuyên

- `vendor/pyodide/**`: runtime compiled lớn; chỉ đọc metadata/package manifest khi nâng cấp Pyodide hoặc wheel.
- `bot/webapp/vocab6000/data/**`: dữ liệu lớn; chỉ mở dữ liệu topic/item cần thiết.
- `android/gradle/wrapper/gradle-wrapper.jar`, binary `.png`, `.wasm`, `.whl`, `.zip`: không hữu ích khi đọc context văn bản.
- `package-lock.json`: chỉ đọc/đổi khi dependency thay đổi; không cần nạp cho sửa UI/logic.
- `tools/e2e*.py`: chỉ nạp test tương ứng với khu vực sửa; không cần nạp hết.
- `docs/play/assets/**`, `src/assets/**`: chỉ mở khi chỉnh hình/branding.

## 8. Các lệnh kiểm tra sau khi sửa

Chạy bộ kiểm tra nhỏ nhất theo phạm vi, rồi mở rộng trước khi phát hành:

```bash
# Build web bundle / bot.zip
python3 tools/build.py bot

# Luồng học, điều hướng, màn chính
python3 tools/e2e.py

# WebApp + các màn 6000 từ
python3 tools/webcheck.py

# Tạo bài / ảnh
python3 tools/e2e_lesson.py
python3 tools/e2e_image.py

# Ads / tương phản / không cần Telegram auth
python3 tools/e2e_ads.py
python3 tools/e2e_ads_open.py
python3 tools/e2e_contrast.py
python3 tools/e2e_noauth.py

# Model Gemini/TTS
python3 tools/test_models.py

# Đồng bộ Capacitor và build Android (môi trường có SDK/JDK)
npm ci
npx cap sync android
cd android && ./gradlew assembleDebug
```

Báo cáo `docs/UI_REDESIGN_REPORT.md` ghi kết quả test của lần redesign 04/12/2026; không được hiểu đó là kết quả test của một bản source mới sau này.

## 9. Danh sách “đọc nhưng không sửa nếu không có lý do kiến trúc”

Đây là các file hợp đồng cần được đọc khi đụng vào vùng tương ứng. Chúng **không phải bất biến tuyệt đối**:

| File | Mức bảo vệ khuyến nghị |
|---|---|
| `src/worker.js` | Không đổi protocol/IDBFS/appbridge nếu không hiểu tác động tới `app.js` và `app_runtime.py`. |
| `src/inpage.js` | Không thay cơ chế monkey-patch fetch/AppWebView nếu chưa kiểm tra mọi WebApp. |
| `pyshims/app_runtime.py` | File tích hợp trọng yếu; chỉ sửa đúng phần cần thiết, phải kiểm tra boot, API, dispatcher, DB và bridge. |
| `tools/build.py` | File build trọng yếu; mọi thay đổi cần kiểm tra ROUTE_MAP, patch, override, đóng gói, env scrubbing. |
| `src/index.html` | Không tùy tiện đổi ID/data-* hooks; có thể thay giao diện khi đồng bộ `app.js` và tests. |
| `src/tokens.css` | Design tokens chung; thay đổi có thể ảnh hưởng toàn app và WebApp theme. |
| `bot/system/learner.py` + schema DB | Bảo vệ dữ liệu học; migration bắt buộc khi schema thay đổi. |
| `capacitor.config.json` + Gradle/Manifest | Bảo vệ app ID, scheme, plugin, permission và build configuration. |

## 10. Hướng dẫn giao việc cho AI khi sửa code

Dán nguyên chỉ thị sau vào đầu yêu cầu sửa app:

> Đọc `context/AI_CONTEXT_CORE.md` trước. Chỉ đọc các file thuộc đúng nhóm chức năng và dependency trực tiếp được chỉ ra trong tài liệu; không nạp toàn bộ repository. Trước khi sửa, hãy truy vết definition → call sites → API/bridge → build/override → tests. Phân biệt source thật với file sinh tự động. Không sửa `www/`, bot.zip, APK/AAB hoặc output build trực tiếp. Bảo toàn các hợp đồng Worker/App Runtime/WebApp bridge, database cũ, route và DOM hooks. Không thay đổi file ngoài phạm vi trừ khi có dependency được chứng minh. Sau sửa, chạy test nhỏ nhất phù hợp và báo rõ file đã đọc, file đã sửa, test đã chạy, test chưa chạy và rủi ro còn lại.

---

## Ghi chú kiểm chứng

- Cấu trúc dự án, `README.md`, `tools/build.py`, `pyshims/app_runtime.py`, `src/worker.js`, `src/app.js`, `src/inpage.js`, route đăng ký và tài liệu UI đã được đối chiếu trực tiếp với source ZIP tại thời điểm tổng hợp.
- `docs/UI_REDESIGN_AUDIT.md` là audit trước redesign, trong khi `docs/UI_REDESIGN_REPORT.md` mô tả kết quả sau redesign; không trộn hai trạng thái giao diện.
- Những phần không thể xác nhận chỉ từ source ZIP (ví dụ runtime thật trên mọi thiết bị Android, Gemini key thật, quảng cáo production và build release trên CI) phải được kiểm tra riêng trên thiết bị/môi trường phát hành.
