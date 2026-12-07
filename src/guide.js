/* English AI Tutor – Hướng dẫn sử dụng (một nguồn nội dung cho màn hình trong app và tài liệu docs/HUONG_DAN_SU_DUNG.md).
 * Ký hiệu trong chuỗi: **đậm**, [[Tên nút]] = nút/mục trên màn hình, `mã` = địa chỉ hoặc lệnh.
 * Chạy `node tools/gen_guide.mjs` để sinh lại docs/HUONG_DAN_SU_DUNG.md sau khi sửa nội dung.
 */
'use strict';
(function (root) {
  const AISTUDIO = 'https://aistudio.google.com/apikey';

  const SECTIONS = [
    {
      id: 'key', ic: '🔑', c: '#d97706', t: 'Lấy API key (miễn phí)', s: 'Bắt buộc để gia sư hoạt động · khoảng 3 phút',
      blocks: [
        { dyn: 'keystatus' },
        { p: '**API key** là một mã khóa do Google cấp miễn phí. Có key, app mới dùng được trí tuệ nhân tạo (AI) của Google để tạo bài, chấm bài, đọc mẫu và nói chuyện với bạn. App chạy ngay trên điện thoại của bạn nên mỗi người dùng **một key riêng của mình**. Không mất phí.' },
        { note: 'Cần chuẩn bị: một **tài khoản Google (Gmail) cá nhân**, bạn **từ 18 tuổi trở lên** (yêu cầu của Google) và có Internet.' },
        { acts: [['🌐 Mở trang lấy key', 'url:' + AISTUDIO], ['📋 Chép địa chỉ', 'copy:' + AISTUDIO]] },
        {
          steps: [
            { t: 'Mở trang lấy key', d: 'Bấm nút [[🌐 Mở trang lấy key]] ở trên. Hoặc mở trình duyệt Chrome và gõ địa chỉ `aistudio.google.com/apikey`.' },
            { t: 'Đăng nhập Google', d: 'Chọn tài khoản Gmail của bạn. Nên dùng Gmail cá nhân, không dùng tài khoản do trường học hay công ty cấp (thường bị khóa quyền tạo key).' },
            { t: 'Đồng ý điều khoản (chỉ lần đầu)', d: 'Google hiện bảng điều khoản của Google AI Studio: đánh dấu đồng ý rồi bấm [[Continue]] (Tiếp tục). Với tài khoản mới, Google thường **tự tạo sẵn một dự án và một key**. Nếu danh sách đã có key, bạn chuyển thẳng sang bước 5.' },
            { t: 'Tạo key', d: 'Bấm [[Create API key]] (Tạo khóa API). Nếu Google hỏi chọn dự án (project), chọn dự án có sẵn trong danh sách hoặc chọn tạo dự án mới, rồi bấm [[Create key]].', mock: 'aistudio' },
            { t: 'Sao chép key', d: 'Key là một chuỗi dài khoảng 40–60 ký tự, bắt đầu bằng **AQ.** (key kiểu mới) hoặc **AIza** (key kiểu cũ), cả hai đều dùng được. Bấm biểu tượng sao chép ⧉ cạnh key. Nếu key đang bị che, bấm vào tên key để xem đầy đủ rồi sao chép.' },
            { t: 'Dán key vào app', d: 'Bấm nút ◀ Quay lại của điện thoại để về English AI Tutor (hoặc mở tab [[Cá nhân]] → **Dịch vụ AI** → [[Quản lý API key]]). Bấm [[📋 Dán key vừa sao chép]]. Nếu điện thoại không cho dán tự động: chạm và giữ vào ô bên dưới, chọn **Dán**, app tự lưu ngay.' },
            { t: 'Xong!', d: 'App tự kiểm tra key với Google. Thấy dòng **🎉 Xong! Key dùng được** là hoàn tất, bấm [[✅ Xong, bắt đầu học]]. Nếu báo ❌, sao chép lại toàn bộ key rồi dán lần nữa.' },
          ],
        },
        { acts: [['🔑 Mở trang nhập key', 'keys']] },
        { note: 'Khi chưa có key, đầu mỗi màn và mỗi trang cần AI (Gặp giáo viên, Hội thoại Live, Phiên dịch, Bài học AI, Luyện thi…) hiện khung vàng **Chưa có API key** kèm 3 bước trên và nút [[🔑 Nhập API key]]. Nạp key xong, app đưa bạn về lại đúng trang đó.' },
        { tip: 'Trên điện thoại, nếu không thấy menu bên trái của AI Studio, bấm biểu tượng ☰ ở góc trên rồi chọn [[Get API key]] hoặc [[API Keys]]. Cũng có thể mở menu ⋮ của Chrome và bật **Trang web cho máy tính**.' },
        { h: 'Muốn dùng được nhiều hơn mỗi ngày' },
        { p: 'Bản miễn phí giới hạn số lần dùng mỗi phút và mỗi ngày. Lượt theo ngày được làm mới lúc nửa đêm giờ Thái Bình Dương (Mỹ), tức khoảng **14–15 giờ chiều theo giờ Việt Nam**.' },
        { tip: '**Nạp đủ 3 key để có trải nghiệm tốt nhất, mỗi key tạo từ một tài khoản Gmail khác nhau.** 🔴 1 key: dùng được nhưng hay phải chờ · 🟡 2 key: khá mượt · 🟢 3 key: mượt nhất, gần như không gián đoạn. App nhận tối đa 3 key và tự luân phiên giữa các key.' },
        { p: 'Lưu ý: lượt miễn phí được tính **theo dự án (project), không theo key** – nhiều key trong cùng một dự án vẫn dùng chung lượt. Nên với mỗi Gmail, chỉ cần một key; muốn thêm lượt thì lấy key từ Gmail khác (hoặc khi bấm [[Create API key]] chọn **tạo dự án mới**). Dán lần lượt 3 key vào app, mỗi lần dán một key.' },
        { warn: 'Giữ key như mật khẩu: không gửi cho người khác, không đăng lên mạng xã hội hay nhóm chat. Key chỉ lưu trên điện thoại của bạn và được gửi thẳng tới Google. Nếu lỡ để lộ: vào `aistudio.google.com/apikey`, xóa key cũ, tạo key mới rồi thay trong app.' },
        { note: 'Với bản miễn phí, Google có thể dùng nội dung bạn gửi để cải thiện dịch vụ. Đừng gõ thông tin nhạy cảm (mật khẩu, số tài khoản, giấy tờ tùy thân…) vào bài học.' },
        { h: 'Gặp lỗi với key' },
        {
          qa: [
            ['Kiểm tra key báo "❌ không hợp lệ hoặc bị khóa"', 'Thường do sao chép thiếu ký tự hoặc thừa dấu cách. Xóa key đó trong app, sao chép lại toàn bộ key rồi dán. Nếu vẫn lỗi, tạo key mới ở một dự án mới.'],
            ['Báo "⚠️ hết lượt (429)" hoặc thẻ lỗi nói AI quá tải', 'Bạn đã dùng hết lượt miễn phí trong phút hoặc trong ngày. Đợi vài phút (lượt theo ngày làm mới khoảng 14–15 giờ chiều), hoặc nạp đủ 3 key (mỗi key từ một Gmail khác) để app luân phiên, ít bị gián đoạn.'],
            ['Nút Create API key bị mờ hoặc báo "không có quyền"', 'Tài khoản đang thuộc trường học/công ty. Hãy đăng nhập bằng Gmail cá nhân.'],
            ['Không mở được trang AI Studio', 'Kiểm tra mạng, thử bằng Chrome, tắt VPN nếu đang bật, rồi mở lại `aistudio.google.com/apikey`.'],
          ],
        },
        { h: 'Ảnh minh họa cho bài tự tạo (không bắt buộc)' },
        { p: '[[Bài học AI → Tạo bài mới]] và [[Xưởng tạo bài từng bước]] (tab Học tập) có thể kèm ảnh minh họa. Ảnh được tạo ngay trên điện thoại của bạn bằng dịch vụ **Cloudflare Workers AI** (mô hình FLUX.2), dùng tài khoản Cloudflare miễn phí của bạn, có hạn mức miễn phí mỗi ngày. Không có Cloudflare thì bài học vẫn đầy đủ, chỉ không có ảnh.' },
        {
          steps: [
            { t: 'Mở Cloudflare', d: 'Đăng ký hoặc đăng nhập tại `dash.cloudflare.com`.' },
            { t: 'Lấy token và Account ID', d: 'Vào mục **AI → Workers AI** → [[Use REST API]] → [[Create a Workers AI API Token]] → [[Create API Token]] → [[Copy API Token]]. Trên cùng trang, sao chép giá trị **Account ID**.' },
            { t: 'Dán vào app', d: 'Tab [[Cá nhân]] → **Dịch vụ AI** → chạm dòng **Ảnh minh họa cho bài học AI** để mở → dán vào ô Cloudflare API token và Cloudflare Account ID.' },
            { t: 'Thử tạo ảnh', d: 'Bấm [[🩺 Thử tạo ảnh]]. Sau 10–40 giây thấy dòng **✅ Tạo ảnh được** kèm ảnh nhỏ là xong (token và Account ID được lưu luôn). Nếu báo lỗi, dòng đỏ cho biết sai token, sai Account ID hay hết hạn mức miễn phí trong ngày.' },
          ],
        },
      ],
    },
    {
      id: 'start', ic: '🚀', c: '#4f46e5', t: 'Bắt đầu trong 5 phút', s: 'Những việc nên làm ngay lần đầu',
      blocks: [
        {
          steps: [
            { t: 'Mở app lần đầu', d: 'Nhập tên bạn muốn giáo viên gọi và dán API key (chưa có thì để trống, thêm sau ở tab [[Cá nhân]]), bấm [[Bắt đầu học]]. Lần mở đầu tiên app cần **10–40 giây** để nạp "bộ não" gia sư; những lần sau nhanh hơn.' },
            { t: 'Đặt trình độ và mục tiêu', d: 'Tab [[Cá nhân]] → [[Thay đổi hồ sơ học]] → [[🇬🇧 Trình độ]] và [[🎯 Mục tiêu]]. Gia sư dựa vào đây để chọn độ khó của bài.' },
            { t: 'Học bài đầu tiên', d: 'Trang chủ → [[BẮT ĐẦU HỌC]]: gia sư soạn bài theo trình độ. Muốn bài có ảnh và audio theo chủ đề riêng: tab [[Học tập]] → **Bài học AI**.' },
            { t: 'Bắt đầu lộ trình 6000 từ', d: 'Ở [[Trang chủ]] bấm ô **Từ vựng** → [[Học từ mới]]. Khi có từ đến hạn, hãy bấm [[Ôn từ đến hạn]] trước: ôn xong rồi mới học từ mới để nhớ lâu hơn.' },
            { t: 'Hẹn giờ học mỗi ngày', d: 'Tab [[Cá nhân]] → **Học tập & nhắc học** → [[Giờ nhận từ mới mỗi ngày]] → chọn giờ (app bật lịch ngay). Khi điện thoại hỏi quyền thông báo, chọn **Cho phép**.' },
          ],
        },
        { acts: [['🎯 Mở Hồ sơ học', 'tile:menu:settings'], ['⏰ Hẹn giờ học', 'remind:']] },
      ],
    },
    {
      id: 'home', ic: '🏠', c: '#7c3aed', t: 'App có gì: 5 khu vực', s: 'Bản đồ nhanh của app',
      blocks: [
        { p: 'Thanh dưới cùng có 5 khu vực. Màn Bài học, Kho bài đã học và Hướng dẫn mở ra từ các khu vực này; nút ← ở góc trên quay lại đúng chỗ bạn vừa ở.' },
        {
          list: [
            '🏠 **Trang chủ** – gọn trong một màn: khối màu trên cùng có lời chào, trình độ, chuỗi ngày học, số từ đã học và nút [[BẮT ĐẦU HỌC]]. Chỉ khi cần mới hiện [[Tiếp tục học]] (bài dở), [[Ôn tập ngay]] (mục đến hạn) và tin gia sư gửi. Bên dưới: 4 ô **Luyện nhanh** (Từ vựng, Luyện nói, Luyện nghe, Bài học AI), thẻ giáo viên AI và 2 bài học gần đây.',
            '📘 **Học tập** – 3 nhóm đánh số, có thanh chuyển nhanh ở trên: **1 Luyện kỹ năng** (Ngữ pháp, Nghe, Nói, Viết, Kiểm tra), **2 Bài học AI** (Thư viện bài · Bài của tôi · Tạo bài mới · Xưởng tạo bài) và **3 Kho bài đã học**. Bài học theo trình độ, Kế hoạch hôm nay và Ôn tập tổng hợp nằm ở [[Trang chủ]] và [[Tiến độ]]; Từ vựng nằm ở ô **Từ vựng** của Trang chủ. Chấm đỏ trên tab = gia sư vừa gửi nội dung mới.',
            '💬 **Gia sư AI** – nói chuyện với AI: **Gặp giáo viên** (cô Lily), nhóm **Nói chuyện với AI** (Hội thoại Live, Phiên dịch Live) và **Luyện thi IELTS & SAT**. Tạo bài bằng AI nằm ở Học tập → Bài học AI.',
            '📈 **Tiến độ** – tổng quan (chuỗi ngày, từ đã học, mục cần ôn, trình độ → mục tiêu), 7 ngày qua so với tuần trước, điểm từng kỹ năng, **điểm cần cải thiện** (lỗi hay lặp, từ hay quên, ngữ pháp thường sai) và lộ trình 6000 từ. Chỉ hiện số liệu thật đã ghi nhận.',
            '👤 **Cá nhân** – thanh chuyển nhanh tới 6 nhóm: **Hồ sơ**, **Học tập & nhắc học**, **Giao diện** (chế độ Sáng / Tối / Tự động theo máy – áp dụng cho mọi trang), **Dịch vụ AI** (API key, ảnh minh họa), **Dữ liệu** (sao lưu – khôi phục, báo cáo, quyền riêng tư) và **Trợ giúp**; mục Quảng cáo khi bật.',
          ],
        },
      ],
    },
    {
      id: 'lesson', ic: '📖', c: '#2563eb', t: 'Cách học trên màn Bài học', s: 'Trả lời, nghe, nói, xem lại',
      blocks: [
        { p: 'Mỗi khi bạn chọn một mục, gia sư mở một **màn học**. Thẻ tiêu đề màu cho biết bạn đang học gì: tím = từ vựng, xanh dương = ngữ pháp, xanh ngọc = nghe, hồng = nói, cam = viết, vàng = kiểm tra. Bài nhiều câu có thanh tiến độ "Câu 2/4".' },
        {
          list: [
            '**Trắc nghiệm**: chạm thẳng vào thẻ đáp án A, B, C, D. Kết quả hiện ngay bằng dải xanh "Đúng" hoặc dải đỏ "Sai" kèm giải thích.',
            '**Nút to có màu** là bước nên làm tiếp theo. Các nút trắng là lựa chọn khác. Dòng chữ nhỏ cuối màn (‹ Quay lại, ⌂ Menu chính) để quay về.',
            '**Trả lời bằng chữ**: khi gia sư cần bạn viết, bảng trả lời tự mở. Lúc khác, bấm nút tròn ✍️ ở góc dưới. Gõ xong bấm ➤.',
            '**Trả lời bằng giọng nói**: giữ nút 🎙️ trong lúc nói, thả tay để gửi. Có thể bấm [[Gửi]] trên thanh ghi âm, hoặc [[Hủy]] để bỏ. Lần đầu app hỏi quyền micro → chọn **Cho phép**.',
            '**Nghe**: bấm ▶ trên trình phát. Chạm vào dải sóng âm để tua, bấm **1x** để đổi tốc độ (0.75x – 1.25x – 1.5x).',
            '**Phần trước**: các bước đã làm thu gọn thành dòng "Xem lại ▾", chạm để mở lại.',
            '**Khi có lỗi**: thẻ "Chưa làm được việc này" cho biết lý do (key, mạng, AI quá tải…) và có nút [[↻ Thử lại]].',
            'Bạn cũng có thể gõ lệnh vào ô trả lời, ví dụ `/quiz`, `/ontap`, `/tumoi`. Gõ `/help` để xem danh sách lệnh của gia sư.',
          ],
        },
        { tip: 'Bài luyện nói được chấm bằng giọng nói. Hãy nói rõ ràng ở nơi yên tĩnh, cách micro khoảng một gang tay.' },
      ],
    },
    {
      id: 'today', ic: '📚', c: '#ea580c', t: 'Bài học AI', s: 'Bài có sẵn, bài của bạn, tạo bài mới',
      blocks: [
        { p: 'Tab [[Học tập]] → **Bài học AI**. Trang này có 3 tab (bấm thẳng mục tương ứng ở Học tập để mở đúng tab):' },
        {
          list: [
            '[[📚 Thư viện bài]] (ô **Thư viện bài** ở Học tập → Bài học AI): bài dựng sẵn theo tình huống và bài bạn tự tạo, lọc theo trình độ; nút [[▶️ Học tiếp]] mở lại bài bạn đang học dở.',
            '[[📦 Bài của tôi]]: các bài bạn đã tạo (cả trong Xưởng tạo bài), lưu vĩnh viễn trên điện thoại cho đến khi bạn tự xóa hoặc gỡ app.',
            '[[✨ Tạo bài]]: gõ chủ đề muốn học (ví dụ "gọi món ở quán cà phê"), hoặc để trống để gia sư tự chọn, rồi bấm [[🚀 Tạo bài mới]]. Mất khoảng 30–90 giây.',
          ],
        },
        { p: 'Mỗi bài được chia thành lộ trình nhiều phần đánh số: Cách học bài này → Hội thoại → Từ vựng → Ngữ pháp → Phát âm → Luyện tập → Nói → Viết → Mini quiz → Ôn tập. Học xong phần nào bấm [[✓ Xong phần này]], app tự mở phần tiếp theo và lưu tiến độ.' },
        { p: 'Phần **Cách học bài này** là hướng dẫn tiếng Việt riêng cho từng bài (nhập vai, săn lỗi sai, nói đuổi, kể chuyện, thử thách tốc độ…), kèm audio lời dẫn. Bấm vào câu hội thoại hoặc nút 🔊 để nghe lại; bật [[Che nghĩa]] / [[Che lời thoại]] để tự kiểm tra; Mini quiz chấm điểm ngay.' },
        { tip: 'Bài tạo mới dùng lượt AI của key bạn. Nếu báo lỗi chất lượng, chỉ cần bấm tạo lại.' },
        { acts: [['📚 Mở Bài học AI', 'webapp:/webapp/hoc-homnay?tab=today'], ['✨ Tạo bài mới', 'webapp:/webapp/hoc-homnay?tab=create']] },
      ],
    },
    {
      id: 'v6', ic: '🗺️', c: '#7c3aed', t: 'Lộ trình 6000 từ vựng', s: '300 ngày · 30 chủ đề · trình độ A1–C1',
      blocks: [
        { p: 'Ở [[Trang chủ]] bấm ô **Từ vựng** để mở bảng Từ vựng (Ôn từ đến hạn · Học từ mới · Dùng từ cùng gia sư · Mindmap · 30 chủ đề · Công cụ luyện · Từ hôm nay). Thanh dưới của trang này có 5 tab: **Hôm nay · Chủ đề · Mindmap · Luyện tập · Tiến độ**.' },
        {
          steps: [
            { t: 'Hôm nay', d: 'Vòng tròn cho biết số từ mới đã học so với mục tiêu ngày. Bấm [[▶ Bắt đầu học]] để học lần lượt: từ cần ôn trước, từ mới sau. [[🔁 Ôn tập]] và [[✨ Từ mới]] để học riêng từng loại.' },
            { t: 'Học một từ mới', d: 'Màn hiện đủ từ, phiên âm, nghe giọng Anh-Anh / Anh-Mỹ, nghĩa và câu ví dụ. Đọc to vài lần rồi chọn [[Chưa nhớ]], [[Hơi khó]], [[Nhớ rồi]] hoặc [[Quá dễ]].' },
            { t: 'Ôn một từ cũ', d: 'Chỉ hiện từ tiếng Anh. Tự nhớ nghĩa (có thể gõ thử vào ô), bấm [[👁 Xem đáp án]] rồi chấm [[Quên]], [[Khó]], [[Nhớ]] hoặc [[Dễ]].' },
            { t: 'App tự hẹn lần ôn', d: 'Bạn chấm càng "dễ", lần ôn sau càng xa (ví dụ 1 → 3 → 7 → 14 → 30 ngày). Từ hay quên sẽ quay lại sớm hơn.' },
          ],
        },
        {
          list: [
            '**Chủ đề**: 30 chủ đề, mỗi chủ đề 200 từ chia theo nhánh. Bấm [[▶ Học từ mới chủ đề này]] để học riêng một chủ đề.',
            '**Mindmap**: bản đồ tư duy của toàn bộ từ. Kéo để di chuyển, chụm hai ngón để phóng to, chạm vào ô để mở nhánh hoặc xem từ.',
            '**Luyện tập**: công cụ chia theo mục đích – Luyện hằng ngày, Ghi nhớ, Nghe và Phát âm, Tư duy và Kiến thức, Kiểm tra và Phân tích. Mỗi công cụ có tên Việt, tên Anh và một dòng giải thích.',
            '**Tiến độ**: thống kê, báo cáo tuần, bản đồ kiến thức.',
            'Nút 🔎 ở trên để tìm từ (gõ tiếng Anh hoặc tiếng Việt), nút 🌓 để đổi nền sáng/tối, ✕ để đóng.',
          ],
        },
        { acts: [['🗺️ Mở Học 6000 từ', 'webapp:/webapp/tu6000/']] },
      ],
    },
    {
      id: 'skills', ic: '🎯', c: '#0d9488', t: 'Luyện kỹ năng', s: 'Ngữ pháp, nghe, nói, viết, kiểm tra · từ vựng',
      blocks: [
        {
          list: [
            '🧠 **Từ vựng** (ô [[Từ vựng]] ở Trang chủ → **Dùng từ cùng gia sư**): gia sư chọn từ mới theo tình huống, đọc phát âm, cho bạn đặt câu và sửa lỗi; có ôn từ đã học và luyện riêng những từ hay quên.',
            '📖 **Ngữ pháp**: chọn nhóm (cơ bản, các thì, câu hỏi, câu điều kiện, giới từ…). Mỗi chủ điểm có cấu trúc, ví dụ có audio, lỗi thường gặp và câu tự kiểm tra.',
            '🎧 **Luyện nghe** (trang riêng): chọn trình độ A1 → C2, nghe bài (có tua lại 5 giây, tốc độ 0,75× / 1× / 1,25×), rồi trả lời từng câu – đáp án đúng và giải thích hiện ngay sau mỗi câu. Cuối bài có điểm %, xem lại từng câu, transcript và từ vựng (chạm để nghe đọc). Bài đã tạo được **giữ lại** ở mục **Bài nghe của bạn**: thoát giữa chừng thì lần sau bấm [[Nghe tiếp]]; bài đã xong thì chọn [[Nghe lại bài này]] (không tạo lại, không tốn lượt AI) hoặc [[Xem lại kết quả]].',
            '🎤 **Luyện nói** (trang riêng, 3 bước **Chuẩn bị → Nói → Nhận xét**): chọn [[Bài nói mới]] (đề nói theo trình độ) hoặc [[Mô tả hình ảnh]] (nhìn tranh rồi nói). Có thời gian chuẩn bị, bấm 🎙️ để ghi, nghe lại bản ghi của mình rồi mới gửi. Kết quả: điểm và CEFR, so với lần trước, 5 tiêu chí, tốc độ nói (từ/phút), lỗi đánh dấu ngay trong lời bạn nói, bản sửa, bản tự nhiên hơn và việc nên luyện tiếp. Đề đã tạo (kể cả tranh) được **giữ lại** ở mục **Đề nói của bạn**: chạm để [[Nói lại đề này]] trên cùng đề hoặc [[Xem lại các lượt đã nói]] mà không phải nhờ AI tạo mới. Muốn nói chuyện trực tiếp thì vào **Gặp giáo viên**.',
            '✍️ **Luyện viết** (trang riêng): chọn dạng bài (đoạn văn, email, nêu quan điểm, kể chuyện, tình huống thực tế), tick các yêu cầu, viết với bộ đếm từ và gợi ý từ vựng; bản nháp tự lưu. Gửi bài để nhận điểm, CEFR, 5 tiêu chí, so sánh bài của bạn với bản sửa, danh sách lỗi (tự lưu vào mục ôn lỗi) và bài mẫu; có thể [[Sửa lại bài]] để so điểm. Đề viết được **giữ lại** ở mục **Bài viết của bạn**: bài đang viết dở có nhãn "có bản nháp" và nút [[Viết tiếp bản nháp]]; bài đã chấm thì [[Xem lại bài đã chấm]] hoặc [[Viết lại bài này]] cùng đề.',
            '📝 **Kiểm tra** (trang riêng): chọn số câu (5 / 10 / 15) và chủ đề (từ vựng, ngữ pháp, nghe hiểu, tổng hợp). Mỗi lần một câu, có giải thích ngay; cuối bài xem lại câu sai và [[Làm lại câu sai]] (không tính điểm). Bộ câu hỏi đã tạo được **giữ lại** ở mục **Bài kiểm tra của bạn** (tối đa 24 bộ gần nhất): làm dở thì [[Làm tiếp]] đúng câu đang dừng; làm xong thì [[Làm lại bộ câu này]] hoặc [[Xem lại kết quả]].',
            '↩️ **Nút Back** trong các trang kỹ năng lùi từng bước (ví dụ Nhận xét → Nói → Chọn bài → Học tập). Đang ghi âm thì Back hủy lần ghi; còn đang làm dở bài nghe / viết / kiểm tra thì app tự lưu và báo "Đã lưu", lần sau mở lại ở mục bài của bạn để làm tiếp.',
          ],
        },
      ],
    },
    {
      id: 'ai', ic: '👩‍🏫', c: '#db2777', t: 'Giáo viên AI và Hội thoại Live', s: 'Nói chuyện trực tiếp bằng giọng nói',
      blocks: [
        {
          list: [
            '👩‍🏫 **Gặp giáo viên**: phòng học của Cô Lily. Mục **① Chọn cách học** có 3 lựa chọn: **🗣️ Trò chuyện với cô Lily theo chủ đề** (gọi bằng giọng nói: chọn 1 trong 116 chủ đề, 46 tình huống đóng vai hoặc tự nhập chủ đề), **📘 Học ngữ pháp với cô Lily** (A1 → C2; chọn Thầy Leo thì hai nút này hiện "thầy Leo") và bên dưới là **📖 Buổi học 1–1 theo lộ trình** (giáo viên chọn bài vừa sức → giảng ngắn → giao bài → chấm điểm và chỉ rõ sai → đúng, rồi sang bước tiếp; bài chọn đáp án chỉ cần chạm). Mục ② có Ôn điểm yếu, Kiểm tra trình độ, Chọn mức học; mục ④ có lộ trình, tiến độ và **trình độ khi gọi giáo viên** (A1 → C2, mặc định là trình độ hiện tại của bạn). Đang học dở thì nút **▶️ Tiếp tục buổi học** hiện ngay đầu trang. Thanh trên cùng chuyển nhanh giữa Buổi học, Hỏi gia sư, Tình huống, Nói, Phát âm, Chat và Kế hoạch.',
            '🧑‍🏫 **Chọn giáo viên & giọng đọc**: có ở **Gặp giáo viên** (mở **Chọn chủ đề** hoặc **Ngữ pháp** → dòng **Cô Lily · giọng …** dưới hàng trình độ) và ở **Hội thoại Live** (ngay dưới phần chọn trình độ) → bấm [[Đổi ›]]. Chọn **Cô Lily** (14 giọng nữ) hoặc **Thầy Leo** (16 giọng nam) rồi chạm tên giọng để chọn – lựa chọn được lưu và dùng chung cho mọi nơi. Đổi giáo viên thì ảnh, tên và cách xưng hô (cô / thầy) đổi theo ở mọi chỗ; giọng áp dụng cho cuộc gọi Gặp giáo viên, Hội thoại Live và phần đọc to trong phòng giáo viên.',
            '🎙️ **Hội thoại Live**: trò chuyện tự nhiên bằng giọng nói. Trước khi gọi, chọn **trình độ A1 → C2** (mặc định luôn là trình độ trong hồ sơ của bạn – chọn mức khác nếu muốn; chạm lại trình độ của mình để quay về) và chọn **giáo viên + giọng đọc** (Cô Lily hoặc Thầy Leo, cùng lựa chọn với Gặp giáo viên): tiếng Việt của giáo viên giảm dần theo cấp – A1 khoảng 85% tiếng Việt (chỉ dạy từng từ, cụm tiếng Anh ngắn và giải nghĩa ngay), A2 65%, B1 40%, B2 20%, C1 5%, C2 hoàn toàn tiếng Anh; Gặp giáo viên dùng chung lựa chọn trình độ này. Giáo viên nhớ lỗi bạn hay gặp và từ bạn đã học; có thể bật phụ đề Anh ⇄ Việt, cuối buổi có tổng kết lỗi và từ mới. Bản miễn phí: mỗi buổi tối đa 4 phút; PRO không giới hạn.',
            '🌐 **Phiên dịch**: chọn hai ngôn ngữ (ví dụ Việt ⇄ Anh) rồi bấm [[🎙️ Bắt đầu phiên dịch]]; mỗi người nói ngôn ngữ của mình, app đọc bản dịch ngay. Nên dùng tai nghe. Bản miễn phí có **2 lượt mỗi tháng**, PRO không giới hạn.',
            '🎓 **Luyện thi IELTS & SAT** (tab Gia sư AI → Luyện thi): chọn IELTS hoặc Digital SAT, luyện từng kỹ năng hoặc thi thử, có chấm điểm ước tính. Đây là tính năng **chỉ dành cho gói PRO**, không có lượt dùng thử – bản miễn phí sẽ thấy màn hình mời nâng cấp.',
            '🎭 **Đóng vai, Hỏi gia sư và Chat chữ**: nằm trong **Gặp giáo viên** (thanh trên cùng: Hỏi gia sư, Tình huống, Chat). Không còn ô riêng ở Trang chủ hay tab Gia sư AI để tránh trùng lặp.',
            '✨ **Tạo bài học bằng AI**: tab Học tập → Bài học AI → Tạo bài mới (bài có ảnh minh họa và audio).',
          ],
        },
        { tip: 'Lần đầu dùng, cho phép quyền **micro**. Đeo tai nghe để tránh tiếng vọng, ngồi nơi yên tĩnh và dùng Wi-Fi hoặc 4G ổn định. Các trang này mở toàn màn hình; bấm ✕ ở góc trên để đóng.' },
        { note: 'Hội thoại bằng giọng nói tốn lượt AI nhanh hơn học bằng chữ. Nếu hay hết lượt, xem mục "Muốn dùng được nhiều hơn mỗi ngày" ở phần lấy key.' },
      ],
    },
    {
      id: 'pro', ic: '👑', c: '#b7791f', t: 'Gói PRO', s: 'Giáo viên, Hội thoại Live, Phiên dịch và Luyện thi không giới hạn',
      blocks: [
        { p: '**Trò chuyện với giáo viên** (theo chủ đề, học ngữ pháp, buổi 1–1) và **Hội thoại Live** mỗi tính năng có **10 lượt miễn phí mỗi tháng** (chu kỳ 30 ngày tính từ lần dùng đầu tiên); **Phiên dịch Live** có **2 lượt miễn phí mỗi tháng**. Một lượt là một buổi gọi giọng nói bắt đầu thành công. Mỗi buổi miễn phí với giáo viên (cô Lily hoặc thầy Leo) và buổi Hội thoại Live dài tối đa **4 phút** (còn 1 phút app sẽ nhắc, hết giờ giáo viên tổng kết rồi kết thúc). Gói **PRO không giới hạn thời gian**: bạn và giáo viên tự quyết định lúc kết thúc, màn hình được giữ sáng suốt cuộc gọi. Buổi bị lỗi ngay đầu (chưa nói câu nào, dưới 1 phút) không bị tính, tối đa 3 lần mỗi chu kỳ. Số lượt còn lại hiện trên thẻ giáo viên, ô Hội thoại Live, ô Phiên dịch và đầu tab [[Cá nhân]].' },
        { p: 'Gói **PRO** mở khóa không giới hạn các tính năng trên, mở **Luyện thi IELTS & SAT** (chỉ dành cho PRO, không dùng thử) và tắt quảng cáo. Có 4 lộ trình: **1 tháng**, **3 tháng**, **6 tháng** và **12 tháng** (gói dài hơn rẻ hơn mỗi tháng). Thanh toán, gia hạn và hủy đều qua **Google Play**.' },
        { note: 'PRO không thay cho API key: AI vẫn chạy bằng key Google miễn phí của bạn. Hủy gói: Google Play → ảnh đại diện → **Thanh toán và gói thuê bao** → **Gói thuê bao** → English AI Tutor → **Hủy**. Đổi máy: đăng nhập cùng tài khoản Google Play rồi bấm [[Khôi phục giao dịch]] trong trang PRO.' },
      ],
    },
    {
      id: 'progress', ic: '📊', c: '#16a34a', t: 'Tiến độ và hồ sơ học', s: 'Xem mình tiến bộ đến đâu',
      blocks: [
        {
          list: [
            'Tab [[Tiến độ]]: tổng quan, điểm từng kỹ năng (nói, nghe, ngữ pháp, từ vựng, viết), hoạt động 7 ngày qua, lộ trình 6000 từ và điểm cần cải thiện.',
            '[[Báo cáo tuần chi tiết]] (trong tab Tiến độ): bản tổng kết đầy đủ của gia sư.',
            'Tab [[Cá nhân]] → **Hồ sơ học viên**: trình độ, mục tiêu, chế độ sửa lỗi, giọng đọc, ngôn ngữ giải thích, phong cách giáo viên, mục tiêu mỗi ngày.',
            '[[Từ hôm nay]] (Trang chủ → Từ vựng): danh sách từ mới của ngày.',
          ],
        },
      ],
    },
    {
      id: 'remind', ic: '⏰', c: '#ca8a04', t: 'Nhắc học mỗi ngày', s: 'Thông báo đúng giờ, kể cả khi đóng app',
      blocks: [
        {
          steps: [
            { t: 'Mở lịch', d: 'Tab [[Cá nhân]] → **Học tập & nhắc học** → [[Giờ nhận từ mới mỗi ngày]].' },
            { t: 'Chọn giờ', d: 'Trong bảng hiện lên, bấm một giờ có sẵn (06:30, 12:00, 20:00, 21:30) hoặc chọn giờ khác ở ô bên dưới. App bật lịch và lưu ngay.' },
            { t: 'Chọn số từ', d: 'Số từ mỗi lần theo **Từ mới mỗi ngày** (10–30) ở tab [[Cá nhân]] → [[Lộ trình 6000 từ]]. Đến giờ, điện thoại báo thông báo; chạm vào để mở ngay danh sách từ.' },
          ],
        },
        { tip: 'Không thấy thông báo? Vào **Cài đặt điện thoại → Ứng dụng → English AI Tutor**: bật **Thông báo**, chọn Pin **Không hạn chế**. Một số máy (Xiaomi, OPPO, vivo, Samsung…) cần bật thêm **Tự khởi chạy**. Muốn tắt lịch: mở lại [[Giờ nhận từ mới mỗi ngày]] và tắt công tắc **Nhận từ mới mỗi ngày**.' },
      ],
    },
    {
      id: 'library', ic: '🗂️', c: '#0284c7', t: 'Kho bài đã học', s: 'Mọi màn học đã qua',
      blocks: [
        { p: 'Tab [[Học tập]] → [[Kho bài đã học]] lưu lại các màn học bạn đã làm, xếp theo ngày (Trang chủ cũng hiện 2 bài gần nhất). Gõ vào ô tìm kiếm để tìm theo từ, chủ đề hoặc nội dung; bấm các nhãn (Từ vựng, Ngữ pháp, Nghe…) hoặc mốc thời gian (Hôm nay, 7 ngày, 30 ngày) để lọc. Chạm vào một bài để mở lại. Kho này khác **Bài học AI** (bài có ảnh do AI tạo).' },
        { note: 'Muốn dọn bớt: tab [[Cá nhân]] → [[Xóa kho bài đã lưu]]. Việc này không xóa tiến độ, từ vựng hay lịch ôn.' },
      ],
    },
    {
      id: 'backup', ic: '💾', c: '#475569', t: 'Sao lưu và chuyển sang máy mới', s: 'Đừng để mất tiến độ',
      blocks: [
        { warn: 'Mọi tiến độ học nằm trên điện thoại. **Gỡ app hoặc xóa dữ liệu app là mất tiến độ**, nên hãy sao lưu định kỳ.' },
        {
          steps: [
            { t: 'Sao lưu', d: 'Tab [[Cá nhân]] → [[Xuất bản sao lưu]] → [[Sao lưu đầy đủ]] (có thể tick "kèm audio bài học") → chọn nơi lưu tệp `english_ai_tutor_….eatbackup`: Google Drive, Gmail, hoặc Zalo "Cloud của tôi". Tệp không chứa API key.' },
            { t: 'Khôi phục trên máy mới', d: 'Cài app → tab [[Cá nhân]] → [[Khôi phục dữ liệu]] → chọn tệp .eatbackup (hoặc .db kiểu cũ) đã lưu. App khởi động lại với tiến độ cũ; nhớ dán lại API key.' },
            { t: 'Nhập lại key', d: 'API key và Kho bài không nằm trong bản sao lưu: nhập lại key theo mục "Lấy API key".' },
          ],
        },
      ],
    },
    {
      id: 'ads', ic: '📣', c: '#64748b', t: 'Quảng cáo', s: 'Vì sao có quảng cáo và cách tắt tạm thời',
      blocks: [
        {
          list: [
            'App miễn phí nhờ quảng cáo. Thường chỉ có một dải quảng cáo nhỏ ở cuối màn hình.',
            'Quảng cáo toàn màn hình chỉ xuất hiện khi bạn **vừa học xong** một phần và chuyển sang việc khác, có giới hạn số lần mỗi ngày.',
            'Không có quảng cáo khi bạn đang làm bài, đang gõ, đang ghi âm, đang dùng Giáo viên AI, Hội thoại Live hay Phiên dịch.',
            'Muốn học liền mạch: tab [[Cá nhân]] → **Quảng cáo** → [[🎁 Xem 1 video → tắt quảng cáo 2 giờ]].',
          ],
        },
      ],
    },
    {
      id: 'privacy', ic: '🔒', c: '#334155', t: 'Dữ liệu và quyền riêng tư', s: 'App lưu gì, gửi đi đâu',
      blocks: [
        {
          list: [
            'Tiến độ, từ vựng, lỗi, lịch ôn và bài đã tạo lưu **trên điện thoại của bạn**, không có máy chủ riêng nào giữ dữ liệu học.',
            'Nội dung cần AI xử lý (câu trả lời, bài viết, giọng nói khi chấm bài) được gửi thẳng tới **Google Gemini** bằng key của bạn.',
            'Quảng cáo do Google AdMob cung cấp. Nếu có nút [[Quyền riêng tư quảng cáo]] trong tab Cá nhân, bạn có thể đổi lựa chọn bất cứ lúc nào.',
            'Quyền app xin: **Micro** (luyện nói, giáo viên AI, phiên dịch) và **Thông báo** (nhắc học). Có thể tắt trong Cài đặt điện thoại.',
          ],
        },
      ],
    },
    {
      id: 'faq', ic: '🛠️', c: '#b91c1c', t: 'Khắc phục sự cố', s: 'Câu hỏi thường gặp',
      blocks: [
        {
          qa: [
            ['App đứng lâu ở màn "Đang khởi tạo"', 'Lần đầu cần 10–40 giây (máy yếu có thể lâu hơn). Hãy để máy còn trống ít nhất 300 MB bộ nhớ và giữ app mở. Nếu quá 2 phút, đóng hẳn app rồi mở lại.'],
            ['Bấm vào bài mà không ra gì, hoặc hiện thẻ "Chưa làm được việc này"', 'Đọc dòng lý do trên thẻ: thường do chưa có key, key sai, hết lượt hoặc mất mạng. Sửa theo hướng dẫn rồi bấm [[↻ Thử lại]].'],
            ['Không ghi âm được', 'Cấp quyền micro: Cài đặt điện thoại → Ứng dụng → English AI Tutor → Quyền → Micro → Cho phép. Đóng các app khác đang dùng micro (gọi điện, ghi âm).'],
            ['Không nghe thấy tiếng đọc', 'Tăng âm lượng phương tiện, tắt chế độ im lặng. Phần 6000 từ dùng giọng đọc của điện thoại: cài "Dịch vụ lời nói của Google" (Speech Services by Google) và tải dữ liệu giọng tiếng Anh.'],
            ['Gõ tiếng Việt nhưng chữ không hiện', 'Cập nhật app lên bản mới nhất. Nếu vẫn lỗi, thử bàn phím Gboard hoặc Laban Key.'],
            ['Gõ trả lời mà gia sư không chấm', 'Ở một số bước gia sư không cần câu trả lời gõ tay (ví dụ bài nói chấm bằng giọng). Làm theo gợi ý trên thẻ màu xanh hiện ra.'],
            ['Đổi điện thoại có mất tiến độ không?', 'Có, nếu chưa sao lưu. Xem mục "Sao lưu và chuyển sang máy mới".'],
          ],
        },
        { acts: [['📋 Danh sách lệnh của gia sư (/help)', 'cmd:/help']] },
      ],
    },
  ];

  // ------------------------------------------------------------------ hiển thị
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
  const inline = (s) => esc(s)
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
    .replace(/\[\[(.+?)\]\]/g, '<span class="ui">$1</span>')
    .replace(/`(.+?)`/g, '<code>$1</code>');

  const MOCKS = {
    aistudio: `<div class="gmock" aria-hidden="true"><div class="gm-bar"><span>☰</span><b>API Keys</b><span class="gm-btn">Create API key</span></div>
      <div class="gm-row"><div><b>Gemini API Key</b><small>Default Gemini Project</small></div><code>AQ.Ab8R••••••3xQ</code><span class="gm-copy">⧉</span></div>
      <div class="gm-cap">Minh họa đơn giản. Giao diện thật của Google có thể khác một chút và thường bằng tiếng Anh.</div></div>`,
  };

  function block(b, ctx) {
    if (b.p) return `<p class="gp">${inline(b.p)}</p>`;
    if (b.h) return `<h4 class="gh">${inline(b.h)}</h4>`;
    if (b.tip) return `<div class="gbox tip"><span>💡</span><div>${inline(b.tip)}</div></div>`;
    if (b.warn) return `<div class="gbox warn"><span>⚠️</span><div>${inline(b.warn)}</div></div>`;
    if (b.note) return `<div class="gbox note"><span>ℹ️</span><div>${inline(b.note)}</div></div>`;
    if (b.list) return `<ul class="glist">${b.list.map((x) => `<li>${inline(x)}</li>`).join('')}</ul>`;
    if (b.steps) return `<ol class="gsteps">${b.steps.map((st, i) => `<li><span class="gn">${i + 1}</span><div><b>${inline(st.t)}</b><p>${inline(st.d)}</p>${st.mock ? MOCKS[st.mock] || '' : ''}</div></li>`).join('')}</ol>`;
    if (b.qa) return `<div class="gqa">${b.qa.map(([q, a]) => `<details><summary>${inline(q)}</summary><p>${inline(a)}</p></details>`).join('')}</div>`;
    if (b.acts) return `<div class="gacts">${b.acts.map(([l, a], i) => `<button class="gbtn${i === 0 ? ' pri' : ''}" data-act="${esc(a)}">${esc(l)}</button>`).join('')}</div>`;
    if (b.dyn === 'keystatus') {
      const n = ctx && ctx.keyCount ? ctx.keyCount() : 0;
      return n ? `<div class="gstat ok">✅ Bạn đang có <b>${n}</b> key trên máy. Gia sư đã sẵn sàng.</div>` : '<div class="gstat no">⛔ Bạn chưa nhập key nào. Làm theo các bước dưới đây (khoảng 3 phút).</div>';
    }
    return '';
  }

  function render(el, ctx = {}) {
    const open = ctx.open || ((ctx.keyCount && ctx.keyCount() === 0) ? 'key' : null);
    el.innerHTML = `<div class="ghero"><div class="ghi">📘</div><div><h2>Hướng dẫn sử dụng</h2><p>English AI Tutor – gia sư tiếng Anh chạy ngay trên điện thoại của bạn.</p></div></div>
      <div class="gchips">${SECTIONS.map((s) => `<button data-go="${s.id}">${s.ic} ${esc(s.t.split(' (')[0])}</button>`).join('')}</div>
      ${SECTIONS.map((s) => `<details class="gsec" id="g-${s.id}" style="--gc:${s.c}"${s.id === open ? ' open' : ''}>
        <summary><span class="gi">${s.ic}</span><span class="gt"><b>${esc(s.t)}</b><small>${esc(s.s)}</small></span><span class="gx">⌄</span></summary>
        <div class="gbody">${s.blocks.map((b) => block(b, ctx)).join('')}</div></details>`).join('')}
      <p class="gfoot">Cần hỗ trợ thêm? Chụp màn hình chỗ chưa rõ hoặc thẻ lỗi và gửi cho người phát triển app.</p>`;
    el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => go(el, b.dataset.go); });
    el.querySelectorAll('[data-act]').forEach((b) => { b.onclick = () => ctx.act && ctx.act(b.dataset.act, b); });
    if (open && ctx.scroll !== false) setTimeout(() => go(el, open), 60);
  }

  function go(el, id) {
    const d = el.querySelector('#g-' + id); if (!d) return;
    d.open = true;
    const sc = el.closest('.view') || el.parentElement;
    sc.scrollTo({ top: Math.max(0, d.offsetTop - 8), behavior: 'smooth' });
  }

  // ------------------------------------------------------------- markdown (docs)
  const md = (s) => String(s).replace(/\[\[(.+?)\]\]/g, '**$1**');
  function toMarkdown() {
    const out = ['# Hướng dẫn sử dụng English AI Tutor', '', '_English AI Tutor – gia sư tiếng Anh chạy ngay trên điện thoại của bạn. Nội dung giống mục **Hướng dẫn** trong app._', ''];
    out.push('## Mục lục', '', ...SECTIONS.map((s, i) => `${i + 1}. [${s.ic} ${s.t}](#${i + 1}-${s.id})`), '');
    SECTIONS.forEach((s, i) => {
      out.push(`<a id="${i + 1}-${s.id}"></a>`, `## ${i + 1}. ${s.ic} ${s.t}`, '', `_${s.s}_`, '');
      for (const b of s.blocks) {
        if (b.p) out.push(md(b.p), '');
        else if (b.h) out.push(`### ${md(b.h)}`, '');
        else if (b.tip) out.push(`> 💡 ${md(b.tip)}`, '');
        else if (b.warn) out.push(`> ⚠️ ${md(b.warn)}`, '');
        else if (b.note) out.push(`> ℹ️ ${md(b.note)}`, '');
        else if (b.list) out.push(...b.list.map((x) => `- ${md(x)}`), '');
        else if (b.steps) out.push(...b.steps.map((st, k) => `${k + 1}. **${md(st.t)}** – ${md(st.d)}`), '');
        else if (b.qa) out.push(...b.qa.map(([q, a]) => `- **${md(q)}**  \n  ${md(a)}`), '');
        else if (b.acts) { const links = b.acts.filter(([, a]) => a.startsWith('url:')).map(([l, a]) => `[${l}](${a.slice(4)})`); if (links.length) out.push(links.join(' · '), ''); }
      }
    });
    return out.join('\n');
  }

  const Guide = { SECTIONS, AISTUDIO, render, go, toMarkdown };
  if (typeof module !== 'undefined' && module.exports) module.exports = Guide;
  else root.Guide = Guide;
})(typeof window !== 'undefined' ? window : globalThis);
