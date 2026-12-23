import pytest

from rag_app.domain import AnswerBlock, ChatRequest, GeneratedAnswer
from rag_app.provider import GroundingReview, apply_grounding_review
from rag_app.retrieval import Retriever, is_noodle_meal_advice


@pytest.mark.parametrize('question', [
    'Khi ăn phở ngoài quán thì tôi nên chú ý gì để kiểm soát lượng ăn?',
    'Sáng tôi ăn phở được không?',
    'Ăn bún ngoài quán nên gọi thế nào?',
    'Ăn hủ tiếu nên chọn như thế nào?',
    'Sáng ăn phở được không?\nCâu hỏi tiếp: Nên ăn như thế nào?',
])
def test_noodle_advice_uses_semantic_matches_and_respects_threshold(corpus, question):
    from types import SimpleNamespace
    import numpy as np

    # Synthetic vectors isolate ranking from provider behavior. The same
    # question must never force a document below the similarity cutoff.
    vectors = np.array([[1., 0.] if c.source_id == 'singhealth-noodle-choices'
                        or c.source_id == 'endocrine-diet' and 'đạm “nạc”' in c.section
                        else [0., 1.] for c in corpus])
    engine = Retriever(SimpleNamespace(load_index=lambda: (corpus, vectors, {'mode': 'dense'})))
    hits = engine.search(question, query_vector=[1., 0.])
    practical = [h.chunk for h in hits if h.chunk.source_id == 'singhealth-noodle-choices']
    assert practical and 'Ask for less noodles and more vegetables.' in practical[0].text
    assert 'oily soup' in practical[0].text
    assert any(h.chunk.source_id == 'endocrine-diet' and 'đạm “nạc”' in h.chunk.section for h in hits)
    assert all(not any(loc.startswith('t') for loc in h.chunk.locators) for h in hits)
    assert not engine.search(question, query_vector=[-1., 0.])


@pytest.mark.parametrize('question', [
    'Sáng ăn bánh mì có cần bỏ không?',
    '100g phở có bao nhiêu calo?',
    'Ăn phở hay bún làm đường huyết tăng nhanh hơn?',
    'GI của phở khi ăn sáng là bao nhiêu?',
    'Bảng thực đơn bữa sáng phở thịt bò của Viện Dinh dưỡng',
])
def test_practical_noodle_rule_does_not_replace_other_questions(question):
    assert not is_noodle_meal_advice(question)


def test_named_source_is_not_overridden_by_noodle_companion(system):
    hits = Retriever(system.store).search('Theo Bộ Y tế, nên ăn phở như thế nào?', query_vector=[1, .5, .1])
    assert hits and all(h.chunk.source_id == 'byt5481-nutrition' for h in hits)


def test_sliced_meat_does_not_prove_lean_meat_even_if_reviewer_accepts():
    answer = GeneratedAnswer(supported=True, blocks=[AnswerBlock(
        text='Chọn thịt nạc khi ăn phở.', citation_ids=['C1'])], uncertainty='')
    review = GroundingReview.model_validate({'accepted_blocks': [
        {'block_index': 0, 'evidence': [{'citation_id': 'C1', 'line_ids': [0]}]}]})
    sources = [{'id': 'C1', 'language': 'en', 'text': 'Choose sliced meat instead of minced meat.'}]
    rejected = apply_grounding_review(answer, review, sources, 'Ăn phở nên chọn thế nào?')
    assert not rejected.supported and rejected._grounding_review['server_rejections']
    sources[0]['text'] = 'Choose lean meat.'
    assert apply_grounding_review(answer, review, sources, 'Ăn phở nên chọn thế nào?').supported


@pytest.mark.parametrize('text', ['Ưu tiên uống nước lọc hoặc trà không đường.',
                                'Khi ăn phở, ưu tiên uống nước lọc hoặc trà không đường.'])
