# ENGLISH AI TUTOR — AI CONTEXT CORE

> Tài liệu định hướng đọc mã cho AI/Claude Code. Được tổng hợp từ source ZIP `hoctienganh-main(5).zip`, kiểm tra ngày 05/12/2026; cập nhật cùng ngày sau khi bỏ lớp `src/webapp_overrides/`, thiết kế lại giao diện trang Học 6000 từ và (đợt 2) thiết kế lại giao diện app chính.
> Cập nhật 05/12/2026 (nâng cấp toàn diện GĐ0–GĐ10, nhật ký đầy đủ trong `UPGRADE_LOG.md`): thêm mục 4.8–4.14 (timeout RPC/khởi động lại worker, sao lưu `.eatbackup`, model registry, dữ liệu 6000 từ ngoài bot.zip, AI async, schema mới, bảo mật/CSP, gói Pyodide); sửa 2, 4.2, 4.7, 8.
> Cập nhật 06/12/2026: rút gọn Trang chủ (mục 4.5).
> Cập nhật 06/12/2026 (đợt 5): thông báo "Chưa có API key" ở vỏ app và WebApp (mục 4.3, 4.5, 4.9); Gặp giáo viên đổi thứ tự/tên mục (4.6d); bỏ chữ "Gemini" khỏi giao diện (4.15).
> Cập nhật 06/12/2026 (đợt 7): Học tập gộp từ vựng thành thẻ "Từ vựng mỗi ngày" + bảng Từ vựng (4.5); gói PRO ở vỏ app – `src/premium.js`, chặn Live tại `AppHost.apiFetch` (4.3, 4.16); `app.config.json → pro` (4.1/4.16).
> Cập nhật 07/12/2026 (đợt 11): API key tối đa 3 (4.3, 4.9); trang Luyện thi `exam.html` và trang Ngữ pháp `grammar.html` mới (4.4, 4.5, 4.17); IndexedDB `english_coach_exam` (2, 4.9).
> Cập nhật 07/12/2026 (đợt 24b): **bài AI đã tạo ở Luyện nói / nghe / viết / Kiểm tra được lưu và mở lại được** — mỗi trang có mục Kho bài (Tiếp tục · Làm lại không gọi AI · Xem lại kết quả); API `GET /api/practice/library`, `POST /open`, `GET /review`, `POST /quiz/progress` trong `practice_web.py` (mục 4.19). Nút Back không còn hỏi xác nhận (tự lưu). Bộ Kiểm tra lưu `DATA_DIR/practice_state/quiz_sets.json`, ảnh Mô tả hình ảnh lưu `DATA_DIR/practice_images/`.
> Cập nhật 07/12/2026 (đợt 24): Luyện nói / Luyện nghe / Luyện viết / Kiểm tra thiết kế lại thành **4 trang WebApp riêng** (`speaking|listening|writing|quiz.html|js` + `practice_core.js` + `practice.css` + API `bot/system/practice_web.py`, mục 4.19); nút Back lùi từng bước đúng mục trước (lỗi cũ: các kỹ năng là menu chat nên Back nhảy về tab gốc); bỏ ô "Chat gia sư" (Trang chủ → thay bằng Luyện nghe) và "Chat với gia sư" + "Đóng vai" (Gia sư AI) vì trùng tab Hỏi gia sư / Tình huống / Chat của Gặp giáo viên; lối cũ `menu:chat` / `menu:roleplay` dẫn sang Gặp giáo viên. Test mới `tools/test_practice_web.py` (trong `npm test`), `tools/e2e_practice.py`; `tools/e2e_speaking_menu.py` viết lại.
> Cập nhật 07/12/2026 (đợt 23): bỏ "Học gần đây" ở Trang chủ; Học tập còn 3 nhóm (Luyện kỹ năng · Bài học AI · Kho bài), bỏ "Lộ trình mỗi ngày" + thẻ Từ vựng mỗi ngày (Từ vựng vào từ Trang chủ, Kế hoạch/Ôn tập từ Tiến độ + Trang chủ); menu Luyện nói gọn lại (bỏ Tự do, Phát âm, Đóng vai, Hướng dẫn bằng tiếng Việt – trùng Gặp giáo viên/Gia sư AI hoặc vô tác dụng); nút "Gặp giáo viên" trong menu chat hiện ảnh cô Lily/thầy Leo theo lựa chọn (4.5; chi tiết `APP_CODE_MAP.md` đợt 23); test mới `tools/e2e_speaking_menu.py`.
> Cập nhật 07/12/2026 (đợt 22): chọn giáo viên + giọng đọc cũng có ở Hội thoại Live (`voice.html`, thay dòng mô tả trình độ `#lvlHint`); **bỏ hẳn nút ▶ nghe thử giọng**; hạn mức miễn phí đổi sang **10 lượt/tháng (chu kỳ 30 ngày)** cho Cô giáo, Hội thoại Live và **2 lượt/tháng cho Phiên dịch Live** (tính năng `interp` mới); buổi Hội thoại Live miễn phí 4 phút, PRO không giới hạn; **Luyện thi IELTS & SAT chỉ dành cho PRO** (mục 4.3e, 4.16). Đợt 19–20: buổi miễn phí với giáo viên 4 phút, PRO không giới hạn, tên hai nút theo giáo viên đang chọn, ảnh gốc Thầy Leo vào repo.
> Cập nhật 07/12/2026 (đợt 12 – AI Learning Brain): thêm Learning Hub (mục 4.18), bảng mới (4.12), vùng lưu `learning_events_pending_v1` (2), route `/api/learning/*` (4.3).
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
       ├─ WebApp iframe: HTML/JS/CSS từ bot/webapp/ (không còn lớp override)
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
- Luyện thi (07/12/2026): IndexedDB `english_coach_exam` (store `reviews`) + localStorage `exam_*`; Ngữ pháp: localStorage `grammar_*`.
- Learning Hub (07/12/2026): bảng SQLite `learning_*` (event học chung, ảnh chụp tiến độ WebApp, kế hoạch hôm nay); hàng chờ gửi lại event của WebApp: localStorage `learning_events_pending_v1` (không chứa key/audio/transcript).
- Bài học AI của WebApp: IndexedDB `english_coach_vip_audio` (v3; store `audio` và `lessons`, keyPath `jobId`; audio bài một file `audioBlob` + `audioTimeline`, bài cũ `viBlob/enBlob`). Dữ liệu 6000 từ phía WebApp: IndexedDB `vocab6000` (store `kv`).
- Cài đặt và API key trên máy: localStorage do `src/app.js` quản lý (ví dụ các key Gemini, Cloudflare, tên người học; `app_models_snapshot`, `app_ai_usage_js`).
- Dữ liệu 6000 từ: các JSON trong `bot/webapp/vocab6000/data/`; không phải source logic Python. Trong app chúng nằm ở `www/webapp/vocab6000/data/` (không trong bot.zip) và Python đọc qua HTTP.
- Không phải app chạy backend VPS. Python chạy trên thiết bị qua Pyodide; các dịch vụ AI bên ngoài được gọi qua Internet bằng API key người dùng.

## 3. File duy nhất cần đọc trong mọi yêu cầu

**`context/AI_CONTEXT_CORE.md` — file này.**

Không có source-code file nào vừa phải được đọc cho mọi thay đổi, vừa có thể cam kết không bao giờ cần sửa. Các file nền tảng như `src/app.js`, `pyshims/app_runtime.py`, `tools/build.py` đều là code đang chạy và có thể cần nâng cấp khi thay đổi kiến trúc hoặc tích hợp.

## 4. Những hợp đồng kiến trúc quan trọng

### 4.1 Nguồn gốc và build artifact

- `bot/` là nguồn Python và WebApp gốc được build đưa vào ứng dụng.
- `src/` là nguồn vỏ app, cầu nối, CSS, worker, guide, quảng cáo và token màu (`src/tokens.css`). Không còn thư mục `src/webapp_overrides/`.
- `pyshims/` là lớp tương thích/runtime để mã Python bot chạy trong Pyodide.
- `vendor/pyodide/` là runtime và wheel đã đóng gói; không sửa thủ công nếu không thay phiên bản/runtime/thư viện.
- `www/`, `bot.zip`, APK/AAB, `node_modules/`, thư mục Gradle build và cache là đầu ra/phụ thuộc sinh tự động; không sửa trực tiếp. Sửa nguồn rồi build lại.

### 4.2 Luồng khởi động Python

