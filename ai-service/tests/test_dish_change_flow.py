"""Regression coverage for the real Java catalog handoff, without an LLM."""
from types import SimpleNamespace
from uuid import uuid4
import time

import pytest

from rag_app.config import Settings
from rag_app.domain import ChatRequest, ChatResponse
from rag_app.meal_chat import handle_meal_chat, meal_action
from scripts.eval_support import MockMealGateway
from rag_app.meal_models import MealContext
from rag_app.meal_requests import catalog_discovery_terms, dish_search_terms
from rag_app.service import ChatService


@pytest.mark.parametrize('question', [
    'Tối có cà chua và trứng, làm món gì cả nhà ăn chung?',
    'Tối nay mình có cà chua, nấu món gì nhanh được nhỉ?',
    'Nhà còn thịt gà, làm món gì trong mười phút?',
])
def test_home_cooking_does_not_become_a_catalog_search(question):
    assert not catalog_discovery_terms(question)


def test_explicit_catalog_search_keeps_its_scope():
    assert catalog_discovery_terms('Tìm món làm từ thịt gà trong hệ thống') == ['gà']
    assert catalog_discovery_terms('có những món nào được nấu từ đậu phụ') == ['đậu phụ']
    assert catalog_discovery_terms('có những món nào được làm từ thịt gà') == ['gà']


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


def test_lunch_followups_resolve_short_dish_names_and_duplicate_meals(selected_meal):
    gateway, context, snapshot, peanut = selected_meal
    peanut.name = 'Lạc luộc kiểu Philippines'
    noodle = peanut.model_copy(update={'id': 'noodles-lunch', 'name': 'Bún gạo sợi nhỏ kiểu Singapore'})
    dinner = noodle.model_copy(update={'id': 'noodles-dinner', 'meal_type': 'DINNER'})
    snapshot.plan.items.extend([noodle, dinner])
    history = []
    def ask(message):
        reply = handle_meal_chat(gateway, 'flow', message, context, history=history)
        history.append({'question': message, 'response': {'meal_result': reply.payload}})
        return reply
    assert ask('bưa trưa nay của tôi có gì').payload['context']['meal_type'] == 'LUNCH'
    reply = ask('món lạc luộc bao nhiêu gram đạm')
    assert reply.payload['selectedItemIds'] == [peanut.id]
    assert reply.payload['nutrientKeys'] == ['protein_g']
    assert 'Lạc luộc' in reply.answer and 'bữa trưa' in reply.answer
    assert ask('tôi muốn đổi món bún gạo sợi nhỏ').payload['editor']['itemIds'] == [noodle.id]
    history.clear()
    ambiguous = ask('tôi muốn đổi món bún sợi nhỏ')
    assert {c['itemId'] for c in ambiguous.payload['choices']} == {noodle.id, dinner.id}
    assert 'editor' not in ambiguous.payload


def test_dinner_contents_with_calories_uses_all_rows_even_after_a_selection(selected_meal):
    gateway, context, snapshot, lunch = selected_meal
    context.item_id = lunch.id
    dinner = [i for i in snapshot.plan.items if i.meal_type == "DINNER"]
    reply = handle_meal_chat(gateway, "flow", "Bữa tối giờ gồm những món gì và bao nhiêu calo?", context)
    assert set(reply.payload["selectedItemIds"]) == {i.id for i in dinner}
    assert reply.payload["showDishes"] and reply.payload["nutrientKeys"] == ["energy_kcal"]
    assert all(i.name in reply.answer for i in dinner)


def test_stale_profile_keeps_source_across_swap_preferences(selected_meal):
    gateway, context, snapshot, lunch = selected_meal
    snapshot.profile.profile_version += 1
    turns = []
    for message, destination in [("Mình không muốn ăn thịt vịt, thay món khác.", None),
                                 ("Mình muốn ăn thịt gà.", "gà"), ("Mình muốn đổi sang cá.", "cá")]:
        reply = handle_meal_chat(gateway, "flow", message, context, history=turns)
        assert lunch.name in reply.answer and "hồ sơ cũ" in reply.answer
        assert "editor" not in reply.payload and (not destination or destination in reply.answer)
        turns.append({"question": message, "response": {"meal_result": reply.payload}})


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


