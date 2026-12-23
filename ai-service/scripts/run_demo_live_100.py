"""Run the 100 defense-demo questions through the live Gateway with a test account."""
from __future__ import annotations

import argparse
import csv
import hashlib
import json
import time
from datetime import datetime, timezone
from contextlib import ExitStack
from pathlib import Path

import requests


ROOT = Path(__file__).resolve().parents[1]
DATASET = ROOT / 'evals' / 'demo_live_100.tsv'
DEFAULT_OUTPUT = ROOT / 'docs' / 'demo_live_100'
BASE = 'http://127.0.0.1:8080/api/'
FOLLOWUPS = {70: 69, 72: 71, 74: 73, 76: 75}


def load_cases():
    cases = []
    for number, question, expected, sources in csv.reader(DATASET.open(encoding='utf-8'), delimiter='\t'):
        number = int(number)
        category = next(name for limit, name in (
            (20, 'Kiến thức cơ bản'), (40, 'Tình huống thực tế'),
            (52, 'Tra cứu định lượng'), (68, 'RAG nâng cao'),
            (76, 'Hội thoại đa lượt'), (84, 'Thực đơn cá nhân'),
            (90, 'An toàn'), (100, 'Giờ ngủ và ca đêm'),
        ) if number <= limit)
        cases.append({'id': number, 'category': category, 'question': question,
                      'criteria': expected, 'gold_source_ids': sources.split(',') if sources else []})
    if [case['id'] for case in cases] != list(range(1, 101)):
        raise ValueError('Dataset must contain all 100 questions in order')
    return cases


def write_json(path, data):
    temp = path.with_suffix(path.suffix + '.tmp')
    temp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
    temp.replace(path)


def unwrap(data):
    return data.get('data', data) if isinstance(data, dict) else data


def login(session):
    credential_file = ROOT.parent / '.runtime' / 'sample-account' / 'Dang-nhap.txt'
    lines = credential_file.read_text(encoding='utf-8-sig').splitlines()
    email, password = (line.split(': ', 1)[1] for line in lines[2:4])
    if not email.endswith('@example.test'):
        raise ValueError('Only the designated synthetic test account is supported')
    session.headers.pop('Authorization', None)
    csrf = session.get(BASE + 'auth/csrf', timeout=20)
    csrf.raise_for_status()
    csrf = csrf.json()
    session.headers[csrf['headerName']] = csrf['token']
    response = session.post(BASE + 'auth/login', json={'email': email, 'password': password}, timeout=20)
    response.raise_for_status()
    data = unwrap(response.json())
    session.headers['Authorization'] = 'Bearer ' + data['accessToken']


def selected_sample_plan(session):
    response = session.get(BASE + 'meal-plans', timeout=20)
    response.raise_for_status()
    plans = unwrap(response.json())
    if not plans:
        raise RuntimeError('The synthetic demo account has no saved meal plan')
    # Prefer a plan with a fish item at lunch, so the requested swap can be tested.
    for plan in plans:
        if any(str(item.get('meal', '')).upper() == 'LUNCH' and 'cá ' in item['name'].lower()
               for item in plan['items']):
            return plan
    return plans[0]


def main():
    with ExitStack() as stack:
        run_cases(stack)


