# Gói PRO – thiết kế, định giá và đề xuất khóa tính năng

> Ngày 06/12/2026. Mã nguồn: `src/premium.js` (logic + trang PRO), `src/app.js` (điểm chặn `AppHost.apiFetch`, thẻ PRO ở Cá nhân), `src/index.html` (huy hiệu), `src/app.css` mục 11, `tools/build.py` (`app.config.json → pro`).

## 1. Tóm tắt

- **Khóa có hạn mức** hai tính năng cốt lõi: **Trò chuyện với giáo viên** (cô Lily, buổi Live kênh `teacher_live`) và **Hội thoại Live** (kênh `voice_live`).
- **Miễn phí 10 lượt mỗi tính năng, mỗi 2 tuần** (chu kỳ tính từ lượt đầu tiên). Một lượt = một buổi Live bắt đầu thành công; buổi hỏng ngay đầu (người học chưa nói câu nào, dưới 60 giây) được hoàn lượt.
- **PRO** = không giới hạn hai tính năng trên + **không quảng cáo**. 4 lộ trình đóng phí theo tháng: 1 · 3 · 6 · 12 tháng.
- Thanh toán bắt buộc qua **Google Play Billing** (hàng số trong app phân phối qua CH Play). Mã nguồn dùng **RevenueCat** làm lớp xác minh giao dịch (không cần máy chủ riêng; miễn phí tới 2.500 USD doanh thu theo dõi/tháng, sau đó 1%).
- Khi chưa cấu hình thanh toán, app vẫn chạy đầy đủ: lượt miễn phí được đếm, trang PRO hiện bình thường, nút đăng ký báo "sắp mở".

## 2. Lộ trình đóng phí (giá đề xuất)

| Lộ trình | Giá | Quy ra tháng | Tiết kiệm | Ghi chú trên trang PRO |
|---|---|---|---|---|
| **12 tháng · Thành thạo** | 599.000đ | ≈ 49.900đ | −37% | Huy hiệu "Tiết kiệm nhất", chọn sẵn, **7 ngày dùng thử** |
| 6 tháng · Bứt phá | 349.000đ | ≈ 58.200đ | −26% | |
| 3 tháng · Tăng tốc | 199.000đ | ≈ 66.300đ | −16% | Huy hiệu "Phổ biến" |
| 1 tháng · Khởi động | 79.000đ | 79.000đ | – | Hủy bất cứ lúc nào |

**Vì sao mức giá này:**
- App dùng **API key của chính người học** (bạn không trả tiền AI cho mỗi lượt), nên giá có thể thấp hơn hẳn các app tự trả chi phí AI mà vẫn lãi.
- Đối thủ tại Việt Nam: ELSA Pro 1 năm niêm yết trên web Việt Nam khoảng 1.095.000đ (thường có mã giảm); các bảng so sánh ghi ELSA Premium khoảng 270.000–350.000đ/tháng và Speak khoảng 480.000đ/tháng. Mức 79.000đ/tháng và ~50.000đ/tháng cho gói năm đặt app vào nhóm "rẻ hơn rõ rệt" – phù hợp với việc người học vẫn phải tự lấy key.
- Gói năm rẻ hơn ~35–40% so với trả theo tháng là mức phổ biến của các app học ngôn ngữ, đủ hấp dẫn để kéo người dùng lên gói dài (giữ chân tốt hơn, ít hủy hơn).
- Giá hiển thị trong app chỉ là giá dự phòng; khi đã nối Google Play, trang PRO tự lấy **giá thật** (`priceString`) và tự tính "≈ …/tháng", "−…%". Dùng thử chỉ được quảng cáo khi gói trên cửa hàng thực sự có ưu đãi dùng thử.

## 3. Thiết kế trang PRO (đã làm)

Mục tiêu: người học hiểu ngay mình được gì, thấy rõ mình sắp hết lượt, chọn gói dễ, tin tưởng khi trả tiền.

