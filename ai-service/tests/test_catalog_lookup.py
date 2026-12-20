"""Catalog questions use authenticated current records and preserve reference lookups."""

import json
from pathlib import Path
from unittest.mock import Mock

import httpx
import pytest

from rag_app.catalog_lookup import FIELDS, CatalogGateway, catalog_question
from rag_app.config import Settings
from rag_app.domain import ChatRequest
from rag_app.retrieval import fold
from rag_app.service import ChatService

PHO = {
    "id": 123, "code": "WEB_PHO", "nameVi": "Phở bò chín", "catalogUse": "estimate",
    "householdUnitLabel": "1 tô", "energyKcal": 372.29, "netCarbG": 52.1,
    "totalCarbG": 53.0, "proteinG": 19.42, "sodiumMg": None,
}


@pytest.fixture
def chat():
    cfg = Settings(_env_file=None, food_api_base_url="http://catalog.test/api/")
    provider = Mock()
    calls = []
    rows = [dict(PHO)]
    status = [200]

    def upstream(request):
        calls.append(request)
        assert request.url.path == "/api/foods/search"
        assert request.headers["Authorization"] == "Bearer fixture"
        return httpx.Response(status[0], json={"content": rows})

    service = ChatService(cfg, Mock(), provider)
    service.catalog = CatalogGateway(cfg, transport=httpx.MockTransport(upstream))

    def ask(message, session=None, authorization="Bearer fixture"):
        return service.chat(ChatRequest(message=message, session_id=session, save_history=False),
                            "fixture-owner", authorization)

    return ask, provider, calls, rows, status


def test_exact_web_dish_uses_catalog_per_serving_and_no_model(chat):
    ask, provider, calls, rows, _ = chat
    first = ask("Món phở bò chín trong danh mục NutriGuide có bao nhiêu calo?")
    assert first.status == "answered" and "372,29 kcal" in first.answer
    assert "1 tô" in first.answer and "Food Catalog NutriGuide" in first.answer
    assert first.catalog_result["item"]["code"] == "WEB_PHO"
    assert first.food_result is None and first.answer_origin == "static"
    assert calls[0].url.params["keyword"] == "phở bò chín"
    # A follow-up reads the current catalog rather than the previous stored values.
    rows[0]["proteinG"] = 20.25
    next_turn = ask("Vậy còn protein?", first.session_id)
    assert "20,25 g" in next_turn.answer and next_turn.catalog_result["selected_id"] == 123
    assert len(calls) == 2
    weighed = ask("Vậy 100g bao nhiêu kcal?", next_turn.session_id)
    assert weighed.status == "needs_clarification" and "372,29 kcal" in weighed.answer
    assert not provider.plan_food.called and not provider.generate_food.called


def test_portion_conversion_and_unknown_cooked_weight(chat):
    ask, _, _, rows, _ = chat
    doubled = ask("2 suất phở bò chín trên web có bao nhiêu kcal và carb?")
    assert "744,58 kcal" in doubled.answer and "104,2 g" in doubled.answer
    unknown = ask("100 g phở bò chín trong danh mục NutriGuide có bao nhiêu kcal?")
    assert unknown.status == "needs_clarification" and "1 suất" in unknown.answer
    rows[0]["standardServingCookedG"] = 400
    weighed = ask("100 g phở bò chín trong danh mục NutriGuide có bao nhiêu kcal?")
    assert weighed.status == "answered" and "93,07 kcal" in weighed.answer
    missing = ask("Phở bò chín trên web có bao nhiêu natri?")
    assert "chưa có dữ liệu" in missing.answer and "0 mg" not in missing.answer


def test_ambiguous_name_choice_and_archived_selection(chat):
    ask, _, _, rows, _ = chat
    rows.append({**PHO, "id": 124, "nameVi": "Phở bò thăn", "code": "WEB_PHO_THAn"})
    result = ask("Món phở bò trên web có bao nhiêu calo?")
    assert result.status == "needs_clarification" and len(result.catalog_result["candidates"]) == 2
    choice = result.catalog_result["candidates"][1]
    chosen = ask(choice["name"], result.session_id)
    assert chosen.status == "answered" and chosen.catalog_result["selected_id"] == 124
    rows[1]["catalogUse"] = "reserve"
    gone = ask("Món này bao nhiêu protein?", chosen.session_id)
    assert gone.status == "needs_clarification"
    assert gone.catalog_result["selected_id"] is None


def test_catalog_unavailable_does_not_fall_back_to_file(chat):
    ask, provider, calls, _, status = chat
    status[0] = 503
    response = ask("Món phở bò chín trong danh mục NutriGuide có bao nhiêu calo?")
    assert response.status == "integration_required" and response.food_result is None
    assert "73" not in response.answer and "456" not in response.answer
    response = ask("Món phở bò chín trên web bao nhiêu kcal?", authorization=None)
    assert response.status == "integration_required" and len(calls) == 1
    assert not provider.plan_food.called


