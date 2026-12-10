# Gói PRO và quảng cáo AdMob

Mã nguồn: PRO ở `src/premium.js` (logic + trang PRO), `src/app.js` (điểm chặn `AppHost.apiFetch`, thẻ PRO ở Cá nhân), `src/index.html` (huy hiệu), `tools/build.py` (`app.config.json → pro`), máy chủ đếm lượt `tools/pro-quota-worker`. Quảng cáo ở `src/ads.js`. Phần Python (`billing.py`) không tham gia: `app_runtime` vẫn cấp VIP nội bộ; PRO chỉ nằm ở vỏ app, không đổi schema SQLite.

---

## Phần 1. Gói PRO

### 1.1 Quy tắc hiện hành

- **Khóa theo lượt** ba tính năng giọng nói: Trò chuyện với giáo viên (kênh `teacher_live`), Hội thoại Live (`voice_live`), Phiên dịch Live (`translator`, tính năng `interp`). **Khóa hẳn** Luyện thi IELTS & SAT (chỉ PRO, không dùng thử; mở cho mọi người bằng `PRO_LOCK_EXAM=0`).
- **Miễn phí mỗi chu kỳ 30 ngày** (tính từ lượt đầu): 10 lượt giáo viên, 10 lượt Hội thoại Live, 2 lượt Phiên dịch Live. Một lượt = một buổi Live bắt đầu thành công; buổi hỏng ngay đầu (< 60 giây, người học chưa nói câu nào) được hoàn lượt, tối đa 3 lần/chu kỳ trong 10 phút.
- **Buổi miễn phí** với giáo viên và Hội thoại Live tối đa 4 phút; Phiên dịch không hẹn giờ trừ khi đặt `PRO_FREE_INTERP_MIN`. Báo trước 1 phút, hết giờ giáo viên tổng kết rồi kết thúc, 20 giây không dừng thì đóng trang.
- **PRO** = không giới hạn lượt và thời gian, mở Luyện thi IELTS & SAT, không quảng cáo. Bốn lộ trình theo tháng: 1 · 3 · 6 · 12 tháng.
- Thanh toán bắt buộc qua **Google Play Billing**, xác minh bằng **RevenueCat**. Chưa cấu hình thanh toán thì app vẫn chạy: lượt miễn phí được đếm, trang PRO hiện bình thường, nút đăng ký báo "sắp mở" (và Luyện thi bị khóa với tất cả; đặt `PRO_LOCK_EXAM=0` để mở).
- Giá hiển thị là giá dự phòng; khi nối Google Play, trang PRO tự lấy giá thật (`priceString`), tự tính "≈ …/tháng", "−…%". Chỉ quảng cáo dùng thử khi gói trên cửa hàng thực sự có ưu đãi.

| Lộ trình | Giá đề xuất | Quy ra tháng | Ghi chú |
|---|---|---|---|
| 12 tháng · Thành thạo | 599.000đ | ≈ 49.900đ (−37%) | Chọn sẵn, tùy chọn dùng thử 7 ngày |
| 6 tháng · Bứt phá | 349.000đ | ≈ 58.200đ (−26%) | |
| 3 tháng · Tăng tốc | 199.000đ | ≈ 66.300đ (−16%) | Huy hiệu "Phổ biến" |
| 1 tháng · Khởi động | 79.000đ | 79.000đ | Hủy bất cứ lúc nào |

Nguyên tắc khóa: khóa thứ tạo "khoảnh khắc wow" và tốn nhiều lượt (giọng nói thời gian thực, luyện thi), mở miễn phí thứ tạo thói quen (6000 từ, bài theo trình độ, luyện kỹ năng, Kho bài, sao lưu, Xưởng tạo bài, Bài học AI). Chỉnh hạn mức bằng biến CI mà không sửa mã.

### 1.2 Biến cấu hình (GitHub → Settings → Secrets and variables → Actions → Variables)

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `REVENUECAT_ANDROID_KEY` | — | Khóa SDK công khai Android (bắt đầu `goog_`) |
| `PRO_ENTITLEMENT` | `pro` | Tên entitlement |
| `PRO_FREE_LIMIT` | 10 | Lượt miễn phí/chu kỳ cho giáo viên và Hội thoại Live |
| `PRO_FREE_INTERP` | 2 | Lượt miễn phí/chu kỳ cho Phiên dịch Live |
| `PRO_CYCLE_DAYS` | 30 | Độ dài chu kỳ; CI ghi cố định 30 trong `android.yml`, biến GitHub cùng tên không còn tác dụng |
| `PRO_FREE_TEACHER_MIN` / `PRO_FREE_SESSION_MIN` | 4 / 4 | Phút tối đa của buổi miễn phí (giáo viên / Hội thoại Live); `0` = không giới hạn |
| `PRO_FREE_INTERP_MIN` | 0 | Phút tối đa mỗi buổi Phiên dịch miễn phí |
| `PRO_LOCK_EXAM` | bật | `0`/`false` để mở Luyện thi cho mọi người |
| `PRO_QUOTA_URL`, secret `PRO_QUOTA_KEY` | — | Máy chủ đếm lượt (xem 1.4) |