- `src/app.js` tạo Worker `worker.js` và gửi `boot`.
- `src/worker.js` tải `bot.zip` song song với `loadPyodide`, nạp package `sqlite3` + `requests` song song với mount IDBFS/`syncfs(true)`, đăng ký module JS `appbridge`, import `app_runtime` và gọi `boot()` (meta: `tz_offset`, `build`, `www`). Pillow nạp lười (`app_runtime.ensure_pillow()`), `ssl`/`libopenssl` không nạp (từ GĐ10). Vòng nền `start_background()` chạy sau ready + 8 s.
- `pyshims/app_runtime.py` thiết lập môi trường, khởi tạo database, learner/billing/teacher memory/vocab6000, dựng dispatcher và đăng ký API routes.
- Không tự ý đổi tên message types hoặc payload giữa `app.js` ↔ `worker.js` ↔ `app_runtime.py`; phải kiểm tra cả ba đầu.

### 4.3 Luồng API của WebApp

- WebApp được nhúng bằng iframe trong `src/app.js`.
- `src/inpage.js` cung cấp `window.AppWebView` và chuyển `fetch('/api/...')` từ iframe thành request nội bộ qua host app.
- `src/app.js` nhận request từ iframe, chuyển thành `Server.http(...)`.
- Worker gọi `app_runtime.handle_http(...)`; route được dựng từ `live_webapp.add_routes(app)` (trong đó có tích hợp route 6000 từ).
- Cầu nối có thêm `AppHost.keyCount()` → `AppWebView.keys.count()/has()` (chỉ số lượng key, không bao giờ trả key) – dùng cho banner "Chưa có API key" (`keyBanner()` trong `src/inpage.js`, chọn nội dung theo đường dẫn trang).
- `AppHost.apiFetch` gọi `AppPro.beforeApi(req, ctx)` trước khi chuyển request (06/12/2026): `POST /api/vip/teacher/live/setup` khi hết lượt miễn phí và chưa PRO → trả **402** JSON `{ok:false, pro_required:true, feature, message}` ngay ở vỏ app (không tới Python) và mở trang PRO; sau response 200 có `session_id` → `AppPro.afterApi` trừ một lượt. `POST /api/vip/teacher/live/end` chỉ được đọc (hoàn lượt khi `learner_turns` = 0 và `duration_sec` < 60), vẫn đi tiếp tới Python. Xem 4.16.
- `/api/learning/*` (07/12/2026, `learning_hub_web.py`) dùng cho mọi người học – KHÔNG qua `billing.is_vip`. Vỏ app gọi trực tiếp bằng `Server.http` (không thêm RPC worker); WebApp gọi bằng `fetch` qua inpage.
- Khi thêm/sửa API, kiểm tra đủ: JS/HTML gọi API → inpage bridge → AppHost/Server → worker → app_runtime → handler Python → định dạng response.

### 4.3b Nút Back của Android trong WebApp (07/12/2026)

- Vỏ app (`src/app.js`): hàm `hardwareBack()` gắn vào `App.addListener('backButton')` (lộ ra `window.__appHardwareBack` cho test). Khi WebApp đang mở → `WebApp.back()`: (1) hỏi trang `waFrame.contentWindow.AppBack.handle()` – trang tự lùi một bước thì dừng; (2) còn trang trước trong khung (`WebApp.hist`) thì `location.replace` về trang đó; (3) hết mới `WebApp.close()`.
- `WebApp.hist` ghi mỗi lần khung tải xong một trang (`onLoad`, sự kiện `load` của `#waFrame`): trang mới → thêm; trùng trang ngay trước → coi như quay lại (bỏ mục cuối); tải lại → giữ. So khớp bằng `pathname + search` bỏ tham số `v`; `hashchange` cập nhật `href` để quay lại đúng màn. Tiêu đề `#waTitle` đổi theo trang (`frameTitle()` dò `ROUTES`, kể cả file `.html` đã build). Mở WebApp từ app (đang đóng) → xóa `hist`.
- Trang (`src/inpage.js`): `window.AppBack = { handle, click, shown }`; trang đăng ký `AppWebView.onBack(fn)` (fn trả `true` nếu đã lùi; đăng ký sau được hỏi trước). `AppWebView.BackButton` kiểu Telegram (`show()` + `onClick(fn)`) cũng được gọi khi đang hiện. Trang không đăng ký → vỏ app lùi trang / đóng như (2)(3).
- Nút ‹ `#waClose` trên thanh khung WebApp (07/12/2026 đợt 16) **đóng** khung = về lại màn của app (như ‹ của các màn con); chỉ nút Back Android đi qua `WebApp.back()`. Thanh: ‹ · tiêu đề (bỏ emoji đầu) · 🚩 `#waReport` (luôn hiện trên trang AI – yêu cầu CH Play) · ⋮ `#waMore` (bảng Tùy chọn: tải lại, báo cáo, đóng). Không còn `#waReload`.
- **Đợt 24:** Luyện nói / nghe / viết / Kiểm tra là trang WebApp (không còn menu chat); `PX.onBack` (`bot/webapp/practice_core.js`) đăng ký MỘT handler `AppWebView.onBack`: bảng trượt → bận (đang gọi AI) → màn đầu trả `false` (vỏ đóng WebApp về đúng tab, vd. Học tập) → còn lại lùi một bước (`leave()` của từng trang; hỏi xác nhận khi đang ghi âm / làm dở). Test: `tools/e2e_practice.py`.
- Mỗi trang lùi đúng một bước như nút ‹ / ✕ của chính nó: bảng trượt → màn con → màn cha; đang gọi Live (phòng giáo viên, Hội thoại Live) thì hỏi trước khi kết thúc. Chi tiết từng trang: `context/APP_CODE_MAP.md` (Cập nhật 07/12/2026 đợt 15). Test: `tools/e2e_back_button.py`.

### 4.3c Bảng trượt thay trang web ở Cá nhân (07/12/2026 – đợt 16)

- Quản lý API key (`KeySheet`), Chính sách quyền riêng tư (`PrivacySheet`), Lộ trình 6000 từ (`V6Sheet`), Giờ nhận từ mới (`RemindSheet`) vẽ bằng `sheet()` của vỏ app, không mở iframe. Nơi lưu dữ liệu KHÔNG đổi: key ở `localStorage['english_coach_gemini_keys']`; 6000 từ qua `/api/v6/settings`, `/api/v6/s/settings` (gọi `LearnHub.api` = `Server.http`) hoặc IndexedDB `vocab6000` khi `v6_consent === false`; tốc độ đọc `localStorage['v6_prefs']`; giờ nhận từ ở bảng `v6_push`.
- `sheet(html, onMount, {cls, kind, onClose})`: chỉ một bảng; mở bảng mới gọi `onClose` của bảng cũ. Kiểm tra bảng đang mở bằng `#sheetCard[data-kind]` (`keys|privacy|v6set|remind|wa-more`).
- Không thêm route/API Python mới. Trang `api-key.html`, `privacy.html`, `vocab6000 #/settings` vẫn giữ (dự phòng, trang công khai, cài đặt nâng cao).

### 4.3d Chế độ Sáng / Tối / Tự động và giao diện đồng nhất (07/12/2026 – đợt 17)

- Một nguồn: `localStorage['app_theme']` ("auto"|"light"|"dark", chuỗi JSON). Vỏ app: `src/theme.js` (`window.AppTheme`, nạp trong `<head>`); trang WebApp: `src/inpage.js` (`applyTheme`, `AppWebView.theme`). Cả hai luôn đặt `<html data-theme>` đã quy đổi light|dark – mọi CSS phải lấy màu từ biến `tokens.css` (hoặc `color-mix` với chúng), KHÔNG dùng `@media (prefers-color-scheme)` hay mã màu tối/sáng cố định cho nền/chữ.
- Đổi chế độ: `AppTheme.set(m)` (Cá nhân → Giao diện, hoặc trang gọi `AppWebView.theme.set` → `AppHost.setTheme`) → vỏ app đổi ngay, gọi `__appApplyTheme` của khung đang mở; trang khác nhận qua sự kiện `storage`.
- Không còn trang nào ép nền tối: vip/voice/translator dùng `bot/webapp/app-theme-live.css`; `teacher_room.css` dùng biến. Khối gradient nổi bật (thẻ cô Lily, Buổi học 1–1, nút gọi) giữ chữ trắng ở cả hai chế độ, giống thẻ gradient của app.
- `bot/webapp/app-ui.css` chèn vào mọi trang: phông `var(--font)`, ẩn tiêu đề trùng thanh trên, hộp thoại trong trang là bảng trượt kiểu `.sheet-card` của app. Hỏi người học trong trang dùng `AppWebView.showConfirm/showPopup` (bảng trượt của app), không dùng `confirm()/prompt()` của trình duyệt.
- Kiểm tra: `tools/e2e_contrast.py` (mọi trang × sáng/tối, ngưỡng 3:1), `tools/e2e_sheets.py` (chọn chế độ, trang đổi ngay).

