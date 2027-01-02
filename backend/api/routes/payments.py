"""Automated self-serve checkout orders & SePay VietQR webhook fulfillment."""

from datetime import datetime, timedelta, timezone
import hmac
import logging
import re
import secrets
import string
from typing import Any, Optional
import urllib.parse

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from pydantic import BaseModel, Field

from backend.core.auth import attach_user_quota, hash_password, require_admin
from backend.core.config import get_settings
from backend.core.database import Database, get_db
from backend.services.email_service import send_account_credentials_email

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/payments", tags=["payments"])

ORDER_TTL_MINUTES = 30
ORDER_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
ORDER_CODE_REGEX = re.compile(r"\b(SP[A-Z0-9]{6})\b", re.IGNORECASE)

# Authoritative server-side pricing catalog (synced with frontend/src/lib/plans.ts)
PLAN_CATALOG: dict[str, dict[str, Any]] = {
    "trial_1d": {
        "id": "trial_1d",
        "code": "1D",
        "name_vi": "Trải nghiệm ngày",
        "name_en": "Daily Pass",
        "price_vnd": 5000,
        "duration_days": 1,
        "monthly_job_limit": 8,
    },
    "weekly_7d": {
        "id": "weekly_7d",
        "code": "7D",
        "name_vi": "Creator Tuần",
        "name_en": "Weekly Creator",
        "price_vnd": 15000,
        "duration_days": 7,
        "monthly_job_limit": 25,
    },
    "monthly_30d": {
        "id": "monthly_30d",
        "code": "30D",
        "name_vi": "Pro Tháng",
        "name_en": "Pro Monthly",
        "price_vnd": 49000,
        "duration_days": 30,
        "monthly_job_limit": 80,
    },
    "studio_90d": {
        "id": "studio_90d",
        "code": "90D",
        "name_vi": "Studio Quý",
        "name_en": "Studio Quarterly",
        "price_vnd": 119000,
        "duration_days": 90,
        "monthly_job_limit": 200,
    },
}


class CreatePaymentOrderRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=160)
    plan_id: str = Field(..., min_length=2, max_length=40)
    display_name: str = Field(default="", max_length=80)


def _generate_order_code() -> str:
    suffix = "".join(secrets.choice(ORDER_CODE_ALPHABET) for _ in range(6))
    return f"SP{suffix}"


def _generate_temp_password(length: int = 10) -> str:
    alphabet = string.ascii_letters + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def _parse_iso_utc(raw: Optional[str]) -> Optional[datetime]:
    if not isinstance(raw, str) or not raw.strip():
        return None
    try:
        dt = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt.astimezone(timezone.utc)
    except Exception:
        return None


def _build_vietqr_url(
    *,
    bank_id: str,
    account_no: str,
    account_name: str,
    amount_vnd: int,
    memo: str,
) -> str:
    clean_bank = bank_id.strip().upper()
    clean_acc = re.sub(r"\s+", "", account_no.strip())
    params = {
        "amount": str(int(amount_vnd)),
        "addInfo": memo,
        "accountName": account_name.strip().upper(),
    }
    return f"https://img.vietqr.io/image/{clean_bank}-{clean_acc}-compact2.png?{urllib.parse.urlencode(params)}"


def _notify_admin_telegram(message: str) -> None:
    try:
        from backend.services.publisher.notifier import TelegramNotifier

        TelegramNotifier().send_message(message)
    except Exception as exc:
        logger.debug("Telegram payment alert skipped: %s", exc)


