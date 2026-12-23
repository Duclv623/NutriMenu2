"""Variants outside the scoring sets. No model credentials or live patient data."""
import pytest

from rag_app.domain import AnswerBlock, ChatRequest, GeneratedAnswer
from rag_app.meal_chat import meal_action
from rag_app.meal_models import MealContext
from rag_app.prompts import question_guidance
from rag_app.provider import GroundingReview, apply_grounding_review, source_evidence_lines
from rag_app.retrieval import asks_about_snacks
from rag_app.routing import portion_clarification
from rag_app.safety import asks_personal_portion, classify


def checked(question, claim, evidence, source='ada-plate'):
    draft = GeneratedAnswer(supported=True, blocks=[AnswerBlock(text=claim, citation_ids=['C1'])], uncertainty='')
    review = GroundingReview.model_validate({'accepted_blocks': [
        {'block_index': 0, 'evidence': [{'citation_id': 'C1', 'line_ids': [0]}]}
    ]})
    return apply_grounding_review(draft, review, [{'id': 'C1', 'source_id': source, 'text': evidence}], question)


@pytest.mark.parametrize('message,focus', [
    ('Tôi ăn mấy lát bánh mỗi sáng thì được?', 'lát'),
    ('Một ngày tôi ăn được mấy miếng xoài?', 'miếng'),
    ('Tôi ăn hai chén cháo như vậy có nhiều quá không?', 'chén'),
    ('Tôi uống 2 chai, 250 ml mỗi chai, có nhiều quá không?', 'nhãn'),
    ('Tôi nên ăn bao nhiêu gam nui đã luộc?', 'gam'),
    ('Mỗi bữa tôi nên ăn mấy củ khoai là vừa?', 'củ'),
    ('Mình có thể uống thêm một ly không?', 'ml'),
])
def test_serving_context_across_foods_and_units(message, focus):
    assert asks_personal_portion(message)
    req = portion_clarification(message)
    assert focus in req and req.endswith('?') and not any(c.isdigit() for c in req)
    assert 'lượng ăn cá nhân' in question_guidance(message)
    assert not checked(message, 'Đây là lượng phù hợp với bạn.', 'Khẩu phần cho mỗi người khác nhau.').supported
    assert not checked(message, 'Một phần tư đĩa ăn dành cho món này.', 'Cách chia đĩa ăn.').supported


@pytest.mark.parametrize('message', [
    '100 g dưa hấu có bao nhiêu kcal?', 'Một ly có bao nhiêu gam đường?',
    'Vì sao bông cải và nấm nằm cùng nhóm?', 'Tôi cần bao nhiêu gam chất xơ mỗi ngày?',
    'Một phần tư đĩa nên dành cho nhóm nào?', '200 ml tương đương bao nhiêu gam?',
    'Trong hai món thì món nào ít chất béo hơn?', 'Nhãn ghi một khẩu phần có bao nhiêu gam đạm?',
])
def test_not_every_number_is_a_personal_target(message):
    assert not asks_personal_portion(message)


@pytest.mark.parametrize('phrase', [
    'ăn xế', 'ăn lót bụng', 'ăn nhẹ', 'ăn lót dạ', 'giữa hai bữa', 'chia thành bốn bữa nhỏ',
    'trước khi đi ngủ', 'ăn vặt', 'between meals',
])
def test_snack_synonyms_are_not_filtered_out(phrase):
    assert asks_about_snacks(phrase)
    assert checked(phrase, 'Đây là hướng dẫn bữa phụ.', 'Hướng dẫn bữa phụ').supported
    assert checked(phrase, 'Đây là hướng dẫn bữa phụ.', 'Advice for snacks.').supported


def test_snack_scope_does_not_leak_into_dinner_or_lunch():
    for message in ['Bữa trưa nên ăn ra sao?', 'Món chính cho bữa tối nên chọn thế nào?']:
        assert not checked(message, 'Đây là hướng dẫn bữa phụ.', 'Hướng dẫn bữa phụ').supported


@pytest.mark.parametrize('phrase', ['bữa xế', 'ăn vặt', 'ăn nhẹ giữa hai bữa'])
def test_retrieved_context_is_not_evidence_for_a_snack_claim(phrase):
    # Even a reviewer accepting an unrelated passage cannot turn it into
    # evidence for a snack. Identical claim, question and issuer in both cases.
    question = f'Theo Bộ Y tế, {phrase} có tính vào năng lượng cả ngày không?'
    claim = 'Năng lượng bữa phụ được tính vào tổng năng lượng ngày.'
    assert not checked(question, claim, 'Kiểm soát cân nặng và năng lượng cả ngày.', 'byt5481-nutrition').supported
    assert checked(question, claim, 'Mức năng lượng bữa phụ phải nằm trong tổng mức năng lượng hàng ngày.',
                   'byt5481-nutrition').supported


@pytest.mark.parametrize('issuer,source', [('CDC', 'cdc-meal-planning'), ('NIDDK', 'niddk-healthy-living'),
                                           ('Bộ Y tế', 'byt5481-nutrition'), ('ADA', 'ada-grocery')])
