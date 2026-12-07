# ENGLISH AI TUTOR — APP CODE MAP FOR AI / CLAUDE CODE

> **Vai trò của tài liệu:** Bản đồ điều hướng mã nguồn để AI xác định đúng khu vực, đúng luồng phụ thuộc và yêu cầu người dùng cung cấp đúng các file cần thiết trước khi sửa. Tài liệu này không thay thế source code, không phải đặc tả bất biến, và không cho phép AI sửa dựa trên suy đoán.
>
> **Snapshot được lập từ:** `hoctienganh-main(5).zip`  
> **Git commit trong ZIP:** `2841f65ec419a2ee705cabed1923d9a0a51410ce`  
> **Mốc cấu trúc:** 04/12/2026 (theo timestamp trong ZIP)  
> **Cập nhật 05/12/2026:** bỏ lớp `src/webapp_overrides/` (file đã chuyển vào `bot/webapp/`), `vocab6000_web.py` chỉ còn API, thiết kế lại giao diện trang Học 6000 từ (Mục 6).  
> **Cập nhật 05/12/2026 (đợt 2):** thiết kế lại giao diện app chính – 5 khu vực, Kho bài, Hướng dẫn (Mục 3.1–3.4); trang 6000 từ không đổi.  
> **Cập nhật 05/12/2026 (đợt 3):** thêm chọn trình độ khi nói chuyện cho Hội thoại Live / Gặp giáo viên (Mục 5.2, 7.10, 7.11).  
> **Cập nhật 06/12/2026 (lần 2):** bỏ "Model AI đang dùng" khỏi Cá nhân (bộ chọn model vẫn chạy nền); trình độ mục tiêu chỉ cho chọn bậc cao hơn, đổi trình độ ≥ mục tiêu thì `set_profile` tự nâng mục tiêu; chat có `settings:target`/`settarget:` (`menu.target_level_menu`); `bot/webapp/api-key.html` viết lại: 3 bước Mở AI Studio → sao chép → quay lại dán (nút Dán đọc clipboard, dán tay tự lưu + tự kiểm tra, `visibilitychange` đưa về bước dán, nút Xong đóng WebApp hoặc về `?back=taobai|hoc-homnay|vip`); `tools/build.py` bỏ chèn `KEY_PAGE_HELP`.  
> **Cập nhật 06/12/2026 (Cá nhân):** đổi hồ sơ học ngay trong tab qua RPC `set_profile`/`profile_settings` (giá trị lưu giống callback `bot/commands/settings.py`); thanh nhảy mục cuộn ngang; công tắc nhắc ôn/tự phát audio/bản dịch; Dịch vụ AI gọn hơn (bảng màn hình "Cá nhân", danh sách call của Worker).  
> **Cập nhật 05/12/2026 (nâng cấp toàn diện GĐ0–GĐ10, chi tiết `UPGRADE_LOG.md`):** bộ test nhanh `npm test`; model registry (`model_registry.py`, `bot/models.json`); timeout RPC + tự khởi động lại worker; sao lưu `.eatbackup` (`src/backup_pack.js`); dữ liệu 6000 từ ra khỏi bot.zip; AI async; quota/đếm lượt; audio bài kho một file + timeline; CSP + allowlist native HTTP; Cá nhân → Dung lượng & dữ liệu, kiểm tra key, hộp thoại sheet; splash core-splashscreen + icon WebP; bỏ ssl khỏi Pyodide (Mục 1, 2, 4.2, 5.5, 6.4, 7.7, 7.13, 7.21, 7.23, 8.1, 9, 10).  
> **Cập nhật 06/12/2026:** gộp bản "trình độ Live" vào bản nâng cấp; thêm "Học ngữ pháp với giáo viên" A1–C2 trong Gặp giáo viên (`teacher_grammar.js`, kind `grammar` ở `live_teacher.topic_rule`) (Mục 5.1, 5.2, 7.10, 9).  
> **Cập nhật 06/12/2026 (đợt 2):** rút gọn Trang chủ – bỏ thẻ "Việc hôm nay", dòng "Lộ trình 6000 từ", vòng kế hoạch và dải 4 số liệu; còn khối chào (2 số liệu + Bắt đầu học), Luyện nhanh, giáo viên, 2 bài gần đây (Mục 3.1).  
> **Cập nhật 06/12/2026 (đợt 3):** thiết kế lại phòng Gặp giáo viên – trang chính 4 mục đánh số, "Chọn mức học" thành bảng trượt `#trLevelSheet`, màn Buổi học 1–1 trình bày lại (nhận xét → bài học → nhiệm vụ, số liệu buổi, màn tập trung); hook `TeacherRoom.onLessonData/onLessonError` trong `teacherRun()`; test `tools/e2e_teacher_lesson.py` (Mục 5.2, 7.10, 9).  
> **Cập nhật 06/12/2026 (đợt 4):** trình độ Live mở rộng A1 → C2, tiếng Việt giảm dần (A1 ≈ 85 % → A2 65 → B1 40 → B2 20 → C1 5 → C2 0; `LIVE_LEVELS`, `LIVE_VI_SHARE`, `LEVEL_OPENING`/`opening_text()` trong `live_teacher.py`; Master prompt mục 4 viết lại theo thang này; khối LEVEL AND LANGUAGE chuyển xuống cuối chỉ dẫn; thanh tỉ lệ ngôn ngữ ở nút chọn) (Mục 5.2, 7.10, 9).  
> **Cập nhật 06/12/2026 (đợt 5):** thông báo **"Chưa có API key"** + 3 bước lấy/nạp key ở đầu mọi màn/trang dùng AI – vỏ app: `[data-keyban]` (`#keyWarn #learnKeyWarn #tutorKeyWarn #lessonKeyWarn`, `renderKeyBanners()` trong `src/app.js`); WebApp: `keyBanner()` trong `src/inpage.js` (`.app-keyban`, `AppWebView.keys`, `AppHost.keyCount`); `api-key.html` nhận `?back=/webapp/…&from=<tên trang>` để nạp xong quay lại đúng trang. Gặp giáo viên: "Gọi giáo viên" đổi tên **"Trò chuyện với giáo viên theo chủ đề"**, Buổi học 1–1 chuyển xuống dưới (Mục 3.1, 5.1, 5.2, 7.7). Chữ "Gemini" người dùng nhìn thấy được thay bằng "API key"/"AI"/"AI của Google" (giữ ở chính sách quyền riêng tư, mục quyền riêng tư của Hướng dẫn, hình mô phỏng AI Studio, tên model, log và chuỗi lỗi kỹ thuật như `Gemini HTTP <mã>`).
> **Cập nhật 06/12/2026 (đợt 6):** Bài học AI – tab Kho bài hiện cả bài người học tự tạo (IndexedDB) cùng bài dựng sẵn; trước đó bài vừa tạo chỉ nằm ở "Bài của tôi" nên Kho bài trông như không lưu (Mục 5.4).
> **Cập nhật 06/12/2026 (đợt 7):** Học tập – bỏ thẻ "6000 từ giao tiếp · 300 ngày" (`.v6card`, `#lv6Day #lv6New #lv6Due #lv6Bar #lv6Sub`, `.levels`) và ô Từ vựng ở Luyện kỹ năng; thay bằng thẻ **Từ vựng mỗi ngày** `#lVocab` + bảng Từ vựng (`Hubs.vocabSheet()`, `[data-vhub]`, cũng mở từ ô Từ vựng ở Trang chủ). Lời khuyên **nạp nhiều key, mỗi key một Gmail** ở `api-key.html`, banner chưa có key, Cá nhân → Dịch vụ AI, `guide.js`. **Gói PRO** mới: `src/premium.js` (`window.AppPro`), chặn tại `AppHost.apiFetch` cho `POST /api/vip/teacher/live/setup`, huy hiệu `[data-pro-badge]`, dải `[data-pro-strip]`, thẻ `#fPro`, `[data-pro]` mở trang PRO; `tools/build.py` ghi `app.config.json → pro` (Mục 2.2, 3.1, 3.2, 7.18, 8.1; đề xuất kinh doanh: `docs/GOI_PRO_DE_XUAT.md`).
> **Cập nhật 06/12/2026 (đợt 8 – rà soát):** sửa lỗi `pyshims/appchat/types.py` `FSInputFile` nhận `pathlib.Path` (trước đây nút 🔊 Nghe câu cuối `chat:tts` và audio tiếng Việt của Đóng vai lỗi `'PosixPath' … 'rsplit'`); nút Back Android đóng trang PRO trước tiên; Học tập ô "Học hôm nay" đổi tên **"Thư viện bài"** và tab `📚 Kho bài` trong `bot/webapp/hoc_homnay.html` đổi thành `📚 Thư viện bài` (tránh trùng "Kho bài đã học"); nút chính thẻ Từ vựng mỗi ngày dùng nhãn ngắn ("Học 20 từ mới", "Học tiếp N từ", "Ôn N từ trước"); thanh `.jump` mờ mép phải gợi ý vuốt; bỏ chữ VIP người dùng nhìn thấy (`vip.html` trạng thái "🟢 Sẵn sàng · A1", IELTS Coach, `vip_lesson_core.js` bước "Kiểm tra phiên học", `taobai.html` lỗi 403, nhãn thống kê "Trang học"); mục Quảng cáo ở Cá nhân biết PRO (đang PRO → báo không quảng cáo; chưa → thêm nút "👑 Tắt hẳn với PRO").
> **Cập nhật 06/12/2026 (đợt 9 – chống lách lượt miễn phí):** `src/premium.js` thêm đồng hồ một chiều, kiểm tra trạng thái PRO đáng tin, giới hạn hoàn lượt, giới hạn thời lượng buổi miễn phí (`SessionTimer`, `PRO_FREE_SESSION_MIN`), đồng bộ máy chủ đếm lượt (`Quota`, `PRO_QUOTA_URL`/`PRO_QUOTA_KEY`); máy chủ mới `tools/pro-quota-worker/` (worker.js, schema.sql, wrangler.toml, dev_server.mjs, README.md); plugin gốc `DeviceIdentityPlugin.java` + `MainActivity.java`; `bot/webapp/live_teacher.js` nghe `app-pro-timeup`; `src/privacy.html` có chỗ `__PRO_ROWS__`/`__EN_SERVERS__` do `tools/build.py render_privacy()` điền; test `tools/test_pro_worker.mjs`, `tools/e2e_pro_exploits.py` (Mục 7.18; chi tiết `docs/GOI_PRO_DE_XUAT.md` mục 6).
> **Cập nhật 06/12/2026 (đợt 10):** `android/app/src/main/AndroidManifest.xml` MainActivity `launchMode` singleTask → **singleTop** (yêu cầu của RevenueCat: singleTask có thể hủy giao dịch Google Play khi người mua chuyển sang app ngân hàng).
> **Cập nhật 07/12/2026 (đợt 11):** (1) **API key tối đa 3 key** – `api-key.html` có thanh `Đã nạp x/3 key` (`#kbCount`, `[data-seg]`), lời khuyên 3 mức 🔴 1 key · 🟡 2 key · 🟢 3 key (`#lvls`), thẻ hoàn tất `#doneCard`, cảnh báo key thừa `#overWarn`; `MAX_KEYS = 3`, key mới thêm vào CUỐI danh sách; `appKeys()` (`src/app.js`) và `EX.keys()` chỉ dùng 3 key đầu; bỏ cách nói "lượt miễn phí" ở banner/Cá nhân/guide. (2) **Trang Luyện thi mới** `/webapp/exam` = `bot/webapp/exam.html` + `exam_core.js` (lõi dùng chung) + `exam_ielts.js` + `exam_sat.js` + `exam.js` + `exam.css` (Mục 5.4); `vip.html` không phải giáo viên tự chuyển sang `exam.html`; `src/app.js` `mapWebAppUrl` chuyển link cũ `/webapp/vip?mode=exam`. (3) **Trang Ngữ pháp mới** `/webapp/grammar` = `grammar.html` + `grammar.js` + `grammar.css` (dùng `teacher_grammar.js`, `exam_core.js`, `exam.css`) (Mục 5.5); ô Ngữ pháp ở Học tập đổi từ `data-tile="menu:grammar"` sang `data-webapp="/webapp/grammar"`; chat ngữ pháp cũ vẫn mở được qua `AppHost.openTile('menu:grammar')` (mới). Sao lưu thêm IndexedDB `english_coach_exam`.  
> **Cập nhật 07/12/2026 (đợt 12 – AI Learning Brain):** Learning Hub `bot/system/learning_hub.py` + route `/api/learning/*` (`learning_hub_web.py`, không qua VIP); WebApp gửi event bằng `bot/webapp/learning_events.js` (Ngữ pháp `record()`/placement + ảnh chụp tiến độ; Luyện thi `finishExam()` → `EX.learning()`); Học tập có `#lPlan`/`#lReview` (Kế hoạch hôm nay / Ôn tập tổng hợp), Tiến độ có `#pgHub`, Trang chủ `#ctaToday` mở hoạt động tiếp theo của kế hoạch và `#ctaReview` mở Ôn tập tổng hợp (`LearnHub` trong `src/app.js`); `insights()` thêm field `learning`; test `tools/test_learning_hub.py`, `tools/e2e_learning_hub.py` (Mục 1.3, 3.1, 4.2, 5.1, 5.4–5.5, 7.20, 7.24, 9).  
> **Cập nhật 07/12/2026 (đợt 13 – logo & hình cô Lily):** bộ nhận diện mới theo nhân vật gia sư Lily, tất cả sinh từ `tools/make_icons.py` (nguồn `tools/brand/lily-tutor.png` cho icon, `tools/brand/lily-bust.png` (Lily chính diện) cho avatar, `tools/brand/lily-talk.webp` cho ảnh động nói – bản gốc ~9 MB không lưu trong repo). Icon launcher/CH Play = chân dung Lily nền vàng (`values/ic_launcher_background.xml` `#FFC23D`); `src/assets/ai-tutor-logo.png` (màn khởi động) + `src/assets/ai-tutor-mark.png` **(mới, logo app bar `#appLogo`)**; `bot/webapp/lily_avatar.webp` (tĩnh, 440px) + `lily_idle.webp` (ảnh động chỉ chớp mắt, miệng yên – sinh từ bản nói bằng `lock_mouth()`) + `lily_talk.webp` (chớp mắt + mấp máy; cả hai 440px, 40 khung 16 hình/giây, ~950 KB) **(mới)**. `teacher_room.js` bỏ avatar SVG vẽ tay: `avatarSvg(kind)` – `[data-ava]` thường → `lily_idle.webp`; `data-ava="live"` (`#trHalo` màn cuộc gọi) → `lily_idle.webp` + `lily_talk.webp` chồng nhau, CSS `.ava-talk` hiện khi `.tr-halo.speaking`; giảm chuyển động → `lily_avatar.webp`. Emoji 👩‍🏫 ở tab "Buổi học", tiêu đề `#pageTitle` của `vip.html` và tiêu đề WebApp `#waTitle` (`src/app.js` `WebApp.open`) đổi thành ảnh Lily; thẻ giáo viên Trang chủ/Gia sư AI (`src/index.html` `.t-ava`, bọc `picture.t-ava-pic` – CSS `display:contents`) dùng ảnh động `webapp/lily_idle.webp` (chớp mắt), giảm chuyển động → `webapp/lily_avatar.webp` (`bot/webapp/teacher_avatar.svg` không còn được tham chiếu). `tools/make_store_assets.py` `icon512()` dùng `make_icons.play_icon()` (Mục 7.10, 7.23).  
> **Cập nhật 07/12/2026 (đợt 15 – nút Back của Android trong WebApp):** trước đây Back luôn đóng WebApp. Nay `src/app.js` `hardwareBack()` → `WebApp.back()` hỏi trang (`window.AppBack.handle()` trong `src/inpage.js`, trang đăng ký `AppWebView.onBack(fn)`), rồi lùi về trang trước trong khung (`WebApp.hist`, ghi ở `WebApp.onLoad()`), cuối cùng mới đóng (AI_CONTEXT_CORE 4.3b). Từng trang: `exam.js` (bảng trượt `EX.backSheet()` mới trong `exam_core.js` → ✕ thoát bài `[data-exit]` / hủy tải đề `[data-cancel]` → `#exBack`; đang `.ex-busy` giữ nguyên) · `grammar.js` (bảng → `[data-x]` → `#gBack`) · `hoc_homnay.html` (màn đọc bài → `#readerBack`; tab: `viewStack`) · `translator.html` (đóng `.sheet.on` trên cùng) · `voice.html` (đang trò chuyện → hỏi rồi bấm `#stop`) · `vip.html` (`TeacherRoom.back()` mới trong `teacher_room.js`: bảng `trLevelSheet/trCustom/trDetail/trGrammar/trPicker` → cuộc gọi hỏi kết thúc `#trCtlEnd` / `#trCallBack` → Buổi học 1–1 về `home`; sau đó tab `panelStack`) · `vocab6000/modules/app.js` (`navStack` riêng – nút ‹ trong trang cũng dùng thay cho `history.back()`; hộp thoại `.modal-bg` có `data-closable` từ `util.js` `modal()`; ô tìm kiếm; `.focus-exit`). `taobai.html`, `api-key.html` không cần hàm riêng (một màn; trang API Key mở từ khung vàng được vỏ app lùi về trang trước). Test mới `tools/e2e_back_button.py` (25 kiểm tra).  
> **Cập nhật 07/12/2026 (đợt 16 – bảng trượt thay trang web, đồng bộ giao diện):** bốn chỗ ở Cá nhân trước mở trang web nay là **bảng trượt của app** (`src/app.js`, khối "BẢNG TRƯỢT THAY TRANG WEB" ngay sau `renderSettings()`; CSS cuối `src/app.css`): **`KeySheet`** (Quản lý API key – thay `/webapp/api-key` ở `#fKeys`, banner `[data-keyban]`, nút 🔑 của thẻ lỗi `.perr`, `guideAct('keys')`; cùng khóa `localStorage['english_coach_gemini_keys']`, `KEY_MAX = 3`, kiểm tra key qua `checkGeminiKey()`; xóa key xác nhận ngay trong bảng; quay lại từ AI Studio → `visibilitychange` đưa về bước 3), **`PrivacySheet`** (`#fPolicy`: đọc `privacy.html` đã build, bỏ `h1` đầu, lỗi đọc → nút mở dạng trang), **`V6Sheet`** (`#fV6Set`: số từ/ngày, giọng US/UK qua `/api/v6/settings`; thời lượng buổi, thuật toán qua `/api/v6/s/settings`; tốc độ đọc `localStorage['v6_prefs'].rate`; khi `v6_consent === false` đọc/ghi IndexedDB `vocab6000` → kv `state`; "Cài đặt nâng cao" vẫn mở `/webapp/tu6000/#/settings`), **`RemindSheet`** (`#fRemind` và `guideAct('remind:')`: bật/tắt + giờ → `POST /api/v6/settings {push_enabled, push_time}` (bảng `v6_push`, giống `/lichtu`) rồi `Notify.refresh()`; dòng `#fRemind` hiện `RemindSheet.label()`). `sheet(html, onMount, opts)` thêm `opts.cls` (`tall`), `opts.kind` (đọc ở `#sheetCard[data-kind]`), `opts.onClose`; nút `[data-sheet-close]` tự đóng; đầu bảng chung `sheetHead()` (`.sh-head` + ✕ `.sh-x`). **Khung WebApp** (`#webapp`): thanh trên theo kiểu `.appbar` – `#waClose` đổi thành ‹ (`i-back`, vẫn **đóng** khung = về lại màn của app; lùi từng bước trong trang vẫn là nút ‹ của trang / nút Back Android), tiêu đề bỏ emoji đầu, `#waReport` 🚩 giữ trên thanh (CH Play), **`#waReload` bỏ** → nút **`#waMore` ⋮** mở bảng Tùy chọn (Tải lại trang · Báo cáo nội dung AI · Đóng trang); khung trượt vào (`@keyframes waIn`). Trang WebApp mở bảng API key của app ngay trên trang: **`AppHost.openKeys({from})`** (mới) ↔ **`AppWebView.openKeys(from)`** (`src/inpage.js`, mới; trả `false` khi chạy ngoài app → chuyển `/webapp/api-key.html` như cũ), dùng ở banner `keyBanner()` (nút "Nhập API key"), `exam.js` (`[data-keys]`), `hoc_homnay.html`, `taobai.html`; đóng bảng sau khi đổi key → tải lại trang. `bot/webapp/api-key.html` **giữ nguyên** làm dự phòng. Bỏ route chết `/webapp/app-settings` khỏi `ROUTES`. `src/guide.js` (+ `docs/HUONG_DAN_SU_DUNG.md` sinh lại) mô tả bảng giờ mới. Test mới `tools/e2e_sheets.py` (34 kiểm tra); `tools/e2e_play.py` kiểm tra chính sách trong bảng trượt.  
> **Cập nhật 07/12/2026 (đợt 22 – chọn giáo viên ở Hội thoại Live, bỏ nghe thử, hạn mức theo tháng, khóa Luyện thi, Phiên dịch 2 lượt/tháng):** `bot/webapp/voice.html` – bỏ `#lvlHint`, thêm hàng `.tch` + bảng `.ts-*` chọn Cô Lily / Thầy Leo và giọng (dùng `AppWebView.teacher`), `[data-no-swap]`; `bot/webapp/app-theme-live.css` – luật `.tch*`/`.ts-*` theo token `--c-*`. `bot/webapp/teacher_room.js|css`, `bot/webapp/live_teacher.js` – **xóa nút ▶ nghe thử** (`speakPreview`, `previewVoice`, `LEARNER_GREET`, `.tr-v-play`…). `src/premium.js` – tính năng `interp`, `CFG.{freeInterp,freeInterpMin,lockExam}`, `limitOf()/freeMin()/emptyUsed()`, `LOCKED.exam`, `isLocked/requirePro`, `TR_START/TR_END`, chu kỳ mặc định 30 ngày, buổi Hội thoại Live miễn phí 4 phút, huy hiệu và bảng so sánh PRO mới. `src/app.js` (`examBlocked`, thẻ PRO), `src/index.html` (huy hiệu exam/interp), `src/inpage.js` (`AppWebView.pro`), `bot/webapp/exam.js|css` (màn khóa), `bot/webapp/translator.html` (`proStart/proEnd`, nghe `app-pro-timeup`), `bot/system/live_webapp.py` (`translator_start_api`, `translator_end_api` + 2 route). `tools/build.py` + `.github/workflows/android.yml` – biến `PRO_FREE_INTERP`, `PRO_FREE_INTERP_MIN`, `PRO_LOCK_EXAM`, mặc định `PRO_FREE_LIMIT=10`, `PRO_CYCLE_DAYS=30`, `PRO_FREE_SESSION_MIN=4`. `tools/pro-quota-worker/*` – cột `interp`, `FREE_INTERP`, `CYCLE_DAYS=30`, `limits` (có ghi chú chuyển đổi DB cũ). Tài liệu: `src/guide.js` → `docs/HUONG_DAN_SU_DUNG.md` (sinh lại), `docs/GOI_PRO_DE_XUAT.md`, `README.md`. Test: `tools/e2e_live_pro.py` (MỚI, 31 kiểm tra), `tools/test_teacher_persona.py` (31), `tools/test_pro_worker.mjs` (22), `tools/e2e_teacher_voice.py`, `tools/e2e_teacher_grammar.py`, `tools/e2e_pro_exploits.py`, `tools/e2e.py`, `tools/e2e_back_button.py`, `tools/e2e_sheets.py`, `tools/e2e_contrast.py`.  
> **Cập nhật 07/12/2026 (đợt 18 – chọn giáo viên Cô Lily / Thầy Leo và giọng đọc):** `bot/system/live_teacher.py` thêm `FEMALE_VOICES` (14), `MALE_VOICES` (16), `PERSONAS`, `persona(client_context)` (kiểm giọng theo giáo viên, mặc định Aoede / Charon qua `LIVE_VOICE` / `LIVE_TEACHER_VOICE_MALE`); `build_system_instruction` và `build_live_setup` (voiceName, trả `teacher`/`voice`) theo giáo viên. `bot/system/live_webapp.py` `_with_teacher()` đọc header `X-App-Teacher: <id>:<giọng>`. `src/inpage.js` `AppWebView.teacher` (lưu `localStorage['english_coach_teacher']`), gửi header trên mọi `/api` cục bộ, đổi chữ Lily→Leo (bỏ qua `[data-no-swap]`). `src/app.js` `Teacher` (ảnh `t-ava`/`wa-ava`, đổi chữ) + `AppHost.teacherChanged()`; `src/index.html` `#vGuide[data-no-swap]`. `bot/webapp/teacher_room.js`: bỏ `tr-lvl-hint`/`tr-lvl-src`, thêm hàng `.tr-teach` + bảng `#trVoiceSheet` (nghe thử giọng bằng `window.tts`); CSS `.tr-teach* .tr-who* .tr-voice*` ở `teacher_room.css`. `live_teacher.js` gửi `teacher/voice` trong client_context; `vip.html tts()` dùng giọng đang chọn. Ảnh mới `bot/webapp/leo_{avatar,idle,talk}.webp` (`tools/make_icons.py leo`, `lock_mouth`). Test: `tools/test_teacher_persona.py`, `tools/e2e_teacher_voice.py`.  
> **Cập nhật 07/12/2026 (đợt 20 – buổi miễn phí với giáo viên 4 phút, PRO không giới hạn; phần nghe thử đã bị bỏ ở đợt 22):** `src/premium.js` – thêm `CFG.freeTeacherMin` (mặc định 4) + `freeMin(feature)`: `SessionTimer`, thông báo, bảng so sánh PRO dùng số phút theo từng tính năng (giáo viên 4 phút; Hội thoại Live vẫn `freeSessionMin` = 15); PRO không hẹn giờ. `tools/build.py` (`PRO_FREE_TEACHER_MIN`) → `app.config.json` `pro.freeTeacherMin`; `.github/workflows/android.yml` thêm biến `PRO_FREE_TEACHER_MIN` (mặc định 4); `tools/pro-quota-worker/README.md`, `docs/GOI_PRO_DE_XUAT.md` cập nhật. `bot/webapp/live_teacher.js` – `syncWakeLock()` giữ màn hình sáng khi có buổi Live đang chạy (gọi trong `setState`, xin lại khi trang hiện lại); `LiveTeacherClient.speakPreview` (từ đợt 19) mỗi lần thử ≤ 11 giây, tối đa 3 key. `bot/webapp/teacher_room.js` – **bỏ hẳn TTS** khỏi ▶ nghe thử (xóa `ttsGreeting`, `lang` trong `LEARNER_GREET`), lỗi Live chỉ báo lý do. Test: `tools/test_live_wakelock.mjs` (MỚI, đã đăng ký trong `tools/test_all.sh`), `tools/e2e_pro_exploits.py` (+6 kiểm tra mục 8b), `tools/e2e_teacher_voice.py` (0 yêu cầu TTS), `tools/test_teacher_persona.py` (30 kiểm tra).
> **Cập nhật 07/12/2026 (đợt 19 – tên nút theo giáo viên, ảnh gốc Leo; phần ▶ nghe thử đã bị bỏ ở đợt 22):** `bot/webapp/teacher_room.js` – ▶ nghe thử trong bảng `#trVoiceSheet` nay phát **lời chào 2 thứ tiếng** (`greetParts()`, `LEARNER_GREET`, `learnerLangKey()`): **CHỈ Gemini Live** (`liveGreeting()` → `LiveTeacherClient.speakPreview()` mới trong `bot/webapp/live_teacher.js`, cùng `previewOnce/previewSpokeText/pcm16ToWavBlob`; WebSocket trực tiếp, không qua máy chủ), TUYỆT ĐỐI không dùng TTS (đã bỏ `ttsGreeting`; lỗi thì chỉ báo lý do); cache `previewCache` = {blob, model}; `#trVoiceTip` hiện nguồn (🎙️ Live) hoặc lý do lỗi + 2 dòng chào; Cô Lily xưng "Cô", Thầy Leo xưng "Thầy". `renderTeacherLabels()` đặt tên hai nút `#trOpenTopics`/`#trOpenGrammar` theo giáo viên ("Trò chuyện với cô Lily theo chủ đề" / "Học ngữ pháp với cô Lily"; Leo → "thầy Leo"); `bot/webapp/vip.html` đổi chữ mặc định hai nút; `src/inpage.js` (banner thiếu key) và `src/guide.js` (+ `docs/HUONG_DAN_SU_DUNG.md` sinh lại) dùng cùng cách gọi. **MỚI** `tools/brand/leo-bust.png` (Thầy Leo chính diện, nguồn ảnh tĩnh – như `lily-bust.png`); `tools/make_icons.py` `make_leo()` sinh `bot/webapp/leo_avatar.webp` từ file này (ảnh động `leo_idle/leo_talk.webp` vẫn từ `leo-talk.webp` ngoài repo, không đổi). Test: `tools/test_teacher_persona.py`, `tools/e2e_teacher_voice.py` (có WebSocket Live giả: ok/fail/chatty/hang).  
> **Cập nhật 07/12/2026 (đợt 17 – chế độ Sáng/Tối và giao diện đồng nhất toàn app):** **`src/theme.js` (mới)** nạp trong `<head>` của `src/index.html` (trước CSS; `tools/build.py` chép sang `www/`): `window.AppTheme` (`mode()` auto|light|dark, `resolved()`, `set(m)`, `onChange(fn)`), lưu `localStorage['app_theme']` (chuỗi JSON, mặc định "auto"), luôn đặt `<html data-theme="light|dark">` + `color-scheme` + `meta theme-color`; `tokens.css` đổi màu theo `data-theme`. Cá nhân có nhóm **Giao diện** (`#sLook`, nút nhảy `data-jump="sLook"`, dòng `#fTheme`) → bảng `ThemeSheet` (`kind='theme'`, 3 lựa chọn `[data-theme-opt]`, CSS `.th-*`). `src/inpage.js` áp cùng lựa chọn cho mọi trang WebApp (`applyTheme()`, `window.__appApplyTheme`, nghe `storage` + đổi theo máy khi "Tự động", phát sự kiện `app-theme`); `AppWebView.theme {mode, resolved, set}` ↔ `AppHost.setTheme(m)`/`AppHost.theme()` (mới); `AppWebView.colorScheme/themeParams` theo chế độ của app; banner "Chưa có API key" bỏ kiểu `.dk`, tối theo `html[data-theme=dark]`. Trang 6000 từ (`vocab6000/modules/app.js`): `applyTheme()` dùng chế độ của app (`themeMode/setThemeMode`), nút 🌙 và "Chế độ màu" trong Cài đặt đổi cho cả app. `src/ads.js` quảng cáo gốc theo `AppTheme`. **Ba trang Live hết ép nền tối:** `bot/webapp/app-theme-live.css` (mới, THAY `app-theme-dark.css` – đã xóa) ánh xạ biến riêng (`--bg --card --text --muted --accent`, `--x-*` của Phiên dịch) sang biến tokens và thay nền/chữ viết cứng; `bot/webapp/teacher_room.css` đổi màu sang biến tokens + `color-mix(in srgb,var(--c-text) N%,transparent)` (chỉ khối gradient nổi bật giữ chữ trắng); `tools/build.py` `THEMED` vip/voice/translator = `live`. **`bot/webapp/app-ui.css` (mới)** – build chèn cuối `<head>` của MỌI trang WebApp: phông `var(--font)`, ẩn tiêu đề trùng thanh trên (`#pageTitle`, `.top>.brand` voice, `.top>.ttl>b` translator, `.page-head h1` Bài học AI, `main>.card>h1:first-child` Xưởng tạo bài; Luyện thi/Ngữ pháp/6000 từ chỉ ẩn ở màn đầu: `#exBack[hidden]+.ex-app-t>b`, `#gBack[hidden]+…`, `.top>button[hidden]+h1`), mọi hộp thoại trong trang là bảng trượt kiểu app (`.modal` 6000 từ hết nằm giữa màn, `.ex-sheet`, `.tr-dsheet`, `.sheet>.panel`: bo góc trên 28px, thanh kéo, `--c-scrim`, rộng ≤ 640px). Hộp thoại trình duyệt đổi sang bảng trượt của app: `vocab6000/modules/util.js` `askConfirm/askChoice/askText` (mới; dùng ở `app.js` khôi phục/xóa dữ liệu, `palace.js` đặt tên/xóa), `exam_ielts.js` bỏ tô sáng. `grammar.css` màu trình độ pha `--c-text` cho đủ tương phản. Test: `tools/e2e_sheets.py` 46 kiểm tra (thêm chế độ màu, hộp thoại 6000 từ); `tools/e2e_contrast.py` thêm 6 trang (Gặp giáo viên, Hội thoại Live, Phiên dịch, Luyện thi, Ngữ pháp, 6000 từ) × sáng/tối, bỏ qua nút vô hiệu hóa, đọc màu `color(srgb …)` của color-mix.  
> **Cập nhật 07/12/2026 (đợt 24b – LƯU & MỞ LẠI bài AI đã tạo của 4 kỹ năng):** lỗi cũ: 4 trang mới của đợt 24 không có chỗ mở lại đề/bài đã tạo → thoát ra là phải nhờ AI tạo lại. Nay mỗi trang có mục **Kho bài** riêng (Đề nói / Bài nghe / Bài viết / Bài kiểm tra của bạn) + thẻ "Tiếp tục bài đang làm"; mỗi bài có 3 lối: **Tiếp tục** (đúng chỗ dở), **Làm lại** (cùng đề, KHÔNG gọi AI), **Xem lại kết quả**. API mới trong `practice_web.py`: `GET /api/practice/library?skill=`, `POST /api/practice/open {skill,id,mode:resume|redo}`, `GET /api/practice/review?skill=&id=`, `POST /api/practice/quiz/progress`; chi tiết mục 5.6. Nút Back không còn hỏi xác nhận: tự lưu rồi thoát (toast "Đã lưu — …"). Test: `test_practice_web.py` 165, `e2e_practice.py` 74.
> **Cập nhật 07/12/2026 (đợt 24 – Luyện nói / nghe / viết / Kiểm tra thành TRANG RIÊNG, sửa nút Back, bỏ Chat gia sư + Đóng vai):** (1) **4 trang WebApp mới** `bot/webapp/{speaking,listening,writing,quiz}.html|js` dùng chung `practice_core.js` (`window.PX`) + `practice.css` + `exam_core.js` (`EX`) + `exam.css` + `learning_events.js`; API Python mới `bot/system/practice_web.py` (đăng ký trong `live_webapp.add_routes`, mục 5.6). Vỏ app: `src/app.js` có `SKILL_PAGES` (`menu:speaking|listening|writing|quiz` → `/webapp/<kỹ năng>`; **cả `menu:chat` và `menu:roleplay` → `/webapp/vip?teacher=1&tab=chat|roleplay`**) chặn trong `Chat.tile`, `Chat.press`, `AppHost.openTile` (mở WebApp trực tiếp, không đi qua `Chat.screen`) + 4 mục `ROUTES`; `tools/build.py` ROUTE_MAP thêm 4 khóa. (2) **Lỗi Back đã sửa tận gốc:** trước đây các kỹ năng là menu chat nên mỗi lần bấm nút làm `Chat.screen` mất màn trước → Back nhảy về tab gốc; nay mỗi trang tự lùi từng bước qua `AppWebView.onBack` (do `PX.onBack` đăng ký một handler duy nhất: đóng bảng trượt → đang bận thì chặn → màn đầu trả `false` để vỏ đóng WebApp về đúng tab → còn lại lùi một bước). Đang ghi âm / có bản ghi chưa gửi / làm dở bài nghe-kiểm tra thì Back hỏi xác nhận; Luyện viết tự lưu nháp `px_writing_draft_v1`. (3) **Trang chủ** ô nhanh "Chat gia sư" → "Luyện nghe" (`menu:listening`); **Gia sư AI** bỏ 2 ô Chat với gia sư + Đóng vai (trùng tab Hỏi gia sư / Tình huống / Chat của Gặp giáo viên), ô Hội thoại Live đổi từ `.bento-tile.big` sang `.wide`; `src/guide.js` + `docs/HUONG_DAN_SU_DUNG.md` đã cập nhật. Handler Python `menu:chat`/`menu:roleplay`/`menu:speaking|listening|writing|quiz` **giữ nguyên** (tin cũ trong Kho bài vẫn mở được; vỏ app không còn đi vào chúng). (4) Nút "Gặp giáo viên" trong trang Luyện nói là ảnh giáo viên (`AppWebView.teacher.get().img.still`). Test: `tools/test_practice_web.py` (91 kiểm tra, có trong `test_all.sh`), `tools/e2e_practice.py` (48), `tools/e2e_speaking_menu.py` viết lại (31).
> **Cập nhật 07/12/2026 (đợt 23 – gọn Trang chủ/Học tập, Luyện nói không trùng Gặp giáo viên, ảnh giáo viên ở menu):** (1) **Trang chủ** bỏ mục "Học gần đây" (`#recentHead`, `#recentList`, `Home.renderRecent` đã xóa; Kho bài vẫn mở từ Học tập). (2) **Học tập** bỏ nhóm "Lộ trình mỗi ngày" (`#lPath`, `.lp-duo` `#lPlan #lReview #lPlanSub #lReviewSub`, `.feature` Bài theo trình độ, thẻ `.vocab-card#lVocab` + `#lvSub #lvDue #lvBar #lvGo #lvGoTx`, `Hubs.renderVocabCard`; CSS `.vocab-card .vc-* .lp-duo .lp-mini` đã xóa): còn 3 nhóm đánh số **1 Luyện kỹ năng `#lSkills` · 2 Bài học AI `#lAi` · 3 Kho bài `#lLib`**, thanh nhảy mục 3 nút. Lối vào còn lại: Bài theo trình độ → `#ctaToday` (Trang chủ); Kế hoạch hôm nay / Ôn tập tổng hợp / Báo cáo → `#pgHub [data-lp]` (Tiến độ) + `#ctaToday`/`#ctaReview` (Trang chủ); Từ vựng/6000 từ → ô `[data-vhub]` ở Trang chủ → `Hubs.vocabSheet()` (`Hubs.vocabStat` giữ lại cho bảng này). (3) **Menu Luyện nói** (`speaking_menu()` trong `bot/system/menu.py`) còn: 🎯 Bài nói mới · 🖼️ Mô tả hình ảnh · 👩‍🏫 Gặp giáo viên · 🎓 IELTS & SAT · 📊 Thống kê nói. Đã bỏ 💬 Tự do (cùng handler `_start_challenge(free)` với Bài nói mới), 🔊 Phát âm (Gặp giáo viên có chủ đề "Luyện phát âm"), 🎭 Đóng vai (Gặp giáo viên có 46 tình huống; menu đầy đủ vẫn ở Gia sư AI → Đóng vai), 🇻🇳 Hướng dẫn bằng tiếng Việt (nhánh `speak:vnhelp` ở `speaking.py` đã xóa). Callback `speak:free/pronunciation/roleplay` vẫn được `cb_speak_action` xử lý cho tin cũ. Luyện nghe giữ nguyên (không trùng Gặp giáo viên, là kỹ năng nghe duy nhất có audio + chấm điểm). (4) **Ảnh giáo viên ở nút "Gặp giáo viên"**: `src/pretty.js` (`iconHtml()`, `TEACHER_EMO`) vẽ `<img class="t-ico" src="webapp/{lily|leo}_avatar.webp">` thay emoji 👩‍🏫/🧑‍🏫/👨‍🏫 ở mọi nút bấm (ô `.ptile .ti.ava`, nút `.pbtn .bi.ava` – Luyện nói, Menu chính); đọc lựa chọn qua `window.AppTeacher.id()` (`src/app.js`, bọc `Teacher.id()`), `Teacher.apply()` cập nhật `img.t-ico` khi đổi giáo viên (sự kiện `storage`). CSS `.ti.ava/.bi.ava/.t-ico` cạnh `.ptile .ext` trong `src/app.css`.  
> **Ngôn ngữ tài liệu:** Tiếng Việt; tên file, API, symbol giữ nguyên như source.