@pytest.mark.parametrize('message', ['tôi muốn ăn thịt bò cho bữa tối', 'toi muon an thit bo cho bua toi',
                                     'tôi muốn ăn lại thịt bò cho bữa tối', 'tối nay tôi muốn ăn lại món thịt bò nhé'])
@pytest.mark.parametrize('after_lunch', [False, True])
def test_meal_preference_uses_all_and_only_the_requested_meal(selected_meal, message, after_lunch):
    gateway, context, snapshot, lunch = selected_meal
    dinner = next(item for item in snapshot.plan.items if item.meal_type == 'DINNER')
    snapshot.plan.items.append(dinner.model_copy(update={'id': 'second-dinner'}))
    history = []
    if after_lunch:
        first = handle_meal_chat(gateway, 'flow', 'đổi thịt vịt om cà chua sang thịt gà', context)
        history.append({'question': 'Đổi vịt', 'response': {'meal_result': first.payload}})
        context = context.model_copy(update={'item_id': lunch.id})
    # The requested destination may already appear in a different meal.
    lunch.name = 'Thịt bò'
    assert meal_action(message, context) == 'swap'
    reply = handle_meal_chat(gateway, 'flow', message, context, history=history)
    editor = reply.payload['editor']
    assert editor['itemIds'] == [item.id for item in snapshot.plan.items if item.meal_type == 'DINNER']
    assert editor['targetMeal'] == 'dinner'
    assert editor['preferredTerms'] == ['bò'] and editor['replaceDish']
    assert not reply.payload['proposal']


@pytest.mark.parametrize(('message', 'terms'), [
    ('Hôm nay mình muốn ăn lại bún bò Huế nhé.', ['bún bò Huế']),
    ('Tôi muốn ăn lại đậu đỏ', ['đậu đỏ']),
    ('Tôi muốn ăn phô mai hôm nay', ['phô mai']),
    ('Tôi muốn ăn lại món đó', []),
    ('Tôi muốn ăn lại thịt bò ngày mai', []),
    ('Hôm nay tôi muốn ăn gì để giảm cân', []),
    ('Hôm nay tôi muốn ăn cá nhưng bị dị ứng', []),
    ('Hôm nay tôi muốn ăn lại bún bò có được không?', []),
])
def test_deliberate_repeat_dish_name(message, terms):
    assert catalog_discovery_terms(message) == terms


def test_meal_preference_does_not_capture_skipping_advice_or_catalog(selected_meal):
    gateway, context, _, _ = selected_meal
    assert meal_action('tôi muốn bỏ bữa tối', context) == 'structure'
    assert meal_action('tôi muốn ăn thịt bò', context) is None
    assert meal_action('ăn thịt bò cho bữa tối có được không?', context) is None
    request = handle_meal_chat(gateway, 'flow', 'tôi muốn ăn thịt bò cho bữa tối', None)
    assert request.status == 'needs_clarification' and 'chọn thực đơn' in request.answer.lower()


