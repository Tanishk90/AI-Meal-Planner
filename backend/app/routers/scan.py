from datetime import date
from typing import Literal

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.models import FridgeIngredient
from app.schemas import (
    FridgeIngredientOut,
    FridgeIngredientPatchRequest,
    FridgeInventoryResponse,
    FridgeInventorySaveRequest,
    ScanFridgeResponse,
)
from app.services.ingredient_normalizer import normalize_ingredient
from app.services.vision_service import scan_fridge_image

router = APIRouter(prefix="/api", tags=["scan"])

EXPIRING_SOON_DAYS = 3


def _build_fridge_item_out(row: FridgeIngredient, today: date) -> FridgeIngredientOut:
    days_until: int | None = None
    is_expiring_soon = False
    if row.expires_on is not None:
        days_until = (row.expires_on - today).days
        is_expiring_soon = days_until <= EXPIRING_SOON_DAYS

    raw_conf = row.confidence if row.confidence in {"high", "medium", "low"} else "high"
    conf: Literal["high", "medium", "low"] = raw_conf  # type: ignore[assignment]

    return FridgeIngredientOut(
        id=row.id,
        name=row.name,
        normalized_name=row.normalized_name,
        confidence=conf,
        confidence_score=row.confidence_score,
        uncertain=row.uncertain,
        note=row.note,
        expires_on=row.expires_on,
        days_until_expiry=days_until,
        is_expiring_soon=is_expiring_soon,
        source=row.source,
        created_at=row.created_at,
        updated_at=row.updated_at,
    )


def _build_inventory_response(db: Session) -> FridgeInventoryResponse:
    today = date.today()
    rows = db.query(FridgeIngredient).all()
    items = [_build_fridge_item_out(row, today) for row in rows]
    items.sort(
        key=lambda item: (
            0 if item.is_expiring_soon else 1,
            item.days_until_expiry if item.days_until_expiry is not None else 9999,
            0 if item.uncertain else 1,
            item.name.lower(),
        )
    )
    return FridgeInventoryResponse(
        total_items=len(items),
        needs_review_count=sum(1 for i in items if i.uncertain),
        expiring_soon_count=sum(1 for i in items if i.is_expiring_soon),
        items=items,
    )


@router.post("/scan-fridge", response_model=ScanFridgeResponse)
async def scan_fridge(
    file: UploadFile = File(...),
    settings: Settings = Depends(get_settings),
) -> ScanFridgeResponse:
    """Accept a JPG, PNG, or WebP fridge photo and return detected ingredients."""
    content = await file.read()
    return await scan_fridge_image(
        content=content,
        content_type=file.content_type,
        filename=file.filename,
        settings=settings,
    )


@router.get("/fridge-ingredients", response_model=FridgeInventoryResponse)
def get_fridge_ingredients(db: Session = Depends(get_db)) -> FridgeInventoryResponse:
    """List persisted confirmed fridge ingredients from PostgreSQL."""
    return _build_inventory_response(db)


@router.put("/fridge-ingredients", response_model=FridgeInventoryResponse)
def save_fridge_ingredients(
    payload: FridgeInventorySaveRequest,
    db: Session = Depends(get_db),
) -> FridgeInventoryResponse:
    """Persist the user's confirmed fridge ingredient list (deduplicated by normalized name)."""
    deduped: dict[str, tuple] = {}
    for entry in payload.ingredients:
        clean_name = entry.name.strip()
        norm = normalize_ingredient(clean_name)
        if not clean_name or not norm:
            continue
        if norm not in deduped:
            deduped[norm] = (clean_name, entry)

    existing_rows = {row.normalized_name: row for row in db.query(FridgeIngredient).all()}

    # Remove rows no longer in confirmed inventory
    for norm, row in list(existing_rows.items()):
        if norm not in deduped:
            db.delete(row)

    # Insert new or update existing rows
    for norm, (clean_name, entry) in deduped.items():
        existing = existing_rows.get(norm)
        if existing:
            existing.name = clean_name
            existing.confidence = entry.confidence
            existing.confidence_score = entry.confidence_score
            existing.uncertain = entry.uncertain
            existing.note = entry.note
            existing.expires_on = entry.expires_on
            existing.source = entry.source
        else:
            db.add(
                FridgeIngredient(
                    name=clean_name,
                    normalized_name=norm,
                    confidence=entry.confidence,
                    confidence_score=entry.confidence_score,
                    uncertain=entry.uncertain,
                    note=entry.note,
                    expires_on=entry.expires_on,
                    source=entry.source,
                )
            )

    db.commit()
    return _build_inventory_response(db)


@router.patch("/fridge-ingredients/{item_id}", response_model=FridgeIngredientOut)
def update_fridge_ingredient(
    item_id: int,
    payload: FridgeIngredientPatchRequest,
    db: Session = Depends(get_db),
) -> FridgeIngredientOut:
    """Update a single saved fridge ingredient's name, confirmation, or user-set expiry date."""
    row = db.query(FridgeIngredient).filter(FridgeIngredient.id == item_id).first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Fridge ingredient not found."
        )

    if payload.name is not None:
        clean_name = payload.name.strip()
        norm = normalize_ingredient(clean_name)
        if not clean_name or not norm:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Ingredient name cannot be empty.",
            )
        conflict = (
            db.query(FridgeIngredient)
            .filter(FridgeIngredient.normalized_name == norm, FridgeIngredient.id != item_id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"An item matching '{clean_name}' is already in your fridge inventory.",
            )
        row.name = clean_name
        row.normalized_name = norm

    if payload.uncertain is not None:
        row.uncertain = payload.uncertain
        if not payload.uncertain and row.confidence != "high":
            row.confidence = "high"
            row.confidence_score = 1.0
            if payload.note is None:
                row.note = None

    if payload.note is not None:
        row.note = payload.note.strip() or None

    if payload.clear_expiry:
        row.expires_on = None
    elif payload.expires_on is not None:
        row.expires_on = payload.expires_on

    db.commit()
    db.refresh(row)
    return _build_fridge_item_out(row, date.today())


@router.delete("/fridge-ingredients/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_fridge_ingredient(item_id: int, db: Session = Depends(get_db)) -> None:
    """Remove a single saved fridge ingredient."""
    row = db.query(FridgeIngredient).filter(FridgeIngredient.id == item_id).first()
    if not row:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Fridge ingredient not found."
        )
    db.delete(row)
    db.commit()