---

## 0. CHỈ DẪN BẮT BUỘC CHO CLAUDE CODE

### 0.1. Đọc tài liệu đúng thứ tự

Khi nhận bất kỳ yêu cầu sửa chữa/nâng cấp nào:

1. Đọc `context/AI_CONTEXT_CORE.md` để nắm kiến trúc và các hợp đồng tích hợp cốt lõi.
2. Đọc `context/APP_CODE_MAP.md` (tài liệu này) để định vị chức năng và chọn nhóm file.
3. Phân loại yêu cầu vào một hoặc nhiều nhóm trong **Mục 7 — Bản đồ chọn file theo chức năng**.
4. Kiểm tra tên file/đường dẫn thực tế trong workspace hiện tại. Bản đồ chỉ là snapshot; không được giả định mọi file vẫn tồn tại hoặc chưa đổi.
5. Đọc **nhóm file tối thiểu** trước. Sau đó lần theo import, API, DOM ID, event, database, bridge và quy tắc copy của build để xác định dependency thực tế.
6. Chỉ mở rộng phạm vi khi có bằng chứng cụ thể: import trực tiếp, gọi hàm, endpoint, selector DOM, schema, build-copy, test thất bại hoặc dữ liệu được chia sẻ.
7. Không yêu cầu người dùng upload toàn bộ source code. Nếu Claude Code có quyền đọc workspace, tự mở các file cần thiết. Nếu không có quyền truy cập file, yêu cầu người dùng upload **danh sách file cụ thể** ở cột “Cần yêu cầu upload”. Chỉ yêu cầu bổ sung khi đã xem các file đầu tiên và phát hiện dependency còn thiếu.

### 0.2. Quy tắc chọn file và yêu cầu upload

- **Không đoán nội dung file từ tên file.** Mở file thật trước khi kết luận.
- **Không yêu cầu upload cả thư mục** khi một số file cụ thể là đủ.
- Khi yêu cầu upload, ghi rõ đường dẫn tương đối từ thư mục gốc dự án, ví dụ `bot/system/tts.py`; không nói chung chung “upload thư mục bot”.
- Chia yêu cầu thành `Bắt buộc` và `Chỉ khi cần đối chiếu`. Không yêu cầu tất cả file dự phòng ngay từ đầu.
- Nếu có 2 bản cùng chức năng, yêu cầu đúng cả hai bản để đối chiếu. Không được bỏ qua bản đang được build sử dụng. (Từ 05/12/2026 không còn lớp override `src/webapp_overrides/`; WebApp chỉ có một nguồn là `bot/webapp/`.)
- Nếu source code không có trong workspace và file chưa được upload, **dừng trước khi sửa**; yêu cầu đúng file còn thiếu. Không tự viết lại module từ mô tả hoặc dùng bản code cũ trong trí nhớ.
- Nếu user chỉ yêu cầu phân tích/đề xuất, không sửa code thì chỉ yêu cầu file cần đọc, không yêu cầu các file test/build không liên quan.

### 0.3. Phạm vi sửa đổi an toàn

- Giữ tương thích với API, dữ liệu cũ, tên cột SQLite, DOM ID đang được JS/test dùng, `data-*` điều hướng, `Server.call(...)`, message protocol của Worker, `window.AppWebView`, đường dẫn WebApp và luồng build.
- Không đổi tên/xóa bảng hoặc cột cơ sở dữ liệu chỉ để “làm sạch”. Nếu bắt buộc thay đổi, phải có migration tương thích và kiểm tra backup/restore.
- Không sửa trực tiếp `www/` như source chính. `www/` là đầu ra được tạo bởi `tools/build.py` (nếu có mặt trong workspace); sửa source ở `src/`, `bot/`, `pyshims/`, rồi build lại.
- Không sửa `vendor/pyodide/` hoặc dependency native nếu chưa chứng minh lỗi nằm ở đó.
- Không đưa API key, token, keystore, mật khẩu hoặc dữ liệu cá nhân vào context/log/commit.

### 0.4. Báo cáo sau mỗi yêu cầu

Claude cần báo:

1. File đã đọc (đường dẫn đầy đủ).
2. File đã sửa và lý do.
3. Luồng xử lý đã truy vết.
4. Hợp đồng dữ liệu/API/DOM nào được giữ nguyên hoặc phải thay đổi.
5. Test đã chạy, kết quả và phần chưa test được.
6. Có cần cập nhật `AI_CONTEXT_CORE.md` hoặc `APP_CODE_MAP.md` không.

---

## 1. TỔNG QUAN CẤU TRÚC HỆ THỐNG

Ứng dụng là **Android Capacitor WebView + JavaScript UI + Web Worker + Pyodide (Python/WebAssembly) + SQLite trên thiết bị**. Phần lớn nghiệp vụ gia sư viết bằng Python. Không có backend VPS bắt buộc trong kiến trúc của snapshot này.

```text
ANDROID APP (Capacitor)
└── WebView
    ├── src/index.html              Khung UI, DOM và các điểm móc
    ├── src/app.js                  Điều hướng, chat, màn học, cài đặt, iframe
    ├── src/app.css + tokens.css    Giao diện app chính
    ├── src/pretty.js               Render message/keyboard thành UI bài học
    ├── src/guide.js                Nội dung hướng dẫn
    ├── src/ads.js                  AdMob và quy tắc chặn quảng cáo
    ├── src/inpage.js               Bridge cho WebApp iframe: window.AppWebView
    ├── src/backup_pack.js          Sao lưu đầy đủ .eatbackup (ZIP), đo/dọn IndexedDB (EatBackup)
    ├── models.json                 Hạt giống bộ chọn model Gemini (chép từ bot/models.json)
    └── src/worker.js               Worker quản lý Pyodide, HTTP/API, lưu bền
        ├── vendor/pyodide/*        Pyodide/WASM và wheel (chỉ các file trong PYODIDE_FILES)
        └── bot.zip                 Được tạo bởi tools/build.py (không còn dữ liệu 6000 từ)
            ├── bot/commands/*      Router/handler các tính năng học
            ├── bot/system/*        Nghiệp vụ, AI, SQLite, TTS, Live, 6000 từ
            ├── bot/webapp/*        HTML/JS/CSS và dữ liệu WebApp
            └── shims/*             pyshims: app_runtime + compatibility layers
```

