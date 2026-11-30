# Vitals Setup Guide

This guide walks you through hosting **Vitals** for free on **GitHub Pages**, connecting your private **Google Sheet** via Apps Script, installing it on your phone, and importing your existing **MyFitnessPal** and **Google Form** history.

---

## 1. Host the App on GitHub Pages (Free)

1. Create a new repository on GitHub (for example, `vitals-tracker`).
2. **Never save your CSV or JSON health exports inside this repository folder.** Free GitHub Pages uses a public repository, so anything committed (even briefly) stays in Git history. `.gitignore` excludes `*.csv`, `vitals-backup*.json`, `.env*`, and `.clasp.json` as a safety net, and you should still verify `git status` before pushing.
3. Push this project to the `main` branch:
   ```bash
   git init
   git status
   git add .
   git commit -m "Initial Vitals PWA"
   git branch -M main
   git remote add origin https://github.com/<your-username>/vitals-tracker.git
   git push -u origin main
   ```
4. In your GitHub repo, go to **Settings → Pages**.
5. Under **Build and deployment → Source**, choose **GitHub Actions**.
6. The included workflow (`.github/workflows/deploy.yml`) will automatically build and publish your app to:
   `https://<your-username>.github.io/vitals-tracker/`

> **Privacy note:** Your health readings and Secret Sync Key are **never** stored in the GitHub repository—they live strictly on your devices (IndexedDB) and in your private Google Sheet. Note that all GitHub Pages repositories under `<your-username>.github.io` share the same browser origin; avoid hosting untrusted third-party sites on the same GitHub Pages account, or use a custom subdomain for Vitals.

---

## 2. Connect Your Private Google Sheet (5-Minute One-Time Setup)

> **Tip:** These same step-by-step instructions—including a one-click **Copy `Code.gs`** button—are built right into **Vitals → Settings → Google Sheets Sync → Setup Guide**, so you can complete setup without switching back to GitHub.

1. Create a brand-new Google Sheet in your Google Drive (e.g., **Vitals Data**).
   *(The script will automatically create `BloodPressure`, `Weight`, and `Meta` tabs on first sync.)*
2. In the Sheet menu, open **Extensions → Apps Script**.
3. Delete any starter code in `Code.gs` and paste the
 entire contents of [`apps-script/Code.gs`](../apps-script/Code.gs) (or click **Copy `Code.gs`** in Vitals **Settings**), then save (`Ctrl+S` / `Cmd+S`). *(Includes `@OnlyCurrentDoc`, so Google only grants access to this single spreadsheet.)*
4. Open Vitals → **Settings → Google Sheets Sync** and click **Generate strong key** to create a 48-character cryptographic key, then copy it. *(Keys shorter than 32 characters are rejected by both the app and Apps Script.)*
5. Back in Apps Script, click **Project Settings** (gear icon on the left) → scroll to **Script Properties** → click **Add script property**:
   - **Property:** `SYNC_KEY`
   - **Value:** *(paste your Secret Sync Key)*
   - Click **Save script properties**.
6. Click **Deploy → New deployment**:
   - Click the gear icon next to *Select type* → choose **Web app**.
   - **Execute as:** `Me`
   - **Who has access:** `Anyone` *(required so your browser can send CORS requests; every request is verified against your `SYNC_KEY`)*.
   - Click **Deploy**, authorize permissions when Google prompts you, and copy the **Web app URL** (it ends with `/exec`).
7. Paste the Web app URL and Secret Sync Key into Vitals → **Settings → Google Sheets Sync**, click **Test Connection**, then click **Sync Now**.

---

## 3. Install as an App (PWA) & Updates

### Install Vitals as an App

From the open website in your browser:

- **Chromebook / Desktop (Chrome):** Click the **Install** icon (monitor with a downward arrow) on the right side of the address bar, or open the Chrome menu (`⋮`) → **Cast, save, and share** → **Install page as app…** *(or **Install Vitals…**)*.
- **Android (Chrome):** Tap the browser menu (`⋮`) → **Add to Home screen** → **Install** *(or **Install app**)*.
- **iPhone / iPad (Safari):** Tap the **Share** button → **Add to Home Screen** → **Add**. *(Must be done in Safari.)*

### Updating to New Versions

Vitals checks for updates automatically whenever you open or return to the app while online. When a new version is ready, an update banner appears at the top of the screen—tap **Reload to Update** to switch immediately (no need to force-stop the app). Your local data is never erased during updates, and you can check your current version and build date at the bottom of **Settings**.

---

## 4. Pair Another Device via QR Code

1. On your **configured device**, open Vitals → **Settings → Pair Another Device** → click **Show QR Code** *(auto-hides after 60 seconds)* or **Copy Code**.
2. On your **second device**, scan the QR code with your camera (or paste the pairing code into **Settings → Pair Another Device → Pair Device**):
   - Vitals opens, immediately strips the key from the address bar, asks you to confirm the Apps Script endpoint, saves your settings locally, and syncs all your data.
3. **iPhone / iPad tip:** On iOS, Safari and the installed Home Screen PWA can have separate local storage. Install Vitals to your Home Screen first, open it from the Home Screen icon, and then paste your pairing code in **Settings → Pair Device** (or enter your sync config there) so the installed app holds your synced data.

### Rotating Your Secret Sync Key
If a pairing QR code, pairing link, or paired device is ever lost or exposed:
1. In Vitals → **Settings → Google Sheets Sync**, click **Generate strong key** and copy the new key.
2. In your Google Sheet → **Extensions → Apps Script → Project Settings → Script Properties**, update `SYNC_KEY` to the new value and save.
3. Click **Save Sync Config** in Vitals and re-pair your other devices.
4. *(Optional)* To invalidate the endpoint URL itself as well, create a **New deployment** in Apps Script, archive/delete the old deployment, and update the Web app URL in Vitals.

---

## 5. Import Your Existing History

### Blood Pressure (from your old Google Form / Sheet)
1. Open your old Google Sheet → **File → Download → Comma Separated Values (.csv)**.
2. In Vitals, open **Settings → Import CSV** (or **History → Import CSV**).
3. Select **Blood Pressure**, upload the CSV, confirm the auto-mapped columns (supports separate `Systolic`/`Diastolic` columns or a combined `120/80` column), and click **Import**.

### Weight (from MyFitnessPal)
1. Log into MyFitnessPal on the web → **Reports → Export Data** (or download your measurements CSV).
2. In Vitals, open **Import CSV**, select **Weight (MyFitnessPal / CSV)**, upload your CSV, verify the mapped columns (`Date`, `Weight`, optional `Body Fat %`), and click **Import**.

Duplicates are automatically detected and skipped, and everything you import will sync straight to your new Google Sheet.
