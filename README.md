# English AI Tutor – Ứng dụng Android độc lập (bản A)

Gia sư tiếng Anh chạy **hoàn toàn trên điện thoại**: không cần máy chủ, không cần tài khoản. Người dùng tự nhập **Gemini API key** của mình (miễn phí tại aistudio.google.com/apikey). Key chỉ lưu trên máy và gọi thẳng tới Google.

> Bản A: mọi tính năng VIP được mở bằng key của người dùng, không có thanh toán. Phần VIP trả phí (Google Play Billing) gắn sau, xem mục 7.

---

## 1. Kiến trúc

Toàn bộ mã gia sư viết bằng Python (thư mục `bot/`: `system/` và `commands/`) chạy trong **Pyodide** (CPython 3.13 biên dịch sang WebAssembly, có SQLite) bên trong WebView của app. Lời nhắc AI, thuật toán ôn tập (SM-2/FSRS), bộ nhớ học viên, giáo viên Live, phân tích phiên nói, 6000 từ Mindmap… đều chạy ngay trên máy.

```
┌──────────────── Ứng dụng Android (Capacitor WebView) ─────────────────┐
│ index.html + app.js  — 5 khu vực: Trang chủ · Học tập · Gia sư AI ·     │
│                        Tiến độ · Cá nhân (+ màn Bài học, Kho bài)      │
│ tokens.css + app.css — Design System chung (sáng/tối) cho mọi màn      │
│   • hiển thị tin của gia sư (chữ định dạng, nút bấm, voice, audio, ảnh)│
│   • lưu lịch sử bài (IndexedDB): bài học không bao giờ mất, tìm lại   │
│   • khung WebApp (iframe): Mindmap, Giáo viên Live, Phiên dịch, VIP…  │
│        └─ inpage.js: cầu nối AppWebView, chuyển fetch('/api/…')       │
│                                                                        │
│ worker.js (Web Worker) — "máy chủ" chạy trên máy                      │
│   • Pyodide + SQLite (lưu bền bằng IDBFS)                              │
│   • app_runtime.py: lớp hội thoại appchat → chạy các màn học           │
│                     route /api/* → handler trong system/               │
│                     vòng nền: nhắc ôn, gửi từ hằng ngày, sao lưu…      │
└───────────────┬───────────────────────────────────────────┬──────────┘
                │ HTTPS / WebSocket (key của người dùng)    │ (tùy chọn)
        Google Gemini (văn bản, TTS, Live)        Cloudflare FLUX (ảnh)
```

| Phần | Cách làm trong app |
|---|---|
| Màn học dạng hội thoại (tin nhắn, nút bấm, lệnh /) | `commands/` viết theo kiểu Router/handler; `pyshims/appchat` là lớp hội thoại nội bộ (Router, Dispatcher, bộ lọc F, đối tượng tin nhắn) |
| API cho các trang WebApp `/api/vip/*`, `/api/v6/*` | `app_runtime.handle_http` gọi thẳng handler của `live_webapp.py`, `vocab6000_web.py`, `vocab6000_smart_web.py` (`pyshims/aiohttp/web.py` cung cấp phần API aiohttp.web cần thiết) |
| AI Learning Brain `/api/learning/*` (07/12/2026) | `bot/system/learning_hub.py` (event học chung, Ôn tập tổng hợp, Kế hoạch hôm nay, hồ sơ năng lực, báo cáo) + `learning_hub_web.py` (route, không qua VIP). WebApp gửi event bằng `bot/webapp/learning_events.js`; vỏ app hiển thị ở Học tập/Tiến độ/Trang chủ. Chi tiết: `docs/AI_LEARNING_BRAIN_IMPLEMENTATION.md` |
| CSDL SQLite `data/englishbot.db` | SQLite trong Pyodide, lưu bền trong bộ nhớ app (IDBFS) |
| Người học | Một người học trên máy (`config.LOCAL_USER_ID`), không có tài khoản, không cần xác thực |
| ffmpeg (chuyển ogg/mp3, chỉnh tốc độ) | Âm thanh giữ dạng WAV; ghi âm webm được giải mã bằng WebAudio |
| Gemini Live một lượt cho voice | WebSocket Gemini Live trong worker (`liveOneShot`) |
| Cloudflare FLUX (bị CORS chặn trong WebView) | Gọi qua HTTP native của Android (CapacitorHttp) |
| Vòng nền | Chạy khi app mở; khi app đóng, thông báo Android nhắc mở app, gia sư gửi bù |
| VIP | Bản A: màn hình "mở khóa bằng API key của bạn" |
| Đọc / nhận dạng giọng | Plugin TextToSpeech / SpeechRecognition native của Android |

