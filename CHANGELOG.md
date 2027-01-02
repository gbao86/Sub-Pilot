# Lịch sử cập nhật (Changelog)

Mọi thay đổi quan trọng của **Sub-Pilot** đều được ghi nhận đầy đủ tại đây.

## [0.0.8] - 2027-01-02

### Tính năng mới
- **Xuất/Nhập file `.SRT` & `.TXT`, xóa hàng loạt và xóa hết phụ đề trong Review Studio (`subtitle-io.ts`, `review/page.tsx`):**
  - Xuất phụ đề chuẩn `.SRT` hoặc văn bản thuần `.TXT` (kèm UTF-8 BOM mở chuẩn dấu tiếng Việt trên Windows).
  - Nhập file `.SRT` / `.VTT` / `.TXT` vào video: tự nhận diện mốc thời gian, tự giữ nguyên mốc cũ khi số dòng `.TXT` khớp phụ đề hiện tại hoặc tự chia mốc theo độ dài ký tự.
  - Bổ sung chế độ **`Chọn xóa`** (tick chọn từng câu / chọn tất cả / xóa đã chọn) và nút **`Xóa hết`** có hộp xác nhận & hoàn tác bằng `Ctrl+Z`.
- **Tích hợp VieNeu-TTS Studio (chạy CPU trên GitHub Actions 16 GB RAM), nghe thử trước khi render & bộ chỉnh âm thanh chuyên nghiệp (`tts.py`, `editor.py`, `pipeline.py`, `jobs.py`, `worker.yml`, `review-voiceover-controls.tsx`, `review/page.tsx`):**
  - Bổ sung động cơ giọng đọc **VieNeu-TTS (6 giọng Bắc/Nam tự nhiên)** song song với **Edge Neural (24 giọng phản hồi tức thì)**, tự cache trọng số HuggingFace trên GitHub Actions và tự động dự phòng sang Edge-TTS nếu cần.
  - Thêm tác vụ `preview_voiceover` tạo sẵn bản âm thanh MP3 toàn video **trước khi render**, hỗ trợ **ghép thử đồng bộ với hình ảnh & EQ live qua Web Audio API** trên Review Studio; tự tái sử dụng file âm thanh đã tạo khi bấm Render để không phải tổng hợp lại.
  - Nâng cấp bảng chỉnh âm thanh phòng thu: 7 hiệu ứng màu giọng (`Tự nhiên`, `Phòng thu ấm`, `Thuyết minh phim`, `Trầm quyền lực`, `Vang điện ảnh`, `Điện thoại`, `Vui nhộn`), `Auto Ducking` thông minh (`sidechaincompress`), `Normalize`, `Denoise`, `Fade In/Out`, chỉnh âm lượng giọng `20%–200%` và dịch mốc đồng bộ `±1.0s`.
- **Khóa trang Phân tích cho gói dưới 1 tháng (`analytics.py`, `plans.ts`, `app-shell.tsx`, `analytics/page.tsx`):**
  - Chặn API `GET /api/analytics/me` trả HTTP `403` cho gói Ngày (`trial_1d`) và gói Tuần (`weekly_7d`); chỉ mở cho **Pro Tháng (`monthly_30d`)**, **Studio Quý (`studio_90d`)** và **Admin**.
  - Hiển thị biểu tượng khóa trên thanh menu cho tài khoản chưa đủ điều kiện và màn hình nâng cấp gọn gàng tích hợp thanh toán VietQR 1 chạm.
- **Thiết kế lại trang Cài đặt theo phân quyền Admin / User (`settings/page.tsx`):**
  - Tài khoản khách hàng chỉ thấy **2 tab**: `Kênh đăng` và `Tài khoản & Giao diện` (gói cước, hạn mức video, sáng/tối, ngôn ngữ, đổi mật khẩu); ẩn & chặn hoàn toàn quyền gọi API `Nguồn tải` và `Backend API URL`.
  - Tài khoản Admin mở đầy đủ **4 tab** (`Kênh đăng`, `Tài khoản & Giao diện`, `Nguồn tải`, `Kết nối & Hệ thống` kèm đo độ trễ ms).
- **Tùy chọn hiển thị vùng làm mờ chữ gốc (`Theo phụ đề` / `Xuyên suốt video` — `editor.py`, `pipeline.py`, `jobs.py`, `review/page.tsx`, `page.tsx`):**
  - Cho phép người dùng chọn làm mờ **chỉ khi có phụ đề xuất hiện** (`with_subtitle`, mặc định mới để không che video lúc trống chữ) hoặc **xuyên suốt toàn bộ video** (`always`), đồng bộ 1:1 giữa xem trước trên Review Studio và bản render FFmpeg (`overlay=...:enable='between(t,...)'`).