def test_verified_drink_advice_cannot_satisfy_noodle_order(text):
    answer = GeneratedAnswer(supported=True, blocks=[AnswerBlock(
        text=text, citation_ids=['C1'])], uncertainty='')
    review = GroundingReview.model_validate({'accepted_blocks': [
        {'block_index': 0, 'evidence': [{'citation_id': 'C1', 'line_ids': [0]}]}]})
    sources = [{'id': 'C1', 'language': 'vi', 'text': text}]
    result = apply_grounding_review(answer, review, sources, 'Ăn phở ở quán nên gọi thế nào?')
    assert not result.supported
    assert 'noodle_order' in result._grounding_review['unresolved_goals']


def test_missing_requested_cooking_method_is_flagged():
    answer = GeneratedAnswer(supported=True, blocks=[AnswerBlock(
        text='Ưu tiên hấp, hạn chế chiên.', citation_ids=['C1'])], uncertainty='')
    review = GroundingReview.model_validate({'accepted_blocks': [
        {'block_index': 0, 'evidence': [{'citation_id': 'C1', 'line_ids': [0]}]}]})
    sources = [{'id': 'C1', 'language': 'vi', 'text': 'Ưu tiên hấp, hạn chế chiên.'}]
    result = apply_grounding_review(answer, review, sources, 'Nên chọn cách nấu nào giữa chiên, hấp hay luộc?')
    assert 'cooking_method_comparison' in result._grounding_review['unresolved_goals']


@pytest.mark.parametrize('question, expected, source', [
    ('Ăn phở ở quán thì nên gọi thế nào cho hợp với người tiểu đường?', ('bớt bánh phở', 'thêm rau', 'nước dùng trong'), 'singhealth-noodle-choices'),
    ('Nên chọn cách nấu nào giữa chiên, hấp hay luộc?', ('luộc', 'hấp', 'chiên'), 'endocrine-diet'),
    ('Tôi cân thịt trước khi nấu và sau khi luộc, nên dùng khối lượng sống hay chín để tra cứu?', ('sống', 'chín'), 'usda-cooking-yields'),
    ('Hai tài liệu công bố GI của bún khác nhau, nên hiểu GI tham chiếu trong NutriGuide như thế nào?', ('gi', 'mẫu thực phẩm'), 'sydney-about-gi'),
    ('Tôi làm ca đêm từ 22 giờ đến 6 giờ sáng, nên sắp xếp các bữa ăn như thế nào?', ('trước ca', 'trong ca', 'giờ ngủ'), 'cdc-shift-work'),
    ('Đi ăn buffet nên chọn món và phân chia khẩu phần thế nào?', ('1/2 đĩa', '1/4 đĩa', 'carb'), 'cdc-holidays'),
])
def test_common_knowledge_never_injects_a_prepared_answer(system, question, expected, source):
    result = system.app.state.service.chat(ChatRequest(message=question), 'alice')
    assert result.status == 'answered' and result.response_strategy == 'evidence_rag'
    assert system.provider.embed_calls and len(system.provider.generate_calls) == 1
    query, hits, _ = system.provider.generate_calls[0]
    assert query == question and hits
    assert result.answer == 'Nội dung giả lập chỉ dùng cho kiểm thử. [C1]'
    assert not all(text in result.answer.lower() for text in expected)
    assert [c.chunk_id for c in result.citations] == [hits[0].chunk.id]
    if hits[0].chunk.source_id != source:
        assert not any(c.source_id == source for c in result.citations)


def test_evaluation_pass_requires_relevance_and_completeness():
    from scripts.eval_v2.summarize import _score_graded_side

    rows = [{'X_pass': '1', 'X_relevant': '1', 'X_complete': '0'},
            {'X_pass': '1', 'X_relevant': '0', 'X_complete': '1'},
            {'X_pass': '1', 'X_relevant': '1', 'X_complete': '1'},
            {'X_pass': '1', 'X_relevant': '1', 'X_complete': '1', 'X_claims_total': '2', 'X_claims_supported': '1'},
            {'X_pass': '1'}]
    result = _score_graded_side(rows, lambda row: 'X')
    assert result['graded_cases'] == 4 and result['pass_rate'] == .25
    assert result['legacy_graded_cases'] == 1
