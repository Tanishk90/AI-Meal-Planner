from fastapi import APIRouter, Depends, File, UploadFile

from app.config import Settings, get_settings
from app.schemas import ScanFridgeResponse
from app.services.vision_service import scan_fridge_image

router = APIRouter(prefix="/api", tags=["scan"])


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
