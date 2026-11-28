# Vitals — Blood Pressure & Weight Tracker PWA

A fast, mobile-first Progressive Web App (PWA) for tracking personal blood pressure and weight—built local-first with IndexedDB and automatic bidirectional sync to your own Google Sheet via Apps Script.

## Features

- **Fast Mobile-First Logging:** Required fields only (`Systolic` / `Diastolic` or `Weight lbs` with auto-filled timestamp), plus optional Pulse, Body Fat %, Notes, and customizable one-tap Context Tags.
- **Local-First + Google Sheets Sync:** Instant offline logging in IndexedDB with automatic bidirectional Last-Write-Wins sync to a dedicated Google Sheet (`BloodPressure`, `Weight`, `Meta` tabs) protected by a personal Secret Sync Key.
- **One-Scan QR Device Pairing:** Pair your phone and desktop in one scan without retyping keys.
- **Clinical Charts & Analytics:**
  - Blood Pressure trend chart with **AHA/ACC clinical zone bands**, 7-day rolling averages, optional Pulse overlay, and quick range zoom (`7D` / `30D` / `90D` / `1Y` / `All`).
  - Weight trend chart with 7-day moving average, **Goal Weight** line, and optional Body Fat % secondary axis.
  - **Morning vs. Midday vs. Evening** blood pressure comparison and **Context Tag Impact** table.
  - **Weight vs. Blood Pressure Correlation** dual-axis trend overlay with weekly Pearson `r`.
- **Doctor-Ready Report:** Clean, light-themed printable / Save-as-PDF clinical summary with averages, AHA zone breakdown, charts, and reading log.
- **CSV Migration & Backups:** Built-in CSV importer with column mapping and duplicate detection for MyFitnessPal and Google Forms/Sheets exports, plus one-click CSV & JSON exports.

## Development

```bash
npm install
npm run dev      # Start local dev server
npm test         # Run Vitest unit tests
npm run build    # Type-check and build production PWA
```

## Deployment & Google Sheets Setup

See [`docs/SETUP.md`](docs/SETUP.md) for complete step-by-step instructions to deploy to GitHub Pages, configure `apps-script/Code.gs`, pair your phone via QR code, and import your existing history.
