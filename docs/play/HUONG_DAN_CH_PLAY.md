# Đưa Engmio lên CH Play — từng bước

Mã ứng dụng (package): **`vn.englishcoach.aitutor`**. Mã này cố định vĩnh viễn sau lần tải lên đầu tiên, muốn đổi thì đổi ngay bây giờ (trong `capacitor.config.json` và `android/app/build.gradle`).

Thứ tự công việc:

1. Tạo khóa ký và bản `.aab` (mục A), làm được ngay trong lúc chờ duyệt danh tính.
2. Đưa chính sách quyền riêng tư lên mạng (mục B) và tạo Google Form nhận báo cáo (mục C).
3. Khi tài khoản đã được duyệt: tạo ứng dụng, điền các biểu mẫu (mục D).
4. Thử nghiệm kín với 12 người trong 14 ngày (mục E), rồi xin quyền phát hành chính thức.

---

## A. Tạo khóa ký và bản `.aab`

CH Play chỉ nhận file **`.aab`** đã ký. Repo đã có sẵn 2 workflow:

1. GitHub → repo `hoctienganh` → **Actions** → **Tạo khóa ký (1 lần)** → **Run workflow** → gõ `TAO-KHOA` → **Run**.
2. Chờ khoảng 1 phút, mở lần chạy đó, tải artifact **khoa-ky-ENGMIO** (chỉ bạn tải được, tự xóa sau 1 ngày).
3. Giải nén, mở `HUONG_DAN.txt`. Vào **Settings → Secrets and variables → Actions → Secrets → New repository secret**, tạo 4 secret: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
4. **Cất file `engmio-upload.jks` và `HUONG_DAN.txt` vào nơi an toàn** (USB, Drive riêng). Không chạy lại workflow này sau khi đã tải app lên CH Play. Nếu bạn đã tạo khóa từ trước (file `english-ai-tutor-upload.jks`) thì dùng tiếp khóa đó, không tạo khóa mới.
5. Cũng trong mục **Variables** (cạnh Secrets), thêm:

| Variable | Giá trị |
|---|---|
| `CONTACT_EMAIL` | email liên hệ (sẽ hiện trên CH Play và trong chính sách) |
| `DEVELOPER_NAME` | tên nhà phát triển như trong Play Console |
| `REPORT_FORM_ID`, `REPORT_FORM_ENTRY` | xem mục C |
| `ADMOB_TEST_DEVICES` | mã máy thử của bạn (mã quảng cáo thật đã có sẵn trong mã nguồn, xem `docs/PRO_VA_QUANG_CAO.md` mục 2.2) |

   Trong mục **Secrets**, thêm `GOOGLE_SERVICES_JSON` (công tắc bật/tắt quảng cáo từ xa, xem `docs/PRO_VA_QUANG_CAO.md` mục 2.1b). Thiếu secret này thì app không hiện quảng cáo.

6. **Actions → Build Android APK + AAB (Google Play) → Run workflow**. Chạy xong, mục **Releases** của repo (phần **Assets**) sẽ có `Engmio-1.1.x-versionCodeN.aab` (để tải lên CH Play) và file `.apk` (để cài thử).

Mỗi lần build, số `versionCode` tự tăng theo số lần chạy, nên mỗi file `.aab` mới đều tải lên được. Tên phiên bản tự tăng sau mỗi lần build thành công (1.1.0, 1.1.1, …); muốn sang 1.2.0 thì đổi `VERSION_SERIES` trong `.github/workflows/android.yml` thành `1.2`.

> App phát hành công khai thì ai cũng giải nén được file APK. Bản build tự **xóa mọi token và key** (Gemini, Groq, Cloudflare…) khỏi `bot/env.example` trước khi đóng gói. Dù vậy, đừng để key thật trong file đó.

## B. Chính sách quyền riêng tư và trang web nhà phát triển

CH Play bắt buộc có đường link công khai tới chính sách quyền riêng tư. AdMob cũng cần trang web có file `app-ads.txt`. Repo `hoctienganh` là repo riêng tư, nên hãy tạo một repo công khai riêng, rất đơn giản:

1. GitHub → **New repository** → tên đúng là **`ngoquocchung-gif.github.io`** → Public → Create.
2. **Add file → Upload files**, kéo 4 file trong `docs/play/website/` vào: `index.html`, `privacy-policy.html`, `terms-of-use.html`, `app-ads.txt`.
3. Trước khi tải lên, mở từng file bằng Notepad, thay:
   - `[EMAIL LIÊN HỆ]` → email của bạn
   - `[TÊN NHÀ PHÁT TRIỂN]` → tên trong Play Console
   - trong `app-ads.txt`: `pub-0000000000000000` → mã nhà xuất bản AdMob của bạn (AdMob → Cài đặt → Thông tin tài khoản)
4. Sau 1–2 phút, các đường link sau sẽ hoạt động:
   - Chính sách: `https://ngoquocchung-gif.github.io/privacy-policy.html`
   - Điều khoản sử dụng: `https://ngoquocchung-gif.github.io/terms-of-use.html` (dán link vào cuối mô tả trên CH Play)
   - Trang web nhà phát triển: `https://ngoquocchung-gif.github.io`

Trong app, chính sách cũng có sẵn ở **Cá nhân → Chính sách quyền riêng tư**, tự điền email và tên từ biến `CONTACT_EMAIL` và `DEVELOPER_NAME`.

## C. Google Form nhận báo cáo nội dung AI

Chính sách của Google Play bắt buộc app dùng AI tạo nội dung phải cho người dùng **báo cáo nội dung xúc phạm ngay trong app**. App đã có nút **🚩** ở thanh trên mọi màn học, ở cuối màn Bài học và trong Cài đặt. Báo cáo luôn được lưu trên máy. Để báo cáo gửi về cho bạn:

1. Vào forms.google.com → tạo form mới tên "Báo cáo nội dung AI – Engmio".
2. Thêm **một** câu hỏi kiểu **Đoạn** (Paragraph), tên "Nội dung báo cáo". Không bật "Thu thập địa chỉ email", không bắt đăng nhập.
3. Tab **Câu trả lời** → **Liên kết với Trang tính** để báo cáo vào Google Sheets.
4. Lấy 2 mã:
   - Bấm **⋮ → Nhận đường liên kết điền sẵn**, gõ chữ `test` vào ô, bấm **Lấy đường liên kết**, rồi **Sao chép**.
   - Link có dạng `https://docs.google.com/forms/d/e/`**`1FAIpQL…xyz`**`/viewform?usp=pp_url&`**`entry.123456789`**`=test`.
   - Phần sau `/d/e/` (trước `/viewform`) → biến `REPORT_FORM_ID`. Phần `entry.123456789` → biến `REPORT_FORM_ENTRY`.
5. Thêm 2 biến này vào **Variables** (mục A, bước 5), rồi build lại.

Form này không chứa mật khẩu hay khóa bí mật nào, nên nằm trong APK cũng an toàn. Nên xem Sheets mỗi tuần: Google yêu cầu dùng báo cáo để cải thiện việc lọc nội dung.

## D. Tạo ứng dụng và điền các biểu mẫu trong Play Console

**Tạo ứng dụng**: Tên `Engmio` · Ngôn ngữ mặc định Tiếng Việt · Ứng dụng · Miễn phí. Tick các xác nhận.

### Trang thông tin cửa hàng

Dán chữ từ `docs/play/NOI_DUNG_TRANG_CUA_HANG.md` và tải hình trong `docs/play/assets/`. Danh mục **Giáo dục**, email liên hệ, trang web `https://ngoquocchung-gif.github.io`.

### Nội dung ứng dụng (App content)