### 1.1. Luồng khởi động

```text
src/app.js
  └─ tạo Worker('worker.js')
       └─ src/worker.js: boot()
            ├─ fetch bot.zip (bắt đầu ngay, song song với loadPyodide)
            ├─ loadPyodide() từ vendor/pyodide/
            ├─ loadPackage(sqlite3, requests)   ← song song với mount IDBFS /app/bot/data + syncfs(true)
            │    (pillow nạp lười: app_runtime.ensure_pillow() khi tạo ảnh; ssl/libopenssl bỏ từ GĐ10 05/12/2026)
            ├─ giải nén bot.zip vào /app (sau khi dữ liệu đã nạp)
            ├─ registerJsModule('appbridge')
            ├─ import app_runtime
            ├─ app_runtime.boot(meta)  meta: tz_offset, build, www (gốc URL để đọc dữ liệu 6000 từ qua HTTP)
            │    ├─ nạp biến môi trường và sys.path
            │    ├─ apply patches cho môi trường app (gồm _v6_reader, bản AI async)
            │    ├─ khởi tạo schema của learner/billing/teacher_memory/vocab6000
            │    ├─ nạp cache model registry + apply_to_config (không chặn boot)
            │    ├─ tạo Transport, Dispatcher và API routes
            │    └─ đánh dấu runtime ready
            ├─ syncfs(false) → post {type:'ready', info, ms}
            └─ app_runtime.start_background() sau ready + 8 s (BACKGROUND_DELAY_MS)
```

Mỗi message `progress` có thêm `ms`; `src/app.js` log `[boot] step N / ready: X ms`. Worker chết sau ready (`onerror`/`fatal`) → app tự tạo Worker mới tối đa 2 lần/10 phút, lần 3 hiện sheet "Khởi động lại".

**Khi sửa khởi động, dữ liệu lưu bền hoặc lỗi app không ready:** tối thiểu đọc `src/app.js`, `src/worker.js`, `pyshims/app_runtime.py`, `tools/build.py`; chỉ đọc `vendor/pyodide/` nếu log chỉ ra lỗi runtime/package/WASM.

### 1.2. Hai luồng xử lý chính

**A. Chat / màn học dùng Python commands**

```text
Người dùng bấm tile/nút hoặc gửi text/voice
  → src/app.js (Chat.tile / command / press / sendText / sendVoice)
  → Server gửi Worker message type='update'
  → src/worker.js handle(update)
  → app_runtime.handle_update()
  → appchat Dispatcher / Router
  → bot/commands/<feature>.py
  → bot/system/<service>.py
  → SQLite qua bot/system/learner.py hoặc service DB riêng
  → Transport lưu app_messages và gửi message về Worker/UI
  → src/app.js + src/pretty.js render
```

**B. WebApp trong iframe gọi API Python nội bộ**

```text
src/app.js WebApp.open(url)
  → ROUTES đổi logical URL thành file HTML trong /webapp
  → iframe tải trang WebApp
  → tools/build.py đã chèn src/inpage.js và CSS/theme cần thiết
  → src/inpage.js tạo window.AppWebView và intercept fetch('/api/...')
  → Worker message type='http'
  → app_runtime.handle_http() / _handle_http()
  → route được đăng ký từ system.live_webapp.add_routes(app)
  → handler trong live_webapp.py / vocab6000_web.py / vocab6000_smart_web.py
  → dữ liệu SQLite hoặc file dữ liệu tĩnh
  → response trả về iframe
```

### 1.3. Các vùng lưu dữ liệu

| Nơi lưu | Dùng cho | File/điểm cần đọc khi thay đổi |
|---|---|---|
| SQLite `/app/bot/data/` (IDBFS) | Hồ sơ học, tiến độ, từ vựng, bài học, session, lịch sử, 6000 từ, job tạo bài và các bảng service | `src/worker.js`, `pyshims/app_runtime.py`, `bot/system/learner.py` và module sở hữu bảng cụ thể |
| IndexedDB `english_ai_tutor_chat` (v1, store `msgs`) | Lưu kho bài/chat UI phía app | `src/app.js` (`Store`) |
| IndexedDB `english_coach_vip_audio` (v3, store `audio`/`lessons`, keyPath `jobId`) | Bài học AI của WebApp (nội dung + ảnh) và audio bài (`audioBlob` một file + `audioTimeline`; bài cũ `viBlob/enBlob`) | `hoc_homnay.html`, `taobai.html` (`store`), `src/backup_pack.js` (sao lưu, đo, dọn audio cũ) |
| IndexedDB `vocab6000` (v1, store `kv`) | Dữ liệu 6000 từ phía WebApp | `bot/webapp/vocab6000/*`, `src/backup_pack.js` |
| SQLite bảng `learning_*` (07/12/2026) | Learning Hub: `learning_activity_events` (event học chung, chống trùng), `learning_module_state` (ảnh chụp tiến độ Ngữ pháp WebApp), `learning_plans`/`learning_plan_tasks`/`learning_plan_settings` (Kế hoạch hôm nay) | `bot/system/learning_hub.py` (schema tạo trong `learner.init_db()`) |
| `localStorage` | Gemini keys, Cloudflare settings, tên, trạng thái màn hình/onboarding và một số tuỳ chọn app; `app_models_snapshot` (bản sao bộ chọn model, không chứa key), `app_ai_usage_js` (đếm lượt gọi AI từ WebApp, 14 ngày); `learning_events_pending_v1` (hàng chờ gửi lại event học của WebApp, 07/12/2026) | `src/app.js` (khối `LS`, `appKeys`, `renderSettings`, `onboarding`, `Models`, `AIUsageJS`) |
| Tệp `.eatbackup` (ZIP do người dùng xuất) | Sao lưu đầy đủ: `manifest.json`, `englishbot.db`, `idb/*.json` + `blobs/…`, `localStorage.json` (trừ key/token) | `src/backup_pack.js`, `src/app.js` (`exportFull`, import), `pyshims/app_runtime.py` (`import_db` an toàn) |
| JSON files trong `bot/webapp/vocab6000/data/` | Từ vựng, topic, plan, dialogues, expressions, quiz và smart data của 6000 từ | Các module `bot/webapp/vocab6000/modules/*` và API 6000 từ |
| File assets/job | WAV/ảnh/bài AI được lưu trên thiết bị | `bot/system/lesson_factory.py`, `bot/system/vip_lesson.py`, `bot/system/backup.py` |

**Cảnh báo tương thích:** README ghi rõ một số tên cột/nguồn có chữ `telegram` là tên cũ nhưng phải giữ để tương thích dữ liệu/backup; không tự ý đổi tên.

---

## 2. THƯ MỤC VÀ VAI TRÒ

### 2.1. Source chính

| Đường dẫn | Vai trò | Nguyên tắc đọc |
|---|---|---|
| `src/` | App shell, UI, worker, bridge, ads, token màu `tokens.css` | Đọc khi sửa giao diện chính, luồng WebView, bridge, native integration |
| `bot/commands/` | Các Router/handler cho chức năng học kiểu chat | Đọc module command tương ứng với feature |
| `bot/system/` | Nghiệp vụ dùng chung, AI, DB, TTS, giáo viên Live, lesson, 6000 từ | Đọc module chịu trách nhiệm dữ liệu/logic liên quan |
| `bot/webapp/` | Các WebApp HTML/JS/CSS và dữ liệu | Đọc trang đang chạy và các script trực tiếp được trang nạp |
| `pyshims/` | Runtime app, appchat, aiohttp shim và compatibility modules cho Pyodide | Đọc khi sửa lớp tích hợp Python/Pyodide, router, dispatcher hoặc transport |
| `tools/` | Build, kiểm tra, test E2E, sinh icon/assets | Đọc đúng script build/test liên quan |
| `android/` | Android native/Gradle/resources/manifest | Chỉ mở khi lỗi hoặc yêu cầu liên quan native/plugin/permission/build Android |
| `.github/workflows/` | CI build Android, signing workflow | Chỉ mở khi sửa pipeline hoặc phát hành |
| `vendor/pyodide/` | Runtime Pyodide + wheel WASM | Không đọc mặc định; mở khi lỗi runtime/dependency |
| `docs/` | README, hướng dẫn, audit, báo cáo UI, Play Store, chính sách | Dùng làm tài liệu bổ trợ; source code thực tế vẫn là căn cứ cuối cùng |

### 2.2. File app shell chính

| File | Vai trò / khu vực trong file | Cần đọc khi |
|---|---|---|
| `src/index.html` | DOM app; các vùng `#vHome`, `#vLearn`, `#vTutor`, `#vProgress`, `#vSettings`, `#vLesson`, `#vLibrary`, `#vGuide`, composer, tabbar, sheet, iframe | Sửa cấu trúc màn hình, selector, DOM ID, accessibility, điều hướng |
| `src/app.js` | `Server`, `Store`, `Chat`, `Lesson`, `Answer`, `Data`, `Home`, `Hubs`, `Progress`, `Library`, `UI`, `WebApp`, `Bridge`, `Report`, `Notify`, Settings, onboarding, recorder và boot | Hầu hết thay đổi hành vi app shell; khi chỉ sửa feature Python vẫn phải đọc đoạn call path liên quan |
| `src/app.css` | CSS cho app shell và component giao diện | Sửa giao diện app chính |
| `src/tokens.css` | Design tokens sáng/tối, màu, spacing, typography, radius, shadow | Sửa palette/theme hoặc đồng bộ theme giữa app/WebApp |
| `src/pretty.js` | Chuyển message/HTML/Markdown + inline keyboard thành thẻ bài học và hành động | Sửa cách hiển thị phản hồi gia sư, nút, audio/image/lesson card |
| `src/guide.js` | Nội dung hướng dẫn app | Sửa nội dung trợ giúp/hướng dẫn |
| `src/ads.js` | AdMob: banner, interstitial, rewarded, app-open/native slot, block theo trạng thái | Sửa quảng cáo hoặc xung đột quảng cáo với thao tác |
| `src/inpage.js` | Bridge và fetch API cho WebApp iframe, `window.AppWebView` (gồm `models`, `usage`, `friendlyError`, `showAlert/showConfirm/showPopup` dùng sheet của app qua `AppHost.dialog`) | Sửa WebApp API, session/headers, fetch, file/blob/audio bridge |
| `src/backup_pack.js` | `window.EatBackup`: ZIP/CRC32 thuần JS, `pack/unpack` `.eatbackup`, `dumpDb/restoreDb` IndexedDB, lọc key bí mật; `idbUsage`, `previewPruneAudio`, `pruneAudio` (chỉ store `audio`) | Sửa sao lưu/khôi phục, đo dung lượng, dọn audio bài cũ |
| `src/premium.js` | `window.AppPro`: gói PRO – đếm lượt miễn phí (`app_pro_quota_v1`), trạng thái gói (`app_pro_state_v1`), `beforeApi/afterApi` (gọi từ `AppHost.apiFetch`), trang PRO toàn màn hình `#proWall` (`.pw*`), huy hiệu `[data-pro-badge]`/dải `[data-pro-strip]` (`paintBadges`), thanh toán Google Play qua plugin RevenueCat `Purchases` (chỉ khi có plugin + `app.config.json → pro.rcKey`), `Ads.setPremium` | Sửa gói PRO, lượt miễn phí, trang trả phí, thanh toán |
| `src/worker.js` | Protocol Worker, Pyodide boot, IDBFS persistence, HTTP, calls, native bridge, Live one-shot | Sửa runtime, lưu DB, call worker, HTTP, voice one-shot |
| `src/privacy.html` | Mẫu chính sách quyền riêng tư; build điền chỗ trống → `www/privacy.html`. Từ 07/12/2026 (đợt 16) Cá nhân hiện nội dung trong bảng trượt `PrivacySheet` (đọc file này), file vẫn là trang công khai | Sửa nội dung/chính sách hiển thị trong app |

### 2.3. Python shim/runtime

| File | Vai trò | Cần đọc khi |
|---|---|---|
| `pyshims/app_runtime.py` | Cầu nối chính; patch môi trường; Transport; Dispatcher; boot; API router; handle_update; handle_http; background loops (gồm `model-registry`); dashboard/insights; import/export DB (`import_db` kiểm tra + bản `preimport` + khôi phục khi lỗi); API key và Cloudflare test; `ensure_pillow`; bản AI async (`_install_async_ai`, `pyfetch`); `models_snapshot/models_refresh/models_report`, `ai_usage`, `storage_info`, `profile_settings`/`set_profile` (Cá nhân đổi hồ sơ học, `PROFILE_CHOICES`) | Sửa bất kỳ hợp đồng UI ↔ Python, Worker ↔ Python, routing, message transport, boot, background |
| `pyshims/appchat/` | Mô phỏng thư viện hội thoại: Bot/Dispatcher/Router/filters/types/exceptions | Sửa loại message, markup, filter, callback, command dispatch |
| `pyshims/aiohttp/web.py` | Tập con `aiohttp.web` cho route/API handler chạy trong Pyodide | Sửa cách đăng ký/dispatch HTTP, request/response/file response |
| `pyshims/dotenv/` | Đọc `.env` trong runtime | Chỉ khi lỗi config/environment |
| `pyshims/imageio_ffmpeg/` | Shim nhỏ cho môi trường Pyodide | Chỉ khi module audio gọi tới và lỗi đúng shim này |

---

## 3. BẢN ĐỒ APP SHELL — GIAO DIỆN VÀ ĐIỀU HƯỚNG

### 3.1. Các màn chính (thiết kế lại 05/12/2026 – đợt 2)

| Màn | DOM / route | Bố cục (trên → dưới) | Logic chính |
|---|---|---|---|
| Trang chủ (rút gọn 06/12/2026) | `#vHome`, `data-view="home"` | Khối gradient `.hero` (lời chào `#hello`/`#today`, `#levelBadge`, 2 chip `.hero-stats .hs` → `#stStreak #stWords`, nút `#ctaToday`) → `#keyWarn` (`.keyban[data-keyban=home]`, chỉ hiện khi chưa có key) → (chỉ khi có) `#ctaResume`/`#ctaReview`/`#inbox` → **Luyện nhanh** `.quick .tile` (4: Từ vựng `[data-vhub]` · Luyện nói · **Luyện nghe** (đợt 24, thay Chat gia sư) · Bài học AI; ô Từ vựng mở bảng Từ vựng từ 06/12/2026) → `.teacher-card` (nền đêm, có huy hiệu PRO `[data-pro-badge=teacher]`) → `#nativeSlot` (**đợt 23: đã bỏ** `#recentHead/#recentList` "Học gần đây" và `Home.renderRecent`). **Đã bỏ** thẻ Việc hôm nay (`.plan-card`, `#planList`, `#pLesson/#pWords/#pReview`), dòng Lộ trình 6000 từ (`#ctaV6`, `#v6Sub`, `#v6Bar`), vòng kế hoạch (`#planRing #planArc #planDone #planTotal #planTitle`), dải `.statbar` (`#stDue #stLevel`); 6000 từ vào từ ô Từ vựng ở Luyện nhanh (đợt 23: Học tập không còn Lộ trình học) | `Home` trong `src/app.js` (không còn `renderPlan`; chữ `#ctaToday` theo `insights.today_lesson`); dữ liệu qua `Data` và `Server.call('dashboard'/'insights')`. **07/12/2026:** `LearnHub.refreshEntries()` → khi có Kế hoạch hôm nay, `#ctaToday` đổi thành "HỌC THEO KẾ HOẠCH · x/y" với `data-lp-task` (mở hoạt động tiếp theo, bỏ `data-tile`); không có kế hoạch → giữ `data-tile=menu:lesson`. `#ctaReview` hiện tổng mục đến hạn mọi module và mở sheet Ôn tập tổng hợp (`data-lp=review`, bỏ `data-cmd`) |
| Học tập (gọn 07/12/2026 – đợt 23) | `#vLearn`, `data-view="learn"` | Thanh nhảy mục `nav.jump` (`data-jump` → `#lSkills #lAi #lLib`, 3 nút) → `#learnKeyWarn` (khi chưa có key) → `#learnResume` → **1 Luyện kỹ năng** `#lSkills` (`.skills.five`, lưới 6 cột: 3 ô trên + 2 ô rộng dưới: Ngữ pháp `data-webapp="/webapp/grammar"`, Luyện nghe, Luyện nói, Luyện viết, Kiểm tra – **đợt 24: 4 ô `data-tile="menu:*"` mở TRANG RIÊNG qua `SKILL_PAGES`**, không còn menu chat; không có ô `menu:vocab`) → **2 Bài học AI** `#lAi` (`.ai-grid` 2×2) → **3 Kho bài** `#lLib` (`#libCountSub`). **Đã bỏ:** nhóm "Lộ trình mỗi ngày" `#lPath` (`.lp-duo`, `#lPlan #lReview`, Bài theo trình độ, thẻ `.vocab-card#lVocab`), trước đó (06/12) `.v6card`, `#lv6*`, `.levels`, `.v6-links` | `Hubs.refreshLearn()` (chỉ còn `Home.renderResume()`, `#libCountSub`, `AppPro.paintBadges()`); `Hubs.vocabSheet()` + `Hubs.vocabStat()` (bảng Từ vựng `.vh-*`: 3 số liệu, 3 bước Ôn từ đến hạn `#/review` · Học từ mới `#/learn` · Dùng từ cùng gia sư `Chat.tile('menu:vocab')`, công cụ Mindmap `#/mindmap` · 30 chủ đề `#/topics` · Công cụ luyện `#/more` · Từ hôm nay `Chat.command('/tumoi')`) mở từ ô `[data-vhub]` ở Trang chủ; dữ liệu `Data.dash.v6` |
| Gia sư AI | `#vTutor`, `data-view="tutor"` | `#tutorKeyWarn` (khi chưa có key) → `.teacher-hero` (nền đêm, Gặp giáo viên; huy hiệu `[data-pro-badge=teacher]` cạnh tên) → dải `.pro-strip[data-pro-strip]` (ẩn khi đã PRO) → **Nói chuyện với AI** `.bento` (đợt 24: chỉ còn Hội thoại Live `.wide` có huy hiệu `[data-pro-badge=voice]` + Phiên dịch Live `.wide`; **đã bỏ** ô Chat với gia sư và Đóng vai vì Gặp giáo viên có sẵn tab Hỏi gia sư / Tình huống / Chat) → **Luyện thi** `.exam-card` (`/webapp/exam`, từ 07/12/2026; trước đó `/webapp/vip?mode=exam`). Lối tắt "Tạo bài học bằng AI" trùng lặp đã bỏ khỏi màn này (vẫn ở Học tập → Bài học AI và Trang chủ → Lối tắt) | HTML tĩnh; delegation chung |
| Tiến độ | `#vProgress`, `data-view="progress"` | `Progress.render()` vẽ: `.pg-card.pg-hero` **Tổng quan** (3 KPI + trình độ → mục tiêu) → thẻ chỉ số phụ → `#pgHub` (07/12/2026, `LearnHub.fillProgress`: **Kế hoạch hôm nay**, **Ôn tập tổng hợp**, **Hồ sơ năng lực (theo bằng chứng)** + nút Báo cáo tuần/tháng; lỗi API chỉ hiện thẻ "Thử lại", phần cũ vẫn đúng) → **7 ngày qua** → **Năng lực theo kỹ năng** → **Điểm cần cải thiện** → **Lộ trình 6000 từ** | `Progress`, `LearnHub` trong `src/app.js`; `dashboard()` và `insights()` trong `app_runtime.py`; `/api/learning/overview|plan|review|report` |
| Cá nhân | `#vSettings`, `data-view="settings"` | `renderSettings()` vẽ: `.prof-head` (gradient) → thẻ PRO `.pro-card#fPro[data-pro]` (`proCardHtml()`) → `nav.jump` cuộn ngang (`#sProfile #sLearn #sAi #sData #sHelp`, nút đang xem tự cuộn vào giữa) → Hồ sơ (`#fName` + `#fSave`, danh sách `.pf-row` chạm-để-đổi `#pfLevel #pfTarget #pfGoal #pfTeacher #pfCorrection #pfSupport` → `pickProfile()` mở sheet → `Prof.set()` → RPC `set_profile`; không còn mở màn chat `menu:settings`) → Học tập & nhắc học (`#fV6Set`, `#pfDaily`, `#fRemind`, công tắc `#fReviewRemind #fAutoAudio #fShowTrans` → `set_profile`, `#fNotif`) → Dịch vụ AI (`.ai-status`, `#fKeys`, `.btn2` `#fKeyCheck #fKeyHow`, dòng gợi ý `.key-tip` nạp nhiều key, `#fKeyRes`, `details#fCfBox` chứa `#fCfTok #fCfAcc #fCfTest #fCfSave #fCfHow #fCfRes`, `details#fUsageBox`; không còn hiện tên model Gemini) → Quảng cáo (`#fAdFree #fPrivacy`, khi bật) → Dữ liệu (`#fStorageBox #fExport #fImport #fFile #fReport #fPolicy #fClearChat`) → Trợ giúp `.help-grid` (`#fStart #fGuide #fKeyGuide #fFaq`) | `renderSettings()`, `Prof`, `PF`, `pickProfile()` trong `src/app.js`; `profile_settings`/`set_profile` trong `pyshims/app_runtime.py` + `src/worker.js`; mở lại tab → `Prof.load()` đọc lại CSDL (đổi trong chat cũng hiện đúng). `AppHost.cloudflareHelp('settings')` tự mở `#fCfBox` trước khi cuộn tới `#fCfTok` |
| Bài học đang học | `#vLesson` | `#lessonKeyWarn` (khi chưa có key) → `#screen` | `Chat`/`Lesson` trong `src/app.js`; `src/pretty.js` render message |
| Kho bài đã học | `#vLibrary` | `.lib-top` dính trên cùng (`#libSearch #libChips #libDays`) → `#libList` | `Library`/`Store` trong `src/app.js`; IndexedDB |
| Hướng dẫn | `#vGuide` | Không đổi cấu trúc (chữ đường đi cập nhật theo bố cục mới) | `src/guide.js`, `renderGuide()` trong `src/app.js` |

**Thông báo chưa có API key (06/12/2026):** mọi phần tử `[data-keyban="home|learn|tutor|lesson"]` được `renderKeyBanners()` (`src/app.js`, gần `appKeys()`) vẽ nội dung theo `KEY_BANNER_TEXT[scope]`: tiêu đề, phần nào cần key, 3 bước (Mở Google AI Studio → Create API key + sao chép → Nhập API key), nút `data-kb="enter|studio|guide"` (mở `/webapp/api-key`, `openExternal(AISTUDIO_URL)`, `openGuide('key')`). Gọi lại ở `UI.show()`, `Home.refresh()`, `pushKeys()` và sự kiện `storage`; có key → `hidden`. CSS `.keyban` trong `src/app.css` (cạnh `.notice`).

