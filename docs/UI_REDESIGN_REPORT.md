# UI Redesign – Báo cáo sau triển khai

Ngày: 04/12/2026 · Đi kèm: `docs/UI_REDESIGN_AUDIT.md` (hiện trạng trước khi sửa, danh sách thành phần không được làm hỏng).

---

## 1. Kiến trúc UI mới

```
index.html
├── header.appbar      ← (màn con) · logo (Trang chủ) · tiêu đề + trạng thái · nút hồ sơ (Trang chủ)
├── main#views
│   ├── #vHome        Trang chủ        ┐
│   ├── #vLearn       Học tập          │ 5 khu vực trên thanh tab
│   ├── #vTutor       Gia sư AI        │
│   ├── #vProgress    Tiến độ          │
│   ├── #vSettings    Cá nhân          ┘
│   ├── #vLesson      Bài học          ┐ màn con: nhớ tab đã mở nó,
│   ├── #vLibrary     Kho bài đã học   │ nút ← và Back Android quay về đúng tab
│   └── #vGuide       Hướng dẫn        ┘
├── #fab / #composer / #recBar          (giữ nguyên)
├── nav#tabbar  [home][learn][tutor][progress][settings]
├── #sheet · #webapp (#waFrame) · #toast  (giữ nguyên)
```

* **Một hệ thống điều hướng duy nhất**: `UI.show(view)` + `UI.back()` trong `app.js`. Không có router thứ hai. `window.AppNav = {show, back, view}` cho test và WebApp.
* **Một event delegation** trên `#views` cho `data-tile / data-cmd / data-webapp / data-guide / data-view` (trước đây chỉ có ở `#vHome`) → mọi hub dùng chung cơ chế, nội dung bài học (`#screen`) được bỏ qua.
* **Design System** `src/tokens.css` (chỉ biến CSS, an toàn khi nạp vào mọi trang): màu thương hiệu/trạng thái/bề mặt/chữ (sáng + tối thiết kế riêng), chữ, khoảng cách, bo góc, bóng, tương tác, màu kỹ năng. Được nạp vào: app chính, 6 trang WebApp (build chèn tự động), 6000 từ.
* `src/app.css` viết lại theo token: nút (primary / soft / ghost-link / danger), card, list-row, chip, input, tab bar, sheet, toast, empty state, error card, màn học. Tên biến cũ (`--bg --card --pri …`) được ánh xạ sang token để `pretty.js`, `guide.js`, `ads.js` không phải sửa.
* **Icon**: bộ SVG nội tuyến 49 icon nét 1.8 trong `index.html` (`<symbol id="i-…">`), không CDN.

## 2. Bản đồ điều hướng mới

```
🏠 Trang chủ
   Lời chào · tên · A1→B1 (chạm → Tiến độ) · nút hồ sơ (→ Cá nhân)
   [Thêm Gemini API key]*                     → Hướng dẫn lấy key
   KẾ HOẠCH HÔM NAY  (vòng tròn x/3)
     ○ Bài học theo trình độ   (lesson_history hôm nay)
     ○ Từ mới 6000 từ          (learned_today / quota)
     ○ Ôn tập đến hạn          (due.total + v6.due)
     [BẮT ĐẦU HỌC]             → menu:lesson
     Lộ trình 6000 từ ›        → /webapp/tu6000/
   Tiếp tục học*  · Ôn tập đến hạn* · Gia sư vừa gửi*
   Tiến độ của bạn (4 thẻ: chuỗi ngày, từ đã học, cần ôn, trình độ) → Tiến độ
   Truy cập nhanh (4): Từ vựng · Luyện nói · Chat với gia sư · Bài học AI
   Giáo viên AI (1 thẻ cô Lily)
   Học gần đây* (3 bài từ kho) · quảng cáo gốc
📘 Học tập
   Đang học dở* · Bài học theo trình độ
   Bài học AI: Học hôm nay · Bài học của tôi · Tạo bài mới · Xưởng tạo bài từng bước
   Lộ trình 6000 từ: ngày x/300, từ mới hôm nay, từ đến hạn, A1–C1,
       [Học 6000 từ hôm nay] · Mindmap · 30 chủ đề · Công cụ luyện · Từ hôm nay
   Luyện kỹ năng (6 thẻ có mô tả lợi ích)
   Kho bài đã học ›  → #vLibrary (tìm · lọc kỹ năng · lọc ngày · mở lại)
💬 Gia sư AI
   Cô Lily – giáo viên riêng [Gặp giáo viên]
   Luyện nói với AI: Hội thoại Live · Chat với gia sư · Đóng vai tình huống
   Luyện thi: IELTS & SAT
   Công cụ AI: Phiên dịch Live · Tạo bài học bằng AI (→ cùng chức năng với Học tập)
📈 Tiến độ
   Tổng quan · Năng lực theo kỹ năng · 7 ngày qua (so với tuần trước)
   · Lộ trình 6000 từ (→ thống kê chuyên sâu) · Điểm cần cải thiện
👤 Cá nhân
   Hồ sơ học viên · Cài đặt học tập · Dịch vụ AI · Nhắc học · Quảng cáo*
   · Dữ liệu và quyền riêng tư · Trợ giúp · thông tin ứng dụng
(* chỉ hiện khi có dữ liệu / khi bật)
```