- **Bổ sung kiến trúc Render Free API + GitHub Actions Worker (0đ, 4 vCPU / 16 GB RAM, không cần thẻ — `requirements-api.txt`, `url_utils.py`, `github_actions.py`, `cli_worker.py`, `.github/workflows/worker.yml`):**
  - Tách phần nhẹ cho API (`backend/core/url_utils.py`, lazy import `execute_job_stage` trong `dispatcher.py`, `backend/requirements-api.txt`) để chạy mượt trên Render Free (512 MB RAM).
  - Thêm adapter điều phối `workflow_dispatch` (`backend/entrypoints/github_actions.py`) tự động kích hoạt khi có `GITHUB_ACTIONS_TOKEN` & `GITHUB_ACTIONS_REPO`, đồng thời giữ nguyên tương thích Modal/Docker.
  - Thêm CLI worker (`backend/entrypoints/cli_worker.py`) và workflow `.github/workflows/worker.yml` chạy FFmpeg (đủ 19 font VI/EN) + Playwright (chỉ cài khi chạy `scheduler`).

### Sửa lỗi
- **Sửa lỗi import khi tạo bản nghe thử giọng đọc & ẩn toàn bộ thông tin kỹ thuật hệ thống khỏi giao diện/thông báo lỗi (`pipeline.py`, `github_actions.py`, `review-voiceover-controls.tsx`, `review/page.tsx`, `page.tsx`, `guide/page.tsx`):**
  - Sửa lỗi gọi sai module trong tác vụ tạo bản nghe thử giọng đọc (`transform_segments_for_video_edits` từ `subtitle.py`).
  - Lọc sạch toàn bộ đường dẫn máy chủ, tên module nội bộ và tên hạ tầng khỏi mọi thông báo lỗi và nhãn hiển thị cho người dùng cuối.
- **Siết chặt bảo mật Backend (`auth.py`, `providers.py`, `payments.py`):**
  - Áp dụng nguyên tắc *fail-closed*: kiểm tra tường minh `alg == "HS256"` trong JWT header và đổi fallback `plan` rỗng trong `sanitize_user()` từ `"pro"` sang `"trial_1d"`.
  - Khóa `GET /api/providers` chỉ cho tài khoản **Admin** (`require_admin`), đồng bộ với `PATCH`/`PUT` và giao diện Cài đặt.
  - Khi khách còn hạn gói cao (vd. `monthly_30d`) mua thêm gói ngắn hơn (`weekly_7d`/`trial_1d`), hệ thống tự cộng thêm ngày và **giữ nguyên bậc gói cao hơn** (không bị hạ bậc mất quyền Phân tích).
- **Sửa nút `Kiểm tra kết nối` Backend API trong Cài đặt (`api.ts`):** Chuyển sang `GET /health` đơn giản không gửi kèm header gây CORS preflight, tự thử lại 1 lần khi Render vừa khởi động lại, thêm fallback `/api/auth/public-config` và hiển thị rõ độ trễ `ms` / mã lỗi HTTP.
- **Ẩn thông báo kỹ thuật Offline khỏi khách chưa đăng nhập & user thường (`app-shell.tsx`, `api.ts`, `providers.tsx`):**
  - Chỉ hiển thị thanh cảnh báo `Không kết nối được Backend API` và chấm trạng thái `Trực tuyến / Offline` ở sidebar cho tài khoản **Admin** đang đăng nhập.
  - Che toàn bộ lỗi hạ tầng thô (như `modal-http:` hoặc HTTP `502/503/504`) bằng thông báo lịch sự *"Hệ thống đang tạm bảo trì hoặc khởi động lại, vui lòng thử lại sau ít phút."*
  - Không tự xóa token đăng nhập khi server tạm gián đoạn/503 (chỉ đăng xuất khi backend thực sự trả `401`).

### Cải tiến
- **Tối ưu giao diện Mobile triệt để, hết đè chữ (`app-shell.tsx`, `zalo-float.tsx`, `globals.css`, `settings/page.tsx`, `analytics/page.tsx`, `schedule/page.tsx`, `review/page.tsx`, `landing-page.tsx`):**
  - Thay thanh menu đáy 6–7 cột bị đè chữ trên điện thoại bằng **5 cột thoáng (`Thêm`, `Review`, `Lịch`, `Cài đặt`, `Menu`)** kèm **ngăn kéo trượt (Slide-over Drawer)** hiển thị đầy đủ mọi mục, khóa Phân tích và bảng tài khoản/gia hạn.
  - Chuyển các thanh tab trên Cài đặt & Phân tích sang cuộn ngang 1 dòng mượt (`.no-scrollbar`), đồng bộ lưới KPI 2×2 viền `1px` đều 4 góc, xếp dọc icon+chữ trên 4 tab Review Studio khi màn hình hẹp, thu gọn nút Zalo thành icon tròn trên mobile và khóa tràn ngang (`overflow-x: clip`).
