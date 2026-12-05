# BÁO CÁO TRIỂN KHAI — NÂNG CẤP TOÀN DIỆN ENGLISH AI TUTOR

- **Ngày:** 05/12/2026
- **Nguồn:** `hoctienganh-main.zip` (Chung gửi 05/12/2026). Mốc so sánh: commit `66256b5` (mã gốc), bản sao lưu `English_AI_Tutor_BACKUP_before_upgrade_20261205_160552.zip`.
- **Kế hoạch:** `KE_HOACH_NANG_CAP_TOAN_DIEN.md` + `PROMPT_CLAUDE_CODE_NANG_CAP.md`.
- **Nhật ký chi tiết từng giai đoạn** (truy vết, thay đổi, lệnh test, kết quả thật): `UPGRADE_LOG.md`.
- **Thứ tự thực hiện:** GĐ0 → GĐ1 → **GĐ3** (hạn 18/12/2026 nên làm trước) → GĐ2 → GĐ4 → GĐ5 → GĐ6 → GĐ7 → GĐ8 → GĐ9 → GĐ10 → GĐ11. Mỗi giai đoạn một commit.
- **Không có giai đoạn nào bị hoàn tác.**
- **Đợt bổ sung 06/12/2026:** gộp bản "trình độ Live" (`English_AI_Tutor_live_level_20261205.zip`) + thêm **Học ngữ pháp A1–C2 với giáo viên** — xem mục 10.
- **Môi trường:** Linux container, Python 3.13, Node 22, Chrome hệ thống (Playwright chạy qua wrapper ngoài dự án).
  Không có Android SDK (dl.google.com bị chặn), không có thiết bị Android, không có Gemini key thật → mọi thứ cần các thứ này ghi **CHƯA XÁC MINH**.

---

## 1. File đã đọc

`CLAUDE.md`, `context/00_READ_FIRST.md`, `context/PROJECT_RULES.md`, `context/AI_CONTEXT_CORE.md`, `context/APP_CODE_MAP.md`, `README.md`, `package.json`, `capacitor.config.json`,
`tools/build.py`, `tools/make_icons.py`, `tools/node_harness.mjs`, các test/e2e có sẵn trong `tools/`, `src/index.html`, `src/app.js`, `src/worker.js`, `src/inpage.js`, `src/guide.js`, `src/app.css` (lớp dùng lại),
`pyshims/app_runtime.py`, `bot/env.example`, `bot/system/{ai,tts,config,learner,lesson_audio,lesson_factory,live_audio,live_model_registry,live_webapp,voice_coach,vip_lesson,backup,error_taxonomy,vocab6000,vocab6000_ai}.py`,
`bot/commands/{lesson,speaking,writing}.py`, `bot/webapp/{vip,hoc_homnay,taobai,api-key,translator,voice}.html`, `bot/webapp/{vip_lesson_core,lesson_view,live_translator,live_interpreter}.js`, `bot/webapp/vocab6000/index.html`,
`android/app/src/main/{AndroidManifest.xml,res/values/styles.xml}`, `android/app/build.gradle`, `android/variables.gradle`, `.github/workflows/android.yml`, `vendor/pyodide/pyodide-lock.json` (chỉ đọc),
`node_modules/@capacitor/android/.../BridgeActivity.java` + res của thư viện (chỉ đọc).

## 2. File đã tạo / sửa / xóa

**Tạo mới (24):**
- Mã: `bot/models.json`, `bot/system/model_registry.py`, `bot/system/plan_driver.py`, `bot/system/ai_usage.py`, `src/backup_pack.js`, `android/app/src/main/res/values/splash.xml`.
- Test/công cụ: `tools/test_all.sh`, `tools/test_runtime_py.py`, `tools/test_pyodide.mjs`, `tools/test_model_registry.py`, `tools/test_rpc_timeout.mjs`, `tools/test_backup_pack.mjs`, `tools/test_quota.py`,
  `tools/test_lesson_single_audio.py`, `tools/test_security.mjs`, `tools/test_ux.mjs`, `tools/test_packaging.py`, `tools/e2e_backup.py`, `tools/e2e_warehouse_audio.py`, `tools/e2e_ux.py`, `tools/measure.py`, `tools/measure_boot.py`.
- Tài liệu: `UPGRADE_LOG.md`, `IMPLEMENTATION_REPORT_UPGRADE.md`.