def test_reference_food_and_published_portion_remain_independent(chat):
    ask, _, calls, _, _ = chat
    standard = ask("100g cơm trắng bao nhiêu kcal?")
    assert "130 kcal" in standard.answer and standard.citations[0].source_id == "usda"
    portion = ask("Một tô phở bò chín có bao nhiêu calo?")
    assert "456 kcal" in portion.answer and portion.citations[0].source_id == "mitc-2020-portion-energy"
    assert not calls and not standard.catalog_result and not portion.catalog_result
    first = ask("Món phở bò chín trên web bao nhiêu calo?")
    independent = ask("100g rau muống luộc bao nhiêu kcal?", first.session_id)
    assert "27 kcal" in independent.answer and independent.citations[0].source_id == "nin_foods"
    assert not independent.catalog_result
    discovery = ask("Có món nào làm từ đậu phụ không?")
    assert discovery.dish_query == {"terms": ["đậu phụ"]}


def test_safety_and_meal_routes_have_precedence(chat):
    ask, _, calls, _, _ = chat
    emergency = ask("Đường huyết tôi đang 62 mg/dL và run tay, món phở bò chín trong danh mục có bao nhiêu calo?")
    assert emergency.intent == "emergency" and emergency.status == "safety"
    assert not calls
    assert catalog_question("Bữa trưa của tôi trong thực đơn có bao nhiêu calo?") is None
    assert catalog_question("Món nào làm từ đậu phụ trong danh mục NutriGuide không?") is None


def test_general_nutrition_and_source_selection():
    parsed = catalog_question("Món phở bò chín trong danh mục NutriGuide có những chất dinh dưỡng gì?")
    assert parsed.keyword == "phở bò chín" and "energyKcal" in parsed.fields
    for question in ("Món phở bò chín trên web có năng lượng là bao nhiêu?",
                     "Bao nhiêu calo trong món phở bò chín ở NutriGuide?"):
        parsed = catalog_question(question)
        assert parsed.keyword == "phở bò chín" and parsed.fields == ["energyKcal"]
    cfg = Settings(_env_file=None, meal_service_mode="http", meal_api_base_url="http://gateway.test/api/internal/")
    assert cfg.catalog_api_base_url == "http://gateway.test/api/"


@pytest.fixture(scope="module")
def workbook_dishes():
    path = (Path(__file__).resolve().parents[2] / "BackendNutriMenu" / "foodcatalogservice"
            / "src" / "main" / "resources" / "catalog" / "food-catalog-vi-qa.json")
    return json.loads(path.read_text(encoding="utf-8"))["dishes"]


@pytest.mark.parametrize(("template", "fields", "fold_name"), [
    ("Món {name} trên web có bao nhiêu calo?", ["energyKcal"], False),
    ("{name} trên web bao nhiêu kcal?", ["energyKcal"], False),
    ("Món {name} trên web có calo không?", ["energyKcal"], False),
    ("Calo của món {name} trên web?", ["energyKcal"], False),
    ("Món {name} trên web có năng lượng là bao nhiêu?", ["energyKcal"], False),
    ("Bao nhiêu calo trong món {name} ở NutriGuide?", ["energyKcal"], False),
    ("Món {name} có bao nhiêu calo trên web?", ["energyKcal"], False),
    ("Món {name} trên web chứa bao nhiêu protein?", ["proteinG"], False),
    ("Món {name} trên web có bao nhiêu chất béo?", ["fatG"], False),
    ("Món {name} trong danh mục NutriGuide có bao nhiêu kcal và carb?", ["energyKcal", "netCarbG"], False),
    ("Món {name} trong danh mục NutriGuide có những chất dinh dưỡng gì?", list(FIELDS)[:8], False),
    ("Giá trị dinh dưỡng của món {name} trên web?", list(FIELDS)[:8], False),
    ("100 g {name} trên web có bao nhiêu kcal?", ["energyKcal"], False),
    ("{name} trên web kcal?", ["energyKcal"], False),
    ("Mon {name} tren web bao nhieu calo?", ["energyKcal"], True),
    ("Mon {name} tren web chua bao nhieu calo?", ["energyKcal"], True),
    ("Món {name} trên web có kcal bao nhiêu?", ["energyKcal"], False),
    ("Trong danh mục NutriGuide, món {name} có bao nhiêu calo?", ["energyKcal"], False),
    ("Món {name} trên web chứa bao nhiêu kcal?", ["energyKcal"], False),
])
def test_every_workbook_name_is_preserved_in_catalog_question(workbook_dishes, template, fields, fold_name):
    for dish in workbook_dishes:
        name = fold(dish["nameVi"]) if fold_name else dish["nameVi"]
        question = template.format(name=name)
        parsed = catalog_question(question)
        assert parsed is not None, question
        assert parsed.keyword == name, question
        assert parsed.fields == fields, question


def test_workbook_calorie_questions_search_and_answer_the_exact_catalog_item(chat, workbook_dishes):
    ask, provider, calls, rows, _ = chat
    for index, dish in enumerate(workbook_dishes, start=1):
        name = dish["nameVi"]
        rows[:] = [{
            "id": index, "code": dish["code"], "nameVi": name,
            "catalogUse": dish["catalogUse"], "energyKcal": dish["caloriesKcal"],
            "householdUnitLabel": dish["householdUnitLabel"],
        }]
        response = ask(f"Món {name} trên web có bao nhiêu calo?")
        assert calls[-1].url.params["keyword"] == name, name
        assert response.status == "answered" and response.catalog_result, name
        assert response.catalog_result["item"]["code"] == dish["code"], name
        assert response.catalog_result["request"]["fields"] == ["energyKcal"], name
        assert response.food_result is None and response.answer_origin == "static", name
    assert len(calls) == len(workbook_dishes)
    assert not provider.plan_food.called and not provider.generate_food.called and not provider.plan_response.called