### 4.3e Chọn giáo viên (Cô Lily / Thầy Leo) và giọng đọc (07/12/2026 – đợt 18)

- Lưu: `localStorage['english_coach_teacher']` = `{t:'lily'|'leo', v:{lily:'<giọng>', leo:'<giọng>'}}`. API trong trang: `AppWebView.teacher` (`TEACHERS`, `VOICES`, `get()` → `{id,title,img,voice}`, `voiceOf(id)`, `save(id,voice)`) ở `src/inpage.js`; `save()` gọi `AppHost.teacherChanged()` (vỏ app: `Teacher.apply()` trong `src/app.js`) và phát sự kiện `app-teacher`.
- Giọng Gemini Live: 30 giọng dựng sẵn. Nữ (Lily, 14): Aoede (mặc định, `LIVE_VOICE`), Achernar, Autonoe, Callirrhoe, Despina, Erinome, Gacrux, Kore, Laomedeia, Leda, Pulcherrima, Sulafat, Vindemiatrix, Zephyr. Nam (Leo, 16): Charon (mặc định, `LIVE_TEACHER_VOICE_MALE`), Achird, Algenib, Algieba, Alnilam, Enceladus, Fenrir, Iapetus, Orus, Puck, Rasalgethi, Sadachbia, Sadaltager, Schedar, Umbriel, Zubenelgenubi.
- Server là nơi quyết định: `bot/system/live_teacher.py` `persona(client_context)` kiểm tra giọng thuộc đúng danh sách của giáo viên (không phân biệt hoa thường), sai thì dùng giọng mặc định của giáo viên đó; `build_system_instruction` dùng tên/giới tính/xưng "cô"/"thầy"; `build_live_setup` đặt `speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName` và trả thêm `teacher`, `voice`.
- Truyền lựa chọn: Live gửi `client_context.teacher/voice` (`live_teacher.js start()`); bài học bằng chữ gửi header `X-App-Teacher: <id>:<giọng>` (`inpage.js localFetch`), `live_webapp._with_teacher()` chỉ điền khi `client_context` chưa có. Đọc to (`vip.html tts()`) dùng giọng của giáo viên đang chọn.
- Giao diện (`teacher_room.js`): ở Chọn chủ đề / Ngữ pháp, hai dòng mô tả trình độ đã bỏ, thay bằng hàng `.tr-teach[data-teacher-open]` → bảng `#trVoiceSheet` (2 thẻ giáo viên + danh sách giọng; hàm `ensureVoiceSheet/renderVoiceSheet/openVoiceSheet/closeVoiceSheet` phải giữ – test tĩnh kiểm tra). Đổi giáo viên → tải lại trang; chỉ đổi giọng → không tải lại. **Hội thoại Live (`voice.html`, đợt 22)**: dòng mô tả trình độ `#lvlHint` đã bỏ, thay bằng hàng `.tch` (ảnh + "Cô Lily · giọng …" + nút Đổi ›) mở bảng `.ts-*` (2 thẻ giáo viên + danh sách giọng) – cùng `AppWebView.teacher.save(id, voice)` nên lưu chung với Gặp giáo viên; đổi giáo viên trong trang **không tải lại** (hàng/ảnh/tên tự vẽ lại; trang có `[data-no-swap]` để không bị đổi chữ Lily↔Leo). CSS theo token `--c-*` ở `bot/webapp/app-theme-live.css` (`.tch*`, `.ts-*`).
- **Đã bỏ nghe thử giọng (07/12/2026 – đợt 22)**: nút ▶ trong bảng chọn giọng không chạy ổn nên xóa hẳn – `teacher_room.js` (`previewVoice`, `liveGreeting`, `greetParts`, `LEARNER_GREET`, `previewCache`, `#trVoiceTip`), `live_teacher.js` (`LiveTeacherClient.speakPreview`, `previewOnce`, `previewSpokeText`, `pcm16ToWavBlob`), CSS `.tr-v-play`. Giọng chỉ được nghe khi bắt đầu buổi học thật (Gemini Live). Test tĩnh `tools/test_teacher_persona.py` kiểm tra các tên trên **không còn**; `tools/e2e_teacher_voice.py` kiểm tra không có ▶ và 0 yêu cầu TTS.
- Giới hạn thời gian buổi học (đợt 20, sửa đợt 22): bản miễn phí – buổi với giáo viên (`teacher_live`: trò chuyện theo chủ đề, học ngữ pháp, 1–1) **và buổi Hội thoại Live (`voice_live`)** tối đa **4 phút** (`CFG.freeTeacherMin` / `PRO_FREE_TEACHER_MIN`, `CFG.freeSessionMin` / `PRO_FREE_SESSION_MIN`, cùng mặc định 4); Phiên dịch Live (`interp`) không hẹn giờ theo mặc định (`CFG.freeInterpMin` / `PRO_FREE_INTERP_MIN`, mặc định 0); `0` = không giới hạn. Hàm `freeMin(feature)` trong `src/premium.js`; `SessionTimer` nhắc còn 1 phút, hết giờ gửi `app-pro-timeup` → `live_teacher.js` kết thúc buổi có tổng kết (`translator.html` cũng nghe sự kiện này), 20 giây sau chưa xong thì đóng trang. **Gói PRO: không hẹn giờ** (`SessionTimer.start` bỏ qua khi `isPro()`); `live_teacher.js` tự nối lại khi Live ngắt kết nối định kỳ và **giữ màn hình sáng** (Screen Wake Lock, `syncWakeLock()`). Test: `tools/e2e_pro_exploits.py` (mục 8b), `tools/e2e_live_pro.py` (đợt 22), `tools/test_live_wakelock.mjs`.
- Tên hai nút ở "① Chọn cách học" (đợt 19): `vip.html` đặt sẵn "Trò chuyện với cô Lily theo chủ đề" / "Học ngữ pháp với cô Lily" (`#trOpenTopics > b`, `#trOpenGrammar > b`); `teacher_room.js renderTeacherLabels()` (gọi trong `renderHome()`) ghi lại từ `PERSONA.lower` nên chọn Thầy Leo → "thầy Leo" kể cả khi bộ đổi chữ của `inpage.js` chưa chạy. `aria-label` của `#trGrammar`, banner thiếu key (`inpage.js keyBanner`) và Hướng dẫn dùng cùng cách gọi.
- Đổi chữ "Lily" → "Leo" khi chọn Leo: `inpage.js` và `app.js` duyệt chữ + thuộc tính (placeholder/title/aria-label/alt) và theo dõi bằng MutationObserver; phần tử có `[data-no-swap]` được bỏ qua (`#trVoiceSheet`, `#vGuide`). Ảnh: `lily_*` → `leo_*` (`img`, `source srcset`).
- Ảnh Leo: `bot/webapp/leo_avatar.webp` (ảnh tĩnh), `leo_idle.webp` (chỉ chớp mắt, miệng khóa – khi nghe), `leo_talk.webp` (miệng mấp máy – khi nói). Sinh bằng `python3 tools/make_icons.py leo`: ảnh tĩnh từ `tools/brand/leo-bust.png` (Thầy Leo chính diện 1024×1024 nền trong suốt – **có trong repo** từ đợt 19, tương đương `lily-bust.png`; thiếu thì dùng khung đầu của ảnh động); hai ảnh động từ `tools/brand/leo-talk.webp` (file nguồn KHÔNG nằm trong repo – cần chép vào trước khi sinh lại, thiếu thì giữ nguyên file đã sinh).
- Màn Buổi học 1–1 thiết kế lại (đợt 21): ảnh giáo viên luôn ở khung tròn cỡ cố định (luật chung `[data-ava] img` trong `teacher_room.css`; lỗi cũ: ảnh 440 px giãn đè lên bài học vì `.tr-say-ava`/`.tr-mini-ava` nằm ngoài `.tr-ava`). Bố cục: thanh đầu dính (‹ · chủ đề · Bước N) → dải 3 ô số liệu → thẻ Nhận xét (vòng điểm, sai → đúng) → bong bóng lời giáo viên → thẻ Bài học (trọng tâm + ví dụ chạm để nghe) → thẻ Nhiệm vụ (đáp án A/B/C hoặc ô viết, nút Gửi to, 🎙️, Bỏ qua) → ghi chú lưu hồ sơ. Hợp đồng DOM/ID với `vip.html` giữ nguyên; chi tiết ở APP_CODE_MAP mục "Thiết kế lại màn Buổi học 1–1 (đợt 21)".
- Test: `tools/test_teacher_persona.py` (trong `npm test`; từ đợt 19 có thêm kiểm tĩnh nhãn nút + lời chào 2 thứ tiếng + ảnh gốc Leo), `tools/e2e_teacher_voice.py` (đợt 19: kiểm nhãn nút Lily/Leo, 2 yêu cầu TTS en-US + vi-VN đúng giọng/tên/cách xưng, dùng cache khi nghe lại); `e2e_teacher_lesson.py`/`e2e_teacher_grammar.py` kiểm hàng `.tr-teach`.

