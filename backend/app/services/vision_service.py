import base64
import json
import re
import uuid
from typing import Literal

import httpx
from fastapi import HTTPException, status

from app.config import DEFAULT_GEMINI_MODEL, Settings, normalize_gemini_model
from app.schemas import DetectedIngredient, ScanFridgeResponse
from app.services.ingredient_normalizer import normalize_ingredient

MAX_IMAGE_BYTES = 10 * 1024 * 1024  # 10 MB

ALLOWED_CONTENT_TYPES = {
    "image/jpeg": "image/jpeg",
    "image/jpg": "image/jpeg",
    "image/png": "image/png",
    "image/webp": "image/webp",
}

VISION_PROMPT = """You are inspecting a refrigerator photo to list visible food ingredients.
Rules:
1. List ONLY ingredients that are visibly present in the image.
2. Do NOT invent or guess quantities, weights, expiration dates, freshness, spoilage, or food safety.
3. Use simple common ingredient names (e.g., "Tomato", "Spinach", "Paneer", "Milk", "Egg", "Bell Pepper").
4. Set "confidence" to "high", "medium", or "low", and "confidence_score" as a decimal from 0.0 to 1.0 reflecting visual certainty.
5. Set "uncertain" to true if an item is partially hidden, blurry, far in the back, or inside a container/package whose contents are not 100% clear.
6. Add a short neutral "note" ONLY when uncertain is true (e.g., "Partially hidden behind jar — please confirm" or "Opaque container — verify contents"). Never mention freshness or safety.

Return ONLY valid JSON in this exact format:
{
  "ingredients": [
    {"name": "Tomato", "confidence": "high", "confidence_score": 0.94, "uncertain": false, "note": null},
    {"name": "Yogurt", "confidence": "low", "confidence_score": 0.38, "uncertain": true, "note": "Container label partially visible — please confirm"}
  ]
}"""

CONFIDENCE_DEFAULT_SCORES = {
    "high": 0.92,
    "medium": 0.65,
    "low": 0.35,
}


def validate_image_upload(content: bytes, content_type: str | None, filename: str | None) -> str:
    """Validate file size, MIME type, and actual image magic bytes."""
    if not content:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty. Please choose a JPG, PNG, or WebP fridge photo.",
        )

    if len(content) > MAX_IMAGE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="Image exceeds the 10 MB limit. Please upload a smaller JPG, PNG, or WebP photo.",
        )

    # Detect actual image format from magic bytes first
    detected_mime: str | None = None
    if content.startswith(b"\xff\xd8\xff"):
        detected_mime = "image/jpeg"
    elif content.startswith(b"\x89PNG\r\n\x1a\n"):
        detected_mime = "image/png"
    elif len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        detected_mime = "image/webp"

    if detected_mime is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Invalid image file. Only JPG, PNG, and WebP photos are supported.",
        )

    if content_type:
        normalized_ct = content_type.split(";")[0].strip().lower()
        if normalized_ct not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=f"Unsupported file type '{normalized_ct}'. Please upload a JPG, PNG, or WebP image.",
            )

    if filename and "." in filename:
        ext = filename.rsplit(".", 1)[-1].lower()
        if ext not in {"jpg", "jpeg", "png", "webp"}:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=f"Unsupported file extension '.{ext}'. Please upload a JPG, PNG, or WebP image.",
            )

    return detected_mime


def _parse_ai_json(raw_text: str) -> list[dict]:
    """Extract JSON payload cleanly even if wrapped in markdown fences or surrounding prose."""
    text = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", text)
    if fence_match:
        text = fence_match.group(1).strip()

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        obj_match = re.search(r"\{[\s\S]*\}", text)
        arr_match = re.search(r"\[[\s\S]*\]", text)
        candidate = obj_match.group(0) if obj_match else (arr_match.group(0) if arr_match else "")
        if not candidate:
            raise
        parsed = json.loads(candidate)

    if isinstance(parsed, dict):
        for key in ("ingredients", "items", "detected_ingredients"):
            if isinstance(parsed.get(key), list):
                return parsed[key]
    if isinstance(parsed, list):
        return parsed
    raise ValueError("AI response JSON did not contain an 'ingredients' list.")


def _coerce_confidence_score(raw_score: object, confidence: Literal["high", "medium", "low"]) -> float:
    if isinstance(raw_score, (int, float)) and not isinstance(raw_score, bool):
        val = float(raw_score)
        if val > 1.0 and val <= 100.0:
            val = val / 100.0
        if 0.0 <= val <= 1.0:
            return round(val, 2)
    return CONFIDENCE_DEFAULT_SCORES[confidence]


