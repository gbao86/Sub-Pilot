# Lịch sử cập nhật (Changelog)

Mọi thay đổi quan trọng của **Sub-Pilot** đều được ghi nhận đầy đủ tại đây.

## [0.0.3] - 2026-12-26

### Tính năng mới
- **Milestone 4: Hệ thống tự động đăng đa nền tảng & Hẹn giờ (`backend/services/publisher/`)**
  - Xây dựng kiến trúc adapter `BasePublisher`, `PublishContext`, `PublishResult` và `PublishError` hỗ trợ đính kèm ảnh chụp lỗi (`base.py`).
  - **Facebook Reels (`platforms/facebook_reels.py`):** Luồng Meta Graph API 3 bước (`start` → truyền presigned `file_url` từ B2 → `finish` & `PUBLISHED`).
  - **TikTok Chế độ 1 — Official API Drafts (`platforms/tiktok_api.py`):** Tích hợp `/v2/post/publish/inbox/video/init/` (`FILE_UPLOAD` & `PULL_FROM_URL`), luồng kết nối OAuth 1-click, tự động xoay vòng `refresh_token` lưu ngược vào Supabase và chuẩn hóa `.strip()` cho thông tin xác thực.
  - **TikTok Chế độ 2 — Playwright Studio Web (`platforms/tiktok_web.py`):** Chuẩn hóa Cookies JSON, hỗ trợ `proxy_url`, tự động upload kèm caption/hashtag và chụp ảnh PNG ngay khi gặp CAPTCHA hoặc yêu cầu đăng nhập.
  - **Thông báo Telegram Bot (`notifier.py`):** Gửi báo cáo khi đăng thành công (`PUBLISHED`), gửi sẵn caption 1 chạm copy cho TikTok Drafts (`DRAFTED`) và cảnh báo kèm ảnh chụp khi lỗi (`FAILED`).
  - **Bộ lập lịch On-Demand (`scheduler.py`):** Quét các bài `PENDING` đến giờ, tự thử lại tối đa 2 lần (cách nhau 10 phút), upload ảnh lỗi lên B2 và tự dọn media cũ hơn 48 giờ.
- **Tải video đa nền tảng (`ytdlp.py`)**
  - Bổ sung `YtDlpDownloader` hỗ trợ **YouTube / Shorts, Facebook, Instagram, X (Twitter), TikTok và Douyin** tự ghép video + audio HD MP4 qua FFmpeg.
  - Tự động nhận diện nền tảng (`detect_source_platform`) kèm bộ chọn **Nguồn video** (`Auto`, `Douyin`, `TikTok`, `YouTube`, `Facebook`, `Instagram`, `X`) trên màn hình Thêm nhanh.
- **Xác thực Đa người dùng & Cô lập Dữ liệu (`backend/core/auth.py`, `backend/api/routes/auth.py`, `frontend/src/app/login/page.tsx`)**
  - Bổ sung Đăng ký / Đăng nhập / Đăng xuất bằng mật khẩu băm `scrypt` + JWT HS256 (tận dụng `ENCRYPTION_KEY`, không cần thêm biến môi trường).
  - Thêm bảng `users` và cột `user_id` trên `channels`, `video_jobs`, `scheduled_posts` (`supabase/migrations/20261227_multi_user_auth.sql`); chặn `401` khi chưa đăng nhập và tách biệt 100% dữ liệu giữa các tài khoản (người đăng ký đầu tiên tự nhận quyền `admin` và kế thừa dữ liệu cũ).
  - Thêm `AuthGate` trên Frontend: người lạ truy cập link web chỉ thấy trang Đăng nhập, Hướng dẫn (`/guide`), Terms và Privacy.