- **Điều chỉnh bảng giá mới dễ tiếp cận & tối ưu hạn mức video (`plans.ts`, `vietqr-modal.tsx`, `payments.py`, `admin.py`, `admin/page.tsx`):** `5.000đ/ngày (8 video)`, `15.000đ/7 ngày (25 video)`, `49.000đ/30 ngày (80 video)`, `119.000đ/90 ngày (600 video · 200/tháng)`.
- **Gỡ bỏ toàn bộ tên thương hiệu bên thứ ba (`CapCut`) khỏi giao diện & `README.md`**, thay bằng mô tả trung lập chuyên nghiệp.

## [0.0.7] - 2026-12-31

### Tính năng mới
- **Duyệt đơn hàng VietQR 1-chạm trong `/admin` & tự gửi tài khoản qua Gmail SMTP (giữ sẵn SePay Webhook ẩn để mở sau — `backend/api/routes/payments.py`, `frontend/src/app/admin/page.tsx`, `frontend/src/components/vietqr-modal.tsx`)**
  - **Tab `Đơn hàng VietQR` ngay trên `/admin`:** Hiện badge số đơn `Chờ duyệt`, hỗ trợ **bấm 1 nút `Xác nhận đã nhận tiền`** → tự tạo tài khoản mới kèm mật khẩu ngẫu nhiên (hoặc tự gia hạn cộng ngày & giữ mật khẩu cũ) → tự gửi email HTML qua Gmail SMTP (`tiktokthu10@gmail.com`) → màn hình QR của khách tự động nhảy xanh **"Thanh toán thành công!"** trong vòng 5 giây.
  - **Thông báo Telegram đơn mới:** Khi khách tạo đơn trên `/buy`, hệ thống tự bắn thông báo mã đơn `SPXXXXXX`, gói, số tiền và email về Telegram Admin.
  - **Giữ nguyên SePay Webhook (ẩn trên giao diện):** Endpoint `POST /api/payments/sepay-webhook` vẫn sẵn sàng trong backend; khi chưa cấu hình `SEPAY_WEBHOOK_SECRET`, giao diện tự ẩn hoàn toàn hướng dẫn SePay và chỉ hiển thị quy trình Vietcombank xác nhận nhanh.
- **Đồng bộ phiên bản `v0.0.7`:** Cập nhật badge & phiên bản trên `README.md`, `frontend/package.json`, `backend/api/main.py`, `/terms` và `/privacy`.

## [0.0.6] - 2026-12-30

### Tính năng mới
- **Thanh toán VietQR tự động 100% (SePay Webhook + Gmail SMTP tự gửi tài khoản — `backend/api/routes/payments.py`, `backend/services/email_service.py`, `frontend/src/components/vietqr-modal.tsx`, `frontend/src/app/buy/page.tsx`)**
  - **Trang mua tự động (`/buy`) & Modal VietQR 3 bước:** Khách chọn gói (`1 ngày / 7 ngày / 30 ngày / 90 ngày`), nhập email nhận tài khoản → hệ thống sinh mã đơn duy nhất (`SPXXXXXX`) + mã VietQR động khóa sẵn số tiền & nội dung CK → tự kiểm tra trạng thái thanh toán mỗi 5 giây (có đếm ngược hết hạn 30 phút).
  - **Xác thực tiền vào tự động qua SePay Webhook (`POST /api/payments/sepay-webhook`):** Bảo vệ bằng `Authorization: Apikey <SEPAY_WEBHOOK_SECRET>` (constant-time), chống xử lý trùng giao dịch (`bank_tx_id`), kiểm tra đúng số tiền gói cước. Tự động **tạo tài khoản mới kèm mật khẩu ngẫu nhiên** hoặc **gia hạn cộng ngày + giữ mật khẩu cũ** nếu email đã tồn tại.
  - **Tự gửi Email HTML qua Gmail SMTP App Password:** Gửi ngay tài khoản/mật khẩu tự sinh (hoặc xác nhận gia hạn), gói cước, hạn sử dụng, hạn mức video và nút đăng nhập thẳng về email khách mua; đồng thời nhắn Telegram báo đơn cho Admin.
  - **API & Migration DB:** `POST /api/payments/orders`, `GET /api/payments/orders/{order_code}` (không bao giờ lộ mật khẩu), `POST /api/payments/sepay-webhook`, `GET /api/payments/admin/orders`, và migration `supabase/migrations/20261230_payment_orders.sql`.