**Sửa (43):** `.github/workflows/android.yml`, `package.json`, `README.md`, `context/APP_CODE_MAP.md`, `context/AI_CONTEXT_CORE.md`,
`src/{app.js,worker.js,inpage.js,index.html,guide.js}`, `pyshims/app_runtime.py`,
`bot/system/{ai,config,learner,lesson_audio,lesson_factory,live_audio,live_model_registry,live_webapp,tts,vocab6000_ai,voice_coach}.py`, `bot/commands/{lesson,speaking,writing}.py`,
`bot/webapp/{api-key,hoc_homnay,taobai,translator,vip,voice}.html`, `bot/webapp/{live_interpreter,live_translator,vip_lesson_core}.js`, `bot/webapp/vocab6000/index.html`,
`android/app/src/main/res/values/styles.xml`, `tools/{build.py,e2e.py,crawl.py,make_icons.py,node_harness.mjs,test_live_webapp_audio.py,test_single_audio.js}`.

**Xóa / thay thế (GĐ10, chỉ tài nguyên Android):** 11 `android/app/src/main/res/drawable*/splash.png` (không còn tham chiếu) và các thư mục `drawable-land-*`/`drawable-port-*` rỗng;
15 `mipmap-*/ic_launcher*.png` → `*.webp` cùng tên resource (lossless, giống từng điểm ảnh).

**Không đụng:** `www/`, `bot.zip`, APK/AAB, `vendor/pyodide/**`, dependency runtime, quyền Android, phiên bản Pyodide/Capacitor. Không đổi tên/xóa bảng, cột, enum, object store, key localStorage nào.

## 3. Tóm tắt theo giai đoạn

| GĐ | Nội dung chính | Luồng bị ảnh hưởng |
|---|---|---|
| 0 | Đo nền kích thước + thời gian khởi động; log `[boot] step/ready ms` | Boot (chỉ thêm log/trường `ms`) |
| 1 | `npm test` (`tools/test_all.sh`), test runtime CPython + Pyodide thật trong Node, bước Tests trong CI, bản vá build hỏng → lỗi khi CI/`STRICT_PATCHES`, `APP_VERSION` có mã build | Build/CI |
| 3 | **Bộ chọn model Gemini tự động cho mọi loại** (text/TTS/Live/transcribe…): ListModels, xếp hạng mới nhất, hồ sơ newest/lite theo tính năng, Search ≤ 1/ngày, cache SQLite, seeds `bot/models.json`, tự bỏ model 404; WebApp dùng `AppWebView.models`; màn "Model AI đang dùng" | Mọi lời gọi Gemini |
| 2 | Timeout RPC, tự khởi động lại worker khi chết, flush theo chữ ký file, `import_db` an toàn (kiểm tra + bản `preimport` + khôi phục), **Sao lưu đầy đủ `.eatbackup`** (SQLite + IndexedDB + audio + cài đặt, không key) | Worker, lưu bền, sao lưu/khôi phục |
| 4 | Boot song song, Pillow nạp lười, dữ liệu 6000 từ ra khỏi bot.zip (đọc qua HTTP), hoãn vòng nền 8 s, bỏ thăm dò key 3 s | Khởi động, 6000 từ |
| 5 | AI không chặn worker: bản async (`pyfetch`) dùng chung logic thử với bản đồng bộ (`plan_driver.py`) | Chat/chấm bài/TTS trong lúc chờ AI |
| 6 | Tiết kiệm quota: 429 nghỉ key/cặp, key sai bỏ ngay, trần số lần thử, `thinkingLevel=low`, `maxOutputTokens` theo tác vụ; **Thống kê sử dụng AI (7 ngày)** | Gọi Gemini, Cá nhân |
| 7 | Bài kho dùng **một file audio** (`lesson_main.wav`, đúng 1 request TTS, không retry/xoay) + timeline do WebApp căn (Transcribe, 0 TTS) rồi lưu `POST /api/lesson/{id}/timeline`; 3 cột nullable mới; dọn kho không xóa nhầm bài một file | Kho bài, audio bài học |
| 8 | Bảo mật: allowlist `native_http`, CSP cho vỏ app + 7 WebApp, che key trong log/báo lỗi, gia cố 4 chỗ chèn HTML | Vỏ app, WebApp |
| 9 | UX: **Dung lượng & dữ liệu** + dọn audio bài cũ (2 bước), **Kiểm tra key không tốn token**, bảng lỗi Gemini tiếng Việt dùng chung (`AppWebView.friendlyError`), chặn thao tác AI khi offline, hộp thoại WebApp dùng sheet của app | Cá nhân, WebApp |
| 10 | Giảm dung lượng: splash core-splashscreen (bỏ 1,92 MB ảnh), icon WebP lossless, bỏ `ssl`/`libopenssl` khỏi Pyodide (−1,57 MB, khởi động nhanh hơn ~0,3 s) | Android res, boot |
| 11 | Cập nhật `context/*`, README, báo cáo này, ZIP + `upgrade.patch` | Tài liệu |