---

Giao diện: xem `docs/UI_REDESIGN_AUDIT.md` (hiện trạng, kiến trúc mới) và `docs/UI_REDESIGN_REPORT.md` (bản đồ điều hướng, đối chiếu chức năng cũ → vị trí mới).

## 2. Cấu trúc thư mục

```
bot/                     Mã gia sư (Python) + trang WebApp. Tên thư mục giữ như cũ.
  system/                Lõi: AI, người học, ôn tập, giáo viên Live, 6000 từ, tạo bài…
  commands/              Các màn học (từ vựng, ngữ pháp, nghe, nói, viết, quiz, chat…)
  webapp/                Trang WebApp (VIP, Live, phiên dịch, tạo bài, 6000 từ) + dữ liệu 6000 từ
                         + app-theme-{dark,light}.css (màu của app phủ lên trang WebApp)
  env.example            Cấu hình mặc định đóng vào APK (không chứa key)
pyshims/
  app_runtime.py         Lớp nối mã gia sư ↔ app (vá, transport, router API, vòng nền, sao lưu)
  appchat/               Lớp hội thoại nội bộ (Router, Dispatcher, bộ lọc F, đối tượng tin nhắn)
  aiohttp/web.py         Đủ API aiohttp.web để handler WebApp chạy không cần máy chủ
  dotenv/, imageio_ffmpeg/   Bản thay thế nhỏ cho thư viện không chạy được trong Pyodide
src/                     Giao diện app: index.html, tokens.css (Design System), app.css, app.js, pretty.js, guide.js, ads.js, worker.js, inpage.js
vendor/pyodide/          Runtime Pyodide 0.29.5 + sqlite3, ssl, requests, pillow (~16 MB)
tools/
  build.py               Ghép www/ từ bot/ + src/ + vendor/ (vá đường dẫn WebApp, đóng gói bot.zip)
  e2e*.py, webcheck.py   Kiểm thử đầu-cuối trên Chromium (Gemini giả lập)
  test_models.py         Kiểm tra thứ tự model Gemini / giọng đọc
  node_harness.mjs       Chạy lõi Python trên Node để kiểm thử nhanh
  make_icons.py, make_store_assets.py   Icon, màn chờ, ảnh cửa hàng
android/                 Dự án Android (Capacitor 8)
.github/workflows/       android.yml (build APK/AAB), keystore.yml (tạo khóa ký)
```

---

## 3. Build APK (không cần cài Android Studio)

1. Tạo một repository **riêng tư** trên GitHub và đẩy toàn bộ thư mục này lên (nhánh `main`).
2. Vào tab **Actions** → workflow **Build Android APK** sẽ tự chạy (hoặc bấm *Run workflow*).
3. Khoảng 8–12 phút sau, mở lần chạy đó → mục **Artifacts** → tải `EnglishAITutor-apk-…`. Bên trong có `EnglishAITutor-x.y.z-debug.apk`.
4. Chép APK vào điện thoại và cài (cho phép "Cài ứng dụng không rõ nguồn gốc").

### APK release có chữ ký (để phát hành cho người dùng)
APK debug cài được bình thường. Để có APK release ký bằng khóa riêng (bắt buộc nếu đưa lên Google Play, và để cập nhật đè lên bản cũ):

