# English AI Tutor V13 (HOTFIX15) — Tài liệu dự án

Đây là tài liệu duy nhất của dự án. Nó mô tả cấu trúc mã nguồn hiện tại, chức năng **Phiên dịch giọng nói Live V13** (Gemini 3.5 Live Translate), cách cài đặt, cấu hình, sử dụng và kết quả kiểm thử.

> **V14:** thêm hệ thống học 6000 từ theo Mindmap. Xem `V14_TU_VUNG_6000_MINDMAP.md`.

Toàn bộ chú thích (comment, docstring) đã được xóa khỏi mã nguồn Python, JavaScript và HTML. Thông tin cần biết nằm trong tài liệu này.

---

## 1. Tổng quan

English AI Tutor (English Coach AI) là bot Telegram dạy tiếng Anh cho người Việt. Dự án gồm:

- **Bot Telegram** (aiogram 3): bài học hằng ngày, từ vựng, ngữ pháp, nghe, nói, viết, quiz, roleplay, ôn tập SRS, hồ sơ học viên.
- **VIP + thanh toán**: PayOS/VietQR, cộng dồn thời hạn, webhook, cấp quyền thủ công.
- **WebApp Telegram** (aiohttp): giáo viên AI Live (Gemini Live audio), tạo bài học VIP, học hôm nay, quản lý API key, **phiên dịch giọng nói Live**.
- **Bộ nhớ học viên**: lịch sử lỗi, kỹ năng, phân tích transcript sau buổi học.
- **SQLite** `data/englishbot.db` với sao lưu tự động.

### Điểm mới V13

Trang `/webapp/translator` được thay bằng **phiên dịch viên giọng nói trực tiếp**:

```
Micro → Gemini 3.5 Live Translate → giọng nói đã dịch (phát ngay khi đang dịch)
```

- Model: `gemini-3.5-live-translate-preview`. Ứng dụng không dùng Transcribe, Flash-Lite hay TTS cho trang này.
- Dịch hai chiều tự động giữa **hai ngôn ngữ bất kỳ** trong 78 ngôn ngữ model hỗ trợ (mặc định Việt ⇄ Anh). Không cần bấm đổi chiều.
- Có chế độ một chiều A → B hoặc B → A, mỗi chế độ chỉ mở 1 phiên Gemini.
- Phụ đề song ngữ theo thời gian thực, thống kê, lịch sử lưu mã BCP-47.
- Toàn bộ xử lý âm thanh chạy trên trình duyệt bằng API key cá nhân của người dùng. Âm thanh không đi qua VPS và không bị lưu.

---

## 2. Cấu trúc thư mục

```
vietqr_fix2/
├── bot.py                      Điểm khởi động: tạo bot Telegram, middleware, DB, server PayOS/WebApp, vòng nền
├── run.bat                     Khởi động trên Windows (kiểm tra .env, thư viện rồi chạy bot.py)
├── requirements.txt            Thư viện Python
├── .env.example                Mẫu cấu hình (xem mục 6)
├── kiem_tra_that.py            Kiểm tra thật với .env thật (Gemini, Telegram, DB, Live)
├── kiem_tra_tao_bai_vip.py     Kiểm tra thật chức năng Tạo bài học VIP (Gemini + FLUX)
├── HOTFIX15_V13_LIVE_SPEECH_TRANSLATOR.md   Tài liệu này
├── data/
│   └── englishbot.db           CSDL SQLite của người dùng (giữ nguyên, không ghi đè)
├── commands/                   Lệnh Telegram
│   ├── handlers.py             Gom router của mọi module lệnh
│   ├── common.py               Tiện ích chung cho lệnh (gửi tin, định dạng, quota)
│   ├── home.py                 /start, /help, menu chính, /phiendich (mở WebApp phiên dịch)
│   ├── lesson.py               /learn: bài học hằng ngày
│   ├── vocab.py                /vocab: từ vựng
│   ├── grammar.py              /grammar: ngữ pháp
│   ├── listening.py            /listening: luyện nghe
│   ├── speaking.py             /speak: luyện nói
│   ├── writing.py              /writing: luyện viết
│   ├── quiz.py                 /quiz: trắc nghiệm
│   ├── roleplay.py             /roleplay, /hoithoai: hội thoại tình huống
│   ├── chat.py                 /chat: trò chuyện với giáo viên văn bản
│   ├── review.py               /ontap: ôn tập chủ động và nhắc ôn buổi tối
│   ├── settings.py             /profile, /progress: cài đặt và tiến độ
│   ├── vip.py                  /vip: gói VIP, PayOS, VietQR (chuyển SVG → PNG)
│   └── admin.py                Lệnh quản trị (/backup, /clean, cấp VIP…)
├── system/                     Lõi nghiệp vụ
│   ├── config.py               Đọc .env, pool key Gemini/Groq/Cloudflare, model, tham số phiên dịch
│   ├── ai.py                   Gọi Gemini/Groq văn bản, xoay key, chống quá tải
│   ├── tts.py                  Gemini TTS cho bài học
│   ├── image.py                Ảnh minh họa FLUX (Cloudflare)
│   ├── language.py             Chính sách ngôn ngữ hỗ trợ
│   ├── learner.py              Schema chính, hồ sơ học viên, bài học, từ vựng, tiến độ
│   ├── billing.py              Gói VIP, entitlement, thanh toán tích lũy
│   ├── payos.py                Server aiohttp: webhook PayOS, trang success/cancel, đăng ký route WebApp
│   ├── live_webapp.py          Route WebApp + API VIP (giáo viên Live, bài học VIP, phiên dịch)
│   ├── live_teacher.py         Giáo viên Gemini Live 1-1: setup, công cụ, tiến độ
│   ├── live_audio.py           Xử lý audio-to-audio Gemini Live
│   ├── teacher.py              Công cụ giảng dạy thích ứng
│   ├── teacher_memory.py       Bộ nhớ cá nhân của học viên cho giáo viên
│   ├── transcript_analysis.py  Phân tích transcript sau buổi Live
│   ├── error_taxonomy.py       Danh mục lỗi phổ biến của người Việt
│   ├── review_coach.py         Ôn tập ngắt quãng qua Telegram
│   ├── srs.py                  Lịch lặp lại ngắt quãng
│   ├── lesson_engine.py        Chọn bài học
│   ├── lesson_factory.py       Nhà máy bài học dùng chung (tạo trước text/audio/ảnh)
│   ├── lesson_audio.py         Đồng bộ hội thoại và audio bài học
│   ├── vip_lesson.py           Tạo bài học VIP: job, kiểm tra chất lượng, khôi phục, ảnh
│   ├── situations.py           Danh mục tình huống thực tế cho roleplay
│   ├── voice_coach.py          Lớp huấn luyện phát âm bằng tiếng Việt
│   ├── translator_history.py   Lịch sử phiên dịch dạng văn bản (BCP-47)
│   ├── backup.py               Sao lưu DB tự động
│   ├── menu.py                 Bàn phím/menu Telegram
│   ├── middleware.py           Ngữ cảnh chat, chế độ chỉ chủ sở hữu
│   ├── quota.py, telegram.py   Tiện ích nhỏ
│   └── prompts/live_teacher_master.txt   Prompt gốc của giáo viên Live
├── webapp/                     Giao diện WebApp Telegram
│   ├── translator.html         Phiên dịch giọng nói Live V13
│   ├── live_interpreter.js     Engine LiveVoiceInterpreter V13 (Live Translate)
│   ├── live_translator.js      LiveTranscriber: phụ đề Anh ⇄ Việt trong phòng giáo viên
│   ├── voice.html              Phòng giáo viên AI Live (bản thường)
│   ├── vip.html                Khu VIP (IELTS/SAT, giáo viên Live, phụ đề song ngữ)
│   ├── live_teacher.js         Client Gemini Live cho giáo viên AI
│   ├── taobai.html             Tạo bài học VIP
│   ├── vip_lesson_core.js      Lõi tạo/khôi phục bài học VIP
│   ├── hoc_homnay.html         Học hôm nay
│   ├── api-key.html            Quản lý Gemini API key (localStorage)
│   └── vip_gate.html           Trang chặn khi chưa là VIP
└── tests/                      Kiểm thử (mục 11)
```

