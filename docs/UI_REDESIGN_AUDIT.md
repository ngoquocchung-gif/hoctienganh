# UI Redesign – Audit (Giai đoạn 0)

Ngày: 04/12/2026 · Phạm vi: toàn bộ giao diện English AI Tutor (Android, Capacitor + WebView + Pyodide).
Trạng thái trước khi sửa: `tools/build.py bot` OK, `tools/e2e.py` 21/21.

---

## 1. Kiến trúc giao diện hiện tại

```
index.html (vỏ app, 1 trang)
├── #boot                    màn khởi động (Pyodide nạp bot)
├── header.appbar            #btnBack · #viewTitle · #status · #topProg
├── main#views
│   ├── #vHome               Trang chủ (dài: 4 CTA + 6 kỹ năng + 2 thẻ GV + 4 ô AI + Luyện thi + 6 ô "Của bạn")
│   ├── #vLesson > #screen   màn học (tin nhắn bot → Pretty.full: hero, thẻ, lựa chọn, nút)
│   ├── #vLibrary            Kho bài (tìm + chip kỹ năng, nhóm theo ngày)
│   ├── #vGuide              Hướng dẫn (guide.js, 15 mục)
│   └── #vSettings           Cài đặt (tên, key, Cloudflare, nhắc học, QC, an toàn, sao lưu)
├── #fab / #composer (#input, #btnSend, #btnMic) / #recBar   trả lời gõ/nói
├── nav#tabbar (4 tab)       Trang chủ · Bài học · Kho bài · Cài đặt
├── #sheet                   bottom sheet (onboarding, báo cáo, alert)
├── #webapp (#waFrame, #waClose, #waReport, #waReload)   khung WebApp toàn màn
└── #toast
```

* `src/app.js` – một IIFE: `Server` (worker Pyodide), `Store` (IndexedDB kho bài), `Chat` (tile/command/press/sendText/sendVoice), `Lesson`, `Answer`, `Home`, `Library`, `UI.show(view)`, `Recorder`, `ROUTES`/`WebApp`, `window.AppHost` (API cục bộ cho iframe), `Bridge`, `Report`, `Notify`, `renderSettings`, `onboarding`, nút Back Android.
* Điều hướng Trang chủ bằng **event delegation** trên `#vHome`: `[data-tile]` → `Chat.tile()`, `[data-cmd]` → `Chat.command()`, `[data-webapp]` → `WebApp.open()`, `[data-guide]` → Hướng dẫn.
* `src/pretty.js` biến tin nhắn bot (HTML/Markdown + inline keyboard) thành màn học; `src/guide.js` dữ liệu Hướng dẫn; `src/ads.js` AdMob (banner, xen kẽ, thưởng, app-open, native trên Trang chủ `#nativeSlot`); `src/inpage.js` tạo `window.AppWebView` cho iframe.
* WebApp (`bot/webapp/*.html`) được `tools/build.py` chép sang `www/webapp`, đổi đường dẫn theo `ROUTE_MAP`, chèn `inpage.js` và CSS phủ `bot/webapp/app-theme-{dark,light}.css`.
* 6000 từ: router của app nằm thẳng trong `bot/webapp/vocab6000/modules/app.js` (+ `home.js`, `learn.js`, `assets/css/skin.css`). Không còn lớp ghi đè `src/webapp_overrides/`; trang được mở dạng file tĩnh trong `www/`, Python chỉ phục vụ `/api/v6/*`.

## 2. Danh sách chức năng (đã đối chiếu với mã)