## 3. Những màn hình đã thiết kế lại

| Màn | Thay đổi chính |
|---|---|
| Vỏ app (appbar, tab bar) | 5 tab, chỉ báo dạng "pill" quanh icon, `aria-current`, logo + nút hồ sơ ở Trang chủ, nút ← chỉ ở màn con; theme-color theo sáng/tối |
| Trang chủ | Từ ~23 điểm vào / 8 khối gradient → 1 khối Kế hoạch hôm nay + tối đa 4 lối tắt; mọi khối phụ chỉ hiện khi có dữ liệu thật |
| Học tập (mới) | Hub học có cấu trúc; Bài học AI có 3 mục mở đúng tab (`?tab=`) |
| Gia sư AI (mới) | Gom mọi hoạt động AI; thẻ giáo viên nổi bật; IELTS/SAT tách riêng khỏi giáo viên thường |
| Tiến độ (mới) | Dashboard dữ liệu thật (`dashboard()` + `insights()`), trạng thái trống có hướng dẫn, không tự chế điểm |
| Cá nhân | Thay "Cài đặt": hồ sơ (đọc từ CSDL), cài đặt học tập, dịch vụ AI có trạng thái + key che (`•••• abcd`), token Cloudflare ẩn ký tự, quyền thông báo Android thật, trợ giúp 4 lối vào Hướng dẫn |
| Kho bài đã học | Thêm lọc theo ngày (Hôm nay / 7 / 30 ngày), dòng bài có ngày + giờ, phím Enter/Space, trạng thái trống phân biệt "kho trống" và "không khớp bộ lọc" |
| Màn học (pretty.js) | Hero gradient đậm → thẻ màu nhạt theo kỹ năng; nút chính màu đặc theo kỹ năng; câu trả lời của bạn dạng bong bóng; giữ nguyên toàn bộ class/logic |
| Hướng dẫn | Màu theo token; nội dung cập nhật theo điều hướng mới (mục "App có gì: 5 khu vực") |
| Bài học AI (`hoc_homnay.html`) | Tab dạng segmented control, `?tab=today/mine/create`, bỏ chữ "VIP/kho chung", liên kết sang Xưởng tạo bài |
| Xưởng tạo bài (`taobai.html`) | Đổi tên rõ vai trò, liên kết về Bài học AI, danh sách "Bài đã tạo trong Xưởng" |
| Gặp giáo viên / IELTS–SAT / Hội thoại Live / Phiên dịch | Bảng màu "Live" thống nhất: nền tối indigo của app thay cho xanh ngọc/navy riêng; nút chính indigo chữ trắng; quả cầu, phụ đề, tổng kết, chọn ngôn ngữ cùng tông |
| API key | Theo token sáng/tối; thẻ "Chưa có key?" theo màu cảnh báo chung |
| 6000 từ | Biến màu lấy từ token, nút chính đặc, tab dưới cùng kiểu app; trang **Luyện tập** chia 5 nhóm theo mục đích + "Khác", mỗi công cụ có tên Việt, nhãn tên Anh, mô tả công dụng |

## 4. Những chức năng đã di chuyển