---

## 3. Kiến trúc phiên dịch giọng nói V13

### 3.1 Thành phần

| Thành phần | Vai trò |
|---|---|
| `webapp/translator.html` | Giao diện: chọn ngôn ngữ, chế độ, trạng thái, phụ đề, điều khiển, lịch sử |
| `webapp/live_interpreter.js` (`window.LiveVoiceInterpreter`) | Engine: micro, WebSocket Gemini, điều phối 1–2 phiên, phát âm thanh, phụ đề, thống kê, lưu lịch sử |
| `GET /api/vip/translator/config` | Kiểm tra VIP, trả cấu hình `interpreter` (model, ngôn ngữ mặc định, danh sách ngôn ngữ, tham số) |
| `POST/GET /api/vip/translator/history` | Lưu và đọc lịch sử văn bản |
| `system/translator_history.py` | Lưu SQLite, chuẩn hóa BCP-47, chống trùng `seq` |

### 3.2 Tự động hai chiều bằng hai phiên

Mỗi phiên Live Translate chỉ có một ngôn ngữ đích, nên chế độ Tự động mở **hai WebSocket** cùng một API key:

| Phiên | `targetLanguageCode` | `echoTargetLanguage` |
|---|---|---|
| A | ngôn ngữ A (ví dụ `vi`) | `false` |
| B | ngôn ngữ B (ví dụ `en`) | `false` |

Cùng một luồng PCM được gửi tới cả hai phiên:

- Người nói dùng **A** → phiên A im lặng vì đầu vào đã là ngôn ngữ đích → phiên B dịch A → B và phát tiếng B.
- Người nói dùng **B** → phiên B im lặng → phiên A dịch B → A và phát tiếng A.

Chiều dịch được suy ra từ **phiên nào phát ra bản dịch**, tức là từ chính cơ chế `echoTargetLanguage=false` của model. Không dùng bộ đoán ngôn ngữ theo từ khóa hay ký tự.

| Chế độ | Phiên mở | Ghi chú |
|---|---|---|
| Tự động A ⇄ B | 2 | Âm thanh đầu vào được tính 2 lần (mỗi phiên một lần) |
| Chỉ A → B | 1 (đích B) | Người nói B sẽ không được dịch |
| Chỉ B → A | 1 (đích A) | Người nói A sẽ không được dịch |

### 3.3 Đoạn hội thoại (segment)

- Mỗi phiên tích lũy `inputTranscription` vào bộ đệm chờ. Khi phiên bắt đầu trả **bản dịch** (âm thanh hoặc `outputTranscription`), engine mở một đoạn gồm: câu gốc, ngôn ngữ nguồn, ngôn ngữ đích, bản dịch và độ trễ.
- Đoạn đóng khi nhận `turnComplete` hoặc khi phiên ngừng trả dữ liệu `segmentIdleMs` (1,6 giây).
- Khi một đoạn đóng, bộ đệm câu gốc của phiên im lặng (cùng phát ngôn) bị xóa để không ghép nhầm sang câu sau.
- Transcript được gộp bằng `mergeText`: hỗ trợ cả dạng delta và dạng cộng dồn, bỏ bản lặp, giữ đúng chữ CJK không có dấu cách.
- Nếu `inputTranscription.languageCode` không thuộc cặp đã chọn, đoạn được đánh dấu **ngoài cặp ngôn ngữ**.

### 3.4 Lọc phiên "im lặng" và chống phát chồng tiếng

Trên API thật, phiên có ngôn ngữ đích trùng với người đang nói không nhất thiết im lặng hoàn toàn. Phiên đó có thể phát luồng âm thanh câm, hoặc lặp lại câu gốc. Engine lọc các trường hợp này trước khi phân quyền phát:

- **Âm thanh câm**: chunk có RMS dưới `outVoiceRms` (0,006) không tạo đoạn, không giữ quyền phát và không làm đoạn kéo dài. Đoạn đóng 1,6 giây sau âm thanh có tiếng hoặc chữ cuối cùng, kể cả khi máy chủ vẫn gửi âm câm.
- **Lặp lại theo ngôn ngữ**: đoạn của phiên có `inputTranscription.languageCode` trùng ngôn ngữ đích được đánh dấu nghi lặp. Âm thanh của đoạn này được giữ 1,5 giây để chờ phiên còn lại. Nếu phiên kia dịch thì đoạn nghi lặp bị loại; nếu không có gì thì đoạn được phát bình thường. Mã ngôn ngữ ở đây chỉ dùng để phân xử, không dùng để chọn chiều dịch.
- **Lặp lại theo nội dung**: nếu bản "dịch" giống câu gốc (độ tương đồng bigram ≥ 0,85), đoạn bị loại ngay, âm thanh đang phát bị dừng và đoạn không hiện trên màn hình hay trong lịch sử.
- **Lặp lại theo từ ngữ**: engine so tỉ lệ từ của "bản dịch" trùng với lời nói gần đây (ngôn ngữ viết liền như Trung, Nhật, Hàn, Thái được so theo từng ký tự). Trùng ≥ 60% (từ 3 từ trở lên) được coi là lặp lại câu gốc và bị loại. Trùng ≤ 30% được coi là bản dịch thật.
- **Phân loại từng đoạn**: mỗi đoạn được xếp vào một trong ba loại: *lặp lại*, *dịch thật* hoặc *chưa rõ*.
  - Đoạn *chưa rõ* xuất hiện khi phiên kia đang dịch, hoặc nghi lặp theo ngôn ngữ, sẽ được giữ tối đa 1,5 giây để chờ chữ. Đoạn *dịch thật* được phát ngay khi có đủ chữ.
  - Hết thời gian chờ mà đoạn vẫn chưa rõ: nếu nghi lặp theo ngôn ngữ, hoặc phiên kia đang phát bản dịch thật, đoạn bị loại. Vì vậy phiên lặp lại chỉ có âm thanh, không có chữ, cũng không còn phát xen kẽ với bản dịch.