- **Mở rộng thư viện 19 font chữ kiểu CapCut hỗ trợ đầy đủ tiếng Việt & tiếng Anh (`backend/services/processor/presets/fonts/`, `frontend/src/app/review/page.tsx`)**
  - Bổ sung **17 bộ Google Fonts (OFL)** đã kiểm tra 100% bảng mã ký tự `A-Z/a-z/0-9` và đủ dấu tiếng Việt (`ă â đ ê ô ơ ư...`) vào `presets/fonts/` (cùng `Be Vietnam Pro` & `Montserrat` = **19 font**):
    - *Đậm / Giật tít TikTok & CapCut:* `Anton`, `Oswald`, `Barlow Condensed`, `Paytone One`, `Bungee`
    - *Hiện đại / Review phim:* `Lexend`, `Plus Jakarta Sans`, `Nunito`, `Quicksand`, `Roboto Condensed`
    - *Điện ảnh / Cổ trang (Serif):* `Playfair Display`, `Merriweather`, `Lora`
    - *Viết tay / Vlog / Dễ thương:* `Dancing Script`, `Pacifico`, `Patrick Hand`, `Mali`
  - Mở rộng dải `font-weight: 100 900` trong `@font-face` động để các font 1 nét (`Anton`, `Bungee`, `Pacifico`, `Paytone One`, `Patrick Hand`) và chữ thường hiển thị chính xác; hiển thị xem trước trực tiếp kiểu chữ ngay trong dropdown chọn font kèm tổng số lượng font.
  - Đồng bộ toàn bộ 19 font vào container Modal qua `fc-cache -f -v` để bản xem trước & bản render FFmpeg/libass khớp 1:1.
- **Nâng cấp Review Studio thành trình dựng video kiểu CapCut đồng bộ 100% khi render (`review/page.tsx`, `review-video-controls.tsx`, `review-overlay-controls.tsx`, `subtitle-timeline.tsx`, `backend/services/processor/editor.py`, `backend/services/processor/subtitle.py`, `backend/services/pipeline.py`)**
  - **Cắt ghép & chỉnh sửa video trực tiếp (WYSIWYG với FFmpeg):** Cắt đầu/cuối video (kéo mép trực tiếp trên track video của timeline hoặc bấm `Đặt đầu cắt`/`Đặt cuối cắt`), tốc độ phát (`0.5x–2x`), lật ngang (mirror), xoay `90°/180°/270°`, phóng to giữa (`100%–160%`), đổi tỷ lệ xuất (`Gốc`, `9:16`, `16:9`, `1:1`) với 3 chế độ khung (`Nền mờ CapCut`, `Cắt đầy`, `Viền đen`), 5 bộ lọc màu + thanh sáng/tương phản/bão hòa, và chỉnh âm lượng gốc (`0%–200%` / tắt tiếng).
  - **Lớp chữ nổi kéo thả (Text Overlays):** Thêm nhanh `Tiêu đề phim`, `Watermark`, `Kêu gọi CTA`, kéo thả trực tiếp trên màn hình video có hút tâm `X=50%`, chỉnh cỡ chữ/màu chữ/nền pill/thời gian hiển thị (toàn video hoặc theo đoạn). Xuất trực tiếp vào layer riêng của `.ass` khi render.
  - **Kiểu phụ đề nâng cao & tiện ích dựng nhanh:** 5 preset kiểu chữ CapCut 1-chạm, chọn màu chữ/màu viền/màu hộp nền/độ dày viền, nút `B` / `I` / `AA` (in đậm, nghiêng, IN HOA), thanh điều khiển `Undo/Redo (Ctrl+Z / Ctrl+Y)`, bước khung `±0.1s / ±1s`, phím tắt (`Space`, `←/→`, `S`), tìm & thay thế hàng loạt trong phụ đề, và dịch nhanh toàn bộ phụ đề (`All ±0.2s`).
  - **Đồng bộ render backend (không cần migration DB):** Toàn bộ cấu hình lưu trong `subtitle_style` hiện có; pipeline tự quy đổi mốc thời gian phụ đề/chữ nổi/giọng đọc AI theo `trim_start`/`trim_end`/`speed` trước khi render FFmpeg `filter_complex` + `libass` (giữ nguyên đường nhanh `-vf ass` khi không dùng chỉnh sửa video).