| Chức năng | Vị trí cũ | Vị trí mới |
|---|---|---|
| 6 kỹ năng (Từ vựng…Kiểm tra) | Trang chủ | Học tập → Luyện kỹ năng (Từ vựng, Luyện nói còn ở Truy cập nhanh) |
| Gặp giáo viên | Trang chủ (thẻ) | Gia sư AI (thẻ chính) + 1 thẻ ở Trang chủ |
| Hội thoại Live | Trang chủ (thẻ) | Gia sư AI → Luyện nói với AI |
| Chat với gia sư | Trang chủ (ô) | Gia sư AI + Truy cập nhanh |
| Phiên dịch | Trang chủ (ô) | Gia sư AI → Công cụ AI |
| Kho bài AI | Trang chủ (ô) | Học tập → Bài học AI (3 mục) + Truy cập nhanh "Bài học AI" |
| Tạo bài | Trang chủ (ô) | Học tập → Bài học AI → Xưởng tạo bài từng bước |
| Luyện thi IELTS & SAT | Trang chủ (CTA) | Gia sư AI → Luyện thi |
| Tiến độ (`menu:progress`) | Trang chủ (ô) | Tiến độ → "Tiến độ của gia sư" |
| Báo cáo tuần (`/tuan`) | Trang chủ (ô) | Tiến độ → "Báo cáo tuần chi tiết" |
| Hồ sơ học (`menu:settings`) | Trang chủ (ô) + Cài đặt | Cá nhân → Hồ sơ học viên / Cài đặt học tập |
| Từ hôm nay (`/tumoi`) | Trang chủ (ô) | Học tập → Lộ trình 6000 từ |
| Hẹn giờ học (`/lichtu`) | Trang chủ (ô) + Cài đặt | Cá nhân → Nhắc học |
| Hướng dẫn | Trang chủ (ô) + Cài đặt | Cá nhân → Trợ giúp (4 lối vào) |
| Kho bài | Tab riêng | Học tập → Kho bài đã học + "Học gần đây" ở Trang chủ |
| Màn Bài học | Tab riêng | Màn con (mở từ mọi nút học; "Tiếp tục học" ở Trang chủ và Học tập; chấm đỏ chuyển sang tab Học tập) |
| Cài đặt | Tab "Cài đặt" | Tab "Cá nhân" (giữ `data-view="settings"`, `#vSettings`) |

## 5. Những chức năng được hợp nhất điểm truy cập

* **Tạo bài bằng AI**: mọi lối tắt ("Tạo bài mới bằng AI" ở Học tập, "Tạo bài học bằng AI" ở Gia sư AI, nút trong Hướng dẫn) → cùng `/webapp/hoc-homnay?tab=create`. Xưởng tạo bài (`taobai.html`) giữ nguyên logic và danh sách bài riêng, có liên kết hai chiều; không bài cũ nào mất lối vào.
* **Hồ sơ / phong cách GV / cách sửa lỗi / ngôn ngữ giải thích**: một nơi (Cá nhân), đọc giá trị thật, sửa qua màn hồ sơ của gia sư.
* **Hướng dẫn, Nhắc học**: chỉ ở Cá nhân.
* **Tiến độ**: một dashboard tổng hợp (trước đây rải ở 4 nơi), có lối vào báo cáo chi tiết của gia sư và thống kê 6000 từ.
* **"Kho bài" vs "Kho bài AI"**: đổi tên thành **Kho bài đã học** (lịch sử màn học) và **Bài học AI** (bài có ảnh do AI tạo) để không nhầm.

## 6. Những file đã chỉnh sửa

| File | Nội dung |
|---|---|
| `src/tokens.css` (mới) | Design tokens sáng/tối |
| `src/index.html` | Vỏ app mới, 5 khu vực, bộ icon SVG, aria |
| `src/app.css` | Viết lại toàn bộ theo token (giữ mọi class dùng bởi JS) |
| `src/app.js` | `UI.show/back` 5 tab + màn con, delegation chung, `Data`, `Home.renderPlan/renderRecent`, `Hubs`, `Progress`, Kho bài (lọc ngày, `items()/row()`), Cá nhân, sửa `?v=` đặt trước `#hash`, `AppHost.openWebApp(u, label)`, `window.AppNav` |
| `src/worker.js` | +1 dòng: `call('insights')` |
| `src/guide.js` | Cập nhật đường đi theo điều hướng mới; mục "App có gì: 5 khu vực" |
| `src/privacy.html`, `docs/play/website/privacy-policy.html` | "trong Cài đặt" → "trong tab Cá nhân" |
| `bot/webapp/app-theme-dark.css` | Bảng màu Live thống nhất (vip/voice/translator) |
| `bot/webapp/app-theme-light.css` | Theo token, sáng/tối, segmented tab, `.app-xlink` |
| `bot/webapp/vocab6000/index.html` | Nạp `tokens.css` |
| `bot/webapp/vocab6000/assets/css/skin.css` | Biến lấy từ token, tab dưới, danh sách công cụ nhóm |
| `bot/webapp/vocab6000/modules/app.js` | `MORE` 6 nhóm + `renderMore()` mới (route giữ nguyên) |
| `bot/webapp/hoc_homnay.html` | Chữ hiển thị, `?tab=`, liên kết sang Xưởng (không đổi logic tạo/lưu bài) |
| `bot/webapp/taobai.html` | Tiêu đề, chữ hiển thị, liên kết về Bài học AI |
| `pyshims/app_runtime.py` | Hàm mới `insights()` (chỉ đọc); 2 thông báo "Cài đặt → Tùy chọn nâng cao" → "Cá nhân → Dịch vụ AI" |
| `tools/build.py` | Chép `tokens.css`; chèn `tokens.css` vào WebApp; thẻ "Chưa có key?" theo token; chữ thông báo model |
| `tools/e2e.py`, `tools/e2e_ads.py` | Cập nhật bộ chọn theo cấu trúc mới; **thêm 7 kiểm tra** điều hướng/Tiến độ/Kho bài/Bài học AI/Back |
| `tools/e2e_contrast.py` | **Mở rộng**: thêm tương phản + kích thước nút cho 6 màn chính, sáng và tối |
| `README.md`, `docs/HUONG_DAN_SU_DUNG.md` (sinh lại), `docs/QUANG_CAO_ADMOB.md`, `docs/play/HUONG_DAN_CH_PLAY.md` | Đường đi theo giao diện mới |
| `docs/UI_REDESIGN_AUDIT.md`, `docs/UI_REDESIGN_REPORT.md` (mới) | Tài liệu |

