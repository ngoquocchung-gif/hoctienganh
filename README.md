# Engmio: English AI Tutor – ứng dụng Android độc lập

Gia sư tiếng Anh chạy **hoàn toàn trên điện thoại**: không cần máy chủ, không cần tài khoản. Người dùng tự nhập **Gemini API key** của mình (miễn phí tại aistudio.google.com/apikey); key chỉ lưu trên máy và gọi thẳng tới Google.

Ứng dụng **đa ngôn ngữ**: giao diện dịch đầy đủ 17 ngôn ngữ (40 ngôn ngữ có trong danh sách chọn), chọn một **ngôn ngữ sử dụng** là toàn bộ app và lời giải thích của giáo viên AI dùng ngôn ngữ đó, còn nội dung học luôn là tiếng Anh. Xem `docs/MULTILINGUAL_ARCHITECTURE.md`.

**Thư viện bài học cộng đồng (tùy chọn):** khi build có `COMMUNITY_LIBRARY_URL`, người học bật "Chia sẻ nội dung học AI với cộng đồng" để đóng góp bài AI vào thư viện chung trên Cloudflare (R2 + D1 + Worker của nhà phát triển) và tải bài của người khác về học ngoại tuyến, có phần giải thích theo ngôn ngữ của mình. Không gửi lịch sử trò chuyện, ghi âm, bài viết, điểm, tiến độ hay API key. Máy chủ và cách triển khai: `tools/community-library-worker/README.md`.

## 1. Kiến trúc

Toàn bộ mã gia sư viết bằng Python (`bot/system`, `bot/commands`) chạy trong **Pyodide** (CPython 3.13 biên dịch sang WebAssembly, có SQLite) bên trong WebView của app, trong một Web Worker.

```
┌──────────────── Ứng dụng Android (Capacitor WebView) ─────────────────┐
│ index.html + app.js  — 5 khu vực: Trang chủ · Học tập · Gia sư AI ·     │
│                        Tiến độ · Cá nhân (+ màn Bài học, Kho bài)      │
│ tokens.css + app.css — Design System chung (sáng/tối)                  │
│   • hiển thị tin của gia sư (chữ định dạng, nút bấm, voice, audio, ảnh)│
│   • lưu lịch sử bài (IndexedDB)                                        │
│   • khung WebApp (iframe): Mindmap, Giáo viên Live, Phiên dịch, …     │
│        └─ inpage.js: cầu nối AppWebView, chuyển fetch('/api/…')       │
│                                                                        │
│ worker.js (Web Worker) — "máy chủ" chạy trên máy                      │
│   • Pyodide + SQLite (lưu bền bằng IDBFS)                              │
│   • app_runtime.py: lớp hội thoại appchat → các màn học               │
│                     route /api/* → handler trong system/               │
│                     vòng nền: nhắc ôn, gửi từ hằng ngày, sao lưu…      │
└───────────────┬───────────────────────────────────────────┬──────────┘
                │ HTTPS / WebSocket (key của người dùng)    │ (tùy chọn)
        Google Gemini (văn bản, TTS, Live)        Cloudflare FLUX (ảnh)
```