- **Phân xử chồng tiếng**: đoạn có điểm nghi lặp cao hơn bị loại (đang phát cũng dừng ngay), đoạn còn lại được phát liền mạch. Cảnh báo "chồng tiếng" chỉ hiện khi **cả hai** đoạn đều là bản dịch thật, và tối đa 6 giây một lần.

- Tại mỗi thời điểm chỉ một đoạn được giữ "quyền phát".
- Nếu phiên còn lại cũng trả âm thanh trong lúc đoạn kia đang mở (nhiều người nói cùng lúc, tạp âm hoặc ngôn ngữ ngoài cặp), âm thanh đó được **giữ lại** (tối đa `maxHoldMs` = 8 giây). Engine phát sự kiện `overlap` và giao diện báo "Chồng tiếng — phát lần lượt".
- Khi đoạn đang phát kết thúc và bộ phát rảnh, đoạn chờ được phát tiếp. Nếu chờ quá `maxHoldAgeMs` (9 giây), phần âm thanh bị bỏ nhưng phụ đề vẫn giữ.
- Hai bản dịch không bao giờ phát đồng thời.

### 3.5 Âm thanh

**Đầu vào**
- `getUserMedia` với `echoCancellation`, `noiseSuppression`, `autoGainControl`, mono.
- Ưu tiên AudioWorklet (nạp từ Blob URL). Nếu không được thì dùng ScriptProcessor.
- Hạ mẫu xuống 16 kHz bằng bộ lọc trung bình có giữ pha giữa các khối; xuất PCM s16le mono.
- Gửi theo khối **100 ms** (3200 byte): `{"realtimeInput":{"audio":{"mimeType":"audio/pcm;rate=16000","data":"<base64>"}}}`.
- VAD phía client: khi im lặng, engine gửi thêm phần đuôi `tailMs` (1,2 giây) rồi ngừng gửi. Pre-roll 500 ms giữ lại âm đầu câu. Keepalive 100 ms mỗi 8 giây khi im lặng.
- Chỉ gửi audio khi **mọi phiên cần thiết** đã nhận `setupComplete`. Trước đó âm thanh nằm trong backlog có giới hạn (8 giây, tối đa 12 giây tuổi) và được gửi đúng một lần.

**Đầu ra**
- Đọc `serverContent.modelTurn.parts[].inlineData`, lấy sample rate từ `mimeType` (`audio/pcm;rate=24000`, mặc định 24000), giữ byte lẻ sang chunk sau.
- Phát liên tục bằng một `AudioContext` dùng chung, có **bộ đệm chống giật thích ứng**: bắt đầu trễ 160 ms. Mỗi lần dữ liệu mạng đến chậm làm đứt tiếng, độ trễ đệm tăng thêm 60 ms (tối đa 480 ms), nên các lần sau phát liền mạch. Giới hạn hàng đợi 15 giây. Hủy toàn bộ khi kết thúc. Không bao giờ phát lại dữ liệu cũ sau khi nối lại.
- AudioContext được mở khóa ngay trong thao tác bấm **Bắt đầu**. Nếu trình duyệt vẫn chặn, giao diện nhắc chạm màn hình; mọi lần chạm sau đó đều thử mở khóa lại.
- Âm lượng (0–150%) và tắt tiếng. Khi tắt tiếng, phụ đề vẫn chạy.

**Chống vọng tiếng (dịch lặp)**
- Âm thanh đầu ra không bao giờ được đưa vào luồng đầu vào.
- Chế độ **loa ngoài** (mặc định): trong lúc bản dịch đang phát và thêm 700 ms sau đó, micro **không gửi** âm thanh. Nhờ vậy tiếng loa không bị dịch ngược lại.
- Chế độ **🎧 Tai nghe**: song công hoàn toàn, có thể nói chen khi bản dịch đang phát.

### 3.6 Kết nối, nối lại, quota

- Hai phiên của chế độ Tự động luôn dùng **cùng một API key** và được quản lý như **một cặp**. Engine không bao giờ báo "đang phiên dịch hai chiều" khi chỉ một phiên sống.
- Lỗi setup ở một phiên → đóng phiên còn lại (không có phiên mồ côi), thử key kế tiếp nếu lỗi là 429 hoặc 401/403.
- Mất kết nối khi đang chạy → đóng cả cặp, giữ backlog có giới hạn, mở lại cả cặp với backoff lũy thừa có jitter. Tối đa `maxReconnects` (6) lần, sau đó báo lỗi và tự kết thúc + lưu lịch sử.
- **429**: tôn trọng `retryDelay` nếu có (mặc định nghỉ key 60 giây), chuyển key theo KeyPool, không tạo hàng loạt WebSocket.
- **401/403**: loại key; hết key thì báo rõ. **404 model / 400 cấu hình**: dừng hẳn và báo nguyên nhân.
- **goAway**: mở cặp mới trước (make-before-break), chuyển audio sang cặp mới, cặp cũ được 2,5 giây để trả nốt bản dịch rồi đóng. Nếu không đủ quota cho 4 phiên tạm thời thì đóng cặp cũ trước rồi nối lại.
- Thời hạn phiên: tài liệu Live Translate không quy định thời hạn cứng, nên engine **không** tự xoay phiên theo thời gian (`LIVE_INTERPRETER_ROTATE_SEC=0`). Engine dựa vào `goAway`.
- **Chờ (standby)**: không có ai nói trong 5 phút (`IDLE_SLEEP`) hoặc mất kết nối khi đang im lặng → đóng các phiên. Khi có người nói lại, engine tự kết nối và gửi phần âm đầu câu từ pre-roll/backlog. Không reconnect liên tục khi không ai nói.
- **Tạm dừng** thật sự ngừng gửi audio. Sau 45 giây tạm dừng thì đóng phiên; **Tiếp tục** sẽ mở lại.
- Chỉ một phiên dịch chạy trong WebApp (khóa toàn cục). Bấm Bắt đầu nhiều lần không tạo thêm phiên. Phiên dịch không chạy cùng phụ đề phòng giáo viên trên cùng trang.
- Kết thúc: tắt micro, dừng phát, chờ tối đa 2,5 giây để nhận chữ của câu cuối, đóng mọi WebSocket, đóng AudioContext và xóa mọi timer. Không có callback nào chạy sau khi đóng.
- API key và audio không bao giờ được ghi vào log.