## 7. Những file backend được giữ nguyên

`bot/system/**` (37 module: learner, live_teacher, live_webapp, vocab6000, review_coach, teacher_memory…), `bot/commands/**` (14 file lệnh), schema SQLite, IDBFS, thuật toán SRS (SM-2/FSRS), bộ nhớ giáo viên AI, toàn bộ `/api/*`, `src/inpage.js`, `src/pretty.js`, `src/ads.js`, `bot/webapp/vip.html`, `voice.html`, `translator.html`, `api-key.html`, `live_*.js`, `teacher_*`, `vip_lesson_core.js`, mọi module 6000 từ trong `bot/webapp/vocab6000/modules/`, `android/` (chỉ chạy `cap sync`).

**Thay đổi lớp app duy nhất**: `insights()` trong `pyshims/app_runtime.py` – cần để màn Tiến độ hiện điểm yếu (mistake_patterns, vocab/grammar yếu), hoạt động 7 ngày (đếm từ vocab_events, grammar_events, listening_attempts, speaking_turns, writing_attempts, lesson_history, mistakes) và hồ sơ (students). Chỉ `SELECT`, mỗi khối có try riêng (bảng chưa có → khối rỗng), không ghi, không đổi schema.

## 8. Kết quả kiểm thử

| Bộ test | Kết quả |
|---|---|
| `tools/build.py bot` | OK, www 26,4 MB |
| `tools/e2e.py` | **28/28** (21 cũ + 7 mới: 5 khu vực, màn con + nút ←, Back Android, Tiến độ dữ liệu thật không NaN/undefined, lọc ngày, `?tab=mine`, Kế hoạch hôm nay + Học gần đây) |
| `tools/e2e_lesson.py` | Đạt (tạo bài và hiển thị) |
| `tools/e2e_image.py` | 6/6 |
| `tools/e2e_noauth.py` | 5 trang, 0 lỗi |
| `tools/webcheck.py` | 8 trang WebApp + 34 màn 6000 từ, 0 lỗi |
| `tools/e2e_ads.py` | 15/15 |
| `tools/e2e_ads_open.py` | 17/17 |
| `tools/e2e_contrast.py` | **32/32** (8 cũ + 24 mới): tương phản thấp nhất toàn app 5,02:1 (yêu cầu WCAG AA 4,5:1); không có nút < 40 px trong 6 màn chính |
| `tools/test_models.py` | 14/14 |
| `tools/e2e_play.py` (build có `CONTACT_EMAIL`, `REPORT_FORM_*`) | 12/12 |
| `npm ci` + `npx cap sync android` | OK, 7 plugin Capacitor |
| Gradle (APK) | **Chưa chạy được ở môi trường này** (không tải được Android SDK – `dl.google.com` bị chặn). Workflow GitHub Actions `android.yml` sẽ build khi đẩy mã |

Kiểm tra hình ảnh (Chromium, sáng/tối): 360×800, 390×844, 412×915, 430×932 và 800×1280 (máy tính bảng) cho 5 khu vực + Kho bài; không tràn ngang, thanh tab không che nội dung, ô trả lời + ghi âm hoạt động như cũ.

## 9. Những lỗi phát hiện và cách xử lý

