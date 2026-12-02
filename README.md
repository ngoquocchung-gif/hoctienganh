# English AI Tutor – Ứng dụng Android độc lập (bản A)

Ứng dụng Android chạy **toàn bộ bot English AI Tutor V15 SMART MINDMAP ngay trên điện thoại**, không cần VPS, không cần Telegram, không cần máy chủ. Người dùng tự nhập **Gemini API key** của mình (miễn phí tại aistudio.google.com/apikey). Key chỉ lưu trên máy và gọi thẳng tới Google.

> Bản A: mọi tính năng VIP được mở bằng key của người dùng, không có thanh toán. Phần VIP trả phí (Google Play Billing hoặc PayOS) gắn sau, xem mục 7.

---

## 1. Ý tưởng chính: chạy chính mã Python của bot trên máy

Ứng dụng **không viết lại** bot. Toàn bộ thư mục `system/` và `commands/` của bot V15 chạy nguyên vẹn trong **Pyodide** (CPython 3.13 biên dịch sang WebAssembly, có SQLite). Nhờ vậy mọi lời nhắc AI, thuật toán ôn tập (SM-2/FSRS), bộ nhớ học viên, giáo viên Live, phân tích transcript, 6000 từ Mindmap… đều **giống bot đến từng dòng**.

```
┌──────────────── Ứng dụng Android (Capacitor WebView) ─────────────────┐
│ index.html + app.js  — giao diện chat kiểu Telegram                   │
│   • hiển thị tin nhắn HTML/Markdown, nút inline, voice, audio, ảnh    │
│   • lưu lịch sử chat (IndexedDB): bài học không bao giờ mất, tìm lại  │
│   • khung WebApp (iframe): Mindmap, Giáo viên Live, Phiên dịch, VIP…  │
│        └─ inpage.js: giả lập Telegram.WebApp, chuyển fetch('/api/…')  │
│                                                                        │
│ worker.js (Web Worker) — "máy chủ" chạy trên máy                      │
│   • Pyodide + SQLite (lưu bền bằng IDBFS)                              │
│   • app_runtime.py: aiogram thu nhỏ → chạy các handler của bot         │
│                     route /api/* → chính các handler aiohttp của bot   │
│                     vòng nền của bot.py: nhắc ôn, gửi từ hằng ngày…    │
└───────────────┬───────────────────────────────────────────┬──────────┘
                │ HTTPS / WebSocket (key của người dùng)    │ (tùy chọn)
        Google Gemini (văn bản, TTS, Live)        Cloudflare FLUX (ảnh)
```

| Thành phần của bot | Trên điện thoại |
|---|---|
| Tin nhắn Telegram, menu, nút inline | Khung chat trong app; các handler aiogram của bot chạy qua `pyshims/aiogram` (aiogram thu nhỏ) |
| VPS aiohttp `/api/vip/*`, `/api/v6/*` | `app_runtime.handle_http` gọi thẳng handler của `live_webapp.py`, `vocab6000_web.py`, `vocab6000_smart_web.py` |
| SQLite `data/englishbot.db` | SQLite trong Pyodide, lưu bền trong bộ nhớ app (IDBFS) |
| Xác thực Telegram initData | Người học cục bộ (`LOCAL_USER_ID`), không cần token |
| ffmpeg (chuyển ogg/mp3, chỉnh tốc độ) | Âm thanh giữ dạng WAV; ghi âm webm được giải mã bằng WebAudio |
| google-genai (Gemini Live một lượt cho voice) | WebSocket Gemini Live trong worker (`liveOneShot`) |
| Cloudflare FLUX (bị CORS chặn trong WebView) | Gọi qua HTTP native của Android (CapacitorHttp) |
| Vòng nền bot.py | Chạy khi app mở; khi app đóng, thông báo Android nhắc mở app, bot gửi bù |
| PayOS / VietQR, lệnh admin | Bản A: thay bằng màn hình "mở khóa bằng API key của bạn" |
| Web Speech (đọc / nhận dạng giọng) | Plugin TextToSpeech / SpeechRecognition native của Android |

---

## 2. Cấu trúc thư mục

```
bot/                     Mã bot V15 (không sửa). Thay bằng bản bot mới hơn khi nâng cấp.
pyshims/
  app_runtime.py         Lớp nối bot ↔ app (vá, transport, router API, vòng nền, sao lưu)
  aiogram/               aiogram thu nhỏ chạy thật (F filter, Router, Dispatcher, Bot giả)
  aiohttp/web.py         Đủ API aiohttp.web để handler của bot chạy không cần máy chủ
  dotenv/, imageio_ffmpeg/, qrcode/
src/                     Giao diện app: index.html, app.css, app.js, worker.js, inpage.js
vendor/pyodide/          Runtime Pyodide 0.29.5 + sqlite3, ssl, requests, pillow (~16 MB)
tools/
  build.py               Ghép www/ từ bot/ + src/ + vendor/ (vá đường dẫn WebApp, đóng gói bot.zip)
  e2e.py                 Kiểm thử đầu-cuối trên Chromium (Gemini giả lập)
  node_harness.mjs       Chạy backend Python trên Node để kiểm thử nhanh
  make_icons.py          Tạo icon và màn hình chờ
android/                 Dự án Android (Capacitor 8)
.github/workflows/android.yml   Build APK tự động trên GitHub
```

