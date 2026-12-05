# IMPLEMENTATION_REPORT_SINGLE_AUDIO.md
Nâng cấp AI Lesson: một file audio duy nhất + timeline đồng bộ bằng Gemini 3.5 Transcribe
Ngày: 2026-12-05 · Người yêu cầu: Chung

## 1. Tình trạng

**Hoàn thành một phần.**

- Đã làm xong trong phạm vi các file được cung cấp, kèm kiểm thử tự động: 36 test lõi JS, 9 test server, 24 test trên Chrome headless, tất cả đều đạt.
- **Chưa xác minh** với Gemini thật (TTS đọc xen Việt–Anh, `gemini-3.5-transcribe`, CORS của Files API) và chưa thử trên Android WebView/Capacitor. Trong môi trường làm việc không có API key, không có repository đầy đủ và không có thiết bị Android.
- Repository đầy đủ không có sẵn. Chỉ có 13 file được upload, nên phần tạo `audio_main_path` cho bài kho phía server (`lesson_factory.py` / `learner.py` / `tts.py` / `lesson_audio.py`) **chưa được làm**. Xem mục 7.

## 2. Thay đổi chính

### Luồng mới khi tạo một bài học (`finishLesson` → `makeLessonAudio`)

1. `buildLessonAudioScript(lesson)` dựng script v3 theo đúng thứ tự:
   - `guide_intro` (`introduction_vi`)
   - `guide_hook`
   - `guide_step` × N
   - `guide_coach`
   - `guide_challenge`
   - với mỗi cảnh: `dialogue_context` (`context_vi`, nếu không có thì `context_en`), rồi `dialogue_line` × số câu
2. Script **không đọc** nhãn kỹ thuật, ID hay tên người nói. Mỗi segment có: `id`, `type`, `language`, `sequence`, `section_id`, `speaker`, `situation_index`, `line_index`, `source_path`.
3. Nguồn hội thoại chuẩn:
   - Dùng `situations[].dialogue[]` nếu có ít nhất một câu, nếu không thì dùng `dialogue[]` gốc. Không bao giờ đọc cả hai.
   - Lý do: `vip_lesson.py` tự flatten `situations` vào `dialogue[]`, nên đọc cả hai sẽ bị trùng câu.
   - `LessonView` dùng chung hàm `lessonDialogueScenes()`, nên ID trên giao diện khớp với timeline.
4. `preflightSingleTts()` kiểm tra trước khi gửi:
   - Mặc định tối đa 9000 ký tự và khoảng 25 phút ước tính.
   - Nếu vượt ngưỡng: dừng, báo lỗi, **0 request**, không tự chia nhỏ.
5. `createGemini().synthesizeOnce()` chọn 1 cặp (model, key) **trước khi gửi**, rồi gửi **đúng 1 HTTP POST** chứa toàn bộ script:
   - Không chunk, không `joinAudio`, không xoay key/model, không thử payload shape khác, không retry.
   - Không gửi `languageCode`: model TTS tự nhận diện ngôn ngữ từng đoạn.
   - Lỗi HTTP → `ttsStatus=failed`. Timeout hoặc mất mạng → `ttsStatus=unknown`, và không gửi lại.
   - PCM trả về được đóng gói thành WAV tại chỗ, không gọi thêm TTS.
6. Lưu **một** `audioBlob` cùng metadata vào IndexedDB, theo record `jobId`.
7. `transcribeLessonAudio()` gọi `gemini-3.5-transcribe`:
   - Files API (resumable upload) → `POST v1beta/interactions`.
   - Cấu hình `mode: {type:'verbatim', timestamp_granularities:['word']}`.
   - Không ép `language_codes`: tài liệu Google ghi rằng để trống thì model tự nhận diện và hỗ trợ code-switching.
   - Đọc `steps[].content[].annotations[type=word_info]`, với `start_offset`/`end_offset` dạng `"0.100s"`.
   - Request này là Transcribe, không phải TTS.