1. **`WebApp.open()` gắn `?v=BUILD` sau `#hash`** → đường dẫn sâu như `/webapp/tu6000/#/learn` thành `#/learn?v=…`. Sửa: chèn tham số trước `#`.
2. **Trùng chữ với test**: nhãn "Bắt đầu học từ mới", "Học từ mới, ôn đúng lúc", "Giờ học từ mới mỗi ngày" khớp bộ chọn `text=Học từ mới` của test nên test bấm nhầm phần tử ẩn. Đổi nhãn rõ nghĩa hơn ("Học 6000 từ hôm nay"…).
3. **Bố cục máy tính bảng**: `margin:auto` để căn giữa bị margin riêng của từng khối ghi đè → khối lệch. Chuyển sang căn giữa bằng padding của `.view`.
4. **Cloudflare trong `<details>` đóng** làm test (và người dùng) không thấy ô nhập → luôn hiển thị.
5. **Liên kết "Cách lấy token"** dạng chữ nhỏ < 40 px (test mới phát hiện) → thành nút.
6. **Tab "Bài học AI"** bị quy tắc nút chung đè màu → tách quy tắc riêng cho segmented control.
7. Chữ cũ còn sót: "VIP", "kho bài chung", "Cài đặt → Tùy chọn nâng cao", "Kho bài AI" → cập nhật ở app, runtime, tài liệu.

## 10. Các vấn đề còn tồn tại

* **Chưa thử trên điện thoại Android thật** và chưa build APK ở đây (xem mục 8). Cần kiểm tra: bàn phím Android với ô trả lời, nút Back phần cứng, safe area máy tai thỏ, thông báo, AdMob thật.
* **Màn Live (giáo viên, IELTS/SAT, Hội thoại Live, Phiên dịch) luôn nền tối** kể cả khi máy ở chế độ sáng – chọn có chủ đích (màn gọi/nói, tập trung) và nay cùng bảng màu tối của app. `vip.html` (131 KB, ~50 màu viết cứng) chưa có bản sáng; làm bản sáng cần rà từng khối.
* Một số tin nhắn do bot sinh (`bot/commands/review.py`, `listening.py`) vẫn nhắc "⚙️ Cài đặt" – đó là màn hồ sơ của gia sư (nay mở từ Cá nhân → Thay đổi hồ sơ học); không sửa vì nằm trong `bot/commands` (backend).
* "Tự động phát audio", "Hiển thị bản dịch" chưa có thiết lập riêng trong hệ thống nên **không tạo nút giả**; giọng đọc/tốc độ/mục tiêu từ mới nằm ở Cài đặt 6000 từ (mở từ Cá nhân → Cài đặt học tập).
* Không có gói trả phí thật → mục "Gói dịch vụ" chỉ gồm Quảng cáo + video thưởng như trước (không tạo VIP giả).
* Hai nơi lưu bài AI (Bài học của tôi / Xưởng tạo bài) vẫn tách dữ liệu như trước; đã hợp nhất điểm vào và liên kết hai chiều, gộp dữ liệu cần đổi backend.
* Nội dung màn học vẫn dùng emoji do bot sinh (tiêu đề, nút của bot); khung app đã chuyển sang icon SVG.

---

## Phụ lục – Bảng đối chiếu chức năng cũ → vị trí mới (không bỏ sót)