| Phần | Cách làm trong app |
|---|---|
| Màn học dạng hội thoại | `commands/` viết theo kiểu Router/handler; `pyshims/appchat` là lớp hội thoại nội bộ (Router, Dispatcher, bộ lọc F, đối tượng tin nhắn) |
| API cho trang WebApp (`/api/vip/*`, `/api/v6/*`, `/api/learning/*`, `/api/practice/*`) | `app_runtime.handle_http` gọi thẳng handler trong `bot/system/*_web.py`; `pyshims/aiohttp/web.py` cung cấp phần API aiohttp.web cần thiết |
| CSDL SQLite `data/englishbot.db` | SQLite trong Pyodide, lưu bền bằng IDBFS |
| Người học | Một người học trên máy (`config.LOCAL_USER_ID`), không xác thực; header `X-App-Session` chỉ để tương thích |
| AI Learning Brain | `learning_hub.py` + `learning_hub_web.py`, xem `docs/AI_LEARNING_BRAIN.md` |
| Gói PRO | Ở vỏ app (`src/premium.js`); `app_runtime` vẫn cấp VIP nội bộ cho phần Python (vá `billing.reserve_ai/refund_ai/quota_status` và `grant_vip` trong `_apply_patches()`/`boot()`). Xem `docs/PRO_VA_QUANG_CAO.md` |
| Đa ngôn ngữ | Catalog `bot/i18n/` dùng chung cho JS (`src/i18n.js` → `window.AppI18n`) và Python (`bot/system/i18n.py`); vỏ app báo ngôn ngữ cho Python qua RPC `set_locale`; prompt AI lấy ngôn ngữ giải thích từ `language.language_context()` |
| Âm thanh | Giữ WAV (không có ffmpeg); ghi âm webm giải mã bằng WebAudio; đọc/nhận dạng giọng bằng plugin DeviceTts (tự viết, `android/app/.../DeviceTtsPlugin.java`) và SpeechRecognition của Android |
| Gemini Live một lượt cho voice | WebSocket Gemini Live trong worker (`liveOneShot`) |
| Cloudflare FLUX (CORS chặn trong WebView) | Qua HTTP native (CapacitorHttp), chỉ tới `NATIVE_HTTP_HOSTS` |
| Vòng nền | Chạy khi app mở; khi app đóng, thông báo Android nhắc mở app, gia sư gửi bù |

## 2. Cấu trúc thư mục

```
bot/                     Mã gia sư (Python) + trang WebApp
  system/                Lõi: AI, người học, ôn tập, giáo viên Live, 6000 từ, tạo bài, Learning Hub…
  commands/              Các màn học (từ vựng, ngữ pháp, nghe, nói, viết, quiz, chat…)
  webapp/                Trang WebApp + dữ liệu 6000 từ (`vocab6000/`)
  i18n/                  registry.json (40 ngôn ngữ), <locale>/app.json + bot.json, l1/ (hồ sơ người học theo tiếng mẹ đẻ)
  env.example            Cấu hình mặc định đóng vào APK (không chứa key)
  models.json            Hạt giống/dự phòng cho bộ chọn model Gemini
pyshims/
  app_runtime.py         Lớp nối mã gia sư ↔ app (vá, transport, router API, vòng nền, sao lưu)
  appchat/               Lớp hội thoại nội bộ
  aiohttp/web.py         Đủ API aiohttp.web để handler WebApp chạy không cần máy chủ
  dotenv/, imageio_ffmpeg/   Bản thay thế nhỏ cho thư viện không chạy được trong Pyodide
src/                     Giao diện app: index.html, tokens.css, app.css, app.js, worker.js, inpage.js, i18n.js,
                         premium.js, ads.js, analytics.js, keys.js, guide.js, pretty.js, theme.js, backup_pack.js, privacy.html
vendor/pyodide/          Runtime Pyodide 0.29.5 + sqlite3, requests, pillow
tools/                   build.py, test_*, e2e_*, make_icons.py, make_store_assets.py, gen_guide.mjs, pro-quota-worker/
android/                 Dự án Android (Capacitor 8)
.github/workflows/       android.yml (build APK/AAB), keystore.yml (tạo khóa ký)
docs/                    Tài liệu (mục 7)
context/                 Tài liệu cho AI/Claude Code (đọc theo `CLAUDE.md`)
```

## 3. Build APK (không cần cài Android Studio)