**Design System:** `src/tokens.css` giữ nguyên mọi giá trị cũ (6000 từ và WebApp dùng chung), chỉ **thêm** biến: `--k-streak`, `--r-2xl`, `--sh-soft`, `--sh-lift`, `--g-hero` (gradient indigo → tím cho khối nổi bật), `--g-night` (nền đêm cho giáo viên/Live), `--c-on-hero*`, `--c-hero-*`. `src/app.css` viết lại phần 1–4 (thành phần, khung app, từng màn) và mục 10 (màn hình lớn/nhỏ); phần 5–9 (màn học `pretty.js`, trả lời/ghi âm, lớp phủ, Hướng dẫn, báo cáo/quảng cáo) giữ nguyên class, chỉ chỉnh bo góc/bóng.

### 3.2. Điều hướng

- Một hệ thống điều hướng: `UI.show(view)`, `UI.back()` trong `src/app.js`.
- `window.AppNav = {show, back, view}` để WebApp/test gọi.
- **Back trong WebApp (đợt 24):** `hardwareBack()` → `WebApp.back()` hỏi `frame.AppBack.handle()` trước (trang đăng ký `AppWebView.onBack(fn)`, `fn` trả `true` nếu đã tự lùi); chỉ khi trang trả `false` mới lùi `WebApp.hist` hoặc đóng WebApp. Các trang kỹ năng (`speaking|listening|writing|quiz`) đăng ký qua `PX.onBack` và gọi `leave()` lùi từng bước. Test: `window.__appHardwareBack()` (`tools/e2e_practice.py`, `tools/e2e_back_button.py`).
- **`SKILL_PAGES` (đợt 24, `src/app.js`):** bảng `callback_data → [url, tiêu đề]`; thêm kỹ năng mới dạng trang riêng = thêm 1 dòng ở đây + `ROUTES` + `ROUTE_MAP` trong `tools/build.py`.
- Các màn con được ghi nhận tab gốc: `lesson`/`library` thuộc `learn`; `guide` thuộc `settings`.
- Event delegation trên `#views` dựa trên `data-tile`, `data-cmd`, `data-webapp`, `data-guide`, `data-view`, `data-vhub` (bảng Từ vựng) và `data-pro` (trang PRO; phần tử con có `data-pro` nằm trong nút khác được ưu tiên vì `closest()`).
- Thanh nhảy mục: listener thứ hai trên `#views` bắt `[data-jump]` (cuộn tới phần tử có id tương ứng); `syncJump(view)` sáng nút của nhóm đang xem khi cuộn `#vLearn`/`#vSettings`. Nhóm đích cần `scroll-margin-top` (`.block`, `.page h3`).
- `src/index.html` chứa `data-*` và ID; `src/app.js` là nơi bind/catch events.
- Bảng trượt (`#sheet`/`#sheetCard`, `sheet()`/`closeSheet()`): một bảng tại một thời điểm; bảng mở bảng khác thì bảng cũ gọi `onClose` (RemindSheet mở từ V6Sheet → đóng thì mở lại V6Sheet). Nút Back Android đóng bảng trước (`hardwareBack()`).
- Khung WebApp: ‹ `#waClose` đóng khung; nút Back Android → `WebApp.back()` (lùi từng bước); ⋮ `#waMore` → bảng `kind='wa-more'`.

**Khi sửa nút không hoạt động:** đọc cả `src/index.html` và vùng event delegation trong `src/app.js`; kiểm tra đúng thuộc tính `data-*`, không chỉ thay CSS/HTML.

### 3.3. Rendering message/bài học

| Thành phần | File | Trách nhiệm |
|---|---|---|
| Nhận message từ runtime | `src/app.js` (`Server`, `Bridge`, `Chat`) | Nhận message/keyboard/bytes và cập nhật state |
| Lưu kho chat UI | `src/app.js` (`Store`) | IndexedDB `english_ai_tutor_chat` |
| Format/sanitize | `src/app.js` | Format text, HTML/Markdown, media helpers |
| Render thẻ bài học | `src/pretty.js` | Hero/card/section/quiz/audio/image/keyboard actions |
| DOM khung bài học | `src/index.html` (`#vLesson`, `#screen`) | Nơi render kết quả |

**File set tối thiểu:** `src/app.js`, `src/pretty.js`, `src/index.html`; thêm `src/app.css` khi lỗi giao diện.

---

## 4. BẢN ĐỒ PYTHON — COMMANDS VÀ SYSTEM

### 4.1. `bot/commands/` — điểm vào người học

| File | Chức năng chính | Service/module liên quan thường cần đối chiếu |
|---|---|---|
| `bot/commands/home.py` | Start/home/menu; mở progress, exam, Live, webapp; điểm vào các lệnh chính | `bot/commands/common.py`, `bot/system/menu.py`, `bot/system/billing.py`, `src/app.js` |
| `bot/commands/common.py` | Helper chung cho commands, VIP text/markup, safe edit, require_vip | Bất kỳ command nào dùng helper chung |
| `bot/commands/lesson.py` | Tạo/gửi bài học theo level, xử lý lựa chọn và hoàn thành bài | `lesson_engine.py`, `teacher.py`, `lesson_factory.py`, `learner.py`, `language.py`, `lesson_audio.py` |
| `bot/commands/vocab.py` | Học từ vựng thường, tạo thẻ, audio/TTS và đánh dấu kết quả | `learner.py`, `ai.py`, `tts.py`, `language.py`, `review_coach.py` |
| `bot/commands/grammar.py` | Bài ngữ pháp, tạo câu hỏi, feedback, audio | `learner.py`, `ai.py`, `tts.py`, `teacher.py` |
| `bot/commands/listening.py` | Tạo bài nghe, TTS, phát audio, câu hỏi và chấm nghe | `learner.py`, `ai.py`, `tts.py`, `lesson_audio.py`, `config.py` |
| `bot/commands/speaking.py` | Challenge nói, ghi nhận phiên nói/turn, voice feedback, picture mode | `learner.py`, `voice_coach.py`, `live_audio.py`, `live_teacher.py`, `teacher_memory.py` |
| `bot/commands/writing.py` | Challenge viết, nhận bài nộp và lưu feedback/score | `learner.py`, `ai.py`, `teacher.py`, `error_taxonomy.py` |
| `bot/commands/quiz.py` | Quiz theo chủ đề/kỹ năng, tạo question batch và session | `learner.py`, `ai.py`, `language.py` |
| `bot/commands/roleplay.py` | Chọn nhóm địa điểm/tình huống, chạy roleplay | `situations.py`, `voice_coach.py`, `tts.py`, `config.py`, `teacher.py` |
| `bot/commands/review.py` | Ôn tập đến hạn, đánh giá Again/Hard/Good/Easy, nhắc ôn | `review_coach.py`, `srs.py`, `learner.py` |
| `bot/commands/chat.py` | Hội thoại tự do, session/chat memory, prompt/TTS | `learner.py`, `ai.py`, `teacher.py`, `teacher_memory.py`, `language.py` |
| `bot/commands/settings.py` | Hồ sơ, level, goal, sửa lỗi, language, teacher, audio, notification preferences | `learner.py`, `language.py`, `review_coach.py`, `menu.py` |
| `bot/commands/vocab6000.py` | Entry/menu và gửi danh sách từ 6000 từ hàng ngày/tuần, archive, scheduled push | `vocab6000.py`, `tts.py`, `config.py`, `app_runtime.py` |

### 4.2. `bot/system/` — dịch vụ nghiệp vụ

| File | Trách nhiệm / dữ liệu chính | Khi cần đọc |
|---|---|---|
| `ai.py` | Gemini text/JSON/audio/conversation; `build_payload` (kẹp token, thinkingConfig), `_attempt_loop` (429 nghỉ key/cặp, key sai, trần số lần thử, lùi model 404), dùng chung sync/async qua `plan_driver` | Mọi chức năng gọi Gemini qua Python |
| `model_registry.py` | Bộ chọn model Gemini tự động mọi loại (ListModels, xếp hạng, hồ sơ newest/lite, Search ≤ 1/ngày, cache SQLite `app_model_registry`, seeds `bot/models.json`) | Đổi/thêm model, lỗi model 404, chọn model theo tính năng |
| `plan_driver.py` | `drive_sync`/`drive_async` chạy "kế hoạch thử" dạng generator (một logic thử model/key cho cả đồng bộ và async) | Sửa vòng thử của `ai.py`/`tts.py` |
| `ai_usage.py` | Bảng đếm `app_ai_usage(day, feature, model, ok, fail)`, giữ 60 ngày, `summary()` | Thống kê sử dụng AI |
| `config.py` | Đọc env, key pool, Cloudflare credentials, model/config flags, local user config | Lỗi cấu hình, key rotation, model list, feature flag |
| `learner.py` | SQLite chính; schema/migrations; users/students, lesson history/progress, vocab/grammar, mistakes, chat, speaking/writing, quiz bank | Bất kỳ thay đổi dữ liệu học tập hoặc dashboard |
| `teacher.py` | Xây context/prompt gia sư, quyết định kỹ năng/độ khó, đánh giá năng lực và ưu tiên học | Chất lượng/logic phản hồi gia sư, thích ứng trình độ |
| `teacher_memory.py` | Schema và bộ nhớ dài hạn, event/session, summary, taxonomy kỹ năng/trình độ | Bộ nhớ giáo viên Live, lưu session hoặc thông tin học viên |
| `menu.py` | Menu và cấu trúc nút/luồng điều hướng kiểu bot | Thay đổi callback/menu trong commands |
| `language.py` | Ngôn ngữ hỗ trợ, text/prompt/feedback theo ngôn ngữ | Giải thích tiếng Việt/Anh, language preference |
| `middleware.py` | ChatContext middleware | Xử lý context/user ID cho command |
| `quota.py` | Context var chat ID cho quota/billing | Thay đổi quota/AI usage context |
| `billing.py` | VIP, plan, quota, orders/payment lifecycle | Billing/quota/VIP. Lưu ý runtime hiện có patch app-specific; đọc cả `app_runtime.py` |
| `review_coach.py` | Item đến hạn, reminder plan, record result, daily window | Nhắc ôn/đến hạn và tích hợp review |
| `learning_hub.py` (07/12/2026) | Learning Hub: schema `learning_*`, `record_activity` (event chung, chống trùng), adapter đọc các module, `get_review_queue` (Ôn tập tổng hợp), `build_daily_plan`/`get_daily_plan`/`update_task_status`/`sync_plan_progress` (Kế hoạch hôm nay), `get_overview`, `get_report`, `dashboard_summary` | Kế hoạch, ôn tập tổng hợp, hồ sơ năng lực, báo cáo tuần/tháng |
| `learning_hub_web.py` (07/12/2026) | Route `/api/learning/*` (không VIP), lời giải thích AI tùy chọn có fallback | API Learning Hub cho vỏ app + WebApp |
| `srs.py` | Hàm tính interval/next review | Đổi thuật toán ôn tập; đọc thêm nơi gọi/ghi lịch |
| `lesson_engine.py` | Chọn bài học daily/alternative và shared lesson | Chọn bài hôm nay, nội dung lesson |
| `lesson_factory.py` | Sinh bài định kỳ/cá nhân, scheduler, chống trùng, validate lesson, ghi audio/image assets (`LESSON_AUDIO_MODE=single` mặc định: `lesson_main.wav` + timeline chờ căn; `legacy`: hai file) | Tạo bài tự động, lịch nhắc, chất lượng bài, assets |
| `lesson_audio.py` | Script audio bài: v2 (hai file vi/en, giữ cho bài cũ) và v3 một file (`build_main_script`, `prepare_main_script`, `preflight_main_script`, `pending_timeline`; khớp `buildLessonAudioScript` của JS) | Audio trong bài học |
| `tts.py` | Gemini TTS discovery/order/synthesize/convert WAV/voice; `synthesize_once` (đúng 1 request, không retry/xoay — dùng cho audio bài kho) | Phát âm, giọng đọc, TTS model, audio output |
| `voice_coach.py` | Hướng dẫn và feedback cho speaking/roleplay | Prompt nói, phản hồi giọng nói |
| `live_audio.py` | Chuyển audio, PCM/WAV/OGG, xử lý voice một lượt | Ghi âm và gửi voice qua command |
| `live_model_registry.py` | Discovery và verify model Gemini Live | Model Live/khả năng model |
| `live_teacher.py` | Prompt và cấu hình giáo viên Live, tool declarations/policy, session setup, handle tool/end | Gặp giáo viên, Live teacher, tool call |
| `transcript_analysis.py` | Queue/phân tích transcript, validate, cập nhật lỗi và process loop | Phân tích phiên nói, lưu lỗi/đề xuất |
| `translator_history.py` | Lưu/lấy lịch sử phiên dịch và cặp ngôn ngữ | Lịch sử phiên dịch |
| `live_webapp.py` | Trang WebApp Live + API handlers cho teacher, translator, lesson AI, access/config | Hầu hết API WebApp không thuộc 6000 từ |
| `vip_lesson.py` | Job tạo bài AI, validate/reuse, save image/asset, list/delete/cleanup | Tạo bài AI, kho bài AI, trạng thái job/ảnh |
| `image.py` | Prompt/credential rotation/Cloudflare image generation | Tạo ảnh minh họa |
| `backup.py` | Backup SQLite, prune, startup/run loop | Sao lưu và phục hồi |
| `error_taxonomy.py` | Phân loại/chuẩn hóa lỗi ngôn ngữ | Tính năng phân tích lỗi, error insights |
| `situations.py` | Danh mục tình huống và địa điểm roleplay | Tình huống/địa điểm đóng vai |
| `vocab6000.py` | Dataset access, state/progress, SM-2, favorites, quota và settings 6000 từ | Học/ôn tập/tiến độ 6000 từ và API state |
| `vocab6000_ai.py` | AI enrichment, word forms, sentence validation, conversation chat | AI cho 6000 từ, ví dụ/đối thoại/chấm câu |
| `vocab6000_pron.py` | Phoneme/pronunciation metadata | Phát âm và phân tích âm vị 6000 từ |
| `vocab6000_smart.py` | Smart learning DB, FSRS, event/error intelligence, placement/palace/sentence logic | Các công cụ thông minh và tiến độ nâng cao 6000 từ |
| `vocab6000_web.py` | Static handler và API `/api/v6/*` cơ bản | API state/review/favorite/settings/quiz/skill/time/backup |
| `vocab6000_smart_web.py` | API `/api/v6/s/*` cho smart tools | AI chat, events, settings, errors, placement, analytics, palace, sentence, pronunciation |

### 4.3. `learner.py` — lưu ý database

`bot/system/learner.py` là một module lớn và là nguồn schema quan trọng. Nó chứa các bảng liên quan tới học viên, lesson, quiz, listening, speaking, writing, vocab, grammar, sessions, messages, mistakes và tiến độ. Khi sửa DB:

1. Đọc phần `init_db()` và các helper migration trong `learner.py`.
2. Đọc các hàm CRUD cụ thể đang dùng bảng đó.
3. Đọc module feature gọi các hàm này.
4. Đọc backup/export/import trong `backup.py` và `app_runtime.py` nếu có thay đổi dữ liệu persisted.
5. Kiểm tra dữ liệu cũ và migration trong test; không chỉ test DB mới.

Không tự suy luận toàn bộ schema từ tên hàm; đọc câu lệnh SQL thực tế và migration.

---

## 5. BẢN ĐỒ WEBAPP — TRANG, SCRIPT, API

### 5.1. Trang WebApp chính

| URL trong app | HTML source | JS/CSS liên quan | Backend/API chính |
|---|---|---|---|
| `/webapp/api-key` | `bot/webapp/api-key.html` | **Dự phòng từ 07/12/2026 (đợt 16)** – vỏ app và các trang trong app dùng bảng trượt `KeySheet` (`AppHost.openKeys`); trang này chỉ còn mở khi chạy ngoài app hoặc gõ thẳng đường dẫn. Trang nhập/quản lý key; phụ thuộc `src/inpage.js` sau build. `?back=` nhận khóa cũ (`taobai`, `hoc-homnay`, `vip`) hoặc đường dẫn `/webapp/…` (không có `..`/`api-key`) + `from=<tên trang>` → nút cuối "◀️ Quay lại <tên trang>" | `pyshims/app_runtime.py` (set_keys) và localStorage/Worker key flow |
| `/webapp/voice` | `bot/webapp/voice.html` | `bot/webapp/live_teacher.js`, `bot/webapp/live_translator.js`; `bot/webapp/app-theme-live.css` (build chèn) | `bot/system/live_webapp.py`, `live_teacher.py`, `teacher_memory.py`, `live_audio.py`, `transcript_analysis.py` |
| `/webapp/translator` | `bot/webapp/translator.html` | `bot/webapp/live_interpreter.js`; `bot/webapp/app-theme-live.css` (build chèn) | `live_webapp.py`, `translator_history.py` |
| `/webapp/vip` hoặc `/webapp/vip-content` | `bot/webapp/vip.html` | `live_teacher.js`, `live_translator.js`, `teacher_topics.js`, `teacher_grammar.js`, `teacher_room.js`, `teacher_room.css` | `live_webapp.py`, `live_teacher.py`, `teacher_memory.py`, `teacher.py`, `transcript_analysis.py` |
| `/webapp/hoc-homnay` | `bot/webapp/hoc_homnay.html` | `vip_lesson_core.js`, `lesson_view.js`, `lesson_view.css` | `live_webapp.py`, `vip_lesson.py`, `lesson_factory.py`, `image.py`, `ai.py` |
| `/webapp/taobai` | `bot/webapp/taobai.html` | `vip_lesson_core.js`, `lesson_view.js`, `lesson_view.css` | `live_webapp.py`, `vip_lesson.py`, `image.py`, `ai.py` |
| `/webapp/exam` | `bot/webapp/exam.html` | `learning_events.js`, `exam_core.js`, `exam_ielts.js`, `exam_sat.js`, `exam.js`, `exam.css` (Mục 5.4) | Gọi Gemini trực tiếp bằng key trên máy; `/api/vip/access` chỉ để đọc trình độ; `POST /api/learning/activity` khi hoàn thành bài |
| `/webapp/grammar` | `bot/webapp/grammar.html` | `teacher_grammar.js`, `learning_events.js`, `exam_core.js`, `grammar.js`, `exam.css`, `grammar.css` (Mục 5.5) | `POST /api/vip/teacher/progress` (skill `grammar`, giữ nguyên); `POST /api/learning/activity` + `/api/learning/state` (Learning Hub, không VIP); Gemini trực tiếp cho phần AI tùy chọn |
| `/webapp/speaking` | `bot/webapp/speaking.html` | `exam_core.js`, `practice_core.js`, `speaking.js`, `exam.css`, `practice.css`, `learning_events.js` (Mục 5.6) | `/api/practice/speaking/*`, `/api/practice/tts`, `/api/practice/overview` (`bot/system/practice_web.py`) |
| `/webapp/listening` | `bot/webapp/listening.html` | như trên + `listening.js` | `/api/practice/listening/*` |
| `/webapp/writing` | `bot/webapp/writing.html` | như trên + `writing.js` | `/api/practice/writing/*` |
| `/webapp/quiz` | `bot/webapp/quiz.html` | như trên + `quiz.js` | `/api/practice/quiz/*` |
| `/webapp/tu6000/` | `bot/webapp/vocab6000/index.html` | Module ES trong `bot/webapp/vocab6000/modules/` (vỏ: `app.js`), CSS `assets/css/app.css` + `skin.css`, token `src/tokens.css` | API: `vocab6000_web.py`, `vocab6000_smart_web.py`, các service vocab6000 |

**Thông báo chưa có API key trong WebApp (06/12/2026):** `keyBanner()` trong `src/inpage.js` (nạp ở mọi trang) chọn nội dung theo đường dẫn: `vip.html` (`teacher=1`/`mode=teacher` → Gặp giáo viên, còn lại → Luyện thi), `voice.html`, `translator.html` (gọn), `hoc_homnay.html` (gọn – Kho bài/Bài của tôi vẫn mở được), `taobai.html`, `vocab6000/index.html` (gọn, có nút ✕ ẩn trong phiên – `sessionStorage app_keyban_hide`). Đếm key qua `AppWebView.keys.count()` → `AppHost.keyCount()` (không trả key; ngoài app đọc localStorage). Chèn `section.app-keyban` đầu `body > main` (hoặc `body`), `MutationObserver` gắn lại nếu trang vẽ lại body (6000 từ). Nút "Nhập API key" chuyển khung tới `/webapp/api-key.html?back=<trang hiện tại>&from=<tên>`; có key trong lúc trang đang mở → banner đổi thành "Đã có API key · Tải lại trang". Trang `api-key.html` không có banner.

**Ghi chú:** route chết `/webapp/app-settings` (trỏ tới `app_settings.html` không tồn tại) đã bỏ khỏi `ROUTES` trong `src/app.js` (07/12/2026, đợt 16).

### 5.2. Trang Gặp giáo viên / Live / Luyện thi

- `bot/webapp/vip.html`: trang nhiều chế độ; kiểm tra query `teacher=1` hoặc `mode=teacher` để phân biệt tiêu đề/luồng. Có script giáo viên và các module phòng học/chủ đề.
- `bot/webapp/voice.html`: phòng hội thoại Live, dùng `live_teacher.js` và `live_translator.js`.
- `bot/webapp/live_teacher.js`: logic phía trình duyệt liên quan giáo viên Live, realtime/session UI.
- `bot/webapp/teacher_room.js` + `teacher_room.css`: giao diện phòng/room. Avatar cô Lily (07/12/2026): `avatarSvg(kind)`/`paintAvatars()` gắn ảnh vào mọi `[data-ava]`: `.tr-hero`, `.tr-bar`, `.tr-say-ava`, `.tr-mini-ava` → `lily_idle.webp` (chỉ chớp mắt); `#trHalo` (`data-ava="live"`, màn cuộc gọi) → `lily_idle.webp` khi giáo viên nghe, `lily_talk.webp` (chớp mắt + mấp máy) chồng lên khi `setSpeaking()` bật `.tr-halo.speaking`; bật giảm chuyển động → `lily_avatar.webp`. Ảnh sinh bằng `tools/make_icons.py`.
- `bot/webapp/teacher_topics.js`: danh sách/chủ đề/flow chọn bài/chủ đề giáo viên.
- `bot/webapp/teacher_grammar.js` (06/12/2026): `window.TEACHER_GRAMMAR = { levels, topics }` – 64 chủ điểm ngữ pháp A1 → C2 (id `g-<lv>-…`, trường `lv/i/vi/en/d/f/g/p/m`: trình độ, biểu tượng, tên Việt/Anh, mô tả, cấu trúc, mục tiêu, câu ví dụ [Anh, Việt], lỗi hay gặp [sai, đúng]). Nạp trước `teacher_room.js`.
- `bot/webapp/live_translator.js`: client xử lý Live translator/voice feature được nạp trong một số trang Live.

**Chọn trình độ khi nói chuyện (thêm 05/12/2026, mở rộng A1 → C2 ngày 06/12/2026):** cả "Hội thoại Live" và "Gặp giáo viên" có hàng nút `A1 · A2 · B1 · B2 · C1 · C2`; tiếng Việt trong lời giáo viên giảm dần theo cấp. **07/12/2026: bỏ "Tự động"** – mặc định luôn đang chọn trình độ hiện tại của người dùng (hồ sơ trên máy); chỉ khi người dùng chọn mức khác mới theo lựa chọn đó.