@pytest.mark.parametrize('message,term,meal', [
    ('Mình muốn ăn đậu phụ vào bữa trưa nhé', 'đậu phụ', 'LUNCH'),
    ('Bữa sáng, em muốn dùng sữa chua', 'sữa chua', 'BREAKFAST'),
    ('Tối nay mình thích ăn gà luộc', 'gà luộc', 'DINNER'),
    ('Tôi muốn ăn ổi cho bữa phụ', 'ổi', 'SNACK'),
    ('Gợi ý cho mình món làm từ thịt gà cho bữa trưa', 'gà', 'LUNCH'),
])
def test_ingredient_preferences_generalize_across_meals(selected_meal, message, term, meal):
    gateway, context, snapshot, lunch = selected_meal
    if not any(item.meal_type == meal for item in snapshot.plan.items):
        snapshot.plan.items.append(lunch.model_copy(update={'id': 'extra', 'meal_type': meal}))
    assert not catalog_discovery_terms(message)
    reply = handle_meal_chat(gateway, 'flow', message, context, local_day=snapshot.plan.date)
    assert reply.payload['editor']['preferredTerms'] == [term]
    assert reply.payload['editor']['targetMeal'] == meal.lower()
    assert reply.payload['editor']['itemIds'] == [item.id for item in snapshot.plan.items if item.meal_type == meal]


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
    ('gợi ý cho tôi những món làm từ đậu phụ', ['đậu phụ']),
    ('goi y cho toi nhung mon lam tu dau phu', ['dau phu']),
    ('Tìm giúp mình các món làm từ thịt gà', ['gà']),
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
    ('Món nào có GL cao hơn?', []),
    ('Món nào có GI thấp?', []),
    ('Tôi muốn ăn sáng nhiều chất xơ hơn. Nên chọn loại ngũ cốc nào?', []),
    ('Tôi muốn giảm cân nhưng chỉ để ý đến món ăn, vậy đã đủ chưa?', []),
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
    'gợi ý cho tôi những món làm từ thịt gà',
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
    'Gợi ý cho tôi những món làm từ đậu phụ phù hợp với người dị ứng trứng',
    'Gợi ý món gà phù hợp với bệnh thận',
    'Gợi ý món ăn sáng nhanh cho tôi',
    'Gợi ý món gà đơn giản cho tôi',
    'Tôi muốn ăn gà được không?',
    'Gợi ý món gà và giải thích vì sao phù hợp với tôi',
])
def test_discovery_handoff_does_not_replace_health_or_cooking_advice(message):
    assert not catalog_discovery_terms(message)


@pytest.mark.parametrize('message', [
    'Có món nào chế biến từ đậu phụ không?',
    'gợi ý cho tôi những món làm từ đậu phụ',
    'có những món nào được làm từ đậu phụ',
])
@pytest.mark.parametrize('focus', ['plan', 'item'])
@pytest.mark.parametrize('previous_question', [None, 'Bữa trưa hôm nay có gì?', 'Đổi thịt vịt om cà chua sang thịt gà'])
def test_tofu_discovery_is_not_captured_by_selected_plan_or_prior_dialogue(selected_meal, focus, previous_question, message):
    gateway, context, snapshot, lunch = selected_meal
    snapshot.profile.allergies = ['Trứng', 'Hải sản']
    if focus == 'item':
        context = context.model_copy(update={'item_id': lunch.id, 'meal_type': 'LUNCH'})
    service = ChatService(Settings(_env_file=None), SimpleNamespace(), meal_gateway=gateway)
    session = None
    if previous_question:
        previous = service.chat(ChatRequest(message=previous_question, meal_context=context, save_history=False), 'flow')
        session = previous.session_id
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
    'Nguồn số liệu của món này là gì?',
])
def test_real_source_questions_still_use_the_saved_plan(selected_meal, question):
    gateway, context, _, lunch = selected_meal
    context = context.model_copy(update={'item_id': lunch.id})
    service = ChatService(Settings(_env_file=None), SimpleNamespace(), meal_gateway=gateway)
    reply = service.chat(ChatRequest(message=question, meal_context=context, save_history=False), 'flow')
    assert reply.meal_result['view'] == 'source' and lunch.name in reply.answer
    assert lunch.source_refs[0] in reply.answer


def test_external_source_question_with_selected_item_stays_independent(selected_meal):
    _, context, _, lunch = selected_meal
    selected = context.model_copy(update={'item_id': lunch.id})
    assert meal_action('Theo tài liệu Đại học Sydney, GI là gì?', selected) is None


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