### 4.4 Route WebApp và build

- `bot/system/live_webapp.py` đăng ký các route `/webapp/...` và `/api/...`; file này còn gọi đăng ký route 6000 từ.
- `tools/build.py` có `ROUTE_MAP` để đổi URL `/webapp/...` sang file tĩnh trong `www/webapp` khi build; đây không phải route API của Python.
- Thêm WebApp mới thường cần rà `bot/system/live_webapp.py`, `tools/build.py:ROUTE_MAP`, link/điểm mở trong `src/app.js` hoặc nơi gọi, và test tương ứng.
- `tools/build.py` copy `bot/webapp/` sang `www/webapp/`, chèn `inpage.js`, áp CSS theme (`bot/webapp/app-theme-{dark,light}.css`, `src/tokens.css`) và các patch JS. Không còn bước chép đè: file trong `bot/webapp/` chính là file được đóng vào APK.
- Với 6000 từ, nguồn duy nhất là `bot/webapp/vocab6000/` (trước đây `src/webapp_overrides/vocab6000/` ghi đè `index.html`, `modules/app.js` và thêm `home.js`, `learn.js`, `assets/css/skin.css`; các file đó đã được chuyển hẳn vào `bot/webapp/vocab6000/` và thư mục override đã xóa). Trang `/webapp/tu6000` là file tĩnh `www/webapp/vocab6000/index.html`; `bot/system/vocab6000_web.py` chỉ còn API `/api/v6/*`.

### 4.5 Giao diện chính

- `src/index.html` chứa DOM/shell và các ID mà `src/app.js`, CSS và E2E tests phụ thuộc.
- `src/app.js` điều khiển điều hướng 5 khu vực (Trang chủ, Học tập, Gia sư AI, Tiến độ, Cá nhân), màn con, kho bài, WebApp iframe, cài đặt và bridge.
- `src/tokens.css` là Design System tokens; `src/app.css` định nghĩa component/layout vỏ app. Quy ước từ 05/12/2026: **không đổi giá trị token cũ** (6000 từ và WebApp dùng chung) – muốn đổi giao diện app chính thì thêm biến mới (`--g-hero`, `--g-night`, `--sh-soft`…) và dùng trong `app.css`.
- Bố cục app chính (05/12/2026): mỗi màn một khối nổi bật (gradient) cho việc chính, nhóm chức năng đánh số/lưới ô; Học tập và Cá nhân có thanh nhảy mục `data-jump`. Trang chủ rút gọn 06/12/2026: chỉ khối chào + Bắt đầu học, thẻ ngữ cảnh khi có, Luyện nhanh, giáo viên, 2 bài gần đây – không còn kế hoạch/việc hôm nay hay lối vào 6000 từ (6000 từ ở Học tập). Chi tiết DOM: `context/APP_CODE_MAP.md` Mục 3.1.
- Học tập (07/12/2026 đợt 23): 3 nhóm đánh số **1 Luyện kỹ năng `#lSkills` · 2 Bài học AI `#lAi` · 3 Kho bài `#lLib`** (thanh nhảy mục 3 nút). Đã bỏ "Lộ trình mỗi ngày" `#lPath` (Bài theo trình độ, `#lPlan`/`#lReview`, thẻ **Từ vựng mỗi ngày** `#lVocab`, `.v6card`, `#lv6*`). Bảng Từ vựng (`Hubs.vocabSheet()`) mở từ ô Từ vựng `[data-vhub]` ở Trang chủ; Kế hoạch hôm nay/Ôn tập tổng hợp mở từ Tiến độ (`#pgHub [data-lp]`) và Trang chủ (`#ctaToday`, `#ctaReview`). Luyện kỹ năng còn 5 ô (không còn `menu:vocab`).
- Chưa có key: phần tử `[data-keyban]` ở Trang chủ/Học tập/Gia sư AI/màn bài học do `renderKeyBanners()` (`src/app.js`) vẽ và tự ẩn khi có key. Đừng đổi các ID `#keyWarn #learnKeyWarn #tutorKeyWarn #lessonKeyWarn` khi chưa rà `app.js`.
- `src/pretty.js` hiển thị nội dung tin nhắn/học liệu từ bot; `src/guide.js` là nguồn nội dung hướng dẫn; `src/ads.js` là logic AdMob phía frontend.
- Trước khi đổi DOM ID, `data-view`, `data-tile`, `data-cmd`, `data-webapp`, `data-guide`, `data-jump`, kiểm tra code và tests dùng chúng.

### 4.6 Dữ liệu cũ và tính tương thích

- SQLite, backup và các dữ liệu học đã tạo là dữ liệu người dùng; không thay schema/column/enum tùy tiện.
- README ghi rõ một số tên cũ như `users.telegram_id`, `vip_lessons.telegram_sent_at`, `telegram_voice`, `telegram_review` vẫn cần giữ để dữ liệu/backup cũ đọc được.
- Trước khi đổi schema: đọc `bot/system/learner.py`, `bot/system/backup.py`, các nơi query/insert/update liên quan và thiết kế migration có thể chạy trên database đã tồn tại.
- IDBFS, IndexedDB, localStorage là ba vùng lưu độc lập; xác định đúng vùng trước khi sửa backup/restore/xóa dữ liệu.

### 4.6b Trình độ khi nói chuyện với giáo viên Live (05/12/2026, A1 → C2 từ 06/12/2026)

- Hợp đồng: `POST /api/vip/teacher/live/setup` nhận thêm `client_context.live_level` ∈ `A1|A2|B1|B2|C1|C2` (tùy chọn). 07/12/2026: bỏ "Tự động" – WebApp luôn gửi một mức (lựa chọn riêng hoặc trình độ hồ sơ); giá trị khác/rỗng → `build_live_setup()` dùng trình độ hồ sơ (`profile_live_level`, mặc định A1).
- Thang ngôn ngữ: tiếng Việt chiếm ≈ A1 85 % → A2 65 → B1 40 → B2 20 → C1 5 → C2 0 % lời giáo viên. Số liệu nằm ở `LIVE_VI_SHARE` (máy chủ) và `LiveLevel.LEVELS[].vi` (WebApp) – sửa một nơi phải sửa nơi kia.
- Nguồn giá trị: `window.LiveLevel` trong `bot/webapp/live_teacher.js` – localStorage `english_coach_live_level` (lựa chọn riêng) và `english_coach_user_level` (bản sao `students.level` đọc từ `/api/vip/access` / `profile_settings`); không ghi vào SQLite, không đổi `students.level`, không ảnh hưởng backup/restore.
- `live_teacher.level_rule()` tạo khối "LEVEL AND LANGUAGE" (tỉ lệ, phân công tiếng Việt/tiếng Anh, độ dài câu, lượt nói mẫu; A1: tiếng Việt là ngôn ngữ dạy chính) đặt ở **cuối** system instruction, ưu tiên hơn mục 4 Master prompt, khối chủ đề/ngữ pháp và tùy chọn hỗ trợ ngôn ngữ đã lưu. `opening_text(level)` thêm lời nhắc tỉ lệ vào câu "[APP] SESSION START". Chỉ áp dụng kênh Live.
- Master prompt (`bot/system/prompts/live_teacher_master.txt`) mục 4 "Language selection" dùng cùng thang A1 → C2 cho kênh không có khối LEVEL AND LANGUAGE (kênh chữ; từ 07/12/2026 kênh Live luôn có khối này). Đây là thay đổi hành vi so với bản 05/12 (trước đó người mới được khuyên dùng "tiếng Anh đơn giản").
- `APP_LEVELS` (A1–C1, tool `set_learning_level`, đánh giá) không đổi; C2 chỉ có trong `LIVE_LEVELS` và `GRAMMAR_LEVELS`.

### 4.6c Học ngữ pháp với giáo viên A1–C2 (06/12/2026)

- Dữ liệu: `bot/webapp/teacher_grammar.js` (`window.TEACHER_GRAMMAR`, 64 chủ điểm, id `g-<lv>-…` cố định – đừng đổi vì nằm trong localStorage `tr_gram_recent_v1`).
- Hợp đồng: `client_context.conversation_topic.kind` nhận thêm `'grammar'` với `structure` (chuỗi một dòng, ngăn " | ") và `mistakes[]` ("sai → đúng"); `level` có thể là `C2`. `kind` lạ → `'talk'` như cũ. Kind `talk`/`roleplay` cho ra instruction y hệt trước (đã so sánh với bản trước khi sửa).
- `live_teacher.topic_rule()` → khối "GRAMMAR LESSON" 7 bước; dữ liệu app luôn qua `_q()` (ngoặc kép, cắt ngắn) – không bao giờ ghép thẳng thành chỉ dẫn. `APP_LEVELS` (A1–C1, dùng cho tool `level` và đánh giá) **không đổi**; C2 chỉ có trong `GRAMMAR_LEVELS`.

