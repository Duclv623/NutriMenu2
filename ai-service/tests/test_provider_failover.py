"""Real chat routing, validation and SDK parsing over local fake transports."""

import asyncio
import json
from threading import Event
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from openai import OpenAI
from pydantic import SecretStr

from rag_app.chat_stream import ReplyStream, StreamClosed, active_reply
from rag_app.config import Settings
from rag_app.domain import Chunk, Hit
from rag_app.gemini_provider import GeminiProvider
from rag_app.main import create_app
from rag_app.provider import (
    OpenAIProvider,
    ProviderFailure,
    ProviderUnavailable,
    create_provider,
)

PLAN = {"strategy": "evidence_rag", "goal": "source_lookup", "focus": "Dẫn nguồn."}
TEXT = "Trái cây và rau xanh cung cấp chất xơ."
DRAFT = {"supported": True, "blocks": [{"text": TEXT, "citation_ids": ["C1"]}], "uncertainty": ""}
REVIEW = {"accepted_blocks": [{"block_index": 0, "answers_question": True,
                               "evidence": [{"citation_id": "C1", "line_ids": [0]}]}]}
HIT = Hit(score=1, chunk=Chunk(
    id="chunk", source_id="test", title="Test", text=TEXT, section="Test", pages=[1],
    printed_pages=[1], filename="test.pdf", year=2025, version="1", sha256="a" * 64, token_count=10,
))


def packet(value, *, finish="STOP"):
    candidate = {"content": {"parts": [{"text": json.dumps(value)}]}}
    if finish:
        candidate["finishReason"] = finish
    data = {"responseId": "gemini-id", "candidates": [candidate]}
    return ("data: " + json.dumps(data) + "\n\n").encode()


def sdk_response(value, stream):
    response = {
        "id": "resp_test", "object": "response", "status": "completed", "model": "gpt-4.1-mini",
        "output": [{"type": "message", "id": "msg_1", "status": "completed", "role": "assistant",
                    "content": [{"type": "output_text", "text": json.dumps(value), "annotations": []}]}],
        "usage": {"input_tokens": 10, "output_tokens": 20, "total_tokens": 30},
    }
    if not stream:
        return httpx.Response(200, json=response)
    events = [
        {"type": "response.created", "sequence_number": 0,
         "response": {**response, "output": [], "status": "in_progress"}},
        {"type": "response.completed", "sequence_number": 1, "response": response},
    ]
    return httpx.Response(200, headers={"content-type": "text/event-stream"},
                          content="".join("data: " + json.dumps(e) + "\n\n" for e in events))


@pytest.fixture
def runtime(tmp_path, monkeypatch):
    cfg = Settings(_env_file=None, storage_dir=tmp_path, gemini_api_key="test-google",
                   openai_api_key="test-openai", gemini_request_interval=0, breaker_redis_url="")
    state = SimpleNamespace(cfg=cfg, google=[], openai=[], requests=[])

    def google(request):
        if request.url.path.endswith(":batchEmbedContents"):
            state.requests.append("embedding")
            return httpx.Response(200, json={"embeddings": [{"values": [1.0] * 768}]})
        state.requests.append("gemini")
        value = state.google.pop(0)
        if isinstance(value, Exception):
            raise value
        if isinstance(value, int):
            return httpx.Response(value)
        if isinstance(value, httpx.Response):
            return value
        return httpx.Response(200, content=packet(value))

    def openai(request):
        state.requests.append("openai")
        body = json.loads(request.content)
        assert body["model"] == "gpt-4.1-mini" and body["store"] is False
        value = state.openai.pop(0)
        if isinstance(value, int):
            return httpx.Response(value, json={"error": {"message": "upstream detail"}})
        if value == DRAFT:
            assert "Không tự thêm tên món" in body["input"][0]["content"]
        return sdk_response(value, body.get("stream"))

    def standby(settings):
        assert settings.openai_max_retries == 0
        client = OpenAI(api_key="test-openai", max_retries=settings.openai_max_retries,
                        http_client=httpx.Client(transport=httpx.MockTransport(openai)))
        return OpenAIProvider(settings, client=client)

    monkeypatch.setattr("rag_app.failover.GeminiProvider",
                        lambda settings: GeminiProvider(settings, httpx.MockTransport(google)))
    monkeypatch.setattr("rag_app.failover.OpenAIProvider", standby)
    state.provider = create_provider(cfg, runtime=True)
    yield state
    state.provider.close()


@pytest.mark.parametrize("fail", [False, True])
def test_chat_saves_one_reviewed_response_and_sticks_to_standby_for_the_turn(runtime, fail, monkeypatch):
    runtime.google = [429] if fail else [DRAFT, REVIEW]
    runtime.openai = [DRAFT, REVIEW] if fail else []
    app = create_app(runtime.cfg)
    retriever = SimpleNamespace(chunks=[HIT.chunk], chroma=True,
                                metadata={"mode": "dense", "embedding_identity": runtime.cfg.embedding_identity},
                                search=lambda *args, **kwargs: [HIT])
    saved = []
    monkeypatch.setattr(app.state.service, "retriever", lambda: retriever)
    monkeypatch.setattr(app.state.store, "save_message", lambda *args, **kwargs: saved.append(args[4]))
    with TestClient(app) as client:
        response = client.post("/api/chat", json={"message": "Ăn trái cây thế nào?", "save_history": True})
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["answer_origin"] == body["mode"] == ("openai" if fail else "gemini")
    assert body["grounding_model"] == body["model"] == ("gpt-4.1-mini" if fail else "gemini-3.5-flash-lite")
    assert len(saved) == 1 and saved[0]["answer"] == body["answer"] == TEXT + " [C1]"
    assert len(body["provider_response_ids"]) == 2
    assert runtime.requests == (["embedding", "gemini", "openai", "openai"] if fail
                                else ["embedding", "gemini", "gemini"])