| Nhóm | Chức năng | Điểm vào hiện tại | Cơ chế |
|---|---|---|---|
| Bài học | Bài học hôm nay | Trang chủ CTA | `data-tile=menu:lesson` |
| | Tiếp tục bài | Trang chủ (khi có `Chat.screen`) | `#ctaResume` → view lesson |
| | Ôn tập đến hạn | Trang chủ (khi `due.total>0`) | `data-cmd=/ontap` |
| | Tin gia sư tự gửi | Trang chủ `#inbox` | `Chat.unseen` |
| Kỹ năng | Từ vựng · Ngữ pháp · Nghe · Nói · Viết · Kiểm tra | Trang chủ 6 ô | `menu:vocab/grammar/listening/speaking/writing/quiz` |
| | Đóng vai (Roleplay) | Chỉ qua Luyện nói → 👑 Đóng vai | `menu:roleplay` |
| 6000 từ | Lộ trình 300 ngày, Mindmap, 30 chủ đề, 28 công cụ | Trang chủ `#ctaV6` | WebApp `/webapp/tu6000/` |
| Giáo viên AI | Gặp giáo viên (Lily, 116 chủ đề, Live) | Trang chủ thẻ | `/webapp/vip?teacher=1` |
| | Hội thoại Live | Trang chủ thẻ | `/webapp/voice` |
| | Chat với gia sư | Trang chủ ô | `menu:chat` |
| | Phiên dịch Live | Trang chủ ô | `/webapp/translator` |
| | Kho bài AI (Học hôm nay VIP) | Trang chủ ô | `/webapp/hoc-homnay` (3 tab: today/mine/create) |
| | Tạo bài & hình ảnh | Trang chủ ô | `/webapp/taobai` |
| Luyện thi | IELTS (4 kỹ năng + Mini Mock), Digital SAT | Trang chủ CTA | `/webapp/vip?mode=exam` |
| Của bạn | Tiến độ | Trang chủ ô | `menu:progress` |
| | Báo cáo tuần | Trang chủ ô | `/tuan` |
| | Hồ sơ học (trình độ, mục tiêu, phong cách GV, sửa lỗi, ngôn ngữ) | Trang chủ ô / Cài đặt | `menu:settings` |
| | Từ hôm nay | Trang chủ ô | `/tumoi` |
| | Hẹn giờ học | Trang chủ ô / Cài đặt | `/lichtu` |
| | Hướng dẫn | Trang chủ ô / Cài đặt | `data-guide` |
| Cài đặt | Tên, Gemini key, Cloudflare token/Account, thử tạo ảnh, quảng cáo (video thưởng, quyền riêng tư QC), báo cáo AI, chính sách, sao lưu/khôi phục, xóa kho bài | tab Cài đặt | `renderSettings()` |
| Kho bài | Tìm, lọc kỹ năng, nhóm theo ngày, mở lại | tab Kho bài | `Library` |
| Hệ thống | Onboarding, thông báo Android 1001/1002, Back Android, báo cáo AI (🚩), toast, sheet | – | – |

## 3. Bản đồ điều hướng hiện tại

```
Tab: [Trang chủ] [Bài học] [Kho bài] [Cài đặt]
Trang chủ ─┬─ 4 CTA (Bài hôm nay, 6000 từ, Ôn tập*, Tiếp tục*)
           ├─ Luyện kỹ năng (6)
           ├─ Giáo viên AI (2 thẻ + 4 ô)
           ├─ Luyện thi (1)
           └─ Của bạn (6)          → tổng cộng ~23 điểm vào trên MỘT màn
Bài học = màn hoạt động hiện tại (rỗng nếu chưa học)
```

## 4. Chức năng trùng lặp / chồng chéo

1. **Tạo bài** (`taobai.html`) và **Học hôm nay → Tạo bài mới** (`hoc_homnay.html#create`) là hai luồng tạo bài AI khác nhau, lưu ở hai nơi khác nhau (taobai: danh sách job trên máy; hoc_homnay "Bài học của tôi": thư viện trên thiết bị). Trang chủ gọi một bên là "Kho bài AI", một bên "Tạo bài".
2. **"Kho bài"** (tab, lịch sử màn học) và **"Kho bài AI"** (ô Trang chủ, bài AI có ảnh) – cùng chữ "Kho bài" nhưng là hai thứ khác nhau.
3. **Hồ sơ học** có ở Trang chủ và trong Cài đặt; **Hẹn giờ học** cũng vậy; **Hướng dẫn** có ở Trang chủ và Cài đặt.
4. **Tiến độ**: `menu:progress` (bot), `/tuan` (bot), 6000 từ có Tiến độ riêng, Trang chủ có 3 số liệu → không có nơi tổng hợp.
5. **Luyện nói** (`menu:speaking`), **Hội thoại Live** (voice), **Gặp giáo viên** (vip teacher), **Chat** – đều là "nói chuyện với AI" nhưng rải rác ở hai nhóm.

