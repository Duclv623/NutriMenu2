$ErrorActionPreference = 'Stop'
if (-not $env:NUTRIGUIDE_TEST_POSTGRES_DSN) {
    throw 'Set NUTRIGUIDE_TEST_POSTGRES_DSN to a dedicated PostgreSQL test database (see ai-service/README.md).'
}
Push-Location (Join-Path $PSScriptRoot 'ai-service')
try {
    & .\.venv\Scripts\python.exe -m pytest -q
    if ($LASTEXITCODE) { exit $LASTEXITCODE }
} finally {
    Pop-Location
}
& npm --prefix (Join-Path $PSScriptRoot 'frontend') test
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& npm --prefix (Join-Path $PSScriptRoot 'frontend') run build
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$wrapper = Join-Path $PSScriptRoot 'BackendNutriMenu/Userservice/mvnw.cmd'
& $wrapper -f (Join-Path $PSScriptRoot 'BackendNutriMenu/pom.xml') test
exit $LASTEXITCODE
