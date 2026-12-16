# Chính sách quyền riêng tư – English AI Tutor

*Cập nhật: [ngày] · Nhà phát triển: [tên của bạn] · Liên hệ: [email]*

English AI Tutor là ứng dụng học tiếng Anh chạy trên điện thoại của bạn. Chính sách này giải thích dữ liệu nào được xử lý và ở đâu.

## 1. Dữ liệu học tập lưu trên thiết bị
Tiến độ học, từ vựng, lỗi sai, lịch ôn, bài học đã tạo, lịch sử trò chuyện với gia sư và tên bạn nhập đều **lưu trong bộ nhớ của ứng dụng trên điện thoại**. Nhà phát triển không có máy chủ thu thập các dữ liệu này. Bạn có thể xuất hoặc khôi phục bản sao lưu, xóa kho bài và xóa API key trong phần Cài đặt.

**Sao lưu của Google (Android Backup).** Nếu bạn bật sao lưu của Google trên điện thoại, một thư mục nhỏ của ứng dụng (API key, bài học dạng chữ, số lượt miễn phí đã dùng; không gồm audio) được Android Backup lưu vào tài khoản Google của chính bạn để tự khôi phục khi bạn gỡ rồi cài lại ứng dụng hoặc chuyển sang điện thoại mới. Nhà phát triển không nhận và không xem được dữ liệu này; Google xử lý theo chính sách của Google. Muốn xóa hẳn, hãy xóa API key và kho bài trong ứng dụng, hoặc tắt/xóa bản sao lưu trong Cài đặt → Google → Sao lưu của điện thoại.

## 2. Dịch vụ AI (Google Gemini) và các dịch vụ bạn tự cấu hình
Ứng dụng dùng **API key do bạn tự cung cấp** để gửi nội dung học tập (văn bản, giọng nói khi bạn ghi âm hoặc dùng chế độ Live) trực tiếp tới Google Gemini để tạo bài học, chấm bài và hội thoại. Dữ liệu này được Google xử lý theo điều khoản của Gemini API. Nếu bạn cấu hình thêm, ứng dụng cũng gửi yêu cầu tới Groq (văn bản) hoặc Cloudflare (tạo ảnh minh họa). API key được lưu trên thiết bị (và trong bản sao lưu Google của bạn nếu bạn bật sao lưu, xem mục 1); nhà phát triển không nhận được key.

## 2b. Thư viện bài học cộng đồng
Nếu phiên bản ứng dụng có thư viện cộng đồng, nội dung giáo dục do AI tạo (bài học, bài luyện nghe/nói/viết, câu hỏi, đáp án, giải thích, từ vựng, ảnh minh họa, audio bài học và bài nghe) **luôn** được gửi tới máy chủ Cloudflare (R2 + D1) của nhà phát triển, kèm ngôn ngữ giải thích của bài và một mã cài đặt ngẫu nhiên (máy chủ chỉ lưu dạng mã hóa một chiều) để chống spam. Thư viện chia riêng theo ngôn ngữ giải thích: bài chỉ hiện cho người học cùng ngôn ngữ. Đây là một phần chức năng của ứng dụng và không có tùy chọn tắt. **Không bao giờ gửi** lịch sử trò chuyện, cuộc gọi Live, ghi âm và giọng nói của bạn, bài viết bạn tự viết, điểm số, nhận xét, tiến độ, hồ sơ, API key hay thông tin đăng nhập; ứng dụng kiểm tra và không gửi nội dung có khóa API hoặc tên của bạn, thay email bằng email mẫu, ảnh được xóa thông tin EXIF trước khi gửi. Nội dung đã chia sẻ là nội dung giáo dục ẩn danh và có thể được giữ trong thư viện; nhà phát triển có thể ẩn hoặc xóa nội dung bị báo cáo. Muốn gỡ một bài, hãy bấm 🚩 trong bài hoặc email nhà phát triển.

## 3. Quảng cáo (Google AdMob)
Ứng dụng miễn phí và hiển thị quảng cáo của Google AdMob. AdMob có thể thu thập và sử dụng **mã nhận dạng quảng cáo (Advertising ID)**, thông tin thiết bị, địa chỉ IP, dữ liệu tương tác với quảng cáo và thông tin chẩn đoán để hiển thị, đo lường quảng cáo và chống gian lận. Tại các khu vực có yêu cầu (như EEA, Vương quốc Anh, Thụy Sĩ), ứng dụng hỏi ý kiến đồng ý của bạn qua biểu mẫu của Google trước khi yêu cầu quảng cáo, và bạn có thể thay đổi lựa chọn trong Cài đặt → Tùy chọn quyền riêng tư quảng cáo. Bạn cũng có thể đặt lại hoặc xóa Advertising ID trong cài đặt Android.
Tìm hiểu cách Google sử dụng dữ liệu: https://policies.google.com/technologies/partner-sites

## 4. Quyền của ứng dụng
- **Micro**: chỉ dùng khi bạn ghi âm, nói chuyện với giáo viên AI Live, phiên dịch hoặc luyện phát âm.
- **Thông báo**: nhắc danh sách từ hằng ngày và lịch ôn tập.
- **Internet**: kết nối tới các dịch vụ nêu trên (và thư viện cộng đồng nếu có).

## 5. Trẻ em
Ứng dụng dành cho người từ 18 tuổi trở lên, không hướng tới trẻ em và không cố ý thu thập dữ liệu của trẻ em.

## 6. Liên hệ
Mọi câu hỏi về quyền riêng tư, vui lòng gửi tới [email].
