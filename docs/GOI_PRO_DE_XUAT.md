# Gói PRO – thiết kế, định giá và đề xuất khóa tính năng

> Ngày 06/12/2026, cập nhật 07/12/2026 (đợt 22: hạn mức theo tháng, Phiên dịch 2 lượt/tháng, Luyện thi chỉ dành cho PRO). Mã nguồn: `src/premium.js` (logic + trang PRO), `src/app.js` (điểm chặn `AppHost.apiFetch`, thẻ PRO ở Cá nhân), `src/index.html` (huy hiệu), `src/app.css` mục 11, `tools/build.py` (`app.config.json → pro`).

## 1. Tóm tắt

- **Khóa có hạn mức** ba tính năng giọng nói: **Trò chuyện với giáo viên** (kênh `teacher_live`), **Hội thoại Live** (kênh `voice_live`) và **Phiên dịch Live** (`translator`); **khóa hẳn** **Luyện thi IELTS & SAT** (chỉ dành cho PRO, không dùng thử).
- **Miễn phí mỗi tháng**: 10 lượt Trò chuyện với giáo viên, 10 lượt Hội thoại Live, **2 lượt Phiên dịch Live** (chu kỳ 30 ngày tính từ lượt đầu tiên). Một lượt = một buổi Live bắt đầu thành công; buổi hỏng ngay đầu (người học chưa nói câu nào, dưới 60 giây) được hoàn lượt. Buổi miễn phí với giáo viên và Hội thoại Live dài tối đa 4 phút.
- **PRO** = không giới hạn các tính năng trên (cả thời gian mỗi buổi) + **mở Luyện thi IELTS & SAT** + **không quảng cáo**. 4 lộ trình đóng phí theo tháng: 1 · 3 · 6 · 12 tháng.
- Chống lách lượt miễn phí: xem mục 6 (máy chủ đếm lượt tùy chọn `tools/pro-quota-worker`, buổi miễn phí tối đa 4 phút; PRO không giới hạn thời gian). Máy chủ cần cập nhật cột `interp` và `CYCLE_DAYS=30` (xem README của máy chủ).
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
| Trò chuyện với giáo viên (Live) | **Khóa theo lượt** (đã làm): 10 lượt/tháng, buổi 4 phút | Khác biệt lớn nhất của app, cảm giác "có giáo viên riêng". |
| Hội thoại Live | **Khóa theo lượt** (đã làm): 10 lượt/tháng, buổi 4 phút; có chọn giáo viên + giọng đọc | Cùng loại trải nghiệm giọng nói thời gian thực. |
| Luyện thi IELTS & SAT (thi thử, chấm điểm) | **Khóa hẳn, chỉ dành cho PRO** (đã làm ở đợt 22, không dùng thử; tắt bằng `PRO_LOCK_EXAM=0`) | Người luyện thi có mục tiêu và hạn chót → sẵn sàng trả tiền nhất. |
| Phiên dịch Live | **Khóa theo lượt: 2 lượt miễn phí mỗi tháng** (đã làm ở đợt 22; `PRO_FREE_INTERP`, không giới hạn thời gian mỗi buổi trừ khi đặt `PRO_FREE_INTERP_MIN`) | Rất hữu ích khi đi du lịch/làm việc nhưng ngoài trọng tâm học; 2 lượt đủ để dùng thử, muốn dùng thường xuyên thì lên PRO. |
| Phân tích sau buổi học / báo cáo tuần chi tiết | Đưa vào PRO như **quà tặng thêm**, không khóa hẳn | Làm PRO "đáng tiền" hơn mà không làm người miễn phí thấy thiếu. |
| Xưởng tạo bài, Bài học AI | Giữ miễn phí | Tốn lượt của key người dùng; khóa sẽ bị coi là "thu tiền trên key của tôi". |
| 6000 từ, Bài theo trình độ, Luyện kỹ năng, Kho bài, Sao lưu | **Không khóa** | Là động cơ thói quen và đánh giá tốt trên CH Play; khóa sẽ tăng gỡ app. |
| Không quảng cáo | Gộp vào PRO (đã làm) | Lợi ích rõ ràng, chi phí 0. |