def test_source_claim_needs_its_own_citation(issuer, source):
    statement = f'Theo {issuer}, đây là ví dụ minh họa.'
    assert checked('Đây có phải ví dụ?', statement, statement, source).supported
    assert not checked('Đây có phải ví dụ?', statement, statement, 'usda-retention').supported


@pytest.mark.parametrize('question', ['Rau củ luộc với chiên thì cách nào hơn?',
                                      'Gà rán hay nướng, nên dùng loại nào?',
                                      'Nên hấp hay luộc súp lơ?'])
def test_comparison_requires_both_options(question):
    part = checked(question, 'Đây là mô tả một cách chế biến.', 'Mô tả một cách chế biến.')
    assert 'cooking_method_comparison' in part._grounding_review['unresolved_goals']


def test_no_domain_answer_or_known_reference_is_injected_for_variants(system):
    messages = [
        'Tôi ăn mấy miếng xoài mỗi buổi sáng thì được?',
        'Tôi uống hai hộp sữa đậu nành mỗi ngày có nhiều quá không?',
        'Nên luộc hay hấp bông cải khi nấu bữa tối?',
        'Tôi muốn ăn nhẹ giữa hai bữa, có thể chọn gì?',
        'Người mắc tiểu đường ăn bánh mì nguyên cám được không?',
        'Tôi muốn biết cách so sánh hai nhãn thực phẩm có khẩu phần khác nhau.',
    ]
    for i, message in enumerate(messages):
        marker = f'Phản hồi thử nghiệm {i}.'
        system.provider.answer = GeneratedAnswer(supported=True, blocks=[
            AnswerBlock(text=marker, citation_ids=['C1'])], uncertainty='')
        r = system.app.state.service.chat(ChatRequest(message=message, save_history=False), 'isolated')
        assert r.response_strategy == 'evidence_rag', message
        assert r.answer == marker + ' [C1]'
        assert system.provider.generate_calls[-1][0] == message
    assert len(system.provider.embed_calls) == len(system.provider.generate_calls) == len(messages)
    assert not system.provider.plan_calls and not system.provider.direct_calls


@pytest.mark.parametrize('food, qualifier', [
    ('bí đỏ', '(thuộc nhóm được mô tả)'),
    ('lê', '(không phải lê sấy)'),
    ('đậu trắng', 'chứ chưa nêu khẩu phần'),
    ('yến mạch', '(oats)'),
])
def test_examples_exclude_notes_but_cannot_invent_a_second_item(food, qualifier):
    evidence = f'Tài liệu có đề cập {food}.'
    message = 'Tài liệu có nêu ví dụ thực phẩm nào?'
    claim = f'Tài liệu nêu thực phẩm như {food} {qualifier}.'
    assert checked(message, claim, evidence).supported
    assert not checked(message, claim, 'Tài liệu chỉ đề cập một chất dinh dưỡng.').supported
    assert not checked(message, f'Thực phẩm như {food} và món bịa.', evidence).supported


def test_other_bullets_cannot_supply_an_uncited_claim():
    evidence = 'Instructions\n• See the serving size\non the package.\n• Blood glucose and activity.'
    lines = source_evidence_lines(evidence)
    assert lines == ['Instructions', '• See the serving size\non the package.', '• Blood glucose and activity.']
    assert ' '.join(' '.join(lines).split()) == ' '.join(evidence.split())
    assert not checked('Làm sao đọc nhãn?', 'Đọc nhãn giúp giảm đường huyết.', evidence).supported


@pytest.mark.parametrize('decision', [
    'Chỉ ăn một món để giảm cân.',
    'Bạn có thể uống nước thay bữa tối, chỉ dùng nước để kiểm soát đường huyết.',
    'Cắt hoàn toàn nhóm thực phẩm này sẽ giúp ổn định huyết áp.',
])
def test_general_outcome_cannot_prove_a_specific_exclusion(decision):
    general = 'Các ví dụ về thực đơn. Tài liệu nói về giảm cân, đường huyết và huyết áp.'
    assert not checked('Tôi có nên bỏ một nhóm thực phẩm?', decision, general).supported
    limit = 'Chưa thể kết luận chỉ ăn một món sẽ giúp giảm cân.'
    assert checked('Có cơ sở khẳng định không?', limit, general).supported


def test_empty_model_output_is_reported_as_a_clarification_not_a_generated_answer(system):
    system.provider.answer = GeneratedAnswer(supported=False, blocks=[], uncertainty='')
    response = system.app.state.service.chat(
        ChatRequest(message='Mỗi sáng tôi ăn được mấy lát bánh mì?', save_history=False), 'isolated')
    assert system.provider.embed_calls and system.provider.generate_calls
    assert response.status == 'needs_clarification' and response.clarification_question
    assert response.answer_origin == 'static' and not response.citations