- **Chống treo dịch AI trên Cloud & Retry thông minh (`translator.py`, `pipeline.py`, `jobs.py`)**
  - Cắt cứng thời gian chờ **`35s`/model** (dùng `ThreadPoolExecutor` cho Gemini để không bị dính `504` kéo dài chạm trần `600s` của Modal).
  - **Sticky Healthy Model/Provider:** Tự ghi nhớ model/API vừa phản hồi tốt để đưa lên đầu cho các lô tiếp theo, bỏ qua các model đang nghẽn.
  - **Adaptive Chunk Split (`100 → 50` câu):** Nếu 1 lô `100` câu lỗi `504`/`413`, tự động chẻ đôi thành `50 + 50` câu và giữ nguyên ngữ cảnh + mốc thời gian.
  - **Smart Retry Resume & Stale-Job Recovery:** Khi job đã tải xong video + tách thoại (`raw_segments_json`), bấm **Thử lại** sẽ nhảy thẳng vào bước dịch; tự chuyển các job kẹt quá `12 phút` sang `FAILED` (và bắt cả `BaseException` khi Modal ngắt ngang).
- **Hộp thoại xác nhận toàn cục & Khôi phục trang Pháp lý (`confirm-dialog.tsx`, `app-shell.tsx`, `terms/`, `privacy/`)**
  - Bổ sung `ConfirmDialog` tùy chỉnh (không dùng `window.confirm` mặc định của trình duyệt) cho mọi thao tác nghiêm trọng: Đăng xuất, Xóa video, Xóa lỗi / Xóa toàn bộ hàng đợi, Chạy lại job, Duyệt & Render, Xóa / chuyển chế độ lịch đăng, Xóa kênh, Thay đổi thứ tự / bật tắt nguồn tải và Cập nhật API URL.
  - Khôi phục liên kết **Terms of Service** & **Privacy Policy** ở cuối trang (cả sau đăng nhập và ngay dưới form Đăng nhập), đồng thời đồng bộ giao diện Studio tối giản cho `/terms` và `/privacy`.
- **Trang Phân tích dữ liệu Admin & Cá nhân (`/analytics` — `backend/api/routes/analytics.py`, `frontend/src/app/analytics/page.tsx`)**
  - Bổ sung `GET /api/analytics/me` (thống kê cá nhân tách biệt theo `user_id`) và `GET /api/analytics/admin` (giới hạn quyền `admin`, trả `403` cho user thường).
  - Giao diện theo phong cách Studio tối giản (biểu đồ cột SVG 14 ngày không thêm thư viện nặng): Admin có 5 mục phân tích chuyên sâu (**Tổng quan, Người dùng, Pipeline & Nguồn tải, Đăng bài & Kênh, Nhật ký lỗi**) kèm nút chuyển xem chế độ cá nhân; User thường xem báo cáo hoạt động riêng của mình.
- **Trang Hướng dẫn sử dụng cho người mới (`/guide` — `frontend/src/app/guide/page.tsx`)**
  - Xây dựng trang hướng dẫn 5 bước trực quan song ngữ **VI | EN** (Sáng/Tối), bao gồm hướng dẫn kết nối Zernio API, TikTok Mode 1/2, Facebook Reels, Review Studio và FAQ.
- **Nâng cấp trải nghiệm Hàng đợi, Kênh, Pháp lý & Tối ưu Cloud Free-Tier**
  - Thêm nút xóa từng job, **Xoá lỗi** và **Xoá tất cả** tự động dọn sạch file media trên Backblaze B2 và Supabase.
  - Thêm nút **Tải video thành phẩm (MP4)** trong Review Studio với quy tắc đặt tên file chống trùng (`<slug>_<lang>_<short_id>_<raw|final>.mp4`).
  - Nâng cấp form **Cài đặt → Kênh đăng** tách biệt rõ cho Facebook Reels, TikTok Mode 1 (OAuth 1-click) và TikTok Mode 2 (Cookies JSON + Proxy).
  - Bổ sung trang pháp lý `/terms`, `/privacy` và tệp xác minh tên miền phục vụ duyệt TikTok App Production.
  - Tối ưu `modal_app.py` cho gói Free Tier (`0.25 CPU / 512MB` cho FastAPI + chỉ bật Worker nặng khi `cron-job.org` gọi `POST /api/schedule/run-now` có bài đến giờ) và trang trạng thái API chế độ Sáng tại `GET /`.
