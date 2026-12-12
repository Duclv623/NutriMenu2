"""Regression coverage for the real Java catalog handoff, without an LLM."""
from types import SimpleNamespace
from uuid import uuid4
import time

import pytest

from rag_app.config import Settings
from rag_app.domain import ChatRequest, ChatResponse
from rag_app.meal_chat import handle_meal_chat, meal_action
from rag_app.meal_gateway import MockMealGateway
from rag_app.meal_models import MealContext
from rag_app.meal_requests import catalog_discovery_terms, dish_search_terms
from rag_app.service import ChatService


@pytest.fixture
def selected_meal():
    snapshot = MockMealGateway().snapshot('flow')
    snapshot.data_mode = 'http'
    snapshot.plan.catalog_version = 'java-catalog-unversioned'
    lunch = next(item for item in snapshot.plan.items if item.meal_type == 'LUNCH')
    lunch.name = 'Thịt vịt om cà chua'
    gateway = SimpleNamespace(mode='http', snapshot=lambda *args, **kwargs: snapshot)
    context = MealContext(plan_id=snapshot.plan.id, plan_version=snapshot.plan.version)
    return gateway, context, snapshot, lunch


def test_dislike_does_not_include_the_rest_of_the_command(selected_meal):
    gateway, context, snapshot, lunch = selected_meal
    history = [{'question': 'Bữa trưa nay có gì?', 'response': {'meal_result': {
        'view': 'show', 'context': {'plan_id': snapshot.plan.id, 'meal_type': 'LUNCH'},
    }}}]
    reply = handle_meal_chat(gateway, 'flow', 'tôi không muốn ăn thịt vịt thay món khác cho tôi', context, history=history)
    assert reply.status == 'answered'
    assert reply.payload['editor']['itemIds'] == [lunch.id]
    assert reply.payload['editor']['excludedTerms'] == ['vịt']
    assert snapshot.plan.version == 1


def test_explicit_named_change_routes_to_the_editor(selected_meal):
    gateway, context, _, lunch = selected_meal
    message = 'đổi thịt vịt om cà chua sang thịt gà cho tôi'
    assert meal_action(message, context) == 'swap'
    reply = handle_meal_chat(gateway, 'flow', message, context)
    assert reply.payload['editor']['itemIds'] == [lunch.id]
    assert reply.payload['editor']['preferredTerms'] == ['gà']


@pytest.mark.parametrize('persisted', [True, False])
def test_preference_continues_pending_change_and_retains_exclusions(selected_meal, persisted):
    gateway, context, _, lunch = selected_meal
    first = handle_meal_chat(gateway, 'flow', 'tôi không muốn ăn thịt vịt thay món khác cho tôi', context)
    result = first.payload
    response = {'meal_result': result} if persisted else {
        'meal_view': 'swap', 'meal_editor': result['editor'], 'meal_context': result['context'],
    }
    history = [{'question': 'Không muốn ăn vịt', 'response': response}]
    reply = handle_meal_chat(gateway, 'flow', 'tôi muốn ăn cá', context, history=history)
    assert reply.payload['view'] == 'swap'
    assert reply.payload['editor']['itemIds'] == [lunch.id]
    assert reply.payload['editor']['preferredTerms'] == ['cá']
    assert reply.payload['editor']['excludedTerms'] == ['vịt']
    assert not reply.payload['proposal']


def test_preference_does_not_follow_a_different_or_stale_plan(selected_meal):
    gateway, context, snapshot, _ = selected_meal
    first = handle_meal_chat(gateway, 'flow', 'đổi thịt vịt om cà chua sang thịt gà', context)
    history = [{'question': 'Đổi món', 'response': {'meal_result': first.payload}}]
    other = MealContext(plan_id='other')
    assert handle_meal_chat(gateway, 'flow', 'tôi muốn ăn cá', other, history=history) is None
    snapshot.plan.version += 1
    fresh_context = MealContext(plan_id=snapshot.plan.id, plan_version=snapshot.plan.version)
    reply = handle_meal_chat(gateway, 'flow', 'tôi muốn ăn cá', fresh_context, history=history)
    assert reply.status == 'needs_clarification'
    assert not reply.payload.get('editor')