- **Timeline phụ đề kéo thả & chỉnh sửa mốc thời gian kiểu CapCut (`frontend/src/components/subtitle-timeline.tsx`, `frontend/src/app/review/page.tsx`)**
  - **Timeline phụ đề tương tác ngay dưới khung video:** Kéo thân câu để dời vị trí (tự chặn chồng lấn `0.02s`), kéo 2 mép trái/phải để chỉnh `start`/`end` (tối thiểu `0.2s`) kèm tự tua video theo mép đang kéo, bấm/kéo thước thời gian để tua, zoom `16–160px/s`, tự cuộn theo vạch đỏ, cùng thanh công cụ `+ Thêm sub`, `Tách` tại vạch đỏ và `Xoá`.
  - **Thêm / sửa / xoá & chỉnh mốc thời gian trực tiếp trong danh sách `Phụ đề`:** Bổ sung nút `+ Thêm câu`, trạng thái trống có nút `+ Thêm phụ đề đầu tiên`, ô nhập tay `MM:SS.cc` cho `start`/`end` từng câu, nút chèn sau (`+`) & xoá câu, và thanh chỉnh nhanh trên câu đang chọn (`Đặt đầu =`, `Đặt cuối =`, `-0.1s`, `+0.1s`).

### Cải tiến
- **Tích hợp 4 lớp miễn trừ trách nhiệm bản quyền theo pháp luật Việt Nam (`/terms`, `/`, `app-shell.tsx`, `landing-page.tsx`, `README.md`):**
  - Mở rộng [terms/page.tsx](frontend/src/app/terms/page.tsx) (song ngữ VI/EN) theo **Điều 198b, 25, 32 Luật Sở hữu trí tuệ VN (07/2022/QH15)**, **Nghị định 17/2023/NĐ-CP**, **Luật An ninh mạng 2018**, **Bộ luật Dân sự 2015** và thông lệ **DMCA (17 U.S.C. § 512)** kèm quy trình gỡ bỏ **Notice & Takedown** (24–72 giờ làm việc) và chính sách *Repeat Infringer*.
  - Bổ sung **checkbox xác nhận quyền sử dụng hợp pháp & bản quyền** bắt buộc trước khi gửi link xử lý tại trang Thêm nhanh (`/`), lưu trạng thái trong `localStorage`.
  - Bổ sung dòng miễn trừ trách nhiệm ngắn gọn & tuyên bố độc lập nền tảng ở Footer ứng dụng, Landing Page và khối **Legal & Copyright Disclaimer** song ngữ trên `README.md`.
- **Hỗ trợ phụ đề nhiều dòng (bấm Enter / xuống dòng trên điện thoại) & giữ nguyên khi render (`review/page.tsx`, `subtitle-timeline.tsx`, `backend/services/processor/subtitle.py`):** Chuyển ô nhập phụ đề từ `<input>` sang `<textarea>` tự giãn chiều cao (`enterKeyHint="enter"`), hiển thị đúng dòng bằng `whitespace-pre-wrap` trên video preview, không tự tua video khi chạm chỉnh trong câu đang chọn, và giữ nguyên chính xác các ngắt dòng `\n` (kể cả 3+ dòng) thành `\N` trong file `.ass` khi FFmpeg render.
- **Đồng bộ phiên bản `v0.0.6`:** Cập nhật badge & phiên bản trên `README.md`, `frontend/package.json`, `backend/api/main.py`, `/terms` và `/privacy`.

## [0.0.5] - 2026-12-29