8. `alignLessonTimeline()` dùng global alignment (Needleman–Wunsch) giữa token của script và từ trong transcript:
   - Chuẩn hóa: chữ thường, bỏ dấu câu, contraction (I'm → i am…), số 0–20, so khớp cả khi transcript bỏ dấu tiếng Việt, fuzzy theo edit distance.
   - Mỗi segment nhận `start_ms`/`end_ms`, `timing_status` (`matched` / `low_confidence` / `unmatched`) và `alignment_confidence`. Đây là điểm do thuật toán nội bộ tính, **không phải** confidence do Gemini trả về.
   - Đệm 120 ms ở đầu và 180 ms ở cuối, không lấn sang đoạn liền kề.
   - Luôn bảo đảm `0 ≤ start < end ≤ duration` và đúng thứ tự. Đoạn không khớp được thì để `null`, không bịa thời gian.
9. Timeline được lưu theo `jobId`. Nếu Transcribe lỗi: vẫn giữ audio, ghi `transcribeStatus=failed`, và hiện nút **“Căn lại thời gian”** (`retimeLessonAudio`, **0 request TTS**).

### Phát audio (`lesson_view.js`)

- Mỗi bài mới có **một** `<audio id="lvAudioLesson" preload="metadata">` với các nút:
  - “Phát toàn bài”
  - “Căn lại thời gian”
  - “Tạo lại audio”: phải bấm 2 lần, lần 1 hiện cảnh báo *“dùng thêm 1 lượt TTS”*.
- Bong bóng hội thoại dùng `data-audio-segment-id` (không còn `data-say`). Các đoạn hướng dẫn và lời dẫn cảnh có nút 🔊 riêng.
- `playSegment(id)`:
  - Gọi `play()` ngay trong thao tác chạm, theo yêu cầu của Android WebView.
  - Nếu chưa có metadata thì phát im lặng tới khi tua xong.
  - Tự dừng nhờ kết hợp `requestAnimationFrame` và `timeupdate`, không dùng `setTimeout(duration)`.
  - Bấm câu khác thì chuyển ngay. Bấm lại câu đang phát thì dừng. Người dùng tự tua thì bỏ giới hạn đoạn.
  - Nghe xong (hoặc nghe được ≥ 60%) thì đánh dấu “đã nghe”.
  - Đoạn chưa đồng bộ: nút mờ, nhãn “chưa đồng bộ”, bấm vào chỉ hiện thông báo, không phát sai.
- Khi phát toàn bài, đoạn đang được đọc được tô sáng.
- Từ vựng, ví dụ, câu luyện phát âm vẫn dùng `sayBtn()`/giọng thiết bị như cũ, vì không nằm trong audio script.

### Sửa thêm một lỗi có sẵn (liên quan trực tiếp)

- `LessonView.render()` gắn lại listener click mỗi lần mở bài khác trên cùng container, nên sau lần mở thứ hai mỗi cú bấm chạy nhiều lần (ví dụ: mở/đóng phần học bị đảo).
- Với nút “Tạo lại audio”, lỗi này làm bước xác nhận bị bỏ qua. Vì vậy đã sửa thành **chỉ gắn listener một lần**, và có test hồi quy.

## 3. Danh sách file

| File | Loại | Mục đích |
|---|---|---|
| `bot/webapp/vip_lesson_core.js` | sửa | `synthesizeOnce`, builder script, preflight, Transcribe, alignment, `makeLessonAudio`/`syncLessonAudio`/`retimeLessonAudio`; thêm bước `sync`; `finishLesson` dùng luồng mới. Giữ `synthesize`/`splitForTts`/`joinAudio`/`makeAudio` cho tương thích. |
| `bot/webapp/lesson_view.js` | sửa | Một player chung, `setLessonAudio`/`playSegment`/`stopAudio`/`playAll`, nút đoạn, bubble `data-audio-segment-id`, sửa lỗi gắn listener nhiều lần; `setAudio` (legacy) vẫn còn. |
| `bot/webapp/lesson_view.css` | sửa | Style cho player, nút đoạn, trạng thái đang phát/đang đọc/chưa đồng bộ, toast. |
| `bot/webapp/taobai.html` | sửa | IndexedDB v3, `saveLessonAudio`/`saveLessonAudioMeta` (đọc-sửa-ghi trong 1 transaction), mở bài theo thứ tự ưu tiên audioBlob → viBlob/enBlob → chưa có; retry TTS/retry Transcribe; tiến trình 9 bước. |
| `bot/webapp/hoc_homnay.html` | sửa | Như trên, cộng thêm kho bài: ưu tiên `audio_main_url` + `audio_timeline`, nếu không có thì dùng `audio_vi_url`/`audio_en_url` như cũ. |
| `bot/system/live_webapp.py` | sửa | Asset `audio_main` (`audio_main_path`, giới hạn trong `DATA_DIR` như cơ chế cũ). Detail trả `audio_main_url`, `audio_timeline`, `audio_duration_ms`, `audio_timeline_version`. Bài chỉ có ảnh + audio chung cũng được coi là đủ asset. URL cũ giữ nguyên. |
| `tools/test_single_audio.js` | mới | 36 test lõi (Node, không cần npm). |
| `tools/test_live_webapp_audio.py` | mới | 9 test route kho bài (giả lập aiohttp/system.*). |
| `tools/browser_test_single_audio.js` | mới | 24 test Chrome headless (cần Playwright cài ngoài dự án; không thêm dependency vào `package.json`). |
| `README.md`, `context/APP_CODE_MAP.md`, `context/AI_CONTEXT_CORE.md` | sửa | Tài liệu kiến trúc audio mới, schema IndexedDB v3, quy tắc 1 request TTS, bản đồ test. |

Không sửa: `vip_lesson.py`, vì `repair_and_validate` đã flatten `situations[].dialogue` vào `dialogue[]` trước `attach_audio_script`, nên không bị sót câu lồng. Cũng không sửa `live_audio.py`, `package.json`, `package-lock.json`, `capacitor.config.json`.

## 4. Bảo toàn dữ liệu

- **IndexedDB** `english_coach_vip_audio`: version 2 → 3.
  - `onupgradeneeded` chỉ tạo store còn thiếu. Không xóa store `audio`/`lessons`, không động vào record cũ, chạy lại bao nhiêu lần cũng an toàn.
  - Không còn reject ngay khi `onblocked`: chờ tối đa 8 giây.
  - Thêm `onversionchange` để đóng kết nối.
- **Field mới** nằm trong cùng record `jobId`: `audioBlob`, `audioMime`, `audioDurationMs`, `audioBytes`, `audioTimeline`, `audioTimelineVersion`, `audioScript`, `audioScriptVersion`, `ttsStatus`, `ttsError`, `ttsModel`, `ttsVoice`, `ttsHttpRequestCount`, `transcribeStatus`, `alignmentStatus`, `audioCreatedAt`.
- **Field cũ** `viBlob`/`enBlob` không bị xóa và không bị ghép lại. Test đã xác nhận chúng còn nguyên sau khi nâng version, khi lưu audio mới, và sau khi reload trang.
- **Nguồn chuẩn của timeline** là record IndexedDB theo `jobId`. Không ghi vào lesson JSON, nên không có nguy cơ ghi đè lesson.
- **Bài cũ** chỉ có viBlob/enBlob: vẫn hiện hai slot cũ, bấm câu thoại vẫn đọc bằng giọng thiết bị như trước. Bài cũ chưa có audio: hiện player chung kèm nút tạo lại, bấm câu vẫn dùng giọng thiết bị như trước. Bài mới bị lỗi TTS: **không** dùng giọng thiết bị.
- **Kho bài server:** không đổi schema DB, chỉ đọc thêm khóa nếu có. Bài cũ trả đúng hai URL cũ như trước.
- **Backup nguyên trạng:** `English_AI_Tutor_BACKUP_before_single_audio_20261205_114956.zip`.
- **Rollback:** giải nén backup đè lên các file tương ứng, hoặc `patch -R -p1 < single_audio.patch`. **Lưu ý khi rollback:** code cũ mở DB ở version 2 sẽ gặp `VersionError` trên máy đã lên v3. Khi rollback, hãy đổi số `2` thành `3` trong `openDb()` của bản cũ. Cách này an toàn vì v3 không đổi cấu trúc store, và dữ liệu cũ vẫn còn nguyên.

## 5. Kết quả kiểm thử

| Lệnh | Kết quả |
|---|---|
| `node tools/test_single_audio.js` | **36 passed, 0 failed** |
| `python3 -I tools/test_live_webapp_audio.py` | **9 passed, 0 failed** |
| `node tools/browser_test_single_audio.js` (Chrome headless thật, API Gemini giả lập) | **24 passed, 0 failed** |
| `node --check` toàn bộ JS + script inline trong 2 HTML | OK |
| `python3 -m py_compile` các file Python | OK |
| ESLint (`no-undef`, `no-redeclare`…) | 0 lỗi (chỉ còn cảnh báo biến `catch (e)` không dùng, có từ trước) |

**Các trường hợp đã bao phủ:**

- Script:
  - bài có guide + nhiều cảnh + nhiều người nói
  - bài chỉ có `dialogue[]`
  - `situations` rỗng
  - guide thiếu field
  - bài chỉ có guide
  - ID ổn định giữa các lần build
- TTS:
  - thành công
  - script > 2800 ký tự vẫn chỉ 1 request
  - quá dài → 0 request
  - HTTP 400/429/500/503, timeout, mất mạng → đúng 1 request, không retry, phân biệt `failed`/`unknown`
- Transcribe:
  - body đúng model/VERBATIM/word
  - offset `"0.100s"`
  - Files API bị chặn
  - trả rỗng
  - lỗi 500
- Alignment:
  - khớp chính xác
  - dấu câu, contractions, số
  - thiếu từ hoặc nhận sai từ
  - đoạn bị bỏ hẳn
  - từ lặp hoặc filler
  - Việt–Anh với transcript mất dấu
  - timestamp rỗng
  - duration ngắn hơn timestamp
  - duration = 0
- Retry Transcribe: 0 request TTS.
- Retry TTS:
  - lần bấm 1 chỉ cảnh báo, 0 request
  - lần bấm 2 tạo đúng 1 request
- Trình duyệt:
  - bấm câu thoại thì tua đúng `start_ms` và dừng tại `end_ms` (sai số đo được khoảng 10 ms)
  - không gọi `speechSynthesis`, không đổi `src`
  - chuyển câu khi đang phát
  - đoạn chưa đồng bộ
  - nút đoạn hướng dẫn
  - phát toàn bài, pause/resume
  - nâng IndexedDB v2→v3
  - bài cũ hai file
  - kho bài cũ và mới
  - mở nhiều bài liên tiếp
  - reload
  - không có lỗi JS trên cả hai trang

**Chưa chạy được ở đây:**

- `tools/e2e.py`, `e2e_lesson.py`, `tools/build.py`: không có trong bộ file.
- Build APK.
- Kiểm thử trên Android WebView/Capacitor.
- Gọi Gemini thật.

## 6. Kiểm chứng quota

- Fetch giả lập đếm theo URL, chỉ tính request có `responseModalities` (TTS):
  - Một lần `makeLessonAudio` thành công: **`tts=1`**, Files upload start = 1, Transcribe `interactions` = 1.
  - `finishLesson` (toàn bộ quy trình sau khi có bài): **1 TTS POST**.
  - Retry Transcribe (`retimeLessonAudio`): **0 TTS**, 1 interactions.
  - Mọi lỗi TTS: đúng 1 request, không có request thứ hai.
- Trên Chrome, bấm “Tạo lại audio” rồi xác nhận: **1 POST TTS**, 1 Transcribe. Sau đó phát từng câu vẫn 1 TTS.
- Log thật khi chạy, đã redact key, không có key trong log:
  - `[audio] job=… tts_http_request_count=1 tts_status=ok model=… voice=… mime=audio/wav bytes=… duration_ms=…`
  - `[audio] job=… transcribe_model=gemini-3.5-transcribe … upload_http=2 transcribe_http=1 tts_http_request_count_in_sync=0 matched=9/9`
- Đếm số lượng:
  - Bộ đếm theo phiên: `geminiState.ttsHttpCount[jobId]`.
  - Bộ đếm lưu bền: `ttsHttpRequestCount` trong record IndexedDB.
- Transcribe được tính riêng, gồm 2 HTTP upload + 1 HTTP interactions (+ poll nếu Google trả `in_progress`) + 1 DELETE file. Không request nào trong số này là TTS.

## 7. Giới hạn còn lại (chưa xác minh được)

1. **TTS Việt–Anh trong một request:** chưa nghe thử. Code gửi một voice, không có `languageCode`, và dựa vào khả năng tự nhận diện ngôn ngữ mà tài liệu Gemini TTS mô tả. Có thể tiếng Anh bị đọc giọng Việt hoặc ngược lại. Cần nghe 1–2 bài mẫu. Nếu không đạt, phương án vẫn giữ 1 request là `multiSpeakerVoiceConfig` (tối đa 2 speaker: “Teacher” cho tiếng Việt, “Dialogue” cho tiếng Anh). Phương án này chưa làm vì cần thử thực tế.
2. **Payload shape TTS:** trước đây code tự thử 3 shape khi gặp HTTP 400. Giờ chỉ gửi shape mặc định theo model (hoặc shape đã thành công trước đó trong phiên). Nếu model hiện tại cần shape khác thì sẽ báo lỗi 400 thay vì tự thử tiếp. Đây là chủ đích để giữ đúng quy tắc 1 request.
3. **Độ dài output TTS:** tài liệu không nêu giới hạn thời lượng output. Nếu Gemini cắt audio giữa chừng, các đoạn cuối sẽ thành `unmatched` (không phát sai) và metadata ghi `ttsWarning=audio_shorter_than_expected`.
4. **`gemini-3.5-transcribe` từ trình duyệt:**
   - Endpoint, body và response format lấy theo tài liệu ai.google.dev ngày 2026-12-05.
   - Chưa xác minh: key của người dùng có quyền gọi model này không; Files API có trả header `x-goog-upload-url` qua CORS trong WebView không; `src/inpage.js` có giữ nguyên header và body Blob không.
   - Nếu bị chặn: audio vẫn dùng được, timeline báo lỗi `upload_blocked`, có nút căn lại.
   - Giới hạn word timestamps là 30 phút. Code chặn ở 30 phút; preflight TTS chặn ở khoảng 25 phút ước tính.
5. **Độ chính xác alignment:** mới chỉ thử trên timestamp giả lập. Ngưỡng hiện tại: `matched` khi ≥ 50% token khớp, `low_confidence` khi 25–50% (không cho phát). Cần chỉnh sau khi thử với audio thật.
6. **Android WebView/Capacitor:** chưa thử. Code gọi `play()` ngay trong thao tác chạm và xử lý lỗi `play()`. Cần thử seek trên WAV lớn ở máy thật.
7. **Kho bài server:**
   - `live_webapp.py` đã đọc và phục vụ được `audio_main_path` + `audio_timeline`.
   - Nhưng **nơi tạo asset bài kho** (`lesson_factory.py`, `learner.py`, `tts.py`, `lesson_audio.py`) không có trong bộ file, nên bài kho mới vẫn được tạo theo kiểu hai file cũ cho tới khi sửa các file đó.
   - `AUDIO_SCRIPT_VERSION` trong `lesson_audio.py` chưa được tăng.
   - Không tự tạo `lesson_audio.py` thay thế, vì app có thể dùng nhầm.
8. **`tools/build.py`:** README nói `HTML_PATCHES` vá `hoc_homnay.html`. Dòng `makeGemini(...)` không bị sửa, nhưng cần chạy `python3 tools/build.py bot` để xác nhận patch vẫn khớp.
9. **Đường dẫn file** (`bot/webapp/`, `bot/system/`) lấy theo `context/APP_CODE_MAP.md`, chưa đối chiếu với repository thật.

## 8. Tệp bàn giao

- `English_AI_Tutor_BACKUP_before_single_audio_20261205_114956.zip`: backup nguyên trạng các file được cung cấp.
- `English_AI_Tutor_single_audio_updated_20261205_114956.zip`: các file đã cập nhật, kèm `context/`, `CLAUDE.md`, `tools/` test và báo cáo này. **Đây không phải toàn bộ project**, vì repository đầy đủ không được cung cấp. Hãy chép đè vào repo thật.
- `single_audio.patch`: unified diff, áp bằng `patch -p1` ở thư mục gốc repo.
- `IMPLEMENTATION_REPORT_SINGLE_AUDIO.md`: báo cáo này.

## 9. Cách cập nhật app

1. Sao lưu repo hoặc tạo branch mới.
2. Giải nén ZIP cập nhật đè lên gốc repo, hoặc chạy `patch -p1 < single_audio.patch`.
3. Chạy test:
   - `node tools/test_single_audio.js`
   - `python3 tools/test_live_webapp_audio.py`
   - Tùy chọn: `node tools/browser_test_single_audio.js`
4. `python3 tools/build.py bot`: build lại `www/` và `bot.zip`. Không sửa `www/` trực tiếp.
5. Chạy `python3 tools/e2e.py` và `python3 tools/e2e_lesson.py` để kiểm thử hồi quy.
6. Build APK qua GitHub Actions (**Build Android APK**) như README.
7. Trên máy thật, tạo 1 bài mới và kiểm tra:
   - log `tts_http_request_count=1`
   - nghe giọng Việt–Anh
   - bấm 5 câu thoại
   - mở lại app
   - mở một bài cũ
