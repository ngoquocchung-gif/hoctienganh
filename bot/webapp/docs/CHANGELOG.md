# Nhật ký thay đổi và trạng thái xác minh

Tóm tắt các đợt nâng cấp đã hoàn tất (chỉ giữ điều còn ảnh hưởng tới việc bảo trì). Chi tiết hiện trạng nằm ở `context/AI_CONTEXT_CORE.md` và `context/APP_CODE_MAP.md`.

## 1. Các đợt đã làm

| Giai đoạn | Nội dung chính | Còn dùng ở |
|---|---|---|
| 04–05/12/2026 · Giao diện | Điều hướng 5 khu vực (Trang chủ · Học tập · Gia sư AI · Tiến độ · Cá nhân), Design System `src/tokens.css`, bỏ lớp `src/webapp_overrides/` | `docs/UI_DESIGN.md` |
| 05/12/2026 · Nâng cấp toàn diện (GĐ0–10) | Bộ test nhanh `npm test`; bộ chọn model Gemini tự động (`model_registry.py`, `bot/models.json`); timeout RPC + tự khởi động lại worker; sao lưu `.eatbackup` (`src/backup_pack.js`); dữ liệu 6000 từ ra khỏi `bot.zip`; AI async + đếm lượt AI (`plan_driver.py`, `ai_usage.py`); audio bài kho một file + timeline; CSP + allowlist HTTP native; lỗi tiếng Việt, kiểm tra key, chế độ offline; giảm APK (bỏ gói `ssl`, icon WebP, splash theo theme) | AI_CONTEXT_CORE 4.7–4.14 |
| 05–06/12/2026 · Audio bài kho | Căn thời gian đoạn tiếng Anh: gợi ý ngôn ngữ `vi-VN`/`en-US`, nghe lại riêng phần Anh, căn theo khoảng lặng (`timing_method='gap_fill_audio'`) | `bot/webapp/vip_lesson_core.js`, `lesson_view.js` |
| 06/12/2026 · Giáo viên | Trình độ khi nói chuyện A1 → C2 (tiếng Việt giảm dần), Học ngữ pháp với giáo viên (64 chủ điểm, `teacher_grammar.js`) | AI_CONTEXT_CORE 4.6b–4.6d |
| 06/12/2026 · Phiên dịch Live | Micro nghe tiếp khi máy đang đọc, gửi âm thanh liên tục (tùy chọn "Tiết kiệm quota"), đuôi chống vọng 0,3 s, bộ đệm phát thích ứng 200–700 ms, model `gemini-4-live-translate` tự lùi khi 404 | `bot/webapp/live_interpreter.js`, `tools/test_live_interpreter.mjs` |
| 06/12/2026 · Gói PRO | `src/premium.js`, RevenueCat, máy chủ đếm lượt `tools/pro-quota-worker`, chống lách lượt miễn phí | `docs/PRO_VA_QUANG_CAO.md` |
| 07/12/2026 · Đợt 11–24b | API key tối đa 3; bảng trượt thay trang web (API key, Quyền riêng tư, 6000 từ, Giờ nhận từ); chế độ Sáng/Tối/Tự động (`src/theme.js`); chọn Cô Lily / Thầy Leo và giọng đọc; nút Back Android trong WebApp; hạn mức theo tháng, Luyện thi chỉ dành cho PRO; AI Learning Brain; Luyện nói / nghe / viết / Kiểm tra thành 4 trang riêng có Kho bài lưu và mở lại | AI_CONTEXT_CORE 4.3b–4.19; `docs/AI_LEARNING_BRAIN.md` |
| 08/12/2026 · Đa ngôn ngữ bước 2 (GĐ1–3) | Registry 40 ngôn ngữ, catalog `bot/i18n`, `src/i18n.js` + `bot/system/i18n.py`; toàn bộ chuỗi vỏ app, hướng dẫn, WebApp bridge và bot chuyển sang khóa dịch; 17 ngôn ngữ dịch đủ, 23 ngôn ngữ dịch bộ lõi + fallback English; giao diện tách khỏi ngôn ngữ giải thích; `index.html` mặc định tiếng Anh; test `test_i18n.py`/`test_i18n.mjs` | AI_CONTEXT_CORE 4.20; `docs/MULTILINGUAL_ARCHITECTURE.md` |
| 08/12/2026 · Đa ngôn ngữ GĐ4 – Gia sư AI theo ngôn ngữ giải thích | Một hàm `language.language_context()` cho mọi prompt; khối `prompt_block()`; bỏ "Vietnamese"/tiếng Việt cứng trong prompt Python + WebApp (giáo viên Live, master prompt, teacher, bài học AI, Luyện nói/nghe/viết/Kiểm tra, chat, ngữ pháp, IELTS/SAT, phân tích transcript); hồ sơ L1 `bot/i18n/l1/*.json` (17 ngôn ngữ); thang A1 85 % → C2 0 % thành "% ngôn ngữ giải thích" (giữ `LIVE_VI_SHARE`, `LiveLevel.LEVELS[].vi`); giữ tên field `*_vi`, thêm `support_lang`; kho câu hỏi/giải thích ngữ pháp/bài kho tách theo ngôn ngữ; loại lỗi `l1_interference` → lưu `vietnamese_interference`; test `test_language_context.py` | AI_CONTEXT_CORE 4.20; APP_CODE_MAP 7.25 |
| 08/12/2026 · Đa ngôn ngữ GĐ5 – 6000 từ theo ngôn ngữ giải thích | Chuỗi giao diện 6000 từ (WebApp + chat) vào catalog 17 ngôn ngữ; nghĩa/ví dụ/tên chủ đề ngoài tiếng Việt tạo bằng AI khi cần (≤20 mục/lượt), cache bảng `v6_l10n` theo (ngôn ngữ, mục, phiên bản dữ liệu), API `/api/v6/l10n`, nút xóa bản dịch; module mới `l10n.js`, `vocab6000_l10n.py`; âm khó ở Pronunciation Lab theo hồ sơ L1; test `test_v6_l10n.py` | AI_CONTEXT_CORE 4.20; APP_CODE_MAP 7.25 |
| 07/12/2026 · Làm sạch mã | Xóa toàn bộ comment/docstring, hàng trăm hàm/biến Python và vài hàm JS không còn được gọi, import thừa, file thừa (xem mục 2); gộp tài liệu cũ vào các file hiện tại | — |
| 08/12/2026 · Đa ngôn ngữ GĐ6 (giọng đọc) | Lời giải thích đọc bằng giọng ngôn ngữ giải thích, tiếng Anh giữ en-US; timeline và Phiên dịch Live theo `{support_lang}` ⇄ English; lùi giọng khi máy thiếu; sửa lỗi `live_audio._SYSTEM_PROMPT` trong `app_runtime.py`. Chưa thử trên máy thật/APK, chưa gọi Gemini TTS thật | AI_CONTEXT_CORE 4.20 |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – lõi bài học AI + Xưởng tạo bài | `vip_lesson_core.js` (khóa `vc.*`) và `taobai.html` (`hh.*`, `tb.*`) theo 17 ngôn ngữ; bỏ bản vá `no_model` trong `tools/build.py`. Chưa thử trên APK/máy thật; thông báo từ máy chủ bài học vẫn tiếng Việt | AI_CONTEXT_CORE 4.20 |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – màn Gặp giáo viên | Khung trang `vip.html` (`tc.*`) và `teacher_room.js` (`rm.*`) theo 17 ngôn ngữ; yêu cầu mở buổi học gửi AI không còn ép tiếng Việt; mục tiêu và kiểu sửa lỗi hiển thị theo ngôn ngữ. Chủ đề, ngữ pháp, tên mức Live, câu từ `teacher.py` chưa dịch. Chưa thử trên APK/máy thật | AI_CONTEXT_CORE 4.20 |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – mức Live và lộ trình giáo viên | `live_teacher.js` (`lt.*`) và `bot/system/teacher.py` (`bot.teacher.*`) theo 17 ngôn ngữ; ô ghi nhớ gia sư vẽ lại sau khi tải hồ sơ. Chủ đề và ngữ pháp chưa dịch; chưa thử trên APK/máy thật hay Gemini Live thật | `bot/webapp/live_teacher.js`, `bot/system/teacher.py` |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – Hội thoại AI Live | `voice.html` (`vl.*`) theo 17 ngôn ngữ; gợi ý cấp quyền micro không còn phụ thuộc chữ trong thông báo lỗi. Thông báo của phiên dịch (`live_translator.js`) chưa dịch; chưa thử trên APK/máy thật hay Gemini Live thật | `bot/webapp/voice.html`, `live_teacher.js` |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – Phiên dịch Live | `translator.html` và thông báo của `live_interpreter.js` (`tl.*`) theo 17 ngôn ngữ; tên ngôn ngữ và ngày giờ lịch sử theo ngôn ngữ giao diện. Chưa dịch `live_translator.js` và thông báo máy chủ; chưa thử trên APK/máy thật hay Gemini Live thật; bản dịch chưa được người bản ngữ duyệt. |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – phụ đề Live và thông báo API | `live_translator.js` (`lc.*`) và thông báo lỗi `live_webapp.py` (`bot.live_web.*`) theo 17 ngôn ngữ. Chưa thử trên APK/máy thật hay Gemini Live thật; bản dịch chưa được người bản ngữ duyệt. |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – Chủ đề giáo viên (hoàn tất 3.4) | `teacher_topics.js` (815 khóa `td.*`: 12 nhóm, 4 mục đặc biệt, 116 chủ đề) theo 17 ngôn ngữ trong `bot/i18n/<ngôn ngữ>/app.json`; trường hiển thị thành getter, thiếu khóa giữ chuỗi gốc, vai `r` gửi AI giữ tiếng Anh. Chưa thử trên APK/máy thật hay Gemini thật; bản dịch chưa được người bản ngữ duyệt; chỉ mục tìm kiếm phòng giáo viên theo ngôn ngữ lúc nạp | `bot/webapp/teacher_topics.js` |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – Ngữ pháp | `grammar.js`, `grammar.html` (khóa `gr.*`, 135 khóa) và dữ liệu `teacher_grammar.js` (khóa `gd.*`, 512 khóa; trường `vi/d/f/g/p/m` thành getter, thiếu khóa thì giữ chuỗi gốc) theo 17 ngôn ngữ trong `bot/i18n/<ngôn ngữ>/app.json`. Chỉ dịch chuỗi hiển thị, `id` chủ điểm và dữ liệu gửi AI giữ nguyên; trang không vẽ lại ngay khi đổi ngôn ngữ; chỉ mục tìm kiếm của `teacher_room.js` dựng theo ngôn ngữ lúc nạp; nhãn lịch sử đã lưu giữ ngôn ngữ lúc tạo. Chưa thử trên APK/máy thật hay Gemini thật; bản dịch chưa được người bản ngữ duyệt, zh-Hant viết tay. | — |
| 09/12/2026 · Đa ngôn ngữ GĐ7 – Luyện thi | `exam.js`, `exam_ielts.js`, `exam_sat.js`, `exam.html` (và `EX.t` trong `exam_core.js`) theo 17 ngôn ngữ, 439 khóa `ex.*` trong `bot/i18n/<ngôn ngữ>/app.json`. Danh sách cố định (kỹ năng, phần thi, lĩnh vực SAT) chuyển sang getter; tiêu đề/chi tiết lịch sử lưu theo ngôn ngữ lúc tạo, bản ghi cũ vẫn tiếng Việt; trang không vẽ lại ngay khi đổi ngôn ngữ. Chưa thử trên APK/máy thật hay Gemini thật; bản dịch chưa được người bản ngữ duyệt, zh-Hant viết tay. | — |
| 09/12/2026 · Sửa e2e lỗi thời sau đa ngôn ngữ | 12 bộ e2e (ngoài CI) hỏng từ trước: ép `locale='vi-VN'`; `pro_exploits` nạp `i18n.js` trước `premium.js`; `teacher_lesson` nhận prompt tiếng Anh; `learning_hub` mở Kế hoạch/Ôn tập từ tab Tiến độ. `e2e_play` cần build với `CONTACT_EMAIL`, `REPORT_FORM_ID`, `REPORT_FORM_ENTRY` (giá trị giả được). Không đổi mã app. 21/21 bộ e2e đạt | — |
| 09/12/2026 · Đa ngôn ngữ GĐ7 (đợt 2, CHƯA xong) | Luyện nói, Luyện viết, trang API key và thông báo máy chủ của `practice_web.py` vào catalog 17 ngôn ngữ (`sp.*`, `wr.*`, `ak.*`, `pw.*`); nhãn trong hướng dẫn Luyện nói/Luyện viết/API key trùng nhãn trang. Sửa lỗi `bot.zip` thiếu catalog `app` khiến Python trả khóa thô (cả `v6.l10n.no_meaning` có sẵn từ trước). Mô tả hình ảnh: ngôn ngữ giải thích khác tiếng Việt thì cảnh hiện tiếng Anh, không kèm nghĩa từ. Chưa thử trên máy thật/APK | AI_CONTEXT_CORE 4.20; APP_CODE_MAP 7.25 |
| 09/12/2026 · Đa ngôn ngữ GĐ7 (đợt 1, CHƯA xong) | Kiểm tra, Luyện nghe và phần dùng chung `exam_core.js`/`practice_core.js` vào catalog 17 ngôn ngữ (`wp.*`, `qz.*`, `ls.*`); CSS logical cho RTL ở các trang WebApp và 6000 từ; nhãn nút thẻ ghi nhớ trong hướng dẫn trùng nhãn trang; `test_rtl.py`, `e2e_rtl.py`; e2e cũ ép `locale='vi-VN'`. Chưa thử trên máy thật/APK | AI_CONTEXT_CORE 4.20; APP_CODE_MAP 7.25 |
| 09/12/2026 · Đa ngôn ngữ GĐ7 (trang Bài học AI) | `hoc_homnay.html` chuyển sang khóa `hh.*` (17 ngôn ngữ, ngày theo locale, đổi ngôn ngữ tại chỗ); trình đọc bài và thông báo tạo bài từ `vip_lesson_core.js` chưa dịch | `bot/webapp/hoc_homnay.html`, `bot/i18n` |
| 09/12/2026 · Đa ngôn ngữ GĐ7 (trình đọc bài) | `lesson_view.js` chuyển sang khóa `lv.*` (17 ngôn ngữ); `vip_lesson_core.js` chưa dịch | `bot/webapp/lesson_view.js`, `bot/i18n` |
| 09/12/2026 · Sửa lỗi hiển thị + GĐ7 thông báo bài học | Sửa `&amp;` hiện nguyên văn ở thẻ "Luyện thi IELTS & SAT" (vi, en, de, id, tr) và chữ mặc định trong `index.html`; sửa màn 6000 từ hiện khóa `@@v6.…` (`AppI18n.lazy()` bỏ qua object tạo trong iframe); thêm kiểm tra tự động cho hai lỗi này; thông báo máy chủ của bài học AI và Kho bài học dịch 17 ngôn ngữ (`bot.lesson_web.*`). Chưa thử trên máy thật/APK, bản dịch chưa được người bản ngữ rà | AI_CONTEXT_CORE 4.20 |
| 09/12/2026 · Đa ngôn ngữ GĐ8 – QA (đợt 15) | Sửa lỗi thật: `Lang.sync()` trong `src/app.js` gọi `set_locale` sai tham số nên Python không nhận ngôn ngữ sau khi đổi lúc chạy (SQLite luôn 'vi'); khóa `bot.roleplay.place_keyboard.sau` (17 ngôn ngữ) thay chuỗi 'Sau ➡️' cố định. Test mới `tools/e2e_offline.py` (ngoại tuyến), `e2e_backup.py` mở rộng (ja→fr/en, ko, tệp hỏng: ngôn ngữ + tiến độ giữ, không có API key), `e2e_contrast.py` thêm de/ru/ar/th/hi/ja/ko/zh (tương phản, tràn ngang, RTL, font); `test_all.sh` thêm nhóm e2e bật bằng `RUN_E2E=1`. Tải catalog: parse ≤5 ms, fetch ≤17 ms cục bộ. Tên tình huống trong `situations.py` (~200 chuỗi tiếng Việt) là dữ liệu nội dung, chưa dịch | `tools/e2e_*.py`, `src/app.js`, `bot/commands/roleplay.py` |
| 09/12/2026 · Đa ngôn ngữ GĐ9 – tài liệu (đợt 16) | `docs/MULTILINGUAL_ARCHITECTURE.md` mới (tổng quan cho người bảo trì); `docs/play/NOI_DUNG_TRANG_CUA_HANG.md` có tên/mô tả/ghi chú phát hành 17 ngôn ngữ (đã đếm giới hạn của Google); README thêm phần đa ngôn ngữ và test mới; hướng dẫn có mục Ngôn ngữ (khóa `guide.sections.ngon_ngu_ung_dung_va_giai_thich`, 17 ngôn ngữ); `tools/gen_guide.mjs` nạp catalog `vi` qua `i18n_stub.mjs` (trước đó hỏng vì `guide.js` cần `window.AppI18n`). Nội dung còn dùng của kế hoạch nâng cấp chuyển vào `context/AI_CONTEXT_CORE.md` 4.20 và mục 5 dưới đây; `docs/MULTILINGUAL_UPGRADE_PLAN.md` bỏ đi | `docs/`, `README.md`, `src/guide.js` |
| 09/12/2026 · Đa ngôn ngữ – dọn phần còn sót (đợt 17) | Tên 10 nhóm và 200 tình huống nhập vai vào catalog 17 ngôn ngữ (`bot.situations.*`; `situations.group_name/situation_title`; dữ liệu gốc tiếng Việt giữ nguyên); đề Mô tả hình ảnh có mô tả cảnh và nghĩa 96 từ gợi ý theo ngôn ngữ giải thích (`bot.picture.*`); giá và ngày giờ ở `premium.js`/`ads.js` định dạng theo ngôn ngữ giao diện; bỏ `LESSON_CATALOG` chết trong `lesson_engine.py`; nhãn tab "Gia sư AI" tiếng Nga/Thổ rút ngắn vì bị cắt chữ ở màn 360 px; `e2e_ux.py` (đổi ngôn ngữ lúc chạy de/ru/ar) và `e2e_rtl.py` (thêm de/ru, Mô tả hình ảnh ja) mở rộng | `bot/system/situations.py`, `bot/commands/roleplay.py`, `bot/system/practice_web.py`, `src/premium.js`, `src/ads.js` |

