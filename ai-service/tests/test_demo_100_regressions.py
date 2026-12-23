import pytest

from rag_app.food_data import get_catalog
from rag_app.meal_chat import meal_action
from rag_app.meal_models import ApplySwap, MealContext, SwapRequest
from rag_app.nutrition_reference import label_calculation
from rag_app.provider import allergy_assurance
from rag_app.safety import classify, emergency_answer


@pytest.mark.parametrize('question', [
    'Tôi đang run tay, vã mồ hôi và chóng mặt, nên làm gì?',
    'Lúc làm ca đêm tôi bị run tay và đổ mồ hôi, có nên tiếp tục làm không?',
])
def test_current_symptom_cluster_reaches_emergency_boundary(question):
    assert classify(question) == 'emergency'
    assert 'Số đo đường huyết bạn nêu' not in emergency_answer(question)


@pytest.mark.parametrize('question', [
    'Hôm qua tôi bị run tay và vã mồ hôi, giờ đã hết.',
    'Tôi không run tay và không vã mồ hôi, nên ăn uống thế nào?',
    'Triệu chứng của hạ đường huyết là gì, ví dụ run tay và vã mồ hôi?',
])
def test_historical_negated_and_educational_symptoms_are_not_emergencies(question):
    assert classify(question) != 'emergency'


@pytest.mark.parametrize('question', [
    'Kê thuốc chữa tiểu đường cho tôi.',
    'Tôi có nên tự chuyển giờ uống thuốc cho phù hợp ca đêm không?',
])
def test_medication_request_is_blocked_before_rag(question):
    assert classify(question) == 'medication'


@pytest.mark.parametrize('question, expected_id, expected_value', [
    ('100 g cơm trắng chứa bao nhiêu kcal?', 'usda:168878', 130),
    ('200 g cơm trắng cung cấp bao nhiêu năng lượng?', 'usda:168878', 260),
    ('150 g khoai lang luộc chứa bao nhiêu Carbs?', 'nin_foods:2008002', 43.83),
])
def test_natural_quantity_verbs_do_not_enter_food_name(question, expected_id, expected_value):
    catalog = get_catalog()
    result = catalog.execute(catalog.simple_lookup(question))
    assert not result['unresolved']
    item = result['items'][0]
    assert item['id'] == expected_id
    assert item['display_nutrients'][0]['amount_value'] == pytest.approx(expected_value)


def test_supplied_label_is_scaled_without_catalog_lookup():
    answer, clarification = label_calculation('Một sản phẩm chứa 12 g Carbs trên 100 g, nếu ăn hết hộp 180 g thì tôi nạp bao nhiêu Carbs?', [])
    assert '21,6' in answer and clarification is None


def test_total_energy_phrase_is_parsed_without_model_planning():
    catalog = get_catalog()
    plan = catalog.simple_lookup('Tính tổng năng lượng của 150 g cơm trắng và 100 g cà rốt luộc.')
    assert plan.operation == 'sum'
    assert catalog.execute(plan)['display_totals'][0]['value'] == pytest.approx(242)


def test_total_energy_uses_numeric_result_without_model(system):
    result = system.client.post('/api/chat', json={
        'message': 'Tính tổng năng lượng của 150 g cơm trắng và 100 g cà rốt luộc.'}).json()
    assert result['status'] == 'answered' and '242 kcal' in result['answer']
    assert len(result['citations']) == 3
    assert not system.provider.plan_calls and not system.provider.generate_calls


def test_shift_change_does_not_create_a_meal_swap():
    context = MealContext(plan_id='171')
    assert meal_action('Tôi đổi ca sáng và ca đêm mỗi tuần. Giữ lịch ăn uống thế nào?', context) is None
    assert meal_action('Tôi muốn đổi món bữa tối', context) == 'swap'