### Tính năng mới
- **Chuyển đổi sang mô hình SaaS thương mại (Gói B — `landing-page.tsx`, `vietqr-modal.tsx`, `zalo-float.tsx`, `backend/api/routes/admin.py`, `frontend/src/app/admin/page.tsx`)**
  - **Trang giới thiệu thương mại (`/` khi chưa đăng nhập):** Đầy đủ Hero, 6 nhóm tính năng, FAQ, **bảng giá 4 gói** (`5.000đ/ngày`, `29.000đ/7 ngày`, `99.000đ/30 ngày`, `249.000đ/90 ngày`) và nút **Zalo nổi (`sđt`)** ở mọi trang.
  - **Thanh toán VietQR:** Modal quét mã QR tự tạo theo gói + nội dung CK tự động (`SUBPILOT <GÓI> <LIÊN HỆ>`), hỗ trợ copy nhanh STK/số tiền/nội dung và nút nhắn Zalo kích hoạt.
  - **Khóa đăng ký công khai:** Chặn `POST /api/auth/register` sau khi đã có admin (trừ khi bật `ALLOW_PUBLIC_REGISTRATION=true`); ẩn tab đăng ký trên màn hình đăng nhập.
  - **Trang Quản lý Khách hàng cho Admin (`/admin`):** Cấp tài khoản mới (tự sinh mật khẩu + nút copy tin nhắn gửi thẳng qua Zalo), gia hạn nhanh `+7d / +30d`, đặt lại mật khẩu, khóa/mở khóa, xóa tài khoản và theo dõi hạn mức.
  - **Hạn mức video/tháng (`monthly_job_limit`) & tự đổi mật khẩu:** Chặn vượt hạn mức khi tạo job (đơn/hàng loạt), tự chặn tài khoản hết hạn/bị khóa, hiển thị thanh tiến độ hạn mức trên Sidebar + Thêm nhanh, và thêm form đổi mật khẩu trong **Cài đặt**.
  - **Migration DB:** `supabase/migrations/20261229_commercial_saas.sql`.

### Cải tiến
- **Cập nhật song ngữ `VI | EN` cho `/terms` và `/privacy`:** Viết lại toàn bộ Điều khoản sử dụng & Chính sách bảo mật theo đúng mô hình SaaS thương mại `v0.0.5` (tự đổi ngôn ngữ theo giao diện, kèm thông tin liên hệ Zalo `0868 092 445` & email).
- **Kiểm thử SaaS (`backend/tests/test_milestone2.py`):** Mở rộng bộ test kiểm tra khóa đăng ký công khai, `GET /api/auth/public-config`, `POST/PATCH /api/admin/users`, chặn vượt `monthly_job_limit`, chặn tài khoản bị khóa/hết hạn và `POST /api/auth/change-password`.
- **Đồng bộ phiên bản `v0.0.5`:** Cập nhật badge & phiên bản trên `README.md`, `frontend/package.json`, `backend/api/main.py`, `/terms` và `/privacy`.

## [0.0.4] - 2026-12-28

### Tính năng mới
- **Thuyết minh AI miễn phí không giới hạn bằng Microsoft Edge Neural TTS (`backend/services/processor/tts.py`, `backend/api/routes/tts.py`, `frontend/src/app/review/page.tsx`)**
  - Sử dụng `edge-tts>=7.0.0` (`0đ`, không tốn quota Gemini) với danh sách **10 giọng Tiếng Việt** (`Nam Minh`, `Hoài My` + 8 giọng `MultilingualNeural`) và **14 giọng Tiếng Anh** (`US/UK` + `MultilingualNeural`), kèm 5 preset thuyết minh phim (*Thuyết minh phim, Kể chuyện, Sôi nổi, Chậm rãi, Tự nhiên*).
  - Tự động đồng bộ từng câu thoại theo mốc thời gian phụ đề (không đè thoại, tự tăng tốc nhẹ `atempo <= 1.35x` khi câu dài) và trộn âm thanh gốc kiểu Audio Ducking (`0%–50%`) trong FFmpeg.
  - Tự động bỏ qua `<prosody pitch>` trên các giọng không hỗ trợ (vd. `vi-VN-NamMinhNeural`) và tự fallback về `+0Hz` + cache lại nếu Edge-TTS trả lỗi `close code 1006`.
  - Bổ sung API `GET /api/tts/voices`, `POST /api/tts/preview` (yêu cầu JWT) và nút **Nghe thử** trực tiếp trong Review Studio (cấu hình lưu trong `subtitle_style`, không cần migration DB).
  - Bổ sung chế độ **Ghép thử vào video** kiểu CapCut ngay trong Review Studio: nạp gối đầu trước 3 câu (`concurrency=2`), cache audio trong trình duyệt để tua nghe lại tức thì, tự hạ âm lượng `<video>` theo thanh Audio Ducking, đồng bộ Play/Pause/Seek và tự tăng nhẹ `playbackRate ≤ 1.35x` khớp `atempo` của FFmpeg.
- **Sắp xếp & Bộ lọc trang Lịch đăng (`frontend/src/app/schedule/page.tsx`)**
  - Mặc định sắp xếp danh sách bài từ **mới nhất → cũ nhất** kèm nút chuyển đổi **Cũ nhất → Mới nhất**.
  - Bổ sung bộ lọc nhanh theo **trạng thái** (kèm số lượng từng mục và cho phép bấm trực tiếp 4 thẻ KPI để lọc) và theo **ngày** theo múi giờ Việt Nam `Asia/Ho_Chi_Minh` (**Tất cả ngày, Hôm nay, Ngày mai, 7 ngày qua** hoặc chọn ngày cụ thể).
