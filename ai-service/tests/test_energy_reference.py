import pytest

from rag_app.domain import ChatRequest
from rag_app.energy_reference import is_daily_energy_question, reference_reply
from scripts.eval_support import MockMealGateway
from rag_app.meal_models import NutritionProfile, WeightEnergy
from scripts.eval_support import DemoProfileUpdate

QUESTION = 'với cân nặng của tôi thì một ngày ăn tầm bao nhiêu calo'


def test_only_missing_measurement_is_requested():
    profile = NutritionProfile(profile_version=1, age=45, weight=62, scope_status="eligible")
    result = reference_reply(profile)
    assert result.status == "needs_clarification"
    assert "chiều cao" in result.question and "cân nặng" not in result.question
    assert "kcal" not in result.answer


def updated(gateway, owner='a', **changes):
    old = gateway.snapshot(owner)
    profile = old.profile.model_copy(update=changes)
    return gateway.update_profile(owner, DemoProfileUpdate(base_version=old.profile.profile_version, profile=profile))


@pytest.mark.parametrize('query', [QUESTION, 'Mỗi ngày nên ăn bao nhiêu kcal?', 'Nhu cầu năng lượng một ngày của tôi là bao nhiêu?'])
def test_energy_routing_positive(query):
    assert is_daily_energy_question(query)


@pytest.mark.parametrize('query', ['BMR là gì?', 'TDEE bao nhiêu calo mỗi ngày?', 'Mỗi ngày tôi đốt bao nhiêu calo?', 'Năng lượng tiêu hao khi chạy bộ mỗi ngày là bao nhiêu?', 'Tổng calo cả ngày trong thực đơn của tôi', '100g thịt gà có bao nhiêu calo?', 'Một ngày ăn 100 g cơm bao nhiêu calo?', 'Carbohydrate là gì?'])
def test_energy_routing_does_not_capture_other_quantities(query):
    assert not is_daily_energy_question(query)


@pytest.mark.parametrize("status,age,target,expected", [
    ("eligible", 18, 1806, "answered"), ("unknown", 40, 1806, "needs_clarification"),
    ("out_of_scope", 40, 1806, "safety"), ("eligible", 17, 1806, "safety"),
    ("eligible", 40, None, "needs_clarification"), ("eligible", 40, 1199, "needs_clarification"),
    ("eligible", 40, 1200, "answered"), ("eligible", 40, 3500, "answered"),
    ("eligible", 40, 3501, "needs_clarification"),
])
def test_only_echoes_supported_backend_energy(status, age, target, expected):
    energy = WeightEnergy(bmr_kcal=1604, maintenance_kcal=2206, target_kcal=target) if target else None
    profile = NutritionProfile(profile_version=1, age=age, scope_status=status, weight_energy=energy)
    result = reference_reply(profile)
    assert result.status == expected
    assert (f"{target} kcal/ngày" in result.answer) == (expected == "answered")
    assert "lý tưởng" not in result.answer


@pytest.mark.parametrize("target,detail", [
    (1875, "trừ 331"), (2427, "cộng 221"), (2206, "bằng mức duy trì"), (1806, "trừ 400"),
])
def test_explains_the_saved_gap_without_recalculating_a_target(target, detail):
    energy = WeightEnergy(bmr_kcal=1604, maintenance_kcal=2206, target_kcal=target)
    result = reference_reply(NutritionProfile(profile_version=3, age=40, scope_status="eligible", weight_energy=energy))
    assert result.status == "answered"
    assert f"{target} kcal/ngày" in result.answer and detail in result.answer


def test_meal_total_and_food_composition_keep_their_existing_routes(system):
    service = system.app.state.service
    service.meals = MockMealGateway()
    meal = service.chat(ChatRequest(message='Tổng calo cả ngày trong thực đơn của tôi'), 'a')
    assert meal.meal_result and '1767' in meal.answer
    assert not meal.citations
    food = service.chat(ChatRequest(message='100g thịt gà có bao nhiêu calo?'), 'a')
    assert food.intent == 'food_lookup' and not food.meal_result


def test_profile_change_during_reference_is_discarded(system, monkeypatch):
    import rag_app.service as module
    service = system.app.state.service
    gateway = service.meals = MockMealGateway()
    original = module.reference_reply
    def racing(*args, **kwargs):
        reply = original(*args, **kwargs)
        updated(gateway, height=180)
        service.profile_changed('a')
        return reply
    monkeypatch.setattr(module,'reference_reply',racing)
    reply = service.chat(ChatRequest(message=QUESTION), 'a')
    assert reply.status == 'needs_clarification'
    assert 'Hồ sơ đã thay đổi' in reply.answer and not reply.citations


