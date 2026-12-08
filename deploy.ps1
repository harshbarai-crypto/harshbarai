# AFM WC 27 · deploy.ps1 · v13.0.0
param(
  [string]$Message = "v13.0.0 update",
  [string]$DeploymentId = ""
)

$ErrorActionPreference = "Stop"

# Read saved deploymentId from deploy.local.json if not passed
if (-not $DeploymentId -and (Test-Path "deploy.local.json")) {
  $cfg = Get-Content "deploy.local.json" -Raw | ConvertFrom-Json
  $DeploymentId = $cfg.deploymentId
}

if (-not $DeploymentId) {
  Write-Host "ERROR: Missing DeploymentId. Run 'clasp deployments' once, then save it in deploy.local.json:" -ForegroundColor Red
  Write-Host '  { "deploymentId": "AKfycb..." }' -ForegroundColor Yellow
  exit 1
}

# 1. Build gas/Code.gs from src/server/*.ts (types, lint, golden tests), then syntax-check it and the PWA files
Write-Host "[1/4] Building and checking the server..." -ForegroundColor Cyan
npm ci
if ($LASTEXITCODE -ne 0) { exit 1 }
npm run check
if ($LASTEXITCODE -ne 0) { exit 1 }
Copy-Item "gas/Code.gs" "$env:TEMP\afm_check_code.js" -Force
node --check "$env:TEMP\afm_check_code.js"
if ($LASTEXITCODE -ne 0) { exit 1 }
node --check "build_pwa.mjs"
if ($LASTEXITCODE -ne 0) { exit 1 }
node --check "sw.js"
if ($LASTEXITCODE -ne 0) { exit 1 }
Remove-Item "$env:TEMP\afm_check_code.js" -ErrorAction SilentlyContinue

# 2. Push to Google Apps Script
Write-Host "[2/4] Pushing gas/ to Google Apps Script..." -ForegroundColor Cyan
clasp push -f
if ($LASTEXITCODE -ne 0) { exit 1 }

# 3. Update existing live deployment IN PLACE (same /exec URL forever)
Write-Host "[3/4] Updating live Apps Script deployment $DeploymentId..." -ForegroundColor Cyan
clasp deploy -i $DeploymentId -d $Message
if ($LASTEXITCODE -ne 0) { exit 1 }

# 4. Build Static PWA, commit & push to GitHub (updates GitHub Pages PWA + version history)
Write-Host "[4/4] Building Static PWA & pushing to GitHub..." -ForegroundColor Cyan
node build_pwa.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }
git add -A
$status = git status --porcelain
if ($status) {
  git commit -m $Message
  git push
} else {
  Write-Host "No git changes to commit." -ForegroundColor DarkGray
}

Write-Host "DONE! Apps Script + GitHub Pages are both live." -ForegroundColor Green