| Mục | Trả lời |
|---|---|
| Chính sách quyền riêng tư | `https://ngoquocchung-gif.github.io/privacy-policy.html` |
| Quyền truy cập ứng dụng | **Một số chức năng bị hạn chế**. Thêm hướng dẫn: "Các tính năng AI cần Gemini API key. Mở app → nhập tên bất kỳ → dán key sau vào ô Gemini API key → Bắt đầu: `<KEY THỬ>`. Phần Học 6000 từ dùng được không cần key." Tạo **một key riêng cho người duyệt** trong một dự án Google Cloud riêng, xóa sau khi app được duyệt. |
| Quảng cáo | **Có**, ứng dụng chứa quảng cáo |
| Xếp hạng nội dung | Xem mục dưới |
| Đối tượng mục tiêu | Chỉ chọn **18 tuổi trở lên** (Google chỉ cấp Gemini key cho người từ 18 tuổi). Ứng dụng không thu hút trẻ em: **Không** |
| Ứng dụng tin tức | Không |
| Ứng dụng chính phủ, tài chính, sức khỏe | Không |
| Mã nhận dạng quảng cáo (Advertising ID) | **Có**, dùng cho Quảng cáo và tiếp thị, Phân tích (SDK AdMob tự thêm quyền `AD_ID`) |
| Quyền nhạy cảm | Chỉ có micro (luyện nói) và thông báo (nhắc học). Bản build đã gỡ quyền báo thức chính xác; app không dùng vị trí, danh bạ, ảnh |

### Xếp hạng nội dung (bảng hỏi IARC)

Chọn danh mục **Tham khảo, tin tức hoặc giáo dục**. Trả lời:
- Bạo lực, tình dục, ngôn từ thô tục, ma túy, cờ bạc: **Không**.
- Người dùng tương tác hoặc chia sẻ nội dung với nhau: **Không** (không có chat giữa người dùng).
- Chia sẻ vị trí: **Không**. Mua hàng số: **Không**.
- Nếu có câu hỏi về nội dung do AI tạo: **Có**, nói rõ là AI hội thoại học tiếng Anh, có bộ lọc an toàn của Google Gemini và nút báo cáo trong app.

### An toàn dữ liệu (Data safety)

Câu hỏi chung:
- **Thu thập hoặc chia sẻ dữ liệu?** Có.
- **Mã hóa khi truyền?** Có (mọi kết nối HTTPS).
- **Cho phép yêu cầu xóa dữ liệu?** Có. Dữ liệu học tập nằm trên máy: người dùng gỡ app và tắt/xóa bản sao lưu Google (xóa trong app chỉ xóa API key và kho bài). Báo cáo đã gửi và dữ liệu trên máy chủ: xóa theo yêu cầu qua email.
- **Tài khoản?** Không có tài khoản.

Loại dữ liệu khai báo:

| Loại dữ liệu | Thu thập | Chia sẻ | Bắt buộc? | Mục đích |
|---|---|---|---|---|
| Thông tin cá nhân → Tên (tên gọi người dùng nhập, gửi tới Gemini để gia sư xưng hô) | Có | Không¹ | Không bắt buộc | Chức năng ứng dụng, Cá nhân hóa |
| Âm thanh → Bản ghi giọng nói | Có | Không¹ | Không bắt buộc | Chức năng ứng dụng |
| Hoạt động trong ứng dụng → Nội dung khác do người dùng tạo (câu trả lời, câu hỏi gửi tới AI) | Có | Không¹ | Không bắt buộc | Chức năng ứng dụng |
| Hoạt động trong ứng dụng → Lượt tương tác với ứng dụng | Có | Có (AdMob) | Bắt buộc | Quảng cáo, Phân tích |
| Mã thiết bị hoặc mã khác → Advertising ID | Có | Có (AdMob) | Bắt buộc | Quảng cáo, Phân tích, Chống gian lận |
| Vị trí → Vị trí gần đúng (AdMob suy ra từ IP) | Có | Có (AdMob) | Bắt buộc | Quảng cáo, Chống gian lận |
| Thông tin và hiệu suất ứng dụng → Nhật ký sự cố, Chẩn đoán | Có | Có (AdMob) | Bắt buộc | Phân tích, Chống gian lận |
| Thông tin tài chính → Nhật ký mua hàng (gói PRO qua RevenueCat; người cài từ link mời: máy chủ mời bạn đối chiếu lần mua đầu) | Có | Không | Bắt buộc · không phải tạm thời | Chức năng ứng dụng, Phân tích |
| Hoạt động trong ứng dụng → Nội dung khác do người dùng tạo (bài học/bài luyện do AI tạo gửi lên thư viện cộng đồng, kèm ngôn ngữ giải thích) | Có | Không² | Bắt buộc (không tắt được) | Chức năng ứng dụng |
| Mã thiết bị hoặc mã khác → mã cài đặt ngẫu nhiên của thư viện cộng đồng (Worker lưu SHA-256 có muối) | Có | Không | Bắt buộc | Chức năng ứng dụng, Chống gian lận |
| Mã thiết bị hoặc mã khác → mã điện thoại đã băm của chương trình mời bạn | Có | Không | Không bắt buộc (chỉ khi mở mục mời bạn hoặc cài từ link mời) | Chức năng ứng dụng, Chống gian lận |
| Mã thiết bị hoặc mã khác → mã cài đặt Firebase (Remote Config) | Có | Không | Bắt buộc | Chức năng ứng dụng |
| Mã thiết bị hoặc mã khác → mã phiên bản ứng dụng của Firebase Analytics | Có | Không | Không bắt buộc (tắt được trong app) | Phân tích |
| Hoạt động trong ứng dụng → Lượt tương tác với ứng dụng (Firebase Analytics: màn hình đã mở, loại hoạt động đã xong) | Có | Không | Không bắt buộc (tắt được trong app) | Phân tích |
| Vị trí → Vị trí gần đúng (Firebase Analytics suy ra từ IP) | Có | Không | Không bắt buộc (tắt được trong app) | Phân tích |