- **Tự cập nhật hàng đợi & trạng thái render kiểu Adaptive Polling (`frontend/src/lib/use-adaptive-poll.ts`, `frontend/src/app/page.tsx`, `frontend/src/app/review/page.tsx`)**
  - Tự động giãn nhịp kiểm tra **`10s → 15s → 20s → 30s`** khi có video đang xử lý hoặc đang render (giảm tối đa request cho phim dài 10 phút trên Modal Free Tier).
  - Tạm dừng 100% khi ẩn tab trình duyệt (`document.hidden`), tự làm mới tức thì khi quay lại tab, và dừng hẳn về `0` request ngay khi mọi job hoàn tất; trong Review Studio tự động nạp `final_video_url` ngay khi render xong.
- **Công cụ chỉnh phụ đề Review Studio: Hút tâm căn giữa kiểu CapCut (`frontend/src/app/review/page.tsx`)**
  - Khi kéo thả khung phụ đề lại gần trục dọc giữa video (`X = 50%` chia đôi trái/phải, ở bất kỳ độ cao `Y` nào), khung phụ đề tự hút vào chính giữa (`50%`) kèm hệ tọa độ chữ thập xanh (`Center X · 50%`); tự động ẩn ngay khi kéo lệch khỏi tâm hoặc thả chuột.

### Cải tiến
- **Đồng bộ phiên bản & tài liệu `v0.0.4`:** Cập nhật badge/mô tả `README.md`, `CONTRIBUTING.md`, `frontend/package.json`, trang Hướng dẫn (`/guide`) và trang trạng thái FastAPI (`backend/api/main.py`).
- **Kiểm thử (`33/33 passed`):** Bổ sung `test_ass_font_metric_compensation_and_play_res`, `test_tts_catalog_presets_and_formatting`, `test_ffmpeg_render_command_with_voiceover_mixing`, `test_tts_pitch_fallback_and_no_pitch_voice` và kiểm thử API `/api/tts/voices` + `/api/tts/preview`.

### Sửa lỗi
- **Sửa lỗi chữ phụ đề Review Studio bị co nhỏ & lệch vị trí sau khi render (`subtitle.py`, `editor.py`, `pipeline.py`, `frontend/src/app/review/page.tsx`):**
  - Tự động đọc metric `OS/2 usWinAscent + usWinDescent / unitsPerEm` của file `.ttf/.otf` để bù cỡ chữ khi xuất `.ass` (khắc phục việc `libass`/VSFilter thu nhỏ `Be Vietnam Pro` ~1.53× và `Montserrat` ~1.56× so với CSS EM).
  - Tính `PlayResX × PlayResY` khớp đúng tỷ lệ thực tế của video (`compute_ass_play_res`, bao gồm video siêu rộng `2.35:1`) thay vì gán cứng `1920×1080`.
  - Truyền đúng thư mục con chứa file font cho `fontsdir` của `libass` (do `libass` không quét đệ quy), tránh fallback sang `Arial` khi render local.
  - Sửa khung preview Review Studio bám sát đúng vùng hình video thực tế (loại bỏ dải đen giả `object-contain` gây phóng ảo cỡ chữ và lệch trục `Y`).

## [0.0.3] - 2026-12-27

### Tính năng mới
- **Milestone 4: Hệ thống tự động đăng đa nền tảng & Hẹn giờ (`backend/services/publisher/`)**
  - Xây dựng kiến trúc adapter `BasePublisher`, `PublishContext`, `PublishResult` và `PublishError` hỗ trợ đính kèm ảnh chụp lỗi (`base.py`).
  - **Facebook Reels (`platforms/facebook_reels.py`):** Luồng Meta Graph API 3 bước (`start` → truyền presigned `file_url` từ B2 → `finish` & `PUBLISHED`).
  - **TikTok Chế độ 1 — Official API Direct Post & Drafts (`platforms/tiktok_api.py`):** Hỗ trợ đăng trực tiếp kèm caption (`post_info.title`) qua `/v2/post/publish/video/init/`, tự kiểm tra `creator_info/query` và fallback `PUBLIC_TO_EVERYONE` → `SELF_ONLY` → Inbox Drafts (`/v2/post/publish/inbox/video/init/`), tự chia chunk cho video `> 64MB`, OAuth 1-click kèm scope `video.publish`, tự động xoay vòng `refresh_token` lưu ngược vào Supabase và chuẩn hóa `.strip()` cho thông tin xác thực.
  - **TikTok Chế độ 3 — Zernio 3rd-Party API (`platforms/tiktok_zernio.py`):** Tích hợp Zernio v2 API (miễn phí 2 kênh, tự đăng công khai kèm caption không cần TikTok Dev duyệt Production) và endpoint `POST /api/channels/zernio/accounts` để tự tải danh sách kênh từ API Key (`sk_...`).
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
- **Tái thiết kế giao diện Studio tối giản (`frontend/`)**
  - Tái thiết kế toàn bộ ứng dụng theo phong cách Swiss Editorial (Gallery White `#FFFFFF` / Architectural Stone `#F6F6F4` / Ink Black `#121212` / Studio Vermilion `#D94A27`, Dark Mode `#0B0C0E`, viền hairline `1px`, `tabular-nums`, loại bỏ màu indigo & thành phần trang trí thừa) đồng bộ trên mọi trang.
