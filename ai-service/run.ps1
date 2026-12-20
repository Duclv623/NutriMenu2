param(
    [switch]$Reindex,
    [int]$Port = 8000
)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$ragPython = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $ragPython)) {
    throw 'Chua co .venv. Chay python -m venv .venv va .\.venv\Scripts\python.exe -m pip install -r requirements.lock.txt'
}
$ragIndexJson = & $ragPython -X utf8 -c @'
import json
from rag_app.config import Settings
from rag_app.document_catalog import DocumentCatalog
from rag_app.ingestion import corpus_fingerprint
from rag_app.store import Store

cfg = Settings()
key = cfg.gemini_api_key if cfg.embedding_mode == 'gemini' else cfg.openai_api_key
with Store.from_settings(cfg) as store:
    chunks, _, meta = store.load_index(include_vectors=False)
manifest = DocumentCatalog(cfg).read_manifest()
print(json.dumps({
    'compatible': bool(chunks) and meta.get('mode') == 'dense'
        and meta.get('embedding_identity') == cfg.embedding_identity
        and meta.get('corpus_fingerprint') == corpus_fingerprint(cfg, manifest),
    'missingDevKey': cfg.app_env == 'development' and not key.get_secret_value().strip(),
    'keyName': cfg.embedding_mode.upper() + '_API_KEY',
}))
'@
if ($LASTEXITCODE -ne 0) { throw 'Khong doc duoc cau hinh/index; xem loi phia tren.' }
$ragIndexState = $ragIndexJson | ConvertFrom-Json
if (-not $Reindex -and $ragIndexState.missingDevKey) {
    Write-Warning "Thieu $($ragIndexState.keyName). Chatbot van chay, nhung khong tra cuu duoc tai lieu. Cau hinh key trong ai-service/.env de bat tra cuu."
} elseif ($Reindex -or -not $ragIndexState.compatible) {
    & $ragPython -X utf8 -m rag_app.cli ingest --mode dense
    if ($LASTEXITCODE -ne 0) { throw 'Ingestion that bai; index cu khong bi thay bang index loi.' }
}
Write-Host "Mo http://127.0.0.1:$Port/health - Ctrl+C de dung."
& $ragPython -X utf8 -m uvicorn rag_app.main:create_app --factory --host 127.0.0.1 --port $Port
exit $LASTEXITCODE