¹ Giọng nói và nội dung gửi thẳng tới Google Gemini **theo thao tác của người dùng, bằng key của chính họ**. Google coi đây là "xử lý thay mặt" chứ không phải chia sẻ. Nếu muốn thận trọng hơn, có thể đánh dấu "Chia sẻ" cho các dòng có dấu ¹, không bị phạt.

AppLovin MAX, Meta Audience Network và Pangle (có sẵn trong app, chỉ chạy khi bật `ads_applovin`) thu thập cùng các loại dữ liệu như AdMob; khai báo không đổi, trừ khi trang hướng dẫn An toàn dữ liệu của từng hãng ghi thêm loại khác lúc bật.

Play Console gộp theo loại dữ liệu: loại nào AdMob cũng thu thập (tương tác, vị trí gần đúng, mã thiết bị) thì khai một lần, chọn "Bắt buộc" và đánh dấu đủ mọi mục đích.

² Chỉ áp dụng khi build có `COMMUNITY_LIBRARY_URL`. Nội dung lưu trên máy chủ Cloudflare của chính nhà phát triển và hiện cho người học khác cùng ngôn ngữ trong app, không chuyển cho bên thứ ba. Từ 15/12/2026 app luôn gửi nội dung AI (không còn công tắc), nên phải khai "Bắt buộc"; nếu muốn thận trọng hơn có thể đánh dấu "Chia sẻ".

Không khai báo: email, danh bạ, ảnh, tin nhắn, vị trí chính xác, thông tin thanh toán (số thẻ do Google Play xử lý), sức khỏe. Nếu sau này bật máy chủ đếm lượt (`PRO_QUOTA_URL`), mục *Mã thiết bị hoặc mã khác* đã khai báo sẵn (do AdMob) — chỉ cần chắc chắn có mục đích "Chống gian lận". Tên gọi người dùng nhập được gửi tới Gemini trong lời dặn cho gia sư AI nên phải khai ở dòng *Tên*.

## E. Thử nghiệm kín (bắt buộc với tài khoản cá nhân mới)

Tài khoản cá nhân tạo sau 13/11/2023 phải chạy **thử nghiệm kín với ít nhất 12 người, liên tục trong 14 ngày**, rồi mới được xin phát hành chính thức. Thử nghiệm nội bộ và thử nghiệm mở **không** được tính.

