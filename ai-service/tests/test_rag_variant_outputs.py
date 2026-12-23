"""Offline regression for question variants. The provider double tests plumbing only."""
import json
from pathlib import Path
from uuid import uuid4

from rag_app.domain import AnswerBlock, ChatRequest, GeneratedAnswer


def test_turns_use_fresh_provider_output_and_dont_reuse_rejected_answers(system):
    variants = json.loads((Path(__file__).resolve().parents[1] / "evals" / "rag_variants_24.json").read_text("utf8"))
    assert len(variants) == len(set(variants)) == 24
    service = system.app.state.service
    provider = system.provider
    for message in variants:
        markers = []
        for supported in (True, True, False):
            marker = uuid4().hex
            blocks = [AnswerBlock(text=marker, citation_ids=["C1"])] if supported else []
            provider.answer = GeneratedAnswer(supported=supported, blocks=blocks, uncertainty="")
            before = len(provider.generate_calls)
            reply = service.chat(ChatRequest(message=message, save_history=False), "isolated")
            assert reply.response_strategy == "evidence_rag", message
            assert len(provider.generate_calls) == before + 1, message
            question, hits, history = provider.generate_calls[-1]
            assert message in question and hits and not history, message
            assert all(previous not in reply.answer for previous in markers), message
            if supported:
                assert marker in reply.answer and reply.citations, message
                assert reply.citations[0].chunk_id == hits[0].chunk.id
            else:
                assert reply.status in {"insufficient_evidence", "needs_clarification"}, message
                assert not reply.citations, message
            markers.append(marker)
    assert not provider.direct_calls and not provider.plan_calls and not provider.policy_calls

