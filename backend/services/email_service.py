"""Pure-stdlib Gmail / SMTP email sender for automated account provisioning & renewals."""

from datetime import datetime, timedelta, timezone
from email.header import Header
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from email.utils import formataddr
import html
import logging
import smtplib
from typing import Optional

from backend.core.config import Settings, get_settings

logger = logging.getLogger(__name__)

VN_TZ = timezone(timedelta(hours=7))


def _format_vn_expiry(iso_str: Optional[str]) -> str:
    if not iso_str:
        return "Không giới hạn"
    try:
        dt = datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(VN_TZ).strftime("%H:%M ngày %d/%m/%Y (GMT+7)")
    except Exception:
        return iso_str


def send_account_credentials_email(
    *,
    to_email: str,
    display_name: str,
    plan_name: str,
    order_code: str,
    expires_at_iso: Optional[str],
    monthly_job_limit: int,
    plain_password: Optional[str],
    is_renewal: bool,
    settings: Optional[Settings] = None,
) -> tuple[bool, Optional[str]]:
    """Send account activation / renewal confirmation email via SMTP (Gmail App Password ready).

    Returns (sent_ok, error_message). Never raises on SMTP failure.
    """
    cfg = settings or get_settings()
    smtp_user = (cfg.smtp_user or "").strip()
    smtp_password = (cfg.smtp_password or "").strip()
    smtp_host = (cfg.smtp_host or "smtp.gmail.com").strip()
    smtp_port = cfg.smtp_port or 587
    from_name = (cfg.smtp_from_name or "Sub-Pilot").strip()
    app_url = (cfg.app_public_url or "https://sub-pilot-delta.vercel.app").rstrip("/")
    login_url = f"{app_url}/login"

    if not smtp_user or not smtp_password:
        logger.warning("SMTP not configured; skipping email to %s (order=%s)", to_email, order_code)
        return False, "SMTP_USER / SMTP_PASSWORD chưa được cấu hình"

    expiry_label = _format_vn_expiry(expires_at_iso)
    quota_label = "Không giới hạn" if monthly_job_limit <= 0 else f"{monthly_job_limit} video / tháng"
    safe_name = html.escape(display_name or to_email.split("@")[0])
    safe_email = html.escape(to_email)
    safe_plan = html.escape(plan_name)
    safe_order = html.escape(order_code)
    safe_expiry = html.escape(expiry_label)
    safe_quota = html.escape(quota_label)

    if is_renewal or not plain_password:
        subject = f"[Sub-Pilot] Gia hạn thành công — {plan_name}"
        text_body = (
            f"Xin chào {display_name},\n\n"
            f"Thanh toán cho đơn hàng {order_code} đã được xác nhận thành công!\n"
            f"Tài khoản Sub-Pilot của bạn đã được gia hạn tự động:\n\n"
            f"- Email đăng nhập: {to_email}\n"
            f"- Mật khẩu: Giữ nguyên mật khẩu hiện tại của bạn\n"
            f"- Gói cước: {plan_name}\n"
            f"- Hạn sử dụng mới: {expiry_label}\n"
            f"- Hạn mức: {quota_label}\n\n"
            f"Đăng nhập ngay: {login_url}\n\n"
            f"Trân trọng,\nSub-Pilot Team\n"
        )
        credentials_block_html = f"""
          <tr>
            <td style="padding:8px 0;color:#64748b;font-size:13px;">Email đăng nhập</td>
            <td style="padding:8px 0;color:#0f172a;font-size:13px;font-weight:600;text-align:right;">{safe_email}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#64748b;font-size:13px;">Mật khẩu</td>
            <td style="padding:8px 0;color:#0f172a;font-size:13px;text-align:right;">Giữ nguyên mật khẩu cũ</td>
          </tr>
        """
        headline = "Gia hạn tài khoản thành công!"
        subline = "Cảm ơn bạn đã tiếp tục đồng hành cùng Sub-Pilot. Thời hạn sử dụng đã được cộng thêm tự động."
        tip_html = "Nếu quên mật khẩu cũ, vui lòng nhắn Zalo hỗ trợ kèm mã đơn hàng để được đặt lại ngay."
    else:
        safe_pw = html.escape(plain_password)
        subject = f"[Sub-Pilot] Tài khoản kích hoạt thành công — {plan_name}"
        text_body = (
            f"Xin chào {display_name},\n\n"
            f"Cảm ơn bạn đã thanh toán đơn hàng {order_code}. Tài khoản Sub-Pilot của bạn đã sẵn sàng:\n\n"
            f"- Email đăng nhập: {to_email}\n"
            f"- Mật khẩu tạm thời: {plain_password}\n"
            f"- Gói cước: {plan_name}\n"
            f"- Hạn sử dụng: {expiry_label}\n"
            f"- Hạn mức: {quota_label}\n\n"
            f"Đăng nhập ngay: {login_url}\n\n"
            f"Lưu ý: Vui lòng đổi mật khẩu trong mục Cài đặt sau khi đăng nhập lần đầu.\n\n"
            f"Trân trọng,\nSub-Pilot Team\n"
        )
        credentials_block_html = f"""
          <tr>
            <td style="padding:8px 0;color:#64748b;font-size:13px;">Email đăng nhập</td>
            <td style="padding:8px 0;color:#0f172a;font-size:13px;font-weight:600;text-align:right;">{safe_email}</td>
          </tr>
          <tr>
            <td style="padding:8px 0;color:#64748b;font-size:13px;">Mật khẩu tự sinh</td>
            <td style="padding:8px 0;text-align:right;">
              <code style="background:#fff7ed;border:1px solid #fdba74;color:#c2410c;padding:4px 10px;border-radius:6px;font-size:14px;font-weight:700;letter-spacing:0.5px;">{safe_pw}</code>
            </td>
          </tr>
        """
        headline = "Chào mừng bạn đến với Sub-Pilot!"
        subline = "Thanh toán đã được xác nhận tự động. Dưới đây là thông tin đăng nhập của bạn:"
        tip_html = "Vì lý do bảo mật, bạn nên vào mục <strong>Cài đặt → Đổi mật khẩu</strong> sau lần đăng nhập đầu tiên."

    html_body = f"""<!DOCTYPE html>
<html lang="vi">
<head><meta charset="UTF-8" /></head>
<body style="margin:0;padding:0;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <div style="max-width:540px;margin:28px auto;padding:0 16px;">
    <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
      <div style="background:#121212;padding:20px 24px;color:#ffffff;">
        <div style="font-size:18px;font-weight:700;letter-spacing:-0.02em;">
          <span style="display:inline-block;width:10px;height:10px;background:#D94A27;border-radius:2px;margin-right:8px;vertical-align:middle;"></span>
          Sub-Pilot
        </div>
      </div>
      <div style="padding:24px;">
        <h1 style="margin:0 0 8px;font-size:20px;color:#0f172a;">{headline}</h1>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.55;color:#475569;">
          Xin chào <strong>{safe_name}</strong>, {subline}
        </p>

        <table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;display:block;">
          <tbody style="display:table;width:100%;">
            {credentials_block_html}
            <tr><td colspan="2" style="border-top:1px solid #e2e8f0;padding:0;"></td></tr>
            <tr>
              <td style="padding:8px 0;color:#64748b;font-size:13px;">Mã đơn hàng</td>
              <td style="padding:8px 0;color:#0f172a;font-size:13px;font-family:monospace;text-align:right;">{safe_order}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:#64748b;font-size:13px;">Gói cước</td>
              <td style="padding:8px 0;color:#0f172a;font-size:13px;font-weight:600;text-align:right;">{safe_plan}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:#64748b;font-size:13px;">Hạn sử dụng</td>
              <td style="padding:8px 0;color:#0f172a;font-size:13px;text-align:right;">{safe_expiry}</td>
            </tr>
            <tr>
              <td style="padding:8px 0;color:#64748b;font-size:13px;">Hạn mức video</td>
              <td style="padding:8px 0;color:#0f172a;font-size:13px;text-align:right;">{safe_quota}</td>
            </tr>
          </tbody>
        </table>

        <div style="margin:24px 0 18px;text-align:center;">
          <a href="{login_url}" style="display:inline-block;background:#D94A27;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 26px;border-radius:8px;">
            Đăng nhập vào Sub-Pilot →
          </a>
        </div>

        <p style="margin:0;font-size:12px;line-height:1.5;color:#64748b;background:#f1f5f9;padding:10px 12px;border-radius:6px;">
          {tip_html}
        </p>
      </div>
      <div style="padding:14px 24px;border-top:1px solid #e2e8f0;font-size:11px;color:#94a3b8;text-align:center;">
        © 2026 Sub-Pilot · Hỗ trợ Zalo: {html.escape(cfg.zalo_phone)} · {html.escape(smtp_user)}
      </div>
    </div>
  </div>
</body>
</html>"""

    msg = MIMEMultipart("alternative")
    msg["Subject"] = Header(subject, "utf-8").encode()
    msg["From"] = formataddr((Header(from_name, "utf-8").encode(), smtp_user))
    msg["To"] = to_email
    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        if smtp_port == 465:
            with smtplib.SMTP_SSL(smtp_host, smtp_port, timeout=15) as server:
                server.login(smtp_user, smtp_password)
                server.sendmail(smtp_user, [to_email], msg.as_string())
        else:
            with smtplib.SMTP(smtp_host, smtp_port, timeout=15) as server:
                server.ehlo()
                server.starttls()
                server.ehlo()
                server.login(smtp_user, smtp_password)
                server.sendmail(smtp_user, [to_email], msg.as_string())
        logger.info("Sent credentials email to %s (order=%s, renewal=%s)", to_email, order_code, is_renewal)
        return True, None
    except Exception as exc:
        logger.exception("SMTP email failed for %s (order=%s): %s", to_email, order_code, exc)
        return False, str(exc)[:500]
