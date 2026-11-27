# scripts/verify-release.ps1
# RCXOS Release Verification Script
$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "   RCXOS Release Verification Runner    " -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Target test database verification
$TargetDbUrl = $env:DATABASE_URL
if (-not $TargetDbUrl) {
    # Default local docker test database
    $TargetDbUrl = "postgresql://rcxos:rcxos_dev_only@127.0.0.1:5434/rcxos_test"
    $env:DATABASE_URL = $TargetDbUrl
}

try {
    $uri = [System.Uri]$TargetDbUrl
    $dbName = $uri.AbsolutePath.TrimStart('/')
    if ($dbName -ne "rcxos_test") {
        Write-Error "Safety check failed: DATABASE_URL must target the dedicated 'rcxos_test' database. Target was '$dbName'."
        exit 1
    }
} catch {
    Write-Error "Failed to validate DATABASE_URL target database name."
    exit 1
}

Write-Host "[1/5] Checking Prisma migration status on test database..." -ForegroundColor Yellow
$prismaStatus = pnpm --filter @rcxos/api exec prisma migrate status
if ($LASTEXITCODE -ne 0) {
    Write-Error "Prisma migration status check failed."
    exit $LASTEXITCODE
}
Write-Host "Prisma migrations verified." -ForegroundColor Green

Write-Host "`n[2/5] Building web frontend..." -ForegroundColor Yellow
pnpm --filter @rcxos/web build
if ($LASTEXITCODE -ne 0) {
    Write-Error "Web build failed."
    exit $LASTEXITCODE
}
Write-Host "Web build passed." -ForegroundColor Green

Write-Host "`n[3/5] Building API backend..." -ForegroundColor Yellow
pnpm --filter @rcxos/api build
if ($LASTEXITCODE -ne 0) {
    Write-Error "API build failed."
    exit $LASTEXITCODE
}
Write-Host "API build passed." -ForegroundColor Green

Write-Host "`n[4/5] Running API unit and integration tests..." -ForegroundColor Yellow
pnpm --filter @rcxos/api test
if ($LASTEXITCODE -ne 0) {
    Write-Error "API unit/integration tests failed."
    exit $LASTEXITCODE
}
Write-Host "API unit and integration tests passed." -ForegroundColor Green

Write-Host "`n[5/5] Running API E2E tests..." -ForegroundColor Yellow
pnpm --filter @rcxos/api test:e2e
if ($LASTEXITCODE -ne 0) {
    Write-Error "API E2E tests failed."
    exit $LASTEXITCODE
}
Write-Host "API E2E tests passed." -ForegroundColor Green

Write-Host "`n========================================" -ForegroundColor Green
Write-Host "          VERIFICATION PASSED          " -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
exit 0
