def _valid_png_bytes() -> bytes:
    # Minimal valid 1x1 PNG header + bytes
    return (
        b"\x89PNG\r\n\x1a\n"
        b"\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01\x08\x02\x00\x00\x00\x90wS\xde"
        b"\x00\x00\x00\x0cIDATx\x9cc`\x00\x00\x00\x02\x00\x01\xe2!\xbc3"
        b"\x00\x00\x00\x00IEND\xaeB`\x82"
    )


def _valid_jpeg_bytes() -> bytes:
    return b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"


def _valid_webp_bytes() -> bytes:
    return b"RIFF\x18\x00\x00\x00WEBP" + b"\x00" * 16


def test_health_endpoint_reports_demo_mode_without_api_key(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["mode"] == "demo"
    assert body["ai_configured"] is False


def test_scan_fridge_demo_mode_and_uncertain_flags(client):
    resp = client.post(
        "/api/scan-fridge",
        files={"file": ("fridge.png", _valid_png_bytes(), "image/png")},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["is_demo"] is True
    assert data["mode"] == "demo"
    assert len(data["ingredients"]) >= 5
    # Verify uncertain items are explicitly flagged for user review
    assert any(item["uncertain"] is True for item in data["ingredients"])


def test_scan_fridge_rejects_invalid_file_upload(client):
    # Text file pretending to be an image
    resp = client.post(
        "/api/scan-fridge",
        files={"file": ("notes.txt", b"not an image", "text/plain")},
    )
    assert resp.status_code == 415

    # Spoofed .jpg extension with non-JPEG magic bytes
    spoof_resp = client.post(
        "/api/scan-fridge",
        files={"file": ("fake.jpg", b"not really a jpeg", "image/jpeg")},
    )
    assert spoof_resp.status_code == 415

    # Empty file
    empty_resp = client.post(
        "/api/scan-fridge",
        files={"file": ("empty.jpg", b"", "image/jpeg")},
    )
    assert empty_resp.status_code == 400


def test_scan_fridge_accepts_jpg_and_webp(client):
    jpg_resp = client.post(
        "/api/scan-fridge",
        files={"file": ("fridge.jpg", _valid_jpeg_bytes(), "image/jpeg")},
    )
    assert jpg_resp.status_code == 200

    webp_resp = client.post(
        "/api/scan-fridge",
        files={"file": ("fridge.webp", _valid_webp_bytes(), "image/webp")},
    )
    assert webp_resp.status_code == 200


def test_scan_fridge_handles_ai_provider_failure_gracefully(db_session, monkeypatch):
    import httpx
    from fastapi.testclient import TestClient
    from app.config import Settings, get_settings
    from app.database import get_db
    from app.main import create_app

    class DummyResponse:
        status_code = 401

        def json(self):
            return {"error": {"message": "Invalid API key"}}

    async def fake_post(self, *args, **kwargs):
        return DummyResponse()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    test_settings = Settings(
        database_url="sqlite://",
        frontend_origins=["http://localhost:3000"],
        ai_provider="gemini",
        gemini_api_key="invalid-test-key",
        auto_init_db=False,
    )
    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as ai_client:
        resp = ai_client.post(
            "/api/scan-fridge",
            files={"file": ("fridge.png", _valid_png_bytes(), "image/png")},
        )
    assert resp.status_code == 502
    assert "GEMINI_API_KEY" in resp.json()["detail"]


def test_match_recipes_endpoint_and_recipe_detail(client):
    resp = client.post(
        "/api/recipes/match",
        json={
            "ingredients": ["Paneer", "Spinach", "Onion", "Tomato", "Garlic"],
            "vegetarian_only": True,
            "max_cooking_time": 30,
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_results"] > 0
    first_recipe = data["recipes"][0]
    assert "match_score" in first_recipe
    assert "missing_ingredients" in first_recipe

    detail_resp = client.get(f"/api/recipes/{first_recipe['id']}")
    assert detail_resp.status_code == 200
    detail = detail_resp.json()
    assert len(detail["ingredients"]) > 0
    assert len(detail["instructions"]) > 0


def test_save_recipe_and_weekly_planner_and_shopping_list_flow(client):
    # Pick a recipe
    recipes_resp = client.get("/api/recipes")
    assert recipes_resp.status_code == 200
    recipes = recipes_resp.json()
    assert len(recipes) >= 30
    recipe_id = recipes[0]["id"]

    # Save recipe
    save_resp = client.post(f"/api/recipes/{recipe_id}/save")
    assert save_resp.status_code == 200
    assert save_resp.json()["is_saved"] is True

    saved_list = client.get("/api/saved-recipes").json()
    assert any(item["recipe_id"] == recipe_id for item in saved_list)

    # Add to weekly meal plan
    plan_resp = client.post(
        "/api/meal-plan",
        json={"day_of_week": "Tuesday", "meal_slot": "dinner", "recipe_id": recipe_id},
    )
    assert plan_resp.status_code == 201
    entry_id = plan_resp.json()["id"]

    # Fetch meal plan
    meal_plan = client.get("/api/meal-plan").json()
    assert len(meal_plan) == 1
    assert meal_plan[0]["day_of_week"] == "Tuesday"
    assert meal_plan[0]["meal_slot"] == "dinner"

    # Generate combined shopping list
    shop_resp = client.post(
        "/api/meal-plan/shopping-list",
        json={"available_ingredients": []},
    )
    assert shop_resp.status_code == 200
    shop_data = shop_resp.json()
    assert shop_data["total_planned_meals"] == 1
    assert shop_data["total_items"] > 0

    # Delete meal plan entry and unsave
    del_resp = client.delete(f"/api/meal-plan/{entry_id}")
    assert del_resp.status_code == 204
    unsave_resp = client.delete(f"/api/recipes/{recipe_id}/save")
    assert unsave_resp.status_code == 200
    assert unsave_resp.json()["is_saved"] is False


def test_scan_fridge_gemini_success_parses_confidence_and_never_invents_expiry(db_session, monkeypatch):
    import httpx
    from fastapi.testclient import TestClient
    from app.config import Settings, get_settings
    from app.database import get_db
    from app.main import create_app

    class GeminiSuccessResponse:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        '```json\n'
                                        '{"ingredients": ['
                                        '{"name": "Cherry Tomatoes", "confidence": "high", "confidence_score": 0.96, "uncertain": false, "note": null},'
                                        '{"name": "Curd", "confidence": "low", "confidence_score": 0.41, "uncertain": true, "note": "Opaque tub"}'
                                        "]}\n"
                                        "```"
                                    )
                                }
                            ]
                        }
                    }
                ]
            }

    async def fake_post(self, *args, **kwargs):
        return GeminiSuccessResponse()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    test_settings = Settings(
        database_url="sqlite://",
        frontend_origins=["http://localhost:3000"],
        ai_provider="gemini",
        gemini_api_key="test-gemini-key",
        auto_init_db=False,
    )
    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as ai_client:
        resp = ai_client.post(
            "/api/scan-fridge",
            files={"file": ("fridge.png", _valid_png_bytes(), "image/png")},
        )
    assert resp.status_code == 200
    body = resp.json()
    assert body["mode"] == "ai"
    assert body["is_demo"] is False
    assert len(body["ingredients"]) == 2
    assert body["ingredients"][0]["normalized_name"] == "tomato"
    assert body["ingredients"][0]["confidence_score"] == 0.96
    assert body["ingredients"][0]["expires_on"] is None
    assert body["ingredients"][1]["normalized_name"] == "yogurt"
    assert body["ingredients"][1]["uncertain"] is True