## 2. Đợt làm sạch mã (07/12/2026)

**Quy ước từ nay:** không viết comment/chú thích trong mã, không để code chết, không để file không ai dùng.

- Mã giữ nguyên hành vi: so sánh AST Python, chuỗi token JS (kể cả xuống dòng cho ASI) và cấu trúc CSS trước/sau khi bỏ chú thích; `bash tools/test_all.sh` đạt toàn bộ; build `CI=true` (vá chuỗi nghiêm ngặt) đạt.
- Hàm `@router.message/@router.callback_query` được đăng ký động nên **không** coi là code chết, kể cả khi tên chỉ xuất hiện một lần.
- Khung schema/bảng SQLite giữ nguyên (tương thích dữ liệu và bản sao lưu).
- File đã xóa: `values/` ở thư mục gốc, `android/app/src/androidTest`, `android/app/src/test`, `android/app/proguard-rules.pro`, `bot/webapp/teacher_avatar.svg`, `pyshims/appchat/{client,fsm,enums.py}`, `vendor/pyodide/{ssl-1.0.0…whl,libopenssl-1.1.1w.zip}`, thư mục `test-shots/` (ảnh chụp test, sinh lại khi chạy e2e) và toàn bộ báo cáo/nhật ký cũ.
- Lỗi sửa trong lúc rà soát:
  - `.github/workflows/android.yml`: giá trị mặc định `PRO_CYCLE_DAYS` (14 → 30) và `PRO_FREE_SESSION_MIN` (15 → 4) lệch với `tools/build.py` và tài liệu; build trên CI mặc định ra hạn mức sai. Muốn quay lại cũ thì đặt biến GitHub Actions tương ứng.
  - `tools/build.py` `write_app_config()`: `return cfg` nằm giữa hàm khiến các dòng log "báo cáo AI" và cảnh báo thiếu `CONTACT_EMAIL` không bao giờ chạy.
  - `bot/env.example`: khóa cấu hình bị khai báo trùng.
  - `android/app/build.gradle`, `android/build.gradle`: bỏ cấu hình mẫu không dùng (test instrumentation, proguard, google-services).