## 4. Test đã chạy và kết quả thật (lần chạy cuối, sau GĐ10)

**Bộ test nhanh `bash tools/test_all.sh` — ĐẠT, 0 lỗi** (389 kiểm tra; mã gốc chỉ có 74):

| Test | Kết quả |
|---|---|
| py_compile toàn bộ Python, `node --check` toàn bộ JS | OK |
| `test_runtime_py.py` | 24/24 |
| `test_models.py` | 14/14 |
| `test_live_webapp_audio.py` | 19/19 |
| `test_lesson_single_audio.py` | 31/31 |
| `test_single_audio.js` | 58/58 |
| `test_model_registry.py` | 54/54 |
| `test_rpc_timeout.mjs` | 24/24 |
| `test_quota.py` | 17/17 |
| `test_backup_pack.mjs` | 19/19 |
| `test_security.mjs` | 28/28 |
| `test_ux.mjs` | 45/45 |
| `test_packaging.py` | 18/18 |
| `test_pyodide.mjs` (Python thật trong Pyodide, không ssl) | 38/38 |

**Trình duyệt (Chrome headless, Gemini giả lập, trên bản build mới nhất):**
`e2e.py` **28/28** · `e2e_ux.py` **20/20** · `e2e_backup.py` **17/17** · `e2e_warehouse_audio.py` **8/8** · `webcheck.py` 8 trang + 34 màn 6000 từ, **0 lỗi** ·
`e2e_image.py` **6/6** và `e2e_lesson.py` OK (chạy ở GĐ8 và trên bản không ssl ở GĐ10).

## 5. Số đo trước / sau (máy dev, Chrome headless — không phải điện thoại)

| | Gốc | Sau nâng cấp |
|---|---|---|
| `www/` | 26,59 MB | **24,12 MB** |
| `bot.zip` | 1,32 MB (giải nén 7,98 MB) | **0,35 MB** (giải nén 1,19 MB) |
| `www/vendor/pyodide` | 15,94 MB | **14,37 MB** |
| `android/app/src/main/res` | 2,8 MB | **0,64 MB** |
| Khởi động lần đầu → ready (TB 3 lần) | 3717 ms | 3479 ms (GĐ4) / 3581 ms (GĐ10, máy dao động) |
| A/B cùng phiên: có ssl / không ssl | — | 3436 ms / **3117 ms** |
| Số kiểm tra tự động | 74 | **389** + 7 bộ e2e mới/mở rộng |

Kích thước APK/AAB thật: **CHƯA XÁC MINH** (ước tính giảm ~3,5 MB so với trước GĐ10).

## 6. Cập nhật tài liệu kiến trúc

- `context/APP_CODE_MAP.md`: **có** — thêm/đổi file (`backup_pack.js`, `models.json`, `model_registry.py`, `plan_driver.py`, `ai_usage.py`, test mới), luồng khởi động mới, vùng lưu IndexedDB/localStorage mới, route `POST /api/lesson/{id}/timeline`,
  dữ liệu 6000 từ ngoài bot.zip, nhóm file chọn theo chức năng (model, bài kho, sao lưu, splash/icon), quy trình build (`PYODIDE_FILES`, strict patches), bản đồ kiểm thử, giao thức worker (`call` mới, message `models`, timeout), allowlist native HTTP, CSP.
  Lý do: PROJECT_RULES §6 (thêm file/module/luồng, đổi API/bridge, build).
- `context/AI_CONTEXT_CORE.md`: **có** — mục 4.8–4.14 (hợp đồng RPC/khởi động lại worker, định dạng sao lưu, model registry, AI async/quota, schema mới, bảo mật, gói Pyodide/Android) và sửa 2, 4.2, 4.7, 8.
  Lý do: hợp đồng runtime, lưu trữ, backup/restore, build thay đổi.
- `README.md`: `npm test`, định dạng `.eatbackup`, model tự chọn, lưu ý `ssl`/`PYODIDE_FILES`.

## 7. Rủi ro và nội dung CHƯA XÁC MINH

