1: <#
2: .SYNOPSIS
3:     Installs Central Dashboard (board.chaolong-india.com backend + UI) as a Windows Service with auto-start.
4: .DESCRIPTION
5:     Uses NSSM to run `node server/index.js` (serves dist/ UI + /api on :3092) as a Windows service.
6: .NOTES
7:     Requires Administrator privileges. Run: powershell -ExecutionPolicy Bypass -File .\install-service.ps1
8: #>
9: 
10: param(
11:     [string]$ServiceName = "CentralDashboard-Board",
12:     [string]$DisplayName = "Central Dashboard Board",
13:     [string]$Description = "Central Dashboard UI + Aggregator API for board.chaolong-india.com (:3092)",
14:     [string]$NodePath = (Get-Command node).Source,
15:     [string]$WorkingDir = "C:\central-dashboard"
16: )
17: 
18: if (-NOT ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole] "Administrator")) {
19:     Write-Error "Jalankan sebagai Administrator!"
20:     exit 1
21: }
22: 
23: $AppPath = Join-Path $WorkingDir "server\index.js"
24: if (-not (Test-Path $AppPath)) { Write-Error "server\index.js tidak ditemukan di: $AppPath"; exit 1 }
25: if (-not (Test-Path (Join-Path $WorkingDir "dist\index.html"))) { Write-Error "dist\ belum ada. Jalankan 'npm run build' dulu."; exit 1 }
26: 
27: $NssmPath = "C:\Delivery_System\nssm.exe"
28: if (-not (Test-Path $NssmPath)) {
29:     $alt = (Get-Command nssm -ErrorAction SilentlyContinue).Source
30:     if ($alt) { $NssmPath = $alt } else { Write-Error "nssm.exe tidak ditemukan."; exit 1 }
31: }
32: 
33: if (Get-Service -Name $ServiceName -ErrorAction SilentlyContinue) {
34:     Stop-Service -Name $ServiceName -Force -ErrorAction SilentlyContinue
35:     Start-Sleep 2
36:     & $NssmPath remove $ServiceName confirm 2>$null
37: }
38: 
39: & $NssmPath install $ServiceName $NodePath "$AppPath"
40: & $NssmPath set $ServiceName AppDirectory $WorkingDir
41: & $NssmPath set $ServiceName DisplayName $DisplayName
42: & $NssmPath set $ServiceName Description $Description
43: & $NssmPath set $ServiceName Start SERVICE_AUTO_START
44: & $NssmPath set $ServiceName AppStdout "$WorkingDir\logs\service-stdout.log"
45: & $NssmPath set $ServiceName AppStderr "$WorkingDir\logs\service-stderr.log"
46: & $NssmPath set $ServiceName AppRotateFiles 1
47: & $NssmPath set $ServiceName AppRotateBytes 10485760
48: & $NssmPath set $ServiceName AppEnvironmentExtra NODE_ENV=production
49: & $NssmPath set $ServiceName AppExit Default Restart
50: & $NssmPath set $ServiceName AppThrottle 5000
51: & $NssmPath set $ServiceName AppRestartDelay 5000
52: 
53: New-Item -ItemType Directory -Force -Path "$WorkingDir\logs" | Out-Null
54: 
55: Start-Service -Name $ServiceName
56: Start-Sleep 4
57: $svc = Get-Service -Name $ServiceName
58: if ($svc.Status -eq 'Running') {
59:     Write-Host "Service BERJALAN! UI: http://localhost:3092  Health: http://localhost:3092/api/health" -ForegroundColor Green
60: } else {
61:     Write-Error "Service gagal start. Cek: $WorkingDir\logs\service-stderr.log"
62:     exit 1
63: }