@pytest.mark.parametrize('message,expected', [
    ('có những món nào làm từ thịt gà', ['gà']),
    ('Có món nào chế biến từ thịt gà không?', ['gà']),
    ('Có món nào chế biến từ đậu phụ không?', ['đậu phụ']),
    ('Gợi ý vài món gà cho tôi', ['gà']),
    ('gợi ý vài món làm từ thịt gà cho tôi', ['gà']),
    ('Gợi ý vài món ăn được làm từ thịt gà cho tôi', ['gà']),
    ('goi y vai mon lam tu thit ga cho toi', ['ga']),
    ('Đề xuất các món chế biến từ đậu phụ giúp tôi', ['đậu phụ']),
    ('Gợi ý vài món từ cá nhé', ['cá']),
    ('Gợi ý vài món có thịt gà cho tôi', ['gà']),
    ('Gợi ý vài món làm bằng thịt gà cho tôi', ['gà']),
    ('  Gợi ý vài món\n làm từ   thịt gà cho tôi  ', ['gà']),
    ('Thịt gà làm món gì?', ['gà']),
    ('món nào làm từ cá?', ['cá']),
    ('Chất đạm có tác dụng gì?', []),
])
def test_catalog_search_hints(message, expected):
    assert dish_search_terms(message) == expected


def test_catalog_question_remains_a_question_during_a_pending_swap(selected_meal):
    gateway, context, _, _ = selected_meal
    first = handle_meal_chat(gateway, 'flow', 'đổi thịt vịt om cà chua sang thịt gà', context)
    reply = handle_meal_chat(gateway, 'flow', 'có những món nào làm từ thịt gà', context,
                             history=[{'question': 'Đổi món', 'response': {'meal_result': first.payload}}])
    assert reply is None


def test_full_service_keeps_the_three_turn_edit_flow(selected_meal):
    gateway, context, _, lunch = selected_meal
    service = ChatService(Settings(_env_file=None), SimpleNamespace(), meal_gateway=gateway)
    session = None
    for message in ['tôi không muốn ăn thịt vịt thay món khác cho tôi',
                    'đổi thịt vịt om cà chua sang thịt gà cho tôi', 'tôi muốn ăn cá']:
        reply = service.chat(ChatRequest(message=message, meal_context=context, session_id=session, save_history=False), 'flow')
        assert reply.intent == 'menu_request'
        assert reply.meal_result['editor']['itemIds'] == [lunch.id]
        session = reply.session_id
    assert reply.meal_result['editor']['preferredTerms'] == ['cá']
    assert reply.meal_result['editor']['excludedTerms'] == ['vịt']


def test_fish_preference_does_not_override_seafood_allergy(selected_meal):
    gateway, context, snapshot, _ = selected_meal
    snapshot.profile.allergies = ['Hải sản']
    first = handle_meal_chat(gateway, 'flow', 'đổi thịt vịt om cà chua sang thịt gà', context)
    reply = handle_meal_chat(gateway, 'flow', 'tôi muốn ăn cá', context,
                             history=[{'question': 'Đổi món', 'response': {'meal_result': first.payload}}])
    assert reply.status == 'needs_clarification'
    assert 'dị ứng' in reply.answer
    assert not reply.payload['proposal']


def test_new_named_ui_action_overrides_an_earlier_destination(selected_meal):
    gateway, context, _, lunch = selected_meal
    first = handle_meal_chat(gateway, 'flow', 'đổi thịt vịt om cà chua sang thịt gà', context)
    selected = context.model_copy(update={'item_id': lunch.id})
    reply = handle_meal_chat(gateway, 'flow', 'Đổi thịt vịt om cà chua sang cá', selected, action='swap',
                             history=[{'question': 'Đổi món', 'response': {'meal_result': first.payload}}])
    assert reply.payload['editor']['preferredTerms'] == ['cá']


@pytest.mark.parametrize('dish', ['Gà luộc lá chanh', 'Gà nướng', 'Gà chiên'])
def test_catalog_dish_cooking_words_are_not_extra_exclusion_constraints(selected_meal, dish):
    gateway, context, _, lunch = selected_meal
    selected = context.model_copy(update={'item_id': lunch.id})
    reply = handle_meal_chat(gateway, 'flow', f'Đổi thịt vịt om cà chua sang {dish}', selected, action='swap')
    assert reply.status == 'answered'
    assert reply.payload['editor']['preferredTerms'] == [dish]


def test_catalog_query_is_part_of_the_serialized_response_and_unsaved_context(selected_meal):
    gateway, _, _, _ = selected_meal
    service = ChatService(Settings(_env_file=None), SimpleNamespace(), meal_gateway=gateway)
    request = ChatRequest(message='có những món nào làm từ thịt gà', save_history=False)
    response = ChatResponse(session_id=uuid4(), message_id=uuid4(), intent='knowledge',
                            status='answered', answer='Bạn có thể xem các món gà bên dưới.', mode='test')
    result = service.finish_response(response, request, 'flow', [], request.message, time.perf_counter())
    assert result.model_dump()['dish_query'] == {'terms': ['gà']}