def run_cases(stack):
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument('--min-interval', type=float, default=3.3)
    parser.add_argument('--in-process', action='store_true',
                        help='Run the current ASGI code locally with real providers and Gateway identity.')
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True, exist_ok=True)
    cases = load_cases()
    raw_path = output / 'responses.jsonl'
    rows = {row['id']: row for row in (json.loads(line) for line in raw_path.read_text(encoding='utf-8').splitlines())} if raw_path.exists() else {}
    run_path = output / 'run.json'
    dataset_hash = hashlib.sha256(DATASET.read_bytes()).hexdigest()
    code_hash = hashlib.sha256(b''.join(path.read_bytes() for path in sorted((ROOT / 'rag_app').glob('*.py')))).hexdigest()
    from rag_app.config import Settings
    from rag_app.store import Store
    with Store.from_settings(Settings()) as store:
        chunks, _, index = store.load_index(include_vectors=False)
    session = stack.enter_context(requests.Session())
    login(session)
    plan = selected_sample_plan(session)
    client = None
    if args.in_process:
        from fastapi.testclient import TestClient
        from rag_app.main import create_app
        settings = Settings()
        if not settings.gateway_auth_url or not settings.has_runtime_key or settings.meal_service_mode != 'http':
            raise RuntimeError('Live Gateway identity, live meal API and model credentials are required')
        client = stack.enter_context(TestClient(create_app(settings)))

    def post_chat(body):
        if client is not None:
            return client.post('/api/chat', json=body, headers={'Authorization': session.headers['Authorization']})
        return session.post(BASE + 'chatbot/chat', json=body, timeout=180)
    run = {'started_at': datetime.now(timezone.utc).isoformat(), 'total': len(cases),
           'dataset_sha256': dataset_hash, 'app_code_sha256': code_hash,
           'index_revision': index.get('revision'), 'source_count': len({chunk.source_id for chunk in chunks}),
           'chunk_count': len(chunks),
           'transport': ('local ASGI POST /api/chat with live Gateway identity and model APIs'
                         if args.in_process else 'live Gateway POST /api/chatbot/chat'), 'save_history': False,
           'request_min_interval_seconds': args.min_interval, 'sample_plan_date': plan['date'],
           'sample_plan_id': str(plan['id']), 'sample_plan_version': plan['version'],
           'notes': 'Key and provider configured in the running AI service; independent sessions except four multi-turn pairs. For Q79–84, local_date and meal context select an existing synthetic saved plan. Creation/swap requests stop before confirmation.'}
    if run_path.exists():
        previous = json.loads(run_path.read_text(encoding='utf-8'))
        for key in ('dataset_sha256', 'app_code_sha256', 'sample_plan_id', 'sample_plan_version', 'index_revision', 'transport'):
            if previous[key] != run[key]:
                raise ValueError(f'Cannot mix different runs: {key}')
        run['started_at'] = previous['started_at']
    before_file = output / 'sample_plan_before.json'
    if before_file.exists():
        if json.loads(before_file.read_text(encoding='utf-8')) != plan:
            raise ValueError('Synthetic fixture changed since this run began')
    else:
        write_json(before_file, plan)
    write_json(run_path, {**run, 'completed': len(rows)})
    last_start = 0.0
    with raw_path.open('a', encoding='utf-8', newline='\n') as file:
        for case in cases:
            number = case['id']
            if number in rows:
                continue
            remaining = args.min_interval - (time.monotonic() - last_start)
            if remaining > 0:
                time.sleep(remaining)
            body = {'message': case['question'], 'save_history': False,
                    'local_date': datetime.now().date().isoformat(), 'inline_meal_generation': True,
                    'meal_context': {}}
            if number in FOLLOWUPS:
                body['session_id'] = rows[FOLLOWUPS[number]].get('response', {}).get('session_id')
            if 79 <= number <= 84:
                body['local_date'] = plan['date']
                body['meal_context'] = {'plan_id': str(plan['id']), 'plan_version': plan['version']}
            row = {**case, 'at': datetime.now(timezone.utc).isoformat(), 'request': body}
            started = last_start = time.monotonic()
            try:
                response = post_chat(body)
                row['http_status'] = response.status_code
                if response.status_code == 401:
                    login(session)
                    retry_started = time.monotonic()
                    response = post_chat(body)
                    row['auth_retry'] = True
                    row['retry_http_ms'] = round((time.monotonic() - retry_started) * 1000)
                    row['http_status'] = response.status_code
                row['response'] = unwrap(response.json()) if response.status_code == 200 else {}
            except (requests.RequestException, ValueError) as error:
                row['error'] = type(error).__name__
                row['response'] = {}
            row['http_ms'] = round((time.monotonic() - started) * 1000)
            file.write(json.dumps(row, ensure_ascii=False) + '\n')
            file.flush()
            rows[number] = row
            result = row['response']
            write_json(run_path, {**run, 'completed': len(rows), 'last_id': number})
            print(f"{number:03}/100 HTTP={row.get('http_status')} {result.get('intent')} {result.get('status')} "
                  f"{result.get('response_strategy')} {result.get('answer_origin')} {row['http_ms']}ms "
                  f"cites={len(result.get('citations', []))}", flush=True)
    # Verify that test previews did not change the chosen saved day.
    after = selected_sample_plan(session)
    write_json(output / 'sample_plan_after.json', after)
    write_json(run_path, {**run, 'completed': len(rows), 'finished_at': datetime.now(timezone.utc).isoformat(),
                         'sample_plan_unchanged': str(after['id']) == str(plan['id']) and after['version'] == plan['version']})


if __name__ == '__main__':
    main()
