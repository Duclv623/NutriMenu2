$ErrorActionPreference = 'Stop'
$pidFile = Join-Path $PSScriptRoot '.runtime\services.json'
if (-not (Test-Path -LiteralPath $pidFile)) { Write-Host 'No tracked launch.'; exit 0 }
$tracked = Get-Content -LiteralPath $pidFile -Raw | ConvertFrom-Json
$failedServices = @()
foreach ($entry in $tracked) {
    $process = Get-Process -Id $entry.pid -ErrorAction SilentlyContinue
    if (-not $process) { continue }
    $expectedStart = ([DateTimeOffset]$entry.started).UtcDateTime
    if ($process.StartTime.ToUniversalTime().Ticks -ne $expectedStart.Ticks) {
        Write-Host "Skipping reused PID $($entry.pid) for $($entry.service)."
        continue
    }
    # Terminate only the process tree created by run-all.ps1, never by port/name.
    & taskkill.exe /PID $entry.pid /T /F
    if ($LASTEXITCODE -ne 0) { $failedServices += $entry.service }
}
if ($failedServices.Count) { throw "Could not stop: $($failedServices -join ', '). Run .\stop-all.cmd again to retry." }
Remove-Item -LiteralPath $pidFile
Write-Host 'Stopped the tracked service launch.'