def _sanitize_detected_items(raw_items: list[dict]) -> list[DetectedIngredient]:
    """Normalize, deduplicate, and enforce uncertainty flags on vision detections."""
    results: list[DetectedIngredient] = []
    seen: set[str] = set()

    for entry in raw_items:
        if not isinstance(entry, dict):
            continue
        raw_name = str(entry.get("name", "")).strip()
        if not raw_name:
            continue
        norm = normalize_ingredient(raw_name)
        if not norm or norm in seen:
            continue
        seen.add(norm)

        raw_conf = str(entry.get("confidence", "medium")).lower().strip()
        confidence: Literal["high", "medium", "low"] = (
            raw_conf if raw_conf in {"high", "medium", "low"} else "medium"
        )
        confidence_score = _coerce_confidence_score(entry.get("confidence_score"), confidence)
        uncertain = bool(entry.get("uncertain", False)) or confidence != "high"
        note = entry.get("note")
        clean_note = str(note).strip() if note else None
        if uncertain and not clean_note:
            clean_note = "Flagged for visual confirmation — please verify in your fridge."

        results.append(
            DetectedIngredient(
                id=str(uuid.uuid4()),
                name=raw_name.title(),
                normalized_name=norm,
                confidence=confidence,
                confidence_score=confidence_score,
                uncertain=uncertain,
                note=clean_note,
                expires_on=None,
            )
        )

    return results


def _build_demo_detections() -> ScanFridgeResponse:
    """Return realistic sample fridge detections in Demo Mode (no AI key required)."""
    sample = [
        {"name": "Tomato", "confidence": "high", "confidence_score": 0.96, "uncertain": False, "note": None},
        {"name": "Onion", "confidence": "high", "confidence_score": 0.94, "uncertain": False, "note": None},
        {"name": "Spinach", "confidence": "high", "confidence_score": 0.91, "uncertain": False, "note": None},
        {"name": "Paneer", "confidence": "high", "confidence_score": 0.90, "uncertain": False, "note": None},
        {"name": "Bell Pepper", "confidence": "high", "confidence_score": 0.93, "uncertain": False, "note": None},
        {"name": "Garlic", "confidence": "high", "confidence_score": 0.89, "uncertain": False, "note": None},
        {"name": "Milk", "confidence": "high", "confidence_score": 0.92, "uncertain": False, "note": None},
        {"name": "Egg", "confidence": "high", "confidence_score": 0.95, "uncertain": False, "note": None},
        {
            "name": "Yogurt",
            "confidence": "low",
            "confidence_score": 0.38,
            "uncertain": True,
            "note": "Opaque container lid — please confirm contents before searching",
        },
        {
            "name": "Green Chili",
            "confidence": "medium",
            "confidence_score": 0.64,
            "uncertain": True,
            "note": "Partially obscured in drawer — please confirm",
        },
    ]
    return ScanFridgeResponse(
        mode="demo",
        provider="demo-mode",
        is_demo=True,
        notice=(
            "Demo Mode is active because no AI vision API key is configured on the server. "
            "Sample ingredients are shown below so you can test editing, matching, and meal planning."
        ),
        ingredients=_sanitize_detected_items(sample),
    )


GEMINI_FALLBACK_MODELS = (DEFAULT_GEMINI_MODEL, "gemini-3.5-flash")


def _extract_gemini_error_message(response: httpx.Response) -> str | None:
    try:
        err_msg = response.json().get("error", {}).get("message")
        if isinstance(err_msg, str) and err_msg.strip():
            return err_msg.strip()
    except Exception:
        pass
    return None


def _is_retired_gemini_model_error(status_code: int, err_msg: str | None) -> bool:
    if status_code != 404 or not err_msg:
        return False
    lowered = err_msg.lower()
    return "no longer available" in lowered or "deprecated" in lowered