### 4.6d Giao diện phòng giáo viên / Buổi học 1–1 (06/12/2026)

- 06/12/2026 (đợt 5): mục ① Chọn cách học = hàng ["Trò chuyện với giáo viên theo chủ đề" `#trOpenTopics` · "Học ngữ pháp với giáo viên" `#trOpenGrammar`] rồi Buổi học 1–1 `#teacherStart` bên dưới (ID không đổi).
- Chỉ đổi trình bày phía WebApp (`vip.html` markup + `teacher_room.js/css`); logic học `teacherRun()`/`teacherStart()`/`teacherUpgrade()` trong `vip.html`, API `/api/vip/teacher/*`, `teacherState` (localStorage `english_vip_teacher_v3`) và SQLite **không đổi**.
- Ranh giới: `vip.html` tạo dữ liệu bước học rồi gọi `TeacherRoom.onLessonData(d, kind, input)` / `TeacherRoom.onLessonError(kind, e)`; `teacher_room.js` chịu trách nhiệm bố cục (nhận xét → bài học → nhiệm vụ). Ô trả lời `#trTaskBox` do `teacher_room.js` mở, nên `teacher_room.js` (và `teacher_topics.js` nó cần) phải nạp được. Chi tiết DOM: `context/APP_CODE_MAP.md` Mục 5.2.

### 4.7 Model Gemini / TTS

- **Từ 05/12/2026 model được chọn tự động** bởi `bot/system/model_registry.py` (xem 4.10). `bot/models.json` là hạt giống/dự phòng offline (seeds, family_rank, routed, deprecated, `legacy_until`, `features` → hồ sơ newest/lite, `thinking`, voices); `bot/env.example` chỉ còn là gợi ý.
- App vẫn giữ `_tune_gemini_models`, `GEMINI_ROUTED_TEXT`, `GEMINI_TTS_PREFERRED`, `GEMINI_TTS_LEGACY_UNTIL` trong `pyshims/app_runtime.py` làm lớp bảo vệ thứ hai; `tools/build.py` sinh `appTtsOrder` (danh sách dự phòng có cổng ngày) cho `vip.html` từ `models.json`.
- WebApp lấy model qua `window.AppWebView.models.pick(category, profile)`; danh sách cứng trong `vip.html`, `vip_lesson_core.js`, `live_translator.js`, `live_interpreter.js` chỉ là dự phòng khi chạy ngoài app.
- Khi thay model: kiểm tra `bot/models.json`, `bot/system/model_registry.py`, `ai.py`, `tts.py`, `live_model_registry.py`, `live_audio.py`, `pyshims/app_runtime.py`, `tools/build.py` và `tools/test_model_registry.py`, `tools/test_models.py`.

### 4.8 Hợp đồng RPC worker và phục hồi

- `Server.rpc(type, payload, transfer, timeoutMs)` (`src/app.js`): mặc định `call` 60 s, `http` 180 s, `update` 300 s, API AI 300 s, `import_db` 180 s, `export_db`/`models_refresh` 120 s, `test_image` 180 s. Hết giờ → reject "Gia sư chưa trả lời sau N giây…", phản hồi muộn bị bỏ qua.
- `worker.js` `mainThreadRequest` hết giờ `meta.timeout_ms + 15 s` (mặc định 180 s) → `{error:'timeout'}`.
- Worker chết sau ready (`onerror`/`fatal`) → reject mọi lời chờ, tự tạo Worker mới tối đa 2 lần/10 phút; lần 3 hiện sheet "Gia sư gặp lỗi — Khởi động lại". `onReady` có cờ `readyOnce` để không gắn lại listener/không chạy lại `/start`.
- Lưu bền: interval 15 s chỉ `syncfs` khi chữ ký mtime/size trong `/app/bot/data` đổi; flush khi `pause`/`pagehide`/ẩn app; `import_db` luôn `syncfs`.

### 4.9 Sao lưu và khôi phục

- `.eatbackup` = ZIP chuẩn (`src/backup_pack.js`, không dependency): `manifest.json` (`format: eatbackup`, `format_version: 1`, build, số bản ghi, `include_audio`), `englishbot.db`, `idb/<tên DB>.json` + `blobs/…` cho Blob/TypedArray, `localStorage.json` **trừ** key/token/secret (lọc cả khi xuất lẫn khi nhập). Định dạng mới hơn → yêu cầu cập nhật app.
- Nhập: `.db` → đường cũ; ZIP → `import_db` trước (lỗi thì dừng, chưa đụng IndexedDB) → IndexedDB `put` gộp (không xóa bản ghi không có trong file; DB trên máy mới hơn → bỏ qua phần đó) → localStorage gộp → khởi động lại.
- `app_runtime.import_db`: `PRAGMA integrity_check`, bắt buộc bảng `students`/`vocab`, `backup.backup_now('preimport')`, ghi đè, reset cờ schema của mọi `system.*`, chạy lại các `init_db`; lỗi → khôi phục bản `preimport`.
- Cá nhân → "Dung lượng & dữ liệu": chỉ đọc kích thước (`storage_info`, `navigator.storage.estimate`, `EatBackup.idbUsage`); "Dọn audio bài cũ" chỉ xóa store `audio` của `english_coach_vip_audio` sau xác nhận 2 bước, nội dung bài giữ nguyên, mở lại bài hiện "Tạo lại audio".
- Cá nhân → Hồ sơ/Học tập: đổi trình độ, mục tiêu, giáo viên, cách sửa lỗi, hỗ trợ tiếng Việt, mục tiêu mỗi ngày, nhắc ôn, tự phát audio, bản dịch qua RPC worker `set_profile` (đọc: `profile_settings`). Chỉ nhận mã trong `PROFILE_CHOICES` (`pyshims/app_runtime.py`) và ghi CÙNG giá trị/bảng như callback `setlevel/setgoal/setcorrection/setsupport/setteacher/setdaily/setnotify/setaudio/settranslation` của `bot/commands/settings.py`; đổi một bên phải đổi cả bên kia. Trình độ mới ≥ mục tiêu → `set_profile` tự nâng mục tiêu một bậc. Trang `api-key.html` chỉ ghi localStorage `english_coach_gemini_keys` (tự kiểm tra key bằng ListModels, không tốn token); `?back=` nhận khóa cũ hoặc đường dẫn `/webapp/…` cùng gốc + `from=` để quay lại đúng trang sau khi nạp key.

### 4.10 Model registry

- `model_registry.py`: ListModels (≤ 5 key, phân trang), phân loại text/tts/live/live_translate/transcribe/transcribe_live/image/embedding, xếp hạng mới nhất trước, hồ sơ `newest`/`lite` theo tính năng, Search ≤ 1 request/24 giờ, ID phải qua `models.get`, cache bảng SQLite `app_model_registry` (TTL 12 giờ), offline → cache → seeds, `GEMINI_MODEL_PIN_<LOAI>`, đánh dấu không khả dụng 6 giờ, `apply_to_config()`.
- Worker `call`: `models`, `models_refresh`, `models_report`; message ra `models`. `AppHost.models` / `AppWebView.models` (`pick/first/info/report/ready`).
- Audio bài học: dò model chỉ bằng ListModels/models.get; TTS bài học đúng 1 request với model đứng đầu `newest`; lỗi không lùi model/key.

### 4.11 AI async và quota

- `bot/system/plan_driver.py` chạy "kế hoạch thử" dùng chung cho bản đồng bộ (`requests`) và async (`pyodide.http.pyfetch`, `app_runtime._install_async_ai`, tắt bằng `APP_ASYNC_AI=0`). Chuỗi lỗi của hai bản giống nhau (`Gemini HTTP <mã>: …`).
- `_attempt_loop`: 429 nghỉ cặp (model, key) hoặc cả key, key sai bỏ ngay, trần `min(số key × 2, 6)` lần (`GEMINI_MAX_ATTEMPTS`), 404 lùi model không tính trần; `thinkingLevel=low` chỉ cho model hỗ trợ; `maxOutputTokens` 4096 cho tác vụ ngắn.
- Đếm lượt: bảng `app_ai_usage(day, feature, model, ok, fail)` (60 ngày, chỉ số đếm) + localStorage `app_ai_usage_js` cho WebApp; worker `call` `ai_usage`.

### 4.12 Schema mới (chỉ thêm, idempotent)

