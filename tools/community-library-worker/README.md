# Thư viện bài học cộng đồng (Cloudflare Worker + R2 + D1)

Máy chủ dùng chung để người học đóng góp nội dung học do AI tạo (bài học, luyện nghe/nói/viết, ngữ pháp, quiz, hội thoại, IELTS/SAT, nghĩa 6000 từ) và người khác tải về dùng lại thay vì tạo lại bằng AI. App không bắt buộc có máy chủ này: build không đặt `COMMUNITY_LIBRARY_URL` thì tab **Cộng đồng** báo "chưa bật" và mọi bài chỉ lưu trên máy.

> Trạng thái: mã nguồn và test cục bộ (D1 = SQLite của Node, R2 giả lập trong bộ nhớ) đã đạt. **Chưa deploy lên Cloudflare thật**, chưa thử trên APK/máy thật. Các bước dưới đây do chủ tài khoản Cloudflare tự làm.

## Ba lớp dữ liệu

| Lớp | Nội dung | Khóa R2 | Bảng D1 |
|---|---|---|---|
| Global Master | Một bản gốc mỗi bài (nội dung tiếng Anh + phần giải thích theo ngôn ngữ người đóng góp) và ảnh dùng chung cho mọi ngôn ngữ | `global/masters/{id}/v{n}/content.json`, `global/assets/{id}/{slot}/{asset_id}.{webp,jpg,png}` | `master_lessons`, `master_assets`, `master_search` (FTS5) |
| Locale Localization | Phần giải thích viết lại tự nhiên theo `support_lang` (overlay các trường `*_vi`), không đụng nội dung tiếng Anh; nghĩa 6000 từ theo `support_lang` | `locales/{loc}/lessons/{id}/v{src}-t{tv}.json`, `locales/{loc}/vocab/{word}/v{ver}.json` | `localized_lessons`, `localized_vocab` |
| Locale Audio | Audio bài đọc từ bản đã bản địa hóa, dùng lại cho người cùng `support_lang` | `locales/{loc}/audio/{id}/{cache24}/lesson_audio.{ext}` + `timeline.json` | `localized_audio` (`cache_key` = master + support + learning + localization + script hash + voice profile + model TTS) |

Phân vùng theo **ngôn ngữ giải thích** (`support_lang`), không theo ngôn ngữ giao diện. Danh sách locale lấy từ `bot/i18n/registry.json` (40 locale) qua `gen_locales.mjs` → `src/locales.js`; đổi registry thì chạy `node tools/community-library-worker/gen_locales.mjs` (test báo lệch).

## Hạn mức và ngân sách

- Ngân sách thư viện = `MIN(R2_LIBRARY_BUDGET_BYTES, FREE_PLAN_R2_BYTES − OTHER_R2_USAGE_BYTES − SAFETY_RESERVE_BYTES)` = `MIN(8 GB, 10 GB − R2 dùng cho việc khác − 2 GB)`. Gói miễn phí R2 tính **theo tài khoản**, không phải theo bucket: nếu tài khoản còn bucket khác, đặt `OTHER_R2_USAGE_BYTES` (biến hoặc `POST /v1/admin/settings`).
- Nhóm mềm: master JSON 0,8 GB · ảnh 1,8 GB · bản địa hóa 0,8 GB · audio 4,1 GB · dự phòng 0,5 GB (nhóm đầy thì dùng dự phòng). Mỗi locale: bản địa hóa 60 MB + quỹ chung 200 MB, audio 400 MB + quỹ chung 600 MB; nghĩa từ vựng ≤ 6.000 mục mỗi `support_lang`.
- Số bài tối đa theo CEFR (tổng 42.750): bảng trong `src/config.js` (IELTS/SAT chỉ B1–C2). Đổi bằng `CEFR_QUOTAS_JSON`.
- Đặt chỗ nguyên tử trong D1 (`reserved → uploading → uploaded → published`), trigger `library_quota_guard` chặn vượt hạn mức kể cả khi nhiều máy gửi cùng lúc. Lỗi trả mã ổn định: `quota_full`, `category_quota_full`, `level_quota_full`, `locale_quota_full`, `audio_quota_full`, `image_quota_full`, `duplicate`, `already_filled`, `slot_busy`, `invalid_content`, `invalid_locale`, `too_large`, `rate_limited`, `daily_limit`, `paused`, `upload_failed`, `not_found`, `forbidden`.
- D1: dừng ghi khi cơ sở dữ liệu vượt 350 MB (`D1_BUDGET_BYTES`) hoặc quá 80.000 lượt ghi/ngày (`D1_DAILY_WRITE_BUDGET`, gói miễn phí 100.000).
- Chống lạm dụng: mã cài đặt ngẫu nhiên (`x-install-id`, lưu dạng SHA-256 có muối `INSTALL_SALT`), giới hạn 40 lượt ghi/giờ/máy, 200/ngày/máy, 120/giờ/IP; idempotency key; ≥ 5 báo cáo thì tự ẩn.

## Cài đặt trên Cloudflare (chủ tài khoản tự làm)

Cần Node.js và tài khoản Cloudflare.

```bash
cd tools/community-library-worker
npx wrangler login
npx wrangler r2 bucket create eat-community-library
npx wrangler d1 create eat-community-library            # chép database_id in ra vào wrangler.toml (thay DIEN_DATABASE_ID_SAU_KHI_TAO)
npx wrangler d1 migrations apply eat-community-library --remote
npx wrangler secret put INSTALL_SALT                    # chuỗi ngẫu nhiên ≥ 32 ký tự
npx wrangler secret put ADMIN_TOKEN                     # chuỗi ngẫu nhiên ≥ 32 ký tự, chỉ dùng cho /v1/admin/*
npx wrangler deploy                                     # in ra https://eat-community-library.<tên>.workers.dev
```