## 5. Vấn đề UX/UI

* Trang chủ quá tải (~23 điểm vào, 5 tiêu đề nhóm, 8 khối gradient khác màu) → người mới không biết bắt đầu từ đâu.
* Tab "Bài học" thường rỗng (chỉ có nội dung khi đang học) nhưng chiếm 1/4 thanh điều hướng.
* Không có màn Tiến độ tổng hợp dù dữ liệu đã có (`dashboard()`: điểm 5 kỹ năng, chuỗi ngày, số buổi, lỗi, ôn tập, 6000 từ).
* Màu sắc không thống nhất: app chính dùng indigo + nhiều gradient (cam–hồng, cam–đỏ, hồng–tím, xanh–lam); WebApp Live dùng nền xanh đen + màu mint `#55d6be`; Tạo bài / Học hôm nay dùng xanh `#1677ff`; 6000 từ dùng indigo. Bốn ngôn ngữ thiết kế.
* Icon trộn emoji nhiều kiểu; thanh tab dùng SVG nhưng nội dung dùng emoji.
* "Học hôm nay" vẫn nói "kho bài chung" / "VIP" dù app không có kho chung hay VIP thật.
* Màn bài học dùng hero gradient đậm cho mọi tin → mệt mắt, không tập trung.
* Kho bài thiếu lọc theo ngày.
* Trang "Luyện tập" của 6000 từ: 24 công cụ trong 3 nhóm, nhóm "Học sâu, nhớ lâu" có 12 mục trộn nhiều loại.

## 6. Thành phần KHÔNG được làm hỏng

* DOM id dùng bởi JS/test: `#boot #bootBar #bootText #bootErr #btnBack #viewTitle #status #topProg #views #vHome #vLesson #vLibrary #vGuide #vSettings #screen #empty #emptyHome #libSearch #libChips #libList #guideBody #settingsBody #fab #composer #ansLabel #ansClose #input #btnSend #btnMic #recBar #recTime #recCancel #recSend #tabbar #lessonDot #sheet #sheetCard #webapp #waClose #waTitle #waReport #waReload #waFrame #toast #hello #today #levelBadge #stStreak #stWords #stDue #keyWarn #inbox #ctaToday #ctaV6 #v6Sub #v6Bar #ctaReview #reviewTitle #ctaResume #resumeSub #nativeSlot`, các id trong Cài đặt (`#fName #fKeys #fCfTok #fCfAcc #fCfTest #fCfRes #fSave #fAdFree #fPrivacy #fExport #fImport #fFile #fClearChat …`), onboarding `#oName #oKey #oGo #oHow`.
* Thuộc tính điều hướng: `data-view`, `data-tile`, `data-cmd`, `data-webapp`, `data-guide`; delegation không được mất.
* API: `Chat.tile/command/press/sendText/sendVoice`, `WebApp.open/close`, `Server.call('dashboard'|'notification_plan'|'export_db'|'import_db'|'flush'|'test_image')`, `window.AppHost`, `window.AppGuide`, `window.AppWebView` (inpage.js), `window.__chat`, `window.__answer`, `window.__report`.
* `ROUTES` (app.js) và `ROUTE_MAP` (build.py): `/webapp/api-key|voice|translator|taobai|hoc-homnay|vip|vip-content|tu6000|app-settings`.
* Ads: `Ads.block(reason)`, `onView(view)` (native chỉ hiện ở `home`), `onWebApp`, `beforeAction('nav'|'answer')`, không quảng cáo khi ghi âm / gõ / WebApp / sheet.
* Back Android: sheet → ghi âm → composer → zoom → WebApp → Hướng dẫn → về Trang chủ → thu nhỏ.
* Dữ liệu: SQLite (IDBFS) của bot, IndexedDB `english_ai_tutor_chat`, localStorage `english_coach_gemini_keys`, `app_name`, `app_cloudflare`, `app_screen`, `app_unseen`, `app_onboarded`, `app_reports`.
* Backend `bot/system`, `bot/commands`: không sửa.