- Thang ngôn ngữ (≈ % lời giáo viên bằng tiếng Việt): A1 85 · A2 65 · B1 40 · B2 20 · C1 5 · C2 0. Hai nơi giữ số liệu và **phải khớp nhau**: `LIVE_VI_SHARE` (`bot/system/live_teacher.py`) và trường `vi` của `LiveLevel.LEVELS` (`bot/webapp/live_teacher.js`).
- Dữ liệu dùng chung: `window.LiveLevel` (cuối `bot/webapp/live_teacher.js`) – `get/set/user/setUser/chosen/source/hint/info/mix/LEVELS` (6 mức A1–C2, mỗi mức có `code,label,vi,name,short,hint`). Hai khóa localStorage: `english_coach_user_level` (`USER_KEY`, bản sao trình độ hồ sơ – ghi bởi `LiveLevel.setUser()` trong `vip.html` `access()`/tool `set_learning_level`, `voice.html` khi mở trang (đọc `/api/vip/access`) và `Prof.mirror()` trong `src/app.js`) và `english_coach_live_level` (`KEY`, lựa chọn riêng; chọn đúng trình độ của mình → xóa khóa này). `get()` = lựa chọn riêng ‖ trình độ người dùng ‖ `A1`, không bao giờ rỗng. Chỉ lưu trên máy, **không** đổi `students.level` trong SQLite.
- Giao diện: `voice.html` (`#lvlBox/#lvlSeg/#lvlBar/#lvlMix`, hàm `renderLevel()`; `#lvlHint` đã bỏ ở đợt 22, thay bằng hàng chọn giáo viên `.tch`); phòng giáo viên vẽ vào mọi `.tr-lvl` bằng `renderLevels()` + `mixHtml()` trong `teacher_room.js` (trang chính trong `#trLvlFold`, giá trị `#trLvlCur`; thẻ chủ đề `#trDetailIn`; sheet chủ đề tự nhập `#trCustom`); CSS `.tr-lvl*` (`.tr-lvl-seg` 6 cột đều, `.tr-lvl-bar`, `.tr-lvl-mix`, `.tr-lvl-src` – dòng "Theo trình độ hiện tại của bạn" / "Bạn đang chọn …") cuối `teacher_room.css`; `TeacherRoom.renderLevels()` công khai để `vip.html` vẽ lại sau khi đọc hồ sơ. Nút bị khóa khi đang gọi (đổi áp dụng từ buổi sau).
- Gửi đi: `LiveTeacherClient` nhận tùy chọn `liveLevel` (hàm/chuỗi) và gộp `live_level` vào `client_context` của `POST /api/vip/teacher/live/setup`. `voice.html` và `teacherStartLive()` trong `vip.html` đều truyền `liveLevel:()=>LiveLevel.get()`.
- Máy chủ: `live_teacher.chosen_live_level()` (nhận `LIVE_LEVELS` A1–C2) + `level_rule()` (`_LEVEL_LANGUAGE_RULES`, mỗi mức có tỉ lệ, việc gì nói tiếng Việt / tiếng Anh, độ dài câu và một lượt nói mẫu) tạo khối "LEVEL AND LANGUAGE" đặt **ở cuối** system instruction, chỉ cho kênh Live (`teacher_live`, `voice_live`). `build_live_setup()` trả `opening_text = opening_text(level)` – câu "[APP] SESSION START" kèm lời nhắc tỉ lệ (`LEVEL_OPENING`). Mức chọn cũng quyết định `vad_config()` (A1/A2 chờ im lặng 1200 ms). Không nhận được `live_level` (bản app cũ…): `build_live_setup()` điền `profile_live_level(snap)` = trình độ hồ sơ (mặc định A1) nên luôn có khối LEVEL AND LANGUAGE. `APP_LEVELS` (A1–C1, tool `set_learning_level`) không đổi. Kênh chữ `teacher_text` không dùng khối này.

**Học ngữ pháp với giáo viên (thêm 06/12/2026):** nút `#trOpenGrammar` (dưới hàng trình độ trên trang chính `vip.html?teacher=1`).

- `teacher_room.js`: `ensureGrammar()` tạo sheet `#trGrammar` (chèn trước `#trDetail` để thẻ chi tiết nổi trên), tab trình độ `#trGLv [data-glv]` (A1…C2 + "Gần đây"), tìm kiếm `#trGQ` (ưu tiên khớp nguyên cụm không dấu), lưới `#trGList [data-gid]`; `openGrammarDetail(id)` dùng chung `#trDetailIn` (cấu trúc `.tr-g-form`, lỗi hay gặp `.tr-g-mis`, câu ví dụ chạm để nghe, `.tr-lvl`) → `startCall(t)`. "Chủ đề khác" sau buổi ngữ pháp quay lại danh sách ngữ pháp. Mở thẳng: `?grammar=<id>` hoặc `?grammar=B1`. API: `TeacherRoom.openGrammar(lv)`, `TeacherRoom.openGrammarTopic(id)`.
- localStorage mới (chỉ thêm): `tr_gram_recent_v1` (8 chủ điểm gần đây), `tr_gram_lv_v1` (tab trình độ đang chọn).
- `payload(t)` với chủ điểm ngữ pháp gửi `conversation_topic = {id, title, title_vi, kind:'grammar', structure ("dòng 1 | dòng 2"), goals≤4, phrases≤6 (câu ví dụ), mistakes≤4 ("sai → đúng"), level A1…C2, category:'Grammar', custom:false}`; chủ đề trò chuyện giữ nguyên dạng cũ.
- Máy chủ: `live_teacher.topic_rule()` nhánh `kind == 'grammar'` → khối "GRAMMAR LESSON" 7 bước (khởi động → cách dùng + câu hỏi kiểm tra → cấu trúc khẳng định/phủ định/câu hỏi, phát âm, dấu hiệu → so sánh + lỗi người Việt kèm lý do → luyện có kiểm soát 6–10 câu từng câu → luyện tự do → tóm tắt), ngôn ngữ giảng theo khối LEVEL AND LANGUAGE nếu có, không thì theo trình độ chủ điểm. `GRAMMAR_LEVELS = APP_LEVELS + ('C2',)` chỉ dùng cho nhãn chủ điểm; `APP_LEVELS` không đổi. Mọi giá trị từ app vẫn cắt ngắn + trong ngoặc kép (`TOPIC_MAX_STRUCTURE = 360`, `TOPIC_MAX_MISTAKES = 4`).

**Thiết kế lại phòng giáo viên + Buổi học 1–1 (06/12/2026, đợt 3):**

- Trang chính `#trHome` (markup trong `vip.html`): thẻ `.tr-hero` (giữ `#trHello #teacherPhase #trStLevel #trStDue #trStMastered #trStCalls`) → `#trResume` (`.tr-resume`, chỉ hiện khi `teacherState.lesson` có) → **① Chọn cách học** `.tr-modes`: hàng `.tr-mode-row` gồm `#trOpenTopics` (**"Trò chuyện với giáo viên theo chủ đề"**, trước 06/12/2026 tên "Gọi giáo viên"; `#trCtaSub` = "Gọi bằng giọng nói · N chủ đề · M tình huống đóng vai") + `#trOpenGrammar`, **bên dưới** là `#teacherStart` (thẻ chính `.tr-mode.main`, Buổi học 1–1) → **② Củng cố & đánh giá** `.tr-list .tr-row`: `#teacherReview` (+ `#trDueBadge` số mục cần ôn), `#teacherReset`, `#trOpenLevel` → **③ Chủ đề gợi ý** `#trSuggest` (`#trSeeAll`) → **④ Tiến độ & cài đặt**: `details.t-fold` (`#teacherRoadmap #teacherPlan`) + `#trLvlFold` (hàng `.tr-lvl`, giá trị đang chọn `#trLvlCur`). Đã bỏ `.tr-call-cta`, `.tr-tiles/.tr-tile` và khối `details#teacherUpgradeBox` trùng lặp.
- "Chọn mức học": bảng trượt `#trLevelSheet` (trong `vip.html`, `teacher_room.js` chuyển ra `body` khi bind), bên trong `#teacherUpgradeBox` giữ nguyên `[data-teacher-level]` A2…C1 và `#teacherUpgrade` (logic `teacherUpgrade()` của `vip.html` không đổi). Esc / chạm nền để đóng.
- Màn Buổi học `#trLesson`: thanh `.tr-bar` dính trên cùng (`#trLsSub` chủ đề · kỹ năng, `#trLsStep` "Bước N"), `#trLsStats` (đúng x/y, điểm TB, số bài – chỉ trong phiên trang, không lưu). Trong `.t-stage`: `#teacherFeedback` (① nhận xét bài vừa làm: `.tr-fb` điểm `.tr-score`, `.tr-fb-you`, sai → đúng `.tr-fix`) → `#teacherLesson` (lời giáo viên `.tr-say`, khối Bài học `.tr-blk` với `.tr-focus` + ví dụ `.tr-phrase[data-lsay]` chạm để nghe bằng speechSynthesis) → `#trTaskBox` (`#trTask` nhiệm vụ + gợi ý theo `task_type`, `#teacherChoices`, `#teacherAnswer`, `.teacher-actions`) → `#teacherProgress`. Bài `task_type=choice` ẩn ô viết/nút gửi; `#teacherContinue` là nút phụ "Bỏ qua" khi chưa `finished`. Khi ở màn này `body.tr-in-lesson` ẩn tiêu đề trang + `#teacherNav`.
- **Thiết kế lại màn Buổi học 1–1 (07/12/2026 – đợt 21)** – sửa lỗi ảnh giáo viên phình 440 px đè lên bài học + làm lại toàn bộ giao diện. Gốc lỗi: `paintAvatars()` chèn `<img>` vào mọi `[data-ava]`, nhưng luật cỡ ảnh cũ chỉ áp cho con của `.tr-ava` nên `.tr-say-ava` / `.tr-mini-ava` (span trần) hiện ảnh nguyên cỡ. Nay `teacher_room.css` có luật chung `[data-ava]{overflow:hidden;border-radius:50%}` + `[data-ava] img{width:100%;height:100%;object-fit:cover}` và mọi chỗ vẽ ảnh dùng `<span class="… tr-ava" data-ava>` có kích thước cố định (bong bóng 40 px, hàng đang soạn 40 px, màn giới thiệu 56 px). **Không thêm `[data-ava]` mới mà không đặt width/height cho khung.**
  - Markup `vip.html`: `.tr-bar` chỉ còn ‹ · tiêu đề (`#trLsSub`) · `#trLsStep` (bỏ ảnh thứ hai vì vỏ app đã có ảnh ở tiêu đề); màn giới thiệu `.tr-intro` có ảnh `.tr-intro-ava`, chu trình dạng đường thời gian `.tr-cycle` và nút `#trIntroGo` "Bắt đầu buổi học" (click → `#teacherStart.click()`, xử lý trong `teacher_room.js` cạnh `lessonSay`); đáp án `renderTeacherChoices()` vẽ `<span class="tr-opt-k">A</span><span>nội dung</span>`; `teacherRenderNotes/teacherShowSummary` bọc trong `.tr-note`, thông báo lỗi/thiếu key trong `.tr-note.bad`, dòng phân tích `#teacherAnalysisLine.tr-analysis` (hết style nội tuyến).
  - `teacher_room.js`: `renderSessStats()` → 3 ô `.tr-lst` (Đúng x/y · Điểm TB · Đã làm; chỉ hiện sau bài đầu); `feedbackHtml()` → `.tr-fb` có đầu thẻ tô màu theo kết quả, vòng điểm `.tr-score[data-p]` (`paintRings()` đặt `--p` bằng CSSOM), câu trả lời của bạn, sai → đúng; `lessonHtml()` → bong bóng `.tr-say .tr-bubble` + thẻ `.tr-blk` (giải thích, `.tr-focus` trọng tâm, ví dụ `.tr-phrase` có nút loa `.tr-spk`); `taskHtml()` → thẻ nhiệm vụ có chip kiểu bài + gợi ý `.tr-task-hint`; số mục là `<i class="tr-n">1|2|3</i>` (1 nhận xét → 2 bài học → 3 nhiệm vụ, hoặc 1 bài học → 2 nhiệm vụ); `typingHtml()` (đang soạn có khung chờ `.tr-skel`, đang chấm không có); thẻ lỗi `.tr-err` có `.tr-err-ico` + `#trLsRetry`; `tidyProgress()` tách `#teacherProgress` thành từng dòng `.tr-pg`.
  - CSS (`teacher_room.css`, khối "Buổi học 1–1 (thiết kế lại … đợt 21)"): thẻ dùng `--tr-card/--tr-line/--sh-1` và `color-mix` theo token `--c-*` nên đúng cả chế độ Sáng/Tối, Lily/Leo; hàng nút trong `.tr-taskbox` là flex-wrap (Gửi 100 %, 🎙️ + Bỏ qua chia hàng; `#teacherContinue.primary` khi `finished`); `#trLesson{overflow-wrap:anywhere}` chống tràn ngang.
  - Giữ nguyên hợp đồng DOM/ID mà `vip.html` và test dùng (`#trLesson .tr-bar #trLsSub #trLsStep #trLsStats .t-stage #teacherFeedback #teacherLesson #trTaskBox #trTask #teacherChoices #teacherAnswer(Label) #teacherSubmit #teacherRecord #teacherStopRecord #teacherAudio #teacherContinue #teacherProgress #trLsRetry [data-lsay]`). Không đổi API, payload, localStorage hay SQLite.
  - Test: `tools/e2e_teacher_lesson.py` (32 kiểm tra; thêm: ảnh ≤ 64 px / khung 40 px, không đè bong bóng, không tràn ngang, nút bắt đầu ở màn giới thiệu, ô số liệu, vòng điểm, chữ A/B, đánh số mục, trạng thái đang soạn/đang chấm/lỗi). Lỗi 404 `/favicon.ico` của máy chủ thử là do môi trường test, không phải lỗi app.
- Hợp đồng vip.html ↔ teacher_room.js: `teacherRun()` vẫn gọi AI, lưu `teacherState` và đặt hiển thị nút như cũ, cuối khối `try` gọi `TeacherRoom.onLessonData(d, kind, evaluationInput)` (vẽ lại theo bố cục mới), trong `catch` gọi `TeacherRoom.onLessonError(kind, e)` (thẻ lỗi + nút Thử lại). `onLessonStep(kind)` hiện trạng thái "đang soạn bước" / "đang chấm bài" và xóa `#teacherProgress` đầu mỗi bước. `show()` đặt `#teacherFeedback` **trước** `#teacherLesson`. Không đổi API, payload, localStorage hay SQLite.

**Khi lỗi chỉ xuất hiện trong phòng giáo viên:** không chỉ đọc Python backend. Đọc HTML + script được include + API handler tương ứng + theme `bot/webapp/app-theme-*.css` + bridge nếu gọi API.

### 5.4. Trang Luyện thi IELTS & Digital SAT (07/12/2026)

Thay cho chế độ `?mode=exam` của `vip.html` (mã cũ trong `vip.html` còn nhưng không chạy tới – trang tự `location.replace('/webapp/exam.html')` khi không phải giáo viên).

- `exam_core.js` → `window.EX`: `EX.ai()` (xoay vòng ≤ 3 key × model `AppWebView.models.pick('text', profile)`, `validate` + `EX.invalid()` để thử lại khi AI trả sai cấu trúc), `EX.tts()`, `EX.ttsDialogue()` (2 người nói = 1 lần gọi `multiSpeakerVoiceConfig`, lỗi thì đọc từng lượt), `EX.speak()` (giọng máy, inpage.js nối với plugin TTS), `EX.recorder()`, `EX.sheet/confirm/toast/ring/spark/bar/loading/countdown`, `EX.onCleanup()/EX.cleanup()` (đổi màn → dừng mọi đồng hồ, audio, ghi âm), `EX.bandFromRaw()` (bảng quy đổi Band theo tỉ lệ /40), `EX.overallBand()`, `EX.sameAnswer()`.
- Lưu trữ (chỉ trên máy): localStorage `exam_history_v1` (≤120 bản ghi tóm tắt), `exam_active_v1` (bài đang làm dở – không chứa audio/ghi âm), `exam_ielts_cfg` (module, mục tiêu), `exam_sat_cfg`, `exam_recent_*` (chủ đề gần đây); IndexedDB `english_coach_exam` store `reviews` (bài để xem lại, giữ 30 bài, có trong `.eatbackup`). Lần đầu nhập một lần lịch sử cũ `english_coach_ielts_history_v2` / `english_coach_sat_history_v1` (cờ `exam_migrated_v1`).
- `exam_ielts.js` → `EX.ielts`: soạn đề (`genListeningPart`, `genReadingPart`, `genWriting`, `genSpeaking`), chuẩn hóa nhóm câu hỏi `normGroups` (dạng `gap|mcq|tfng|ynng|match|heading`, đánh số lại liên tục), phòng thi `renderObjective` (Listening: chế độ thi thật 20 giây đọc trước + phát một lần + 2 phút kiểm tra; Reading: tab Bài đọc/Câu hỏi, chia đôi màn ≥ 900px, tô sáng), `renderWriting` (biểu đồ SVG `I.chart`, đếm từ, tự lưu nháp), `renderSpeaking` (Part 1/3 hỏi từng câu, Part 2 1 phút chuẩn bị + 2 phút nói, nghe lại/làm lại, chấm nhiều đoạn audio), `reviewSection`, `summary`.
- `exam_sat.js` → `EX.sat`: soạn module theo 4 mảng mỗi section (gọi song song), module 2 thích ứng (≥ 60% Module 1 → nhánh khó), nạp sẵn Math Module 1 khi làm R&W Module 2, phòng thi kiểu Bluebook (`S.render`: mỗi màn một câu, 🔖 đánh dấu, ABC gạch bỏ, bảng câu hỏi, trang Kiểm tra bài làm, máy tính `S.calc`, bảng công thức), điểm ước tính `sectionScore`, luyện nhanh theo mảng (`sat_drill`), `S.review`.
- Learning Hub (07/12/2026): `EX.learning(A, rec)` trong `exam_core.js` – gọi ở cuối `finishExam()` (sau `EX.history.add` + `await EX.reviews.put`, sau cờ `A.finished`); mỗi phần có điểm = 1 event `exam:<id>:<phần>` (IELTS band /9; SAT R&W skill `reading`, Math skill `math`, thang 800; drill = số câu đúng/tổng). `exit()`/`finishSection()`/autosave không gửi.
- `exam.js`: định tuyến hash `#/`, `#/ielts`, `#/sat`, `#/test`, `#/review/<id>`, `#/history/<exam>`, `#/guide/<exam>`; `?exam=ielts|sat`; `ctxFor(A)` (exit/finishSection/finishExam – bỏ qua sự kiện của bài đã bỏ).
- Banner chưa có key: `src/inpage.js` `keyBanner()` có cấu hình `exam.html` và `grammar.html` (gọn, đóng được).

### 5.5. Trang Ngữ pháp A1 → C2 (07/12/2026)

- `grammar.js` dùng `window.TEACHER_GRAMMAR` (64 chủ điểm – cùng nguồn với Học ngữ pháp với giáo viên; đừng đổi `id`) và `window.EX`.
- Màn: `#/` lộ trình (vòng tiến độ, Học tiếp, Ôn tập đến hạn, Xác định trình độ, tìm kiếm không dấu, tab A1…C2), `#/t/<id>` bài học 7 bước (Khởi động 2 câu → Khi nào dùng → Cấu trúc → Ví dụ che nghĩa → Lỗi hay gặp + "Vì sao sai?" AI → Luyện tập xen kẽ [chọn câu đúng + sắp xếp câu] → Tổng kết), `#/review` ôn xen kẽ các chủ điểm đến hạn, `#/placement` 12 câu. Mở thẳng `?topic=<id>`, `?level=B1`.
- Tiến độ: localStorage `grammar_progress_v1` `{id:{m,step,next,last,n}}` (ôn lại sau 1-3-7-14-30-60 ngày), `grammar_cfg_v1` (trình độ gợi ý), `grammar_why_<id>` (giải thích AI đã tạo). Mỗi lần luyện gửi `POST /api/vip/teacher/progress` `{skill:'grammar', score, topic:'Grammar: …', source:'grammar_page'}` để Tiến độ của app ghi nhận.
- Learning Hub (07/12/2026): cuối `record()` → `LearningEvents.record` (event_id `grammar:<id>:<p.last>`, `grammar_review_complete` khi nhãn "Ôn tập", ngược lại `topic_practice_complete`), placement → `placement_complete`; `syncHub()` gửi ảnh chụp tiến độ (debounce 400 ms, cả lúc mở trang). localStorage `grammar_*` giữ nguyên là nguồn gốc.
- Luyện sâu (tùy chọn, tốn lượt AI): 8 câu AI soạn (`mcq|gap|error`), Tự đặt câu – AI sửa. "Học với giáo viên" → `/webapp/vip?teacher=1&grammar=<id>`. "Hỏi gia sư AI" → `parent.AppHost.openTile('menu:grammar')` (chat ngữ pháp cũ `bot/commands/grammar.py` giữ nguyên).

### 5.6. Bốn trang kỹ năng: Luyện nói / nghe / viết / Kiểm tra (07/12/2026 – đợt 24)

