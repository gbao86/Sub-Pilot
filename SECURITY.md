# Chính sách Bảo mật (Security Policy)

## Phiên bản được hỗ trợ

| Phiên bản | Hỗ trợ bảo mật |
| --------- | -------------- |
| 0.0.x     | ✅ Đang hỗ trợ |

## Báo cáo lỗ hổng bảo mật

Nếu bạn phát hiện lỗ hổng bảo mật trong **Sub-Pilot**, vui lòng **không** mở GitHub Issue công khai.

Hãy báo cáo riêng tư qua một trong hai kênh sau:
- **GitHub Security Advisories:** Vào mục **Security → Advisories → Report a vulnerability** tại https://github.com/gbao86/Sub-Pilot
- **Email tác giả:** [tiktokthu10@gmail.com](mailto:tiktokthu10@gmail.com)

Vui lòng cung cấp:
- Mô tả rõ lỗ hổng và mức độ ảnh hưởng.
- Các bước tái hiện hoặc minh chứng (PoC).

## Nguyên tắc an toàn cho người sử dụng

- **Không bao giờ** commit file `.env`, API key (`GROQ_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `S3_SECRET_ACCESS_KEY`) hoặc cookie/token TikTok & Facebook lên Git.
- Luôn tạo khóa `ENCRYPTION_KEY` ngẫu nhiên đủ 32-byte (AES-256-GCM) cho môi trường Production và bật mã hóa `.env` qua `python -m backend.scripts.env_crypto encrypt`.
- Thu hồi và tạo lại API key / OAuth secret ngay lập tức nếu nghi ngờ bị lộ.