**Đòn bẩy lớn nhất về lâu dài:** rào cản số 1 của app là phải tự lấy API key. Một gói cao hơn (ví dụ "PRO+") **không cần key** – app gọi AI qua máy chủ trung gian của bạn (Cloudflare Worker giữ key trả phí) – sẽ chuyển đổi tốt hơn nhiều và cho phép giá gần mức ELSA/Speak, đổi lại bạn phải trả chi phí AI theo lượt và cần giới hạn sử dụng. Nên thử sau khi gói PRO hiện tại có số liệu.

**Kết luận đề xuất:** khóa như hiện tại (3 tính năng giọng nói theo lượt/tháng + Luyện thi chỉ dành cho PRO). Sau 4–6 tuần có số liệu thì chỉnh hạn mức bằng biến `PRO_FREE_LIMIT` / `PRO_FREE_INTERP` mà không sửa mã (thử 6 hoặc 8 lượt nếu tỉ lệ nâng cấp thấp; giữ 10 nếu lượng gỡ app tăng). Lưu ý: nếu build chưa cấu hình thanh toán (chưa có `REVENUECAT_ANDROID_KEY`/Google Play) thì không ai là PRO → Luyện thi bị khóa với tất cả; đặt `PRO_LOCK_EXAM=0` để mở lại.

## 5. Cách bật thanh toán (checklist)

1. **Play Console → Kiếm tiền → Gói thuê bao**: tạo 4 gói thuê bao (ví dụ `pro_1m`, `pro_3m`, `pro_6m`, `pro_12m`), mỗi gói một base plan tự gia hạn đúng chu kỳ; thêm ưu đãi **dùng thử miễn phí 7 ngày** cho `pro_12m` (tùy chọn). Đặt giá VND như bảng mục 2.
2. **RevenueCat** (app.revenuecat.com): tạo project → thêm app Android `vn.englishcoach.aitutor` → nối Google Play bằng service account JSON (theo hướng dẫn của RevenueCat) → nhập 4 sản phẩm → tạo **entitlement `pro`** gắn cả 4 → tạo **Offering "default"** (đặt làm current) với 4 package chuẩn: `$rc_monthly` → pro_1m, `$rc_three_month` → pro_3m, `$rc_six_month` → pro_6m, `$rc_annual` → pro_12m.
3. (Đã làm sẵn) `AndroidManifest.xml`: MainActivity dùng `launchMode="singleTop"` – RevenueCat yêu cầu `standard`/`singleTop`, `singleTask` có thể hủy giao dịch khi người mua xác nhận qua app ngân hàng.
   **Plugin thanh toán:** đã thêm sẵn `@revenuecat/purchases-capacitor` (^15.1.0, hỗ trợ Capacitor 8) vào `package.json`; GitHub Actions chạy `npm install` nên tự cài khi build – **không cần chạy lệnh trên máy**. Bước "Check payment plugin is installed" trong workflow báo ✅/❌.
4. **GitHub → Settings → Secrets and variables → Actions → Variables**: `REVENUECAT_ANDROID_KEY` = khóa SDK công khai Android (bắt đầu `goog_`, không phải khóa bí mật). Tùy chọn: `PRO_ENTITLEMENT` (mặc định `pro`), `PRO_FREE_LIMIT` (10), `PRO_CYCLE_DAYS` (14).
5. **Thử**: thêm Gmail thử nghiệm vào *License testing* của Play Console, cài bản từ kênh thử nghiệm nội bộ, mua thử từng gói, thử hủy, thử "Khôi phục giao dịch" trên máy thứ hai.
6. **Cập nhật pháp lý trước khi phát hành**: chính sách quyền riêng tư (`src/privacy.html`, `docs/play/website/privacy-policy.html`) và mục **An toàn dữ liệu** trên Play Console phải thêm "Lịch sử mua hàng" (RevenueCat nhận mã giao dịch và một mã người dùng ẩn danh). **Đã làm 06/12/2026:** thêm dòng RevenueCat vào `docs/play/website/privacy-policy.html`; An toàn dữ liệu khai báo *Thông tin tài chính → Nhật ký mua hàng* (thu thập, không chia sẻ, bắt buộc, mục đích Chức năng + Phân tích) — xem `docs/play/HUONG_DAN_CH_PLAY.md`.

## 6. Chống lách lượt miễn phí và rủi ro (cập nhật 06/12/2026)

### 6.1 Các mẹo người dùng có thể thử và cách đã chặn