1. **Build Android** (`gradlew assembleDebug/assembleRelease`): chưa chạy được (không có SDK). Thay đổi Android chỉ có: theme splash (thuộc tính chuẩn của core-splashscreen), `values/splash.xml`, icon WebP, xóa splash.png — đã kiểm tĩnh bằng `test_packaging.py` (XML, tham chiếu resource, trùng tên). Nếu aapt2 báo lỗi: khôi phục `styles.xml` + splash.png từ bản backup.
2. **Thiết bị Android thật**: CSP trong WebView, `navigator.storage.estimate()/persist()`, sự kiện offline, `Filesystem.appendFile` với tệp sao lưu lớn, Share `.eatbackup`, Pyodide không ssl, `pyfetch` async, worker bị hệ điều hành kill, giao diện splash Android 12+ và 7–11.
3. **Gemini thật**: ListModels/Search/models.get, trường `thinking`, Interactions API + `google_search`, chuỗi lỗi 429/401/403/chặn vùng/hết hạn thật, TTS bài kho một request ~1500 ký tự và Transcribe trên audio đó, `gemini-4-hydrogen` có trong danh sách của key người dùng.
4. **CI GitHub Actions**: bước Tests chưa chạy thật trên GitHub.
5. Test e2e trên Chrome không phân biệt được request nào đi đường async (Chrome có JSPI) — bằng chứng đường async là test Pyodide/Node.
6. Hạn chế đã biết: `gemini-nano-banana-2.1` xếp sau `gemini-3.1-flash-lite-image` (app chưa dùng model ảnh Gemini); chế độ `LESSON_AUDIO_MODE=legacy` cần ffmpeg nên không chạy trong container.

**Cách quay lại nhanh nếu một phần lỗi trên máy thật:** CSP → xóa thẻ meta CSP trong `src/index.html`; ssl → thêm `'ssl'` vào `loadPackage` (`src/worker.js`) và 2 file vào `PYODIDE_FILES`; AI async → `APP_ASYNC_AI=0`; audio bài kho → `LESSON_AUDIO_MODE=legacy`; toàn bộ → `git apply -R upgrade.patch` hoặc dùng ZIP backup.

## 8. Hướng dẫn kiểm tra thủ công trên điện thoại

Cài APK build từ ZIP này (CI hoặc `npm ci && python3 tools/build.py bot && npx cap sync android && cd android && ./gradlew assembleDebug`).

1. **Mở app lần đầu**: màn khởi động nền xanh + logo (Android 12+ logo trong hình tròn), sau đó onboarding; nhập tên + Gemini key thật. Gia sư sẵn sàng trong khoảng 4–10 giây. Không có thông báo lỗi.
2. **Mở lại app** (vuốt tắt rồi mở): bài cũ hiện ngay, gia sư sẵn sàng nhanh hơn lần đầu; tiến độ còn nguyên.
3. **Cá nhân → Dịch vụ AI → 🩺 Kiểm tra key**: key đúng hiện ✅; thêm một key sai (vd. sửa 1 ký tự) → ❌ "API key không đúng…". Mở **Model AI đang dùng** → có model cho từng loại, nguồn "Google" sau ~1 phút; bấm "Kiểm tra model mới ngay".
4. **Tạo bài AI** (Học hôm nay → tạo bài): bài hiện đủ; audio bài học là **một** file phát được, các đoạn được căn thời gian ("Đã đồng bộ timeline"). Cá nhân → **Thống kê sử dụng AI** có số lượt vừa dùng.
5. **Mở bài kho cũ và mới** (nếu kho có bài): bài cũ phát 2 file vi/en như trước; bài mới một file, lần đầu tự căn thời gian, mở lại không căn lại.
6. **Dung lượng & dữ liệu** (Cá nhân → Dữ liệu): hiện các con số; chọn 30 ngày → "Dọn audio bài cũ" → hộp xác nhận → "Giữ lại" không xóa gì.
7. **Xuất → cài lại → nhập sao lưu**: Xuất bản sao lưu → Sao lưu đầy đủ (tick "Kèm audio") → lưu/chia sẻ tệp `.eatbackup` ra ngoài (Drive/Zalo…). Gỡ app, cài lại, nhập lại key, Khôi phục dữ liệu → chọn tệp → app khởi động lại: tiến độ, kho trò chuyện, bài AI (có audio), 6000 từ còn đủ; **key không được khôi phục** (phải nhập lại — đúng thiết kế).
8. **Tắt mạng** (chế độ máy bay): bấm Kiểm tra key / Kiểm tra model / Thử tạo ảnh / ghi âm bài nói → báo ngay "📴 Bạn đang offline…", không treo. Bật mạng lại → dùng bình thường.
9. **Key sai**: xóa hết key, nhập một key sai → gửi một câu cho gia sư → báo lỗi tiếng Việt, app không treo; nhập lại key đúng → chạy tiếp.
10. **WebApp**: trong Tạo bài/Học hôm nay, thao tác có hộp xác nhận (vd. xóa bài) → hộp thoại hiện dạng bảng trượt của app (không phải hộp thoại hệ thống).

