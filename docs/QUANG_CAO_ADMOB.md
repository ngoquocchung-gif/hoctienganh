# Quảng cáo AdMob trong English AI Tutor

## 1. Thiết kế đặt quảng cáo

Mục tiêu: kiếm thu nhập mà **không phá trải nghiệm học**, và tuân thủ chính sách AdMob / Google Play về quảng cáo xen kẽ (chỉ đặt ở điểm chuyển tiếp tự nhiên, không bật bất ngờ, không hiện ngay sau một quảng cáo khác).

| Định dạng | Vị trí | Quy tắc |
|---|---|---|
| **Banner thích ứng** | Đáy khung chat; khung chat tự đẩy lên, không che nội dung | Hiện sau 20 giây đầu. **Ẩn** khi gõ phím, ghi âm, mở bảng cài đặt/lệnh, trong mọi WebApp (Mindmap, Giáo viên Live, Phiên dịch, IELTS/SAT, Học hôm nay, Tạo bài), trong lúc quảng cáo toàn màn hình, trong thời gian không quảng cáo |
| **Xen kẽ (interstitial)** | Ở **điểm dừng tự nhiên**, hiện khi người học bấm sang việc tiếp theo | Điểm dừng: hết bài nghe, có kết quả bài viết, có nhận xét bài nói, xong phiên ôn tập, đạt mục tiêu 6000 từ trong ngày, báo cáo tuần, mỗi 10 câu quiz, rời WebApp sau phiên ≥ 3 phút. **Không bao giờ**: khi mở/thoát app, khi đang trả lời câu hỏi, chấm thẻ, nghe audio, ghi âm, giữa phiên Live hay phiên dịch. Có thông báo "Quảng cáo ngắn" trước khi hiện. Giới hạn: cách nhau ≥ 4 phút, tối đa 8 lần/ngày, không trong 2 phút đầu |
| **Video thưởng (rewarded)** | tab Cá nhân → Quảng cáo → "🎁 Xem 1 video → tắt quảng cáo 2 giờ" | Hoàn toàn tự nguyện. Phần thưởng: tắt banner và quảng cáo xen kẽ trong 2 giờ |
| **Mở ứng dụng (App Open)** | Khi người học **quay lại** app sau ≥ 4 phút ở ngoài | **Không bao giờ**: lần mở app đầu tiên, phiên đầu tiên sau khi cài, khi vừa rời app để lấy API key / mở link / chọn file (15 phút), khi đang mở Giáo viên Live, phiên dịch, màn học, đang ghi âm hay phát audio, trong thời gian tắt quảng cáo. Cách quảng cáo toàn màn hình trước ≥ 5 phút, tối đa 3 lần/ngày |
| **Quảng cáo gốc (Native)** | Một thẻ nhỏ trên **Trang chủ**, giữa các nút chính và mục "Luyện kỹ năng", có nhãn "Quảng cáo" | Google SDK tự vẽ (nhãn Ad + AdChoices). Tạm ẩn khi sang tab khác, mở bảng, mở màn học, đang gõ, khi quảng cáo toàn màn hình hiện, trong thời gian tắt quảng cáo. Không có quảng cáo phù hợp thì ô tự ẩn, không để khoảng trống |
| Banner thu gọn (collapsible) | Không dùng riêng | Plugin chưa hỗ trợ; banner thích ứng thường dùng chính mã banner |

Người học đọc trọn kết quả (nhận xét bài nói, bài viết) trước; quảng cáo chỉ xuất hiện khi họ bấm chuyển tiếp. Cách này được AdMob khuyến nghị (giống quảng cáo giữa các màn chơi).

**Đồng ý quyền riêng tư (UMP):** trước mọi yêu cầu quảng cáo, app chạy biểu mẫu đồng ý của Google (bắt buộc cho người dùng EEA/Anh/Thụy Sĩ). Nếu quy định yêu cầu, menu có nút "🔒 Tùy chọn quyền riêng tư quảng cáo" để người dùng đổi lựa chọn.

**Mức nội dung quảng cáo:** mặc định `ParentalGuidance` (chặn quảng cáo cho tuổi teen/người lớn), phù hợp app học tập. Chỉnh bằng biến `ADS_MAX_RATING` (`General`, `ParentalGuidance`, `Teen`, `MatureAudience`). Nới mức này có thể tăng doanh thu nhưng giảm độ "sạch".

**Gắn VIP sau này:** gọi `Ads.setPremium(true)` khi người dùng mua gói bỏ quảng cáo, mọi quảng cáo sẽ tắt.

Mã nguồn: `src/ads.js`. Kiểm thử: `python3 tools/e2e_ads.py` (15/15 quy tắc) và `python3 tools/e2e_ads_open.py` (17/17 quy tắc mở ứng dụng + quảng cáo gốc).

---

## 2. Các bước thiết lập để có thu nhập

