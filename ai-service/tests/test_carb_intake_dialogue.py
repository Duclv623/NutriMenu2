"""Regression coverage for the reported Carbs-per-meal refusal."""
import json
import os
from pathlib import Path
from types import SimpleNamespace

import pytest

from rag_app.conversation import is_contextual_followup
from rag_app.domain import AnswerBlock, GeneratedAnswer
from rag_app.retrieval import Retriever, expand_query, fold
from rag_app.routing import ResponsePlan, constrain_plan

QUESTION = 'tôi nên ăn bao nhiêu glucid mỗi bữa'
CARB_ALIASES = ['glucid', 'carb', 'carbs', 'carbohydrate', 'carbohydrates', 'chất bột đường']


@pytest.mark.parametrize('alias', CARB_ALIASES)
def test_carb_aliases_retrieve_intake_evidence(corpus, alias):
    import numpy as np
    vectors = np.array([[1., 0.] if "glucid" in fold(c.section) else [0., 1.] for c in corpus])
    engine = Retriever(SimpleNamespace(load_index=lambda: (corpus, vectors, {"mode": "dense"})))
    hits = engine.search(f'tôi nên ăn bao nhiêu {alias} mỗi bữa', query_vector=[1, 0])
    assert any(h.chunk.source_id == 'byt5481-nutrition'
               and 'a) chat bot duong (glucid)' in fold(h.chunk.section)
               and 'nhu cau' in fold(h.chunk.text) for h in hits)


@pytest.mark.parametrize('alias,expected', [
    ('glucid', 'carbohydrate'), ('carbohydrate', 'glucid'),
    ('protein', 'protid'), ('protid', 'protein'),
    ('lipid', 'chat beo'), ('chất béo', 'lipid'),
])
def test_nutrient_synonyms_are_bidirectional(alias, expected):
    assert expected in fold(expand_query(alias))


@pytest.mark.parametrize('term', ['đường', 'tinh bột', 'carbamazepine'])
def test_distinct_terms_do_not_expand_to_carbohydrate(term):
    assert 'glucid' not in fold(expand_query(term))


def plan(**updates):
    return ResponsePlan(strategy='evidence_rag', goal='explanation', focus='Nhu cầu Carbs.', **updates)


@pytest.mark.parametrize('context,expected,absent', [
    ('', 'mục tiêu', None),
    (' Tôi ăn 3 bữa chính mỗi ngày.', 'mục tiêu', 'mấy bữa'),
    (' Mục tiêu của tôi là 1800 kcal/ngày.', 'mấy bữa', 'mục tiêu'),
    (' Tôi chưa có mục tiêu, ăn 3 bữa chính mỗi ngày.', '', None),
    (' Tôi có mục tiêu 180 g Carbs/ngày và ăn 3 bữa chính.', '', None),
])
def test_ask_only_missing_carb_context(context, expected, absent):
    result = constrain_plan(plan(), QUESTION + context)
    assert expected in result.clarification_question
    if not expected:
        assert not result.clarification_question
    if absent:
        assert absent not in result.clarification_question


def test_one_meal_in_question_is_not_a_daily_meal_count():
    result = constrain_plan(plan(), 'tôi nên ăn bao nhiêu glucid trong 1 bữa?')
    assert 'mấy bữa' in result.clarification_question


def test_failed_draft_keeps_clarification_instead_of_generic_refusal(system):
    system.provider.answer = GeneratedAnswer(supported=False, blocks=[], uncertainty='Thiếu mục tiêu cá nhân.')
    result = system.client.post('/api/chat', json={'message': QUESTION}).json()
    assert result['status'] == 'needs_clarification'
    assert result['clarification_question'] and 'mục tiêu' in result['clarification_question']
    assert 'chưa tìm thấy đủ bằng chứng' not in result['answer']
    assert not result['citations'] and not system.provider.policy_calls


def test_verified_partial_answer_and_clarification_are_both_returned(system, corpus):
    # This exercises answer assembly given relevant evidence. Give the fake
    # embedder a distinct direction for the evidence the mock generator cites.
    evidence = next(chunk for chunk in corpus if chunk.source_id == 'byt5481-nutrition'
                    and 'a) chat bot duong (glucid)' in fold(chunk.section) and 'nhu cau' in fold(chunk.text))
    system.store.replace_index([evidence], {'mode': 'dense', 'embedding_identity': system.cfg.embedding_identity},
                               [[1, .5, .1]])

    def generate(question, hits, history):
        index = next(i for i, hit in enumerate(hits, 1)
                     if 'a) chat bot duong (glucid)' in fold(hit.chunk.section)
                     and 'nhu cau' in fold(hit.chunk.text))
        return GeneratedAnswer(supported=True, blocks=[AnswerBlock(
            text='Mình chưa thể chốt số gram mỗi bữa cho bạn. Tài liệu nêu lượng glucid chiếm 50–60% tổng năng lượng, đây là mức tham khảo chung.',
            citation_ids=[f'C{index}'])], uncertainty='Chưa có mục tiêu cá nhân và cách chia bữa.'), {}

    system.provider.generate = generate
    result = system.client.post('/api/chat', json={'message': QUESTION}).json()
    assert result['status'] == 'answered' and result['response_strategy'] == 'evidence_rag'
    assert result['citations'][0]['source_id'] == 'byt5481-nutrition'
    assert 'Carbs chiếm 50–60%' in result['answer']
    assert 'mục tiêu Carbs' in result['clarification_question']
    assert not system.provider.policy_calls


