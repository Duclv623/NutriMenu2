param([switch]$LaunchAll)
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$runtime = Join-Path $root '.runtime'
New-Item -ItemType Directory -Force -Path $runtime | Out-Null
$pidFile = Join-Path $runtime 'services.json'
if (Test-Path -LiteralPath $pidFile) {
    $tracked = Get-Content -LiteralPath $pidFile -Raw | ConvertFrom-Json
    foreach ($entry in $tracked) {
        $process = Get-Process -Id $entry.pid -ErrorAction SilentlyContinue
        if ($process -and $process.StartTime.ToUniversalTime().Ticks -eq ([DateTimeOffset]$entry.started).UtcDateTime.Ticks) {
            throw 'A previous launch is still running. Use .\stop-all.cmd first.'
        }
    }
}
$ports = @{ users=8083; catalog=8081; optimizer=8082; gateway=8080; chatbot=8000; frontend=5173 }
foreach ($port in $ports.Values) {
    if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) {
        throw "Port $port is occupied. Stop the previous application in its terminal before launching this checkout."
    }
}

function Start-NutriRedis {
    $backend = Join-Path $root 'BackendNutriMenu'
    $envFile = Join-Path $backend '.env'
    $settings = @{ REDIS_HOST = 'localhost'; REDIS_PORT = '6379'; REDIS_PASSWORD = '' }
    if (Test-Path -LiteralPath $envFile) {
        foreach ($line in Get-Content -LiteralPath $envFile) {
            if ($line -match '^\s*(REDIS_HOST|REDIS_PORT|REDIS_PASSWORD)\s*=\s*(.*?)\s*$') {
                $settings[$Matches[1]] = $Matches[2].Trim('"', "'")
            }
        }
    }
    foreach ($key in @($settings.Keys)) {
        $value = [Environment]::GetEnvironmentVariable($key)
        if ($null -ne $value) { $settings[$key] = $value }
    }

    # The bundled Compose service is for local Redis without a password.
    if ($settings.REDIS_HOST -notin @('localhost', '127.0.0.1') -or $settings.REDIS_PASSWORD) { return }
    if (Get-NetTCPConnection -LocalPort $settings.REDIS_PORT -State Listen -ErrorAction SilentlyContinue) { return }

    Write-Host 'Starting local Redis for login sessions...'
    if (-not (Get-Command docker.exe -ErrorAction SilentlyContinue)) {
        throw "Redis is required for login. Start Redis on port $($settings.REDIS_PORT) or install Docker Desktop."
    }
    # Windows PowerShell 5.1 treats Docker's stderr as a terminating error here.
    try {
        & docker.exe info --format '{{.ServerVersion}}' 2>$null | Out-Null
        $dockerReady = $LASTEXITCODE -eq 0
    } catch {
        $dockerReady = $false
    }
    if (-not $dockerReady) {
        & docker.exe desktop start --timeout 90
        if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop, then run .\run-all.cmd again.' }
    }
    $compose = Join-Path $backend 'compose.redis.yml'
    & docker.exe compose -f $compose up -d --no-recreate --wait --wait-timeout 45 redis
    if ($LASTEXITCODE -ne 0) { throw 'Redis failed to start. Check the Docker output above.' }
    if (-not (Get-NetTCPConnection -LocalPort $settings.REDIS_PORT -State Listen -ErrorAction SilentlyContinue)) {
        throw "Check the Redis port mapping. Nutri3 expects port $($settings.REDIS_PORT)."
    }
}

Start-NutriRedis
$serviceScript = Join-Path $root 'run-service.ps1'
$escapedServiceScript = $serviceScript.Replace("'", "''")
$started = @()
foreach ($service in @('users','catalog','optimizer','gateway','chatbot','frontend')) {
    if ($LaunchAll) {
        $commandArg = ('"& ''' + $escapedServiceScript + ''' ' + $service + '"')
        $arguments = @('-NoExit','-NoProfile','-ExecutionPolicy','Bypass','-Command',$commandArg)
        $process = Start-Process powershell.exe -ArgumentList $arguments -WorkingDirectory $root -PassThru
    } else {
        $log = Join-Path $runtime "$service.log"
        $errorLog = Join-Path $runtime "$service-error.log"
        $arguments = @('-NoProfile','-ExecutionPolicy','Bypass','-File',('"' + $serviceScript + '"'),$service)
        $process = Start-Process powershell.exe -ArgumentList $arguments -WorkingDirectory $root -WindowStyle Hidden -PassThru -RedirectStandardOutput $log -RedirectStandardError $errorLog
    }
    $started += [pscustomobject]@{ service=$service; pid=$process.Id; started=$process.StartTime.ToUniversalTime().ToString('o'); port=$ports[$service] }
    ConvertTo-Json -InputObject $started | Set-Content -LiteralPath $pidFile -Encoding UTF8
}
if ($LaunchAll) {
    Write-Host 'Opened 6 service terminal windows (users, catalog, optimizer, gateway, chatbot, frontend).'
    Write-Host 'After startup, open http://127.0.0.1:5173. Use .\stop-all.cmd to close all windows.'
} else {
    Write-Host 'Services were launched. Logs: .runtime\<service>.log and <service>-error.log.'
    Write-Host 'After startup, open http://127.0.0.1:5173. Use .\stop-all.cmd to stop the services.'
}