@pytest.mark.parametrize('message', [
    'gợi ý vài món làm từ thịt gà cho tôi',
    'Có những món nào làm từ thịt gà?',
    'Có món nào chế biến từ thịt gà không?',
    'Gợi ý vài món ăn chế biến từ thịt gà cho tôi',
])
def test_plain_discovery_uses_catalog_handoff_without_inventing_recipes_or_allergen_claims(selected_meal, message):
    gateway, context, snapshot, _ = selected_meal
    snapshot.profile.allergies = ['Trứng', 'Hải sản']
    service = ChatService(Settings(_env_file=None), SimpleNamespace(), meal_gateway=gateway)
    result = service.chat(ChatRequest(message=message, meal_context=context, save_history=False), 'flow')
    assert result.status == 'answered'
    assert result.response_strategy == 'structured_lookup'
    assert result.dish_query == {'terms': ['gà']}
    assert result.answer_origin == 'static'
    assert 'Kết quả nằm bên dưới' in result.answer
    assert 'phù hợp với bạn' not in result.answer
    assert 'không dùng trứng' not in result.answer
    assert 'gà nướng mật ong' not in result.answer
    assert snapshot.plan.version == 1


@pytest.mark.parametrize('message', [
    'Gợi ý vài món làm từ thịt gà không dùng trứng',
    'Gợi ý món gà phù hợp với bệnh thận',
    'Gợi ý món ăn sáng nhanh cho tôi',
    'Gợi ý món gà đơn giản cho tôi',
    'Tôi muốn ăn gà được không?',
    'Gợi ý món gà và giải thích vì sao phù hợp với tôi',
])
def test_discovery_handoff_does_not_replace_health_or_cooking_advice(message):
    assert not catalog_discovery_terms(message)


@pytest.mark.parametrize('focus', ['plan', 'item'])
@pytest.mark.parametrize('previous_question', [None, 'Bữa trưa hôm nay có gì?', 'Đổi thịt vịt om cà chua sang thịt gà'])
def test_tofu_discovery_is_not_captured_by_selected_plan_or_prior_dialogue(selected_meal, focus, previous_question):
    gateway, context, snapshot, lunch = selected_meal
    if focus == 'item':
        context = context.model_copy(update={'item_id': lunch.id, 'meal_type': 'LUNCH'})
    service = ChatService(Settings(_env_file=None), SimpleNamespace(), meal_gateway=gateway)
    session = None
    if previous_question:
        previous = service.chat(ChatRequest(message=previous_question, meal_context=context, save_history=False), 'flow')
        session = previous.session_id
    message = 'Có món nào chế biến từ đậu phụ không?'
    assert meal_action(message, context, followup=bool(session)) is None
    reply = service.chat(ChatRequest(message=message, meal_context=context, session_id=session, save_history=False), 'flow')
    assert reply.status == 'answered'
    assert reply.intent == 'food_lookup'
    assert reply.dish_query == {'terms': ['đậu phụ']}
    assert reply.meal_result is None
    assert 'Chọn một món' not in reply.answer
    assert snapshot.plan.version == 1


@pytest.mark.parametrize('question', [
    'Số liệu món này lấy từ đâu?',
    'Món này từ đâu mà ra?',
    'So lieu mon nay lay tu dau?',
    'Nguồn số liệu của món này?',
])
def test_real_source_questions_still_use_the_saved_plan(selected_meal, question):
    _, context, _, lunch = selected_meal
    context = context.model_copy(update={'item_id': lunch.id})
    assert meal_action(question, context) == 'source'


@pytest.mark.parametrize('question', [
    'Món này có chế biến từ đậu phụ không?',
    'Mon nay co che bien tu dau phu khong?',
    'Trong thực đơn có món nào làm từ đậu phụ không?',
    'Có món nào chế biến từ đậu phụ trong thực đơn không?',
])
def test_explicit_plan_scope_is_not_changed_to_catalog_or_source(selected_meal, question):
    _, context, _, lunch = selected_meal
    context = context.model_copy(update={'item_id': lunch.id})
    assert not catalog_discovery_terms(question)
    assert meal_action(question, context) != 'source'


def test_explicit_ui_action_keeps_priority_over_catalog_wording(selected_meal):
    _, context, _, _ = selected_meal
    question = 'Có món nào chế biến từ đậu phụ không?'
    assert meal_action(question, context, explicit='ingredients') == 'ingredients'
