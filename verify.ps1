$ErrorActionPreference = 'Stop'
& npm --prefix (Join-Path $PSScriptRoot 'frontend') test
if ($LASTEXITCODE) { exit $LASTEXITCODE }
& npm --prefix (Join-Path $PSScriptRoot 'frontend') run build
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$wrapper = Join-Path $PSScriptRoot 'BackendNutriMenu/Userservice/mvnw.cmd'
& $wrapper -f (Join-Path $PSScriptRoot 'BackendNutriMenu/pom.xml') test
exit $LASTEXITCODE
