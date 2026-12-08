param(
    [string]$Server = "https://obviously-simple-timeline-pills.trycloudflare.com",
    [string]$Token = $env:BRIEFREADY_BRIDGE_TOKEN,
    [int]$Timeout = 240
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $RepoRoot
try {
    if (-not $Token) {
        Write-Host "Tip: set `$env:BRIEFREADY_BRIDGE_TOKEN or pass -Token '<BRIDGE_SECRET>' if BRIDGE_SECRET is configured on VPS." -ForegroundColor Yellow
    }
    $py = Join-Path $RepoRoot ".venv\Scripts\python.exe"
    if (-not (Test-Path $py)) {
        $py = "python"
    }
    $env:BRIEFREADY_BRIDGE_SERVER = $Server
    if ($Token) {
        $env:BRIEFREADY_BRIDGE_TOKEN = $Token
    }
    & $py -m backend.listen_bridge --server $Server --timeout $Timeout
} finally {
    Pop-Location
}