| # | Mẹo lách | Trước đây | Cách chặn | Cần máy chủ? |
|---|---|---|---|---|
| 1 | **Gỡ app rồi cài lại** | Có lại các lượt miễn phí | Bộ đếm ở máy chủ theo mã máy (SHA-256 của Android ID – không đổi khi cài lại) | Có |
| 2 | **Cài đặt → Ứng dụng → Xóa dữ liệu** | Có lại các lượt miễn phí | Như mục 1 | Có |
| 3 | **Chỉnh đồng hồ lùi** hơn 1 ngày | Lượt bị reset (lỗi của bản trước) | Đồng hồ một chiều: thời gian app thấy không bao giờ lùi; đã bỏ đoạn reset khi giờ lùi | Không |
| 4 | **Chỉnh đồng hồ tiến** 30 ngày để qua chu kỳ | Có lượt mới | Có máy chủ: dùng giờ máy chủ. Không máy chủ: chỉnh tiến được 1 lần nhưng chỉnh lại thì chu kỳ sau bị đẩy ra tương lai, không lặp được | Có (chặn hẳn) |
| 5 | **Chặn tên miền máy chủ** (tường lửa, DNS) rồi cài lại | – | Lần cài này chưa đối chiếu được máy chủ → chưa cho buổi miễn phí. Đã đối chiếu rồi mới mất mạng → vẫn học bằng số trên máy tối đa 2 ngày, gửi bù sau | Có |
| 6 | **Sửa bộ nhớ app thành "PRO"** (máy root/chỉnh sửa) | Thành PRO vĩnh viễn | Trên Android chỉ tin trạng thái PRO do Google Play/RevenueCat xác nhận trong 3 ngày gần nhất; app chưa bán gói thì không thể có PRO; trạng thái thử nghiệm "dev" bị bỏ qua | Không |
| 7 | Gói **hết hạn + chỉnh giờ lùi** | Vẫn còn PRO | Hạn gói so với đồng hồ một chiều + RevenueCat xác nhận lại mỗi lần mở app | Không |
| 8 | **Một lượt nói cả ngày** (không bấm kết thúc) | 1 lượt = không giới hạn thời gian | Buổi miễn phí với giáo viên tối đa 4 phút (`PRO_FREE_TEACHER_MIN`), Hội thoại Live cũng 4 phút (`PRO_FREE_SESSION_MIN`); gói PRO không giới hạn thời gian: báo trước 1 phút, hết giờ giáo viên tổng kết rồi kết thúc, 20 giây không dừng thì đóng trang. Tính theo giờ thật nên để chạy nền không kéo dài được | Không |
| 9 | **Bắt đầu rồi thoát ngay liên tục** để được hoàn lượt | Hoàn không giới hạn | Tối đa 3 lần hoàn mỗi chu kỳ, chỉ buổi < 60 giây chưa nói câu nào, trong 10 phút | Không (máy chủ kiểm tra lại) |
| 10 | **Khôi phục bản sao lưu cũ** để lấy lại số lượt | – | Bản sao lưu không chứa `app_pro_*` (đã có từ trước) | Không |
| 11 | **Gửi trùng / bấm nhiều buổi cùng lúc** | – | Máy chủ trừ có điều kiện trong một câu lệnh, cùng mã buổi không trừ 2 lần | Có |
| 12 | **Dùng thử 7 ngày nhiều lần** | – | Google Play chỉ cho dùng thử một lần mỗi tài khoản Google. Trên Play Console, đặt điều kiện ưu đãi là *chưa từng mua gói thuê bao nào của app* | Cấu hình Play |
| 13 | **Mua rồi đòi hoàn tiền trên Google Play nhưng vẫn giữ PRO** | – | RevenueCat thu hồi quyền khi nhận thông báo hoàn tiền: phải bật *Real-time developer notifications* (Pub/Sub) theo hướng dẫn RevenueCat; app hỏi lại RevenueCat mỗi lần mở | Cấu hình RevenueCat |
| 14 | Gọi thẳng API máy chủ với mã máy giả | – | Có `APP_KEY`, kiểm tra định dạng, giới hạn 60 yêu cầu/10 phút/máy. Kẻ làm được việc này cũng phải sửa app (mục 6.2) | Có |

**Muốn chặn mục 1, 2, 4, 5, 11 phải triển khai máy chủ đếm lượt**: `tools/pro-quota-worker/README.md` (Cloudflare Worker + D1, gói miễn phí đủ dùng, khoảng 15 phút). Chưa triển khai thì app vẫn chạy như trước với số đếm trên máy, các mục còn lại vẫn có tác dụng.