@pytest.mark.parametrize("failure", [401, 403, 429, 500, 502, 504, httpx.ReadTimeout("slow")])
def test_immediate_failover(runtime, failure):
    runtime.google, runtime.openai = [failure], [PLAN]
    _, meta, _ = runtime.provider.plan_response("Test", [])
    assert meta._provider_name == "openai"
    assert runtime.requests == ["gemini", "openai"]


@pytest.mark.parametrize("failure", [503, httpx.ConnectError("offline")])
def test_retry_one_call_with_jitter(runtime, failure, monkeypatch):
    sleeps = []
    runtime.provider.start_trace()
    monkeypatch.setattr("rag_app.gemini_provider.time.sleep", sleeps.append)
    runtime.google, runtime.openai = [failure, 503], [PLAN]
    runtime.provider.plan_response("Test", [])
    assert runtime.requests == ["gemini", "gemini", "openai"]
    assert len(sleeps) == 1 and 0.5 <= sleeps[0] <= 0.8
    trace = runtime.provider.trace()
    assert trace['failed_gemini_plan_response_503'] == trace['provider_gemini_plan_response']
    assert 'provider_openai_plan_response' in trace


def test_open_generation_breaker_does_not_block_embeddings(runtime):
    runtime.google, runtime.openai = [429] * 5, [PLAN] * 6
    for _ in range(6):
        runtime.provider.start_trace()
        runtime.provider.plan_response("Test", [])
    assert runtime.requests == ["gemini", "openai"] * 5 + ["openai"]
    assert len(runtime.provider.embed(["Test"])[0]) == 768


@pytest.mark.parametrize("content", [packet({}, finish="SAFETY"), packet({"invalid": True}),
                                    b'data: {"error":{"code":400}}\n\n',
                                    b'data: {"candidates":[{"safetyRatings":[{"blocked":true}]}]}\n\n',
                                    b'data: {"promptFeedback":{"blockReason":"SAFETY"}}\n\n'])
def test_invalid_or_blocked_response_is_never_switched(runtime, content):
    runtime.google = [httpx.Response(200, content=content)]
    with pytest.raises(ProviderFailure) as caught:
        runtime.provider.plan_response("Test", [])
    assert not isinstance(caught.value, ProviderUnavailable)
    assert runtime.requests == ["gemini"]


@pytest.mark.parametrize("midstream", [False, True])
def test_sse_deadlines_cancel_stalled_read_even_with_heartbeats(runtime, midstream):
    closed = Event()

    class Stalled(httpx.AsyncByteStream):
        async def __aiter__(self):
            if midstream:
                yield packet(PLAN, finish=None)
            for _ in range(100):
                await asyncio.sleep(0.01)
                yield b": ping\n\n"
            yield packet(PLAN)

        async def aclose(self):
            closed.set()

    cfg = runtime.provider.providers["gemini"].client.settings
    if midstream:
        cfg.gemini_inter_token_timeout = 0.05
    else:
        cfg.gemini_first_token_timeout = 0.05
    runtime.google, runtime.openai = [httpx.Response(200, stream=Stalled())], [PLAN]
    runtime.provider.plan_response("Test", [])
    assert closed.is_set() and runtime.requests == ["gemini", "openai"]


def test_verified_partial_is_reset_on_eof_before_regeneration(runtime):
    runtime.google = [DRAFT, httpx.Response(200, content=packet(REVIEW, finish=None))]
    runtime.openai = [DRAFT, REVIEW]
    events = []
    token = active_reply.set(ReplyStream(events.append, Event()))
    try:
        answer, _ = runtime.provider.generate("Chất xơ là gì?", [HIT], [])
    finally:
        active_reply.reset(token)
    assert answer.supported and answer._provider_name == "openai"
    assert events == [{"type": "delta", "text": TEXT + " [C1]"}, {"type": "reset_draft"}]
    assert runtime.requests == ["gemini", "gemini", "openai", "openai"]


def test_stopped_stream_never_calls_standby(runtime):
    stopped = Event()
    stopped.set()
    token = active_reply.set(ReplyStream(lambda _: None, stopped))
    try:
        with pytest.raises(StreamClosed):
            runtime.provider.plan_response("Test", [])
    finally:
        active_reply.reset(token)
    assert runtime.requests == []


def test_missing_primary_does_not_use_openai_for_gemini_embeddings(runtime):
    cfg = runtime.cfg.model_copy(update={"gemini_api_key": SecretStr("")})
    assert cfg.has_runtime_key and not cfg.has_key
    assert not cfg.model_copy(update={"openai_fallback_enabled": False}).has_runtime_key
    provider = create_provider(cfg, runtime=True)
    try:
        runtime.openai = [PLAN]
        provider.plan_response("Test", [])
        with pytest.raises(ProviderUnavailable):
            provider.embed(["Test"])
        assert runtime.requests == ["openai"]
    finally:
        provider.close()


def test_both_providers_down_are_attempted_once_without_sdk_retries(runtime):
    runtime.provider.start_trace()
    runtime.google, runtime.openai = [429], [500]
    for _ in range(2):
        with pytest.raises(ProviderUnavailable) as caught:
            runtime.provider.plan_response("Test", [])
        assert "upstream detail" not in str(caught.value)
    assert runtime.requests == ["gemini", "openai"]


def test_evaluation_factory_does_not_enable_standby(runtime):
    provider = create_provider(runtime.cfg)
    try:
        assert isinstance(provider, GeminiProvider)
    finally:
        provider.close()
