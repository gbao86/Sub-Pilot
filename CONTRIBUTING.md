# Hướng dẫn Cài đặt, Triển khai & Đóng góp cho Sub-Pilot

Cảm ơn bạn đã quan tâm đến **Sub-Pilot**!

> **Lưu ý bản quyền:** Vui lòng đọc kỹ [Giấy phép (LICENSE)](LICENSE) (**CC BY-NC-ND 4.0**) trước khi chỉnh sửa, phân phối lại hoặc sử dụng cho mục đích thương mại. Mọi hành vi chỉnh sửa mã nguồn để phát hành lại hoặc sử dụng thương mại cần có sự đồng ý trước từ tác giả (**Trịnh Gia Bảo — `tiktokthu10@gmail.com`**).

---

## 🚀 Cài đặt & Chạy Local (Quick Start)

### 1. Backend (FastAPI + Pipeline Worker)
Yêu cầu: **Python 3.11+** và **FFmpeg / FFprobe** có sẵn trong `PATH`.

```powershell
python -m venv .venv
.venv\Scripts\pip.exe install -r backend/requirements.txt
copy .env.example .env
# Điền các biến môi trường: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, S3_* (Backblaze B2), GROQ_API_KEY, GEMINI_API_KEY
```

*(Khuyên dùng)* Mã hóa & kiểm tra các API key nhạy cảm trong `.env` bằng **AES-256-GCM (`enc:v1:...`)**:
```powershell
.venv\Scripts\python.exe -m backend.scripts.env_crypto encrypt
.venv\Scripts\python.exe -m backend.scripts.env_crypto show
```

Khởi chạy máy chủ Backend API:
```powershell
.venv\Scripts\uvicorn.exe backend.api.main:app --reload --port 8000
```

### 2. Frontend (Next.js 15 PWA)
Yêu cầu: **Node.js 20+**.

```powershell
npm --prefix frontend install
npm --prefix frontend run dev
```
Mở trình duyệt tại **http://localhost:3000**.

### 3. Chạy Kiểm thử & Công cụ CLI
```powershell
# Chạy toàn bộ bộ test tự động (33 test bao phủ Milestone 1–4 & Edge-TTS)
.venv\Scripts\python.exe -m pytest -v

# Kiểm tra kiểu TypeScript ở Frontend
frontend\node_modules\.bin\tsc.cmd --noEmit -p frontend/tsconfig.json

# Chạy thử pipeline độc lập trên 1 link video qua CLI
.venv\Scripts\python.exe -m backend.test_pipeline "https://v.douyin.com/xxxx/" --lang vi --hardsub box_overlay
```

---

## ☁️ Triển khai 100% Cloud Free-Tier

1. **Cơ sở dữ liệu (Supabase):** Chạy file [supabase/schema.sql](supabase/schema.sql) trong mục **SQL Editor** của Supabase.
2. **Lưu trữ Media (Backblaze B2 — 10GB Free, không cần thẻ Visa):**
   - Tạo 1 **Private Bucket**, bật **Lifecycle Rule tự động xóa sau 2 ngày (48h)** và bật **CORS** cho S3 API.
   - Lấy `S3_ENDPOINT_URL`, `S3_REGION`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `S3_BUCKET_NAME`.
3. **Backend API & Workers (Modal.com):**
   - Tạo Modal Secret tên `tool-auto-vietsub` chứa đầy đủ các biến môi trường từ `.env`.
   - Deploy từ thư mục gốc dự án:
     ```powershell
     .venv\Scripts\modal.exe deploy backend/entrypoints/modal_app.py
     ```
4. **Frontend PWA (Vercel):**
   - Import repo `gbao86/Sub-Pilot`, đặt **Root Directory** là `frontend`.
   - Thêm biến môi trường `NEXT_PUBLIC_API_BASE_URL=<URL Modal FastAPI của bạn>` rồi nhấn **Deploy**.
5. **Hẹn giờ tự động đăng (cron-job.org — Miễn phí):**
   - Tạo 1 Cronjob gửi phương thức **`POST`** đến `<URL Modal>/api/schedule/run-now` mỗi 5–10 phút (múi giờ `Asia/Ho_Chi_Minh`). Worker nặng chỉ được bật khi thực sự có bài đến giờ đăng.

---

## 🤝 Quy tắc Đóng góp & Phát triển

1. **Báo lỗi (Bug Report):** Mở GitHub Issue kèm các bước tái hiện lỗi, log chi tiết và phiên bản OS/Python.
2. **Đề xuất tính năng:** Mở GitHub Issue mô tả rõ nhu cầu sử dụng và hành vi mong muốn.
3. **Gửi Pull Request (sau khi được tác giả đồng ý):**
   - **Cách ly Modal tuyệt đối:** Tuyệt đối không `import modal` bên trong `backend/services/`, `backend/core/` hay `backend/api/` (chỉ duy nhất `backend/entrypoints/modal_app.py` được phép dùng `modal`).
   - **Không làm trôi mốc thời gian:** Mọi thay đổi ở bộ dịch AI phải giữ nguyên ánh xạ 1-to-1 `start`/`end` trong Python.
   - **Chạy đủ kiểm thử:** Đảm bảo `pytest -v` và `tsc --noEmit` đều pass 100% trước khi gửi PR.
   - **Bảo mật tuyệt đối:** Không bao giờ commit file `.env`, API key, OAuth token hay cookie trình duyệt lên Git.
