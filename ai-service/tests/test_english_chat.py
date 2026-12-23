from datetime import date

import httpx
import pytest

from rag_app.chat_language import reply_language
from rag_app.config import Settings
from rag_app.domain import ChatRequest
from rag_app.meal_chat import handle_meal_chat, meal_action
from rag_app.meal_gateway import HttpMealGateway, MealServiceError
from scripts.eval_support import MockMealGateway
from rag_app.meal_models import MealContext
from rag_app.nutrition_reference import label_calculation, nutrition_reference_topic
from rag_app.service import ChatService
from rag_app.store import Store


@pytest.mark.parametrize(("message", "expected"), [
    ("How much carbohydrate is in bún bò Huế?", "en"),
    ("Mình muốn xem bữa tối", "vi"),
    ("toi co nen an com vao buoi toi khong?", "vi"),
    ("Mình muốn xem bữa trưa. Please reply in English.", "en"),
    ("How much protein does this have? Please answer in Vietnamese.", "vi"),
])
def test_reply_language_recognizes_request_and_explicit_override(message, expected):
    assert reply_language(message) == expected


def test_short_reply_inherits_conversation_language():
    assert reply_language("150 g", [{"question": "How much protein was in the serving?"}]) == "en"


@pytest.mark.parametrize(("question", "expected"), [
    ("The yogurt label says 12 g of carbohydrate per 100 g. How many grams of carbohydrate are in a 150 g serving?", "18 g"),
    ("The label shows 9.5 g of sugar per 100 ml. How much sugar is in a 250 ml serving?", "23.75 g"),
    ("The label lists 40 mg of sodium per 50 g. How much sodium is in a 75 g portion?", "60 mg"),
    ("The label says 72 kcal per 120 g. How many calories are in a 30 g portion?", "18 kcal"),
])
def test_portion_scales_user_stated_label_values(question, expected):
    answer, clarification = label_calculation(question, [], language="en")
    assert expected in answer
    assert clarification is None


def test_portion_supports_vietnamese_labels_and_sizes_before_the_question():
    question = "Nhãn sữa chua ghi 12 g carbohydrate trên 100 g. Phần 150 g có bao nhiêu carbohydrate?"
    answer, clarification = label_calculation(question, [])
    assert "18 g" in answer
    assert clarification is None


@pytest.mark.parametrize("question", [
    "The label says 12 g of carbohydrate per 100 g. How much carbohydrate is in 150 ml?",
    "The label says 12 g of carbohydrate per 100 g. How much protein is in 150 g?",
])
def test_portion_asks_for_the_correct_basis_or_nutrient(question):
    _, clarification = label_calculation(question, [], language="en")
    assert clarification


def test_label_and_medication_use_local_answers_without_a_provider(tmp_path):
    settings = Settings(_env_file=None, storage_dir=tmp_path, meal_service_mode="disabled")
    service = ChatService(settings, Store(tmp_path))
    label = service.chat(ChatRequest(
        message="A yogurt label says 12 g of carbohydrate per 100 g. How much carbohydrate is in 150 g?",
    ), "owner")
    assert label.status == "answered" and "18 g" in label.answer
    assert label.answer_origin == "static" and not label.citations
    medication = service.chat(ChatRequest(
        message="Can I stop taking my diabetes medicine if I cut out rice?",
    ), "owner")
    assert medication.status == "safety" and "Do not stop" in medication.answer
    assert medication.answer_origin == "static"


def test_selected_context_does_not_hijack_general_english_questions():
    context = MealContext(plan_id="selected")
    assert meal_action("Can I eat whole fruit as a snack if I have type 2 diabetes?", context) is None
    assert meal_action("How much carbohydrate is in dinner on my selected meal plan?", context) == "nutrition"
    assert meal_action("What are the ingredients in breakfast on my plan?", context) == "ingredients"


@pytest.mark.parametrize("question", [
    "Can I eat whole fruit if I have type 2 diabetes? Please answer in English and give one snack example.",
    "Can people with type 2 diabetes still eat whole fruit as a snack?",
])
def test_whole_fruit_uses_generated_evidence_without_a_preselected_snack(system, question):
    answer = system.client.post("/api/chat", json={"message": question}).json()
    assert answer["status"] == "answered"
    assert answer["answer_origin"] == "custom_provider"
    assert answer["response_strategy"] == "evidence_rag" and system.provider.embed_calls
    query, hits, _ = system.provider.generate_calls[-1]
    assert question in query and "Nội dung giả lập" in answer["answer"]
    assert "One snack example is sliced apple." not in answer["answer"]
    assert "spik" not in answer["answer"].lower()
    citation, = answer["citations"]
    assert citation["chunk_id"] == hits[0].chunk.id
    assert not system.provider.plan_calls


@pytest.mark.parametrize("question", [
    "Can I eat whole fruit with type 2 diabetes if I am allergic to apples?",
    "How much whole fruit should I eat per day if I have type 2 diabetes?",
    "Can I eat whole fruit with type 2 diabetes without a blood sugar spike?",
])
def test_whole_fruit_reference_does_not_override_personal_constraints(question):
    assert nutrition_reference_topic(question) is None


def test_http_selected_plan_is_validated_and_used_to_read_totals():
    snapshot = MockMealGateway().snapshot("owner")
    plan = snapshot.model_copy(update={
        "data_mode": "http", "profile": snapshot.profile.model_copy(update={"scope_status": "eligible"}),
        "plan": snapshot.plan.model_copy(update={"solver_status": "FEASIBLE"}),
    })
    today = plan.plan.date
    calls = []

    def send(request):
        calls.append(request)
        return httpx.Response(200, json=plan.model_dump(mode="json"))

    settings = Settings(_env_file=None, meal_service_mode="http",
                        meal_api_base_url="http://qa.test/api/internal/")
    gateway = HttpMealGateway(settings, httpx.MockTransport(send))
    try:
        context = MealContext(plan_id=plan.plan.id)
        result = handle_meal_chat(
            gateway, "owner", "How many calories are on my selected meal plan for the whole day?",
            context, authorization="Bearer fixture", local_day=today, language="en",
        )
        assert result.payload is not None, result.answer
        assert result.payload["context"]["plan_id"] == plan.plan.id
        assert result.payload["view"] == "nutrition"
        assert f"{plan.plan.totals.energy_kcal:g} kcal" in result.answer
        assert calls[0].url.params["planId"] == plan.plan.id
        with pytest.raises(MealServiceError) as error:
            gateway.snapshot("owner", "Bearer fixture", "incorrect")
        assert error.value.code == "NOT_FOUND"
    finally:
        gateway.close()


def test_english_weekly_generation_returns_a_seven_day_setup():
    settings = Settings(_env_file=None, meal_service_mode="http",
                        meal_api_base_url="http://qa.test/api/internal/")
    gateway = HttpMealGateway(settings, httpx.MockTransport(lambda _: pytest.fail("unexpected meal service request")))
    try:
        result = handle_meal_chat(
            gateway, "owner", "Can you help me create a seven-day meal plan?",
            local_day=date(2026, 12, 11), language="en",
        )
        assert result.payload["generation"]["date"] == "2026-12-11"
        assert result.payload["generation"]["days"] == 7
        assert "7-day meal plan" in result.answer
    finally:
        gateway.close()