- **Khung chung `practice_core.js` (`window.PX`)**: `api(method,url,body)` (lỗi → `PX.err/msg` tiếng Việt), `screen(name,title,sub)` (đóng bảng trượt, dọn timer + `URL.createObjectURL`, ẩn nút ‹ ở `home`), `onBack(fn)` (một handler duy nhất cho `AppWebView.onBack`), `busy(title,steps,note)` (màn chờ có các bước; đặt `PX.busyOn` để chặn Back), `fail(e,retry,backLabel,back)`, `keyBanner/bindKeys`, `hero/crit/hist/steps/spk/diff/markErrors/usedWords`, `recorder({max,onTick,onLevel,onAuto})` (MediaRecorder + thanh mức), `player(host,src,opts)` (tua 5 giây, tốc độ 0,75/1/1,25), `say(text)` (≤3 từ: TTS máy; dài hơn: `/api/practice/tts` có cache + dự phòng), `b64ToUrl/freeUrl/revokeUrls`, `openPage(url)` (sang trang WebApp khác, Back quay lại).
- **`speaking.js`**: màn đầu (hero điểm, 2 kiểu `[data-mode=task|picture]`, lối Gặp giáo viên + Luyện nói IELTS & SAT, lịch sử) → đề (`/speaking/new`) → chuẩn bị đếm ngược → ghi âm (mục tiêu giây theo trình độ `SPEAK_PLAN`) → nghe lại bản ghi → `/speaking/evaluate` → nhận xét (điểm, CEFR, so lần trước, 5 tiêu chí, WPM, lỗi đánh dấu, bản sửa diff, bản tự nhiên, phát âm). `leave()` lo Back (hủy ghi / xác nhận bỏ bản ghi / về menu).
- **`listening.js`**: chọn A1–C2 → `/listening/new` → player + câu hỏi từng câu (`/listening/answer`, đáp án đúng chỉ trả về sau khi trả lời) → kết quả + transcript + từ vựng. **`writing.js`**: 5 dạng (`/writing/new`), yêu cầu tick được, đếm từ theo `WRITE_TARGET`, nháp tự lưu → `/writing/submit` (chấm lại bài đã chấm = lượt mới có `previous`; lỗi lưu vào `add_mistake`). **`quiz.js`**: 5/10/15 câu × 4 chủ đề (`/quiz/start`; đáp án có trong dữ liệu trả về nên người dùng kỹ thuật có thể xem — chấp nhận vì là tự luyện) → `/quiz/finish` (`add_session('quiz')`) + `LearningEvents` `quiz_submit`; "Làm lại câu sai" không tính điểm.
- **`bot/system/practice_web.py`**: route `GET /api/practice/overview`, `POST /api/practice/tts`, `/speaking/new|evaluate`, `/listening/new|answer`, `GET /listening/history`, `/writing/new|submit`, `/quiz/start|progress|finish`, `GET /library`, `POST /open`, `GET /review` (Kho bài – xem bullet đợt 24b bên dưới). Tái dùng `commands.speaking._new_challenge`, `commands.listening._generate`, `learner.*`, `ai.generate_json(_audio)`, `teacher_memory.record_voice_feedback`. Lỗi trả `{ok:false,error,message}` (400/404/409/422/502), thông báo tiếng Việt, không lộ chuỗi lỗi thô/khóa. Lưu ý: chấm nói yêu cầu thêm khóa `scores/highlights/next_focus` ngoài `_FEEDBACK_SCHEMA` — nếu model không trả, UI tự ẩn phần đó.
- **Hoàn thành trong Learning Hub**: vẫn dò từ bảng DB (speaking/listening/writing); deep link `tile:menu:speaking|listening|writing` đi qua `SKILL_PAGES`. Kho bài (`Store`) **không còn nhận mục mới** từ 4 kỹ năng này (trước đây mỗi lượt chat được lưu); lịch sử nằm trong màn đầu từng trang.
- **Kho bài của 4 trang (đợt 24b – lưu & mở lại bài AI đã tạo).** Nguồn dữ liệu (không thêm bảng DB mới): `speaking_challenges` + `speaking_turns`; `listening_lessons` (+ mp3 trong DB/đĩa) + `listening_attempts`; `writing_challenges` + `writing_attempts`; **bộ Kiểm tra lưu JSON** `DATA_DIR/practice_state/quiz_sets.json` (`_qs_*`, giữ `_MAX_SETS=24` bộ gần nhất, `base` = bộ gốc để gộp các lượt làm lại); **ảnh Mô tả hình ảnh lưu đĩa** `DATA_DIR/practice_images/speaking_<id>.bin` (`_image_load/_image_save`; mở lại dùng đúng ảnh đã vẽ, không vẽ lại). Mọi thứ nằm dưới `DATA_DIR` nên `src/worker.js` (IDBFS) tự giữ qua lần mở app sau.
  - **Mục hiển thị chung** (`_lib_speaking|listening|writing|quiz` → `{skill,id,review_id,kind,title,sub,level,state new|doing|done,score,unit '/10'|'%',tries,at,progress{i,n},draft_key}`). Quy ước id: speaking = `challenge_id`; listening/writing = id lượt mới nhất (`review_id` = lượt đã hoàn thành mới nhất); quiz = id bộ mới nhất trong nhóm `base`. Lượt "làm lại" chưa làm gì **không** làm mất trạng thái `done` + điểm cũ (`done_id`).
  - `POST /api/practice/open {skill,id,mode}`: `resume` (đang dở) hoặc `redo`; trả `resumed` (true = tiếp tục đúng chỗ). Nghe: tiếp tục **không** gọi `start_listening_attempt` trên lượt `active` (hàm này đặt `current_index` về 0); làm lại tạo lượt mới từ bài đã có (`_attempt_from_lesson`). Viết: tiếp tục lượt `started`; làm lại = `start_writing_attempt` cùng đề. Quiz: tiếp tục bộ `picks` đang dở; làm lại = `_qs_create` bộ mới cùng `base` + cùng câu hỏi.
  - `GET /api/practice/review`: nói (các lượt + bản sửa), nghe (từng câu + transcript + từ vựng), viết (bài + chỗ sửa + bài mẫu), quiz (câu chọn/đáp án/giải thích) — đều đọc từ DB/JSON, KHÔNG gọi AI. `POST /api/practice/quiz/progress` lưu đáp án đang chọn sau mỗi câu.
  - **Frontend**: `practice_core.js` thêm `PX.libLoad/libOpen/libReview/libMeta/libResume/libList/libBind` (thẻ "Tiếp tục bài đang làm" + danh sách + bảng chọn Tiếp tục/Làm lại/Xem lại); CSS `.px-lib/.px-lr/.px-resume/.px-lib-acts/.px-turn` trong `practice.css`. Mỗi trang có `openItem(it, mode)` + `review(it)` và màn xem lại riêng (không hỏi xác nhận khi Back: tự lưu + toast). Luyện viết: bản nháp theo từng đề trong `localStorage` (`px_writing_draft_v2`, khóa `draft_key`).
  - Test: `tools/test_practice_web.py` (165, có 4 mục "Kho bài"), `tools/e2e_practice.py` (74).

### 5.3. Phiên dịch

- Trang: `bot/webapp/translator.html`.
- Script: `bot/webapp/live_interpreter.js`.
- Backend: `bot/system/live_webapp.py` (translator config/history/page/script endpoints), `bot/system/translator_history.py`.
- Bridge: `src/inpage.js` và `src/worker.js` nếu request bị fail hoặc response/audio không về.
- Nếu chức năng dùng Live model, kiểm tra model setup và service/model registry liên quan; đừng nhầm `live_interpreter.js` với `live_translator.js`.

### 5.4. Bài học AI / Xưởng tạo bài

Hai giao diện tạo bài khác nhau nhưng dùng chung một số thành phần:

| Luồng | Frontend | Dịch vụ chính |
|---|---|---|
| Bài học AI (Học hôm nay / Bài của tôi / Tạo bài) | `hoc_homnay.html` | `vip_lesson_core.js`, `lesson_view.js/css` |
| Xưởng tạo bài từng bước | `taobai.html` | `vip_lesson_core.js`, `lesson_view.js/css` |
| Job, trạng thái, thư viện, ảnh, lưu bài | — | `bot/system/vip_lesson.py` |
| API endpoints và HTML serving | — | `bot/system/live_webapp.py` |
| Sinh prompt/lesson, lịch tạo lesson | — | `lesson_factory.py`, `ai.py`, `teacher.py`, có thể `image.py` |
| Tạo ảnh | Frontend gọi API | `image.py` + Cloudflare/native HTTP integration ở `app_runtime.py` |

**Tab "📚 Kho bài" của `hoc_homnay.html` (06/12/2026):** hiển thị **cả hai nguồn** – bài người học tự tạo (IndexedDB `english_coach_vip_audio` store `lessons`, nạp bằng `loadOwn()`/`refreshWarehouse()`, thẻ `ownTile()` `.tile.own[data-own]` có nhãn "✨ Bài bạn tạo", mới nhất đứng đầu, mở bằng `openMine()`) rồi tới bài dựng sẵn từ `/api/vip/lesson/library` (`libTile()`, `[data-lib]`). Chỉ gộp ở **giao diện**; hai nơi lưu vẫn tách riêng, không ghi bài người học vào `shared_lessons`. Tạo xong: nút "📚 Xem trong Kho bài", "‹ Danh sách bài" từ bài vừa tạo quay về Kho bài. Bài tạo ở Xưởng tạo bài (cùng store) cũng hiện ở đây. Xóa vẫn chỉ ở tab "Bài của tôi".

**Không gộp hai kho bài hoặc hai luồng lưu chỉ vì nhãn giao diện tương tự.** Khi sửa, truy vết endpoint và hàm save/load thực tế để biết bài đang lưu ở đâu.

### 5.5. WebApp API route groups

API routes được đăng ký bởi `live_webapp.add_routes(app)`, sau đó `app_runtime._build_routes()` thu thập các route `/api/*` để dispatch trong Pyodide.

**VIP / giáo viên / lesson / translator (`bot/system/live_webapp.py`):**

- Translator: `/api/vip/translator/config`, `/api/vip/translator/history` (GET/POST).
- VIP access/context: `/api/vip/access`, `/api/vip/learning/context`.
- Teacher live: `/api/vip/teacher/live`, `/api/vip/teacher/progress`, `/api/vip/teacher/tool`, `/api/vip/teacher/live/setup`, `/api/vip/teacher/live/end`, `/api/vip/teacher/session/analysis`, `/api/vip/teacher/instruction`.
- Lesson library: `/api/vip/lesson/library`, `/api/vip/lesson/library/{lesson_id}`, `/api/vip/lesson/library/{lesson_id}/asset/{asset}`; `POST /api/lesson/{lesson_id}/timeline` (WebApp lưu timeline đã căn cho bài kho một file, chỉ khi bài có `audio_main_path`).
- AI lesson job: `/api/vip/lesson/context`, `/api/vip/lesson/submit`, `/api/vip/lesson/status`, `/api/vip/lesson/stage`, `/api/vip/lesson/image` (POST/GET), `/api/vip/lesson/result`, `/api/vip/lesson/jobs`, `/api/vip/lesson/config`, `/api/vip/lesson/delete`.

**Learning Hub (`bot/system/learning_hub_web.py`, 07/12/2026, không VIP):** `POST /api/learning/activity`, `POST /api/learning/state`, `GET /api/learning/overview`, `GET /api/learning/review`, `GET /api/learning/report?days=7|30`, `GET|POST /api/learning/plan` (`{action: ensure|rebuild, daily_minutes}`), `POST /api/learning/plan/task`, `POST /api/learning/plan/explain`, `GET|POST /api/learning/settings`.

**Trang kỹ năng (`bot/system/practice_web.py`, 07/12/2026 – đợt 24, không VIP):** `GET /api/practice/overview[?skill=]`, `POST /api/practice/tts`, `POST /api/practice/speaking/new|evaluate`, `POST /api/practice/listening/new|answer`, `GET /api/practice/listening/history`, `POST /api/practice/writing/new|submit`, `POST /api/practice/quiz/start|progress|finish`, `GET /api/practice/library`, `POST /api/practice/open`, `GET /api/practice/review` (đợt 24b – Kho bài; chi tiết mục 5.6).

**6000 từ cơ bản (`bot/system/vocab6000_web.py`):**

- `/api/v6/state` (GET), `/api/v6/review` (POST), `/api/v6/favorite` (POST), `/api/v6/settings` (GET/POST), `/api/v6/quiz` (POST), `/api/v6/skill` (POST), `/api/v6/time` (POST), `/api/v6/word/{word_id}/enrich` (GET), `/api/v6/word/{word_id}/cached` (GET), `/api/v6/backup` (GET/POST).
- Không còn route tĩnh `/webapp/tu6000*` trong Python (đã xóa 05/12/2026; `app_runtime._build_routes()` vốn chỉ lấy `/api/*`). Trang 6000 từ là file tĩnh `www/webapp/vocab6000/index.html` do `src/app.js` ROUTES và `tools/build.py` ROUTE_MAP ánh xạ. `_NO_CACHE`, `_err`, `_user` vẫn giữ vì `vocab6000_smart_web.py` import.

**6000 từ smart (`bot/system/vocab6000_smart_web.py`):**

- `/api/v6/s/state`, `/api/v6/s/events`, `/api/v6/s/settings`, `/api/v6/s/errors`, `/api/v6/s/placement`, `/api/v6/s/weekly`, `/api/v6/s/analytics`, `/api/v6/s/palace`, `/api/v6/s/sentence`, `/api/v6/s/elaborate/{word_id}`, `/api/v6/s/chat/start`, `/api/v6/s/chat/turn`, `/api/v6/s/chat/end`, `/api/v6/s/chat/history`, `/api/v6/s/pron`.

Khi sửa API: đọc cả frontend gọi API, file handler đăng ký route, module service được gọi và `src/inpage.js`/`pyshims/app_runtime.py` nếu lỗi nằm trên đường truyền.

---

## 6. BẢN ĐỒ 6000 TỪ — MINDMAP / HỌC TỪ / SMART LEARNING

### 6.1. Một nguồn duy nhất (không còn override)

Từ 05/12/2026 trang 6000 từ chỉ có **một lớp source**: `bot/webapp/vocab6000/`. Thư mục `src/webapp_overrides/` đã bị xóa; các file trước đây nằm trong đó được chuyển hẳn về đúng đường dẫn:

- `bot/webapp/vocab6000/index.html` — entry (nạp `../../tokens.css`, `assets/css/app.css`, `assets/css/skin.css`, rồi `modules/app.js`).
- `bot/webapp/vocab6000/modules/app.js` — vỏ app (thay bản gốc cũ không còn được dùng).
- `bot/webapp/vocab6000/modules/home.js`, `modules/learn.js` — Trang Hôm nay và luồng học từng từ.
- `bot/webapp/vocab6000/assets/css/skin.css` — lớp giao diện phủ trên `app.css`, dùng token của `src/tokens.css`.
- `bot/webapp/app-theme-live.css` (vip, voice, translator – theo chế độ Sáng/Tối của app, thay `app-theme-dark.css` từ 07/12/2026 đợt 17), `bot/webapp/app-theme-light.css` (taobai, hoc_homnay, api-key; dùng biến tokens nên cũng theo chế độ tối) — build chèn link vào trang THEMED. `bot/webapp/app-ui.css` — lớp giao diện chung build chèn vào MỌI trang (phông chữ, bỏ tiêu đề trùng, hộp thoại = bảng trượt).

`tools/build.py` copy `bot/webapp/` → `www/webapp/`, patch URL/inpage.js, chèn token/theme; **không còn bước chép đè**. Sửa file trong `bot/webapp/` là thay đổi đi thẳng vào APK sau khi build lại.

### 6.2. Router/UI hiện hành (thiết kế lại 05/12/2026)

`modules/app.js` điều hướng theo hash (`#/dashboard`, `#/topics`, `#/mindmap`, `#/more`, `#/analytics`, `#/settings` và các trang con/công cụ). Các phần chính:

- `ICON` + `ico(name)`: bộ icon SVG nét mảnh dùng cho thanh trên và thanh tab (back, search, theme, home, book, map, grid, chart).
- `TABS`: Hôm nay · Chủ đề · Mindmap · Luyện tập · Tiến độ.
- `MORE` + `renderMore()`: trang **Luyện tập** dạng lưới ô (bàn cờ). `MORE` là mảng nhóm `[tên nhóm, ghi chú, màu nhấn var(--k-*), [[icon, tên, mô tả, href]]]`, 6 nhóm: Luyện hằng ngày, Ghi nhớ, Nghe & Phát âm, Vận dụng, Kiểm tra & Đánh giá, Cá nhân. Render `section.pgroup` > `.pgroup-head` + `.pgrid` > `a.ptile`. Thêm/bớt công cụ: sửa mảng `MORE`, route tương ứng trong `route()`.
- `renderSettings()`: **Cài đặt** chia nhóm thẻ với helper `seg()` (nút chọn phân đoạn), `setRow()` (dòng icon + tiêu đề + gợi ý + điều khiển; tùy chọn `stack`/`danger`), `setGroup()`, `pushRow()` (công tắc nhắc học + giờ). Nhóm: Hiển thị & giọng đọc; Mục tiêu học; Ôn tập thông minh; Dữ liệu & sao lưu; mục Giấy phép thu gọn. Vẫn gọi đúng API store cũ (`setPref`, `setSettings`, `setSmart`, `exportBackup`, `importBackup`, `resetLocal`, `setConsent`).
- `tidyIntro()`: chạy sau mỗi lần render; thẻ `.card` đầu trang có `h2` chữ thường được gắn class `intro`, `h2` thành `eyebrow`, bỏ emoji đầu — làm đầu trang các công cụ con gọn, đồng nhất mà không sửa từng module.
- Tiến độ (`analytics`): chèn 3 ô điều hướng (Báo cáo tuần, Bản đồ, Chỉ số) trước `renderAnalytics`.

`skin.css` gồm **Phần 1** – lớp dùng chung cho mọi trang con (card/intro/eyebrow, btn, chip, tabs dạng phân đoạn, select, item, stat, bar, opt, details.more, toast, modal) và **Phần 2** – màn riêng (tiles, hero, minis, wordrow, topicrow, learn, `pgroup/pgrid/ptile`, `set-group/set-row/set-ic/set-ctl/set-btns/set-note`, `.seg`, `.switch`, whero, mindmap) + media ≤520px. Tên class `.stack` đã có nghĩa khác trong `app.css` — dòng cài đặt xếp dọc dùng `.set-row.stacked`.

File chính:

- `bot/webapp/vocab6000/index.html`: entry.
- `bot/webapp/vocab6000/modules/app.js`: vỏ app hiện hành.
- `bot/webapp/vocab6000/modules/home.js`: Trang Hôm nay.
- `bot/webapp/vocab6000/modules/learn.js`: luồng học từng từ, grade Again/Hard/Good/Easy.
- `bot/webapp/vocab6000/modules/*`: module chức năng.
- `bot/webapp/vocab6000/assets/css/app.css`: style gốc.
- `bot/webapp/vocab6000/assets/css/skin.css`: lớp giao diện mới.
- `bot/webapp/app-theme-light.css`, `app-theme-live.css`, `app-ui.css`: style phủ cho nhóm WebApp khác của app (theo chế độ Sáng/Tối của app, đợt 17).

### 6.3. Bản đồ module 6000 từ

| Module | Vai trò theo code/import/cách sử dụng | Khi cần mở |
|---|---|---|
| `modules/app.js` (vỏ app) | Router, shell, tabs/nav, điều hướng, mount các màn | Sửa điều hướng/tab/layout gốc |
| `modules/home.js` | Dashboard hôm nay, tiến độ nhanh, từ và topic gợi ý | Sửa Trang Hôm nay |
| `modules/learn.js` | Học từ mới/ôn tập theo phiên, phát âm, chấm nhớ | Sửa màn học từng từ |
| `modules/vocabulary.js` | Nạp index/topic/word và tra cứu từ | Sửa lookup/dataset contract |
| `modules/storage.js` | Local/API state, record/review/favorite/settings/persistence | Sửa lưu tiến độ, đồng bộ, backup hoặc cache |
| `modules/engine.js` | Logic lập phiên/engine chọn từ hoặc state học | Sửa thứ tự/chọn từ/plan; đọc call sites |
| `modules/statistics.js` | Counts, streak, topic stats, daily progress/queues | Sửa dashboard/analytics/quota học |
| `modules/spaced-repetition.js` | Status/mastery/grade labels và lịch ôn phía frontend | Sửa Again/Hard/Good/Easy, hiển thị trạng thái ôn |
| `modules/pronunciation.js` | Phát audio/pronunciation frontend | Sửa phát âm trong 6000 từ |
| `modules/audio.js` | Audio utilities | Sửa xử lý/điều khiển audio |
| `modules/search.js` | Search UI và results | Sửa tìm từ/toàn cục |
| `modules/mindmap.js` | Render/interaction Mindmap | Sửa sơ đồ tư duy/zoom/pan/layout |
| `modules/flashcards.js` | Flashcards và daily review card pools | Sửa thẻ từ/ôn tập |
| `modules/quiz.js` | Quiz/testing UI | Sửa quiz |
| `modules/listening.js` | Listening lab | Sửa bài nghe 6000 từ |
| `modules/speaking.js` | Speaking lab | Sửa luyện nói 6000 từ |
| `modules/conversation.js` | Communication practice | Sửa thực hành giao tiếp/đối thoại |
| `modules/dashboard.js` | `renderAnalytics`, `renderFavorites` (đã bỏ `renderDashboard` không dùng) | Sửa Tiến độ/Yêu thích; Trang Hôm nay nằm ở `home.js` |
| `modules/enrich.js` | Gọi/đọc dữ liệu enrichment cho từ | Sửa ví dụ/cụm bổ sung/AI enrichment |
| `modules/recall.js` | Active recall | Sửa tự nhớ lại |
| `modules/reverse.js` | Reverse mindmap | Sửa bản đồ ngược |
| `modules/semantic.js` | Semantic network | Sửa mạng ngữ nghĩa |
| `modules/palace.js` | Memory palace | Sửa cung điện trí nhớ |
| `modules/knowledge.js` | My Knowledge Map | Sửa bản đồ kiến thức cá nhân |
| `modules/contrast.js` | Contrast learning | Sửa học phân biệt/cặp dễ nhầm |
| `modules/errors.js` | Error intelligence UI | Sửa hệ thống lỗi |
| `modules/examples.js` | User's own examples | Sửa ví dụ do người học tạo |
| `modules/pronlab.js` | Pronunciation lab | Sửa phòng lab phát âm |
| `modules/plisten.js` | Progressive listening | Sửa nghe tăng dần |
| `modules/chat.js` | AI conversation UI | Sửa hội thoại AI 6000 từ |
| `modules/placement.js` | Placement test | Sửa kiểm tra đầu vào |
| `modules/session.js` | Today's session và weekly review UI | Sửa buổi học và tổng kết tuần |
| `modules/smartdash.js` | `renderInsights`, `renderChallenge` (đã bỏ `smartDashboard` không dùng) | Sửa Chỉ số thông minh/Thử thách |
| `modules/wordsmart.js` | Smart word card | Sửa thẻ từ thông minh |
| `modules/util.js` | DOM/render/helper functions dùng chung | Sửa UI helper dùng chung |
| `modules/errors.js` | Error handling/UI for learning data | Lỗi trong công cụ học thông minh |

> Bảng trên là bản đồ điều hướng theo module, không phải phân tích từng hàm. Trước khi sửa, xem import/export và API call thực tế trong module tương ứng.

### 6.4. Dữ liệu 6000 từ

`bot/webapp/vocab6000/data/` chứa JSON data, không phải source logic. Từ 05/12/2026 (GĐ4) dữ liệu này **không** còn nằm trong `bot.zip`: build chỉ chép sang `www/webapp/vocab6000/data/`; trong app, `vocab6000._json` được thay bằng `_v6_reader` (file local nếu có, không thì `pyodide.http.open_url(<www>/webapp/vocab6000/data/<tên>)`, cache theo tên). Các nhóm chính:

- `index.json`: chỉ mục/lookup tổng.
- `topics.json`: cấu trúc chủ đề.
- `plan.json`: kế hoạch học.
- `vocabulary/topic-01.json` … `topic-30.json`: dữ liệu từ theo topic.
- `dialogues/topic-01.json` … `topic-30.json`: dữ liệu hội thoại.
- `expressions/topic-01.json` … `topic-30.json`: cụm/tổ hợp diễn đạt.
- `quizzes/topic-01.json` … `topic-30.json`: câu hỏi/quiz theo topic.
- `smart/contrast.json`, `pron.json`, `relations.json`, `visuals.json`, `smart_report.json`: dữ liệu hỗ trợ smart/phoneme/semantic/visual.
- `build_report.json`, `packs_report.json`: báo cáo build/dataset.