`PRO_FREE_INTERP`, `PRO_FREE_INTERP_MIN`, `PRO_LOCK_EXAM` do `tools/build.py` đọc từ môi trường nhưng workflow chưa truyền; muốn dùng, thêm vào khối `env` của `.github/workflows/android.yml`.

### 1.3 Bật thanh toán (checklist)

1. **Play Console → Kiếm tiền → Gói thuê bao:** tạo 4 gói (ví dụ `pro_1m`, `pro_3m`, `pro_6m`, `pro_12m`), mỗi gói một base plan tự gia hạn; ưu đãi dùng thử 7 ngày cho `pro_12m` (tùy chọn, đặt điều kiện "chưa từng mua gói thuê bao nào của app").
2. **RevenueCat:** tạo project → thêm app Android `vn.englishcoach.aitutor` → nối Google Play bằng service account JSON → nhập 4 sản phẩm → entitlement `pro` gắn cả 4 → Offering "default" (current) với `$rc_monthly` → pro_1m, `$rc_three_month` → pro_3m, `$rc_six_month` → pro_6m, `$rc_annual` → pro_12m. Bật *Real-time developer notifications* để hoàn tiền thu hồi quyền.
3. Plugin `@revenuecat/purchases-capacitor` đã có trong `package.json`; CI tự cài và bước "Check payment plugin is installed" báo ✅/❌. `AndroidManifest.xml` dùng `launchMode="singleTop"` (RevenueCat yêu cầu; `singleTask` có thể hủy giao dịch khi người mua xác nhận qua app ngân hàng).
4. Đặt biến CI ở 1.2.
5. Thử: thêm Gmail vào *License testing*, cài từ kênh thử nghiệm nội bộ, mua thử từng gói, hủy, "Khôi phục giao dịch" trên máy thứ hai.
6. Pháp lý: chính sách quyền riêng tư (`src/privacy.html` tự thêm dòng RevenueCat/máy chủ đếm lượt khi build; bản web `docs/play/website/privacy-policy.html` phải tự cập nhật) và An toàn dữ liệu trên Play Console (xem `docs/play/HUONG_DAN_CH_PLAY.md`).

### 1.4 Chống lách lượt miễn phí

| Mẹo lách | Cách chặn | Cần máy chủ? |
|---|---|---|
| Gỡ cài lại / Xóa dữ liệu app | Bộ đếm ở máy chủ theo SHA-256 của Android ID (`DeviceIdentityPlugin`, không đổi khi cài lại). Khi chưa có máy chủ: bản sao bộ đếm trong `eat_persist/` do Google Auto Backup khôi phục (người dùng tắt sao lưu Google thì không có tác dụng) | Có (chặn hẳn) |
| Chỉnh đồng hồ lùi | Đồng hồ một chiều: thời gian app thấy không bao giờ lùi | Không |
| Chỉnh đồng hồ tiến qua chu kỳ | Có máy chủ: dùng giờ máy chủ. Không: chu kỳ sau bị đẩy ra tương lai, không lặp được | Có (chặn hẳn) |
| Chặn tên miền máy chủ rồi cài lại | Lần cài chưa đối chiếu được → chưa cho buổi miễn phí; đã đối chiếu rồi mất mạng → dùng số trên máy tối đa 2 ngày, gửi bù sau | Có |
| Sửa bộ nhớ thành "PRO" | Trên Android chỉ tin PRO do Google Play/RevenueCat xác nhận trong 3 ngày gần nhất; trạng thái "dev" bị bỏ qua | Không |
| Gói hết hạn + chỉnh giờ lùi | Hạn gói so với đồng hồ một chiều; RevenueCat xác nhận lại mỗi lần mở app | Không |
| Một lượt nói cả ngày | Giới hạn 4 phút theo giờ thật (xem 1.1) | Không |
| Bắt đầu rồi thoát liên tục để hoàn lượt | Tối đa 3 lần hoàn/chu kỳ, chỉ buổi < 60 giây chưa nói câu nào | Không (máy chủ kiểm tra lại) |
| Khôi phục bản sao lưu cũ lấy lại lượt | Bản sao lưu không chứa `app_pro_*` | Không |
| Gửi trùng / nhiều buổi cùng lúc | Máy chủ trừ có điều kiện trong một câu lệnh, cùng mã buổi không trừ hai lần | Có |
| Dùng thử 7 ngày nhiều lần | Google Play chỉ cho một lần mỗi tài khoản; đặt điều kiện ưu đãi ở Play Console | Cấu hình Play |
| Hoàn tiền nhưng vẫn giữ PRO | RevenueCat thu hồi quyền khi nhận thông báo hoàn tiền | Cấu hình RevenueCat |
| Gọi thẳng API máy chủ với mã máy giả | `APP_KEY`, kiểm tra định dạng, 60 yêu cầu/10 phút/máy | Có |

