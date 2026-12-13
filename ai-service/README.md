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

The service initializes its history schema/tables when it starts. PostgreSQL must
be reachable and the configured role must have the required schema privileges.
Frontend calls /api/chatbot through Java Gateway. Use one browser hostname consistently.

## Corpus

By default Gemini Embedding 2 embeds both document passages and queries. Chroma ranks candidates by cosine similarity. GPT-4.1-mini generates the answer when the request calls for a language model.

```powershell
.\.venv\Scripts\python.exe -m rag_app.cli ingest --mode dense
```

Ingestion can call a paid embedding provider. Run it when creating/updating the
corpus; existing indexes are not silently replaced on each startup.
Keep rag_app/, web/, config/ and data/: they contain runtime code, source-preview
assets, manifests, original references and reproducible catalog inputs.
Chroma stores corpus/vectors; PostgreSQL stores account-scoped conversation history.
Do not delete database files or configured storage as part of source cleanup.

`scripts/` contains offline data collection and evaluation tools. The evaluation
commands that read question sets require a dataset in `evals/`.
Install test and lint dependencies in the AI service environment with `.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt`.
For the root `verify.ps1`, set `NUTRIGUIDE_TEST_POSTGRES_DSN` to a dedicated PostgreSQL test database whose user can create schemas, for example `postgresql://test_user@localhost:5432/nutri_test`. Pytest creates and drops a distinct schema per test. Paid provider tests run only with explicit opt-in. `requirements-data.txt` is for offline data processing.

Provider keys and indexed documents are needed for knowledge answers. Meal-context
readback uses real Java data. Autonomous chat swaps require complete backend policy
evidence; current chat edits hand off to the checked frontend meal editor.

See [TEAM_INTEGRATION.md](docs/TEAM_INTEGRATION.md) and [gateway](../BackendNutriMenu/gateway/README.md).