1. **Tạo tài khoản AdMob** tại admob.google.com (dùng tài khoản Google của bạn). Điền thông tin thanh toán và thuế. Google chuyển tiền khi số dư đạt ngưỡng thanh toán.
2. **Thêm ứng dụng**: Apps → Add app → Android. Nếu chưa có trên Google Play, chọn "No" (liên kết sau). Ghi lại **App ID** dạng `ca-app-pub-XXXXXXXXXXXXXXXX~YYYYYYYYYY`.
3. **Tạo các ad unit**: *Banner*, *Interstitial*, *Rewarded*, *App open*, *Native advanced*. Với Rewarded, đặt phần thưởng `adfree` × 1. Ghi lại các **Ad unit ID** dạng `ca-app-pub-…/…`.
4. **Đưa ID vào GitHub**: repo → Settings → Secrets and variables → Actions → tab **Variables** → New repository variable:
   - `ADMOB_APP_ID`, `ADMOB_BANNER_ID`, `ADMOB_INTERSTITIAL_ID`, `ADMOB_REWARDED_ID`, `ADMOB_APP_OPEN_ID`, `ADMOB_NATIVE_ID` (`ADMOB_COLLAPSIBLE_ID` không bắt buộc)
   - Tắt riêng từng loại: `ADS_APP_OPEN` = `false`, `ADS_NATIVE` = `false`.
   - (khi thử trên máy của bạn) `ADMOB_TEST_DEVICES`: mã thiết bị thử, lấy trong Logcat dòng "Use RequestConfiguration.Builder().setTestDeviceIds(…)".
   - Tắt toàn bộ quảng cáo: `ADS_ENABLED` = `false`.
   Không đặt biến nào thì APK dùng **mã quảng cáo thử nghiệm của Google** (hiện chữ "Test Ad", không có tiền, an toàn).
5. **Tuyệt đối không tự bấm quảng cáo thật** trên máy của bạn. Google có thể khóa tài khoản vì lưu lượng không hợp lệ. Khi thử APK có ID thật, khai báo máy của bạn là thiết bị thử (bước 4).
6. **Chính sách quyền riêng tư**: đăng `docs/privacy-policy.md` lên một địa chỉ công khai (ví dụ GitHub Pages hoặc Google Sites). Google Play bắt buộc có đường dẫn này với app có quảng cáo.
7. **app-ads.txt**: điền mã nhà xuất bản (`pub-…`) vào `docs/app-ads.txt` và đặt file ở thư mục gốc của website nhà phát triển, ví dụ `https://tên-miền-của-bạn/app-ads.txt`. Website này phải trùng với "Website" khai báo trên Google Play. Thiếu app-ads.txt, nhiều nhà quảng cáo sẽ không mua, doanh thu giảm.
8. **Google Play Console** (khi phát hành):
   - *App content → Ads*: chọn "Yes, my app contains ads".
   - *Data safety*: khai báo Advertising ID và dữ liệu thiết bị được AdMob thu thập để quảng cáo và phân tích.
   - *Target audience*: nên chọn **13+** hoặc **18+**. Nếu chọn có trẻ dưới 13 tuổi, app phải theo Families Policy: bật `childDirected`, nội dung quảng cáo `General`, doanh thu thấp hơn nhiều.
   - Liên kết app trên Play với app trong AdMob.
9. **Theo dõi doanh thu** trong báo cáo AdMob (eCPM, số lần hiển thị, tỷ lệ khớp quảng cáo).

## 3. Ước lượng thu nhập

Doanh thu ≈ Σ (số lần hiển thị ÷ 1000 × eCPM) theo từng định dạng.

eCPM phụ thuộc rất nhiều vào quốc gia người dùng, mùa vụ và định dạng. Video thưởng và quảng cáo xen kẽ có eCPM cao hơn banner nhiều lần. Với người dùng chủ yếu ở Việt Nam, eCPM thấp hơn đáng kể so với Mỹ hay châu Âu. Hãy chạy 1–2 tuần rồi lấy eCPM thật trong báo cáo AdMob để ước lượng. Cách tăng doanh thu mà vẫn giữ trải nghiệm tốt:
- giữ người học quay lại mỗi ngày (lịch gửi 6000 từ, nhắc ôn): nhiều phiên hơn thì nhiều điểm dừng hơn;
- quảng bá nút "xem video để tắt quảng cáo", vì video thưởng có eCPM cao nhất;
- bật **mediation** trong AdMob khi lượng người dùng đủ lớn;
- giới hạn trong `ads.js` (khoảng cách 4 phút, 8 lần/ngày) có thể nới dần bằng biến `ADS_INTERSTITIAL_GAP_SEC`, `ADS_MAX_PER_DAY`, nhưng nên theo dõi tỷ lệ giữ chân người dùng trước khi tăng.