Chặn các mục cần máy chủ phải triển khai `tools/pro-quota-worker` (Cloudflare Worker + D1, xem `tools/pro-quota-worker/README.md`; cần cột `interp` và `CYCLE_DAYS=30`). Chưa triển khai thì app vẫn chạy với số đếm trên máy.

**Không chặn hoàn toàn được:** sửa và đóng gói lại APK (mọi kiểm tra trong app đều gỡ được; vì buổi Live dùng API key của người dùng nên nhà phát triển không mất chi phí AI, chỉ mất doanh thu của số rất ít người; muốn chặn tiếp dùng Play Integrity API ở Worker); khôi phục cài đặt gốc, nhiều điện thoại hoặc máy ảo (mỗi máy một lượt riêng, chấp nhận). Lượt miễn phí lúc mất kết nối máy chủ ghi trên máy rồi gửi bù; gỡ app trong lúc đó thì các lượt chưa gửi bị mất.

**Rủi ro khác:** máy chủ sập hoặc sai `PRO_QUOTA_KEY` → người đã đối chiếu trong 2 ngày vẫn học được, người mới cài thấy "chưa kiểm tra được lượt miễn phí" (thử kỹ trên kênh thử nghiệm). Máy chủ nhận mã máy đã mã hóa → khai báo An toàn dữ liệu (*Mã thiết bị*, chống gian lận, không chia sẻ). Lời khuyên nạp nhiều key từ nhiều Gmail có thể vi phạm Điều khoản API của Google (mục 2(d)); rủi ro thuộc tài khoản của người dùng, nên đổi câu thành "mỗi key ở một dự án khác nhau" nếu muốn an toàn hơn.

**Test:** `python3 tools/e2e_pro_exploits.py` (21 tình huống), `node tools/test_pro_worker.mjs` (16 tình huống), `python3 tools/e2e_live_pro.py`, `node tools/test_live_wakelock.mjs`. Chưa xác minh trên điện thoại thật: plugin RevenueCat và `DeviceIdentity`.

**Nên theo dõi:** tỉ lệ chạm hết lượt, mở trang PRO → đăng ký → mua thành công theo gói, dùng thử → trả tiền, hủy sau tháng đầu, số buổi Live/người/tuần, tỉ lệ gỡ app và điểm đánh giá CH Play. Ý tưởng dài hạn: gói "PRO+" không cần API key (AI qua máy chủ trung gian), đổi lại phải trả chi phí AI theo lượt.

---

## Phần 2. Quảng cáo AdMob

### 2.1 Thiết kế đặt quảng cáo

Mục tiêu: kiếm thu nhập mà không phá trải nghiệm học, tuân thủ chính sách AdMob/Google Play (chỉ đặt ở điểm chuyển tiếp tự nhiên, không bật bất ngờ, không hiện ngay sau một quảng cáo khác).

| Định dạng | Vị trí | Quy tắc |
|---|---|---|
| Banner thích ứng | Đáy khung chat | Hiện sau 20 giây đầu. Ẩn khi gõ, ghi âm, mở bảng, trong mọi WebApp, trong lúc quảng cáo toàn màn hình, trong thời gian không quảng cáo |
| Xen kẽ (interstitial) | Điểm dừng tự nhiên khi người học bấm sang việc tiếp theo | Điểm dừng: hết bài nghe, có kết quả bài viết/nói, xong phiên ôn tập, đạt mục tiêu 6000 từ, báo cáo tuần, mỗi 10 câu quiz, rời WebApp sau phiên ≥ 3 phút. Không bao giờ khi mở/thoát app, đang trả lời, chấm thẻ, nghe audio, ghi âm, giữa phiên Live/dịch. Có thông báo "Quảng cáo ngắn" trước; cách nhau ≥ 4 phút, tối đa 8 lần/ngày, không trong 2 phút đầu |
| Video thưởng | Cá nhân → Quảng cáo → "🎁 Xem 1 video → tắt quảng cáo 2 giờ" | Hoàn toàn tự nguyện |
| Mở ứng dụng (App Open) | Khi người học quay lại app sau ≥ 4 phút ở ngoài | Không bao giờ ở lần mở đầu, phiên đầu sau cài, khi vừa rời app lấy API key/mở link/chọn file (15 phút), trong Live/phiên dịch/màn học/ghi âm/phát audio; cách quảng cáo toàn màn hình trước ≥ 5 phút, tối đa 3 lần/ngày |
| Quảng cáo gốc (Native) | Một thẻ nhỏ ở Trang chủ, nhãn "Quảng cáo" | Tạm ẩn khi sang tab khác, mở bảng, mở màn học, đang gõ; không có quảng cáo thì tự ẩn |

