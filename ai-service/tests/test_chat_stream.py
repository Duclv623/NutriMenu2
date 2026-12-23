import json
from contextlib import contextmanager
from threading import Event
from types import SimpleNamespace

import httpx
import pytest

from rag_app.chat_stream import ReplyStream, StreamClosed, active_reply, checked_answer_parts
from rag_app.config import Settings
from rag_app.domain import GeneratedAnswer
from rag_app.gemini_provider import GeminiProvider
from rag_app.provider import GroundingReview, OpenAIProvider


def test_only_verified_parenthetical_source_ids_are_deduplicated():
    block = SimpleNamespace(text='Tóm tắt (theo khẩu phần). (C1, C2)', citation_ids=['C1', 'C2'])
    parts, used, error = checked_answer_parts([block], {'C1', 'C2'})
    assert not error and used == ['C1', 'C2']
    assert parts == ['Tóm tắt (theo khẩu phần). [C1] [C2]']
    block.text = 'Tóm tắt (C7).'
    assert checked_answer_parts([block], {'C1', 'C2', 'C7'})[2] == 'unapproved_link_or_marker'


def test_grouped_citations_must_match_this_reviewed_block():
    block = SimpleNamespace(text='Theo nguồn [C1, C4].', citation_ids=['C1', 'C4'])
    parts, used, error = checked_answer_parts([block], {'C1', 'C4'})
    assert not error and used == ['C1', 'C4']
    assert parts == ['Theo nguồn. [C1] [C4]']
    block.text = 'Theo nguồn [C1,C3].'
    assert checked_answer_parts([block], {'C1', 'C3', 'C4'})[2] == 'unapproved_link_or_marker'


def review_item(index, citation='C1'):
    return {'block_index': index, 'answers_question': True, 'depends_on_blocks': [],
            'evidence': [{'citation_id': citation, 'line_ids': [0]}]}


def draft():
    return GeneratedAnswer(supported=True, blocks=[
        {'text': 'Chất xơ có trong trái cây.', 'citation_ids': ['C1']},
        {'text': 'Rau xanh cũng cung cấp chất xơ.', 'citation_ids': ['C1']},
    ], uncertainty='')


EXCERPTS = [{'id': 'C1', 'text': 'Trái cây và rau xanh cung cấp chất xơ.'}]


def streamed_review(provider, events):
    token = active_reply.set(ReplyStream(events.append, Event()))
    try:
        return provider.review_answer(draft(), EXCERPTS, 'Chất xơ là gì?',
                                      model=provider.settings.openai_model, input=[],
                                      text_format=GroundingReview, max_output_tokens=400, store=False)
    finally:
        active_reply.reset(token)


def test_reset_replaces_partial_answer_only_once_and_respects_disconnect():
    events, stopped = [], Event()
    stream = ReplyStream(events.append, stopped)
    stream.reset_draft()
    stream.prefix("Đang trả lời. [C1]")
    stream.reset_draft()
    stream.reset_draft()
    stream.prefix("Trả lời lại. [C2]")
    assert stream.text == "Trả lời lại. [C2]"
    assert events == [
        {"type": "delta", "text": "Đang trả lời. [C1]"},
        {"type": "reset_draft"},
        {"type": "delta", "text": "Trả lời lại. [C2]"},
    ]
    stopped.set()
    with pytest.raises(StreamClosed):
        stream.reset_draft()


def test_carbs_label_stays_consistent_between_streamed_and_final_text():
    events = []
    stream = ReplyStream(events.append, Event())
    stream.prefix('Glucid theo nguồn NIN. [C1]')
    stream.prefix('Carbs theo nguồn NIN. [C1]\n\n15 g glucid. [C2]')
    assert ''.join(event['text'] for event in events) == 'Carbs theo nguồn NIN. [C1]\n\n15 g Carbs. [C2]'


def test_openai_delivers_a_checked_paragraph_before_the_rest_of_the_review():
    events = []
    review = GroundingReview.model_validate({'accepted_blocks': [review_item(0), review_item(1)]})

    class Stream:
        def __iter__(self):
            yield SimpleNamespace(type='response.output_text.delta', delta='{"accepted_bl')
            yield SimpleNamespace(type='response.output_text.delta', delta='ocks": [' + json.dumps(review_item(0)))
            assert events == [{'type': 'delta', 'text': 'Chất xơ có trong trái cây. [C1]'}]
            yield SimpleNamespace(type='response.output_text.delta', delta=',' + json.dumps(review_item(1)) + ']}')

        def get_final_response(self):
            return SimpleNamespace(output_parsed=review)

    @contextmanager
    def stream(**options):
        assert options['text_format'] is GroundingReview
        yield Stream()

    provider = OpenAIProvider(Settings(_env_file=None), client=SimpleNamespace(responses=SimpleNamespace(stream=stream)))
    assert streamed_review(provider, events).output_parsed == review
    assert events[1]['text'] == '\n\nRau xanh cũng cung cấp chất xơ. [C1]'


def test_gemini_ndjson_progress_excludes_unverified_blocks():
    events = []
    first = '{"accepted_blocks": [' + json.dumps(review_item(0))
    last = ',' + json.dumps(review_item(1, 'C999')) + ']}'

    def packet(text, finish=None):
        candidate = {'content': {'parts': [{'text': text}]}}
        if finish:
            candidate['finishReason'] = finish
        return ('data: ' + json.dumps({'responseId': 'review-1', 'candidates': [candidate]}) + '\n\n').encode()

    class Upstream(httpx.SyncByteStream):
        def __iter__(self):
            yield packet(first)
            assert len(events) == 1
            yield packet(last, 'STOP')

    def upstream(request):
        assert request.url.path.endswith(':streamGenerateContent') and request.url.params['alt'] == 'sse'
        return httpx.Response(200, stream=Upstream())

    settings = Settings(_env_file=None, gemini_api_key='test-only', gemini_request_interval=0)
    provider = GeminiProvider(settings, httpx.MockTransport(upstream))
    try:
        assert streamed_review(provider, events).id == 'review-1'
        assert events == [{'type': 'delta', 'text': 'Chất xơ có trong trái cây. [C1]'}]
    finally:
        provider.close()


def test_food_lookup_sends_text_then_final_result_and_preserves_session(system):
    path = '/api/chat/stream'
    reply = system.client.post(path, json={'message': '100g sữa bò tươi có bao nhiêu calo?'})
    assert reply.status_code == 200 and 'application/x-ndjson' in reply.headers['content-type']
    events = [json.loads(line) for line in reply.iter_lines()]
    assert events[0] == {'type': 'start'}
    assert events[-1]['type'] == 'result'
    result = events[-1]['response']
    assert result['response_strategy'] == 'structured_lookup' and result['citations']
    assert ''.join(event['text'] for event in events if event['type'] == 'delta') == result['answer']
    again = system.client.post(path, json={'message': '100g sữa bò tươi có bao nhiêu calo?', 'session_id': result['session_id']})
    final = json.loads(list(again.iter_lines())[-1])['response']
    assert final['session_id'] == result['session_id']
