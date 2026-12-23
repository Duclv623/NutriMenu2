"""Dense knowledge turns must fail closed on provider outages."""
from types import SimpleNamespace

import pytest

from rag_app.domain import Chunk, GeneratedAnswer
from rag_app.provider import ProviderFailure, ProviderUnavailable
from rag_app.retrieval import Retriever

QUESTION = "Trái cây nguyên miếng và nước ép khác nhau ở điểm gì?"
TEXT = "Ví dụ về trái cây nguyên miếng và nước ép. Cách đọc số liệu glucid."


def passage(name="a", source="byt5481-nutrition", text=TEXT, **kwargs):
    return Chunk(id=name, source_id=source, title="Tài liệu mẫu", section="Trái cây", text=text,
                 pages=[2], printed_pages=[1], filename="test.pdf", year=2020, version="test",
                 sha256="test", token_count=30, **kwargs)


def offline(*_):
    raise ProviderUnavailable("unavailable")


def engine(chunks):
    return Retriever(SimpleNamespace(load_index=lambda: (chunks, None, {"mode": "dense"})))


def test_keyword_fallback_obeys_named_source_table_and_companion_scope():
    search = engine([passage(related_sections=["other::Trái cây"]),
                     passage("b", "other"), passage("c", locators=["t1"])])
    hits = search.search("Theo Bộ Y tế, " + QUESTION, mode="bm25")
    assert [hit.chunk.id for hit in hits] == ["a"]
    assert hits[0].score > 0 and hits[0].dense_score is None
    assert search.search("Theo Bộ Y tế, zyzz có tác dụng gì?", mode="bm25") == []


def test_translated_candidates_do_not_authorize_unreviewed_quotes():
    from rag_app.retrieval import substantial_match, tokens
    question = "Nên sắp xếp bữa ăn thế nào khi làm ca đêm?"
    chunk = passage(text="Tips for shift workers").model_copy(update={"section": "Night shifts"})
    search = engine([chunk] + [passage(str(i)) for i in range(12)])
    hits = search.search(question, mode="bm25")
    assert hits and hits[0].chunk.id == "a"
    assert not substantial_match(set(tokens(question)), set(tokens(chunk.text)))


def test_embedding_outage_never_uses_bm25_and_does_not_cache_failure(system, monkeypatch):
    ask = {"message": "Người tiểu đường nên ăn trái cây thế nào?"}
    with monkeypatch.context() as patch:
        patch.setattr(system.provider, "embed", offline)
        result = system.client.post("/api/chat", json=ask).json()
    assert result["retrieval_method"] is None and not result["citations"]
    assert result["status"] == "insufficient_evidence" and not system.provider.generate_calls
    assert system.client.post("/api/chat", json=ask).json()["retrieval_method"] == "dense"


@pytest.mark.parametrize("stage", ["embed", "generate"])
def test_outage_never_displays_a_passage_instead_of_review(system, monkeypatch, stage):
    monkeypatch.setattr(system.provider, stage, offline)
    system.store.replace_index([passage()], {"mode": "dense", "embedding_identity": system.cfg.embedding_identity},
                               [[1, .5, .1]])
    result = system.client.post("/api/chat", json={"message": QUESTION}).json()
    assert result["answer_origin"] == "static" and result["model"] is None
    assert result["status"] == "insufficient_evidence" and "[C1]" not in result["answer"]
    assert not result["citations"] and TEXT not in result["answer"]
    assert not system.provider.policy_calls
    assert not system.provider.plan_calls and not system.provider.direct_calls


@pytest.mark.parametrize("chunk", [
    passage(text="Không có thông tin liên quan."),
    passage(text=TEXT + " Tăng liều insulin."),
    passage(related_sections=["Điều kiện áp dụng"]),
])
def test_no_unqualified_or_irrelevant_excerpt(system, monkeypatch, chunk):
    system.provider.error = ProviderUnavailable("offline")
    system.store.replace_index([chunk], {"mode": "dense", "embedding_identity": system.cfg.embedding_identity},
                               [[1, .5, .1]])
    result = system.client.post("/api/chat", json={"message": QUESTION}).json()
    assert result["status"] == "insufficient_evidence" and not result["citations"]


def test_semantic_rejection_never_triggers_offline_excerpt(system):
    system.provider.answer = GeneratedAnswer(supported=False, blocks=[], uncertainty="")
    result = system.client.post("/api/chat", json={"message": QUESTION}).json()
    assert not result["citations"] and result["retrieval_method"] == "dense"
    system.provider.error = ProviderFailure("invalid schema")
    assert system.client.post("/api/chat", json={"message": QUESTION}).status_code == 503