1. **Khối mở đầu nền tối + vàng**: "ENGLISH AI TUTOR PRO", tiêu đề lợi ích ("Nói tiếng Anh mỗi ngày với cô Lily – không giới hạn").
2. **Lý do mở trang**: khi hết lượt, khung đỏ nói rõ tính năng nào hết và **mấy ngày nữa làm mới** (khan hiếm có thật, không giả).
3. **Đồng hồ lượt**: 2 thanh "đã dùng x/10" cho từng tính năng.
4. **4 lợi ích** có icon: gọi cô Lily không giới hạn (116 chủ đề, 64 chủ điểm ngữ pháp), Hội thoại Live không giới hạn, giáo viên nhớ điểm yếu, không quảng cáo.
5. **Chọn lộ trình** dạng thẻ radio: tên + "tên chặng" (Khởi động/Tăng tốc/Bứt phá/Thành thạo) + mục tiêu ngắn, giá tổng, giá quy ra tháng, % tiết kiệm, huy hiệu.
6. **Bảng so sánh Miễn phí ↔ PRO**, 3 câu hỏi thường gặp (PRO có thay API key không – trả lời thẳng là **không**; cách hủy; đổi máy).
7. **Nút chính dính đáy**: "Dùng thử 7 ngày miễn phí" hoặc "Đăng ký 3 tháng · 199.000đ"; ngay dưới là **điều khoản gia hạn tự động và cách hủy** (Google Play bắt buộc công khai thời hạn dùng thử, giá sau dùng thử, chu kỳ trừ tiền và cách hủy), "Thanh toán an toàn qua Google Play · Hủy bất cứ lúc nào", Khôi phục giao dịch, Quyền riêng tư.
8. **Điểm chạm** trong app (không làm phiền giữa bài): huy hiệu "Còn N lượt miễn phí" trên thẻ cô Lily (Trang chủ, Gia sư AI) và ô Hội thoại Live; dải "Nâng cấp PRO" ở Gia sư AI; thẻ PRO đầu tab Cá nhân; nhắc nhẹ bằng toast khi còn ≤ 3 lượt; trang PRO tự mở khi hết lượt.
9. Không dùng lời chứng thực/đánh giá bịa, không đếm ngược giả – chỉ số liệu thật của người dùng.

## 4. Nên khóa thêm tính năng nào?

Nguyên tắc: **khóa thứ tạo "khoảnh khắc wow" và tốn nhiều lượt, mở miễn phí thứ tạo thói quen hằng ngày**. Thói quen (học từ, bài theo trình độ) giữ người dùng ở lại đủ lâu để họ gặp giới hạn của tính năng wow và chịu trả tiền.

| Tính năng | Đề xuất | Lý do |
|---|---|---|
| Trò chuyện với giáo viên (Live) | **Khóa theo lượt** (đã làm) | Khác biệt lớn nhất của app, cảm giác "có giáo viên riêng". |
| Hội thoại Live | **Khóa theo lượt** (đã làm) | Cùng loại trải nghiệm giọng nói thời gian thực. |
| Luyện thi IELTS & SAT (thi thử, chấm điểm) | **Nên khóa theo lượt** ở đợt sau, ví dụ 3 bài thi thử/2 tuần | Người luyện thi có mục tiêu và hạn chót → sẵn sàng trả tiền nhất. |
| Phiên dịch Live | Cân nhắc khóa theo phút (ví dụ 30 phút/tuần) | Rất hữu ích khi đi du lịch/làm việc, nhưng ngoài trọng tâm học; theo dõi số người dùng trước khi khóa. |
| Phân tích sau buổi học / báo cáo tuần chi tiết | Đưa vào PRO như **quà tặng thêm**, không khóa hẳn | Làm PRO "đáng tiền" hơn mà không làm người miễn phí thấy thiếu. |
| Xưởng tạo bài, Bài học AI | Giữ miễn phí | Tốn lượt của key người dùng; khóa sẽ bị coi là "thu tiền trên key của tôi". |
| 6000 từ, Bài theo trình độ, Luyện kỹ năng, Kho bài, Sao lưu | **Không khóa** | Là động cơ thói quen và đánh giá tốt trên CH Play; khóa sẽ tăng gỡ app. |
| Không quảng cáo | Gộp vào PRO (đã làm) | Lợi ích rõ ràng, chi phí 0. |

**Đòn bẩy lớn nhất về lâu dài:** rào cản số 1 của app là phải tự lấy API key. Một gói cao hơn (ví dụ "PRO+") **không cần key** – app gọi AI qua máy chủ trung gian của bạn (Cloudflare Worker giữ key trả phí) – sẽ chuyển đổi tốt hơn nhiều và cho phép giá gần mức ELSA/Speak, đổi lại bạn phải trả chi phí AI theo lượt và cần giới hạn sử dụng. Nên thử sau khi gói PRO hiện tại có số liệu.

**Kết luận đề xuất:** nên khóa như đã làm (2 tính năng giọng nói, 10 lượt/2 tuần), chưa khóa thêm. Sau 4–6 tuần có số liệu, cân nhắc thêm Luyện thi IELTS & SAT vào PRO. Có thể chỉnh số lượt miễn phí bằng biến `PRO_FREE_LIMIT` mà không sửa mã (thử 6 hoặc 8 lượt nếu tỉ lệ nâng cấp thấp; giữ 10 nếu lượng gỡ app tăng).

## 5. Cách bật thanh toán (checklist)