Kiểm tra: `https://eat-community-library.<tên>.workers.dev/health` trả `{"ok":true,"db":true,"bucket":true,"salt":true,"admin":true}`.

Tùy chọn – tự đo dung lượng R2 của cả tài khoản (cron 6 giờ/lần ghi vào `OTHER_R2_USAGE_BYTES`): tạo API token chỉ có quyền **Account Analytics: Read**, rồi `npx wrangler secret put CF_ACCOUNT_ID` và `npx wrangler secret put CF_API_TOKEN`. Truy vấn GraphQL `r2StorageAdaptiveGroups` **CHƯA XÁC MINH** với API thật; không đặt hai secret này thì Worker chỉ dùng số tự đếm + giá trị đặt tay.

Secret chỉ nằm trên Cloudflare. Không ghi chúng vào `wrangler.toml`, mã nguồn, APK, bản sao lưu hay file ZIP; `.dev.vars` (chạy thử cục bộ) đã nằm trong `.gitignore` của thư mục này.

## Nối với app

GitHub → **Settings → Secrets and variables → Actions → Variables**: thêm `COMMUNITY_LIBRARY_URL` = `https://eat-community-library.<tên>.workers.dev` (https, không có `/` cuối). `android.yml` truyền biến này cho `tools/build.py`, build ghi `community.url` vào `app.config.json`, thêm tên miền riêng (nếu có) vào CSP và thêm dòng "Thư viện bài học cộng đồng" vào chính sách quyền riêng tư trong app. App chỉ biết địa chỉ Worker, không có token nào.

Play Console → **An toàn dữ liệu**: khai báo dữ liệu được chia sẻ khi người dùng bật chia sẻ (nội dung học do AI tạo, mã cài đặt ngẫu nhiên đã băm), mục đích *Chức năng ứng dụng*, mã hóa khi truyền. Bản chính sách trên web (`docs/privacy-policy.md`, website) cần cập nhật cho khớp.

## Quản trị (chỉ phía máy chủ)

Mọi lệnh cần header `Authorization: Bearer <ADMIN_TOKEN>`; app không có token này.

| Lệnh | Dùng để |
|---|---|
| `GET /v1/admin/usage` | Dung lượng theo nhóm/locale, số bài, số đặt chỗ đang mở, báo cáo mở, cảnh báo ≥ 85 % |
| `GET /v1/admin/reports?status=open` | Danh sách báo cáo |
| `POST /v1/admin/moderate` `{target_type, target_id, action}` | `hide` / `restore` / `remove` (master, localization, asset); `remove` xóa object R2 và trả lại quota |
| `POST /v1/admin/settings` `{KEY: value}` | Đổi `OTHER_R2_USAGE_BYTES`, ngân sách, nhóm, `LOCALE_CAPS`, `CEFR_QUOTAS_JSON`, `PAUSED` (1 = tạm dừng nhận đóng góp) mà không cần deploy |
| `POST /v1/admin/reconcile` | Chạy đối soát ngay |

Cron 30 phút/lần: dọn đặt chỗ hết hạn (hoàn tất nếu object đã lên R2, ngược lại xóa object và trả quota), dọn idempotency/rate cũ, quét R2 từng trang để xóa object không còn được tham chiếu (cũ hơn 1 ngày), so số byte đo được với số đã đếm. Nên đối chiếu `GET /v1/admin/usage` với trang R2 trên dashboard Cloudflare định kỳ và đặt cảnh báo thanh toán (Billing → Notifications) để không vượt gói miễn phí.

## API cho app (tóm tắt)

`/v1/library/config`, `/quota`, `/report`, `/upload/{reservation}` (PUT, `…/cancel`), `/blob/{asset|audio|timeline}/{id}` (ETag), `/master/publish`, `/master/search`, `/master/{id}`, `…/manifest` (ETag), `…/assets`, `…/assets/reserve`, `…/assets/contribute`, `…/download`, `…/revise`, `/{locale}/quota`, `/{locale}/vocab`, `/{locale}/lessons/{id}`, `…/localization`, `…/audio`, `…/audio/reserve`, `…/audio/publish`. Ảnh: mỗi ô (`cover_image`, `main_illustration`, …) chỉ nhận một ảnh, ô đã có trả `already_filled`, không ghi đè; ảnh có EXIF/XMP bị từ chối (app xóa metadata trước khi gửi).

## Chạy thử cục bộ

```bash
node --no-warnings tools/test_community_worker.mjs     # Worker: master, bản địa hóa, ảnh, audio, từ vựng, quota, đồng thời, đối soát, kiểm duyệt
node --no-warnings tools/test_community_client.mjs     # src/community.js ↔ Worker
python3 tools/test_community_library.py               # phía Python trong app
INSTALL_SALT=x ADMIN_TOKEN=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx node --no-warnings tools/community-library-worker/dev_server.mjs 8788
```

`dev_server.mjs`/`dev_shims.mjs` dùng `node:sqlite` và R2 trong bộ nhớ, chỉ để thử; chúng không giả lập hết giới hạn thật của Cloudflare (CPU 10 ms, 50 subrequest, 50 truy vấn D1 mỗi lần gọi).
