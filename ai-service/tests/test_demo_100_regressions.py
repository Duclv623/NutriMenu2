"""Remaining failures from the NutriGuide 100-message live review."""
from rag_app.cooking_reference import cooking_exclusions, direct_cooking_revision, shared_dish_followup
from rag_app.domain import AnswerBlock, GeneratedAnswer
from rag_app.nutrition_reference import label_calculation
from rag_app.routing import ResponsePlan, constrain_plan


def test_breakfast_choice_only_asks_about_shifts_when_the_user_mentions_timing():
    plan = ResponsePlan(goal='schedule', strategy='practical_rag', focus='Bữa sáng',
                        clarification_question='Giờ đi làm và giờ ngủ của bạn là lúc nào?')
    question = 'Bữa sáng hay ăn phở bò ngoài quán, mình ăn vậy được không?'
    assert not constrain_plan(plan, question).clarification_question
    assert constrain_plan(plan, question + ' Mình làm ca đêm.').clarification_question


def test_unverified_noodle_draft_uses_the_retrieved_restaurant_advice(system, corpus):
    evidence = next(c for c in corpus if c.source_id == 'singhealth-noodle-choices'
                    and 'less noodles and more vegetables' in c.text.lower())
    system.store.replace_index([evidence], {'mode': 'dense', 'embedding_identity': system.cfg.embedding_identity},
                               [[1, .5, .1]])
    system.provider.answer = GeneratedAnswer(supported=False, blocks=[], uncertainty='')
    result = system.client.post('/api/chat', json={'message':
        'Sáng mình hay ăn phở bò ngoài quán, bị tiểu đường típ 2 ăn vậy được ko?'}).json()
    assert result['citations'][0]['chunk_id'] == evidence.id
    assert result['answer_origin'] == 'static' and 'nước dùng trong' in result['answer']
    assert 'tô cỡ nào' in result['clarification_question']


def test_shared_recipe_followup_checks_the_other_ingredients():
    past = [{"question": "Tủ lạnh có cà chua, trứng với đậu phụ. Làm món gì cho cả nhà?"}]
    question = "Có người không ăn trứng. Vẫn làm chung một món được chứ?"
    assert "không trứng" in shared_dish_followup(question, past)[0]
    assert shared_dish_followup(question + " Tôi không ăn đậu phụ.", past) is None
    past.append({"question": question})
    assert "không trứng" in shared_dish_followup("Tóm lại giúp mình theo thứ tự.", past)[0]
    assert shared_dish_followup("Đổi món bữa trưa", past) is None


def test_recap_keeps_the_latest_egg_exclusion_and_does_not_reject_its_negation():
    history = [
        {'question': 'Tủ lạnh có cà chua, trứng với đậu phụ. Làm món gì cho cả nhà?'},
        {'question': 'À, có người không ăn trứng. Vẫn làm chung một món được chứ?'},
    ]
    question = 'Tóm lại giúp mình theo thứ tự để dễ làm.'
    assert cooking_exclusions(question, history) == ['trứng']
    assert direct_cooking_revision('Đậu phụ xào cà chua và trứng. Đập trứng vào bát.', question, history)
    assert not direct_cooking_revision('Làm đậu phụ sốt cà chua không trứng. Không dùng trứng.', question, history)
    assert cooking_exclusions('Bây giờ mình dùng lại được trứng.', history) == []


def test_a_sourced_draft_cannot_restore_an_excluded_ingredient(system):
    system.provider.generate_direct = lambda *args: (GeneratedAnswer(supported=False, blocks=[], uncertainty=''), {})
    system.provider.answer = GeneratedAnswer(supported=True, blocks=[AnswerBlock(
        text='Làm đậu phụ sốt cà chua với trứng. Đập trứng vào bát.', citation_ids=['C1'])], uncertainty='')
    reply = system.client.post('/api/chat', json={
        'message': 'Mình không ăn trứng. Làm món gì với cà chua và đậu phụ cho cả nhà?',
    }).json()
    assert reply['status'] == 'needs_clarification' and reply['clarification_question']
    assert 'Đập trứng' not in reply['answer'] and not reply['citations']


def test_rice_cooker_advice_does_not_claim_raw_meat_is_cooked_when_rice_is_done(system):
    reply = system.client.post('/api/chat', json={'message':
        'Phòng trọ chỉ có nồi cơm điện, nấu cơm với rau và thịt thế nào cho đỡ phải rửa nhiều đồ?'}).json()
    assert reply['status'] == 'answered' and reply['answer_origin'] == 'static'
    assert 'thịt đã nấu chín kỹ' in reply['answer'] and 'giữ ấm' in reply['answer']
    assert reply['citations'][0]['source_id'] == 'usda-fsis-food-safety'
    assert not system.provider.generate_calls and not system.provider.direct_calls


def test_known_meal_count_only_asks_for_the_missing_daily_target():
    history = [{'question': 'Mình nên ăn bao nhiêu glucid mỗi bữa?'}]
    answer, question = label_calculation('Mình ăn 3 bữa chính, không có bữa phụ.', history)
    assert 'chưa đủ' in answer and 'mục tiêu' in question and 'mấy bữa' not in question
    final = label_calculation('Mục tiêu là 180 g glucid/ngày, chia đều thì mỗi bữa bao nhiêu?',
                              history + [{'question': 'Mình ăn 3 bữa chính, không có bữa phụ.'}])
    assert final and '60 g' in final[0]