| # | Chức năng (cơ chế) | Trước | Sau | Còn hoạt động |
|---|---|---|---|---|
| 1 | Bài học hôm nay (`menu:lesson`) | Trang chủ CTA | Trang chủ [BẮT ĐẦU HỌC] · Học tập → Bài học theo trình độ | ✅ e2e |
| 2 | Học 6000 từ (`/webapp/tu6000/`) | Trang chủ CTA `#ctaV6` | Trang chủ `#ctaV6` · Học tập → Lộ trình 6000 từ (+ Mindmap, Chủ đề, Công cụ) | ✅ e2e, webcheck |
| 3 | Ôn tập (`/ontap`) | Trang chủ `#ctaReview`* | Trang chủ `#ctaReview`* · Tiến độ → Ôn lỗi và từ đến hạn | ✅ |
| 4 | Tiếp tục bài | Trang chủ `#ctaResume`* | Trang chủ `#ctaResume`* · Học tập `#learnResume`* | ✅ |
| 5 | Tin gia sư gửi (`#inbox`) | Trang chủ | Trang chủ + chấm đỏ tab Học tập | ✅ |
| 6 | Từ vựng (`menu:vocab`) | Trang chủ | Học tập → Luyện kỹ năng · Trang chủ → Truy cập nhanh | ✅ e2e |
| 7 | Ngữ pháp (`menu:grammar`) | Trang chủ | Học tập → Luyện kỹ năng | ✅ e2e (/grammar) |
| 8 | Luyện nghe (`menu:listening`) | Trang chủ | Học tập → Luyện kỹ năng | ✅ e2e |
| 9 | Luyện nói (`menu:speaking`) | Trang chủ | Học tập → Luyện kỹ năng · Truy cập nhanh | ✅ e2e (voice) |
| 10 | Luyện viết (`menu:writing`) | Trang chủ | Học tập → Luyện kỹ năng | ✅ e2e |
| 11 | Kiểm tra (`menu:quiz`) | Trang chủ | Học tập → Luyện kỹ năng | ✅ e2e |
| 12 | Đóng vai (`menu:roleplay`) | ẩn trong Luyện nói | Gia sư AI → Đóng vai tình huống (+ vẫn ở Luyện nói) | ✅ |
| 13 | Gặp giáo viên (`/webapp/vip?teacher=1`) | Trang chủ | Gia sư AI (chính) · Trang chủ thẻ GV | ✅ noauth, webcheck |
| 14 | Hội thoại Live (`/webapp/voice`) | Trang chủ | Gia sư AI → Luyện nói với AI | ✅ noauth, webcheck |
| 15 | Chat với gia sư (`menu:chat`) | Trang chủ | Gia sư AI · Truy cập nhanh | ✅ |
| 16 | Phiên dịch (`/webapp/translator`) | Trang chủ | Gia sư AI → Công cụ AI | ✅ noauth, webcheck |
| 17 | Kho bài AI (`/webapp/hoc-homnay`) | Trang chủ | Học tập → Bài học AI (3 mục, `?tab=`) · Truy cập nhanh | ✅ e2e_lesson, e2e |
| 18 | Tạo bài & ảnh (`/webapp/taobai`) | Trang chủ | Học tập → Xưởng tạo bài từng bước · liên kết từ Bài học AI | ✅ noauth, contrast |
| 19 | IELTS & SAT (`/webapp/vip?mode=exam`) | Trang chủ | Gia sư AI → Luyện thi | ✅ e2e |
| 20 | Tiến độ (`menu:progress`) | Trang chủ | Tab Tiến độ (dashboard mới) → Tiến độ của gia sư | ✅ e2e |
| 21 | Báo cáo tuần (`/tuan`) | Trang chủ | Tiến độ → Báo cáo tuần chi tiết | ✅ |
| 22 | Hồ sơ học (`menu:settings`) | Trang chủ, Cài đặt | Cá nhân → Hồ sơ học viên / Cài đặt học tập / Nhắc ôn tập | ✅ |
| 23 | Từ hôm nay (`/tumoi`) | Trang chủ | Học tập → Lộ trình 6000 từ → Từ hôm nay | ✅ e2e (/tu6000) |
| 24 | Hẹn giờ học (`/lichtu`) | Trang chủ, Cài đặt | Cá nhân → Nhắc học | ✅ |
| 25 | Hướng dẫn (15 mục) | Trang chủ, Cài đặt | Cá nhân → Trợ giúp (4 lối vào) · `window.AppGuide` | ✅ e2e |
| 26 | Tên người học (`#fName`) | Cài đặt | Cá nhân → Hồ sơ học viên | ✅ |
| 27 | Gemini key (`#fKeys`, `/webapp/api-key`) | Cài đặt | Cá nhân → Dịch vụ AI (có trạng thái, key che) | ✅ e2e, contrast |
| 28 | Cloudflare token/Account + thử ảnh (`#fCfTok #fCfAcc #fCfTest`) | Cài đặt | Cá nhân → Dịch vụ AI → Ảnh minh họa | ✅ e2e_image |
| 29 | Video thưởng / quyền riêng tư QC (`#fAdFree #fPrivacy`) | Cài đặt | Cá nhân → Quảng cáo | ✅ e2e_ads |
| 30 | Báo cáo nội dung AI (`#fReport`, 🚩 `#waReport`, dòng 🚩 trong bài) | Cài đặt + màn | Cá nhân → Dữ liệu và quyền riêng tư + giữ nguyên trên màn | ✅ e2e_play |
| 31 | Chính sách quyền riêng tư (`#fPolicy`) | Cài đặt | Cá nhân → Dữ liệu và quyền riêng tư | ✅ e2e_play |
| 32 | Sao lưu / khôi phục (`#fExport #fImport #fFile`) | Cài đặt | Cá nhân → Dữ liệu và quyền riêng tư | ✅ (logic không đổi) |
| 33 | Xóa kho bài (`#fClearChat`) | Cài đặt | Cá nhân → Dữ liệu và quyền riêng tư (màu nguy hiểm) | ✅ |
| 34 | Kho bài (tìm, lọc kỹ năng, mở lại) | Tab Kho bài | Học tập → Kho bài đã học (+ lọc ngày) · Trang chủ → Học gần đây | ✅ e2e |
| 35 | Màn học (composer, ghi âm, audio, lựa chọn, lỗi + Thử lại) | Tab Bài học | Màn con Bài học | ✅ e2e, e2e_ads |
| 36 | Onboarding (`#oName #oKey #oGo`) | Sheet | Sheet (giữ nguyên) | ✅ mọi test |
| 37 | Thông báo Android 1001/1002 | – | Giữ nguyên + Cá nhân hiện trạng thái quyền | ✅ (logic không đổi) |
| 38 | Quảng cáo banner / xen kẽ / app-open / gốc | – | Giữ nguyên; gốc chỉ ở Trang chủ | ✅ e2e_ads, e2e_ads_open |
| 39 | Nút Back Android | sheet→ghi âm→composer→zoom→WebApp→Hướng dẫn→Trang chủ | …→WebApp→màn con về tab gọi nó→tab khác về Trang chủ→thu nhỏ | ✅ e2e (AppNav.back) |
| 40 | 6000 từ: 34 route (Dashboard … Word Detail) | Luyện tập 3 nhóm | Luyện tập 6 nhóm theo mục đích, route không đổi | ✅ webcheck 34/34 |