1. Tạo repository **riêng tư** trên GitHub và đẩy toàn bộ thư mục này lên (nhánh `main`).
2. Tab **Actions** → workflow **Build Android APK + AAB (Google Play)** tự chạy (hoặc *Run workflow*). Các bước: build `www/` + `bot.zip` → `bash tools/test_all.sh` → `cap sync` → Gradle.
3. Khoảng 8–12 phút sau, mở lần chạy → **Artifacts** → tải `Engmio-apk-…` (chứa `Engmio-x.y.z-debug.apk`). Chép vào điện thoại và cài.

**APK/AAB release có chữ ký** (bắt buộc để đưa lên Google Play và cập nhật đè bản cũ): chạy workflow **Tạo khóa ký (1 lần)** (`keystore.yml`), làm theo `HUONG_DAN.txt` trong artifact để đặt các secret `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`. **Giữ file `.jks` cẩn thận**: mất thì không cập nhật được app đã phát hành. Gắn tag `v1.0.0` (`git tag v1.0.0 && git push --tags`) tạo GitHub Release kèm APK.

**Biến GitHub Actions** (Settings → Secrets and variables → Actions → Variables): AdMob `ADMOB_TEST_DEVICES`, `ADS_ENABLED` (mã quảng cáo thật nằm trong `tools/build.py` và `android/app/build.gradle`, xem `docs/PRO_VA_QUANG_CAO.md`); PRO `REVENUECAT_ANDROID_KEY`, `PRO_ENTITLEMENT`, `PRO_FREE_LIMIT` / `PRO_FREE_INTERP` (0 = không giới hạn số buổi), `PRO_FREE_TEACHER_MIN` / `PRO_FREE_SESSION_MIN` / `PRO_FREE_INTERP_MIN` (4 phút), `PRO_QUOTA_URL` + secret `PRO_QUOTA_KEY`; thư viện cộng đồng `COMMUNITY_LIBRARY_URL` (địa chỉ Worker, không có secret nào trong app; xem `tools/community-library-worker/README.md`); CH Play `CONTACT_EMAIL`, `DEVELOPER_NAME`, `REPORT_FORM_ID`, `REPORT_FORM_ENTRY` (xem `docs/play/HUONG_DAN_CH_PLAY.md`).

**Build trên máy tính** (Node 22, JDK 21, Android SDK):
```bash
npm ci
python3 tools/build.py bot
npx cap sync android
cd android && ./gradlew assembleDebug
```
`CI=true` bật chế độ vá chuỗi nghiêm ngặt (`JS_PATCHES`/`HTML_PATCHES` thiếu đoạn gốc → lỗi).

## 4. Thêm tính năng / sửa mã gia sư

Sửa thẳng trong `bot/` (bản mã duy nhất). Lưu ý:
- Quy ước mã: **không comment/chú thích trong code, không để code chết hay file không dùng**.
- Dùng thêm thư viện Python ngoài thư viện chuẩn → thêm wheel Pyodide vào `vendor/pyodide`, `loadPackage` trong `src/worker.js` **và** `PYODIDE_FILES` trong `tools/build.py` (`python3 tools/test_packaging.py` báo thiếu). Không `import ssl` (gói `ssl` không nạp).
- Thêm trang WebApp mới → thêm vào `ROUTE_MAP` trong `tools/build.py` và `ROUTES` trong `src/app.js`.
- Gọi dịch vụ không cho phép CORS → chuyển qua cầu nối `native_http` (và thêm host vào `NATIVE_HTTP_HOSTS` + CSP).
- Trang WebApp lấy thông tin người học qua `window.AppWebView` (do `src/inpage.js` tạo), gọi API bằng `fetch('/api/…')`.
- **Không dùng Telegram**: không nạp `telegram-web-app.js`, không đọc `window.Telegram`; `python3 tools/e2e_noauth.py` báo lỗi nếu còn chữ Telegram/initData.
- Cột CSDL `users.telegram_id`, `vip_lessons.telegram_sent_at` và giá trị nguồn `telegram_voice`/`telegram_review` là tên cũ, **giữ nguyên** để dữ liệu và bản sao lưu đã có vẫn mở được.

### Model Gemini