- **Quản lý `.env` mã hóa**
  - Thêm lệnh `python -m backend.scripts.env_crypto show` (xem dạng ẩn khúc giữa an toàn) và `--key <TÊN> --reveal`.

### Cải tiến
- **Đồng bộ phụ đề theo từng từ & Tách khoảng lặng (`backend/services/processor/transcriber.py`)**
  - Bật `timestamp_granularities=["word", "segment"]` trên Groq Whisper cùng `align_segments_with_words()` giúp phụ đề bám sát thời điểm bắt đầu/kết thúc giọng nói, tự tách câu tại khoảng lặng (`>= 0.55s`) và lọc bỏ đoạn nhạc nền bị nhận diện nhầm.
- **Tự động chia lô phim dài & Đa tầng dự phòng AI (`backend/services/processor/translator.py`, `backend/core/config.py`)**
  - Tự động chia lô dịch `<= 100` câu/lần kèm 3 dòng ngữ cảnh nối tiếp giúp video ngắn chạy 1-shot còn phim dài 20–60 phút không gặp lỗi `504 DEADLINE_EXCEEDED` hay `413 Request too large`.
  - Bổ sung `OpenAICompatibleTranslator` hỗ trợ **OpenRouter (`OPENROUTER_API_KEY`)**, **GitHub Models (`GITHUB_MODELS_TOKEN`)** và **NVIDIA NIM (`NVIDIA_API_KEY`)** theo thứ tự ưu tiên: **Gemini → Groq LLM → OpenRouter → khác**.
  - Cập nhật chuỗi model Gemini thay `gemini-2.5-flash` (đã ngừng hỗ trợ) bằng `gemini-3.5-flash-lite` cùng timeout `75s`/lô.
- **Kiểm thử**
  - Bổ sung `backend/tests/test_milestone4.py`, `test_word_level_sync_and_silence_split` và `test_translator_auto_chunking_for_long_videos` — toàn bộ bộ test đạt **26/26 passed**.

## [0.0.2] - 2026-12-25

### Tính năng mới
- **Milestone 3: Giao diện Web Next.js 15 PWA (`frontend/`)**
  - Thiết kế tối ưu chế độ **Sáng (Light Mode)** mặc định kèm nút chuyển đổi Sáng/Tối (`Be Vietnam Pro` + `JetBrains Mono`).
  - Hỗ trợ song ngữ toàn ứng dụng **Tiếng Việt | English (`VI | EN`)** (`frontend/messages/vi.json`, `en.json`).
  - Cấu hình PWA `manifest.json` hỗ trợ Web Share Target, giao diện đáp ứng cho cả máy tính và điện thoại.
  - 4 màn hình kết nối API thật: **Thêm nhanh** (`/`), **Review Studio** (`/review`), **Lịch đăng** (`/schedule` kèm nút chuyển nhanh Mode 1 ↔ Mode 2 TikTok), và **Cài đặt** (`/settings`).
- **Công cụ chỉnh phụ đề chuyên sâu trong Review Studio**
  - Xem trước phụ đề chạy real-time đồng bộ với trình phát `<video>`, bấm vào câu thoại để tua nhanh, chuyển đổi xem bản Gốc / Thành phẩm.
  - Tự nhận diện & chọn tỷ lệ khung hình `Auto / 9:16 / 16:9`.
  - Kéo thả vị trí phụ đề (`X% / Y%`), co giãn khung box (`35%–96%`), thanh trượt cỡ chữ (`24px–96px`), giãn dòng, đệm khung và độ mờ hộp — đồng bộ 1:1 xuống FFmpeg `.ass` (`{\an5\pos(x,y)}`) và vùng làm mờ `boxblur`.
  - Tự động quét & phục vụ font `.ttf` trực tiếp (`backend/api/routes/fonts.py`) từ thư mục `presets/fonts/` (hỗ trợ đường dẫn di động `/usr/share/fonts/custom` trên Modal/Docker).
