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