---

## 11. Đợt 2 – Thiết kế lại giao diện app chính (05/12/2026)

**Phạm vi:** 5 khu vực (Trang chủ, Học tập, Gia sư AI, Tiến độ, Cá nhân), Kho bài, khung app (thanh trên, thanh tab, màn khởi động, lớp phủ), chữ đường đi trong Hướng dẫn, lớp theme WebApp (sáng/Live). **Không** thiết kế lại trang Học 6000 từ (`bot/webapp/vocab6000/` không đổi; token cũ giữ nguyên giá trị nên màu 6000 từ không đổi).

### 11.1. Nguyên tắc
* Mỗi màn có **một** khối nổi bật (gradient `--g-hero` hoặc nền đêm `--g-night`) cho việc chính; còn lại là thẻ phẳng.
* Nhóm chức năng theo **mục đích** và **thứ tự học**: Học tập đánh số 1–4 (Lộ trình → Kỹ năng → Bài học AI → Kho bài).
* Lưới ô (bento) thay danh sách dài; mô tả 1 dòng.
* Thanh nhảy mục (`data-jump`) ở Học tập và Cá nhân – màn nhiều chức năng vẫn tìm nhanh.
* Giữ toàn bộ DOM ID và `data-*` cũ (đã đối chiếu tự động: không ID nào bị bỏ).

### 11.2. Thay đổi theo màn
| Màn | Trước | Sau |
|---|---|---|
| Trang chủ | Thẻ Kế hoạch trắng + 4 ô số liệu rời + 4 ô Truy cập nhanh | Khối gradient: lời chào, trình độ, vòng kế hoạch, nút **BẮT ĐẦU HỌC** → thẻ **Việc hôm nay**: 3 việc **bấm được** (mở bài học / 6000 từ / ôn tập) + Lộ trình 6000 từ → dải số liệu một thẻ → **Lối tắt** màu theo kỹ năng → thẻ giáo viên nền đêm |
| Học tập | 5 nhóm cùng kiểu danh sách, ~3.700 px | Thanh nhảy 4 mục, 4 nhóm đánh số; kỹ năng lưới 3 cột; Bài học AI lưới 2×2; ~3.250 px |
| Gia sư AI | 3 danh sách + thẻ thi; "Tạo bài học bằng AI" trùng với Học tập | Thẻ giáo viên nền đêm; **Trò chuyện với AI** dạng bento (Hội thoại Live ô lớn, Chat, Đóng vai, Phiên dịch); bỏ lối tắt trùng; ~2.170 px (trước ~2.570) |
| Tiến độ | 5 thẻ trắng cùng cấp | Khối Tổng quan gradient (3 KPI + trình độ → mục tiêu) → chỉ số phụ → 7 ngày qua → kỹ năng → điểm cần cải thiện → 6000 từ |
| Cá nhân | 8 nhóm dọc, ~6.500 px | Hồ sơ gradient + thanh nhảy 5 mục; tên + nút Lưu cùng hàng; hồ sơ dạng lưới 6 ô; gộp "Cài đặt học tập" + "Nhắc học"; trạng thái AI dạng chip; Cloudflare thu gọn trong `details#fCfBox`; Trợ giúp lưới 2×2; ~5.200 px |
| Kho bài | Ô tìm + bộ lọc cuộn theo nội dung | Ô tìm + bộ lọc dính trên cùng (`.lib-top`) |
| Khung app | Thanh tab phẳng | Thanh tab bo góc trên, chỉ báo viên thuốc; avatar gradient; màn khởi động gradient mới |
| WebApp sáng | Thẻ bo 18 px | Thẻ bo 20 px, bóng mềm, tab dạng viên thuốc, nút chính có bóng |