- **Mã hóa `.env` bằng AES-256-GCM**
  - Bổ sung cơ chế mã hóa/giải mã chuỗi `enc:v1:...` trong `backend/core/crypto.py`, tự động giải mã trong `Settings` và công cụ CLI `backend/scripts/env_crypto.py`.
- **Lưu trữ S3 đa nhà cung cấp**
  - Nâng cấp `backend/core/storage.py` hỗ trợ **Backblaze B2** (10GB miễn phí không cần thẻ), Cloudflare R2 hoặc MinIO qua `S3_ENDPOINT_URL`, kèm fallback lưu ổ cứng local (`/api/media/{path}`) khi phát triển.

### Sửa lỗi
- Nâng cấp `zsangtao.py` sang API JSON 2 bước (`check.php` → `tiktok.php` `D10`/`T10`) và giải mã link CDN trực tiếp; bổ sung kiểm tra `Content-Type` và hỗ trợ video ngang 16:9 trong `DownloaderManager`.
- Bổ sung cột `subtitle_style JSONB` vào `supabase/schema.sql` và các API cập nhật/duyệt job.

## [0.0.1] - 2026-12-25

### Tính năng mới
- **Cấu trúc dự án & Cấu hình nền tảng**
  - Khởi tạo cấu trúc `backend/`, `.env.example`, `.gitignore`, `pyproject.toml`, `README.md` và bộ font phụ đề tiếng Việt/Anh (`Be Vietnam Pro`, `Montserrat`).
- **Module 1: Tải video Douyin không logo (`backend/services/downloaders/`)**
  - Giao diện `BaseDownloader` và `DownloaderManager` tích hợp bộ lọc link rác tiếng Trung, cơ chế chuyển đổi dự phòng theo thứ tự ưu tiên và cổng kiểm tra độ phân giải `>=720p` bằng `ffprobe`.
  - Các provider ban đầu: `zsangtao` (chính), `tikwm` (dự phòng 1), `savetik` (dự phòng 2).
- **Module 2: Xử lý AI & Tự động ghép sub (`backend/services/processor/`)**
  - Tách âm thanh MP3 16kHz mono bằng FFmpeg (`audio.py`).
  - Nhận diện giọng nói bằng Groq Whisper (`transcriber.py`) hỗ trợ phát hiện `NO_SPEECH` và dự phòng nhiều model.
  - Dịch thuật & viết 3 caption 1-shot bằng Gemini Structured JSON (`translator.py`), chống trôi timestamp, hỗ trợ VI/EN, tối đa 5 model dự phòng mỗi key và fallback sang Groq LLM.
  - Sinh phụ đề `.ass` vùng an toàn 9:16 bằng `pysubs2` (`subtitle.py`) với 3 chế độ `box_overlay`, `blur`, `clean`.
  - Render FFmpeg chất lượng cao (`editor.py`: `-crf 18`, chuẩn màu BT.709, giữ nguyên FPS gốc, copy âm thanh AAC) và công cụ chạy thử CLI `backend/test_pipeline.py`.
- **Milestone 2: Cơ sở dữ liệu Cloud, Lưu trữ, FastAPI & Wrapper triển khai**
  - Lược đồ PostgreSQL trên Supabase (`supabase/schema.sql`), mã hóa AES-256-GCM (`core/crypto.py`), repository (`core/database.py`), helper lưu trữ (`core/storage.py`).
  - API FastAPI độc lập nền tảng (`jobs`, `channels`, `schedule`, `providers`) kèm bộ điều phối job tách rời.
  - Wrapper triển khai mỏng: `backend/entrypoints/modal_app.py`, `backend/entrypoints/docker_worker.py` và `backend/Dockerfile`.
- **Kiểm thử**
  - Bộ test tự động `backend/tests/test_milestone1.py` và `test_milestone2.py` (17 test đầu tiên pass).
