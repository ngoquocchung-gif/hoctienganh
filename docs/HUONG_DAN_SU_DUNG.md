# Hướng dẫn sử dụng Engmio

_Engmio – gia sư tiếng Anh chạy ngay trên điện thoại của bạn. Nội dung giống mục **Hướng dẫn** trong app._

## Mục lục

1. [🔑 Lấy chìa khóa (miễn phí)](#1-key)
2. [🖼️ Ảnh minh họa cho bài tự tạo](#2-image)
3. [🚀 Bắt đầu trong 5 phút](#3-start)
4. [🏠 App có gì: 5 khu vực](#4-home)
5. [📖 Cách học trên màn Bài học](#5-lesson)
6. [📚 Bài học AI](#6-today)
7. [🗺️ Lộ trình 6000 từ vựng](#7-v6)
8. [🎯 Luyện kỹ năng](#8-skills)
9. [👩‍🏫 Giáo viên AI và Hội thoại Live](#9-ai)
10. [🎓 Luyện thi tốt nghiệp THPT môn Tiếng Anh](#10-thpt)
11. [👑 Gói PRO](#11-pro)
12. [🎁 Mời bạn, nhận 1 tuần PRO](#12-invite)
13. [💾 Sao lưu và chuyển sang máy mới](#13-backup)
14. [🔒 Dữ liệu và quyền riêng tư](#14-privacy)
15. [🛠️ Khắc phục sự cố](#15-faq)

<a id="1-key"></a>
## 1. 🔑 Lấy chìa khóa (miễn phí)

_Bắt buộc để gia sư hoạt động · khoảng 3 phút_

**Chìa khóa** là một đoạn mã Google cấp miễn phí, dùng để mở cuộc nói chuyện với giáo viên AI. Trên trang của Google nó có tên là API key. Bạn cần một Gmail cá nhân, từ 18 tuổi trở lên và có Internet.

[🌐 Mở trang lấy chìa khóa](https://aistudio.google.com/apikey)

1. **Mở trang lấy chìa khóa** – Bấm nút **🌐 Mở trang lấy chìa khóa** ở trên. Hoặc mở trình duyệt Chrome và gõ địa chỉ `aistudio.google.com/apikey`.
2. **Đăng nhập Google** – Đăng nhập Gmail cá nhân (không dùng tài khoản trường học, công ty). Lần đầu thì đồng ý điều khoản rồi bấm **Continue**.
3. **Tạo chìa khóa** – Bấm **Create API key** rồi **Create key**. Nếu Google đã tạo sẵn chìa khóa thì bỏ qua bước này.
4. **Sao chép chìa khóa** – Bấm biểu tượng ⧉ cạnh chìa khóa. Chìa khóa bắt đầu bằng **AQ.** hoặc **AIza**.
5. **App đã nhận được chìa khóa** – Quay lại Engmio, app tự nhận chìa khóa. **✓ App đã nhận được chìa khóa!**

> 💡 Một chìa khóa là đã dùng được.

> ⚠️ Giữ chìa khóa như mật khẩu, đừng gửi cho ai. App gửi chìa khóa tới Google; nếu điện thoại bật sao lưu Google, một bản được lưu trong tài khoản của bạn. Lỡ lộ thì xóa chìa khóa trong AI Studio và tạo chìa khóa mới.

> ℹ️ Với bản miễn phí, Google có thể dùng nội dung bạn gửi để cải thiện dịch vụ. Đừng gõ thông tin nhạy cảm (mật khẩu, số tài khoản, giấy tờ tùy thân…) vào bài học.

- **Kiểm tra chìa khóa báo "❌ không hợp lệ hoặc bị chặn"**  
  Thường do sao chép thiếu ký tự hoặc thừa dấu cách. Xóa chìa khóa đó trong app, sao chép lại toàn bộ chìa khóa rồi dán. Nếu vẫn lỗi, tạo chìa khóa mới ở một dự án mới.
- **Báo “hết lượt” hoặc thẻ lỗi nói AI đang quá tải**  
  Đợi ít phút rồi thử lại. Lượt theo ngày được làm mới lúc nửa đêm giờ Thái Bình Dương (Mỹ).

<a id="2-image"></a>
## 2. 🖼️ Ảnh minh họa cho bài tự tạo

_Không bắt buộc · miễn phí qua Cloudflare_

**Bài học AI → Tạo bài học mới** (tab Học tập) có thể kèm ảnh minh họa. Ảnh được tạo ngay trên điện thoại của bạn bằng dịch vụ **Cloudflare Workers AI** (mô hình FLUX.2), dùng tài khoản Cloudflare miễn phí của bạn, có hạn mức miễn phí mỗi ngày. Không có Cloudflare thì bài học vẫn đầy đủ, chỉ không có ảnh.

[Mở Cloudflare](https://dash.cloudflare.com/?to=/:account/ai/workers-ai)

1. **Mở Cloudflare** – Đăng ký hoặc đăng nhập tại `dash.cloudflare.com`.
2. **Lấy token và Account ID** – Vào mục **AI → Workers AI** → **Use REST API** → **Create a Workers AI API Token** → **Create API Token** → **Copy API Token**. Trên cùng trang, sao chép giá trị **Account ID**.
3. **Dán vào app** – Tab **Cá nhân** → **Dịch vụ AI** → khung **Ảnh minh họa cho bài học** → dán vào ô Cloudflare API token và Cloudflare Account ID.
4. **Thử tạo ảnh** – Bấm **🩺 Thử tạo ảnh**. Sau 10–40 giây thấy dòng **✅ Tạo ảnh được** kèm ảnh nhỏ là xong (token và Account ID được lưu luôn). Nếu báo lỗi, dòng đỏ cho biết sai token, sai Account ID hay hết hạn mức miễn phí trong ngày.

<a id="3-start"></a>
## 3. 🚀 Bắt đầu trong 5 phút

_Những việc nên làm ngay lần đầu_

1. **Mở app lần đầu** – Chọn **ngôn ngữ sử dụng**, nhập tên (không bắt buộc) rồi bấm **Bắt đầu thôi**. Lần đầu app cần **10–40 giây** để khởi động.
2. **Đặt trình độ và mục tiêu** – Tab **Cá nhân** → **Hồ sơ** → chạm **Trình độ hiện tại**, **Trình độ mục tiêu** và **Mục tiêu học**. Gia sư dựa vào đó để chọn độ khó của bài.
3. **Học bài đầu tiên** – Tab **Học tập** → **Bài học AI** → **Tạo bài học mới**: gõ chủ đề hoặc để trống, gia sư soạn bài theo trình độ của bạn, kèm ảnh và audio.
4. **Bắt đầu lộ trình 6000 từ** – Ở **Trang chủ** bấm ô **Từ vựng** → **Học từ mới**. Khi có từ đến hạn, hãy bấm **Ôn từ đến hạn** trước: ôn xong rồi mới học từ mới để nhớ lâu hơn.
5. **Hẹn giờ học mỗi ngày** – Nhắc từ mới được **bật sẵn lúc 20:00**. Khi điện thoại hỏi quyền thông báo, chọn **Cho phép**. Đổi giờ: tab **Cá nhân** → **Học tập & nhắc học** → **Giờ nhận từ mới mỗi ngày**.

> 💡 Không thấy thông báo? Vào **Cài đặt điện thoại → Ứng dụng → Engmio**: bật **Thông báo**, chọn Pin **Không hạn chế**. Một số máy (Xiaomi, OPPO, vivo, Samsung…) cần bật thêm **Tự khởi chạy**. Muốn tắt lịch: mở lại **Giờ nhận từ mới mỗi ngày** và tắt công tắc **Nhận từ mới mỗi ngày**.

<a id="4-home"></a>
## 4. 🏠 App có gì: 5 khu vực

_Bản đồ nhanh của app_

- 🏠 **Trang chủ**: mục cần ôn và 4 ô luyện nhanh.
- 📘 **Học tập**: luyện kỹ năng và **Bài học AI**.
- 💬 **Gia sư AI**: giáo viên, Hội thoại Live, Phiên dịch và Luyện thi.
- 📈 **Tiến độ**: chuỗi ngày, điểm từng kỹ năng, lỗi hay lặp và báo cáo tuần.
- 👤 **Cá nhân**: hồ sơ, nhắc học, giao diện, ngôn ngữ, chìa khóa và sao lưu.

<a id="5-lesson"></a>
## 5. 📖 Cách học trên màn Bài học

_Trả lời, nghe, nói, xem lại_

- **Trắc nghiệm**: chạm thẳng vào thẻ đáp án A, B, C, D. Kết quả hiện ngay bằng dải xanh "Đúng" hoặc dải đỏ "Sai" kèm giải thích.
- **Trả lời bằng chữ**: khi gia sư cần bạn viết, bảng trả lời tự mở. Lúc khác, bấm nút tròn ✍️ ở góc dưới. Gõ xong bấm ➤.
- **Trả lời bằng giọng nói**: giữ nút 🎙️ trong lúc nói, thả tay để gửi. Có thể bấm **Gửi** trên thanh ghi âm, hoặc **Hủy** để bỏ. Lần đầu app hỏi quyền micro → chọn **Cho phép**.
- **Nghe**: bấm ▶ trên trình phát. Chạm vào dải sóng âm để tua, bấm **1x** để đổi tốc độ (0.75x – 1.25x – 1.5x).
- **Khi có lỗi**: thẻ "Chưa làm được việc này" cho biết lý do (chìa khóa, mạng, AI quá tải…) và có nút **↻ Thử lại**.

<a id="6-today"></a>
## 6. 📚 Bài học AI

_Bài có sẵn, bài của bạn, tạo bài mới_

- **📦 Bài học của tôi**: các bài bạn đã tạo, lưu trên điện thoại.
- **✨ Tạo bài học mới**: gõ chủ đề muốn học (ví dụ "gọi món ở quán cà phê"), hoặc để trống để gia sư tự chọn, rồi bấm **🚀 Tạo bài học mới**. Mất khoảng 30–90 giây.
- **🌍 Cộng đồng**: bài người học cùng ngôn ngữ đã chia sẻ. Chọn bài rồi bấm **Tải về**, bài sẽ nằm trong **📦 Bài học của tôi**. Không tốn lượt AI.

Mỗi bài gồm hội thoại, từ vựng, ngữ pháp, phát âm, luyện tập, nói, viết và ôn tập. **Vuốt ngang** để chuyển phần.

<a id="7-v6"></a>
## 7. 🗺️ Lộ trình 6000 từ vựng

_300 ngày · 30 chủ đề · trình độ A1–C1_

Ở **Trang chủ** bấm ô **Từ vựng**. Nên ôn từ đến hạn trước, rồi mới học từ mới.

- **Chủ đề**: 30 chủ đề, mỗi chủ đề 200 từ chia theo nhánh. Bấm **▶ Học từ mới chủ đề này** để học riêng một chủ đề.
- **Mindmap**: bản đồ tư duy của toàn bộ từ. Kéo để di chuyển, chụm hai ngón để phóng to, chạm vào ô để mở nhánh hoặc xem từ.
- **Luyện tập** và **Tiến độ**: công cụ ghi nhớ, nghe, phát âm, kiểm tra và thống kê.
- Chấm mức nhớ sau mỗi từ, app tự hẹn lần ôn sau (ví dụ 1 → 3 → 7 → 14 → 30 ngày).
- **Nghe cả danh sách** (tin Từ vựng hôm nay): đọc lần lượt 20 từ của ngày, bấm từ nào nghe riêng từ đó. Âm thanh lấy từ audio 200 từ của từng chủ đề (tạo khi bấm “▶ Học từ mới chủ đề này”, dùng chung cho cộng đồng); chưa có thì dùng giọng máy.

<a id="8-skills"></a>
## 8. 🎯 Luyện kỹ năng

_Ngữ pháp, nghe, nói, viết, kiểm tra_

- 📖 **Ngữ pháp**: chủ điểm kèm ví dụ, audio và câu tự kiểm tra.
- 🎧 **Luyện nghe**: chọn trình độ, nghe rồi trả lời; có giải thích và transcript.
- 🎤 **Luyện nói**: nói theo đề hoặc mô tả tranh; nhận điểm và bản sửa.
- ✍️ **Luyện viết**: viết theo đề; nhận điểm, lỗi và bài mẫu.
- 📝 **Kiểm tra**: 5, 10 hoặc 15 câu, có thể làm lại câu sai.
- 💼 **Tiếng Anh chuyên ngành** (PRO): lộ trình và bài học theo đúng nghề của bạn.

> 💡 Bài đã tạo và bài đang làm dở được lưu lại, mở lại không tốn thêm lượt AI.

<a id="9-ai"></a>
## 9. 👩‍🏫 Giáo viên AI và Hội thoại Live

_Nói chuyện trực tiếp bằng giọng nói_

- 👩‍🏫 **Gặp giáo viên**: gọi theo chủ đề, học ngữ pháp hoặc học 1–1 theo lộ trình với Cô Lily hoặc Thầy Leo.
- 🧑‍🏫 Đổi giáo viên và giọng đọc bằng nút **Đổi ›**.
- 🎙️ **Hội thoại Live**: chọn trình độ A1 → C2 rồi nói chuyện tự nhiên; cuối cuộc gọi có tổng kết lỗi và từ mới.
- 🌐 **Phiên dịch**: chọn hai ngôn ngữ, mỗi người nói tiếng của mình. Nên dùng tai nghe.
- 🎓 **Luyện thi IELTS & SAT** (chỉ PRO): luyện từng kỹ năng hoặc thi thử.

- 🎓 **Luyện thi tốt nghiệp THPT** (chỉ PRO): thi thử 40 câu/50 phút theo cấu trúc đề mới, luyện theo dạng câu hỏi, chữa bài bằng tiếng Việt.

> 💡 Lần đầu dùng, cho phép quyền **micro**. Đeo tai nghe để tránh tiếng vọng, ngồi nơi yên tĩnh và dùng Wi-Fi hoặc 4G ổn định. Các trang này mở toàn màn hình; bấm ✕ ở góc trên để đóng.

<a id="10-thpt"></a>
## 10. 🎓 Luyện thi tốt nghiệp THPT môn Tiếng Anh

_Chỉ PRO · thi thử 40 câu/50 phút · luyện theo dạng · chữa bài tiếng Việt_

Đường vào: tab **Gia sư AI** → thẻ **Luyện thi tốt nghiệp THPT**. Thẻ chỉ hiện khi **Ngôn ngữ sử dụng** là Tiếng Việt (**Cá nhân** → **Giao diện** → **Ngôn ngữ sử dụng**). Giao diện mục này luôn là tiếng Việt; câu hỏi và bài đọc bằng tiếng Anh như đề thật.

1. **Thi thử** – Bấm **BẮT ĐẦU THI**: AI soạn một đề mới 40 câu gồm 6 phần (Sắp xếp, Đọc điền từ, 2 bài Đọc hiểu, Thông báo, Leaflet). Phần nào lỗi chỉ cần **Tạo lại phần lỗi**.
2. **Làm bài 50 phút** – Bấm **Bắt đầu tính giờ 50 phút**. Chọn đáp án là lưu ngay; có 🔖 đánh dấu, xóa đáp án, bảng 40 câu. Còn 10 và 5 phút có nhắc, hết giờ bài tự nộp.
3. **Xem điểm và chữa bài** – Chấm thang 10 (0,25 điểm/câu), từng câu có giải thích tiếng Việt, vì sao phương án khác sai và câu bằng chứng trong bài đọc. Làm lại các câu sai không tốn lượt AI.
4. **Luyện theo dạng** – Chọn 1 trong 8 dạng (Sắp xếp, Đọc điền từ, Đọc hiểu, Thông báo, Flyer/Leaflet, Từ vựng, Ngữ pháp, Tổng hợp) với 5/10/15/20 câu, xem đáp án ngay hoặc cuối bài.

> 💡 Đồng hồ chạy theo giờ thật: thoát app hay tắt máy rồi mở lại vẫn tiếp tục đúng thời gian còn lại.

> ℹ️ Đề do AI soạn theo cấu trúc đề tốt nghiệp mới để luyện tập, **không phải đề thi chính thức**. Cần chìa khóa như các phần AI khác.

**Gói PRO:** chưa có PRO thì bấm thẻ sẽ mở trang gói với **gói 3 tháng** chọn sẵn, vừa một đợt ôn thi.

<a id="11-pro"></a>
## 11. 👑 Gói PRO

_Không quảng cáo, không giới hạn thời gian, mở nội dung PRO_

- **Miễn phí**: từ vựng, ngữ pháp, bài học AI, nghe, nói, viết. Mỗi cuộc gọi tối đa **3 phút**; có quảng cáo, gọi giáo viên, Hội thoại Live hoặc Phiên dịch Live cần xem 1 video trước.
- **PRO**: không quảng cáo, không giới hạn thời gian cuộc gọi, mở **Luyện thi IELTS & SAT**, **Tiếng Anh chuyên ngành** và các tính năng PRO mới.

Hai gói: **12 tháng** và **3 tháng**, đều là thuê bao tự gia hạn và hủy được trong Google Play. Giá theo tiền tệ nước bạn hiện ngay trên trang gói.

Người học dùng app bằng tiếng Việt: PRO mở thêm **Luyện thi tốt nghiệp THPT môn Tiếng Anh**; bấm thẻ THPT khi chưa có PRO thì trang gói chọn sẵn **gói 3 tháng**.

**Mua PRO:** tab **Cá nhân** → **Hồ sơ** → thẻ PRO → **Xem gói**, chọn gói rồi thanh toán qua Google Play.

Không có quảng cáo khi bạn đang làm bài, đang gõ, đang ghi âm, đang dùng Giáo viên AI, Hội thoại Live hay Phiên dịch.

> ℹ️ PRO không thay cho chìa khóa. Hủy gói: Google Play → **Thanh toán và gói thuê bao** → **Gói thuê bao**. Đổi máy: bấm **Khôi phục giao dịch**.

<a id="12-invite"></a>
## 12. 🎁 Mời bạn, nhận 1 tuần PRO

_Mỗi bạn bắt đầu học, bạn được thêm 7 ngày PRO_

Mở tab **Cá nhân** → **Hồ sơ** → **Mời bạn, nhận 1 tuần PRO**.

1. **Gửi link mời** – Gửi link mời cho bạn bè.
2. **Bạn của bạn bắt đầu học** – Bạn ấy cài Engmio từ link đó rồi học xong bài đầu tiên hoặc gọi giáo viên.
3. **Nhận PRO** – Bạn và người được mời mỗi người có thêm 7 ngày PRO. Ứng dụng tự cộng, không cần làm gì thêm.
4. **Bạn ấy mua PRO** – Nếu bạn ấy mua gói PRO 3 tháng, bạn được thêm 1 tháng PRO. Mua gói 12 tháng, bạn được thêm 4 tháng.

> ℹ️ Mỗi điện thoại chỉ được tính một lần. Bạn nhận tối đa 4 lần thưởng trong 30 ngày.

> ℹ️ Thưởng khi bạn bè mua gói được cộng sau 7 ngày, chỉ tính lần mua đầu tiên và không tính nếu hoàn tiền. Nếu bạn đang trả phí PRO, phần thưởng được để dành tới khi gói hết hạn. Tổng PRO được tặng tối đa 1 năm.

<a id="13-backup"></a>
## 13. 💾 Sao lưu và chuyển sang máy mới

_Đừng để mất tiến độ_

> ⚠️ Tiến độ học nằm trên điện thoại. Nếu máy bật sao lưu Google, cài lại app **có thể** tự khôi phục chìa khóa và dữ liệu học (không gồm audio), nhưng không đảm bảo. Hãy **sao lưu định kỳ**, nhất là trước khi gỡ app hoặc đổi máy.

1. **Sao lưu** – Tab **Cá nhân** → **Xuất bản sao lưu** → **Sao lưu đầy đủ** (có thể tick "kèm audio bài học") → chọn nơi lưu tệp `english_ai_tutor_….eatbackup`: Google Drive, Gmail, hoặc Zalo "Cloud của tôi". Tệp không chứa chìa khóa.
2. **Khôi phục trên máy mới** – Cài app → tab **Cá nhân** → **Khôi phục dữ liệu** → chọn tệp .eatbackup (hoặc .db kiểu cũ) đã lưu. App khởi động lại với tiến độ cũ; nhớ dán lại chìa khóa.

<a id="14-privacy"></a>
## 14. 🔒 Dữ liệu và quyền riêng tư

_App lưu gì, gửi đi đâu_

- Tiến độ học lưu trên điện thoại. Nếu bạn bật sao lưu của Google, một bản sao được lưu vào tài khoản Google của bạn.
- Khi dùng AI, câu trả lời, bài viết, giọng nói và hồ sơ học (tên gọi, trình độ, mục tiêu) được gửi tới **Google Gemini** bằng chìa khóa của bạn.
- Khi thư viện cộng đồng được bật, nội dung học do AI tạo (bài học, bài luyện, ảnh, audio) được **tự động chia sẻ** lên đó, không gồm dữ liệu cá nhân. Đừng đưa thông tin riêng tư vào chủ đề bài.
- Việc mua PRO do **Google Play** và RevenueCat xử lý; app không nhìn thấy số thẻ của bạn.
- Quảng cáo do Google AdMob / AppLovin cung cấp. Nếu có nút **Quyền riêng tư quảng cáo** trong tab Cá nhân, bạn có thể đổi lựa chọn bất cứ lúc nào.
- Quyền app xin: **Micro** (luyện nói, giáo viên AI, phiên dịch) và **Thông báo** (nhắc học). Có thể tắt trong Cài đặt điện thoại.

<a id="15-faq"></a>
## 15. 🛠️ Khắc phục sự cố

_Câu hỏi thường gặp_

- **App đứng lâu ở màn "Đang khởi tạo"**  
  Lần đầu cần 10–40 giây (máy yếu có thể lâu hơn). Hãy để máy còn trống ít nhất 300 MB bộ nhớ và giữ app mở. Nếu quá 2 phút, đóng hẳn app rồi mở lại.
- **Bấm vào bài mà không ra gì, hoặc hiện thẻ "Chưa làm được việc này"**  
  Đọc dòng lý do trên thẻ: thường do chưa có chìa khóa, chìa khóa sai, hết lượt hoặc mất mạng. Sửa theo hướng dẫn rồi bấm **↻ Thử lại**.
- **Không ghi âm được**  
  Cấp quyền micro: Cài đặt điện thoại → Ứng dụng → Engmio → Quyền → Micro → Cho phép. Đóng các app khác đang dùng micro (gọi điện, ghi âm).
- **Không nghe thấy tiếng đọc**  
  Tăng âm lượng phương tiện, tắt chế độ im lặng. Phần 6000 từ dùng giọng đọc của điện thoại: cài "Dịch vụ lời nói của Google" (Speech Services by Google) và tải dữ liệu giọng tiếng Anh.
- **Đã mua PRO nhưng chưa mở khóa hoặc vẫn còn quảng cáo?**  
  Kiểm tra mạng và chắc rằng Google Play đang dùng đúng tài khoản đã mua, rồi mở trang gói và bấm **Khôi phục giao dịch**. Nếu vẫn chưa được, đóng hẳn app rồi mở lại.

