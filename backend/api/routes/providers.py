"""Downloader provider priority & active toggle endpoints."""

from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from backend.core.auth import get_current_user
from backend.core.database import Database, get_db

router = APIRouter(prefix="/providers", tags=["providers"])


class ProviderUpdateRequest(BaseModel):
    priority: Optional[int] = Field(default=None, ge=1, le=99)
    is_active: Optional[bool] = None
    cooldown_seconds: Optional[int] = Field(default=None, ge=0, le=120)


class ProviderReorderItem(BaseModel):
    id: str
    priority: int = Field(..., ge=1, le=99)


class ProviderReorderRequest(BaseModel):
    items: list[ProviderReorderItem] = Field(..., min_length=1)


@router.get("")
def list_providers(
    _current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    return db.list_providers()


@router.patch("/{provider_id}")
def update_provider(
    provider_id: str,
    payload: ProviderUpdateRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> dict[str, Any]:
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin role required to modify global providers")
    updates = payload.model_dump(exclude_none=True)
    if not updates:
        raise HTTPException(status_code=400, detail="No fields provided for update")

    updated = db.update_provider(provider_id, updates)
    if not updated:
        raise HTTPException(status_code=404, detail="Provider not found")
    return updated


@router.put("/reorder")
def reorder_providers(
    payload: ProviderReorderRequest,
    current_user: dict[str, Any] = Depends(get_current_user),
    db: Database = Depends(get_db),
) -> list[dict[str, Any]]:
    if current_user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin role required to reorder global providers")
    for item in payload.items:
        db.update_provider(item.id, {"priority": item.priority})
    return db.list_providers()
