# Builds the React app (first run or after changes) and starts VidSum on http://localhost:8000
param([switch]$Rebuild)
$ErrorActionPreference = "Stop"
$root = $PSScriptRoot

if ($Rebuild -or -not (Test-Path "$root\frontend\dist\index.html")) {
    Push-Location "$root\frontend"
    if (-not (Test-Path "node_modules")) { npm install }
    npm run build
    Pop-Location
}

$ip = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue |
    Where-Object { $_.IPAddress -notlike "127.*" -and $_.IPAddress -notlike "169.254.*" -and $_.PrefixOrigin -ne "WellKnown" } |
    Select-Object -First 1).IPAddress
Write-Host ""
Write-Host "  VidSum is starting..." -ForegroundColor Cyan
Write-Host "  On this computer:  http://localhost:8000"
if ($ip) { Write-Host "  On your phone:     http://${ip}:8000  (same Wi-Fi)" }
Write-Host ""

Push-Location "$root\backend"
python main.py
Pop-Location