@router.post("/orders", status_code=201)
def create_payment_order(
    payload: CreatePaymentOrderRequest,
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Create a pending VietQR checkout order with a unique tracking code (`SPXXXXXX`)."""
    email = payload.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Email không hợp lệ.")

    plan = PLAN_CATALOG.get(payload.plan_id.strip())
    if not plan:
        raise HTTPException(status_code=400, detail="Gói cước không hợp lệ.")

    existing_user = db.get_user_by_email(email)
    order_code = _generate_order_code()
    for _ in range(5):
        if not db.get_payment_order_by_code(order_code):
            break
        order_code = _generate_order_code()

    now_utc = datetime.now(timezone.utc)
    expires_at = (now_utc + timedelta(minutes=ORDER_TTL_MINUTES)).isoformat()

    created = db.create_payment_order(
        {
            "order_code": order_code,
            "email": email,
            "display_name": payload.display_name.strip() or email.split("@")[0],
            "plan_id": plan["id"],
            "amount_vnd": plan["price_vnd"],
            "duration_days": plan["duration_days"],
            "monthly_job_limit": plan["monthly_job_limit"],
            "status": "PENDING",
            "is_renewal": bool(existing_user),
            "email_sent": False,
            "expires_at": expires_at,
        }
    )

    settings = get_settings()
    bank_id = (settings.vietqr_bank_id or "").strip()
    account_no = (settings.vietqr_account_no or "").strip()
    account_name = (settings.vietqr_account_name or "").strip()
    qr_url = (
        _build_vietqr_url(
            bank_id=bank_id,
            account_no=account_no,
            account_name=account_name,
            amount_vnd=int(plan["price_vnd"]),
            memo=order_code,
        )
        if bank_id and account_no
        else ""
    )

    _notify_admin_telegram(
        f"🆕 [Sub-Pilot] Đơn hàng VietQR mới!\n"
        f"Mã đơn: {order_code}\n"
        f"Loại: {'Gia hạn' if existing_user else 'Khách mới'}\n"
        f"Gói: {plan['name_vi']} ({plan['price_vnd']:,}đ)\n"
        f"Email: {email}\n"
        f"Duyệt 1 chạm tại: {(settings.app_public_url or 'https://sub-pilot-delta.vercel.app').rstrip('/')}/admin"
    )

    return {
        "id": created.get("id"),
        "order_code": order_code,
        "email": email,
        "plan_id": plan["id"],
        "plan_name": plan["name_vi"],
        "amount_vnd": plan["price_vnd"],
        "duration_days": plan["duration_days"],
        "monthly_job_limit": plan["monthly_job_limit"],
        "status": "PENDING",
        "is_renewal": bool(existing_user),
        "bank_id": bank_id.upper(),
        "account_no": account_no,
        "account_name": account_name.upper(),
        "qr_url": qr_url,
        "memo": order_code,
        "expires_at": expires_at,
        "auto_verify_enabled": bool((settings.sepay_webhook_secret or "").strip()),
        "email_enabled": bool((settings.smtp_user or "").strip() and (settings.smtp_password or "").strip()),
    }


@router.get("/orders/{order_code}")
def get_payment_order_status(
    order_code: str,
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Public order status polling endpoint (NEVER exposes passwords or internal keys)."""
    clean_code = order_code.strip().upper()
    order = db.get_payment_order_by_code(clean_code)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy mã đơn hàng.")

    status = str(order.get("status") or "PENDING")
    expires_at_dt = _parse_iso_utc(order.get("expires_at"))
    if status == "PENDING" and expires_at_dt and datetime.now(timezone.utc) > expires_at_dt:
        status = "EXPIRED"
        db.update_payment_order(str(order["id"]), {"status": "EXPIRED"})

    plan = PLAN_CATALOG.get(str(order.get("plan_id") or ""))
    return {
        "order_code": order.get("order_code"),
        "status": status,
        "plan_id": order.get("plan_id"),
        "plan_name": plan["name_vi"] if plan else order.get("plan_id"),
        "amount_vnd": order.get("amount_vnd"),
        "is_renewal": bool(order.get("is_renewal")),
        "email_sent": bool(order.get("email_sent")),
        "paid_at": order.get("paid_at"),
        "expires_at": order.get("expires_at"),
    }


def _extract_sepay_token(authorization: Optional[str]) -> str:
    if not authorization:
        return ""
    raw = authorization.strip()
    for prefix in ("apikey ", "bearer "):
        if raw.lower().startswith(prefix):
            return raw[len(prefix) :].strip()
    return raw


PLAN_RANK: dict[str, int] = {
    "trial_1d": 1,
    "weekly_7d": 2,
    "monthly_30d": 3,
    "pro": 3,
    "studio_90d": 4,
    "lifetime": 5,
    "admin": 99,
}


def _fulfill_payment_order(
    *,
    db: Database,
    order: dict[str, Any],
    transfer_amount: int,
    bank_tx_id: str,
    settings: Any,
    source: str = "sepay",
) -> dict[str, Any]:
    """Shared order fulfillment used by both SePay Webhook (Mode 1) and Admin 1-click Approve (Mode 2)."""
    now_utc = datetime.now(timezone.utc)
    order_code = str(order.get("order_code") or "")
    email = str(order["email"]).strip().lower()
    duration_days = int(order.get("duration_days") or 30)
    plan_id = str(order.get("plan_id") or "monthly_30d")
    plan_meta = PLAN_CATALOG.get(plan_id) or {}
    plan_name = str(plan_meta.get("name_vi") or plan_id)
    order_limit = int(order.get("monthly_job_limit") or 80)
    display_name = str(order.get("display_name") or email.split("@")[0])

    existing_user = db.get_user_by_email(email)
    plain_password: Optional[str] = None
    is_renewal = False

    if existing_user:
        is_renewal = True
        current_exp = _parse_iso_utc(existing_user.get("expires_at"))
        is_still_active = bool(current_exp and current_exp > now_utc)
        base_dt = current_exp if is_still_active else now_utc
        new_expires_iso = (base_dt + timedelta(days=duration_days)).isoformat()
        existing_plan = str(existing_user.get("plan") or "trial_1d")
        if is_still_active and PLAN_RANK.get(existing_plan, 0) > PLAN_RANK.get(plan_id, 0):
            resolved_plan = existing_plan
        else:
            resolved_plan = plan_id
        current_limit = int(existing_user.get("monthly_job_limit") or 0)
        new_limit = (
            0
            if (existing_user.get("role") == "admin" or current_limit == 0)
            else max(current_limit, order_limit)
        )
        user_record = (
            db.update_user(
                str(existing_user["id"]),
                {
                    "is_active": True,
                    "plan": existing_plan if existing_user.get("role") == "admin" else resolved_plan,
                    "expires_at": None if existing_user.get("role") == "admin" else new_expires_iso,
                    "monthly_job_limit": new_limit,
                },
            )
            or existing_user
        )
    else:
        plain_password = _generate_temp_password(10)
        new_expires_iso = (now_utc + timedelta(days=duration_days)).isoformat()
        new_limit = order_limit
        user_record = db.create_user(
            {
                "email": email,
                "display_name": display_name,
                "password_hash": hash_password(plain_password),
                "role": "user",
                "is_active": True,
                "plan": plan_id,
                "expires_at": new_expires_iso,
                "monthly_job_limit": new_limit,
            }
        )

    paid_iso = now_utc.isoformat()
    db.update_payment_order(
        str(order["id"]),
        {
            "status": "PAID",
            "user_id": user_record.get("id"),
            "is_renewal": is_renewal,
            "bank_tx_id": bank_tx_id or None,
            "transfer_amount": transfer_amount,
            "paid_at": paid_iso,
        },
    )

    email_sent, email_error = send_account_credentials_email(
        to_email=email,
        display_name=display_name,
        plan_name=plan_name,
        order_code=order_code,
        expires_at_iso=None if user_record.get("role") == "admin" else new_expires_iso,
        monthly_job_limit=new_limit,
        plain_password=plain_password,
        is_renewal=is_renewal,
        settings=settings,
    )
    updated_order = (
        db.update_payment_order(
            str(order["id"]),
            {
                "email_sent": email_sent,
                "email_error": email_error,
            },
        )
        or {
            **order,
            "status": "PAID",
            "user_id": user_record.get("id"),
            "is_renewal": is_renewal,
            "bank_tx_id": bank_tx_id or None,
            "transfer_amount": transfer_amount,
            "paid_at": paid_iso,
            "email_sent": email_sent,
            "email_error": email_error,
        }
    )

    source_label = "Admin duyệt 1 chạm" if source == "admin" else "SePay tự động"
    _notify_admin_telegram(
        f"✅ [Sub-Pilot] Kích hoạt thành công ({source_label})!\n"
        f"Mã đơn: {order_code}\n"
        f"Loại: {'Gia hạn' if is_renewal else 'Khách mới'}\n"
        f"Gói: {plan_name} (+{transfer_amount:,}đ)\n"
        f"Email: {email}\n"
        f"Đã gửi mail: {'✅ Có' if email_sent else f'❌ Chưa ({email_error})'}"
    )

    return {
        "order": updated_order,
        "user": attach_user_quota(user_record, db),
        "plain_password": plain_password,
        "is_renewal": is_renewal,
        "email_sent": email_sent,
        "email_error": email_error,
    }


@router.post("/sepay-webhook")
async def sepay_webhook(
    request: Request,
    authorization: Optional[str] = Header(default=None),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """[Dormant until SEPAY_WEBHOOK_SECRET is configured] Auto-verify incoming bank transfer from SePay."""
    settings = get_settings()
    expected_secret = (settings.sepay_webhook_secret or "").strip()
    if not expected_secret:
        raise HTTPException(status_code=503, detail="SEPAY_WEBHOOK_SECRET chưa được cấu hình.")

    provided_token = _extract_sepay_token(authorization)
    if not provided_token or not hmac.compare_digest(provided_token, expected_secret):
        raise HTTPException(status_code=401, detail="Invalid SePay API key.")

    try:
        body: dict[str, Any] = await request.json()
    except Exception as exc:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.") from exc

    transfer_type = str(body.get("transferType") or "").strip().lower()
    if transfer_type and transfer_type != "in":
        return {"success": True, "ignored": "outgoing"}

    bank_tx_id = str(body.get("id") or body.get("referenceCode") or "").strip()
    if bank_tx_id and db.get_payment_order_by_bank_tx(bank_tx_id):
        return {"success": True, "ignored": "duplicate_tx"}

    combined_text = " ".join(
        str(body.get(k) or "") for k in ("content", "description", "code", "referenceCode")
    )
    match = ORDER_CODE_REGEX.search(combined_text)
    if not match:
        return {"success": True, "ignored": "no_order_code"}

    order_code = match.group(1).upper()
    order = db.get_payment_order_by_code(order_code)
    if not order:
        logger.info("SePay webhook order code not found: %s", order_code)
        return {"success": True, "ignored": "order_not_found"}

    if order.get("status") == "PAID":
        return {"success": True, "ignored": "already_paid", "order_code": order_code}

    try:
        transfer_amount = int(round(float(body.get("transferAmount") or 0)))
    except (TypeError, ValueError):
        transfer_amount = 0

    required_amount = int(order.get("amount_vnd") or 0)
    if transfer_amount < required_amount:
        logger.warning(
            "Underpaid order %s: received %d < required %d",
            order_code,
            transfer_amount,
            required_amount,
        )
        _notify_admin_telegram(
            f"⚠️ [Sub-Pilot] Đơn {order_code} chuyển thiếu tiền!\n"
            f"Email: {order.get('email')}\n"
            f"Nhận: {transfer_amount:,}đ / Cần: {required_amount:,}đ"
        )
        return {"success": True, "ignored": "underpaid", "order_code": order_code}

    result = _fulfill_payment_order(
        db=db,
        order=order,
        transfer_amount=transfer_amount,
        bank_tx_id=bank_tx_id,
        settings=settings,
        source="sepay",
    )
    return {
        "success": True,
        "order_code": order_code,
        "is_renewal": result["is_renewal"],
        "email_sent": result["email_sent"],
    }


@router.get("/admin/orders")
def admin_list_payment_orders(
    _admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    """Admin-only list of recent VietQR payment orders."""
    return db.list_payment_orders(limit=100)


@router.post("/admin/orders/{order_id}/approve")
def admin_approve_payment_order(
    order_id: str,
    _admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    """Admin 1-click approval: mark PAID, auto-create/renew account & send Gmail credentials."""
    order = db.get_payment_order_by_id(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng.")
    if order.get("status") == "PAID":
        raise HTTPException(status_code=409, detail="Đơn hàng này đã được duyệt trước đó.")

    return _fulfill_payment_order(
        db=db,
        order=order,
        transfer_amount=int(order.get("amount_vnd") or 0),
        bank_tx_id=f"manual_{order.get('order_code')}",
        settings=get_settings(),
        source="admin",
    )


@router.delete("/admin/orders/{order_id}", status_code=204)
def admin_delete_payment_order(
    order_id: str,
    _admin: dict[str, Any] = Depends(require_admin),
    db: Database = Depends(get_db),
) -> None:
    """Delete an unpaid/expired/spam VietQR order."""
    order = db.get_payment_order_by_id(order_id)
    if not order:
        raise HTTPException(status_code=404, detail="Không tìm thấy đơn hàng.")
    if order.get("status") == "PAID":
        raise HTTPException(status_code=400, detail="Không thể xóa đơn hàng đã thanh toán.")
    db.delete_payment_order(order_id)
