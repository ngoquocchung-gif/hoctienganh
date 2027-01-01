# Chính sách quyền riêng tư – Engmio

*Cập nhật: 24/12/2026 · Nhà phát triển: TradeScope Apps · Liên hệ: tradescope.support@gmail.com*

Tóm tắt: Ứng dụng không có tài khoản. Máy chủ của nhà phát triển không lưu tiến độ học hay API key của bạn. Thư viện cộng đồng luôn nhận nội dung học do AI tạo, kèm một mã cài đặt đã mã hóa, lưu riêng theo ngôn ngữ giải thích. Tiến độ học và API key của bạn được lưu trên điện thoại, và trong bản sao lưu Google của chính bạn nếu bạn bật sao lưu. Khi bạn dùng tính năng AI, nội dung liên quan (kể cả tên gọi và trình độ để cá nhân hóa) được gửi thẳng tới Google Gemini bằng API key của chính bạn. Ứng dụng hiển thị quảng cáo Google AdMob / AppLovin.

## 1. Dữ liệu lưu trên thiết bị của bạn
- Tên gọi bạn nhập, trình độ, mục tiêu học, tiến độ 6000 từ, điểm số, lịch ôn, lỗi hay gặp, lịch sử học và trò chuyện với giáo viên AI và bài học đã tạo.
- Gemini API key và (nếu bạn nhập) Cloudflare API token / Account ID.
- Dữ liệu này nằm trong bộ nhớ riêng của ứng dụng, nhà phát triển không thu thập và không xem được. Bạn có thể xuất bản sao lưu hoặc xóa API key trong tab Cá nhân.
- Nếu bạn bật sao lưu của Google trên điện thoại, Android Backup lưu vào tài khoản Google của bạn API key, số lượt miễn phí đã dùng và một bản sao gần như toàn bộ dữ liệu học (tên gọi, hồ sơ, tiến độ, lịch sử trò chuyện, bài học; không gồm audio) để khôi phục khi bạn cài lại ứng dụng hoặc đổi máy. API key và số lượt miễn phí còn được giữ trong Google Block Store cho cùng mục đích. Nhà phát triển không nhận và không xem được các bản này.

## 2. Dữ liệu gửi tới bên thứ ba khi bạn dùng tính năng