### 6.2 Những gì không chặn hoàn toàn được

- **Sửa và đóng gói lại APK** (xóa đoạn kiểm tra trong `premium.js`): mọi kiểm tra nằm trong app đều có thể bị gỡ. Vì buổi Live chạy bằng API key của chính người dùng, nhà phát triển **không mất chi phí AI** khi bị lách, chỉ mất phần doanh thu từ số rất ít người biết sửa APK. Muốn chặn tiếp: dùng **Play Integrity API** (máy chủ chỉ trả lời app cài từ CH Play, chưa bị sửa) – cần thêm thư viện Play Integrity và giải mã token ở Worker; nên làm khi doanh thu đủ lớn.
- **Khôi phục cài đặt gốc** (đổi Android ID) hoặc **dùng nhiều điện thoại/máy ảo**: mỗi máy có lượt riêng. Cái giá quá cao so với 10 buổi miễn phí nên chấp nhận.
- Lượt miễn phí lúc **mất kết nối máy chủ** (tối đa 2 ngày) được ghi trên máy rồi gửi bù; gỡ app trong lúc đó thì các lượt chưa gửi bị mất.

### 6.3 Rủi ro khác

- **Quyền PRO** do RevenueCat xác minh với Google Play; app lưu đệm tối đa 3 ngày khi mất mạng.
- Phần Python (`billing.py`) không tham gia: `app_runtime` vẫn cấp VIP nội bộ như trước; PRO chỉ nằm ở vỏ app. Không đổi schema SQLite.
- **Máy chủ đếm lượt gửi mã máy đã mã hóa** → khai báo An toàn dữ liệu (*Mã thiết bị*, mục đích chống gian lận, không chia sẻ). Chính sách quyền riêng tư trong app tự thêm dòng này khi build có `PRO_QUOTA_URL`; bản trên web phải tự sửa.
- Máy chủ sập hoặc đặt sai `PRO_QUOTA_KEY`: người đã đối chiếu trong 2 ngày vẫn học được; người mới cài sẽ thấy "chưa kiểm tra được lượt miễn phí". Thử kỹ trên kênh thử nghiệm trước khi phát hành.
- **Lời khuyên nạp nhiều key từ nhiều Gmail**: Điều khoản API của Google (mục 2(d) "API Limitations") cấm cố tình lách giới hạn; chưa có câu trả lời chính thức cho trường hợp này. Rủi ro thuộc về tài khoản Google của người dùng; nếu muốn an toàn hơn, đổi câu thành "mỗi key ở một dự án khác nhau".
- **CHƯA XÁC MINH trên điện thoại thật** (môi trường này không có Android SDK): plugin RevenueCat, plugin gốc `DeviceIdentity`. Phần logic (đếm lượt, chặn, đồng hồ, hoàn lượt, giới hạn thời lượng, máy chủ) đã chạy thử trên Chromium + Worker chạy bằng Node: `tools/e2e_pro_exploits.py` (21 tình huống), `tools/test_pro_worker.mjs` (16 tình huống).

## 7. Nên theo dõi

Tỉ lệ người dùng chạm hết lượt · tỉ lệ mở trang PRO → bấm đăng ký → mua thành công (theo gói) · tỉ lệ dùng thử chuyển thành trả tiền · tỉ lệ hủy sau tháng đầu · số buổi Live/người/tuần trước và sau khi khóa · tỉ lệ gỡ app và điểm đánh giá CH Play.

## Nguồn tham khảo

- Giá ELSA Speak tại Việt Nam: https://vn.elsaspeak.com/en/homepage
- So sánh giá app luyện nói tại Việt Nam (ELSA Premium, Speak…): https://speakshark.com/best-english-speaking-app-in-vietnam
- Chính sách gói thuê bao của Google Play: https://support.google.com/googleplay/android-developer/answer/9900533
- Hướng dẫn minh bạch gói thuê bao (dùng thử, cách hủy): https://android-developers.googleblog.com/2020/04/building-user-trust-through-more.html
- Giá RevenueCat: https://www.revenuecat.com/pricing
- Câu hỏi về nhiều key miễn phí từ nhiều tài khoản (Điều khoản API mục 2(d)): https://discuss.ai.google.dev/t/is-it-allowed-to-use-friends-free-tier-api-keys-for-a-shared-project/190686