```bash
keytool -genkeypair -v -keystore release.jks -alias englishtutor -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 release.jks > release.jks.b64
```
Trong GitHub → *Settings → Secrets and variables → Actions*, thêm:
`ANDROID_KEYSTORE_BASE64` (nội dung file .b64), `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
**Giữ file `release.jks` cẩn thận**: mất file này thì không cập nhật được app đã phát hành.

Gắn tag `v1.0.0` (`git tag v1.0.0 && git push --tags`) sẽ tạo GitHub Release kèm APK.

### Build trên máy tính (tùy chọn)
Cần Node 22, JDK 21, Android SDK (Android Studio):
```bash
npm ci
python3 tools/build.py bot
npx cap sync android
cd android && ./gradlew assembleDebug
```

---

## 4. Thêm tính năng / sửa mã gia sư

Sửa thẳng trong `bot/` (đây là bản mã duy nhất). Lưu ý khi thêm mới:
- dùng thêm thư viện Python ngoài thư viện chuẩn → thêm wheel Pyodide vào `vendor/pyodide`, `loadPackage` trong `worker.js` **và** `PYODIDE_FILES` trong `tools/build.py` (`python3 tools/test_packaging.py` báo thiếu). Gói `ssl` đã bỏ từ 05/12/2026 — đừng `import ssl` trong mã gia sư;
- thêm trang WebApp mới → thêm vào `ROUTE_MAP` trong `tools/build.py` và `ROUTES` trong `src/app.js`;
- gọi dịch vụ không cho phép CORS từ trình duyệt → chuyển qua cầu nối `native_http` như ảnh Cloudflare;
- trang WebApp lấy thông tin người học qua `window.AppWebView` (do `src/inpage.js` tạo), gọi API bằng `fetch('/api/…')` như bình thường.
- **không dùng Telegram**: không nạp `telegram-web-app.js`, không đọc `window.Telegram`, không chặn trang khi thiếu initData. Máy chủ trong app không xác thực (một người học trên máy); header `X-App-Session` chỉ để tương thích. `python3 tools/e2e_noauth.py` bấm các nút chính của từng WebApp và báo lỗi nếu còn chữ Telegram/initData.

Chạy `npm test` (nhanh, không cần trình duyệt) rồi `python3 tools/e2e.py` để kiểm tra lại trước khi phát hành.

### Model Gemini trong app

**Từ 05/12/2026 app tự chọn model** (`bot/system/model_registry.py`): hỏi Google danh sách model của key (ListModels, không tốn token), xếp mới nhất trước, mỗi tính năng dùng hồ sơ `newest` (tạo bài, audio bài học, chấm bài viết, giáo viên Live) hoặc `lite` (còn lại), lưu cache 12 giờ, mất mạng thì dùng cache rồi tới danh sách gợi ý trong `bot/models.json`. Model bị Google tắt (404) tự bị bỏ. Xem/kiểm tra tại **Cá nhân → Dịch vụ AI → Model AI đang dùng**. Muốn ghim một model: biến `GEMINI_MODEL_PIN_<LOẠI>`; chỉnh gợi ý/hồ sơ: sửa `bot/models.json` rồi `python3 tools/test_model_registry.py`.

Lớp cũ dưới đây vẫn giữ làm dự phòng khi chưa có danh sách từ Google. Danh sách model lấy từ `bot/env.example` (đóng vào APK thành `bot/.env`), rồi app chỉnh lại khi khởi động (`_tune_gemini_models()` trong `pyshims/app_runtime.py`):
- **Văn bản** (chat, chấm bài, tạo bài): thử `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` trước, sau đó các model còn lại theo thứ tự ngẫu nhiên. Bỏ `gemini-3.5-flash` và `gemini-3.7-flash` vì Google tự chuyển chúng sang `gemini-3.6-flash` / `gemini-3.8-flash` (gọi trùng).
- **Giọng đọc**: luôn thử `gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts` trước; `gemini-3.1-flash-tts-preview` và `gemini-2.5-flash-preview-tts` chỉ là dự phòng tới 18/12/2026 (ngày Google tắt sớm nhất), sau đó app tự bỏ. Hai trang WebApp có danh sách viết cứng (`vip.html`, `hoc_homnay.html`) được vá cùng quy tắc qua `HTML_PATCHES` trong `tools/build.py`.
- Khi Google công bố lịch tắt model mới: sửa `GEMINI_ROUTED_TEXT`, `GEMINI_TTS_LEGACY_UNTIL` (Python) và `APP_TTS_ORDER_JS` (build.py), rồi chạy `python3 tools/test_models.py`.

---

## 5. Kiểm thử

**Bộ test nhanh** (không cần trình duyệt/mạng/key, ~1 phút; CI chạy trước khi build APK):
```bash
npm test          # = bash tools/test_all.sh
```
Gồm: kiểm tra cú pháp toàn bộ Python/JS, runtime Python thật trong Pyodide (Node), bộ chọn model, quota/429, timeout RPC, sao lưu `.eatbackup`, audio bài học một request, bảo mật vỏ app (che key, CSP), UX (lỗi tiếng Việt, kiểm tra key, offline), đóng gói (gói Pyodide, tài nguyên Android), Học ngữ pháp A1–C2 + trình độ Live (`test_teacher_grammar.py`), AI Learning Brain (`test_learning_hub.py`: migration, event chống trùng, Ôn tập tổng hợp, Kế hoạch hôm nay, sao lưu/khôi phục).

Kiểm thử trình duyệt — Chromium headless, Gemini được giả lập (`PLAYWRIGHT_BROWSERS_PATH` trỏ tới Chromium của Playwright):

| Lệnh | Nội dung |
|---|---|
| `python3 tools/e2e.py` | Luồng học chính: khởi động, onboarding, từ vựng + TTS, ngữ pháp, quiz, viết, nghe, 6000 từ, Mindmap, VIP, gửi voice, kho bài, CSDL bền vững, hướng dẫn, điều hướng 5 khu vực, Tiến độ dữ liệu thật, lọc kho theo ngày, nút Back |
| `python3 tools/e2e_lesson.py`, `e2e_image.py` | Học hôm nay, tạo bài + ảnh Cloudflare |
| `python3 tools/e2e_play.py` | Yêu cầu CH Play (build với `CONTACT_EMAIL`, `REPORT_FORM_ID`, `REPORT_FORM_ENTRY`) |
| `python3 tools/e2e_ads.py`, `e2e_ads_open.py` | Quảng cáo |
| `python3 tools/e2e_contrast.py` | Độ tương phản chữ (sáng/tối) và kích thước nút ở 6 màn chính + các trang WebApp nền sáng |
| `python3 tools/webcheck.py` | Mọi trang WebApp và 34 màn 6000 từ |
| `python3 tools/e2e_teacher_grammar.py` | Gặp giáo viên → Học ngữ pháp A1–C2 (danh sách, thẻ chủ điểm, gửi chủ điểm cho giáo viên Live) + nút chọn trình độ ở Gặp giáo viên và Hội thoại Live |
| `python3 tools/e2e_noauth.py` | WebApp không còn đòi xác thực Telegram (Gặp giáo viên, Hội thoại Live, Phiên dịch, Tạo bài, Học hôm nay) |
| `python3 tools/test_models.py` | Thứ tự model Gemini / giọng đọc |
| `python3 tools/e2e_backup.py` | Xuất "Sao lưu đầy đủ" → nhập trên máy mới → đủ dữ liệu; `.db` kiểu cũ; file hỏng |
| `python3 tools/e2e_warehouse_audio.py` | Bài kho một file audio + căn thời gian, không gọi TTS khi mở |
| `python3 tools/e2e_ux.py` | Dung lượng & dọn audio cũ, kiểm tra key, offline, hộp thoại WebApp |
| `python3 tools/e2e_learning_hub.py` | Kế hoạch hôm nay, Ôn tập tổng hợp, Tiến độ (hồ sơ năng lực, báo cáo), nút chính Trang chủ, WebApp → sự kiện học; màn 360 px sáng/tối |
| `python3 tools/measure.py`, `measure_boot.py` | Đo kích thước build / thời gian khởi động |

### Sao lưu dữ liệu

**Cá nhân → Dữ liệu → Xuất bản sao lưu → Sao lưu đầy đủ** tạo tệp `.eatbackup` (ZIP chuẩn): `manifest.json` (định dạng `eatbackup`, phiên bản 1, build, số bản ghi), `englishbot.db` (SQLite tiến độ học), `idb/*.json` + `blobs/…` (kho trò chuyện, bài học AI, 6000 từ; audio bài học nếu tick "Kèm audio"), `localStorage.json` (cài đặt). **Không chứa API key/token.** "Khôi phục dữ liệu" nhận cả `.eatbackup` lẫn `.db` kiểu cũ; dữ liệu được gộp, file hỏng bị từ chối mà không đụng dữ liệu đang có. Mục **Dung lượng & dữ liệu** cho xem app đang dùng bao nhiêu bộ nhớ và dọn audio bài AI cũ (nội dung bài giữ nguyên).

---

## 6. Giới hạn cần biết

- **Chưa chạy trên điện thoại thật và chưa chạy với Gemini thật** trong môi trường dựng: Gemini được giả lập theo đúng định dạng API. Hãy cài APK và thử với key thật trước khi phát hành rộng.
- **Thời gian mở app**: lần đầu khởi động Python mất khoảng 4–10 giây tùy máy. Những lần sau, bài cũ hiện ngay, gia sư khởi động ngầm.
- **Dung lượng APK** khoảng 35–40 MB trước 05/12/2026 (runtime Python ~16 MB, dữ liệu 6000 từ, WebApp); bản nâng cấp bỏ ~3,5 MB (gói ssl, ảnh splash, icon WebP) — số đo APK thật chưa có.
- **Tác vụ nền**: Android không cho app web chạy liên tục khi đã đóng. Danh sách từ hằng ngày và nhắc ôn được báo bằng **thông báo Android** đúng giờ; khi mở app, gia sư gửi bù.
- **Không có kho bài học chung**: mỗi người tự tạo bài bằng "Tạo bài & hình ảnh"/"Học hôm nay" với key của mình.
- **Âm thanh**: giữ định dạng WAV (không có ffmpeg). Người học chỉnh tốc độ 0,75×–1,5× ngay trên trình phát.
- **Ảnh minh họa** cần Cloudflare token + Account ID của người dùng (tab Cá nhân → Dịch vụ AI). Không có thì bài học vẫn tạo, chỉ thiếu ảnh.
- **Nhận dạng giọng nói** dùng dịch vụ của Android (Google). Không có sự kiện ranh giới từ nên phụ đề tô sáng theo cả dòng.
- Tên cột CSDL `users.telegram_id`, `vip_lessons.telegram_sent_at` và giá trị nguồn `telegram_voice` / `telegram_review` là tên cũ, **giữ nguyên để dữ liệu và bản sao lưu đã có vẫn mở được**; người dùng không nhìn thấy chúng.

---

## 7. Gói PRO (06/12/2026) và VIP trả phí (bản B)

**Đã có gói PRO ở vỏ app** (`src/premium.js`): Trò chuyện với giáo viên và Hội thoại Live mỗi tính năng miễn phí 10 lượt/tháng (buổi 4 phút), Phiên dịch Live 2 lượt/tháng, Luyện thi IELTS & SAT chỉ dành cho PRO; PRO (1 · 3 · 6 · 12 tháng) mở không giới hạn + tắt quảng cáo; thanh toán Google Play qua RevenueCat khi đã cài plugin `@revenuecat/purchases-capacitor` và đặt biến `REVENUECAT_ANDROID_KEY`. Bảng giá, lý do khóa, checklist bật thanh toán: **docs/GOI_PRO_DE_XUAT.md**.

Phần dưới đây là hướng gắn VIP theo quota phía Python (chưa dùng):


Toàn bộ chỗ cần đổi nằm trong `pyshims/app_runtime.py`:
- `_apply_patches()`: hiện vá `billing.reserve_ai/refund_ai/quota_status` thành không giới hạn, và `boot()` cấp VIP trọn đời bằng `billing.grant_vip`. Bỏ hai chỗ này để dùng lại logic quota/VIP trong `system/billing.py`.
- `_app_router()`: hiện xử lý menu `menu:vip`, `vip:*`, `/vip`. Thay bằng màn hình mua gói (Google Play Billing).
- Xác minh giao dịch cần một backend nhỏ (ví dụ Cloudflare Worker miễn phí) giữ khóa bí mật; app gọi nó qua cầu nối `native_http`.

## 8. Quảng cáo (AdMob)
App có sẵn quảng cáo AdMob: banner, quảng cáo xen kẽ chỉ ở điểm dừng tự nhiên, video thưởng để tắt quảng cáo 2 giờ, quảng cáo gốc ở Trang chủ, có biểu mẫu đồng ý của Google. Chưa đặt mã AdMob thì app dùng mã thử nghiệm của Google. Xem **docs/QUANG_CAO_ADMOB.md**. Chính sách quyền riêng tư mẫu: `docs/privacy-policy.md`.

## 9. Hướng dẫn sử dụng cho người dùng

- Trong app: tab **Cá nhân** → **Trợ giúp** → **Hướng dẫn sử dụng** (15 mục: lấy Gemini API key từng bước, cách học, 6000 từ, giáo viên AI, nhắc học, sao lưu, quảng cáo, quyền riêng tư, khắc phục sự cố).
- Bản tài liệu: `docs/HUONG_DAN_SU_DUNG.md` (dùng để đăng web, gửi người dùng hoặc làm mô tả Google Play).
- Nội dung nằm ở **một chỗ**: `src/guide.js`. Sửa xong chạy `node tools/gen_guide.mjs` để cập nhật lại tệp .md.

## 10. Phát hành lên CH Play

Xem **`docs/play/HUONG_DAN_CH_PLAY.md`**: tạo khóa ký bằng workflow *Tạo khóa ký (1 lần)*, build ra file `.aab`, chính sách quyền riêng tư (`docs/play/website/`), Google Form nhận báo cáo nội dung AI, cách điền An toàn dữ liệu / Xếp hạng nội dung / Đối tượng, và thử nghiệm kín 12 người × 14 ngày. Chữ và hình cho trang cửa hàng: `docs/play/NOI_DUNG_TRANG_CUA_HANG.md`, `docs/play/assets/` (tạo lại bằng `python3 tools/make_store_assets.py`). Kiểm thử: `python3 tools/e2e_play.py`.

## 11. Giấy phép dữ liệu 6000 từ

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