## 7. Kiến trúc giao diện mới

### 7.1 Thanh điều hướng dưới (5 khu vực)

| Tab | `data-view` | View | Vai trò |
|---|---|---|---|
| 🏠 Trang chủ | `home` | `#vHome` | Hôm nay cần làm gì |
| 📘 Học tập | `learn` | `#vLearn` (mới) | Học có cấu trúc: bài hôm nay, Bài học AI, 6000 từ, kỹ năng, kho bài |
| 💬 Gia sư AI | `tutor` | `#vTutor` (mới) | Mọi tương tác AI: giáo viên, Live, chat, đóng vai, phiên dịch, IELTS/SAT |
| 📈 Tiến độ | `progress` | `#vProgress` (mới) | Dashboard số liệu thật + điểm yếu |
| 👤 Cá nhân | `settings` | `#vSettings` | Hồ sơ, cài đặt học, dịch vụ AI, nhắc học, QC, dữ liệu, trợ giúp |

Màn con (không có tab riêng, nút ← quay về tab gọi nó): `lesson` (`#vLesson`, thuộc Học tập), `library` (`#vLibrary`, thuộc Học tập), `guide` (`#vGuide`, thuộc Cá nhân). `data-view="settings"` được giữ cho tab Cá nhân để không gãy test/đường dẫn cũ.

### 7.2 Trang chủ (theo thứ tự ưu tiên)
Header gọn (logo, lời chào, tên, A1 → B1, nút hồ sơ) → cảnh báo key (nếu thiếu) → **Kế hoạch hôm nay** (mục tiêu, tiến độ thật, số từ cần học, số mục cần ôn, nút **BẮT ĐẦU HỌC**, dòng 6000 từ) → Tiếp tục học* → Ôn tập đến hạn* → tin gia sư* → Tiến độ nhanh (4 thẻ) → Truy cập nhanh (4 ô) → 1 thẻ Giáo viên AI → Học gần đây (3 bài từ kho) → quảng cáo gốc. (*chỉ khi có dữ liệu)

### 7.3 Hợp nhất điểm vào
* "Bài học AI" (Học tập) = `hoc_homnay.html` với 3 tab: Học hôm nay · Bài học của tôi · Tạo bài mới (hỗ trợ `?tab=`). Mọi lối tắt "Tạo bài bằng AI" (Học tập, Gia sư AI) → `hoc-homnay?tab=create`. "Xưởng tạo bài từng bước" (`taobai.html`) giữ nguyên, có liên kết hai chiều để không mất bài cũ.
* "Kho bài đã học" (lịch sử màn học) tách tên rõ khỏi "Bài học AI".
* Hồ sơ, nhắc học, hướng dẫn chỉ ở Cá nhân (Trang chủ có lối tắt hồ sơ ở header).

### 7.4 Design System
Một bộ token dùng chung (`src/ds.css`) cho app, WebApp phủ (`app-theme-*.css`) và 6000 từ (`skin.css`): indigo `#4f46e5` / violet `#7c3aed`, nền `#f5f6fb`, bề mặt trắng, chữ `#141a2e`, phụ `#5b6378`; dark mode thiết kế riêng (`#0d1020` / `#161a2e` / `#818cf8`). Bo góc 12/16/20, bóng nhẹ, nút tối thiểu 48px, icon SVG nét 1.8 dùng chung (sprite nội tuyến, không CDN).

### 7.5 Backend
Chỉ thêm một hàm **đọc** `insights()` trong `pyshims/app_runtime.py` (lớp app, không phải `bot/`) + 1 dòng trong `worker.js` để màn Tiến độ/Cá nhân đọc hồ sơ, điểm yếu và số buổi 7 ngày từ các bảng sẵn có. Không đổi schema, không ghi dữ liệu.