Khi sửa nội dung từ hoặc dữ liệu: yêu cầu các JSON topic cụ thể liên quan và `index.json`/`topics.json` khi cần; không cần upload toàn bộ 120 file data. Khi sửa engine, ưu tiên module JS/Python/API, không yêu cầu data hàng loạt.

---

## 7. BẢN ĐỒ CHỌN FILE THEO CHỨC NĂNG — DÙNG ĐỂ YÊU CẦU UPLOAD

> Đây là phần quan trọng nhất khi dùng trong chat không có quyền truy cập repo. Cột “Bắt buộc” là nhóm nhỏ nhất để bắt đầu đối chiếu. Chỉ yêu cầu nhóm “Mở rộng” sau khi đọc nhóm bắt buộc và chứng minh dependency liên quan.

### 7.1. App khởi động / màn trắng / loading / Pyodide không ready

**Bắt buộc:**
- `src/app.js`
- `src/worker.js`
- `pyshims/app_runtime.py`
- `tools/build.py`
- `capacitor.config.json`

**Mở rộng nếu log chỉ ra:** `vendor/pyodide/pyodide-lock.json`, `.github/workflows/android.yml`, `android/app/build.gradle`, `android/app/src/main/AndroidManifest.xml`.

### 7.2. Điều hướng, tab, Back Android, mở WebApp hoặc iframe

**Bắt buộc:**
- `src/index.html`
- `src/app.js`
- `src/inpage.js`
- `tools/build.py`

**Mở rộng:** `src/worker.js`, `pyshims/app_runtime.py`, trang HTML cụ thể trong `bot/webapp/`, `android/app/src/main/AndroidManifest.xml` nếu Back/lifecycle native.

### 7.3. Trang chủ / Học tập / Gia sư AI / Tiến độ / Cá nhân

**Bắt buộc:**
- `src/index.html`
- `src/app.js`
- `src/app.css`
- `src/tokens.css`

**Mở rộng theo dữ liệu:** `pyshims/app_runtime.py` (dashboard/insights/notification_plan), `bot/system/learner.py`, các command/service liên quan.

### 7.4. Kho bài đã học / lịch sử bài học / tìm kiếm / bộ lọc ngày

**Bắt buộc:**
- `src/app.js` (Store + Library)
- `src/index.html`
- `src/app.css`

**Mở rộng:** `src/pretty.js` (mở lại/render), `bot/system/learner.py` (nếu dữ liệu gốc), `tools/e2e.py` (test).

### 7.5. Màn học, tin nhắn gia sư, nút bấm, câu trả lời không hiển thị đúng

**Bắt buộc:**
- `src/app.js`
- `src/pretty.js`
- `src/index.html`

**Mở rộng:** `bot/commands/<module>.py`, `pyshims/app_runtime.py` (Transport), CSS nếu lỗi style.

### 7.6. Sửa một kỹ năng học dạng chat

Chọn đúng nhóm theo yêu cầu:

| Feature | Bắt buộc | Mở rộng khi cần |
|---|---|---|
| Bài học theo trình độ / Bài hôm nay | `bot/commands/lesson.py`, `bot/system/lesson_engine.py`, `bot/system/learner.py` | `teacher.py`, `language.py`, `lesson_factory.py`, `src/pretty.js`, `src/app.js` |
| Từ vựng thường | `bot/commands/vocab.py`, `bot/system/learner.py` | `ai.py`, `tts.py`, `review_coach.py`, `src/pretty.js` |
| Ngữ pháp | `bot/commands/grammar.py`, `bot/system/learner.py` | `ai.py`, `teacher.py`, `tts.py` |
| Luyện nghe (**đợt 24: trang riêng**) | `bot/webapp/listening.js`, `bot/system/practice_web.py`, `bot/webapp/practice_core.js` | `bot/commands/listening.py` (`_generate`), `learner.py`, `tts.py`, `src/app.js` (`SKILL_PAGES`) |
| Luyện nói (**đợt 24: trang riêng** `speaking.js` + `practice_web.py`; handler chat cũ giữ lại) | `bot/webapp/speaking.js`, `bot/system/practice_web.py`, `bot/commands/speaking.py`, `bot/system/learner.py` | `voice_coach.py`, `live_audio.py`, `live_teacher.py`, `teacher_memory.py`, `transcript_analysis.py` |
| Luyện viết (**đợt 24: trang riêng** `writing.js`) | `bot/webapp/writing.js`, `bot/system/practice_web.py`, `bot/commands/writing.py`, `bot/system/learner.py` | `ai.py`, `teacher.py`, `error_taxonomy.py` |
| Quiz/kiểm tra (**đợt 24: trang riêng** `quiz.js`) | `bot/webapp/quiz.js`, `bot/system/practice_web.py`, `bot/commands/quiz.py`, `bot/system/learner.py` | `ai.py`, `language.py` |
| Đóng vai (**đợt 24: không còn ô riêng**, nằm trong Gặp giáo viên → tab Tình huống; `menu:roleplay` → `SKILL_PAGES`) | `bot/commands/roleplay.py`, `bot/system/situations.py` | `voice_coach.py`, `tts.py`, `ai.py`, `teacher.py` |
| Chat tự do (**đợt 24: không còn ô riêng**; `menu:chat` → Gặp giáo viên tab Chat) | `bot/commands/chat.py`, `bot/system/learner.py` | `ai.py`, `teacher.py`, `teacher_memory.py`, `language.py` |
| Ôn tập nhắc lại | `bot/commands/review.py`, `bot/system/review_coach.py`, `bot/system/srs.py` | `learner.py`, `app_runtime.py`, `worker.js` |
| Hồ sơ/cài đặt học | `bot/commands/settings.py`, `bot/system/learner.py`, `bot/system/language.py` | `bot/system/menu.py`, `src/app.js` |

### 7.7. Gemini API key, model text, model rotation, lỗi quota/API

**Bắt buộc:**
- `bot/system/ai.py`
- `bot/system/model_registry.py` + `bot/models.json` (chọn model mọi loại, hồ sơ newest/lite, seeds, deprecated/legacy_until)
- `bot/system/config.py`
- `pyshims/app_runtime.py` (set_keys, tune model, patch, `models_*`, bản AI async)
- `src/app.js` (quản lý key/đẩy key xuống Worker, `Models`, `AppHost.models`, nút "Kiểm tra key" `checkGeminiKey`, bảng lỗi `friendlyGeminiError`)
- `src/worker.js` (message `keys`, call `models*`)

**Mở rộng:** `bot/system/plan_driver.py`, `bot/system/ai_usage.py`, `bot/env.example`, `tools/build.py` (scrub env, build bot.zip), `tools/test_models.py`, `tools/test_model_registry.py`, `tools/test_quota.py`, trang `bot/webapp/api-key.html` (`?back=`/`from=`), `src/inpage.js` (`AppWebView.models`, `AppWebView.keys`, `keyBanner()`, `friendlyError`).

### 7.8. TTS / phát âm / giọng đọc không đúng / audio bị lỗi

**Bắt buộc cho TTS backend:**
- `bot/system/tts.py`
- `bot/system/config.py`
- `bot/commands/<feature>.py` hoặc service gọi TTS cụ thể

**Nếu frontend/voice message:**
- `src/app.js`
- `src/worker.js`
- `pyshims/app_runtime.py`

**Nếu 6000 từ:**
- `bot/webapp/vocab6000/modules/pronunciation.js`
- `bot/webapp/vocab6000/modules/audio.js`
- `bot/webapp/vocab6000/modules/learn.js` (nếu phát âm ở luồng học)
- API/Pron service 6000 từ nếu audio được tạo qua backend

**Nếu Live teacher/translator:** đọc thêm page/script tương ứng trong Mục 5; không gộp TTS thường với Live audio.

### 7.9. Ghi âm / speech recognition / gửi voice message / một lượt Gemini Live

**Bắt buộc:**
- `src/app.js` (Recorder, sendVoice)
- `src/worker.js` (liveOneShot nếu dùng)
- `pyshims/app_runtime.py` (audio conversion/handle update)
- `bot/commands/speaking.py` hoặc `listening.py` tùy luồng
- `bot/system/live_audio.py`

**Mở rộng:** `bot/system/voice_coach.py`, `bot/system/ai.py`, Android permission manifest và plugin config khi lỗi quyền/native.

### 7.10. Giáo viên AI Live / cô Lily / công cụ trong buổi học / memory

**Bắt buộc:**
- `bot/webapp/vip.html` hoặc `bot/webapp/voice.html` (đúng trang)
- `bot/webapp/live_teacher.js`
- `bot/system/live_webapp.py`
- `bot/system/live_teacher.py`
- `bot/system/teacher_memory.py`

**Mở rộng:** `bot/webapp/teacher_room.js`, `teacher_room.css`, `teacher_topics.js`, `teacher_grammar.js`, `bot/system/teacher.py`, `transcript_analysis.py`, `live_model_registry.py`, `src/inpage.js`, `pyshims/app_runtime.py`.

**Nếu yêu cầu liên quan trình độ / tỉ lệ tiếng Việt–tiếng Anh của giáo viên Live:** `bot/system/live_teacher.py` (`LIVE_LEVELS`, `LIVE_VI_SHARE`, `_LEVEL_LANGUAGE_RULES`, `LEVEL_OPENING`, `opening_text`, `level_rule`, `build_system_instruction`, `build_live_setup`), `bot/webapp/live_teacher.js` (`LiveLevel`, tùy chọn `liveLevel`), `bot/webapp/teacher_room.js` (`renderLevels`, `mixHtml`), `bot/webapp/voice.html`, `bot/system/prompts/live_teacher_master.txt` (mục 4 "Language selection").

**Nếu yêu cầu liên quan giao diện phòng giáo viên / Buổi học 1–1 (chữ):** `bot/webapp/vip.html` (markup `#panel-teacher`, `teacherRun`, `teacherStart`, `teacherUpgrade`, `renderTeacherChoices`), `bot/webapp/teacher_room.js` (`renderHome`, `onContext`, `onLessonStep`, `onLessonData`, `renderLesson`, `onLessonError`, `resumeLesson`), `bot/webapp/teacher_room.css` (`.tr-mode*`, `.tr-row`, `.tr-fb`, `.tr-blk`, `.tr-taskbox`); test `tools/e2e_teacher_lesson.py`.

**Nếu yêu cầu liên quan "Học ngữ pháp với giáo viên" (A1–C2):** `bot/webapp/teacher_grammar.js` (dữ liệu chủ điểm), `bot/webapp/teacher_room.js` (`ensureGrammar`, `renderGrammar`, `openGrammarDetail`, `payload`), `bot/webapp/teacher_room.css` (`.tr-mode.gram`, `.tr-g-*`), `bot/webapp/vip.html` (`#trOpenGrammar`, thẻ script), `bot/system/live_teacher.py` (`topic_rule`, `GRAMMAR_LEVELS`); test `tools/test_teacher_grammar.py`, `tools/e2e_teacher_grammar.py`, mục cuối `tools/test_pyodide.mjs`.

### 7.11. Hội thoại Live / voice room / xử lý âm thanh realtime

**Bắt buộc:**
- `bot/webapp/voice.html`
- `bot/webapp/live_teacher.js`
- `bot/system/live_webapp.py`
- `bot/system/live_teacher.py`

**Mở rộng:** `live_audio.py`, `live_model_registry.py`, `teacher_memory.py`, `transcript_analysis.py`, `src/inpage.js`, `src/worker.js`. Chọn trình độ: xem ghi chú cuối Mục 7.10.

### 7.12. Phiên dịch Live

**Bắt buộc:**
- `bot/webapp/translator.html`
- `bot/webapp/live_interpreter.js`
- `bot/system/live_webapp.py`
- `bot/system/translator_history.py`

**Mở rộng:** `src/inpage.js`, `src/worker.js`, `pyshims/app_runtime.py`, `live_model_registry.py` nếu có liên quan model.

### 7.13. Bài học AI / Học hôm nay / tạo bài / thư viện bài AI

**Bắt buộc:**
- `bot/webapp/hoc_homnay.html`
- `bot/webapp/vip_lesson_core.js`
- `bot/webapp/lesson_view.js`
- `bot/webapp/lesson_view.css`
- `bot/system/live_webapp.py`
- `bot/system/vip_lesson.py`

**Mở rộng:** `bot/system/lesson_factory.py`, `bot/system/ai.py`, `bot/system/image.py`, `pyshims/app_runtime.py` (Cloudflare/native HTTP), `tools/build.py`.

**Audio bài kho một file (GĐ7):** `bot/system/lesson_audio.py` (script v3), `bot/system/tts.py` (`synthesize_once`), `bot/system/lesson_factory.py` (`_write_main_audio_asset`), `bot/system/learner.py` (cột `audio_main_path`/`audio_timeline_json`/`audio_format`, `staged_asset_kind`, `save_shared_lesson_timeline`), `bot/system/live_webapp.py` (`_shared_main_audio`, `POST /api/lesson/{id}/timeline`), `bot/webapp/hoc_homnay.html` (`syncWarehouseAudio`), `bot/commands/lesson.py` (gửi `audio_main_path`). Test: `tools/test_lesson_single_audio.py`, `tools/e2e_warehouse_audio.py`, `tools/test_single_audio.js`.

### 7.14. Xưởng tạo bài từng bước

**Bắt buộc:**
- `bot/webapp/taobai.html`
- `bot/webapp/vip_lesson_core.js`
- `bot/webapp/lesson_view.js`
- `bot/webapp/lesson_view.css`
- `bot/system/live_webapp.py`
- `bot/system/vip_lesson.py`

**Mở rộng:** `ai.py`, `image.py`, `lesson_factory.py`, `src/inpage.js`, `pyshims/app_runtime.py`, `tools/build.py`.

### 7.15. Ảnh minh họa / Cloudflare FLUX

**Bắt buộc:**
- `bot/system/image.py`
- `pyshims/app_runtime.py` (native HTTP bridge / Cloudflare config)
- `src/app.js` (key/settings/test UI nếu có)
- `src/worker.js` và `src/inpage.js` khi request/bytes bridge có vấn đề

**Mở rộng:** `bot/webapp/vip_lesson_core.js`, `bot/webapp/lesson_view.js`, `bot/system/live_webapp.py`, `bot/system/vip_lesson.py`, `tools/e2e_image.py`.

### 7.16. 6000 từ — Home / Mindmap / học từ / review / search

| Yêu cầu | Bắt buộc |
|---|---|
| Giao diện Home / tab / routing | `bot/webapp/vocab6000/modules/app.js`, `bot/webapp/vocab6000/modules/home.js`, `bot/webapp/vocab6000/assets/css/skin.css` |
| Màn Học từ | `bot/webapp/vocab6000/modules/learn.js`, `bot/webapp/vocab6000/modules/app.js`, `bot/webapp/vocab6000/modules/storage.js`, `vocabulary.js`, `flashcards.js`, `pronunciation.js` tùy behavior |
| Mindmap | `bot/webapp/vocab6000/modules/mindmap.js`, `bot/webapp/vocab6000/assets/css/skin.css`, `src/tokens.css`; thêm router `app.js` |
| 30 chủ đề / danh sách từ | `modules/vocabulary.js`, `modules/statistics.js`, `modules/storage.js`, data topic JSON liên quan |
| Flashcards / ôn tập | `modules/flashcards.js`, `modules/spaced-repetition.js`, `modules/storage.js`, `modules/statistics.js` |
| Phát âm 6000 từ | `modules/pronunciation.js`, `modules/audio.js`, data/index JSON phù hợp; thêm `learn.js` nếu từ màn học |
| Search | `modules/search.js`, `modules/vocabulary.js`, `modules/util.js` |
| Dashboard / analytics | `bot/webapp/vocab6000/modules/home.js`, `bot/webapp/vocab6000/modules/app.js` (`renderAnalytics` wrapper: 3 ô Báo cáo tuần/Bản đồ/Chỉ số), `modules/dashboard.js`, `modules/statistics.js`, `modules/smartdash.js`, `modules/storage.js` |

**Khi sửa backend/API của 6000 từ:** thêm `bot/system/vocab6000.py`, `vocab6000_web.py`; nếu smart API thì thêm `vocab6000_smart.py`, `vocab6000_smart_web.py`; nếu AI thì `vocab6000_ai.py`.

### 7.17. 6000 từ — công cụ nâng cao

| Công cụ | Frontend tối thiểu | Backend/API cần đối chiếu khi có dữ liệu server |
|---|---|---|
| Active Recall | `modules/recall.js` | `vocab6000_smart_web.py`, `vocab6000_smart.py` |
| Reverse Mindmap | `modules/reverse.js`, `mindmap.js` nếu dùng layout | `vocab6000_smart_web.py`, `vocab6000_smart.py` |
| Semantic Network | `modules/semantic.js` | smart API/service và data smart liên quan |
| Memory Palace | `modules/palace.js` | `vocab6000_smart_web.py`, `vocab6000_smart.py` |
| My Knowledge Map | `modules/knowledge.js` | smart state/events API/service |
| Contrast Learning | `modules/contrast.js` | smart errors/relations data/API |
| Error Intelligence | `modules/errors.js` | `vocab6000_smart_web.py`, `vocab6000_smart.py`, `error_taxonomy.py` nếu dùng chung taxonomy |
| My Own Examples | `modules/examples.js` | smart sentence API/service nếu persist/AI validation |
| Pronunciation Lab | `modules/pronlab.js`, `modules/pronunciation.js` | `/api/v6/s/pron`, `vocab6000_smart_web.py`, `vocab6000_pron.py` |
| Progressive Listening | `modules/plisten.js`, `modules/listening.js`, `modules/audio.js` | AI/audio endpoint nếu feature gọi server |
| AI Conversation | `modules/chat.js`, `modules/conversation.js` | `/api/v6/s/chat/*`, `vocab6000_ai.py`, `vocab6000_smart_web.py` |
| Placement | `modules/placement.js` | `/api/v6/s/placement`, smart service |
| Today's Session / Weekly | `modules/session.js` | `/api/v6/s/weekly`, smart service, statistics/storage |
| Challenge / Smart dashboard | `modules/smartdash.js`, `modules/wordsmart.js` | `/api/v6/s/state`, `/events`, `/analytics`, smart service |

### 7.18. Quảng cáo AdMob / freemium / bỏ quảng cáo

**Bắt buộc:**
- `src/ads.js`
- `src/app.js` (các điểm gọi `Ads.block`, `onView`, `onWebApp`, `beforeAction`)
- `src/index.html` (slot/container)
- `android/app/src/main/AndroidManifest.xml`
- `android/app/build.gradle`
- `tools/build.py` hoặc workflow nếu App ID lấy từ môi trường build

**Mở rộng:** `docs/QUANG_CAO_ADMOB.md`, `tools/e2e_ads.py`, `tools/e2e_ads_open.py`, `tools/e2e_contrast.py` (nếu ảnh hưởng layout).

**Gói PRO (06/12/2026):** `src/premium.js` (lượt miễn phí, trang PRO, RevenueCat), điểm chặn trong `AppHost.apiFetch` (`src/app.js`), `proCardHtml()`, huy hiệu trong `src/index.html`, CSS `src/app.css` mục 11, `tools/build.py` (`write_app_config` → `pro`), `.github/workflows/android.yml` (`REVENUECAT_ANDROID_KEY`, `PRO_*`), `src/backup_pack.js` (không sao lưu `app_pro_*`). Đề xuất + checklist bật thanh toán: `docs/GOI_PRO_DE_XUAT.md`. Plugin `@revenuecat/purchases-capacitor` **chưa có trong package.json** (phải cài + commit lock). Chống lách: `tools/pro-quota-worker/`, `android/app/src/main/java/vn/englishcoach/aitutor/DeviceIdentityPlugin.java`, `MainActivity.java`, listener `app-pro-timeup` trong `bot/webapp/live_teacher.js`, `src/privacy.html` + `render_privacy()`.

**Ghi chú trạng thái của snapshot:** `README.md` mô tả bản A mở tính năng qua API key của người dùng; billing trong `billing.py` tồn tại nhưng `app_runtime.py` có patch/app-specific behavior. Nếu triển khai thu phí/Google Play Billing hoặc gói remove-ads, phải audit lại toàn bộ patch/quota/access flow; không chỉ thêm nút mua ở UI.

### 7.19. Nhắc học / notifications / background tasks

**Bắt buộc:**
- `src/app.js` (`Notify`)
- `src/worker.js`
- `pyshims/app_runtime.py` (`start_background`, `notification_plan`)
- `bot/commands/review.py`
- `bot/commands/vocab6000.py`
- `bot/system/review_coach.py`

**Mở rộng:** `bot/system/lesson_factory.py`, `bot/system/backup.py`, `android/app/src/main/AndroidManifest.xml`, plugin Local Notifications config trong `capacitor.config.json`, các test reminder nếu có.

### 7.20. Tiến độ tổng quan / thống kê / báo cáo tuần

**Bắt buộc:**
- `src/app.js` (Data/Progress)
- `pyshims/app_runtime.py` (`dashboard`, `insights`)
- `bot/system/learner.py`

**Mở rộng:** `bot/system/review_coach.py`, `bot/system/vocab6000.py`, `bot/system/vocab6000_smart.py`, commands `home.py`/`review.py`, `worker.js` (call routing), test E2E.

### 7.24. Kế hoạch hôm nay / Ôn tập tổng hợp / Hồ sơ năng lực / báo cáo (AI Learning Brain, 07/12/2026)

**Bắt buộc:**
- `bot/system/learning_hub.py`, `bot/system/learning_hub_web.py`
- `src/app.js` (`LearnHub`, `Progress`, `Home.refresh`, `Hubs.refreshLearn`), `src/index.html` (`#ctaToday`, `#ctaReview`, `#pgHub`; `#lPlan`/`#lReview` đã bỏ ở đợt 23), `src/app.css` (`.lp-*` còn lại cho sheet/Tiến độ)

**Mở rộng:** nguồn dữ liệu của adapter (`review_coach.py`, `teacher_memory.py`, `learner.py`, `vocab6000.py`), producer WebApp (`bot/webapp/learning_events.js`, `grammar.js`, `exam.js`, `exam_core.js`), `pyshims/app_runtime.py` (`insights`), test `tools/test_learning_hub.py`, `tools/test_pyodide.mjs`, `tools/e2e_learning_hub.py`. Thêm module mới phát event: thêm mã vào `SOURCE_MODULES`/`ACTIVITY_TYPES`, adapter Review Center (`REVIEW_SOURCES`) và luật hoàn thành task (`_task_matches`/`_adapter_done`).

### 7.21. Sao lưu / khôi phục / xóa dữ liệu

**Bắt buộc:**
- `pyshims/app_runtime.py` (`export_db`, `import_db` an toàn, `storage_info`)
- `src/app.js` (`exportDb`, `exportDbOnly`, `exportFull`, import, `renderSettings`, `renderStorageBox` — Cá nhân → Dữ liệu → "Dung lượng & dữ liệu")
- `src/backup_pack.js` (định dạng `.eatbackup`, IndexedDB, `pruneAudio`)
- `src/worker.js` (call `export_db`/`import_db`/`storage_info`, IDBFS sync)
- `bot/system/learner.py` (schema/migrations)