### 3.7 Wire protocol (đối chiếu tài liệu Gemini Live Translate)

Endpoint: `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent?key=…`

Setup cho mỗi phiên:

```json
{
  "setup": {
    "model": "models/gemini-3.5-live-translate-preview",
    "generationConfig": {
      "responseModalities": ["AUDIO"],
      "translationConfig": { "targetLanguageCode": "en", "echoTargetLanguage": false }
    },
    "inputAudioTranscription": {},
    "outputAudioTranscription": {}
  }
}
```

Ví dụ trong tài liệu Google đặt `inputAudioTranscription`/`outputAudioTranscription` trong `generationConfig`. Tuy nhiên máy chủ thật từ chối cách đặt này, với lỗi `1007 Invalid JSON payload received. Unknown name "inputAudioTranscription" at 'setup.generation_config'`. Vì vậy engine đặt hai trường này ở cấp `setup`, giống giao thức Live API chuẩn.

Engine còn **tự thích ứng bố cục**. Khi gặp lỗi `Unknown name "<trường>" at 'setup.generation_config'` (hoặc `at 'setup'`), engine chuyển trường đó sang vị trí còn lại rồi mở lại cả cặp phiên ngay, không tính là lỗi key. Mỗi lần kết nối được điều chỉnh tối đa 4 lần. Các trường có thể di chuyển là `inputAudioTranscription`, `outputAudioTranscription` và `translationConfig`.

Bố cục đã chạy được lưu trong `localStorage['v13_live_translate_setup_layout']` để lần sau kết nối ngay. Lỗi 400 khác (không phải sai vị trí trường) không được thử lại.

Không gửi `systemInstruction`, tools hay văn bản (model chỉ nhận audio). Engine xử lý các trường `setupComplete`, `error`, `goAway`, `usageMetadata.totalTokenCount`, `serverContent.inputTranscription{text,languageCode}`, `serverContent.outputTranscription{text}`, `serverContent.modelTurn.parts[].inlineData{mimeType,data}`, `serverContent.turnComplete`, `serverContent.interrupted`. Frame JSON dạng nhị phân (ArrayBuffer/Blob) cũng được giải mã.

### 3.8 Ngôn ngữ hỗ trợ (BCP-47)

`af ak sq am ar hy az eu be bn bg my ca zh-Hans zh-Hant hr cs da nl en et fil fi fr gl ka de el gu ha he hi hu is id it ja jv kn kk km rw ko lo lv lt mk ms ml mr mn ne no fa pl pt-BR pt-PT pa ro ru sr sd si sk sl es su sw sv ta te th tr uk ur uz vi zu`

Danh sách này có ở hai nơi: `LIVE_TRANSLATE_SUPPORTED_LANGUAGES` (config.py) và `LANGUAGES` (live_interpreter.js, kèm tên tiếng Việt, tên bản địa và cờ). Các mã thay thế được chuẩn hóa: `zh`/`zh-CN` → `zh-Hans`, `zh-TW` → `zh-Hant`, `nb` → `no`, `pt` → `pt-BR`, `vi_VN` → `vi`.

---

## 4. Giao diện `translator.html`

- **Thanh ngôn ngữ**: hai nút A ⇄ B có cờ, tên tiếng Việt, tên bản địa và mã; nút hoán đổi; bảng chọn có ô tìm kiếm không phân biệt dấu (ví dụ `nhat`, `日本語`, `Japanese`, `ja`). Chọn ngôn ngữ đang ở bên kia sẽ tự hoán đổi.
- **Chế độ**: Tự động (2 phiên), A → B (1 phiên), B → A (1 phiên).
- **Trạng thái**: Micro (kèm vạch mức âm), Gemini (chỉ báo "đã kết nối (n/n phiên)" sau khi nhận `setupComplete` của mọi phiên cần thiết), Phiên A, Phiên B, trạng thái dịch hiện tại, ngôn ngữ vừa nhận diện, độ trễ đầu ra, thời lượng, số câu.
- **Phụ đề**: mỗi đoạn có chiều dịch (ví dụ `🇻🇳 VI → EN 🇺🇸`), câu gốc, bản dịch (in nghiêng khi đang dịch), độ trễ, cảnh báo ngoài cặp hoặc chồng tiếng. Dòng "🎙 …" hiển thị lời đang nghe.
- **🩺 Nhật ký**: sao chép nhật ký kỹ thuật dạng JSON để gửi hỗ trợ. Nhật ký gồm 400 sự kiện gần nhất (setup, ready, đóng WebSocket, chữ đầu vào/ra, độ dài và RMS từng chunk âm thanh, quyết định lọc hoặc chồng tiếng), không chứa API key hay dữ liệu âm thanh.
- **Điều khiển**: Bắt đầu, Tạm dừng/Tiếp tục, Kết thúc & lưu, Âm thanh bật/tắt, 🎧 Tai nghe, âm lượng, Câu gốc hiện/ẩn, Chỉ bản dịch, sao chép song ngữ hoặc chỉ bản dịch, Xóa màn hình, Lịch sử, ⚙️ cỡ chữ và tự cuộn.
- Ngôn ngữ và chế độ bị khóa trong lúc chạy. Muốn đổi thì kết thúc phiên trước.
- Tự lưu lịch sử mỗi 8 câu hoặc 45 giây, khi Kết thúc và khi đóng trang (`pagehide`).
- Lựa chọn được lưu trong `localStorage` `v13_interpreter_prefs`.
- Giao diện co giãn cho điện thoại, máy tính và Telegram WebApp, cùng phong cách tối của English AI Tutor.

---

## 5. Phụ đề trong phòng giáo viên AI

`voice.html` và `vip.html` vẫn dùng `LiveTranscriber` (`webapp/live_translator.js`) để hiển thị phụ đề Anh ⇄ Việt cho cuộc hội thoại với giáo viên AI:

- Lấy PCM từ `setAudioTap` của client giáo viên.
- Dùng Gemini Transcribe Live để nhận dạng và Flash-Lite để dịch văn bản (bản tạm khi đang nói, bản chốt khi hết câu).
- Chỉ hiển thị văn bản, **không phát âm thanh** nên không gây vòng thu âm và không làm thay đổi hội thoại của giáo viên AI.
- Các biến `GEMINI_TRANSCRIBE_*`, `GEMINI_TRANSLATION_*`, `LIVE_TRANSLATION_*` ở mục 6 chỉ phục vụ chức năng phụ đề này.

---

## 6. Cài đặt và cấu hình

### 6.1 Cài đặt