Người học đọc trọn kết quả trước; quảng cáo chỉ hiện khi họ bấm chuyển tiếp. **Đồng ý quyền riêng tư (UMP):** trước mọi yêu cầu quảng cáo, app chạy biểu mẫu đồng ý của Google (bắt buộc EEA/Anh/Thụy Sĩ); menu có "🔒 Tùy chọn quyền riêng tư quảng cáo" khi quy định yêu cầu. **Mức nội dung:** mặc định `ParentalGuidance`, chỉnh bằng `ADS_MAX_RATING` (`General`, `ParentalGuidance`, `Teen`, `MatureAudience`). Người dùng PRO: `Ads.setPremium(true)` tắt mọi quảng cáo.

Test: `python3 tools/e2e_ads.py` (15 quy tắc), `python3 tools/e2e_ads_open.py` (17 quy tắc mở ứng dụng + quảng cáo gốc), `python3 tools/e2e_contrast.py` khi đổi layout.

### 2.2 Thiết lập để có thu nhập

1. Tạo tài khoản AdMob (admob.google.com), điền thanh toán và thuế.
2. Apps → Add app → Android; ghi **App ID** (`ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`).
3. Tạo ad unit: Banner, Interstitial, Rewarded (phần thưởng `adfree` × 1), App open, Native advanced; ghi các Ad unit ID.
4. Đặt biến CI: `ADMOB_APP_ID`, `ADMOB_BANNER_ID`, `ADMOB_INTERSTITIAL_ID`, `ADMOB_REWARDED_ID`, `ADMOB_APP_OPEN_ID`, `ADMOB_NATIVE_ID` (`ADMOB_COLLAPSIBLE_ID` không bắt buộc). Tắt từng loại: `ADS_APP_OPEN=false`, `ADS_NATIVE=false`; tắt tất cả: `ADS_ENABLED=false`. Thử trên máy của bạn: `ADMOB_TEST_DEVICES` (lấy trong Logcat "setTestDeviceIds"). Không đặt biến nào thì APK dùng mã quảng cáo thử nghiệm của Google ("Test Ad", không có tiền).
5. **Tuyệt đối không tự bấm quảng cáo thật** (Google có thể khóa tài khoản); thử APK có ID thật thì khai báo máy là thiết bị thử.
6. Đăng `docs/privacy-policy.md` lên địa chỉ công khai (Play bắt buộc với app có quảng cáo).
7. **app-ads.txt:** điền mã nhà xuất bản (`pub-…`) vào `docs/app-ads.txt` và đặt ở gốc website nhà phát triển, trùng "Website" khai báo trên Google Play (bản mẫu cho website: `docs/play/website/app-ads.txt`).
8. **Play Console:** App content → Ads = "Yes"; Data safety khai Advertising ID và dữ liệu thiết bị AdMob thu thập; Target audience nên 13+ hoặc 18+ (chọn có trẻ dưới 13 thì phải theo Families Policy: `childDirected`, nội dung `General`, doanh thu thấp hơn nhiều); liên kết app Play với app AdMob.
9. Theo dõi eCPM, số lần hiển thị, tỷ lệ khớp trong báo cáo AdMob. Doanh thu ≈ Σ (lượt hiển thị ÷ 1000 × eCPM) theo định dạng; video thưởng và xen kẽ có eCPM cao hơn banner nhiều lần, người dùng Việt Nam thấp hơn Mỹ/châu Âu. Có thể nới giới hạn bằng `ADS_INTERSTITIAL_GAP_SEC`, `ADS_MAX_PER_DAY`, `ADS_REWARD_HOURS` sau khi theo dõi tỷ lệ giữ chân; bật mediation khi lượng người dùng đủ lớn.