- Bảng mới: `app_model_registry`, `app_ai_usage` (`CREATE TABLE IF NOT EXISTS`).
- `shared_lessons` thêm cột nullable `audio_main_path`, `audio_timeline_json`, `audio_format` (`ALTER TABLE … ADD COLUMN` có kiểm tra `PRAGMA table_info`). Bài kho hợp lệ khi có ảnh + (audio en+vi **hoặc** `lesson_main.wav`). Timeline do WebApp căn rồi lưu qua `POST /api/lesson/{id}/timeline`.
- 07/12/2026 (Learning Hub): `learning_activity_events` (UNIQUE(chat_id,event_id) + chỉ mục duy nhất từng phần (chat_id,source_module,source_ref) khi source_ref ≠ ''), `learning_module_state`, `learning_plans` (UNIQUE(chat_id,plan_date)), `learning_plan_tasks` (UNIQUE(plan_id,task_key)), `learning_plan_settings`. Tạo trong `learner.init_db()` qua `learning_hub.ensure_schema(c)`; cờ `_SCHEMA_READY` được `app_runtime._reset_schema_flags()` đặt lại khi nhập DB.
- Không đổi tên/xóa bảng, cột, enum, object store, key localStorage nào.

### 4.13 Bảo mật vỏ app

- CSP trong `src/index.html` và 7 trang WebApp (xem `APP_CODE_MAP.md` 10.6). `nativeHttp` chỉ cho `https://api.cloudflare.com`, `https://docs.google.com`.
- Log `[py]`, `Chat.noteError`, báo cáo lỗi đi qua `redactSecrets()` (AIza…, `?key=`, `access_token=`, `token=`, `Bearer`). Kiểm tra key dùng header `x-goog-api-key`, không đặt key trên URL.

### 4.14 Gói Pyodide và tài nguyên Android

- `tools/build.py` `PYODIDE_FILES` quyết định file Pyodide nào vào APK; mỗi gói `loadPackage` (kể cả phụ thuộc trong `pyodide-lock.json`) phải có file trong danh sách (`tools/test_packaging.py` kiểm tra). `ssl`/`libopenssl` đã bỏ: requests/urllib3 trên Pyodide gửi HTTPS qua fetch của trình duyệt; không thêm `import ssl` vào mã Python.
- Splash: `Theme.SplashScreen` (core-splashscreen) với nền màu + `@mipmap/ic_launcher_foreground`; icon mipmap là WebP lossless. Build Gradle sau thay đổi này **CHƯA XÁC MINH** (container không có Android SDK).

## 5. Các tài liệu hiện có: mức độ tin cậy và cách dùng

| File | Cách dùng |
|---|---|
| `README.md` | Tổng quan kiến trúc, cấu trúc, build, kiểm thử và hợp đồng tích hợp. Đọc khi bắt đầu dự án; đối chiếu code nếu có điểm khác. |
| `docs/UI_REDESIGN_REPORT.md` | Mô tả giao diện sau đợt redesign 04/12/2026 và **đợt 2 (05/12/2026, mục 11 cuối file)**; hữu ích cho navigation, DOM, tính năng và tests. Đây là báo cáo theo thời điểm, không phải luật bất biến. |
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

**Từ đợt 24, Luyện nói / nghe / viết / Kiểm tra là trang WebApp riêng** (mục 4.19): sửa giao diện/luồng ở `bot/webapp/<kỹ năng>.js` + `practice_core.js`, sửa chấm điểm/API ở `bot/system/practice_web.py`; `bot/commands/*.py` chỉ còn là nguồn đề (`_new_challenge`, `_generate`) và đường chat cũ (vỏ app không còn đi vào).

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
- `bot/webapp/vip.html`, `live_teacher.js`, `teacher_room.js`, `teacher_topics.js`, `teacher_grammar.js`, `teacher_room.css`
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
- Python: `bot/system/vocab6000.py`, `vocab6000_smart.py`, `vocab6000_ai.py`, `vocab6000_pron.py`, `vocab6000_web.py` (chỉ API `/api/v6/*`), `vocab6000_smart_web.py`, `bot/commands/vocab6000.py`
- Frontend: `bot/webapp/vocab6000/` (chỉ các module/page liên quan)
- Vỏ giao diện: `bot/webapp/vocab6000/modules/app.js` (router, thanh tab, Luyện tập, Cài đặt), `modules/home.js`, `modules/learn.js`, `assets/css/skin.css` (lớp giao diện phủ trên `app.css`)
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

# Trang Luyện nói / nghe / viết / Kiểm tra + nút Back (đợt 24; cần `python3 tools/build.py bot` trước)
python3 tools/e2e_practice.py
python3 tools/e2e_speaking_menu.py
python3 tools/e2e_back_button.py

# Bộ test nhanh không cần trình duyệt (py_compile, node --check, runtime Pyodide, registry, quota,
# timeout RPC, sao lưu, audio, bảo mật, UX, đóng gói) — CI chạy trước Capacitor sync
npm test            # = bash tools/test_all.sh

# Trình duyệt (Playwright): sao lưu, audio bài kho, UX
python3 tools/e2e_backup.py
python3 tools/e2e_warehouse_audio.py
python3 tools/e2e_ux.py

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
| `tools/build.py` | File build trọng yếu; mọi thay đổi cần kiểm tra ROUTE_MAP, patch, theme, đóng gói, env scrubbing. |
| `src/index.html` | Không tùy tiện đổi ID/data-* hooks; có thể thay giao diện khi đồng bộ `app.js` và tests. |
| `src/tokens.css` | Design tokens chung; thay đổi có thể ảnh hưởng toàn app và WebApp theme. |
| `bot/system/learner.py` + schema DB | Bảo vệ dữ liệu học; migration bắt buộc khi schema thay đổi. |
| `capacitor.config.json` + Gradle/Manifest | Bảo vệ app ID, scheme, plugin, permission và build configuration. |

## 10. Hướng dẫn giao việc cho AI khi sửa code

Dán nguyên chỉ thị sau vào đầu yêu cầu sửa app:

> Đọc `context/AI_CONTEXT_CORE.md` trước. Chỉ đọc các file thuộc đúng nhóm chức năng và dependency trực tiếp được chỉ ra trong tài liệu; không nạp toàn bộ repository. Trước khi sửa, hãy truy vết definition → call sites → API/bridge → build → tests. Phân biệt source thật với file sinh tự động. Không sửa `www/`, bot.zip, APK/AAB hoặc output build trực tiếp. Bảo toàn các hợp đồng Worker/App Runtime/WebApp bridge, database cũ, route và DOM hooks. Không thay đổi file ngoài phạm vi trừ khi có dependency được chứng minh. Sau sửa, chạy test nhỏ nhất phù hợp và báo rõ file đã đọc, file đã sửa, test đã chạy, test chưa chạy và rủi ro còn lại.

---

## Ghi chú kiểm chứng

- Cấu trúc dự án, `README.md`, `tools/build.py`, `pyshims/app_runtime.py`, `src/worker.js`, `src/app.js`, `src/inpage.js`, route đăng ký và tài liệu UI đã được đối chiếu trực tiếp với source ZIP tại thời điểm tổng hợp.
- `docs/UI_REDESIGN_AUDIT.md` là audit trước redesign, trong khi `docs/UI_REDESIGN_REPORT.md` mô tả kết quả sau redesign; không trộn hai trạng thái giao diện.
- Cập nhật 05/12/2026: đã xác minh trực tiếp trong source rằng `tools/build.py` không còn bước chép `src/webapp_overrides/`, output `www/webapp/` trước/sau khi bỏ override giống nhau (trừ thay đổi giao diện có chủ đích), và 34 màn của trang 6000 từ chạy không lỗi JS/không tràn ngang ở 375px (sáng/tối) trên trình duyệt desktop. Chưa chạy trên thiết bị Android thật — CHƯA XÁC MINH trên APK.
- Những phần không thể xác nhận chỉ từ source ZIP (ví dụ runtime thật trên mọi thiết bị Android, Gemini key thật, quảng cáo production và build release trên CI) phải được kiểm tra riêng trên thiết bị/môi trường phát hành.

### 4.15 Chữ "Gemini" trên giao diện (06/12/2026)

- Văn bản người dùng nhìn thấy (tiêu đề, thông báo, lỗi tiếng Việt, Hướng dẫn) dùng "API key", "AI", "AI của Google", "giọng đọc AI" thay cho "Gemini".
- **Giữ "Gemini"** ở: chính sách quyền riêng tư (`src/privacy.html`, `docs/privacy-policy.md`, trang Play), mục quyền riêng tư của `src/guide.js`, hình mô phỏng màn Google AI Studio trong `guide.js` (đúng chữ Google hiển thị), tên model/ID, URL, khóa localStorage (`english_coach_gemini_keys`), tên hàm (`friendlyGeminiError`, `checkGeminiKey`…), log, prompt gửi model và chuỗi lỗi kỹ thuật mà logic/test so khớp (`Gemini HTTP <mã>`, `Gemini thất bại`/`Gemini JSON thất bại` trong `ai.py` ↔ `app_runtime.py`).
- `tools/build.py` `JS_PATCHES['vip_lesson_core.js']` so khớp nguyên văn câu `no_model` trong `bot/webapp/vip_lesson_core.js` – sửa câu đó phải sửa cả hai nơi (STRICT_PATCHES dừng build nếu lệch).

