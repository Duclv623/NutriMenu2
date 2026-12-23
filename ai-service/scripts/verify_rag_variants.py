"""Offline routing probes and replay of the original accepted claims, without model calls.

Replaying the server guard does not measure quality, latency or regenerated answers.
Only the cited lines are made available to the guard. No comparison grades or
reference chunks are passed to ChatService or the guard.
"""
import argparse
import hashlib
import json
import re
from collections import Counter, defaultdict
from pathlib import Path

from rag_app.domain import AnswerBlock, ChatRequest, GeneratedAnswer
from rag_app.provider import GroundingReview, apply_grounding_review, source_evidence_lines
from rag_app.service import ChatService
from rag_app.store import Store
from scripts.report_rag_90 import ROOT, assemble, sha
from scripts.run_rag_90 import RouteProbe, RouteReached, config, result_directory

BASE = ROOT / 'docs' / 'rag_live_90_after'
VARIANTS = ROOT / 'evals' / 'rag_variants_24.json'
OUTPUT = ROOT / 'docs' / 'rag_checks_offline'


def probe(questions):
    cfg = config()
    result = []
    with Store.from_settings(cfg) as store:
        service = ChatService(cfg, store, RouteProbe())
        for question in questions:
            try:
                reply = service.chat(ChatRequest(message=question, save_history=False), 'isolated')
                route = f'{reply.intent}/{reply.status}'
            except RouteReached as exc:
                route = str(exc)
            result.append(dict(question=question, first_call=route))
    return result


def norm(text):
    return ' '.join(text.split())


def replay(row, corpus):
    """Reconstruct final cited blocks only, excluding server notices and questions.

    The old run did not log every raw draft/dependency. Do not infer model verdicts
    or invent extra source lines. Map each old quote to its new subdivisions.
    """
    items = row['response']['answer'].split('\n\n')
    # These disclosed limitations are added by ChatService after the review.
    # Never count them as sourced model claims, or drop any cited content.
    if items[-1] in {"Mình mới xác minh được một phần câu hỏi từ các nguồn trên.",
                     "Only part of your question could be verified against these sources."}:
        items.pop()
    if 'intake_suitability_decision' in (row['review']['unresolved_goals'] or []):
        items = items[1:]
    evidence = defaultdict(list)
    quoted = defaultdict(list)
    for span in row['review']['literal_evidence']:
        evidence[span['block_index']].append(span)
        quoted[span['citation_id']].extend(span['lines'])
    excerpts = {}
    for hit in row['retrieved']:
        key = hit['id']
        chunk = corpus[hit['chunk']]
        text = chunk['text']
        if not quoted[key]:
            continue
        originals = list(dict.fromkeys(quoted[key]))
        assert all(norm(line) in norm(text) for line in originals)
        # Keep the exact original quote when new PDF wrapping joins a decimal
        # to the preceding line. Never give the guard extra evidence.
        chunks = source_evidence_lines(text)
        if any(not any(norm(t) in norm(old) for t in chunks) for old in originals):
            text = '\n'.join(originals)
        excerpts[key] = dict(id=key, source_id=hit['source'], text=text, language=chunk['language'])
    assert len(items) == len(evidence), row['id']
    blocks, accepted = [], []
    for i, (part, idx) in enumerate(zip(items, sorted(evidence), strict=True)):
        ids = re.findall(r'\[(C\d+)\]', part)
        assert set(ids) == {e['citation_id'] for e in evidence[idx]}
        text = re.sub(r'(?:\s*\[C\d+\])+\s*$', '', part)
        blocks.append(AnswerBlock(text=text, citation_ids=ids))
        spans = []
        for e in evidence[idx]:
            key = e['citation_id']
            lines = source_evidence_lines(excerpts[key]['text'])
            positions = [j for j,t in enumerate(lines) if any(norm(t) and norm(t) in norm(old) for old in e['lines'])]
            assert positions and all(any(norm(t) in norm(old) for t in lines) for old in e['lines'])
            spans.append(dict(citation_id=key, line_ids=positions))
        accepted.append(dict(block_index=i, answers_question=True, evidence=spans))
    draft = GeneratedAnswer(supported=True, blocks=blocks, uncertainty='')
    review = GroundingReview.model_validate({'accepted_blocks': accepted})
    result = apply_grounding_review(draft, review, list(excerpts.values()), row['question'])
    return dict(id=row['id'], original=len(blocks), retained=len(result.blocks),
                flags=result._grounding_review['server_rejections'])


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--run', type=result_directory, default=BASE.name)
    selected = parser.parse_args().run
    base = BASE.with_name(selected)
    output = OUTPUT.with_name(OUTPUT.name + selected[len(BASE.name):])
    measured, records = assemble(base)
    variants = json.loads(VARIANTS.read_text('utf-8'))
    assert len(variants) == len(set(variants)) == 24
    assert not set(variants).intersection(r['question'] for r in records)
    corpus = {x['id']: x for x in map(json.loads, (ROOT / 'storage' / 'gemini-hybrid' / 'chunks.jsonl')
                                       .read_text('utf-8').splitlines())}
    assert len(corpus) == measured['chunks']
    for chunk in corpus.values():
        assert norm(chunk['text']) == norm(' '.join(source_evidence_lines(chunk['text'])))
    replayed = [replay(r, corpus) for r in records if r['verified']]
    routes = probe(variants)
    original = Counter(r['first_call'] for r in probe([r['question'] for r in records]))
    new = Counter(r['first_call'] for r in routes)
    code = hashlib.sha256(b''.join(p.read_bytes() for p in sorted((ROOT / 'rag_app').glob('*.py')))).hexdigest()
    result = dict(offline_only=True, code_sha256=code, measured_code_sha256=measured['code_sha256'],
                  responses_sha256=sha(base / 'responses.jsonl'), variants_sha256=sha(VARIANTS),
                  original_routes=original, variant_routes=new, variants=routes, replay=replayed)
    output.mkdir(exist_ok=True)
    (output / 'checks.json').write_text(json.dumps(result, ensure_ascii=False, indent=2), encoding='utf-8')
    print(code, original, new, 'replayed', len(replayed))
    print('changed blocks', [r['id'] for r in replayed if r['retained'] != r['original']])
    assert original == {'embed': len(records)} and new == {'embed': 24}


if __name__ == '__main__':
    main()