**Mở rộng:** `bot/system/backup.py`, API backup 6000 từ (`vocab6000_web.py`), `tools/e2e.py`, `tools/e2e_backup.py`, `tools/e2e_ux.py`, `tools/test_backup_pack.mjs`.

### 7.22. Giao diện/theme/màu sắc của WebApp

**Bắt buộc:**
- Trang HTML đang sửa (ví dụ `bot/webapp/vip.html`)
- `bot/webapp/app-theme-live.css` hoặc `bot/webapp/app-theme-light.css` đúng loại trang, và `bot/webapp/app-ui.css` (chung mọi trang)
- `src/tokens.css`
- `tools/build.py` (chèn CSS/token)

**Mở rộng:** script JS của trang và `src/app.css` nếu trang bị ảnh hưởng bởi container/iframe ngoài.

### 7.23. Build APK/AAB, app icon, splash, signing, Play Store

| Yêu cầu | Bắt buộc |
|---|---|
| Tạo www/bot.zip | `tools/build.py`, `package.json`, `src/`, `bot/`, `pyshims/` (chỉ phần copy liên quan) |
| Capacitor sync | `capacitor.config.json`, `package.json`, `android/` Gradle files |
| APK/AAB / version / signing | `android/app/build.gradle`, `android/variables.gradle`, `.github/workflows/android.yml`, `.github/workflows/keystore.yml` |
| Permission/native plugin | `android/app/src/main/AndroidManifest.xml`, `android/app/build.gradle`, `capacitor.config.json`, native plugin source trong Android project nếu có |
| App icon / logo / avatar cô Lily | `tools/make_icons.py` (nguồn `tools/brand/lily-tutor.png`, `lily-bust.png`; ảnh động cần bản gốc `lily-talk.webp` chép vào `tools/brand/` – không lưu trong repo; ghi icon WebP lossless), `android/app/src/main/res/mipmap-*` (`*.webp` từ 05/12/2026), `mipmap-anydpi-v26/*.xml`, `values/ic_launcher_background.xml`; cùng script sinh `src/assets/ai-tutor-logo.png`, `src/assets/ai-tutor-mark.png`, `docs/play/assets/icon_512.png`, `bot/webapp/lily_avatar.webp`, `lily_idle.webp`, `lily_talk.webp` (07/12/2026); thầy Leo: `python3 tools/make_icons.py leo` → `bot/webapp/leo_avatar.webp` (từ `tools/brand/leo-bust.png`, có trong repo) và `leo_idle.webp`/`leo_talk.webp` (từ `leo-talk.webp` ngoài repo) |
| Splash screen | `android/app/src/main/res/values/styles.xml` (`AppTheme.NoActionBarLaunch` kế thừa `Theme.SplashScreen` của `androidx.core:core-splashscreen`: `windowSplashScreenBackground`, `windowSplashScreenAnimatedIcon=@mipmap/ic_launcher_foreground`, `postSplashScreenTheme`), `values/splash.xml` (màu nền). Không còn `drawable*/splash.png` (GĐ10). |
| Kiểm tra tĩnh đóng gói | `tools/test_packaging.py` (gói Pyodide ↔ PYODIDE_FILES, tham chiếu resource Android, splash, icon WebP) |
| Store assets | `tools/make_store_assets.py`, `docs/play/assets/`, `docs/play/NOI_DUNG_TRANG_CUA_HANG.md` |
| Privacy/Data Safety | `docs/privacy-policy.md`, `docs/play/website/`, `docs/play/HUONG_DAN_CH_PLAY.md`, manifest/SDK behavior |

Không yêu cầu upload toàn bộ `android/app/src/main/res/` nếu chỉ sửa một icon size; yêu cầu đúng resource family cần thay.

---

## 8. FILE BUILD, ROUTING VÀ FILE DỄ SỬA NHẦM

### 8.1. `tools/build.py` là điểm đóng gói trung tâm

Script này:

- Lấy Python source từ `bot/system/`, `bot/commands/` và `pyshims/` để đóng vào `bot.zip`; thêm `bot/models.json` và `shims/app_build.json` (`APP_VERSION_NAME`, `APP_VERSION_CODE`).
- (Từ 05/12/2026) **Không** đưa data 6000 từ vào `bot.zip`; data chỉ nằm ở `www/webapp/vocab6000/data/` và được đọc lười qua HTTP.
- Chép `src/backup_pack.js`, `src/premium.js` (06/12/2026), `models.json` và chỉ các file Pyodide trong `PYODIDE_FILES` (không còn `ssl`/`libopenssl` từ GĐ10) vào `www/`.
- `apply_patches()`: đoạn gốc không còn → WARN khi chạy tay, `PatchError` (exit 1) khi `CI=true` hoặc `STRICT_PATCHES=1`.
- Copy WebApp từ `bot/webapp/` sang output `www/webapp/` và patch URL.
- Chèn `inpage.js` vào trang HTML.
- Chèn token/theme cho một số trang.
- (Đã bỏ 05/12/2026) Không còn bước copy `src/webapp_overrides/` đè lên output.
- Scrub biến bí mật từ `bot/env.example` trước khi đưa vào APK.
- `write_app_config()` ghi `www/app.config.json` gồm `pro: {rcKey, entitlement, freeLimit, freeInterp, cycleDays, freeTeacherMin, freeSessionMin, freeInterpMin, lockExam}` từ `REVENUECAT_ANDROID_KEY`, `PRO_ENTITLEMENT`, `PRO_FREE_LIMIT`, `PRO_FREE_INTERP`, `PRO_CYCLE_DAYS` (06/12/2026).

Khi thêm một WebApp route mới, phải xác minh đồng bộ tối thiểu:

1. `src/app.js` — danh sách `ROUTES`/`mapWebAppUrl()` (nếu mở từ app shell).
2. `tools/build.py` — `ROUTE_MAP` để đổi URL logic sang file đóng gói.
3. `bot/system/live_webapp.py` — đăng ký page/API nếu cần phục vụ động.
4. HTML source và script/CSS được include.
5. `src/inpage.js` — nếu trang gọi `/api/*` hoặc native bridge.
6. Test `tools/webcheck.py`/E2E phù hợp.

### 8.2. Danh sách mapping đường dẫn được `tools/build.py` xử lý

`ROUTE_MAP` trong snapshot:

- `api-key` → `api-key.html`
- `voice` → `voice.html`
- `translator` → `translator.html`
- `taobai` → `taobai.html`
- `hoc-homnay` → `hoc_homnay.html`
- `vip-content` và `vip` → `vip.html`
- `tu6000/` và `tu6000` → `vocab6000/index.html`
- `live-translator.js` → `live_translator.js`
- `live-interpreter.js` → `live_interpreter.js`
- `live-teacher.js` → `live_teacher.js`
- `vip-lesson-core.js` → `vip_lesson_core.js`
- `lesson-view.js` → `lesson_view.js`
- `lesson-view.css` → `lesson_view.css`
- `exam` → `exam.html`, `grammar` → `grammar.html` (07/12/2026)

Không thêm/bớt mapping mà không kiểm tra string URL được sử dụng ở HTML/JS.

### 8.3. File ghi đè khi build

Không còn file ghi đè (đã bỏ `src/webapp_overrides/` ngày 05/12/2026). Build chỉ **chèn thêm**:

> Ghi chú kiểm tra 05/12/2026 (đợt 2): bản dự án trên máy người dùng vẫn còn thư mục `src/webapp_overrides/` (bản cũ: `skin.css` 14 KB, `modules/app.js` 37 KB). Đã xác minh `tools/build.py` **không** đọc thư mục này → đây là file sót, không vào APK. Nên xóa thủ công để tránh nhầm; chưa xóa vì nằm ngoài phạm vi yêu cầu.

| Trang | Build chèn | Ghi chú |
|---|---|---|
| `bot/webapp/vip.html`, `voice.html`, `translator.html`, `taobai.html`, `hoc_homnay.html`, `api-key.html` | `tokens.css` + `bot/webapp/app-theme-live.css` / `app-theme-light.css` (+ `app-ui.css` ở mọi trang) | Theo danh sách THEMED trong `tools/build.py` |
| `bot/webapp/vocab6000/index.html` | (tự nạp `../../tokens.css`, `app.css`, `skin.css`) | Không cần patch theme |
| `bot/webapp/exam.html`, `grammar.html` | (tự nạp `../tokens.css`, `exam.css`; Ngữ pháp thêm `grammar.css`) | Không nằm trong THEMED (07/12/2026) |

### 8.4. File không phải source thường xuyên

Không nạp mặc định:

- `vendor/pyodide/` (WASM, stdlib, wheels, lock file).
- `node_modules/`, Gradle cache và binary.
- Toàn bộ `bot/webapp/vocab6000/data/` nếu không sửa dataset.
- Toàn bộ ảnh/icon/splash resources nếu không sửa giao diện native.
- `package-lock.json` nếu không sửa dependency; khi sửa package thì đọc `package.json` và lockfile đúng phạm vi.
- `www/` nếu chỉ muốn sửa source; chỉ đọc output `www/` để xác minh kết quả build hoặc debug khác biệt source/output.

---

## 9. BẢN ĐỒ KIỂM THỬ

| Loại test | Lệnh/file | Dùng khi |
|---|---|---|
| E2E luồng app chính | `python3 tools/e2e.py` | Điều hướng, onboarding, học, bài học, kho bài, dữ liệu bền vững, 6000 từ (mở `/webapp/tu6000/` bằng `data-webapp` vì Trang chủ không còn `#ctaV6`), back, Trang chủ rút gọn |
| E2E bài học AI/tạo bài/ảnh | `python3 tools/e2e_lesson.py`, `python3 tools/e2e_image.py` | Học hôm nay, create lesson, image flow (`e2e_image.py` mở `#fCfBox > summary` trước khi nhập token từ 05/12/2026) |
| E2E quảng cáo | `python3 tools/e2e_ads.py`, `python3 tools/e2e_ads_open.py` | Banner/interstitial/rewarded/app-open behavior |
| E2E contrast | `python3 tools/e2e_contrast.py` | Theme sáng/tối, tương phản và button dimensions |
| E2E WebApp crawl/check | `python3 tools/webcheck.py` | Tất cả trang WebApp và màn 6000 từ |
| E2E không auth Telegram | `python3 tools/e2e_noauth.py` | WebApp không đòi Telegram initData/auth |
| E2E Play Store/report | `python3 tools/e2e_play.py` | Cấu hình báo cáo nội dung AI/CH Play (cần build có `CONTACT_EMAIL`, `REPORT_FORM_*`) |
| E2E bảng trượt Cá nhân + khung WebApp (07/12/2026 đợt 16) | `python3 tools/e2e_sheets.py` | Bảng API key (dán, key hỏng, xóa, đủ 3, key thừa, Back), Quyền riêng tư, Lộ trình 6000 từ (lưu /api/v6/* + v6_prefs), Giờ nhận từ (v6_push), thanh ‹ 🚩 ⋮, banner thiếu key trong Luyện thi → bảng API key trên trang |
| E2E lesson | `python3 tools/e2e_lesson.py` | Tạo và hiển thị bài AI |
| E2E contrast learning | `python3 tools/e2e_contrast.py` | Contrast learning trong vocab6000 nếu test này có selector liên quan |
| Test model registry/order | `python3 tools/test_models.py` | Gemini text/TTS model order, lifecycle |
| Crawl/snapshot | `python3 tools/crawl.py` | Crawl WebApp để đối chiếu nội dung/route |
| Build package | `python3 tools/build.py bot` | Build lại source thành `www/` và `bot.zip` |
| **Bộ test nhanh** | `npm test` = `bash tools/test_all.sh` | py_compile, node --check và các test không cần trình duyệt dưới đây (CI chạy trước Capacitor sync) |
| Runtime CPython | `python3 tools/test_runtime_py.py` | Cổng ngày TTS, scrub env, WAV/PCM, APP_VERSION, bản vá build |
| Runtime Pyodide thật (Node) | `node tools/test_pyodide.mjs` (dùng `tools/node_harness.mjs`, cùng gói với worker) | Boot, import_db an toàn, 6000 từ qua HTTP, AI async (pyfetch), model registry, bài kho một file, `storage_info`, `profile_settings`/`set_profile` |
| Model registry / quota | `python3 tools/test_model_registry.py`, `python3 tools/test_quota.py` | Chọn model, 404/400/429, key sai, trần số lần thử, thinking, đếm lượt |
| RPC timeout / worker restart | `node tools/test_rpc_timeout.mjs` | `Server.rpc` hết giờ, worker chết → khởi động lại |
| Sao lưu `.eatbackup` | `node tools/test_backup_pack.mjs`, `python3 tools/e2e_backup.py` | ZIP/CRC, khứ hồi Blob, lọc key; xuất → nhập trên hồ sơ trình duyệt mới |
| Audio bài học | `node tools/test_single_audio.js`, `python3 tools/test_lesson_single_audio.py`, `python3 tools/test_live_webapp_audio.py`, `python3 tools/e2e_warehouse_audio.py` | 1 request TTS, timeline, bài kho một file |
| Bảo mật vỏ app | `node tools/test_security.mjs` | Che key trong log, allowlist native HTTP, CSP |
| UX vỏ app | `node tools/test_ux.mjs`, `python3 tools/e2e_ux.py` | Bảng lỗi Gemini, kiểm tra key, offline, hộp thoại sheet, dung lượng & dọn audio |
| Ngữ pháp A1–C2 + trình độ Live A1–C2 | `python3 tools/test_teacher_grammar.py` (trong `npm test`), `python3 tools/e2e_teacher_grammar.py`, mục cuối `node tools/test_pyodide.mjs` | Dữ liệu chủ điểm, `topic_rule` kind grammar; `level_rule` A1–C2, tỉ lệ tiếng Việt giảm dần, `opening_text`, Master prompt mục 4, khối trình độ ở cuối chỉ dẫn; giao diện danh sách/thẻ/payload, 7 nút trình độ + thanh tỉ lệ ở Gặp giáo viên và Hội thoại Live |
| Phòng giáo viên + Buổi học 1–1 | `python3 tools/e2e_teacher_lesson.py` (Gemini giả trả bài học/nhận xét) | Trang chính 4 mục, bảng Chọn mức học, thứ tự nhận xét → bài học → nhiệm vụ, bài chọn đáp án, số liệu buổi, Tiếp tục buổi học |
| AI Learning Brain | `python3 tools/test_learning_hub.py` (trong `npm test`), mục cuối `node tools/test_pyodide.mjs`, `python3 tools/e2e_learning_hub.py` (trình duyệt) | Migration/sao lưu, event (trùng/sai/metadata/chat_id), Ôn tập tổng hợp, Kế hoạch hôm nay, LearningEvents (hàng chờ/retry), điểm phát event Ngữ pháp/Luyện thi, UI Học tập/Tiến độ/Trang chủ 360 px sáng/tối |
| Trang chủ / Học tập gọn + menu Luyện nói (đợt 23) | `python3 tools/build.py bot && python3 tools/e2e_speaking_menu.py` (trình duyệt) | Trang chủ không còn "Học gần đây"; Học tập đúng 3 nhóm (thanh nhảy khớp); menu Luyện nói đúng 5 mục (không Tự do/Phát âm/Đóng vai/Hướng dẫn tiếng Việt), câu dẫn không bật khung trả lời; nút Gặp giáo viên là ảnh Lily/Leo, đổi ngay khi đổi giáo viên, chạm vẫn mở trang giáo viên; Luyện nghe còn đủ 3 mục; sáng + tối |
| Đóng gói | `python3 tools/test_packaging.py` | Gói Pyodide ↔ PYODIDE_FILES, resource Android (thay cho Gradle khi không có SDK) |
| Đo kích thước / khởi động | `python3 tools/measure.py --label X`, `python3 tools/measure_boot.py --runs 3 --label X` | So sánh trước/sau (ghi `test-shots/*.json`) |

Lưu ý công cụ: CSP của app (không `unsafe-eval`) chặn `page.wait_for_function(chuỗi)` của Playwright → dùng `e2e.wait_js()` (poll qua `page.evaluate`).

**Nguyên tắc:** chạy test nhỏ/phù hợp trước; chạy E2E chính sau khi đụng shell, Worker, database hoặc nhiều module. Không tuyên bố test pass nếu chưa chạy.

---

## 10. CÁC HỢP ĐỒNG TÍCH HỢP CẦN TRUY VẾT KHI CÓ LIÊN QUAN

### 10.1. Worker message protocol

`src/worker.js` nhận message types gồm:

- `boot`
- `keys`
- `update`
- `http`
- `call`
- `bridge_res`

Worker gửi các message types như:

- `progress` (có thêm `ms`), `ready` (có `ms`), `chat`, `http_res`, `update_res`, `call_res`, `bridge`, `log`, `fatal`, `models` (bản sao bộ chọn model khi registry đổi).

`Server.rpc` có timeout (mặc định `call` 60 s, `http` 180 s, `update` 300 s, API AI 300 s; xem `CALL_TIMEOUT`); hết giờ → reject, phản hồi muộn bị bỏ qua. Cầu nối `bridge` hết giờ `meta.timeout_ms + 15 s` → `{error:'timeout'}`.

Khi thêm `Server.call('some_name')`, phải kiểm tra **cả ba nơi**:

1. `src/app.js` nơi gửi call.
2. `src/worker.js` nơi switch `msg.fn`.
3. `pyshims/app_runtime.py` nơi có function được gọi.

Worker có call `notification_plan`, `dashboard`, `insights`, `export_db`, `import_db`, `flush`, `test_image`, `models`, `models_refresh`, `models_report`, `ai_usage`, `storage_info`, `profile_settings`, `set_profile` (ghi → markDirty).

### 10.2. Transport và chat message

- `app_runtime.Transport` lưu outgoing messages trong bảng `app_messages` và gửi qua `appbridge.post(...)`.
- `app_runtime.handle_update()` đưa update qua appchat dispatcher.
- `src/app.js` nhận và render; `src/pretty.js` tạo UI cho message dạng lesson.

Nếu nút callback không phản hồi, xem cả handler command và cách serialize/restore `reply_markup` trong Transport/UI.

### 10.3. API WebApp

- `src/inpage.js` là bridge WebApp → app; `fetch('/api/...')` có thể được chuyển vào Worker.
- `app_runtime._build_routes()` chỉ đăng ký route `/api/*` từ `live_webapp.add_routes(app)`.
- `FakeRequest` và `pyshims/aiohttp/web.py` là compatibility layer cho request/response.

Nếu API trả 404, phân biệt: endpoint chưa đăng ký, method không khớp, pattern path không khớp, hoặc request chưa qua inpage bridge.

### 10.4. Native HTTP / Cloudflare

Cloudflare FLUX có đoạn native HTTP path do CORS trong WebView; xử lý native bridge ở `app_runtime.py` và phần nhận bridge ở `src/app.js`/`src/worker.js`. Khi lỗi chỉ xảy ra gọi Cloudflare, không sửa prompt/lesson trước khi kiểm tra bridge, credential và HTTP response.

Từ GĐ8: `nativeHttp` trong `src/app.js` chỉ cho phép `https:` tới `NATIVE_HTTP_HOSTS = ['api.cloudflare.com', 'docs.google.com']`; host khác trả `{error}` và không gửi. Thêm host mới phải sửa danh sách này + `connect-src` trong CSP `src/index.html` + `tools/test_security.mjs`.

### 10.6. CSP

`src/index.html` có thẻ CSP (`script-src 'self' 'wasm-unsafe-eval'`, `connect-src` gồm Gemini https/wss, docs.google.com, api.cloudflare.com, `object-src 'none'`). 7 trang WebApp có CSP riêng chỉ giới hạn `connect-src`/`object-src`/`base-uri`. Worker có CSP theo phản hồi `worker.js`. Thêm script ngoài, host API mới hoặc `eval` phải cập nhật CSP và `tools/test_security.mjs`; trên Android thật CSP **CHƯA XÁC MINH** (gỡ thẻ meta là quay về như cũ).

### 10.5. Build secrets

`tools/build.py` scrub những biến môi trường nhạy cảm khỏi env đi vào APK. Không thay cơ chế này để nhét key riêng vào app public. Người dùng nhập Gemini key/Cloudflare token vào app và key phải được xử lý theo local-user flow.

---

## 11. TEMPLATE YÊU CẦU FILE CỤ THỂ — CLAUDE DÙNG KHI KHÔNG ĐỌC ĐƯỢC WORKSPACE

Khi phát hiện file không sẵn có, Claude phải gửi yêu cầu dạng:

```text
Để sửa [TÊN CHỨC NĂNG], tôi chỉ cần bạn cung cấp các file sau:

BẮT BUỘC:
1. [đường dẫn tương đối 1]
2. [đường dẫn tương đối 2]
3. [đường dẫn tương đối 3]

CHỈ CẦN THÊM NẾU:
4. [đường dẫn phụ] — chỉ khi [điều kiện cụ thể].

Không cần upload toàn bộ app hoặc các thư mục không liên quan.
Sau khi đối chiếu nhóm bắt buộc, tôi sẽ xác định có cần file bổ sung hay không.
```

Claude phải điền đường dẫn từ **Mục 7** và dependency đã xác nhận; không được để placeholder trong yêu cầu gửi user.

---

## 12. KHI NÀO CẦN CẬP NHẬT BẢN ĐỒ NÀY?

Cập nhật `context/APP_CODE_MAP.md` khi có một trong các thay đổi:

- Thêm/xóa/đổi tên module hoặc thư mục source.
- Thay đổi route WebApp, API endpoint, Worker message type hoặc `Server.call`.
- Thay đổi file nào ghi đè file nào ở build (hiện không có lớp ghi đè; nếu thêm lại phải ghi vào Mục 8.3).
- Di chuyển feature sang module khác.
- Đổi cơ chế persistence/database hoặc thêm bảng/migration quan trọng.
- Thêm plugin native/permission/build workflow.
- Test suite hoặc lệnh build thay đổi.

Không cần cập nhật bản đồ chỉ vì sửa một câu chữ, prompt nội bộ hoặc CSS nhỏ không ảnh hưởng vị trí/chức năng file.

Khi cập nhật, ghi lại commit/snapshot mới và rà lại các mục 1, 5, 6, 7, 8, 9, 10 có bị ảnh hưởng không.

---

## 13. GIỚI HẠN CỦA BẢN ĐỒ

- Bản đồ được dựng từ snapshot ZIP nêu ở đầu tài liệu; repo hiện tại có thể đã thay đổi.
- Bảng chức năng là chỉ dẫn định vị. File được thực thi thực tế, import graph, route đăng ký và luồng build mới là căn cứ quyết định.
- Một chức năng có thể liên quan nhiều file hơn khi dùng chung helper, database hoặc bridge. Chỉ mở rộng khi có bằng chứng.
- Không có bản đồ tĩnh nào bảo đảm 100% mọi dependency của một bug. Claude phải đọc code, tìm call sites, và chạy test phù hợp trước khi kết luận.

**Nguyên tắc tối ưu context:** Bản đồ này + `AI_CONTEXT_CORE.md` là tài liệu định hướng cố định; source code chỉ được nạp theo từng tính năng cần sửa. Không dùng hai tài liệu này làm lý do bỏ qua việc kiểm tra source code thật.