```bash
python -m pip install -r requirements.txt
cp .env.example .env        # Windows: copy .env.example .env
# điền BOT_TOKEN_0, GEMINI_KEY_0, WEBAPP_BASE_URL (HTTPS), PAYOS_* …
python bot.py               # Windows: run.bat
```

- Cần Python 3.12+.
- WebApp chạy trên server aiohttp của `system/payos.py`. Server bật khi có `WEBAPP_BASE_URL` hoặc bộ khóa PayOS.
- `WEBAPP_BASE_URL` **phải là HTTPS** (Telegram và quyền micro đều yêu cầu).
- Khi nâng cấp từ V12: giữ nguyên `.env` và `data/englishbot.db`. Bảng lịch sử phiên dịch được thêm cột theo kiểu bổ sung (`language_pair`, `engine`), không xóa dữ liệu.

### 6.2 Biến môi trường

**Bot, AI, ảnh**

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `BOT_TOKEN_0`, `BOT_TOKEN_1`, `BOT_TOKEN` | — | Token bot Telegram (có thể chạy nhiều bot) |
| `GEMINI_KEY_0..n`, `GEMINI_API_KEY` | — | Key Gemini phía server (bài học, TTS, phân tích) |
| `GROQ_API_KEY_0..n`, `GROQ_MODEL` | `openai/gpt-oss-120b` | Model dự phòng Groq |
| `GEMINI_TEXT_MODELS` | danh sách flash/flash-lite | Thứ tự model văn bản |
| `GEMINI_TTS_MODELS`, `GEMINI_TTS_VOICES` | xem `.env.example` | TTS bài học |
| `GEMINI_LIVE_MODELS`, `GEMINI_LIVE_THINKING_LEVEL`, `GEMINI_LIVE_ALLOW_EXTENDED_THINKING` | `gemini-3.8-live`, `low`, `0` | Giáo viên Live |
| `LIVE_TEACHER_MODEL`, `LIVE_TEACHER_VOICE`, `LIVE_TEACHER_PROMPT_FILE`, `LIVE_ONESHOT_PROMPT` | —, —, —, `master` | Tùy biến giáo viên Live |
| `LIVE_VAD_SILENCE_MS`, `LIVE_VAD_END_SENSITIVITY` | `0`, — | VAD giáo viên Live |
| `LIVE_TEACHER_ASYNC_TOOLS`, `LIVE_TOOL_SCHEDULING_FIELD` | `auto`, `response` | Công cụ bất đồng bộ của giáo viên Live |
| `TEXT_TEACHER_PROMPT` | `master` | Prompt giáo viên văn bản |
| `LIVE_TRANSCRIPT_ANALYSIS`, `LIVE_TRANSCRIPT_KEEP_DAYS` | `auto`, `0` | Phân tích transcript sau buổi học |
| `CLOUDFLARE_API_TOKEN_0`, `CLOUDFLARE_ACCOUNT_ID_0`, `CLOUDFLARE_IMAGE_MODEL` | — | Ảnh FLUX |
| `DEFAULT_LEVEL`, `DEFAULT_LANGUAGE` | `A1`, `vi` | Mặc định học viên |
| `LESSON_FACTORY_INTERVAL_MINUTES`, `LESSON_FACTORY_STARTUP_DELAY_SECONDS`, `LESSON_FACTORY_PREGENERATE_AUDIO`, `LESSON_FACTORY_PREGENERATE_IMAGE` | `30`, `5`, `true`, `true` | Nhà máy bài học |
| `AI_MAX_CONCURRENT`, `AI_MAX_QUEUE_WAIT` | `20`, `120` | Giới hạn đồng thời AI |
| `TELEGRAM_BROADCAST_RATE`, `TELEGRAM_SEND_CONCURRENCY` | `25`, `10` | Tốc độ gửi Telegram |
| `ADMIN_CHAT_IDS`, `PRIMARY_LEARNER_IDS`, `OWNER_ONLY_MODE` | —, —, `false` | Quản trị, chế độ riêng tư |

**VIP, thanh toán, quota**

| Biến | Mặc định | Ý nghĩa |
|---|---|---|
| `FREE_AI_QUOTA` | `20` | Quota AI miễn phí |
| `VIP_PRICE_1M/3M/6M/1Y`, `VIP_QUOTA_1M/3M/6M/1Y` | xem `.env.example` | Giá và quota gói |
| `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY` | — | PayOS |
| `PAYOS_WEBHOOK_URL`, `PAYOS_WEBHOOK_HOST`, `PAYOS_WEBHOOK_PORT`, `PAYOS_RETURN_URL`, `PAYOS_CANCEL_URL` | — / `0.0.0.0` / `8000` | Server webhook + WebApp |
| `VIETQR_CLIENT_ID`, `VIETQR_API_KEY` | — | VietQR Generate API (để trống thì dùng Quick Link) |
| `WEBAPP_BASE_URL` | — | URL HTTPS công khai của WebApp |

**Bài học VIP**

| Biến | Mặc định |
|---|---|
| `VIP_LESSON_MAX_OUTPUT_TOKENS`, `GEMINI_JSON_MAX_OUTPUT_TOKENS` | `32768` |
| `VIP_LESSON_TEXT_TIMEOUT_MS`, `VIP_LESSON_TTS_TIMEOUT_MS` | `150000`, `120000` |
| `VIP_LESSON_MAX_GEMINI_CALLS` | `6` |
| `VIP_LESSON_KEEP_DAYS`, `VIP_LESSON_FAILED_KEEP_HOURS`, `VIP_LESSON_STALE_MINUTES`, `VIP_LESSON_MAX_PER_USER` | `30`, `24`, `20`, `60` |
| `VIP_LESSON_IMAGE_TIMEOUT_SEC` | `200` |

**Ôn tập, SRS, DB, sao lưu**

| Biến | Mặc định |
|---|---|
| `REVIEW_REMINDERS`, `REVIEW_REMINDER_HOUR`, `REVIEW_TZ_OFFSET`, `REVIEW_MIN_DUE`, `REVIEW_SESSION_ITEMS` | `vip`, `19`, `7`, `2`, `5` |
| `SRS_INTERVALS_DAYS`, `SRS_FAIL_RETRY_HOURS` | `1,3,7,14,30`, `1` |
| `DB_BUSY_TIMEOUT_MS` | `30000` |
| `DB_BACKUP`, `DB_BACKUP_DIR`, `DB_BACKUP_KEEP`, `DB_BACKUP_INTERVAL_HOURS` | `on`, `data/backups`, `14`, `24` |
| `LIVE_TEST_KEY` | — (key riêng cho `kiem_tra_that.py`) |

**Phiên dịch giọng nói V13**