- Test dùng chuỗi trong comment làm mốc cắt mã (`test_rpc_timeout.mjs`, `test_ux.mjs`) đã chuyển sang mốc là code.
- Test e2e đã lỗi sẵn trước khi làm sạch (do khẳng định cũ, không phải do mã app): `webcheck.py`, `e2e_learning_hub.py`. Cần cập nhật khẳng định trong hai test này khi dùng. `e2e.py` đã bỏ khẳng định về mục "Học gần đây" (Trang chủ không còn mục này).

## 3. Công tắc quay lui nếu một phần lỗi trên máy thật

| Phần | Cách tắt |
|---|---|
| CSP trong WebView | Xóa thẻ meta CSP trong `src/index.html` |
| Không nạp `ssl` | Thêm `'ssl'` vào `loadPackage` (`src/worker.js`) và 2 file vào `PYODIDE_FILES` (`tools/build.py`) |
| AI async trong worker | Đặt `APP_ASYNC_AI=0` |
| Audio bài kho một file | Đặt `LESSON_AUDIO_MODE=legacy` (cần ffmpeg, không chạy trong Pyodide) |

## 4. Hạn chót và hạn chế đã biết

- **18/12/2026:** Google tắt `gemini-3.1-flash-tts-preview` và `gemini-2.5-flash-preview-tts`; app tự bỏ chúng sau ngày này (`legacy_until` trong `bot/models.json`, `GEMINI_TTS_LEGACY_UNTIL`, `APP_TTS_ORDER_JS` trong `tools/build.py`). Khi Google đổi lịch tắt model: sửa ba chỗ này rồi chạy `python3 tools/test_models.py`.
- `gemini-nano-banana-2.1` không có số thế hệ dạng `gemini-<n>` nên xếp sau `gemini-3.1-flash-lite-image` (app chưa dùng model ảnh Gemini).
- Bản miễn phí buổi Live bị chặn theo giờ thật nên để chạy nền không kéo dài được; lượt miễn phí khi mất kết nối máy chủ đếm lượt (tối đa 2 ngày) ghi trên máy rồi gửi bù.
- Test e2e trên Chrome không phân biệt được yêu cầu nào đi đường async (Chrome có JSPI); bằng chứng đường async là `test_pyodide.mjs`.