### 4.16 Gói PRO (06/12/2026)

- Chỉ ở vỏ app: `src/premium.js` → `window.AppPro` (nạp trước `app.js`). Python/`billing.py`/SQLite **không đổi** (app_runtime vẫn cấp VIP nội bộ).
- Khóa theo lượt (đợt 22): 3 tính năng – `teacher` (kênh Live `teacher_live`), `voice` (`voice_live`, Hội thoại Live) mỗi tính năng `freeLimit` = **10 lượt**, và `interp` (Phiên dịch Live độc lập, `translator.html` → `/api/vip/translator/start|end`) `freeInterp` = **2 lượt**; mỗi tính năng mỗi chu kỳ `cycleDays` = **30 ngày** (theo tháng, bắt đầu từ lượt đầu tiên; trước đợt 22 là 14 ngày). Thêm kênh Live mới → thêm vào `CHANNEL_FEATURE` (kênh lạ bị tính là `teacher`). Phụ đề song ngữ bật trong buổi Hội thoại Live KHÔNG tính là Phiên dịch. Số lượt còn lại: `AppPro.quota(feature)` → `{used, limit, left, resetAt}` (hàm nội bộ `quotaOf`; `limit` theo `limitOf(feature)`) → hiện trên thẻ giáo viên, ô Hội thoại Live, ô Phiên dịch và tab Cá nhân.
- **Luyện thi IELTS & SAT chỉ dành cho PRO (đợt 22)**: `LOCKED.exam` + `AppPro.isLocked('exam')` + `AppPro.requirePro('exam')`; chặn ở vỏ (`src/app.js` `examBlocked(url)` trong `WebApp.open`/`mapWebAppUrl`, huy hiệu 👑 ở `src/index.html`) **và** ở trang (`bot/webapp/exam.js` hiện màn khóa + `exam.css`, gọi `AppWebView.pro` của `src/inpage.js`). Không có lượt dùng thử. Van an toàn: biến build `PRO_LOCK_EXAM=0` (→ `app.config.json.pro.lockExam=false`) mở lại cho mọi người. Lưu ý: bản build chưa có `REVENUECAT_ANDROID_KEY`/Google Play thì không ai là PRO → Luyện thi bị khóa với tất cả.
- Lưu: localStorage `app_pro_quota_v1`, `app_pro_state_v1`; `backup_pack.js` coi `^app_pro_` như khóa bí mật (không xuất/nhập).
- Cấu hình: `tools/build.py write_app_config()` → `app.config.json.pro = {rcKey, entitlement, freeLimit, freeInterp, cycleDays, freeTeacherMin, freeSessionMin, freeInterpMin, lockExam}` từ biến build `REVENUECAT_ANDROID_KEY`, `PRO_ENTITLEMENT`, `PRO_FREE_LIMIT` (10), `PRO_FREE_INTERP` (2), `PRO_CYCLE_DAYS` (30), `PRO_FREE_TEACHER_MIN` (4), `PRO_FREE_SESSION_MIN` (4), `PRO_FREE_INTERP_MIN` (0), `PRO_LOCK_EXAM` (1) (workflow Android đã khai báo).
- Máy chủ đếm lượt (`tools/pro-quota-worker`): thêm cột `interp` (DB cũ chạy `ALTER TABLE pro_quota ADD COLUMN interp INTEGER NOT NULL DEFAULT 0;`), `FREE_INTERP=2`, `CYCLE_DAYS=30`; `view` trả `limits`; app gọi `/api/vip/translator/start|end` qua `premium.js` (`TR_START`/`TR_END`) – API cục bộ `translator_start_api`/`translator_end_api` trong `bot/system/live_webapp.py` chỉ trả `{ok:true, session_id}` để vỏ app đếm lượt. Server cũ không biết `interp` → số đếm Phiên dịch trên máy bị reset mỗi lần đồng bộ: nên cập nhật máy chủ cùng lúc.
- Thanh toán: plugin Capacitor `Purchases` (RevenueCat) – chỉ dùng khi `Capacitor.isPluginAvailable('Purchases')` và có `rcKey`; quyền PRO = entitlement đang active; package `$rc_monthly/$rc_three_month/$rc_six_month/$rc_annual` khớp `PLANS[].rcPackage`. Plugin **chưa có trong package.json** – build có plugin CHƯA XÁC MINH.
- PRO bật → `Ads.setPremium(true)` (tắt quảng cáo). `AppPro.devGrant/devResetQuota` chỉ chạy ngoài app Android (thử trên trình duyệt).
- Đề xuất kinh doanh, bảng giá, checklist bật thanh toán: `docs/GOI_PRO_DE_XUAT.md`.
- Chống lách (06/12/2026 đợt 9): đồng hồ một chiều `clock()` (lastSeen, giờ máy chủ khi vừa đồng bộ), `isPro()` trên Android chỉ tin `source ∈ {refresh,purchase,restore,listener}` + `checkedAt` ≤ 3 ngày + có `rcKey`; hoàn lượt ≤ 3/chu kỳ; `SessionTimer` giới hạn buổi miễn phí `freeMin(feature)` phút (postMessage `{type:'app-pro-timeup'}` tới `#waFrame`, `live_teacher.js` lắng nghe và gọi `end()`, 20 s sau `AppHost.closeWebApp()`); `beforeApi` là **async** (app.js `await`).
- Máy chủ đếm lượt tùy chọn: `tools/pro-quota-worker/` (Worker + D1, `POST /v1/quota` action status/consume/refund, `X-App-Key`), cấu hình `pro.quotaUrl/quotaKey` từ `PRO_QUOTA_URL`/`PRO_QUOTA_KEY`; mã máy = SHA-256(`eat-pro-v1|vn.englishcoach.aitutor|` + ANDROID_ID) từ plugin gốc `DeviceIdentity` (`android/.../DeviceIdentityPlugin.java`, đăng ký trong `MainActivity`). Chưa đối chiếu được máy chủ ở lần cài này (hoặc > 2 ngày) → 503 `pro_unverified`. CSP `connect-src` có `https://*.workers.dev`; tên miền khác do `build.py csp_allow_quota()` thêm. `render_privacy()` thêm dòng RevenueCat/máy chủ đếm lượt khi bật. Test: `tools/test_pro_worker.mjs` (trong test_all), `tools/e2e_pro_exploits.py`.

### 4.17 Luyện thi & Ngữ pháp (07/12/2026)

- Trang tĩnh độc lập, không có route API mới: `bot/webapp/exam.html` (`/webapp/exam`) và `grammar.html` (`/webapp/grammar`), đăng ký ở `tools/build.py:ROUTE_MAP`, `src/app.js:ROUTES`, `bot/system/live_webapp.py` (trả file). AI gọi thẳng Gemini bằng key trên máy qua `exam_core.js` (`window.EX`), giống `vip.html`.
- `vip.html` chỉ còn phòng giáo viên: không có `teacher=1`/`mode=teacher` → chuyển sang `exam.html`; `mapWebAppUrl` trong `src/app.js` cũng chuyển link cũ.
- API key: tối đa 3 (`KEY_MAX` của bảng `KeySheet` trong `src/app.js` và `MAX_KEYS` trong `api-key.html` – giữ hai số khớp nhau; `appKeys()` và `EX.keys()` cắt `slice(0, 3)`). Không tự xóa key thừa của người dùng cũ – bảng/trang API key cảnh báo.
- Quản lý API key là **bảng trượt của vỏ app** (`KeySheet`, 07/12/2026 đợt 16). Trang WebApp mở bảng này bằng `AppWebView.openKeys(tên trang)` → `AppHost.openKeys({from})`; trả `false` (ngoài app) thì trang tự chuyển `/webapp/api-key.html?back=…` như cũ. Bảng đóng sau khi đổi key → vỏ app tải lại trang trong khung.
- `AppHost.openTile('menu:<tên>')` (mới): WebApp mở một mục chat của gia sư (đóng WebApp rồi `Chat.tile`). Chỉ nhận mã khớp `^menu:[a-z_]+$`.
- Chi tiết file/khóa lưu trữ: `context/APP_CODE_MAP.md` Mục 5.4–5.5.

### 4.18 AI Learning Brain – Learning Hub (07/12/2026)