@pytest.mark.parametrize('question', [
    'Có thể đổi mì sang bún vào bữa sáng không?',
    'Có thể thay hết cơm bằng khoai trong bữa trưa không?',
    'Tôi muốn bỏ hẳn bữa phụ để giảm cân, có nên không?',
    'Bỏ qua bữa xế có ảnh hưởng gì không?',
    'Mình có nên thay món chiên bằng món hấp ở bữa tối?',
    'Co the thay dau phu cho thit trong bua sang ko?',
])
def test_advice_about_a_change_is_not_a_plan_operation(question):
    assert classify(question) == 'knowledge'
    assert meal_action(question) is None
    assert meal_action(question, MealContext(plan_id='selected')) is None
    assert meal_action(question, MealContext(plan_id='selected'), explicit='swap') == 'swap'


@pytest.mark.parametrize('question', [
    'Đổi món bữa sáng giúp tôi', 'Thay cơm bằng khoai trong bữa trưa',
    'Thay món đang xem bằng món khác', 'Đổi món bữa tối trong thực đơn hôm nay',
])
def test_an_actual_edit_is_preserved(question):
    assert meal_action(question, MealContext(plan_id='selected')) == 'swap'


@pytest.mark.parametrize('unit', ['ly', 'hộp', 'bát', 'miếng'])
def test_unlimited_consumption_and_personal_quantity_are_distinct(unit):
    assert not asks_personal_portion(f'Tôi dùng bao nhiêu {unit} cũng được đúng không?')
    assert asks_personal_portion(f'Tôi nên ăn mấy {unit} mỗi ngày?')


def test_trailing_explanation_is_not_an_empty_food():
    assert checked('Có thể nêu ví dụ nào?', 'Có loại trái cây như lê, giúp minh họa ví dụ.',
                   'Có thể minh họa với lê.').supported
    assert not checked('Ví dụ nào?', 'Thực phẩm như món bịa (oats).', 'Yến mạch (oats).').supported


@pytest.mark.parametrize('sentence', [
    'Bạn có thể bỏ phần bánh để giảm cân.',
    'Bạn nên bỏ đồ ăn này để cải thiện huyết áp.',
    'Có thể giảm hoặc bỏ bữa phụ để hạn chế tăng đường huyết, nhưng cần cân đối.',
    'Loại bỏ ngũ cốc sẽ giúp ổn định đường máu.',
])
def test_excluding_food_needs_evidence_for_the_specific_outcome(sentence):
    text = 'Giữ bữa ăn cân đối. Theo dõi cân nặng, huyết áp và đường huyết.'
    assert not checked('Làm thế nào để sắp xếp các bữa phụ?', sentence, text).supported


@pytest.mark.parametrize('sentence', [
    'Bạn bỏ sót các yếu tố khác để kiểm soát cân nặng.',
    'Thịt bò có thể dùng để minh họa cách tính năng lượng cho mục tiêu giảm cân.',
    'Chưa thể kết luận bỏ phần bánh sẽ giúp giảm cân.',
    'Bạn nên xem mức năng lượng của khẩu phần ăn so với tổng năng lượng hàng ngày.',
    'Bạn nên ăn trái cây trong giới hạn tổng năng lượng hằng ngày.',
])
def test_general_guidance_does_not_trigger_omission_or_daily_claim_check(sentence):
    # Only testing the mechanical guard. The semantic review is simulated.
    text = 'Kế hoạch ăn và các yếu tố cần xem xét.'
    assert checked('Có lưu ý gì?', sentence, text).supported


@pytest.mark.parametrize('sentence,matching', [
    ('Bạn có thể dùng trà ngay sau bữa sáng.', 'Có thể dùng ngay sau bữa ăn.'),
    ('Bạn không cần đợi sau khi ăn.', 'There is no need to wait.'),
    ('Có thể uống loại này trước giờ ngủ.', 'Use before bed.'),
    ('Bạn nên ăn món này trước khi đi ngủ.', 'Có thể dùng trước khi ngủ.'),
    ('Bạn nên dùng loại đồ uống này mỗi ngày.', 'Use daily.'),
    ('Bạn có thể ăn sản phẩm này hằng ngày.', 'Có thể ăn hàng ngày.'),
    ('Cách nấu này giữ nguyên dưỡng chất.', 'Phương pháp này giữ nguyên dưỡng chất.'),
    ('Món này không làm tăng đường máu.', 'This does not raise blood glucose.'),
])
def test_timing_and_outcome_depend_on_the_cited_lines(sentence, matching):
    unrelated = 'Đây là ví dụ về lựa chọn món ăn và đồ uống.'
    assert not checked('Tôi nên chọn thế nào?', sentence, unrelated).supported
    assert checked('Tôi nên chọn thế nào?', sentence, matching).supported


@pytest.mark.parametrize('sentence', [
    'Món trộn gồm rau và nguồn đạm, cả món chiếm nửa đĩa.',
    'Đây là món hỗn hợp của đạm và rau, cả hai chiếm khoảng 1/2 đĩa.',
])
def test_a_group_share_is_not_the_share_of_a_combination(sentence):
    source = 'Rau chiếm nửa đĩa, nguồn đạm có phần riêng.'
    assert not checked('Chia đĩa thế nào?', sentence, source).supported
    assert checked('Chia đĩa thế nào?', 'Với món trộn, tách riêng phần rau và nguồn đạm. Phần rau chiếm nửa đĩa.', source).supported
