"""End-to-end routing tests. No access to model keys or expected answers."""
from rag_app.domain import AnswerBlock, ChatRequest, GeneratedAnswer
from rag_app.provider import ProviderUnavailable
from scripts.run_rag_90 import questions


def test_every_benchmark_turn_uses_evidence_without_answer_insertion(system):
    service = system.app.state.service
    provider = system.provider
    for n, item in enumerate(questions(), 1):
        marker = f'Kết quả mô hình giả lập số {n}.'
        provider.answer = GeneratedAnswer(supported=True, blocks=[
            AnswerBlock(text=marker, citation_ids=['C1'])], uncertainty='')
        response = service.chat(ChatRequest(message=item['question'], save_history=False), 'alice')
        assert response.response_strategy == 'evidence_rag', item['id']
        assert response.retrieval_method == 'dense'
        assert len(provider.embed_calls) == len(provider.generate_calls) == n
        question, hits, history = provider.generate_calls[-1]
        assert question == item['question'] and not history
        assert 1 <= len(hits) <= 7
        assert response.answer == f'{marker} [C1]'
        assert [c.chunk_id for c in response.citations] == [hits[0].chunk.id]
    assert not provider.plan_calls and not provider.direct_calls and not provider.practical_calls
    assert not provider.policy_calls


def test_outage_never_serves_a_canned_advice_or_unverified_excerpt(system, monkeypatch):
    service = system.app.state.service
    def fail(*args):
        raise ProviderUnavailable()
    for operation, message in [('generate', 'Tôi có thể ăn cơm trắng không?'),
                               ('embed', 'Tôi ăn chuối được không?')]:
        with monkeypatch.context() as patch:
            patch.setattr(system.provider, operation, fail)
            response = service.chat(ChatRequest(message=message), 'alice')
            assert response.status == 'insufficient_evidence'
            assert not response.citations and not response.model
            assert response.response_strategy == 'policy' and 'gián đoạn' in response.answer

