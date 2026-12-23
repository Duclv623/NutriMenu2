# NutriGuide chatbot

Separate Python/FastAPI service for nutrition RAG, real meal-plan context and
account-scoped PostgreSQL conversation history. Gateway itself is Java.

## Setup and run

Use Python 3.12. From this directory:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock.txt
Copy-Item .env.example .env
```

Copy the example only when no .env exists; preserve existing credentials.
Configure POSTGRES_DSN, provider credentials and storage settings. Java integration:

```dotenv
MEAL_SERVICE_MODE=http
GATEWAY_AUTH_URL=http://127.0.0.1:8083/api/internal/identity
MEAL_API_BASE_URL=http://127.0.0.1:8080/api/internal/
MEAL_API_TIMEOUT=30
PUBLIC_API_PREFIX=/api/chatbot
```

JWTs are validated by User Service. No shared GATEWAY_SERVICE_KEY or Python gateway
session is used. The backend derives the conversation owner from the verified UUID.
GET document navigation also supports the scoped HttpOnly JWT cookie.

```powershell
.\.venv\Scripts\python.exe -m uvicorn rag_app.main:create_app --factory --host 127.0.0.1 --port 8000
```

The service initializes its PostgreSQL schema and seeds the document catalog on
first startup. The configured role needs permission to create tables and migrate
existing history. Chat history requires PostgreSQL. If the catalog
cannot be read, document previews and reviewed references use the packaged manifest.
Frontend calls /api/chatbot through Java Gateway. Use one browser hostname consistently.

Questions explicitly about a NutriGuide catalog dish use the authenticated
`/api/foods/search` endpoint on the Gateway. Configure `FOOD_API_BASE_URL` as
the Gateway's `/api/` URL, or leave it blank to derive it from
`MEAL_API_BASE_URL` ending in `/api/internal/`. General food-composition
questions continue to use verified reference data. Catalog nutrition is per
serving, and gram-based conversion requires a known cooked serving weight.

The PostgreSQL schema has four tables:

- `sessions` holds conversation ownership and creation time.
- `messages` holds each question, the JSONB response with citations, and nullable
  `rating`, `rating_reason` and `rating_updated_at` fields.
- `document_types` classifies approved nutrition sources.
- `documents` holds the catalog, source file names, and ingestion metadata.

Startup adds missing feedback columns without discarding earlier ratings.
Only the owner can rate a saved reply. A negative rating requires one reason
code. An undo clears the rating and reason while keeping the update timestamp
to prevent a legacy vote from being imported again. Feedback is excluded from
the model's context and does not trigger regeneration or training.

To upgrade an existing installation, back up PostgreSQL and stop processes using
the old version of the AI service. Run this command against the target database
before starting the new version:

```powershell
.\.venv\Scripts\python.exe -X utf8 -m rag_app.cli init-postgres --retire-feedback
```

The command copies legacy ratings into `messages.rating` and removes `feedback`.
Without `--retire-feedback`, initialization can be used to stage the new schema
while retaining the legacy table. Stop the old version before any backfill so
old processes cannot write new ratings to `feedback` after it is copied.

## Chat provider failover

The interactive API defaults to `gemini-3.5-flash-lite` for generation and review.
With `OPENAI_FALLBACK_ENABLED=true` and an OpenAI key, an outage sends the failed
operation and subsequent generation steps of that turn to `gpt-4.1-mini`. Both
providers can receive the redacted question, relevant context and source excerpts.
Set the flag to `false` to disable this transfer. `ANSWER_MODE=openai` selects
OpenAI alone. The standalone `create_provider(settings)` used by benchmarks and
indexing stays on the selected provider.

Gemini chat calls use SSE internally. The default waits are 12 seconds for the first
upstream text and 8 seconds between deltas (`GEMINI_FIRST_TOKEN_TIMEOUT`,
`GEMINI_INTER_TOKEN_TIMEOUT`). These limits apply per call, including planning and
review. Only verified paragraphs are published. An interrupted partial result sends
`reset_draft` before the next answer. Review failures and safety refusals never
trigger a provider switch. Gemini retries HTTP 503 or connection loss once with
0.5–0.8 seconds of jitter if no text has arrived and the budget allows. Timeouts,
quota, authentication and other configured availability errors skip retries.

`CHAT_EMBEDDING_TIMEOUT` defaults to 3 seconds. `CHAT_PRIMARY_BUDGET` reserves up to
40 seconds for Gemini when the standby is available. `CHAT_PROVIDER_BUDGET` limits
model work to a shared 70-second budget, checked between operations and used to
cap network waits. These are service budgets, not a browser latency guarantee.
The breaker isolates embedding from generation, scoped by provider, model and a
credential fingerprint. It opens for 60 seconds after five consecutive failures or
more than five failures in ten operations within one minute. One probe tests recovery.
Set `BREAKER_REDIS_URL` for shared state across workers. The blank default and Redis
outages use in-process state.

## Corpus

By default Gemini Embedding 2 embeds both document passages and queries. Chroma ranks
candidates by cosine similarity. Changing generation providers leaves this index intact.
When query embedding is unavailable, chat uses local BM25 over the approved chunks.

```powershell
.\.venv\Scripts\python.exe -X utf8 -m rag_app.cli sync-documents
.\.venv\Scripts\python.exe -m rag_app.cli ingest --mode dense
```

Run `sync-documents` after reviewing changes to `config/sources.json` and its
referenced files. It publishes the approved manifest to PostgreSQL. When the inputs
to the index change, run `ingest`, which reads the published catalog and can call a
paid embedding provider. Importing the same catalog preserves the index fingerprint.
Approved source files are grouped by format in `data/sources/`:

```
data/
  sources/pdf/       Approved PDF reference documents
  sources/docx/      Approved DOCX reference documents
  sources/curated/   Reviewed excerpts for RAG
  collected/         Original collection snapshots and audit evidence
  structured/        Normalized food and supplement lookup data
