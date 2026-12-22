<#
.SYNOPSIS
    Installs Central Dashboard (board.chaolong-india.com backend + UI) as a Windows Service with auto-start.
.DESCRIPTION
    Uses NSSM to run `node server/index.js` (serves dist/ UI + /api on :3092) as a Windows service.
.NOTES
    Requires Administrator privileges. Run: powershell -ExecutionPolicy Bypass -File .\install-service.ps1
#>

param(
    [string]$ServiceName = "CentralDashboard-Board",
    [string]$DisplayName = "Central Dashboard Board",
    [string]$Description = "Central Dashboard UI + Aggregator API for board.chaolong-india.com (:3092)",
    [string]$NodePath = (Get-Command node).Source,
    [string]$WorkingDir = "C:\central-dashboard"
)

if (-NOT ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole] "Administrator")) {
    Write-Error "Jalankan sebagai Administrator!"
    exit 1
}

$AppPath = Join-Path $WorkingDir "server\index.js"
if (-not (Test-Path $AppPath)) { Write-Error "server\index.js tidak ditemukan di: $AppPath"; exit 1 }
if (-not (Test-Path (Join-Path $WorkingDir "dist\index.html"))) { Write-Error "dist\ belum ada. Jalankan 'npm run build' dulu."; exit 1 }

$NssmPath = "C:\Delivery_System\nssm.exe"
if (-not (Test-Path $NssmPath)) {
    $alt = (Get-Command nssm -ErrorAction SilentlyContinue).Source
    if ($alt) { $NssmPath = $alt } else { Write-Error "nssm.exe tidak ditemukan."; exit 1 }
}

if (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue) {
    Stop-Service -Name $ServiceName -Force -ErrorAction SilentlyContinue
    Start-Sleep 2
    & $NssmPath remove $ServiceName confirm 2>$null
}

& $NssmPath install $ServiceName $NodePath "$AppPath"
& $NssmPath set $ServiceName AppDirectory $WorkingDir
& $NssmPath set $ServiceName DisplayName $DisplayName
& $NssmPath set $ServiceName Description $Description
& $NssmPath set $ServiceName Start SERVICE_AUTO_START
& $NssmPath set $ServiceName AppStdout "$WorkingDir\logs\service-stdout.log"
& $NssmPath set $ServiceName AppStderr "$WorkingDir\logs\service-stderr.log"
& $NssmPath set $ServiceName AppRotateFiles 1
& $NssmPath set $ServiceName AppRotateBytes 10485760
& $NssmPath set $ServiceName AppEnvironmentExtra NODE_ENV=production
& $NssmPath set $ServiceName AppExit Default Restart
& $NssmPath set $ServiceName AppThrottle 5000
& $NssmPath set $ServiceName AppRestartDelay 5000

New-Item -ItemType Directory -Force -Path "$WorkingDir\logs" | Out-Null

Start-Service -Name $ServiceName
Start-Sleep 4
$svc = Get-Service -Name $ServiceName
if ($svc.Status -eq 'Running') {
    Write-Host "Service BERJALAN! UI: http://localhost:3092  Health: http://localhost:3092/api/health" -ForegroundColor Green
} else {
    Write-Error "Service gagal start. Cek: $WorkingDir\logs\service-stderr.log"
    exit 1
}