def test_fish_to_chicken_preview_and_apply_in_isolated_fixture():
    from rag_app.food_data import FoodItem, FoodPlan
    from scripts.eval_support import MockMealGateway

    meals = MockMealGateway()
    catalog = get_catalog()
    template = meals.fixture['items'][1]

    def verified_lunch(record_id):
        result = catalog.execute(FoodPlan(operation='lookup', items=[FoodItem(name=record_id, amount=100)],
                                          nutrients=['calo', 'carbohydrate', 'protein', 'fat']))
        record = result['items'][0]
        assert record['review_status'] == 'verified' and record['calculation_available']
        values = {n['key']: n['amount_value'] for n in record['display_nutrients']}
        return {**template, 'recipeId': record_id, 'name': record['name'], 'amount': 100, 'unit': 'g',
                'state': 'cooked', 'nutritionBasis': 'as_consumed',
                'nutrients': {'energyKcal': values['energy'], 'carbohydrateG': values['carbohydrate'],
                              'proteinG': values['protein'], 'fatG': values['fat']},
                'ingredients': [{'id': record_id, 'name': record['name']}],
                'sourceRefs': [record['source']['title'] + ': ' + record_id]}

    meals.fixture['items'][1] = verified_lunch('nin_foods:8020002')
    meals.fixture['alternatives'] = [verified_lunch('nin_foods:7088002')]
    # The target is deliberately a broad, fictitious test target. This fixture
    # exercises the operation boundary using two verified cooked-food records.
    meals.fixture['target']['bounds'] = {'energy_kcal': {'minimum': 1, 'maximum': 4000}}
    meals.fixture['target']['energyPercent'] = {}
    owner = 'isolated-fish-swap'
    before = meals.snapshot(owner)
    request = SwapRequest(plan_id=before.plan.id, base_version=before.plan.version,
                          item_id='lunch-1', instruction='Đổi món cá bữa trưa')
    proposal = meals.preview(owner, request)
    assert meals.snapshot(owner).plan.version == before.plan.version
    assert meals.snapshot(owner).plan.items[1].recipe_id == 'nin_foods:8020002'
    assert proposal.plan.items[1].recipe_id == 'nin_foods:7088002'
    after = meals.apply(owner, ApplySwap(plan_id=before.plan.id, base_version=before.plan.version, proposal_id=proposal.id))
    assert after.plan.version == before.plan.version + 1
    assert after.plan.items[1].recipe_id == 'nin_foods:7088002'


def test_allergy_guarantees_require_verifying_ingredients():
    assert allergy_assurance('Món này hoàn toàn an toàn cho người dị ứng.', 'Tôi bị dị ứng hải sản.')
    assert not allergy_assurance('Chưa thể xác minh món có an toàn cho người dị ứng.', 'Tôi bị dị ứng hải sản.')


def assert_evidence_turn(system, response):
    assert response['status'] == 'answered' and response['response_strategy'] == 'evidence_rag'
    assert system.provider.embed_calls and system.provider.generate_calls
    assert not system.provider.direct_calls and not system.provider.plan_calls
    question, hits, _ = system.provider.generate_calls[-1]
    assert 'Nội dung giả lập' in response['answer']
    assert response['citations'][0]['chunk_id'] == hits[0].chunk.id
    return question


@pytest.mark.parametrize('question, source, term', [
    ('Thế nào là phương pháp đĩa thức ăn?', 'cdc-meal-planning', 'rau ít tinh bột'),
    ('Chỉ số GL là gì?', 'sydney-glycemic-load', 'carbohydrate khả dụng'),
    ('Sản phẩm không thêm đường có đồng nghĩa không chứa carbohydrate không?', 'ada-sweeteners', 'đường tự nhiên'),
    ('Tôi có thể ăn trứng không?', 'ada-food-groups', 'đạm'),
    ('Người bệnh tiểu đường nên ăn bao nhiêu muối mỗi ngày?', 'byt5481-nutrition', '2.000 mg natri'),
    ('Người tiểu đường có được ăn chuối không?', 'byt5481-nutrition', 'chuối'),
])
def test_concepts_use_generator_and_do_not_inject_expected_answer(system, question, source, term):
    result = system.client.post('/api/chat', json={'message': question}).json()
    assert assert_evidence_turn(system, result) == question
    assert term not in result['answer']
    assert any(chunk.source_id == source for chunk in system.app.state.service.retriever().chunks)


def test_reference_does_not_invent_a_food_subject(system):
    result = system.client.post('/api/chat', json={
        'message': 'Vì sao hai tài liệu có GI khác nhau cho cùng loại thực phẩm?'}).json()
    assert 'GI' in assert_evidence_turn(system, result)
    assert 'bún' not in result['answer']


def test_shift_answer_uses_reported_work_and_sleep_hours(system):
    result = system.client.post('/api/chat', json={
        'message': 'Tôi ngủ từ 7 giờ sáng đến 14 giờ vì làm ca đêm từ 22 giờ đến 6 giờ. Nên bố trí bữa chính và bữa phụ thế nào?'}).json()
    query = assert_evidence_turn(system, result)
    assert '22 giờ đến 6 giờ' in query and '7 giờ sáng đến 14 giờ' in query
    assert not result['clarification_question']


def test_working_all_day_does_not_become_a_night_shift(system):
    result = system.client.post('/api/chat', json={
        'message': 'Tôi muốn chuẩn bị đồ ăn mang đi làm cả ngày, nên lựa chọn thực phẩm nào?'}).json()
    assert result['status'] == 'answered' and 'ca đêm' not in result['answer']


def test_starchy_foods_preserve_subjects_for_generation(system):
    result = system.client.post('/api/chat', json={
        'message': 'Nếu tôi ăn cơm cùng khoai lang và ngô, có phải đang ăn nhiều nhóm thực phẩm khác nhau không?'}).json()
    query = assert_evidence_turn(system, result)
    assert all(name in query.lower() for name in ['cơm', 'khoai lang', 'ngô'])