def test_fridge_inventory_crud_persistence_and_expiry_flags(client):
    from datetime import date, timedelta

    soon_date = (date.today() + timedelta(days=2)).isoformat()
    later_date = (date.today() + timedelta(days=10)).isoformat()

    save_resp = client.put(
        "/api/fridge-ingredients",
        json={
            "ingredients": [
                {
                    "name": "Baby Spinach",
                    "confidence": "high",
                    "confidence_score": 0.93,
                    "uncertain": False,
                    "expires_on": soon_date,
                    "source": "demo",
                },
                {
                    "name": "Spinach Leaves",
                    "confidence": "high",
                    "confidence_score": 0.9,
                    "uncertain": False,
                    "expires_on": soon_date,
                    "source": "demo",
                },
                {
                    "name": "Yogurt",
                    "confidence": "low",
                    "confidence_score": 0.38,
                    "uncertain": True,
                    "note": "Opaque container",
                    "expires_on": later_date,
                    "source": "demo",
                },
            ]
        },
    )
    assert save_resp.status_code == 200
    saved = save_resp.json()
    # Baby Spinach and Spinach Leaves deduplicate on normalized_name == "spinach"
    assert saved["total_items"] == 2
    assert saved["expiring_soon_count"] == 1
    assert saved["needs_review_count"] == 1
    assert saved["items"][0]["normalized_name"] == "spinach"
    assert saved["items"][0]["is_expiring_soon"] is True
    assert saved["items"][0]["days_until_expiry"] == 2

    # Verify persistence across GET
    get_resp = client.get("/api/fridge-ingredients")
    assert get_resp.status_code == 200
    assert get_resp.json()["total_items"] == 2

    yogurt_item = next(i for i in get_resp.json()["items"] if i["normalized_name"] == "yogurt")
    patch_resp = client.patch(
        f"/api/fridge-ingredients/{yogurt_item['id']}",
        json={"uncertain": False, "expires_on": soon_date},
    )
    assert patch_resp.status_code == 200
    patched = patch_resp.json()
    assert patched["uncertain"] is False
    assert patched["confidence"] == "high"
    assert patched["is_expiring_soon"] is True

    del_resp = client.delete(f"/api/fridge-ingredients/{yogurt_item['id']}")
    assert del_resp.status_code == 204
    assert client.get("/api/fridge-ingredients").json()["total_items"] == 1