| Biến | Mặc định | Giới hạn | Ý nghĩa |
|---|---|---|---|
| `GEMINI_LIVE_TRANSLATE_MODEL` | `gemini-3.5-live-translate-preview` | phải chứa `live-translate` | Model Live Translate (sai thì tự về mặc định) |
| `LIVE_INTERPRETER_LANG_A` / `_LANG_B` | `vi` / `en` | mã hỗ trợ | Cặp mặc định khi người dùng chưa tự chọn |
| `LIVE_INTERPRETER_MODE` | `auto` | `auto`/`a2b`/`b2a` | Chế độ mặc định |
| `LIVE_INTERPRETER_CHUNK_MS` | `100` | 40–200 | Độ dài khối audio gửi |
| `LIVE_INTERPRETER_BACKLOG_MS` | `8000` | 0–20000 | Bộ đệm âm thanh khi đang kết nối/nối lại |
| `LIVE_INTERPRETER_SILENCE_GATE` | `true` | | Không gửi im lặng kéo dài |
| `LIVE_INTERPRETER_TAIL_MS` | `1200` | 300–4000 | Im lặng gửi thêm sau câu nói |
| `LIVE_INTERPRETER_KEEPALIVE_MS` | `8000` | 0–30000 | Khối giữ kết nối khi im lặng (0 = tắt) |
| `LIVE_INTERPRETER_STREAM_END` | `false` | | Gửi `audioStreamEnd` khi ngừng gửi (chỉ bật sau khi đã thử với API thật) |
| `LIVE_INTERPRETER_SEGMENT_IDLE_MS` | `1600` | 500–6000 | Đóng đoạn khi không còn dữ liệu dịch |
| `LIVE_INTERPRETER_MAX_HOLD_MS` | `8000` | 0–20000 | Âm thanh tối đa giữ chờ khi chồng tiếng |
| `LIVE_INTERPRETER_MAX_RECONNECTS` | `6` | 0–12 | Số lần nối lại liên tiếp |
| `LIVE_INTERPRETER_ROTATE_SEC` | `0` | 0–3600 | Tự đổi cặp phiên theo thời gian (0 = chỉ theo `goAway`) |
| `LIVE_INTERPRETER_IDLE_SLEEP_SEC` | `300` | 0–3600 | Không ai nói bao lâu thì đóng phiên chờ (0 = tắt) |
| `LIVE_INTERPRETER_PAUSE_DISCONNECT_SEC` | `45` | 5–600 | Tạm dừng bao lâu thì đóng phiên |
| `LIVE_TRANSLATION_ENABLED` | `true` | | Bật/tắt toàn bộ trang phiên dịch và phụ đề |
| `LIVE_TRANSLATION_SAVE_HISTORY` | `true` | | Lưu lịch sử văn bản |

**Phụ đề phòng giáo viên (LiveTranscriber)**

| Biến | Mặc định |
|---|---|
| `GEMINI_TRANSCRIBE_LIVE_MODEL`, `GEMINI_TRANSCRIBE_MODEL`, `GEMINI_TRANSLATION_MODEL` | `gemini-3.5-transcribe-live`, `gemini-3.5-transcribe`, `gemini-3.5-flash-lite` |
| `LIVE_TRANSLATION_POSTCHECK`, `LIVE_TRANSLATION_SOURCE_LANGS`, `LIVE_TRANSLATION_DIRECTION`, `LIVE_TRANSCRIBE_MODE` | `false`, (trống = tự nhận diện), `auto`, `SMART` |
| `LIVE_TRANSLATION_DRAFTS`, `LIVE_TRANSLATION_DRAFT_DEBOUNCE_MS`, `LIVE_TRANSLATION_DRAFT_MAX_PER_SEGMENT`, `LIVE_TRANSLATION_DRAFT_MIN_WORDS` | `true`, `450`, `4`, `6` |
| `LIVE_TRANSLATION_RPM`, `LIVE_TRANSLATION_BURST`, `LIVE_TRANSLATION_MAX_CONCURRENCY`, `LIVE_TRANSLATION_TIMEOUT_MS`, `LIVE_TRANSLATION_CONTEXT_SEGMENTS` | `30`, `4`, `2`, `8000`, `2` |
| `LIVE_TRANSLATION_CLIENT_VAD`, `LIVE_TRANSLATION_SILENCE_GATE`, `LIVE_TRANSCRIBE_ROTATE_SEC` | `true`, `true`, `540` |
| `LIVE_TRANSLATION_CUSTOM_VOCABULARY`, `GEMINI_TRANSLATION_THINKING_LEVEL` | —, — |

---

## 7. Cấu hình Gemini API key

1. Tạo key tại Google AI Studio (aistudio.google.com) → **Get API key**. Bảo đảm project có quyền dùng `gemini-3.5-live-translate-preview` (model preview).
2. Trong Telegram mở WebApp → **Quản lý API Key** (`/webapp/api-key`) và dán một hoặc nhiều key. Key được lưu trên thiết bị trong `localStorage['english_coach_gemini_keys']`. Trang phiên dịch đọc trực tiếp từ đây; người dùng không phải nhập lại.
3. Key không bao giờ được gửi về VPS. VPS chỉ trả cấu hình, không chứa key.
4. Nhiều key thuộc **các project khác nhau** giúp chuyển key khi gặp 429. Key cùng project dùng chung quota nên không giúp được.
5. Chế độ Tự động cần **2 phiên Live đồng thời** trên project. Nếu project giới hạn số phiên, hãy dùng chế độ một chiều hoặc đóng phòng giáo viên Live/tab cũ.

---

## 8. Hướng dẫn sử dụng phiên dịch hai chiều

1. Trong Telegram gửi `/phiendich`, hoặc mở menu VIP → **🌐 Phiên dịch giọng nói Live**.
2. Chọn **Ngôn ngữ A** (thường là của bạn) và **Ngôn ngữ B** (người đối diện). Dùng ô tìm kiếm cho hơn 70 ngôn ngữ; ⇄ để hoán đổi.
3. Chọn chế độ **Tự động A ⇄ B** (mặc định), hoặc **A → B** / **B → A** để tiết kiệm quota.
4. Cắm tai nghe và bật **🎧 Tai nghe** nếu muốn nói chen. Với loa ngoài, cứ để mặc định: micro tự nghỉ trong lúc phát bản dịch.
5. Nhấn **🎙️ Bắt đầu phiên dịch** và cho phép micro. Khi chip Gemini báo "đã kết nối (2/2 phiên)", hai người cứ luân phiên nói tự nhiên. Bản dịch được đọc ngay khi đang dịch.
6. **⏸️ Tạm dừng** ngừng gửi âm thanh. **⏹️ Kết thúc & lưu** đóng mọi thứ và lưu lịch sử. **📚 Lịch sử** hiển thị đúng tên cặp ngôn ngữ của từng phiên.

---

## 9. API WebApp