1. **Kiểm thử → Thử nghiệm kín → Tạo kênh** → tạo danh sách email người thử (nên mời 15–20 người để dự phòng người rời đi).
2. **Tạo bản phát hành** → tải file `.aab` → dán ghi chú phát hành → gửi duyệt. Lần đầu Google duyệt mất vài giờ đến vài ngày.
3. Sau khi duyệt, gửi **link tham gia** cho người thử. Họ bấm link → **Trở thành người thử nghiệm** → cài app từ CH Play. Họ phải **giữ trạng thái tham gia đủ 14 ngày** và nên mở app vài lần.
4. Trong 14 ngày, nếu sửa lỗi thì tải `.aab` mới lên **đúng kênh thử nghiệm kín đó** (versionCode tự tăng). Điều quan trọng là người thử không rời chương trình, đừng xóa kênh hay danh sách người thử.
5. Đủ 14 ngày → **Bảng điều khiển → Xin quyền truy cập bản chính thức**, trả lời câu hỏi (gợi ý):
   - *Bạn tuyển người thử thế nào?* Bạn bè, đồng nghiệp và người học tiếng Anh trong các nhóm học tôi tham gia.
   - *Họ dùng app thế nào, phản hồi gì?* Học 6000 từ mỗi ngày, tạo bài học, luyện nói Live. Phản hồi về giao diện, tốc độ tải và hướng dẫn lấy API key, tôi đã cập nhật theo phản hồi.
   - *App dành cho ai?* Người Việt từ 18 tuổi học tiếng Anh giao tiếp và từ vựng.
   - *Khác biệt?* Lộ trình 6.000 từ theo Mindmap có sẵn, chạy trên máy, AI dùng key riêng của người học.
6. Được duyệt → **Bản chính thức → Tạo bản phát hành** từ bản đã thử nghiệm.

Mẫu tin nhắn mời người thử nghiệm:

```
Mình đang ra mắt app học tiếng Anh "Engmio" trên CH Play và cần 14 ngày thử nghiệm kín.
1) Gửi mình email Gmail bạn dùng trên điện thoại Android.
2) Khi mình gửi link, bấm "Trở thành người thử nghiệm" rồi cài app từ CH Play.
3) Giữ app đủ 14 ngày (đừng rời chương trình thử nghiệm), thỉnh thoảng mở học vài phút.
Cảm ơn bạn nhiều!
```

## F. Kiểm tra trước mỗi lần gửi duyệt

- [ ] File `.aab` (không phải `.apk`), versionCode lớn hơn lần trước
- [ ] targetSdk 36 (repo đã đặt sẵn; Google bắt buộc từ 31/08/2026)
- [ ] `ADMOB_TEST_DEVICES` có mã máy của bạn (bản phát hành dùng mã quảng cáo thật, bản Debug dùng mã test). **Không bấm quảng cáo trên máy của chính mình.**
- [ ] `CONTACT_EMAIL`, `REPORT_FORM_*` đã đặt (log build có dòng "báo cáo AI: gửi vào Google Form")
- [ ] Đã cài thử `.apk` release: nhập key → tạo bài → luyện nói → bấm 🚩 gửi thử → dòng báo cáo xuất hiện trong Google Sheets
- [ ] Link chính sách mở được trên điện thoại
- [ ] Bản release đã bật R8 (`minifyEnabled true`): cài bản ký khóa lên máy thật và thử đủ nói/đọc giọng, thông báo nhắc học (có icon), quảng cáo, chia sẻ, đổi ngôn ngữ trước khi gửi duyệt. Nếu app đóng đột ngột hoặc một tính năng native mất tác dụng chỉ ở bản release thì thiếu luật giữ lớp trong `android/app/proguard-rules.pro`

### Cảnh báo thường gặp trong Play Console

- **"Mức độ tối ưu hoá mã DEX thấp hơn ngưỡng"** (cần ≥ 25%): do bản release không làm rối mã. Đã xử lý bằng R8 trong `build.gradle`. Điểm chỉ cập nhật sau khi tải bản `.aab` mới lên; nếu Play báo thiếu tệp giải mã (deobfuscation), tệp ánh xạ nằm trong `.aab` và cũng có thể tải lên thủ công ở mục Tối ưu hoá/Gỡ lỗi.
- **"Màn hình tràn viền" / "API lỗi thời cho chế độ tràn viền"**: là khuyến nghị, không chặn phát hành. Giao diện đã chừa vùng thanh trạng thái bằng `env(safe-area-inset-*)`. Phần API lỗi thời thường đến từ thư viện biên dịch sẵn (Google Ads, Material…), nên được xử lý khi cập nhật thư viện đó; bấm "Đọc thêm" trong cảnh báo để xem lớp nào gọi.
