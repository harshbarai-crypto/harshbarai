param(
  [string]$Message = "v12.5 update",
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

# 1. Syntax check .gs files via Node before pushing
Write-Host "[1/4] Checking JS syntax..." -ForegroundColor Cyan
Copy-Item "gas/Code.gs" "$env:TEMP\afm_check_code.js" -Force
Copy-Item "gas/LifeDataFeed.gs" "$env:TEMP\afm_check_life.js" -Force
node --check "$env:TEMP\afm_check_code.js"
node --check "$env:TEMP\afm_check_life.js"
Remove-Item "$env:TEMP\afm_check_code.js", "$env:TEMP\afm_check_life.js" -ErrorAction SilentlyContinue

# 2. Push to Google Apps Script
Write-Host "[2/4] Pushing gas/ to Google Apps Script..." -ForegroundColor Cyan
clasp push -f

# 3. Update existing live deployment IN PLACE (same /exec URL forever)
Write-Host "[3/4] Updating live Apps Script deployment $DeploymentId..." -ForegroundColor Cyan
clasp deploy -i $DeploymentId -d $Message

# 4. Commit & push to GitHub (updates GitHub Pages wrapper + version history)
Write-Host "[4/4] Pushing to GitHub..." -ForegroundColor Cyan
git add -A
$status = git status --porcelain
if ($status) {
  git commit -m $Message
  git push
} else {
  Write-Host "No git changes to commit." -ForegroundColor DarkGray
}

Write-Host "DONE! Apps Script + GitHub Pages are both live." -ForegroundColor Green