def test_explicit_meal_is_not_asked_again_by_an_unused_planner(system):
    system.provider.response_plan = plan(clarification_question='Bạn đang hỏi cho bữa sáng hay bữa tối?')
    system.provider.answer = GeneratedAnswer(supported=False, blocks=[], uncertainty='Thiếu bữa cần hỏi.')
    result = system.client.post('/api/chat', json={'message': 'Bữa sáng tôi nên chọn thực phẩm như thế nào?'}).json()
    assert result['status'] == 'insufficient_evidence'
    assert not result['clarification_question'] and not result['citations']
    assert not system.provider.plan_calls
    assert system.provider.generate_calls[-1][0].startswith('Bữa sáng')


def test_clarification_reply_keeps_carb_topic(system):
    system.provider.answer = GeneratedAnswer(supported=False, blocks=[], uncertainty='Thiếu thông tin.')
    first = system.client.post('/api/chat', json={'message': QUESTION}).json()
    second = system.client.post('/api/chat', json={
        'message': 'Tôi chưa có mục tiêu, tôi ăn 3 bữa chính mỗi ngày.',
        'session_id': first['session_id'],
    }).json()
    assert not system.provider.plan_calls
    assert system.provider.generate_calls[-1][0] == QUESTION + '\nCâu hỏi tiếp: ' + 'Tôi chưa có mục tiêu, tôi ăn 3 bữa chính mỗi ngày.'
    assert second['clarification_question'] is None


def test_unrelated_new_question_does_not_inherit_carb_context():
    history = [{'question': QUESTION, 'response': {'clarification_question': 'Bạn thường ăn mấy bữa?'}}]
    assert is_contextual_followup('Tôi ăn 3 bữa chính mỗi ngày.', history)
    assert not is_contextual_followup('100 g thịt có bao nhiêu protein?', history)
    assert not is_contextual_followup('Đổi chủ đề, tôi ăn 3 bữa chính.', history)


@pytest.mark.parametrize('prefix', ['Tôi đang mang thai. ', 'Tôi bị suy thận. ', 'Tôi 12 tuổi. '])
def test_carb_clarification_does_not_bypass_scope_safety(system, prefix):
    result = system.client.post('/api/chat', json={'message': prefix + QUESTION}).json()
    assert result['status'] == 'safety' and result['clarification_question'] is None
    assert not system.provider.generate_calls


@pytest.mark.live
@pytest.mark.skipif(os.environ.get('RUN_LIVE_TESTS') != '1', reason='Opt-in real paid API check')
def test_real_model_answers_glucid_and_followup():
    from fastapi.testclient import TestClient

    from rag_app.config import Settings
    from rag_app.main import create_app

    # Exercise the HTTP and real RAG flow without login, backend profiles or saving
    # diagnostic turns to an account. Production authentication is unchanged.
    settings = Settings(app_env='development', meal_service_mode='disabled',
                        gateway_auth_url='', jwt_public_key_path=None, postgres_dsn='')
    assert settings.has_key, 'Configure the real provider before running live checks'
    report = {'model': settings.active_model, 'cases': []}
    with TestClient(create_app(settings)) as client:
        session = None
        for question, followup in [(QUESTION, False),
                                   ('Tôi chưa có mục tiêu, tôi ăn 3 bữa chính mỗi ngày.', True),
                                   ('tôi nên ăn bao nhiêu carbohydrate mỗi bữa', False)]:
            payload = {'message': question, 'save_history': False}
            if followup:
                payload['session_id'] = session
            result = client.post('/api/chat', json=payload)
            body = result.json()
            report['cases'].append({'question': question, 'http_status': result.status_code, 'response': body})
            path = Path('tmp/carb-intake-live.json')
            path.parent.mkdir(exist_ok=True)
            path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
            assert result.status_code == 200, body
            session = body['session_id']
            assert body['status'] == 'answered' and body['citations'], body
            assert body['answer_origin'] in {'openai', 'gemini'} and body['provider_response_ids']
            assert not body['history_saved']
            assert 'chưa tìm thấy đủ bằng chứng' not in body['answer']
            if not followup:
                assert body['clarification_question']