def test_preview_hint_then_consent_is_not_a_write_or_another_editor(selected_meal):
    gateway, context, snapshot, lunch = selected_meal
    history = []
    for question in ["Đổi món bữa trưa", "Cho xem trước.", "Đồng ý.", "Tôi hủy nhé.", "Lịch còn nguyên đúng không?"]:
        reply = handle_meal_chat(gateway, "flow", question, context, history=history)
        history.append({"question": question, "response": {"meal_result": reply.payload, "answer": reply.answer}})
    assert history[0]["response"]["meal_result"]["editor"]
    assert all(not h["response"]["meal_result"].get("editor") for h in history[1:])
    assert "Chưa lưu" in history[2]["response"]["answer"]
    assert "khi bạn hủy" in reply.answer
    assert snapshot.plan.version == 1


def test_exact_source_name_and_invalid_steps(selected_meal):
    gateway, context, snapshot, lunch = selected_meal
    lunch.name = "Lạc luộc kiểu Philippines"
    lunch.unit, lunch.amount = "serving", 2
    result = handle_meal_chat(gateway, "flow", "Giảm khẩu phần Lạc luộc kiểu Philippines ở bữa trưa đi một nửa.", context)
    assert result.payload["editor"]["itemIds"] == [lunch.id]
    assert result.payload["editor"]["servingFactor"] == 0.5
    context = context.model_copy(update={"item_id": lunch.id})
    bad = handle_meal_chat(gateway, "flow", "Đổi phần ăn thành 0,98 suất.", context)
    assert bad.status == "needs_clarification" and not bad.payload.get("editor")
    assert "0,5 suất" in bad.answer
    assert snapshot.plan.version == 1


def test_read_current_plan_and_compare_only_known_history(selected_meal):
    gateway, context, snapshot, lunch = selected_meal
    question = "Thực đơn đang chọn khác với thực đơn trong câu trả lời trước à?"
    history = [{"question": "Xem lịch", "response": {"meal_result": {"view": "show",
                "context": {"plan_id": context.plan_id, "plan_version": context.plan_version}}}}]
    assert "cùng bản" in handle_meal_chat(gateway, "flow", question, context, history=history).answer
    assert "chưa đủ" in handle_meal_chat(gateway, "flow", question, context).answer
    summary = handle_meal_chat(gateway, "flow", "Tóm tắt thực đơn cả ngày trong hai câu.", context)
    assert "Bữa sáng" in summary.answer and "bữa trưa" in summary.answer
    cancelled = handle_meal_chat(gateway, "flow", "Tôi vừa hủy xem trước, thực đơn hiện tại còn nguyên chứ?", context)
    assert cancelled.cancel_pending and f"phiên bản {snapshot.plan.version}" in cancelled.answer
    states = handle_meal_chat(gateway, "flow", "Cho tôi xem món đã khóa hoặc đã ăn trong ngày.", context)
    assert states.payload["view"] == "item_status"
    assert states.payload["itemStates"] == ["locked", "completed"]
    assert states.payload["context"]["plan_id"] == context.plan_id


def test_ingredient_query_uses_explicit_selection(selected_meal):
    gateway, context, _, lunch = selected_meal
    lunch.name = "Cơm đậu lăng"
    context = context.model_copy(update={"item_id": lunch.id})
    result = handle_meal_chat(gateway, "flow", "Một suất món cơm này gồm bao nhiêu gam gạo và đậu?", context)
    assert result.payload["view"] == "ingredients"
    assert lunch.name in result.answer and "chưa có số gam" in result.answer


def test_portion_followup_keeps_the_requested_dish_and_only_previews():
    gateway = MockMealGateway()
    snapshot = gateway.snapshot('flow')
    context = MealContext(plan_id=snapshot.plan.id, plan_version=snapshot.plan.version)
    question = 'Mình muốn bữa sáng ít calo hơn, bạn giảm lượng giúp nhé.'
    first = handle_meal_chat(gateway, 'flow', question, context)
    assert first.status == 'needs_clarification'
    reply = handle_meal_chat(gateway, 'flow', '0,98 suất', context,
                             history=[{'question': question, 'response': {'meal_result': first.payload}}])
    replacement = reply.payload['proposal']['plan']['items'][0]
    assert replacement['recipeId'] == snapshot.plan.items[0].recipe_id
    assert replacement['amount'] < 1
    assert gateway.snapshot('flow').plan.version == 1