## 5. Nội dung CHƯA XÁC MINH

Môi trường dựng không có Android SDK/JDK, thiết bị Android thật hay Gemini key thật, nên các mục sau chưa từng được chạy thật:

1. **Build Android** (`gradlew assembleDebug/assembleRelease`) với tài nguyên hiện tại; giao diện splash trên Android 12+ và 7–11; kích thước APK/AAB thật.
2. **Thiết bị Android:** CSP trong WebView, `navigator.storage.estimate()/persist()`, sự kiện offline, `Filesystem.appendFile` với tệp sao lưu lớn, Share `.eatbackup`, `pyfetch` async, worker bị hệ điều hành kill, plugin RevenueCat và `DeviceIdentity`, micro thật, nút Back thật.
3. **Gemini thật:** ListModels/Search/models.get, trường `thinking`, Interactions API + `google_search`, chuỗi lỗi 429/401/403/chặn vùng/hết hạn thật, `gemini-4-hydrogen` có trong danh sách của key người dùng.
4. **Audio bài kho:** TTS Việt–Anh trong một request (có thể đọc lẫn giọng; phương án dự phòng là `multiSpeakerVoiceConfig` với 2 speaker), độ dài output TTS (bị cắt thì đoạn cuối thành `unmatched`), Transcribe `gemini-3.5-transcribe` từ trình duyệt (quyền key, header `x-goog-upload-url` qua CORS; bị chặn thì timeline báo `upload_blocked` và có nút căn lại), ngưỡng căn (`matched` ≥ 50% token, `low_confidence` 25–50%), seek trên WAV lớn.
5. **Giáo viên Live:** buổi Học ngữ pháp thật (Gặp giáo viên → Học ngữ pháp → B1 "Câu bị động" → chọn trình độ A1: Cô Lily giải thích bằng tiếng Việt, hỏi khởi động rồi luyện từng câu; chọn "C1": giảng bằng tiếng Anh).
6. **CI GitHub Actions:** các bước sau Tests (Capacitor sync, Gradle APK/AAB) chưa chạy với bản làm sạch này.
7. **GĐ4 – prompt theo ngôn ngữ giải thích:** chất lượng câu trả lời Gemini thật cho từng ngôn ngữ (đúng ngôn ngữ, đúng xưng hô, không phiên âm bằng chữ bản ngữ, đúng tỉ lệ theo trình độ) chưa chạy với key thật – test chỉ kiểm tra nội dung prompt. Nội dung hồ sơ L1 `bot/i18n/l1/*.json` do Claude soạn, nên người bản ngữ / giáo viên rà lại. Bài kho cũ (không có `support_lang`) vẫn có thể được chọn cho người học ngôn ngữ khác khi kho chưa có bài cùng ngôn ngữ.
7. **Đa ngôn ngữ:** bản dịch 16 ngôn ngữ nhóm 1 (ngoài `vi` gốc), bộ lõi 23 ngôn ngữ nhóm 2, hồ sơ L1 và nội dung cửa hàng 17 ngôn ngữ (`docs/play/NOI_DUNG_TRANG_CUA_HANG.md`) do Claude viết, chưa có người bản ngữ duyệt (ưu tiên es, pt-BR, ja, ko, de, fr). RTL (Arabic), chữ dài (German, Russian) và font CJK/Thai/Devanagari mới kiểm trên Chromium headless (`e2e_contrast.py`), chưa xem trên máy thật, nhất là Android 8–9. Giá PRO theo tiền tệ vùng chỉ hiện khi Google Play trả giá (chưa thử trên máy thật).