| Phương thức | Đường dẫn | Mô tả |
|---|---|---|
| GET | `/webapp/translator` | Trang phiên dịch giọng nói V13 |
| GET | `/webapp/live-interpreter.js` | Engine LiveVoiceInterpreter |
| GET | `/webapp/live-translator.js` | LiveTranscriber (phụ đề phòng giáo viên) |
| GET | `/api/vip/translator/config` | VIP. Trả `models` (phụ đề) + `interpreter` {model, lang_a, lang_b, mode, languages, save_history, tuning} |
| GET/POST | `/api/vip/translator/history` | VIP. POST `{mode, session_id, engine, language_pair, segments[{seq, source, translation, source_language, target_language}], stats}`; tối đa 400 đoạn/lần |
| GET | `/webapp/voice`, `/webapp/vip`, `/webapp/vip-content`, `/webapp/taobai`, `/webapp/hoc-homnay`, `/webapp/api-key` | Các trang WebApp |
| GET | `/webapp/live-teacher.js`, `/webapp/vip-lesson-core.js` | Script WebApp |
| GET | `/api/vip/access`, `/api/vip/learning/context` | Quyền VIP, ngữ cảnh học |
| POST | `/api/vip/teacher/live`, `/live/setup`, `/live/end`, `/progress`, `/tool`, `/instruction`, `/session/analysis` | Giáo viên Live |
| POST/GET | `/api/vip/lesson/context`, `/submit`, `/status`, `/stage`, `/image`, `/result`, `/jobs`, `/config`, `/delete`, `/library`, `/library/{id}`, `/library/{id}/asset/{asset}` | Bài học VIP |
| POST/GET | `/payos/webhook`, `/payos/success`, `/payos/cancel`, `/health` | PayOS và kiểm tra sống |

Mọi API VIP đều xác thực `X-Telegram-Init-Data` (HMAC của Telegram).

---

## 10. Cơ sở dữ liệu

SQLite `data/englishbot.db` (WAL, `busy_timeout`). Các nhóm bảng chính:

- Học viên và bài học: `users`, `user_profiles`, `user_settings`, `students`, `lesson_history`, `lesson_progress`, `lesson_review_queue`, `lesson_skill_mastery`, `shared_lessons`, `lesson_generation_registry`, `vocab`, `vocab_events`, `grammar_topics`, `grammar_events`, `quiz_question_bank`, `listening_lessons`, `listening_attempts`, `speaking_*`, `writing_*`, `mistakes`, `mistake_patterns`, `skill_profile`, `skill_evidence`, `concept_progress`, `learning_events`, `user_activity`, `ai_usage`, `chat_sessions`, `chat_messages`
- Bộ nhớ giáo viên: `learner_facts`, `learner_notes`, `teacher_sessions`, `session_transcripts`, `teacher_migrations`, `review_reminders`
- VIP và thanh toán: `plans`, `vip_plans`, `subscriptions`, `vip_subscriptions`, `entitlements`, `user_entitlements`, `payments`, `payment_transactions`, `payment_events`, `vip_orders`, `referral_codes`, `referrals`, `vip_lesson_jobs`
- Phiên dịch:
  - `translation_sessions(id, chat_id, mode, started_at, ended_at, segment_count, stats_json, language_pair, engine)`
  - `translation_segments(session_id, chat_id, seq, source_text, translated_text, source_language, target_language, created_at, UNIQUE(session_id, seq))`

Lịch sử phiên dịch:
- Chỉ lưu văn bản, không bao giờ lưu âm thanh.
- `source_language`/`target_language` là mã BCP-47 đã chuẩn hóa (`vi`, `en`, `ja`, `zh-Hans`, `pt-BR`…). Mã sai thì quay về `auto`/`vi` như bản cũ.
- Chống trùng theo `(session_id, seq)`. Lưu lại nhiều lần là an toàn.
- Mỗi người dùng tối đa 20 phiên hiển thị, mỗi phiên 100 câu.
- Dữ liệu Anh–Việt cũ được giữ nguyên và đọc đúng.
- Migration chỉ thêm cột (`stats_json`, `language_pair`, `engine`), không xóa hay đổi dữ liệu.

**Sao lưu**: `system/backup.py` sao lưu DB khi khởi động và định kỳ vào `data/backups` (giữ 14 bản, mỗi 24 giờ). Khi `kiem_tra_that.py` báo lỗi toàn vẹn: dừng bot, chép bản sao lưu mới nhất trong `data/backups` đè lên `data/englishbot.db`, rồi khởi động lại.

---

## 11. Kiểm thử

### 11.1 Cách chạy

```bash
python -m pytest -q
node tests/test_v13_live_interpreter.js webapp/live_interpreter.js
```

- Các bộ test Node.js được pytest gọi tự động.
- Test trình duyệt thật (`test_v13_e2e_browser.py`) cần Google Chrome và `pip install playwright`.
- `test_hotfix14_e2e_browser.py` cần thêm `npm i puppeteer-core`.

### 11.2 Kết quả (môi trường build, Python 3.13, Node 22, Chrome headless)

| Nhóm | Kết quả |
|---|---|
| Toàn bộ pytest (hồi quy V9–V12 + V13) | **224 passed, 0 failed** (khi có puppeteer-core; nếu thiếu thì 223 passed, 1 skipped) |
| Engine V13 `test_v13_live_interpreter.js` (mock WebSocket + mock AudioContext + đồng hồ ảo) | **45/45 PASS** |
| Lịch sử + API V13 `test_v13_translator_history.py` | **9/9 PASS** |
| Cú pháp frontend `test_v13_frontend_syntax.py` (mọi `.js` + script nội tuyến của mọi `.html`) | **14/14 PASS** |
| Chrome thật `test_v13_e2e_browser.py` (micro giả của Chrome, AudioWorklet thật, Web Audio thật, Gemini giả) | **1/1 PASS** |
| Phụ đề V12 (LiveTranscriber) — 5 file JS | **5/5 PASS** (22 kịch bản pipeline) |
| HOTFIX14 bài học VIP — JS core + Chrome e2e | **35/35 + 1/1 PASS** |
| Kiểm tra cú pháp Python (py_compile toàn dự án) | PASS |
| Xóa comment | AST Python và chuỗi token JS trước/sau trùng khớp 100% |