1. **Play Console → Kiếm tiền → Gói thuê bao**: tạo 4 gói thuê bao (ví dụ `pro_1m`, `pro_3m`, `pro_6m`, `pro_12m`), mỗi gói một base plan tự gia hạn đúng chu kỳ; thêm ưu đãi **dùng thử miễn phí 7 ngày** cho `pro_12m` (tùy chọn). Đặt giá VND như bảng mục 2.
2. **RevenueCat** (app.revenuecat.com): tạo project → thêm app Android `vn.englishcoach.aitutor` → nối Google Play bằng service account JSON (theo hướng dẫn của RevenueCat) → nhập 4 sản phẩm → tạo **entitlement `pro`** gắn cả 4 → tạo **Offering "default"** (đặt làm current) với 4 package chuẩn: `$rc_monthly` → pro_1m, `$rc_three_month` → pro_3m, `$rc_six_month` → pro_6m, `$rc_annual` → pro_12m.
3. **Cài plugin** trên máy có mạng: `npm install @revenuecat/purchases-capacitor` rồi `npx cap sync android`; **commit cả `package.json` và `package-lock.json`** (CI chạy `npm ci`, thiếu lock sẽ lỗi). Plugin tự thêm quyền `com.android.vending.BILLING`.
4. **GitHub → Settings → Secrets and variables → Actions → Variables**: `REVENUECAT_ANDROID_KEY` = khóa SDK công khai Android (bắt đầu `goog_`, không phải khóa bí mật). Tùy chọn: `PRO_ENTITLEMENT` (mặc định `pro`), `PRO_FREE_LIMIT` (10), `PRO_CYCLE_DAYS` (14).
5. **Thử**: thêm Gmail thử nghiệm vào *License testing* của Play Console, cài bản từ kênh thử nghiệm nội bộ, mua thử từng gói, thử hủy, thử "Khôi phục giao dịch" trên máy thứ hai.
6. **Cập nhật pháp lý trước khi phát hành**: chính sách quyền riêng tư (`src/privacy.html`, `docs/play/website/privacy-policy.html`) và mục **An toàn dữ liệu** trên Play Console phải thêm "Lịch sử mua hàng" (RevenueCat nhận mã giao dịch và một mã người dùng ẩn danh). *Chưa sửa trong lần này – cần bạn quyết định nội dung.*

## 6. Giới hạn và rủi ro

- **Lượt miễn phí lưu trên máy** (localStorage, không đưa vào bản sao lưu). Người dùng có thể làm mới bằng cách xóa dữ liệu app – nhưng sẽ mất toàn bộ tiến độ học, nên rủi ro thấp. Muốn chặt hơn cần máy chủ đếm lượt.
- **Quyền PRO** được RevenueCat xác minh với Google Play; app lưu đệm trạng thái để dùng được khi mất mạng và tắt khi hết hạn.
- Phần Python (`billing.py`) không tham gia: `app_runtime` vẫn cấp VIP nội bộ như trước; PRO chỉ nằm ở vỏ app. Không đổi schema SQLite.
- **Lời khuyên nạp nhiều key từ nhiều Gmail**: đã thêm theo yêu cầu. Lưu ý Điều khoản API của Google (mục 2(d) "API Limitations") cấm cố tình lách giới hạn; trên diễn đàn Gemini, nhà phát triển đang hỏi chính câu "dùng key miễn phí từ nhiều tài khoản có tính là lách giới hạn không" và chưa có câu trả lời chính thức. Rủi ro thuộc về tài khoản Google của người dùng (key/project có thể bị khóa), không ảnh hưởng app; nếu muốn an toàn hơn, đổi câu thành "mỗi key ở một dự án khác nhau" hoặc khuyên bật thanh toán cho key.
- Build Android có plugin RevenueCat **CHƯA XÁC MINH** trong môi trường này (không có Android SDK, không có mạng để cài plugin). Phần không cần plugin (đếm lượt, chặn, trang PRO, huy hiệu) đã chạy thử trên Chromium.

## 7. Nên theo dõi

Tỉ lệ người dùng chạm hết lượt · tỉ lệ mở trang PRO → bấm đăng ký → mua thành công (theo gói) · tỉ lệ dùng thử chuyển thành trả tiền · tỉ lệ hủy sau tháng đầu · số buổi Live/người/tuần trước và sau khi khóa · tỉ lệ gỡ app và điểm đánh giá CH Play.

## Nguồn tham khảo

- Giá ELSA Speak tại Việt Nam: https://vn.elsaspeak.com/en/homepage
- So sánh giá app luyện nói tại Việt Nam (ELSA Premium, Speak…): https://speakshark.com/best-english-speaking-app-in-vietnam
- Chính sách gói thuê bao của Google Play: https://support.google.com/googleplay/android-developer/answer/9900533
- Hướng dẫn minh bạch gói thuê bao (dùng thử, cách hủy): https://android-developers.googleblog.com/2020/04/building-user-trust-through-more.html
- Giá RevenueCat: https://www.revenuecat.com/pricing
- Câu hỏi về nhiều key miễn phí từ nhiều tài khoản (Điều khoản API mục 2(d)): https://discuss.ai.google.dev/t/is-it-allowed-to-use-friends-free-tier-api-keys-for-a-shared-project/190686