---

## 3. Build APK (không cần cài Android Studio)

1. Tạo một repository **riêng tư** trên GitHub và đẩy toàn bộ thư mục này lên (nhánh `main`).
2. Vào tab **Actions** → workflow **Build Android APK** sẽ tự chạy (hoặc bấm *Run workflow*).
3. Khoảng 8–12 phút sau, mở lần chạy đó → mục **Artifacts** → tải `EnglishAITutor-apk-…`. Bên trong có `EnglishAITutor-x.y.z-debug.apk`.
4. Chép APK vào điện thoại và cài (cho phép "Cài ứng dụng không rõ nguồn gốc").

### APK release có chữ ký (để phát hành cho người dùng)
APK debug cài được bình thường. Để có APK release ký bằng khóa riêng (bắt buộc nếu sau này đưa lên Google Play, và để cập nhật đè lên bản cũ):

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

## 4. Nâng cấp lên phiên bản bot mới

Khi bot có bản mới (V16…), thay thư mục `bot/` bằng mã bot mới (giữ cấu trúc `system/`, `commands/`, `webapp/`, `.env.example`) rồi push. Không cần sửa app, trừ khi bản mới:
- dùng thêm thư viện Python ngoài thư viện chuẩn (cần thêm wheel Pyodide vào `vendor/pyodide` và `worker.js`);
- thêm route WebApp mới (thêm vào `ROUTE_MAP` trong `tools/build.py` và `ROUTES` trong `src/app.js`);
- gọi dịch vụ không cho phép CORS từ trình duyệt (chuyển qua cầu nối `native_http` như ảnh Cloudflare).

Chạy `python3 tools/e2e.py` để kiểm tra lại trước khi phát hành.

### Model Gemini trong app

Danh sách model lấy từ `bot/env.example` (đóng vào APK thành `bot/.env`), rồi app chỉnh lại khi khởi động (`_tune_gemini_models()` trong `pyshims/app_runtime.py`):
- **Văn bản** (chat, chấm bài, tạo bài): thử `gemini-3.5-flash-lite` → `gemini-3.1-flash-lite` trước, sau đó các model còn lại theo thứ tự ngẫu nhiên. Bỏ `gemini-3.5-flash` và `gemini-3.7-flash` vì Google tự chuyển chúng sang `gemini-3.6-flash` / `gemini-3.8-flash` (gọi trùng).
- **Giọng đọc**: luôn thử `gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts` trước; `gemini-3.1-flash-tts-preview` và `gemini-2.5-flash-preview-tts` chỉ là dự phòng tới 18/12/2026 (ngày Google tắt sớm nhất), sau đó app tự bỏ. Hai trang WebApp có danh sách viết cứng (`vip.html`, `hoc_homnay.html`) được vá cùng quy tắc qua `HTML_PATCHES` trong `tools/build.py`.
- Khi Google công bố lịch tắt model mới: sửa `GEMINI_ROUTED_TEXT`, `GEMINI_TTS_LEGACY_UNTIL` (Python) và `APP_TTS_ORDER_JS` (build.py), rồi chạy `python3 tools/test_models.py`.

---

## 5. Kiểm thử đã chạy

`python3 tools/e2e.py`: Chromium headless, Gemini được giả lập. **15/15 đạt**:
khởi động runtime (~3,5 giây trên máy tính) · onboarding → `/start` · từ vựng mới (Gemini) + phát âm TTS · `/grammar` · quiz chấm điểm · luyện viết chấm bài · luyện nghe (bài + TTS + câu hỏi) · danh sách 6000 từ hôm nay · Mindmap 6000 từ chạy ở chế độ đồng bộ với CSDL trên máy · khu VIP IELTS & SAT · gửi voice → bot chấm nói · lịch sử chat còn sau khi mở lại · CSDL SQLite bền vững · tìm lại bài cũ.

Thêm (qua `node_harness.mjs` và Chromium): các API giáo viên Live (setup có system instruction cá nhân hóa, tool, kết thúc phiên + transcript), phiên dịch Live, tạo bài VIP, hội thoại Smart Mindmap, vòng nền tự gửi danh sách từ đúng giờ.

---

## 6. Giới hạn cần biết

