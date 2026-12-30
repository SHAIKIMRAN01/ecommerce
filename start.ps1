$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

Write-Host "=== Trendy Finds (FSD2) Launcher ===" -ForegroundColor Cyan

# 1. Verify Node.js
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Write-Error "Node.js is not installed or not in PATH. Please install Node.js 20+ and retry."
  exit 1
}

# 2. Ensure .env exists
if (-not (Test-Path ".env")) {
  if (Test-Path ".env.example") {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example" -ForegroundColor Yellow
  }
}

# 3. Install dependencies if missing
if (-not (Test-Path "node_modules")) {
  Write-Host "Installing dependencies..." -ForegroundColor Yellow
  npm install
  if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

# 4. Read DB_HOST / DB_PORT from .env (defaults: localhost / 3306)
$dbHost = "localhost"
$dbPort = 3306
if (Test-Path ".env") {
  Get-Content ".env" | ForEach-Object {
    if ($_ -match "^\s*DB_HOST\s*=\s*(.+?)\s*$") { $dbHost = $matches[1] }
    if ($_ -match "^\s*DB_PORT\s*=\s*(\d+)\s*$") { $dbPort = [int]$matches[1] }
  }
}

function Test-TcpPort($hostname, $port) {
  try {
    $client = New-Object System.Net.Sockets.TcpClient
    $iar = $client.BeginConnect($hostname, $port, $null, $null)
    $ok = $iar.AsyncWaitHandle.WaitOne(1000, $false)
    if ($ok) { $client.EndConnect($iar); $client.Close(); return $true }
    $client.Close()
    return $false
  } catch {
    return $false
  }
}

# 5. Start XAMPP MySQL if local DB isn't running
if (-not (Test-TcpPort $dbHost $dbPort)) {
  $xamppMysqld = "C:\xampp\mysql\bin\mysqld.exe"
  $xamppIni = "C:\xampp\mysql\bin\my.ini"
  if (($dbHost -eq "localhost" -or $dbHost -eq "127.0.0.1") -and (Test-Path $xamppMysqld)) {
    Write-Host "MySQL is not running. Starting XAMPP MySQL..." -ForegroundColor Yellow
    if (Test-Path $xamppIni) {
      Start-Process -FilePath $xamppMysqld -ArgumentList "--defaults-file=$xamppIni", "--standalone" -WindowStyle Hidden
    } else {
      Start-Process -FilePath $xamppMysqld -WindowStyle Hidden
    }
    for ($i = 0; $i -lt 15; $i++) {
      Start-Sleep -Seconds 1
      if (Test-TcpPort $dbHost $dbPort) { break }
    }
  }
}

# 6. Initialize database schema & seed data (idempotent)
if (Test-TcpPort $dbHost $dbPort) {
  Write-Host "Initializing database (authdb & shopdb)..." -ForegroundColor Yellow
  node scripts/init-db.js
  if ($LASTEXITCODE -ne 0) {
    Write-Warning "Database init failed. Check your DB credentials in .env."
  }
} else {
  Write-Warning "MySQL is not reachable at ${dbHost}:${dbPort}. Please start MySQL (or use 'docker compose up --build')."
}

# 7. Start backend + frontend unified server
Write-Host ""
Write-Host "Starting Trendy Finds (Backend API + Frontend UI)..." -ForegroundColor Green
Write-Host "Open:  http://localhost:4000" -ForegroundColor Cyan
Write-Host "Admin: admin@trendyfinds.com / Admin@123" -ForegroundColor DarkGray
Write-Host "User:  user@trendyfinds.com / User@123" -ForegroundColor DarkGray
Write-Host "Press Ctrl+C to stop." -ForegroundColor DarkGray
Write-Host ""

node backend/index.js