- Lõi: `bot/system/learning_hub.py` (không import UI, không gọi AI) + `bot/system/learning_hub_web.py` (route `/api/learning/{activity,state,overview,review,report,plan,plan/task,plan/explain,settings}`, đăng ký cuối `live_webapp.add_routes`). Người học luôn là `config.LOCAL_USER_ID`; `chat_id`/`user_id` client gửi bị bỏ qua (trả `ignored_fields`).
- Event chung (`record_activity`): whitelist `source_module/activity_type/skill/outcome/target_type`, điểm giữ thang gốc (`score` bắt buộc kèm `max_score`), `occurred_at` giây (mili giây tự đổi, chỉ nhận 30 ngày qua), metadata whitelist ≤ 2 KB (bỏ khóa audio/token/transcript…). Trùng `event_id` hoặc `(source_module, source_ref)` → `ok + duplicate`, không ghi thêm. Lỗi dữ liệu → 400 `{ok:false,error,message,field}`.
- Nguồn event: chỉ module KHÔNG có bảng SQLite riêng – Ngữ pháp WebApp (`grammar.js record()` + placement, ảnh chụp `grammar_progress_v1` qua `/api/learning/state`), Luyện thi (`exam.js finishExam()` → `EX.learning()` trong `exam_core.js`, sau khi history + review đã lưu; SAT R&W = skill `reading`, Math = skill `math` không phải kỹ năng tiếng Anh). Các module có bảng kết quả sẵn (vocab/grammar chat, nghe, nói, viết, bài học, Teacher Live, 6000 từ `v6_daily`/`v6_progress`) được đọc bằng ADAPTER – không phát event thêm để tránh đếm đôi; không ghi `skill_evidence`/`skill_profile`.
- Client: `bot/webapp/learning_events.js` (`window.LearningEvents`: lưu hàng chờ trước rồi gửi, retry cùng event_id, tối đa 8 lần, 400 → bỏ). Nạp trong `grammar.html`, `exam.html` trước `exam_core.js`.
- Ôn tập tổng hợp (`get_review_queue`): `review_coach.due_counts` (/ontap), `v6_progress` đến hạn, ảnh chụp Ngữ pháp, lỗi/khái niệm teacher_memory mà /ontap không xử lý (→ Gặp giáo viên), `lesson_review_queue` 14 ngày, kỹ năng yếu (`skill_profile` ≥ 3 lần chấm, < 55), IELTS phần band thấp nhất (đề xuất). Mỗi nguồn cô lập lỗi; không đổi lịch SRS/FSRS; deep link chỉ là route đã xác minh: `/webapp/...`, `cmd:/ontap`, `tile:menu:<x>`.
- Kế hoạch hôm nay (`build_daily_plan`): xác định, không cần Gemini; trọng số `PLANNER_WEIGHTS` review 40/weak 30/goal 20/new 10; 3–5 task, dung sai max(2 phút, 10 %); một plan/ngày; gọi lại không trùng; mục mới đến hạn được thêm nếu còn thời lượng, nếu không trả `missing_due`; "Tạo lại" giữ task completed/skipped; task completed không bị đặt lại. Hoàn thành = event của module, bằng chứng adapter (lượt nói/nghe/viết/bài học/ôn 6000 từ/phiên /ontap sau khi tạo task) hoặc người dùng tự đánh dấu (`completed_event_id='manual'`). Mở task chỉ chuyển `in_progress`. Thời lượng/ngày lưu ở `learning_plan_settings` (mặc định đọc `students.daily_minutes` nếu thuộc 10/15/20/30/45/60) – không ghi `students.daily_minutes` hay `user_settings.daily_goal`.
- "Vì sao kế hoạch này?" (`POST /api/learning/plan/explain`): tùy chọn, `ai.generate` với dữ liệu kế hoạch; câu trả lời chứa mã CEFR/con số không có trong dữ liệu → bỏ, dùng câu xác định. Thiếu key/hết quota/offline → câu xác định.
- Hồ sơ năng lực: `skill_profile.score` (0–100, trung bình trượt outcome 85/60/30) – không phải CEFR; confidence `insufficient <2 · low 2–3 · medium ≥4 & ≥2 ngày · high ≥8 & ≥3 ngày`; ẩn điểm khi insufficient; `assessed_level` luôn null (app chưa có placement tổng thể), kết quả kiểm tra ngữ pháp ghi riêng ở `assessments` (phạm vi ngữ pháp).
- Tương thích: `dashboard()` không đổi; `insights()` thêm field `learning` (chỉ đọc). Vỏ app: `LearnHub` trong `src/app.js` (sheet Kế hoạch/Ôn tập/Báo cáo, `#pgHub` ở Tiến độ (đợt 23: `#lPlan/#lReview` ở Học tập đã bỏ), `#ctaToday` mở hoạt động tiếp theo của kế hoạch – không có kế hoạch thì vẫn `menu:lesson`; `#ctaReview` mở Ôn tập tổng hợp). Listener `data-lp`/`data-lp-task` riêng (capture), không đổi bộ delegation chính.
- Test: `tools/test_learning_hub.py` (trong `npm test`), mục cuối `tools/test_pyodide.mjs`, `tools/e2e_learning_hub.py` (trình duyệt). Chi tiết triển khai: `docs/AI_LEARNING_BRAIN_IMPLEMENTATION.md`; audit: `docs/AI_LEARNING_BRAIN_AUDIT.md`; đặc tả: `docs/specs/01_SPEC_AI_LEARNING_BRAIN.md`.

### 4.19 Trang Luyện nói / nghe / viết / Kiểm tra (07/12/2026 – đợt 24)

- Mỗi kỹ năng là một trang WebApp: `bot/webapp/{speaking,listening,writing,quiz}.html|js`, dùng chung `practice_core.js` (`window.PX`), `practice.css`, `exam_core.js` (`EX`), `exam.css`, `learning_events.js`. Mở bằng `SKILL_PAGES` trong `src/app.js` (đường vào: thẻ Học tập `data-tile`, ô Trang chủ, `tile:menu:*` của kế hoạch hôm nay, `AppHost.openTile`, nút trong tin cũ) + `ROUTES` (`src/app.js`) + `ROUTE_MAP` (`tools/build.py`).
- API Python `bot/system/practice_web.py` (đăng ký trong `live_webapp.add_routes`, không VIP): `GET /api/practice/overview`, `POST /tts`, `/speaking/new|evaluate`, `/listening/new|answer`, `GET /listening/history`, `/writing/new|submit`, `/quiz/start|progress|finish`, và (đợt 24b) `GET /library?skill=`, `POST /open {skill,id,mode}`, `GET /review?skill=&id=`. Đáp án câu nghe chỉ trả sau khi trả lời; đáp án Kiểm tra có trong dữ liệu (tự luyện). Lỗi: `{ok:false,error,message}` tiếng Việt, không lộ lỗi thô.
- Dữ liệu vẫn nằm ở các bảng cũ (`speaking_turns`, `listening_attempts`, `writing_attempts`, sessions `quiz`), nên Learning Hub dò hoàn thành như trước. **Kho bài không còn nhận mục mới** từ 4 kỹ năng này.
- Không còn ô "Chat với gia sư" / "Đóng vai" ở vỏ app; handler Python (`menu:chat`, `menu:roleplay`, `/chat`, `/roleplay`) giữ nguyên để tin cũ không vỡ, nhưng vỏ app chuyển `menu:chat|roleplay` sang `/webapp/vip?teacher=1&tab=chat|roleplay`.
- **Kho bài (đợt 24b)**: đề/bài do AI tạo luôn được giữ — nói/nghe/viết ở bảng DB sẵn có (`speaking_challenges`, `listening_lessons`, `writing_challenges` + bảng lượt), bộ Kiểm tra ở JSON `DATA_DIR/practice_state/quiz_sets.json` (24 bộ gần nhất, nhóm theo `base`), ảnh Mô tả hình ảnh ở `DATA_DIR/practice_images/speaking_<id>.bin`; tất cả dưới `DATA_DIR` nên được `worker.js` đồng bộ IDBFS. `open` với `mode=resume|redo`: làm lại KHÔNG gọi AI (dùng lại đề/audio/ảnh); nghe tiếp tục không được gọi `start_listening_attempt` trên lượt đang `active` (nó đặt lại `current_index`). Lượt làm lại chưa làm gì không đổi trạng thái `done` của bài. Back không hỏi xác nhận: tự lưu rồi thoát.
- Test: `tools/test_practice_web.py` (165), `tools/e2e_practice.py` (74), `tools/e2e_speaking_menu.py` (31), `tools/e2e_back_button.py`. Chi tiết DOM/luồng: `APP_CODE_MAP.md` mục 5.6.