### 11.3. File đã sửa
`src/index.html`, `src/app.css`, `src/tokens.css` (chỉ thêm biến), `src/app.js` (Tiến độ, Cá nhân, `data-jump`/`syncJump`, `cloudflareHelp` mở khối Cloudflare), `src/guide.js` + `docs/HUONG_DAN_SU_DUNG.md` (sinh lại), `bot/webapp/app-theme-light.css`, `bot/webapp/app-theme-dark.css`, `tools/e2e_image.py` (mở khối Cloudflare trước khi nhập), `context/APP_CODE_MAP.md`, `context/AI_CONTEXT_CORE.md`, tài liệu này.

### 11.4. Kết quả kiểm thử (chạy thật trong môi trường build, Chromium headless)
| Bộ test | Kết quả |
|---|---|
| `tools/build.py bot` | OK, www 26,5 MB |
| `tools/e2e.py` | 28/28 |
| `tools/e2e_contrast.py` | 32/32 – tương phản thấp nhất toàn app 5,14:1 (sáng) / 5,37:1 (tối); không nút nào < 40 px |
| `tools/e2e_ads.py` / `e2e_ads_open.py` | 15/15 · 17/17 |
| `tools/e2e_image.py` | 6/6 |
| `tools/e2e_play.py` (build có `CONTACT_EMAIL`, `REPORT_FORM_*`) | 12/12 |
| `tools/e2e_noauth.py` | 0 lỗi |
| `tools/webcheck.py` | 8 trang WebApp + 34 màn 6000 từ, 0 lỗi |
| `tools/e2e_lesson.py` | Đạt |
| `tools/test_models.py` | 14/14 |
| Kiểm tra hình | 360×780, 390×844, 800×1200 · sáng/tối: không tràn ngang, không lỗi JS |

Chưa chạy: Gradle/APK và thiết bị Android thật (CHƯA XÁC MINH trên APK).

## 12. Rút gọn Trang chủ (06/12/2026)

Yêu cầu: Trang chủ ngắn gọn, ít thông tin; bỏ "Lộ trình 6000 từ" và "Việc hôm nay".

| | Trước | Sau |
|---|---|---|
| Khối chào (gradient) | Lời chào, trình độ, vòng **Kế hoạch học hôm nay** 0/3 + mục tiêu, nút Bắt đầu học | Lời chào, trình độ, 2 chip **chuỗi ngày** · **từ đã học** (`#stStreak #stWords`), nút Bắt đầu học |
| Việc hôm nay | Thẻ 3 việc + dòng Lộ trình 6000 từ (`#planList`, `#ctaV6`) | **Bỏ**. 6000 từ vào từ Học tập → Lộ trình học |
| Số liệu | Dải 4 ô (chuỗi ngày, từ đã học, cần ôn, trình độ) | **Bỏ** (2 số đưa lên khối chào; cần ôn đã có thẻ Ôn tập ngay; trình độ đã có ở góc khối chào) |
| Thẻ ngữ cảnh | Tiếp tục học / Ôn tập ngay / tin gia sư (khi có) | Giữ nguyên |
| Lối tắt | "Lối tắt" 4 ô | Đổi tên "Luyện nhanh", giữ 4 ô |
| Giáo viên AI | Thẻ cô Lily | Giữ nguyên |
| Học gần đây | 3 bài | 2 bài |

Chữ nút chính theo `insights.today_lesson`: chưa học → BẮT ĐẦU HỌC, đang học → TIẾP TỤC HỌC, đã xong → HỌC THÊM. Người dùng mới: trang chủ vừa một màn hình 400×860, không cuộn.

File sửa: `src/index.html`, `src/app.js` (`Home.refresh`, bỏ `renderPlan`, `renderRecent` 2 bài), `src/app.css` (bỏ `.hero-plan/.ring/.plan-*/.pl-*/.row-link/.statbar/.stat`, thêm `.hero-stats/.hs`), `src/guide.js` + `docs/HUONG_DAN_SU_DUNG.md` (sửa tay cùng nội dung vì máy không có Node), `tools/e2e.py`, `context/APP_CODE_MAP.md`, `context/AI_CONTEXT_CORE.md`.

Kiểm thử (Windows, Playwright + Microsoft Edge): `tools/build.py bot` OK; `tools/e2e.py` 28/28; `tools/e2e_contrast.py` 32/32 (Trang chủ tương phản thấp nhất 5,14:1 sáng / 5,64:1 tối, không nút < 40 px). Chưa chạy trên APK/thiết bị Android thật.