```

`config/sources.json` and PostgreSQL store the logical source filename (basename).
`rag_app.source_paths.approved_source_path` resolves it to the format directory.
Moving source files into these folders preserves the existing filenames, hashes,
corpus fingerprint and citation URLs, so this layout change does not require
re-embedding the existing corpus. Chroma stores chunk text, metadata and vectors.
Keep `config/sources.json` for initialization and offline tools.
Do not delete database files or configured storage as part of source cleanup.

`rag_app/` contains runtime modules. The integrated React application is served by
NutriMenu's `frontend/`. `static/source-preview.css` styles the source pages opened
from chat citations. `/health`, `/api/status` and `/openapi.json` remain available.

`tests/` contains automated checks. `scripts/eval_support.py` and `scripts/fixtures/`
provide deterministic meal fixtures to test and evaluate the chatbot offline.
The deployed service reads real meal data through the HTTP adapter.

## Thesis evaluation

Use the frozen [V2 evaluation dataset](evals/v2_thesis/README.md) and run
`python scripts/eval_v2/run.py --help`. The `routing`, `retrieval`, `generation`,
`food`, `integration` and `summarize` commands preserve the report's routing and
safety metrics, embedding comparison, generation comparison, food lookup accuracy,
latency statistics and integration results. The E5 embedding helper is
`scripts/embed_e5_local.py`.

Earlier comparison tools remain available via `python -m scripts.run_thesis_rag_comparison`,
`python -m scripts.run_thesis_multimodel_benchmark`, `python -m scripts.run_expanded_eval`
and `python -m scripts.evaluate_retrieval`. Their original datasets are required for
reproducing their measurements. The multimodel benchmark optionally reads
`GROQ_API_KEY`, `GROQ_BASE_URL` and `GROQ_MODEL` from the private `.env.benchmark`
file or process environment. These variables are only read by the standalone benchmark.

The source collection scripts support regenerating the reviewed data exports.
The evaluation commands that read question sets require a dataset in `evals/`.
Install test and lint dependencies in the AI service environment with `.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt`.
For the root `verify.ps1`, set `NUTRIGUIDE_TEST_POSTGRES_DSN` to a dedicated PostgreSQL test database whose user can create schemas, for example `postgresql://test_user@localhost:5432/nutri_test`. Pytest creates and drops a distinct schema per test. Paid provider tests run only with explicit opt-in. `requirements-data.txt` is for offline data processing.

Provider keys and indexed documents are needed for knowledge answers. Meal-context
readback uses real Java data. Autonomous chat swaps require complete backend policy
evidence; current chat edits hand off to the checked frontend meal editor.

See [TEAM_INTEGRATION.md](docs/TEAM_INTEGRATION.md) and [gateway](../BackendNutriMenu/gateway/README.md).