- **Trang Hướng dẫn sử dụng cho người mới (`/guide` — `frontend/src/app/guide/page.tsx`)**
  - Xây dựng trang hướng dẫn 5 bước trực quan song ngữ **VI | EN** (Sáng/Tối); viết lại mục 4 thân thiện cho người mới với bảng so sánh & 4 tab chi tiết (**Zernio**, **TikTok Official API**, **TikTok Cookies**, **Facebook Reels**) khớp giao diện Zernio Console (`Profiles`/`Platforms`, `Configure → API Keys`, `sk_...`), kèm hướng dẫn Review Studio và FAQ.
- **Nâng cấp trải nghiệm Hàng đợi, Kênh, Pháp lý & Tối ưu Cloud Free-Tier**
  - Thêm nút xóa từng job, **Xoá lỗi** và **Xoá tất cả** tự động dọn sạch file media trên Backblaze B2 và Supabase.
  - Thêm nút **Tải video thành phẩm (MP4)** trong Review Studio với quy tắc đặt tên file chống trùng (`<slug>_<lang>_<short_id>_<raw|final>.mp4`).
  - Nâng cấp form **Cài đặt → Kênh đăng** tách biệt rõ cho TikTok via Zernio (`sk_...` + nút **Tải kênh** tự điền Account ID), TikTok Mode 1 (Direct Post + Privacy + OAuth 1-click), TikTok Mode 2 (Cookies JSON + Proxy) và Facebook Reels.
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
  - Cập nhật chuỗi model Gemini thay `gemini-2.5-flash` (đã ngừng hỗ trợ) bằng `gemini-3.5-flash-lite` cùng timeout cứng `35s`/model.
- **Kiểm thử**
  - Bổ sung và cập nhật các bộ test: `backend/tests/test_milestone4.py` (Zernio & TikTok Direct Post), `backend/tests/test_milestone2.py` (Multi-user Auth & Analytics `/me` + `/admin`), `test_word_level_sync_and_silence_split`, `test_translator_auto_chunking_for_long_videos` và `test_translator_adaptive_split_and_sticky_provider`.

### Sửa lỗi
- **Khắc phục `zsangtao.py` lỗi timeout khi máy chủ đổi ngẫu nhiên (`D2`, `D33`, ...):** Viết lại hoàn toàn cơ chế trích xuất để tự dò các chế độ `D*`/`T*` từ HTML/JS + `check.php`, hỗ trợ `mode=None` và bắt trực tiếp phản hồi mạng qua Playwright (`page.on("response")`) thay vì hardcode `D10` hay selector cố định.
- **Sửa lỗi lọc danh sách video & xoay chế độ trên trang Lịch đăng (`frontend/src/app/schedule/page.tsx`):** Chỉ cho phép chọn video đã render thành phẩm (`READY`), tránh lỗi do chọn nhầm `WAITING_REVIEW`, đồng thời hỗ trợ chuyển nhanh 3 chế độ TikTok (`tiktok_zernio` / `tiktok_api_draft` / `tiktok_playwright`).
- **Sửa lỗi kiểm tra kiểu tĩnh (Pyright) & chữ ký ghi đè:** Đồng bộ tham số `include_captions` và `previous_context` cho `BaseTranslator.translate_and_caption` cùng các lớp mock/stub (`FailingGemini`, `WorkingGroq`, `StubGroqLLM`) trong `backend/tests/test_milestone1.py`; thu hẹp kiểu `str` trước khi gọi `decrypt_secret` trong `backend/core/config.py`; sửa chú thích kiểu dispatcher trong `backend/entrypoints/modal_app.py`.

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