Ghi lại máy (hãng, Android mấy), bước nào khác mô tả để sửa tiếp.

## 9. Bàn giao

- ZIP dự án: `English_AI_Tutor_upgrade_<YYYYMMDD_HHMMSS>.zip` (loại `.git/`, `node_modules/`, `www/`, build Gradle, cache, `test-shots/`, `bot/data` rỗng; giữ `vendor/pyodide/`).
- `upgrade.patch`: `git diff --binary 66256b5 HEAD` (áp vào mã gốc bằng `git apply upgrade.patch`).
- `English_AI_Tutor_changed_files_<thời điểm>.zip` (từ 06/12/2026): chỉ các file đã sửa/tạo mới so với mã gốc `66256b5`, giữ nguyên cấu trúc thư mục, kèm `DELETED_FILES.txt` (file cần xóa trên GitHub) và `CHANGED_FILES.txt`.

## 10. Đợt bổ sung 06/12/2026 — trình độ Live + Học ngữ pháp A1–C2

**Gộp bản trình độ Live:** 8 file của bản tải lên được đưa vào bản nâng cấp (4 file lấy nguyên, 3 file gộp 3 chiều không xung đột, 1 file tài liệu gộp tay phần ghi chú). Chi tiết: `UPGRADE_LOG.md` mục "ĐỢT BỔ SUNG 06/12/2026".

**Học ngữ pháp với giáo viên (mới):** Gặp giáo viên → nút **📘 Học ngữ pháp với giáo viên** → chọn trình độ A1 · A2 · B1 · B2 · C1 · C2 (64 chủ điểm) → thẻ chủ điểm (cấu trúc, mục tiêu, câu ví dụ chạm để nghe, lỗi người Việt hay mắc) → **📞 Học chủ điểm này với Cô Lily**. Giáo viên Live dạy theo 7 bước: khởi động → khi nào dùng → cấu trúc khẳng định/phủ định/câu hỏi → so sánh điểm dễ nhầm + lỗi hay gặp kèm lý do → luyện từng câu có sửa lỗi → luyện nói tự do → tóm tắt. Ngôn ngữ giảng theo trình độ người học chọn (A1: tiếng Việt là chính).

- File mới: `bot/webapp/teacher_grammar.js`, `tools/test_teacher_grammar.py`, `tools/e2e_teacher_grammar.py`.
- File sửa: `bot/webapp/vip.html` (nút + thẻ script), `bot/webapp/teacher_room.js`, `bot/webapp/teacher_room.css`, `bot/system/live_teacher.py` (`topic_rule` nhánh grammar), `tools/test_pyodide.mjs`, `tools/test_all.sh`, `context/*`, `UPGRADE_LOG.md`, báo cáo này.
- Không thêm route/API/bảng/cột/quyền/dependency. localStorage chỉ thêm `tr_gram_recent_v1`, `tr_gram_lv_v1` (và `english_coach_live_level` của bản trình độ Live).

**Test (kết quả thật):** `bash tools/test_all.sh` đạt (423 kiểm tra, trong đó `test_teacher_grammar.py` 30/30, `test_pyodide.mjs` 42/42) · `e2e_teacher_grammar.py` **19/19** · `e2e.py` 28/28 · `e2e_ux.py` 20/20 · `e2e_backup.py` 17/17 · `e2e_warehouse_audio.py` 8/8 · `webcheck.py` 0 lỗi · `e2e_noauth.py` 0 lỗi.

**CHƯA XÁC MINH:** buổi học ngữ pháp thật với Gemini Live trên điện thoại (cần key thật). Kiểm tra tay: Gặp giáo viên → Học ngữ pháp → chọn B1 → "Câu bị động" → chọn trình độ A1 → Học chủ điểm này: Cô Lily phải giải thích bằng tiếng Việt, hỏi khởi động, rồi cho luyện từng câu; đổi sang "Tự động" và chủ điểm C1 → giảng bằng tiếng Anh.

