# Starts whatever is not already running for the site hosted on this PC: the backend (which also starts SQL Server
# and mailpit), the web preview and the Cloudflare tunnel. Safe to run at any time.
#
# Run it at every sign-in to Windows:   powershell -ExecutionPolicy Bypass -File scripts\start-on-logon.ps1 -Install
# Stop doing that:                      powershell -ExecutionPolicy Bypass -File scripts\start-on-logon.ps1 -Uninstall
#
# It needs this PC's own services\core-api\start-local.ps1 and .env, and ~\.cloudflared for the tunnel.
# Logs are in %TEMP%\codemaster-logs.
param([switch]$Install, [switch]$Uninstall)

$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$entry = Join-Path ([Environment]::GetFolderPath('Startup')) 'CodeMaster.cmd'

if ($Install) {
    $line = "@start `"`" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$PSCommandPath`""
    Set-Content -Path $entry -Value $line -Encoding ascii
    Write-Host "Installed $entry"
    return
}
if ($Uninstall) {
    Remove-Item $entry -ErrorAction SilentlyContinue
    Write-Host "Removed $entry"
    return
}

$logs = Join-Path $env:TEMP 'codemaster-logs'
New-Item -ItemType Directory -Force $logs | Out-Null

function Write-Log([string]$message) {
    Add-Content (Join-Path $logs 'startup.log') "$(Get-Date -Format s) $message"
}

function Test-Listening([int]$port) {
    [bool](Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue)
}

function Start-Logged([string]$name, [string]$file, [string]$arguments, [string]$directory) {
    Start-Process -FilePath $file -ArgumentList $arguments -WorkingDirectory $directory -WindowStyle Hidden `
        -RedirectStandardOutput (Join-Path $logs "$name.log") -RedirectStandardError (Join-Path $logs "$name.err")
    Write-Log "started $name"
}

# The web server and tunnel do not depend on Docker, so they come up first.
if (-not (Test-Listening 5173)) {
    Start-Logged 'preview' 'cmd.exe' '/c npm run preview -- --port 5173 --strictPort' (Join-Path $root 'services\web')
}

$tunnel = Get-CimInstance Win32_Process -Filter "Name='cloudflared.exe'" |
    Where-Object { $_.CommandLine -match 'tunnel run codemaster' }
if (-not $tunnel) {
    Start-Logged 'tunnel' (Get-Command cloudflared).Source 'tunnel run codemaster' $root
}

if (Test-Listening 8081) {
    Write-Log 'backend already running'
    return
}

# Docker Desktop takes a while after sign-in.
$desktop = Join-Path $env:ProgramFiles 'Docker\Docker\Docker Desktop.exe'
if (-not (Get-Process 'Docker Desktop' -ErrorAction SilentlyContinue) -and (Test-Path $desktop)) {
    Start-Process $desktop
}
$deadline = (Get-Date).AddMinutes(10)
do {
    cmd /c 'docker info >nul 2>&1'
    if ($LASTEXITCODE -eq 0) { break }
    Start-Sleep -Seconds 10
} while ((Get-Date) -lt $deadline)
if ($LASTEXITCODE -ne 0) {
    Write-Log 'Docker did not become ready in 10 minutes; backend not started'
    exit 1
}

if (-not (Get-Command mvn -ErrorAction SilentlyContinue)) {
    $env:PATH = "C:\Tools\apache-maven-3.9.9\bin;$env:PATH"
}
$api = Join-Path $root 'services\core-api'
Start-Logged 'backend' 'powershell.exe' "-NoProfile -ExecutionPolicy Bypass -File `"$api\start-local.ps1`"" $api