- **Chưa chạy trên điện thoại thật và chưa chạy với Gemini thật**: môi trường dựng không có Android SDK và chặn kết nối tới Google. Gemini được giả lập theo đúng định dạng API; Gemini Live chỉ thử được nhánh dự phòng. Hãy cài APK và thử với key thật trước khi phát hành rộng.
- **Thời gian mở app**: lần đầu khởi động Python mất khoảng 4–10 giây tùy máy. Những lần sau, lịch sử chat hiện ngay, gia sư khởi động ngầm.
- **Dung lượng APK** khoảng 35–40 MB (runtime Python ~16 MB, dữ liệu 6000 từ, WebApp).
- **Tác vụ nền**: Android không cho app web chạy liên tục khi đã đóng. Danh sách từ hằng ngày và nhắc ôn được báo bằng **thông báo Android** đúng giờ; khi mở app, bot gửi bù tin vào khung chat (giống cơ chế gửi bù của bot).
- **Kho bài học chung** (lesson factory trên VPS tạo sẵn cho mọi người) không có trên máy: mỗi người tự tạo bài bằng "Tạo bài & hình ảnh"/"Học hôm nay" với key của mình.
- **Âm thanh**: giữ định dạng WAV (không có ffmpeg). Bài nghe không được tự chỉnh nhanh/chậm theo level như trên VPS; người học chỉnh tốc độ 0,75×–1,5× ngay trên trình phát.
- **Ảnh minh họa** cần Cloudflare token + Account ID của người dùng (⋮ → Cài đặt). Không có thì bài học vẫn tạo, chỉ thiếu ảnh.
- **Nhận dạng giọng nói** dùng dịch vụ của Android (Google). Không có sự kiện ranh giới từ nên phụ đề tô sáng theo cả dòng.

---

## 7. Gắn VIP sau này (bản B / C)

Toàn bộ chỗ cần đổi nằm trong `pyshims/app_runtime.py`:
- `_apply_patches()`: hiện vá `billing.reserve_ai/refund_ai/quota_status` thành không giới hạn, và `boot()` cấp VIP trọn đời bằng `billing.grant_vip`. Bỏ hai chỗ này để dùng lại logic quota/VIP gốc của bot.
- `_app_router()`: hiện thay menu `menu:vip`, `vip:*`, `/vip`. Thay bằng màn hình mua gói (Google Play Billing) hoặc mở lại router `commands/vip.py` (PayOS).
- Xác minh giao dịch cần một backend nhỏ (ví dụ Cloudflare Worker miễn phí) giữ khóa bí mật; app gọi nó qua cầu nối `native_http`.

## 8. Quảng cáo (AdMob)
App có sẵn quảng cáo AdMob: banner dưới khung chat, quảng cáo xen kẽ chỉ ở điểm dừng tự nhiên, video thưởng để tắt quảng cáo 2 giờ, có biểu mẫu đồng ý của Google. Chưa đặt mã AdMob thì app dùng mã thử nghiệm của Google. Xem **docs/QUANG_CAO_ADMOB.md** để thiết lập kiếm thu nhập. Chính sách quyền riêng tư mẫu: `docs/privacy-policy.md`.

## 9. Hướng dẫn sử dụng cho người dùng

- Trong app: Trang chủ → ô **Hướng dẫn**, hoặc Cài đặt → **Hướng dẫn sử dụng** (15 mục: lấy Gemini API key từng bước, cách học, 6000 từ, giáo viên AI, nhắc học, sao lưu, quảng cáo, quyền riêng tư, khắc phục sự cố).
- Bản tài liệu: `docs/HUONG_DAN_SU_DUNG.md` (dùng để đăng web, gửi người dùng hoặc làm mô tả Google Play).
- Nội dung nằm ở **một chỗ**: `src/guide.js`. Sửa xong chạy `node tools/gen_guide.mjs` để cập nhật lại tệp .md.

## 10. Giấy phép dữ liệu
Dữ liệu 6000 từ dùng CEFR-J / Octanove (CC BY-SA 4.0), Britfone (MIT), CMUdict (BSD), WikiPron (CC BY-SA), WordNet. Khi phát hành lại bộ dữ liệu, giữ ghi công và giấy phép như tài liệu V14 trong `bot/`.

## 10. Phát hành lên CH Play

Xem **`docs/play/HUONG_DAN_CH_PLAY.md`**: tạo khóa ký bằng workflow *Tạo khóa ký (1 lần)*, build ra file `.aab`, chính sách quyền riêng tư (`docs/play/website/`), Google Form nhận báo cáo nội dung AI, cách điền An toàn dữ liệu / Xếp hạng nội dung / Đối tượng, và thử nghiệm kín 12 người × 14 ngày. Chữ và hình cho trang cửa hàng: `docs/play/NOI_DUNG_TRANG_CUA_HANG.md`, `docs/play/assets/` (tạo lại bằng `python3 tools/make_store_assets.py`). Kiểm thử: `python3 tools/e2e_play.py`.