| Dịch vụ | Dữ liệu gửi đi | Mục đích |
|---|---|---|
| Google Gemini API · [Điều khoản](https://ai.google.dev/gemini-api/terms) · [Quyền riêng tư](https://policies.google.com/privacy) | Câu trả lời, câu hỏi bạn nhập; bản ghi giọng nói khi bạn luyện nói, hội thoại Live, phiên dịch; nội dung cần tạo bài, chấm bài, đọc thành tiếng. Để cá nhân hóa, giáo viên AI còn nhận tên gọi, trình độ, mục tiêu, lỗi hay gặp và ghi nhớ về các buổi học trước. Gửi kèm API key của bạn. | Tạo bài học, chấm điểm, hội thoại, phát âm. Với gói miễn phí của Google, Google có thể dùng nội dung để cải thiện dịch vụ theo điều khoản của Google. |
| Cloudflare Workers AI (tùy chọn) · [Quyền riêng tư](https://www.cloudflare.com/privacypolicy/) | Mô tả bằng chữ của ảnh minh họa, kèm token của bạn. | Tạo ảnh minh họa cho bài học, chỉ khi bạn nhập token. |
| Google AdMob · [Cách Google dùng dữ liệu quảng cáo](https://policies.google.com/technologies/ads) | Mã nhận dạng quảng cáo (Advertising ID), thông tin thiết bị, địa chỉ IP và vị trí gần đúng suy ra từ IP, tương tác với ứng dụng và quảng cáo, dữ liệu chẩn đoán và hiệu suất. | Hiển thị và đo lường quảng cáo, chống gian lận. Ở khu vực yêu cầu, ứng dụng hỏi sự đồng ý của bạn (Google UMP); bạn đổi lựa chọn trong Cá nhân → Quyền riêng tư quảng cáo, hoặc tắt quảng cáo cá nhân hóa trong cài đặt Google của điện thoại. |
| AppLovin MAX · Meta Audience Network · Pangle · [AppLovin](https://legal.applovin.com/privacy/) · [Meta](https://www.facebook.com/privacy/policy/) · [Pangle](https://www.pangleglobal.com/privacy) | Mã nhận dạng quảng cáo (Advertising ID), thông tin thiết bị, địa chỉ IP và vị trí gần đúng suy ra từ IP, tương tác với ứng dụng và quảng cáo, dữ liệu chẩn đoán và hiệu suất. | Hiển thị và đo lường quảng cáo, chống gian lận, khi nhà phát triển bật các mạng quảng cáo này. Ở khu vực yêu cầu, chỉ cá nhân hóa quảng cáo khi bạn đồng ý. |
| Firebase Remote Config (Google) · [Quyền riêng tư](https://firebase.google.com/support/privacy) | Mã cài đặt Firebase, địa chỉ IP, ngôn ngữ, quốc gia, múi giờ, phiên bản ứng dụng và Android. | Nhận cấu hình từ xa của nhà phát triển, ví dụ bật hoặc tắt quảng cáo. Không gửi nội dung học tập. |
| Google Analytics for Firebase · [Quyền riêng tư](https://firebase.google.com/support/privacy) | Mã phiên bản ứng dụng ngẫu nhiên do Firebase tạo, màn hình đã mở, loại hoạt động đã hoàn thành, thao tác với quảng cáo và gói PRO, thời lượng dùng, ngôn ngữ, loại máy, phiên bản ứng dụng và Android, vị trí gần đúng suy ra từ địa chỉ IP. | Thống kê cách dùng để cải thiện ứng dụng. Không gửi tên, câu trả lời, nội dung học, ghi âm hay API key. Bạn bật hoặc tắt trong Cá nhân → Dữ liệu; ở châu Âu, mục này tắt cho tới khi bạn bật. |
| Thư viện bài học cộng đồng của nhà phát triển (Cloudflare R2 + D1) – nếu phiên bản của bạn bật | Nội dung giáo dục do AI tạo luôn được gửi lên thư viện (bài học, bài luyện nghe/nói/viết, câu hỏi, đáp án, giải thích, từ vựng, ảnh minh họa, audio), kèm ngôn ngữ giải thích và một mã cài đặt ngẫu nhiên đã mã hóa một chiều. Máy chủ còn nhận từ khóa bạn tìm trong thư viện; ghi mã đó cùng mã bài khi bạn mở một bài; ghi lý do và mã bài khi bạn báo cáo; mã hóa một chiều địa chỉ IP để chống spam. Không gửi lịch sử trò chuyện, cuộc gọi Live, ghi âm/giọng nói, bài viết của bạn, điểm số, tiến độ, hồ sơ, API key hay thông tin đăng nhập. Email trong bài được thay bằng email mẫu, bài có khóa API hoặc tên của bạn không được gửi, ảnh được xóa EXIF. Bộ lọc không bảo đảm phát hiện mọi thông tin cá nhân, vì vậy đừng đưa thông tin riêng vào yêu cầu tạo bài. | Lưu một bản dùng chung theo ngôn ngữ giải thích để người học cùng ngôn ngữ dùng lại; đếm lượt tải, chống trùng, chống spam, kiểm duyệt. Nội dung đã chia sẻ, lịch sử mở bài và báo cáo chưa tự xóa. Muốn gỡ một bài, hãy bấm 🚩 hoặc email nhà phát triển. |
| Mời bạn (máy chủ Cloudflare của nhà phát triển) | Mã điện thoại đã băm một chiều, mã mời, ngày cài từ link mời, ngày bắt đầu học và hạn PRO được tặng. Chỉ gửi khi bạn mở mục mời bạn hoặc cài ứng dụng từ link mời. Nếu bạn cài từ link mời rồi mua PRO: thêm mã khách hàng RevenueCat, gói đã mua và ngày mua. | Cộng PRO cho người mời và chống gian lận. |
| Google Play Billing & RevenueCat (khi mua gói PRO) · [Google Payments](https://payments.google.com/payments/apis-secure/get_legal_document?ldo=0&ldt=privacynotice) · [Quyền riêng tư RevenueCat](https://www.revenuecat.com/privacy) | Mã giao dịch Google Play, gói đã mua, thời hạn, một mã người dùng ẩn danh do RevenueCat tạo. Không gửi tên, email hay dữ liệu học tập. | Xác nhận, gia hạn và khôi phục gói PRO. Thanh toán do Google Play xử lý. Cũng dùng để thống kê doanh thu. |
| Máy chủ đếm lượt miễn phí của nhà phát triển (Cloudflare) – nếu phiên bản của bạn bật | Mã máy đã mã hóa một chiều (SHA-256 của Android ID, không gửi mã gốc), tính năng dùng (giáo viên/Hội thoại Live/Phiên dịch Live), mã cuộc gọi Live và thời điểm. Không gửi tên, email, API key hay nội dung hội thoại. | Đếm lượt miễn phí và chống gian lận. Mã cuộc gọi được dọn sau khoảng 30 ngày; bộ đếm theo mã máy được đặt lại theo chu kỳ nhưng chưa tự xóa. |
| YouTube (video hướng dẫn lấy API key) · [Quyền riêng tư](https://policies.google.com/privacy) | Địa chỉ IP, thông tin thiết bị và dữ liệu xem, chỉ khi bạn mở video. | Phát video hướng dẫn trong ứng dụng. |
| Báo cáo nội dung AI (khi bạn bấm 🚩) | Lý do, ghi chú của bạn, tên màn hình, đoạn chữ đang hiện trên màn hình lúc báo cáo (bạn xem trước được), phiên bản ứng dụng và thời điểm. Chỉ API key và token được che, nên đoạn chữ có thể chứa tên, câu trả lời hoặc nội dung học của bạn. Báo cáo được gửi cho nhà phát triển qua Google Forms hoặc email. | Giúp nhà phát triển cải thiện bộ lọc nội dung. Chưa có cơ chế tự xóa: báo cáo được giữ tới khi nhà phát triển xóa hoặc bạn yêu cầu xóa. |

Mọi kết nối dùng HTTPS. Nhà phát triển không bán dữ liệu của bạn. Google, Cloudflare và RevenueCat có thể xử lý dữ liệu trên máy chủ đặt ngoài quốc gia bạn đang ở, kể cả ngoài Việt Nam.

## 3. Quyền ứng dụng yêu cầu
- Micro: chỉ khi bạn bấm ghi âm để luyện nói, hội thoại Live hoặc phiên dịch.
- Thông báo: nhắc học từ mới và ôn tập theo giờ bạn chọn (tạo ngay trên máy).
- Internet: gọi các dịch vụ ở mục 2.

## 4. Lưu giữ và xóa dữ liệu
- Dữ liệu trên máy được giữ tới khi bạn xóa hoặc gỡ ứng dụng. Xóa API key trong ứng dụng không xóa tiến độ, hồ sơ hay lịch sử học với giáo viên AI.
- Muốn xóa toàn bộ: xóa API key trong ứng dụng, gỡ ứng dụng, rồi tắt hoặc xóa bản sao lưu trong phần sao lưu Google của điện thoại. Nếu không, dữ liệu có thể được khôi phục khi cài lại.
- Dữ liệu trên máy chủ của nhà phát triển và báo cáo đã gửi chưa có cơ chế tự xóa (trừ địa chỉ IP đã mã hóa, khoảng 2 ngày, và mã cuộc gọi, khoảng 30 ngày); được giữ tới khi nhà phát triển xóa hoặc bạn yêu cầu xóa.
- Gửi yêu cầu xóa tới địa chỉ liên hệ. Bản ghi trên máy chủ chỉ gắn với mã đã mã hóa, nên có thể chúng tôi cần hỏi thêm và không phải lúc nào cũng xác định được bản ghi của bạn.
- Google, RevenueCat, Cloudflare và YouTube giữ dữ liệu họ xử lý theo chính sách của họ.

## 5. Bảo mật
Dữ liệu trên máy nằm trong vùng lưu riêng mà Android dành cho ứng dụng, dữ liệu truyền đi dùng HTTPS. Máy chủ của nhà phát triển chỉ lưu mã máy, mã cài đặt và địa chỉ IP ở dạng mã hóa một chiều; phần quản trị thư viện được bảo vệ bằng mã bí mật. API key trên máy không được mã hóa thêm, vì vậy hãy khóa màn hình điện thoại và đổi key nếu mất máy. Không biện pháp nào an toàn tuyệt đối.

## 6. Độ tuổi
Ứng dụng dành cho người từ 18 tuổi trở lên (Google chỉ cấp Gemini API key cho người từ 18 tuổi) và không hướng tới trẻ em.

## 7. Quyền của bạn
Bạn kiểm soát dữ liệu trên máy (xuất, khôi phục, xóa). Theo pháp luật bảo vệ dữ liệu cá nhân (tại Việt Nam: Luật số 91/2025/QH15), bạn có quyền được biết; đồng ý, không đồng ý hoặc rút lại đồng ý; xem và chỉnh sửa; yêu cầu cung cấp, xóa, hạn chế hoặc phản đối việc xử lý; khiếu nại, tố cáo, khởi kiện, yêu cầu bồi thường; và yêu cầu cơ quan có thẩm quyền bảo vệ dữ liệu của mình. Dữ liệu do Google/Cloudflare xử lý tuân theo chính sách của họ; bạn có thể xóa hoặc tạo lại API key bất kỳ lúc nào tại aistudio.google.com. Gửi yêu cầu hoặc câu hỏi tới: tradescope.support@gmail.com

## 8. Thay đổi chính sách
Khi chính sách thay đổi, ngày cập nhật ở đầu trang sẽ được sửa và nội dung mới có hiệu lực từ phiên bản ứng dụng kế tiếp.