App tự chọn model (`bot/system/model_registry.py`): hỏi Google danh sách model của key (ListModels, không tốn token), xếp mới nhất trước; mỗi tính năng dùng hồ sơ `newest` (tạo bài, audio bài học, chấm bài viết, giáo viên Live) hoặc `lite` (còn lại); cache 12 giờ; mất mạng thì dùng cache rồi tới `bot/models.json`; model bị Google tắt (404) tự bị bỏ. Xem/kiểm tra tại **Cá nhân → Dịch vụ AI → Model AI đang dùng**. Ghim một model: biến `GEMINI_MODEL_PIN_<LOAI>`.

Dự phòng khi chưa có danh sách từ Google: danh sách trong `bot/env.example` (đóng thành `bot/.env`) được chỉnh khi khởi động bởi `_tune_gemini_models()` trong `pyshims/app_runtime.py`. Hai model TTS cũ chỉ là dự phòng tới **18/12/2026** (ngày Google tắt sớm nhất), sau đó app tự bỏ; khi Google đổi lịch: sửa `GEMINI_TTS_LEGACY_UNTIL` (Python), `legacy_until` trong `bot/models.json` và `APP_TTS_ORDER_JS` (`tools/build.py`), rồi chạy `python3 tools/test_models.py`.

## 5. Kiểm thử

**Bộ test nhanh** (không cần trình duyệt/mạng/key, khoảng 1 phút; CI chạy trước khi build APK):
```bash
npm test          # = bash tools/test_all.sh
```
Gồm: cú pháp toàn bộ Python/JS, runtime Python thật trong Pyodide (Node), bộ chọn model, quota/429, timeout RPC, sao lưu `.eatbackup`, audio bài học một request, bảo mật vỏ app (che key, CSP), UX (thông báo lỗi theo ngôn ngữ, kiểm tra key, offline), đóng gói (gói Pyodide, tài nguyên Android), Học ngữ pháp A1–C2 + trình độ Live, Phiên dịch Live, máy chủ đếm lượt PRO, thư viện bài học cộng đồng (Worker R2 + D1, client, phía Python), Learning Hub, giáo viên Lily/Leo, API 4 trang kỹ năng, đa ngôn ngữ (catalog, nhận ngôn ngữ máy, prompt AI, 6000 từ theo ngôn ngữ, giọng đọc, RTL). `RUN_PYODIDE_TESTS=0` bỏ bước Pyodide; `RUN_E2E=1` chạy thêm `e2e_offline.py`, `e2e_backup.py`, `e2e_contrast.py` (cần Playwright và `www/` đã build).

**Kiểm thử trình duyệt** (Chromium headless, Gemini giả lập; cần `python3 tools/build.py bot` trước và Playwright):