async def _scan_with_gemini(content: bytes, mime_type: str, settings: Settings) -> ScanFridgeResponse:
    encoded = base64.b64encode(content).decode("utf-8")
    payload = {
        "contents": [
            {
                "parts": [
                    {"text": VISION_PROMPT},
                    {"inline_data": {"mime_type": mime_type, "data": encoded}},
                ]
            }
        ],
        "generationConfig": {
            "temperature": 0.1,
            "responseMimeType": "application/json",
            "responseSchema": {
                "type": "OBJECT",
                "properties": {
                    "ingredients": {
                        "type": "ARRAY",
                        "items": {
                            "type": "OBJECT",
                            "properties": {
                                "name": {"type": "STRING"},
                                "confidence": {"type": "STRING", "enum": ["high", "medium", "low"]},
                                "confidence_score": {"type": "NUMBER"},
                                "uncertain": {"type": "BOOLEAN"},
                                "note": {"type": "STRING", "nullable": True},
                            },
                            "required": ["name", "confidence", "uncertain"],
                        },
                    }
                },
                "required": ["ingredients"],
            },
        },
    }

    primary_model = normalize_gemini_model(settings.gemini_model)
    candidate_models = [primary_model]
    for fallback in GEMINI_FALLBACK_MODELS:
        if fallback not in candidate_models:
            candidate_models.append(fallback)

    response: httpx.Response | None = None
    used_model = primary_model
    async with httpx.AsyncClient(timeout=35.0) as client:
        for idx, model in enumerate(candidate_models):
            used_model = model
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
            response = await client.post(url, params={"key": settings.gemini_api_key}, json=payload)
            if response.status_code < 400:
                break
            err_msg = _extract_gemini_error_message(response)
            has_next = idx + 1 < len(candidate_models)
            if has_next and _is_retired_gemini_model_error(response.status_code, err_msg):
                continue
            detail = (
                f"Vision AI request failed (Gemini HTTP {response.status_code}): "
                f"{err_msg.rstrip('.')}. Check your GEMINI_API_KEY and model name."
                if err_msg
                else f"Vision AI request failed (Gemini HTTP {response.status_code}). "
                "Check your GEMINI_API_KEY and model name."
            )
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=detail)

    assert response is not None

    data = response.json()
    try:
        candidates = data.get("candidates") or []
        if not candidates:
            block_reason = data.get("promptFeedback", {}).get("blockReason")
            raise ValueError(
                f"Gemini returned no candidates ({block_reason or 'empty response'})."
            )
        parts = candidates[0].get("content", {}).get("parts") or []
        text_parts = [p["text"] for p in parts if isinstance(p, dict) and p.get("text")]
        if not text_parts:
            finish_reason = candidates[0].get("finishReason")
            raise ValueError(f"Gemini returned no text output (finishReason={finish_reason}).")
        raw_items = _parse_ai_json("\n".join(text_parts))
        ingredients = _sanitize_detected_items(raw_items)
    except (KeyError, IndexError, TypeError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not parse ingredients from the AI vision response: {exc}",
        ) from exc

    return ScanFridgeResponse(
        mode="ai",
        provider=f"gemini:{used_model}",
        is_demo=False,
        notice=None,
        ingredients=ingredients,
    )


async def _scan_with_openai(content: bytes, mime_type: str, settings: Settings) -> ScanFridgeResponse:
    encoded = base64.b64encode(content).decode("utf-8")
    url = "https://api.openai.com/v1/chat/completions"
    payload = {
        "model": settings.openai_model,
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
        "messages": [
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": VISION_PROMPT},
                    {
                        "type": "image_url",
                        "image_url": {"url": f"data:{mime_type};base64,{encoded}"},
                    },
                ],
            }
        ],
    }

    headers = {"Authorization": f"Bearer {settings.openai_api_key}"}
    async with httpx.AsyncClient(timeout=35.0) as client:
        response = await client.post(url, headers=headers, json=payload)

    if response.status_code >= 400:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Vision AI request failed (OpenAI HTTP {response.status_code}). Check your OPENAI_API_KEY and model name.",
        )

    data = response.json()
    try:
        raw_text = data["choices"][0]["message"]["content"]
        raw_items = _parse_ai_json(raw_text)
        ingredients = _sanitize_detected_items(raw_items)
    except (KeyError, IndexError, ValueError, json.JSONDecodeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not parse ingredients from the AI vision response: {exc}",
        ) from exc

    return ScanFridgeResponse(
        mode="ai",
        provider=f"openai:{settings.openai_model}",
        is_demo=False,
        notice=None,
        ingredients=ingredients,
    )


async def scan_fridge_image(
    content: bytes,
    content_type: str | None,
    filename: str | None,
    settings: Settings,
) -> ScanFridgeResponse:
    """Validate image upload and route to configured Vision AI provider or Demo Mode."""
    mime_type = validate_image_upload(content, content_type, filename)

    provider = settings.ai_provider
    has_gemini = bool(settings.gemini_api_key)
    has_openai = bool(settings.openai_api_key)

    try:
        if provider == "gemini" or (provider == "auto" and has_gemini):
            if not has_gemini:
                return _build_demo_detections()
            return await _scan_with_gemini(content, mime_type, settings)

        if provider == "openai" or (provider == "auto" and has_openai):
            if not has_openai:
                return _build_demo_detections()
            return await _scan_with_openai(content, mime_type, settings)
    except httpx.RequestError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Network error contacting vision AI service: {exc}",
        ) from exc

    return _build_demo_detections()