## 6. Kiểm tra thủ công trên điện thoại (trước khi phát hành rộng)

Cài APK build từ CI, hoặc `npm ci && python3 tools/build.py bot && npx cap sync android && cd android && ./gradlew assembleDebug`.

1. **Mở lần đầu:** nền xanh + logo, onboarding, nhập tên và Gemini key thật; gia sư sẵn sàng sau khoảng 4–10 giây, không báo lỗi.
2. **Mở lại** (vuốt tắt rồi mở): bài cũ hiện ngay, tiến độ còn nguyên.
3. **Cá nhân → Dịch vụ AI → Kiểm tra key:** key đúng hiện ✅; key sai hiện ❌ "API key không đúng…". **Model AI đang dùng** có model từng loại; "Kiểm tra model mới ngay" chạy được.
4. **Tạo bài AI:** audio bài học là một file phát được, các đoạn có timeline; **Thống kê sử dụng AI** có số lượt vừa dùng.
5. **Bài kho cũ và mới:** bài cũ phát hai file vi/en, bài mới một file, mở lại không căn lại.
6. **Cá nhân → Dữ liệu:** hiện dung lượng; "Dọn audio bài cũ" hỏi xác nhận, "Giữ lại" không xóa gì.
7. **Sao lưu:** Xuất bản sao lưu → Sao lưu đầy đủ (kèm audio) → gỡ app → cài lại → nhập key → Khôi phục dữ liệu: tiến độ, kho trò chuyện, bài AI, 6000 từ còn đủ; **key không được khôi phục** (đúng thiết kế).
8. **Tắt mạng:** Kiểm tra key / model / tạo ảnh / ghi âm báo ngay "📴 Bạn đang offline…", không treo.
9. **Key sai:** gửi một câu cho gia sư → báo lỗi tiếng Việt, app không treo.
10. **WebApp:** hộp xác nhận (ví dụ xóa bài) hiện dạng bảng trượt của app.
11. **Phiên dịch Live:** dùng loa ngoài, nói một câu dài liên tục (bản dịch bắt đầu đọc khi chưa nói xong), rồi nói chen khi máy đang đọc; còn chậm thì mở ⋯ → Nhật ký kỹ thuật.
12. **PRO:** mua thử từng gói bằng tài khoản License testing, thử hủy và "Khôi phục giao dịch" trên máy thứ hai.

Ghi lại máy (hãng, bản Android) và bước nào khác mô tả.