| Lệnh | Nội dung |
|---|---|
| `python3 tools/e2e.py` | Luồng học chính: khởi động, onboarding, từ vựng + TTS, ngữ pháp, quiz, viết, nghe, 6000 từ, Mindmap, VIP, voice, kho bài, CSDL bền vững, hướng dẫn, điều hướng, Tiến độ, nút Back |
| `python3 tools/webcheck.py` | Mọi trang WebApp và các màn 6000 từ |
| `e2e_lesson.py`, `e2e_image.py` | Học hôm nay, tạo bài + ảnh Cloudflare |
| `e2e_play.py` | Yêu cầu CH Play (build với `CONTACT_EMAIL`, `REPORT_FORM_ID`, `REPORT_FORM_ENTRY`) |
| `e2e_ads.py`, `e2e_ads_open.py` | Quảng cáo |
| `e2e_contrast.py` | Tương phản chữ (sáng/tối), kích thước nút; thêm de/ru/ar/th/hi/ja/ko/zh: không tràn ngang, `dir` đúng, font |
| `e2e_language.py` | Một **ngôn ngữ sử dụng**: chọn lần đầu, đổi ở Cá nhân → Giao diện, cả app và WebApp đổi theo, mở lại vẫn giữ, gộp lựa chọn của bản cũ |
| `e2e_offline.py`, `e2e_rtl.py` | Ngoại tuyến: khởi động không key, ngôn ngữ đã lưu, 6000 từ; RTL (ar, he) và chữ dài (de, ru) ở các trang kỹ năng, Mô tả hình ảnh theo ngôn ngữ |
| `e2e_noauth.py` | WebApp không còn đòi xác thực Telegram |
| `e2e_backup.py` | Xuất "Sao lưu đầy đủ" → nhập trên máy mới (vi, ja → fr/en, ko): ngôn ngữ và tiến độ còn nguyên, không có API key; `.db` kiểu cũ; file hỏng |
| `e2e_warehouse_audio.py` | Bài kho một file audio + căn thời gian, không gọi TTS khi mở |
| `e2e_ux.py`, `e2e_sheets.py` | Dung lượng/dọn audio, kiểm tra key, offline, hộp thoại, đổi ngôn ngữ lúc chạy (de/ru/ar); bảng trượt |
| `e2e_teacher_grammar.py`, `e2e_teacher_lesson.py`, `e2e_teacher_voice.py` | Gặp giáo viên: ngữ pháp A1–C2, buổi 1–1, chọn Lily/Leo + giọng |
| `e2e_practice.py`, `e2e_speaking_menu.py`, `e2e_back_button.py` | 4 trang Luyện nói/nghe/viết/Kiểm tra, menu Luyện nói, nút Back |
| `e2e_learning_hub.py` | Kế hoạch hôm nay, Ôn tập tổng hợp, Tiến độ, WebApp → sự kiện học |
| `e2e_community.py` | Tab Cộng đồng trong Kho bài với Worker thư viện chạy cục bộ: tìm/lọc, tải về học ngoại tuyến, mở bài, nhãn "Từ cộng đồng", đồng ý chia sẻ, báo cáo |
| `e2e_live_pro.py`, `e2e_pro_exploits.py` | Hạn mức/khóa PRO ở Live, 21 tình huống lách |
| `measure.py`, `measure_boot.py` | Đo kích thước build / thời gian khởi động |

Ghi chú: `webcheck.py` và `e2e_learning_hub.py` hiện còn khẳng định lỗi thời; xem `docs/CHANGELOG.md` mục 2.

**Sao lưu dữ liệu:** Cá nhân → Dữ liệu → Xuất bản sao lưu → Sao lưu đầy đủ tạo tệp `.eatbackup` (ZIP chuẩn): `manifest.json`, `englishbot.db`, `idb/*.json` + `blobs/…` (kho trò chuyện, bài học AI, 6000 từ; audio nếu tick "Kèm audio"), `localStorage.json`. **Không chứa API key/token.** "Khôi phục dữ liệu" nhận cả `.eatbackup` lẫn `.db` kiểu cũ; dữ liệu được gộp, file hỏng bị từ chối mà không đụng dữ liệu hiện có.

## 6. Giới hạn cần biết

- **Chưa chạy trên điện thoại thật và chưa chạy với Gemini thật** trong môi trường dựng (Gemini được giả lập đúng định dạng API). Cài APK và thử với key thật trước khi phát hành rộng; danh sách kiểm tra ở `docs/CHANGELOG.md` mục 5–6.
- Lần đầu khởi động Python mất khoảng 4–10 giây tùy máy; những lần sau bài cũ hiện ngay, gia sư khởi động ngầm.
- Android không cho app web chạy liên tục khi đã đóng: danh sách từ hằng ngày và nhắc ôn đi qua **thông báo Android**; khi mở app, gia sư gửi bù.
- Kho bài học chung chỉ có khi nhà phát triển triển khai `tools/community-library-worker/` và build với `COMMUNITY_LIBRARY_URL`; không có thì mỗi người tự tạo bài bằng "Tạo bài & hình ảnh"/"Học hôm nay" với key của mình. Thư viện cộng đồng **chưa được deploy và thử trên Cloudflare thật** trong môi trường dựng (đã test với D1/R2 giả lập).
- Ảnh minh họa cần Cloudflare token + Account ID của người dùng; không có thì bài học vẫn tạo, chỉ thiếu ảnh.
- Nhận dạng giọng nói dùng dịch vụ của Android (Google); không có ranh giới từ nên phụ đề tô sáng theo cả dòng.

