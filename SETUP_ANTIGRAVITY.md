# AFM WC 27 — Zero-Copy-Paste Setup (Antigravity + GitHub + clasp)

## One-Time Setup (~3 mins)

1. **Enable Apps Script API:** Open `https://script.google.com/home/usersettings` and toggle **Google Apps Script API -> ON**.
2. **Clone your GitHub repo & drop these files in:**
   ```powershell
   git clone https://github.com/harshbarai-crypto/harshbarai.git afm-wc27
   cd afm-wc27
   ```
   Copy all files from this ZIP into `afm-wc27/` (overwrite `index.html` & `apple-touch-icon.png`).
3. **Install clasp & log in once:**
   ```powershell
   npm install -g @google/clasp
   clasp login
   ```
4. **Add your `scriptId` and `deploymentId`:**
   - Open your Apps Script editor -> **Project Settings** (gear icon) -> copy **Script ID** -> paste into `.clasp.json`.
   - Run `clasp deployments` in Antigravity's terminal -> copy your live Web App deployment ID (`AKfycb...`) -> create `deploy.local.json` (git-ignored):
     ```json
     { "deploymentId": "AKfycb..." }
     ```
5. **Deploy everything in one command (forever):**
   ```powershell
   .\deploy.ps1 -Message "v12.5 live"
   ```
   Updates Apps Script **in place** (same `/exec` URL forever) + pushes GitHub Pages in ~5 seconds.

## Optional: Auto-Deploy on Any `git push` (GitHub Actions)
Add 3 secrets in **GitHub Repo -> Settings -> Secrets and variables -> Actions**:
- `CLASPRC_JSON` = contents of `C:\Users\<you>\.clasprc.json`
- `SCRIPT_ID` = your Apps Script Project Script ID
- `DEPLOYMENT_ID` = your live Web App deployment ID (`AKfycb...`)