def test_match_recipes_prioritizes_expiring_ingredients_via_api(client):
    from datetime import date, timedelta

    tomorrow = (date.today() + timedelta(days=1)).isoformat()
    client.put(
        "/api/fridge-ingredients",
        json={
            "ingredients": [
                {
                    "name": "Spinach",
                    "confidence": "high",
                    "uncertain": False,
                    "expires_on": tomorrow,
                    "source": "manual",
                },
                {
                    "name": "Tomato",
                    "confidence": "high",
                    "uncertain": False,
                    "source": "manual",
                },
            ]
        },
    )

    resp = client.post(
        "/api/recipes/match",
        json={
            "ingredients": [],
            "use_saved_inventory": True,
            "prioritize_expiring": True,
            "vegetarian_only": True,
        },
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "Spinach" in body["expiring_soon_ingredients"]
    assert body["total_results"] > 0
    assert body["recipes"][0]["expiring_match_count"] >= 1
    assert "Spinach" in body["recipes"][0]["expiring_ingredients_used"]


def test_shopping_list_subtracts_saved_db_fridge_ingredients(client):
    # Save Spinach and Tomato in DB fridge inventory
    client.put(
        "/api/fridge-ingredients",
        json={
            "ingredients": [
                {"name": "Spinach", "confidence": "high", "uncertain": False, "source": "manual"},
                {"name": "Tomato", "confidence": "high", "uncertain": False, "source": "manual"},
            ]
        },
    )

    # Plan Palak Paneer
    recipes = client.get("/api/recipes").json()
    palak = next(r for r in recipes if r["slug"] == "palak-paneer")
    client.post(
        "/api/meal-plan",
        json={"day_of_week": "Wednesday", "meal_slot": "dinner", "recipe_id": palak["id"]},
    )

    # Without include_saved_fridge (legacy caller behavior), Spinach and Tomato stay in list
    legacy_resp = client.post(
        "/api/meal-plan/shopping-list",
        json={"available_ingredients": []},
    ).json()
    legacy_norms = {item["normalized_name"] for item in legacy_resp["items"]}
    assert "spinach" in legacy_norms
    assert "tomato" in legacy_norms

    # With include_saved_fridge=True, DB fridge items are automatically excluded
    synced_resp = client.post(
        "/api/meal-plan/shopping-list",
        json={"available_ingredients": [], "include_saved_fridge": True},
    ).json()
    synced_norms = {item["normalized_name"] for item in synced_resp["items"]}
    assert synced_resp["fridge_items_used"] == 2
    assert "spinach" not in synced_norms
    assert "tomato" not in synced_norms
    assert "paneer" in synced_norms


def test_cors_allows_vercel_origins_and_normalized_custom_origins(db_session):
    from fastapi.testclient import TestClient
    from app.config import Settings, get_settings, parse_frontend_origins
    from app.database import get_db
    from app.main import create_app

    parsed = parse_frontend_origins(' "https://custom-kitchen.com/", https://app.example.org ')
    assert parsed == ["https://custom-kitchen.com", "https://app.example.org"]

    test_settings = Settings(
        database_url="sqlite://",
        frontend_origins=parsed,
        allow_vercel_origins=True,
        auto_init_db=False,
    )
    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as cors_client:
        # Vercel preview URL preflight
        vercel_origin = "https://ai-meal-planner-git-main-tanishk.vercel.app"
        pre = cors_client.options(
            "/api/recipes",
            headers={
                "Origin": vercel_origin,
                "Access-Control-Request-Method": "GET",
            },
        )
        assert pre.status_code == 200
        assert pre.headers.get("access-control-allow-origin") == vercel_origin

        # Custom origin normalized without trailing slash
        custom_pre = cors_client.options(
            "/api/recipes",
            headers={
                "Origin": "https://custom-kitchen.com",
                "Access-Control-Request-Method": "GET",
            },
        )
        assert custom_pre.status_code == 200
        assert custom_pre.headers.get("access-control-allow-origin") == "https://custom-kitchen.com"


def test_gemini_model_normalization_and_retired_model_fallback(db_session, monkeypatch):
    import httpx
    from fastapi.testclient import TestClient
    from app.config import DEFAULT_GEMINI_MODEL, Settings, get_settings, normalize_gemini_model
    from app.database import get_db
    from app.main import create_app

    assert DEFAULT_GEMINI_MODEL == "gemini-3.5-flash-lite"
    assert normalize_gemini_model("models/gemini-3.5-flash-lite") == "gemini-3.5-flash-lite"
    assert normalize_gemini_model('  "gemini-3.5-flash"  ') == "gemini-3.5-flash"
    assert normalize_gemini_model("") == "gemini-3.5-flash-lite"

    called_urls: list[str] = []

    class Deprecated404Response:
        status_code = 404

        def json(self):
            return {
                "error": {
                    "message": (
                        "This model models/gemini-2.5-flash is no longer available to new users. "
                        "Please update your code to use models/gemini-3.5-flash-lite."
                    )
                }
            }

    class SuccessResponse:
        status_code = 200

        def json(self):
            return {
                "candidates": [
                    {
                        "content": {
                            "parts": [
                                {
                                    "text": (
                                        '{"ingredients": [{"name": "Tomato", "confidence": "high", '
                                        '"confidence_score": 0.95, "uncertain": false, "note": null}]}'
                                    )
                                }
                            ]
                        }
                    }
                ]
            }

    async def fake_post(self, url, *args, **kwargs):
        called_urls.append(url)
        if "gemini-2.5-flash" in url:
            return Deprecated404Response()
        return SuccessResponse()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    test_settings = Settings(
        database_url="sqlite://",
        frontend_origins=["http://localhost:3000"],
        ai_provider="gemini",
        gemini_api_key="test-gemini-key",
        gemini_model="models/gemini-2.5-flash",
        auto_init_db=False,
    )
    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as ai_client:
        resp = ai_client.post(
            "/api/scan-fridge",
            files={"file": ("fridge.png", _valid_png_bytes(), "image/png")},
        )

    assert resp.status_code == 200
    body = resp.json()
    assert body["provider"] == "gemini:gemini-3.5-flash-lite"
    assert len(called_urls) == 2
    assert called_urls[0].endswith("/models/gemini-2.5-flash:generateContent")
    assert called_urls[1].endswith("/models/gemini-3.5-flash-lite:generateContent")


def test_gemini_non_retired_404_surfaces_error(db_session, monkeypatch):
    import httpx
    from fastapi.testclient import TestClient
    from app.config import Settings, get_settings
    from app.database import get_db
    from app.main import create_app

    called_urls: list[str] = []

    class NotFoundResponse:
        status_code = 404

        def json(self):
            return {"error": {"message": "models/typo-model is not found for API version v1beta."}}

    async def fake_post(self, url, *args, **kwargs):
        called_urls.append(url)
        return NotFoundResponse()

    monkeypatch.setattr(httpx.AsyncClient, "post", fake_post)

    test_settings = Settings(
        database_url="sqlite://",
        frontend_origins=["http://localhost:3000"],
        ai_provider="gemini",
        gemini_api_key="test-gemini-key",
        gemini_model="typo-model",
        auto_init_db=False,
    )
    app = create_app(settings_override=test_settings)
    app.dependency_overrides[get_db] = lambda: (yield db_session)
    app.dependency_overrides[get_settings] = lambda: test_settings

    with TestClient(app) as ai_client:
        resp = ai_client.post(
            "/api/scan-fridge",
            files={"file": ("fridge.png", _valid_png_bytes(), "image/png")},
        )

    assert resp.status_code == 502
    assert len(called_urls) == 1
    assert "typo-model" in resp.json()["detail"]