## 7. Tài liệu

| File | Nội dung |
|---|---|
| `CLAUDE.md`, `context/` | Bộ tài liệu cho AI/Claude Code: quy tắc làm việc, kiến trúc lõi, bản đồ file |
| `docs/MULTILINGUAL_ARCHITECTURE.md` | Kiến trúc đa ngôn ngữ: một ngôn ngữ sử dụng cho toàn app / tiếng Anh là ngôn ngữ đích, catalog, fallback, AI và 6000 từ theo ngôn ngữ, cách thêm bản dịch |
| `docs/UI_DESIGN.md` | Điều hướng, Design System, hợp đồng giao diện |
| `docs/AI_LEARNING_BRAIN.md` | Learning Hub: event, Ôn tập tổng hợp, Kế hoạch hôm nay, hồ sơ năng lực |
| `docs/PRO_VA_QUANG_CAO.md` | Gói PRO (hạn mức, giá, bật thanh toán, chống lách) và AdMob |
| `docs/CHANGELOG.md` | Tóm tắt các đợt nâng cấp, nội dung chưa xác minh, kiểm tra thủ công trên điện thoại |
| `docs/HUONG_DAN_SU_DUNG.md` | Hướng dẫn người dùng bản tiếng Việt (sinh từ `src/guide.js` + catalog `vi` bằng `node tools/gen_guide.mjs`; trong app: Cá nhân → Trợ giúp → Hướng dẫn sử dụng, hiện theo ngôn ngữ giao diện) |
| `docs/play/HUONG_DAN_CH_PLAY.md`, `docs/play/NOI_DUNG_TRANG_CUA_HANG.md`, `docs/play/assets/` | Phát hành CH Play: khóa ký, `.aab`, Data safety, thử nghiệm kín 12 người × 14 ngày, nội dung cửa hàng 17 ngôn ngữ và hình cửa hàng (`python3 tools/make_store_assets.py`) |
| `docs/privacy-policy.md`, `docs/play/website/` | Chính sách quyền riêng tư, trang web nhà phát triển, `app-ads.txt` |
| `tools/pro-quota-worker/README.md` | Cài máy chủ đếm lượt PRO (Cloudflare Worker + D1) |

## 8. Giấy phép dữ liệu 6000 từ

| Dữ liệu | Nguồn | Giấy phép |
|---|---|---|
| CEFR A1–B2 | CEFR-J Wordlist 1.5 | CC BY-SA 4.0 (ghi công: Tono Lab, TUFS) |
| CEFR C1 | Octanove Vocabulary Profile C1/C2 | CC BY-SA 4.0 |
| IPA UK | Britfone 3.0.1 | MIT |
| IPA US | CMU Pronouncing Dictionary | BSD |
| IPA bổ sung | WikiPron (Wiktionary) | CC BY-SA |
| Tần suất | wordfreq | CC BY-SA 4.0 (dữ liệu) |
| Nghĩa tiếng Việt, phân chủ đề/nhánh, gói giao tiếp | Biên soạn cho dự án | thuộc dự án |
| Nghĩa/ví dụ ở ngôn ngữ khác | Gemini tạo trên máy người dùng bằng key của họ, lưu cục bộ | không đóng trong app |

Do có dữ liệu CC BY-SA, nếu phát hành lại **bộ dữ liệu** thì cần giữ ghi công và cùng giấy phép.