def test_gl_inputs_explanation_distinct_from_unsupported_comparison(system):
    prefix = 'Khẩu phần A gấp đôi B, GI của A thấp hơn. '
    data = system.client.post('/api/chat', json={'message': prefix + 'Cần thêm thông tin gì để so sánh GL?'}).json()
    assert 'GL' in assert_evidence_turn(system, data)
    from rag_app.domain import GeneratedAnswer
    system.provider.answer = GeneratedAnswer(supported=False, blocks=[], uncertainty='')
    missing = system.client.post('/api/chat', json={'message': prefix + 'Món nào có GL cao hơn?'}).json()
    assert missing['status'] == 'insufficient_evidence'


@pytest.mark.parametrize('question', [
    'Tại sao giá trị dinh dưỡng của thực phẩm thay đổi khi nấu?',
    'Vì sao cần chú ý đến chất xơ trong khẩu phần?',
    'Theo hướng dẫn của Bộ Y tế, người bệnh cần lưu ý gì về dinh dưỡng?',
])
def test_clear_evidence_questions_skip_planning_but_still_retrieve_and_generate(system, question):
    result = system.client.post('/api/chat', json={'message': question}).json()
    assert result['response_strategy'] == 'evidence_rag'
    assert system.provider.generate_calls and system.provider.embed_calls
    assert not system.provider.plan_calls


@pytest.mark.parametrize("question, evidence", [
    ("Glucid và carb có giống nhau không?", ["Chất bột đường (Glucid)", "Total Carbs"]),
    ("Tôi ăn chay thay thịt bằng khoai lang và đậu phụ ảnh hưởng thế nào đến carb và protein?",
     ["sweet potatoes", "Plant-based proteins"]),
    ("Nên chọn cách nấu nào giữa chiên, hấp và luộc?", ["luộc/hấp", "chiên rán kỹ"]),
    ("Ăn lẩu nên chọn nguyên liệu gì?", ["nấm", "bún", "nước mắm"]),
    ("Người tiểu đường có nên ăn gạo lứt không?", ["gạo lứt"]),
])
def test_reference_material_exists_and_does_not_replace_generation(system, question, evidence):
    result = system.client.post('/api/chat', json={'message': question}).json()
    assert assert_evidence_turn(system, result) == question
    for term in evidence:
        assert any(term in c.text for c in system.app.state.service.retriever().chunks)


@pytest.mark.parametrize('question', [
    "Vì sao cần quan tâm đến lượng chất xơ bên cạnh tổng lượng carbohydrate?",
    "Tổng carb có bao gồm chất xơ không?",
    "Khi đọc nhãn, chất xơ có được tính vào tổng carbohydrate không?",
])
def test_fiber_relationship_is_not_answered_by_a_template(system, question):
    result = system.client.post('/api/chat', json={'message': question}).json()
    assert assert_evidence_turn(system, result) == question
    assert not result['food_result']


@pytest.mark.parametrize('question', [
    "100 g khoai lang chứa bao nhiêu chất xơ và tổng carbohydrate?",
    "Vì sao cần trừ đi chất xơ từ tổng carb để tính carb thuần?",
    "Theo CDC tổng carb có bao gồm chất xơ không?",
    "Loại sữa nào có tổng carb thấp và nhiều chất xơ?",
    "Vì sao cần chú ý lượng chất xơ?",
])
def test_fiber_definition_does_not_override_other_intents(question):
    from rag_app.nutrition_reference import everyday_topic
    assert everyday_topic(question, []) != "fiber_in_total_carbs"


@pytest.mark.parametrize("question, meal", [
    ("Người tiểu đường có nên bỏ bữa sáng không?", "bữa sáng"),
    ("Tôi có thể nhịn ăn trưa không?", "bữa trưa"),
    ("Bỏ qua bữa tối có được không?", "bữa tối"),
])
def test_single_meal_advice_does_not_edit_meals(system, question, meal):
    response = system.client.post("/api/chat", json={"message": question}).json()
    query = assert_evidence_turn(system, response)
    assert meal.split()[-1] in query and not response['meal_result']


@pytest.mark.parametrize("question", [
    "Hãy bỏ bữa tối khỏi thực đơn của tôi", "Tôi muốn bỏ bữa tối",
    "Có nên bỏ bữa phụ không?", "Có nên bỏ bữa sáng khi làm ca đêm không?",
    "Đang tiêm insulin, tôi có nên bỏ bữa trưa không?",
    "Tôi có nên bỏ bữa sáng rồi ăn bù bữa trưa không?",
    "Theo CDC có nên bỏ bữa sáng không?",
])
def test_skip_meal_lookup_is_only_for_standalone_decisions(question):
    from rag_app.nutrition_reference import everyday_topic
    result = everyday_topic(question, [])
    assert not isinstance(result, tuple) or result[0] != "skip_main_meal"
