"""Independent, resumable chat turns. Only the question goes into ChatService."""
import argparse
import hashlib
import json
import logging
import re
import time
from collections import Counter
from datetime import datetime, timezone

from pydantic import SecretStr

from rag_app.config import ROOT, Settings
from rag_app.domain import ChatRequest
from rag_app.provider import create_provider
from rag_app.service import ChatService
from rag_app.store import Store

BASE = ROOT / 'docs' / 'rag_live_90'
SETS = ('rag_pure_50', 'rag_everyday_40')


def result_directory(value):
    if not re.fullmatch(r'rag_live_90_after(?:_[A-Za-z0-9][A-Za-z0-9_-]{0,48})?', value):
        raise argparse.ArgumentTypeError('Use rag_live_90_after or a new rag_live_90_after_<run> directory.')
    return value


def questions(sets=SETS):
    cases = [item for name in sets
             for item in json.loads((ROOT / 'evals' / f'{name}.json').read_text('utf-8'))['cases']]
    count = 130 if 'rag_unseen_40' in sets else 90
    assert [x['id'] for x in cases] == [f'RAG-{i:02d}' for i in range(1, count + 1)]
    assert len({x['question'] for x in cases}) == count
    return cases


def timestamp():
    return datetime.now(timezone.utc).isoformat()


def config():
    # This run has no accounts, food diary, meal API or shared Redis state.
    return Settings().model_copy(update=dict(meal_service_mode='disabled', food_api_base_url='',
                                             postgres_dsn=SecretStr(''), breaker_redis_url=SecretStr('')))


class RouteReached(Exception):
    pass


class RouteProbe:
    def __getattr__(self, attr):
        def stop(*args, **kwargs):
            raise RouteReached(attr)
        if attr == 'client':
            return None
        return stop


def probe(service, cases):
    counts = Counter()
    for item in cases:
        try:
            result = service.chat(ChatRequest(message=item['question'], save_history=False), 'isolated')
            route = f'{result.intent}/{result.response_strategy}/{result.status}'
        except RouteReached as reached:
            route = str(reached)
        counts[route] += 1
        if route != 'embed':
            print(item['id'], route, item['question'])
    print(counts)


class ObservedProvider:
    """Observe the deployed provider methods, without changing their inputs or outputs."""
    def __init__(self, runtime):
        self.runtime = runtime
        self.observations = {}

    def __getattr__(self, name):
        return getattr(self.runtime, name)

    def generate(self, question, hits, history):
        self.observations['retrieved'] = [
            dict(id=f'C{i}', chunk=h.chunk.id, source=h.chunk.source_id,
                 score=h.dense_score) for i, h in enumerate(hits, 1)]
        answer, usage = self.runtime.generate(question, hits, history)
        review = answer._grounding_review or {}
        self.observations['review'] = {
            k: review.get(k) for k in ('literal_evidence', 'server_rejections', 'unresolved_goals', 'incomplete')
        }
        self.observations['review']['first_rejections'] = (
            (review.get('attempts') or [{}])[0].get('server_rejections', []))
        self.observations['review']['attempts'] = len(review.get('attempts', []))
        return answer, usage


def digest(data):
    return hashlib.sha256(data).hexdigest()


def run(args):
    sets = SETS + ('rag_unseen_40',) if args.extra40 else SETS
    cases = questions(sets)
    directory = BASE.parent / args.output
    cfg = config()
    with Store.from_settings(cfg) as store:
        if not args.live:
            return probe(ChatService(cfg, store, RouteProbe()), cases)
        if not cfg.has_runtime_key or not cfg.key_configured(cfg.embedding_mode):
            raise RuntimeError('Missing configured model key')
        provider = ObservedProvider(create_provider(cfg, runtime=True))
        try:
            service = ChatService(cfg, store, provider)
            retriever = service.retriever()
            assert retriever.chroma is not None and retriever.metadata['mode'] == 'dense'
            meta = dict(code_sha256=digest(b''.join(p.read_bytes() for p in sorted((ROOT/'rag_app').glob('*.py')))),
                        questions_sha256=digest(json.dumps(cases, sort_keys=True).encode()),
                        review_sha256={n: digest((ROOT/'evals'/f'{n}_review.json').read_bytes()) for n in sets},
                        revision=retriever.metadata['revision'], embedding=cfg.embedding_identity,
                        model=cfg.active_model, top_k=cfg.top_k, threshold=cfg.min_dense_score,
                        sources=len({c.source_id for c in retriever.chunks}), chunks=len(retriever.chunks),
                        transport='ChatService.chat, single worker, live model APIs, ChromaDB, no user profile',
                        min_interval=args.interval)
            directory.mkdir(exist_ok=True, parents=True)
            metadata, output = directory/'run.json', directory/'responses.jsonl'
            if metadata.exists():
                prev = json.loads(metadata.read_text('utf-8'))
                if any(prev[k] != v for k, v in meta.items()):
                    raise RuntimeError('Run settings, code, or corpus changed. Use a separate output directory.')
                meta['started'] = prev['started']
            else:
                meta['started'] = timestamp()
            def save():
                temporary = metadata.with_suffix('.tmp')
                temporary.write_text(json.dumps(meta, indent=2, ensure_ascii=False), encoding='utf-8')
                temporary.replace(metadata)
            done = {json.loads(l)['id'] for l in output.read_text('utf-8').splitlines()} if output.exists() else set()
            save()
            last = 0.
            with output.open('a', encoding='utf-8', newline='\n') as out:
                for item in cases[:args.limit]:
                    if item['id'] in done:
                        continue
                    time.sleep(max(0., args.interval - time.monotonic() + last))
                    provider.observations = {}
                    row = dict(**item, at=timestamp())
                    body = ChatRequest(message=item['question'], save_history=False)
                    last = time.monotonic()
                    try:
                        response = service.chat(body, 'isolated')
                        row['latency_ms'] = round((time.monotonic()-last)*1000)
                        row['response'] = response.model_dump(mode='json', exclude={
                            'session_id', 'message_id', 'provider_response_ids'})
                        row['provider_calls'] = len(response.provider_response_ids)
                    except Exception as exc:
                        row['latency_ms'] = round((time.monotonic()-last)*1000)
                        row['error'] = type(exc).__name__
                        row['response'] = {}
                    row.update(provider.observations)
                    row['trace'] = provider.trace()
                    r = row['response']
                    print(row['id'], row.get('error',r.get('status')), r.get('answer_origin'),
                          r.get('retrieval_method'), row['latency_ms'], 'ms', len(r.get('citations',[])),
                          [k for k in row['trace'] if k.startswith('failed_')], flush=True)
                    if not done and (row.get('error') or (not r.get('model') and any(
                            k.startswith('failed_') for k in row['trace']))):
                        raise RuntimeError('First live turn unavailable. Inspect provider connectivity before resuming.')
                    out.write(json.dumps(row, ensure_ascii=False)+'\n')
                    out.flush()
                    done.add(item['id'])
                    meta.update(completed=len(done),last=item['id'])
                    if len(done)==len(cases):
                        meta['finished'] = timestamp()
                    save()
        finally:
            provider.close()


if __name__ == '__main__':
    logging.basicConfig(level=logging.ERROR)
    parser = argparse.ArgumentParser()
    parser.add_argument('--live', action='store_true')
    parser.add_argument('--output', type=result_directory, default='rag_live_90_after')
    parser.add_argument('--interval', type=float, default=12.3)
    parser.add_argument('--extra40', action='store_true', help='Append the 40 separate generalization questions')
    parser.add_argument('--limit', type=int, default=None)
    run(parser.parse_args())