Các kịch bản V13 đã kiểm thử tự động:
- **Dịch hai chiều**: Việt → Anh và Anh → Việt (chỉ phát âm thanh của phiên đúng); Việt ⇄ Nhật; Anh ⇄ Nhật; 6 lượt đổi người nói liên tục (đúng thứ tự, đúng chiều, không chồng tiếng).
- **Audio**: PCM 16 kHz mono, khối 100 ms, MIME đúng; PCM 24 kHz đầu ra; chunk nối tiếp đúng thứ tự, không mất mẫu (kể cả byte lẻ); giữ âm đầu câu (pre-roll/backlog); không gửi trùng chunk; không phát chồng hai luồng; chống vọng tiếng ở chế độ loa ngoài và song công ở chế độ tai nghe; tạm dừng/tiếp tục; kết thúc khi đang phát; từ chối quyền micro; trình duyệt chặn autoplay; mất kết nối khi đang nói; im lặng được chặn; keepalive thưa; tắt tiếng/âm lượng; resample 48 kHz → 16 kHz.
- **WebSocket**: setup đúng wire format (chép lời ở cấp `setup`); tự thích ứng bố cục setup theo lỗi 1007 `Unknown name` ở ba kiểu schema và nhớ bố cục cho lần sau; lỗi 400 khác không thử lại; setup thất bại; chỉ một phiên kết nối được (không báo live, không phiên mồ côi); cả hai thành công; một phiên bị đóng (đóng cả cặp, mở lại cả cặp); nối lại có giới hạn; 429 có `retryDelay` (đổi key cho cả cặp); 429 khi chỉ có một key; 401/403; 404 model; 400; `goAway` (make-before-break); chế độ chờ khi không ai nói; bấm Bắt đầu hai lần; đóng toàn bộ khi kết thúc, không còn timer hay callback.
- **Hành vi thực tế của phiên im lặng**: phiên đích phát âm câm liên tục; phiên đích lặp lại câu gốc (có hoặc không có `languageCode`, chữ đến trước hoặc sau âm thanh); lặp lại với nội dung khác nhưng đúng ngôn ngữ đích; lặp lại diễn đạt khác (trùng nhiều từ) không có mã ngôn ngữ; lặp lại chỉ có âm thanh, không chữ, không mã ngôn ngữ, ở cả hai thứ tự đến trước/sau (không phát xen kẽ, bản dịch liền mạch); mạng đến không đều (bộ đệm chống giật); chế độ một chiều với tiếng vọng; nhật ký chẩn đoán không chứa key hay âm thanh.
- **Database**: Việt → Anh, Nhật → Việt, Anh → Nhật, `zh-CN` → `zh-Hans`, `pt-br` → `pt-BR`; mã sai; chống trùng `seq`; đọc lịch sử Anh–Việt V12; migration bổ sung trên DB V12; khóa thống kê mới.

### 11.3 Phần cần chạy thử thật

Các phần sau **chưa được xác minh với API thật** vì môi trường build không có API key, micro thật hay Telegram:

1. **API key thật + model preview**: setup thật, chất lượng giọng dịch, độ trễ thực tế.
2. **Hành vi thật của `echoTargetLanguage=false`**: phiên đích có im lặng hoàn toàn với câu đã đúng ngôn ngữ đích hay không. Hành vi này quyết định chất lượng chế độ Tự động; cần thử Việt ⇄ Anh và Việt ⇄ Nhật.
3. Model có gửi `turnComplete` hay không. Nếu không, đoạn vẫn đóng sau 1,6 giây không có dữ liệu.
4. `outputTranscription` có đầy đủ hay không. Nếu thiếu, đoạn vẫn phát âm thanh nhưng không có chữ dịch để lưu lịch sử.
5. Thời hạn phiên thực tế và việc gửi `goAway` (tài liệu chưa nêu). Có thể thử `LIVE_INTERPRETER_ROTATE_SEC` nếu thấy phiên bị cắt.
6. `audioStreamEnd` với model này (đang tắt mặc định).
7. Số phiên Live đồng thời cho phép trên project (chế độ Tự động cần 2).
8. **Micro thật + loa/tai nghe thật**: chống vọng tiếng, tiếng ồn, hai người nói chồng nhau, ngôn ngữ ngoài cặp.
9. **Telegram WebApp qua HTTPS** trên Android và iOS: quyền micro, AudioWorklet trong WebView, mở khóa autoplay.
10. Chi phí: dựa trên usage và bảng giá Gemini thực tế. Chế độ Tự động gửi cùng một luồng âm thanh tới 2 phiên, nên lượng audio đầu vào được tính gấp đôi so với một chiều. Trang Thống kê hiển thị số giây âm thanh đã gửi cho từng phiên.

---

## 12. Thay đổi trong V13

**File mới**
- `webapp/live_interpreter.js` — engine LiveVoiceInterpreter.
- `tests/test_v13_live_interpreter.js`, `tests/test_v13_js_suite.py`, `tests/test_v13_translator_history.py`, `tests/test_v13_frontend_syntax.py`, `tests/test_v13_e2e_browser.py`.
- `HOTFIX15_V13_LIVE_SPEECH_TRANSLATOR.md` (tài liệu duy nhất).

**File sửa**
- `webapp/translator.html` — giao diện phiên dịch giọng nói mới.
- `system/config.py` — danh sách ngôn ngữ Live Translate, model, ngôn ngữ/chế độ mặc định, tham số `LIVE_INTERPRETER_*`.
- `system/live_webapp.py` — route `/webapp/live-interpreter.js`, khối `interpreter` trong config API, lưu `language_pair`/`engine`.
- `system/translator_history.py` — chuẩn hóa BCP-47, cột bổ sung `language_pair`/`engine`, khóa thống kê mới.
- `system/menu.py`, `commands/home.py` — nội dung nút và lời giới thiệu phiên dịch.
- `kiem_tra_that.py` — trỏ hướng dẫn khôi phục tới tài liệu này.
- `.env.example` — khối V13, bỏ biến không dùng `LIVE_TRANSLATION_TARGET`, bỏ chú thích.
- Toàn bộ `.py`, `.js`, `.html` — đã xóa comment/docstring (không đổi logic, đã đối chiếu AST/token).

**File xóa**
- Các tài liệu cũ `CAP_NHAT_V9..V12.md`, `HOTFIX*_V12_*.md` (đã gộp vào tài liệu này).

**Không thay đổi**: VIP, PayOS, VietQR, webhook, thanh toán tích lũy, cấp/gia hạn VIP, khôi phục bài học HOTFIX14, bộ tạo bài học, giáo viên AI Live, bộ nhớ học viên, từ vựng, bài tập/kiểm tra, quota, lệnh Telegram, schema DB hiện có (chỉ thêm cột bổ sung cho lịch sử phiên dịch).

---

## 13. Ghi chú vận hành

- Test `tests/test_vietqr_bank_details.py` import `commands.vip`, có thể ghi vào `data/englishbot.db` của thư mục đang chạy. Nên chạy pytest trên một bản sao dự án, không chạy trên thư mục production.
- Trang phiên dịch không gọi Flash-Lite hay TTS. Mọi chi phí của trang đến từ phiên Live Translate.
- Muốn tắt toàn bộ phiên dịch: đặt `LIVE_TRANSLATION_ENABLED=false`.
