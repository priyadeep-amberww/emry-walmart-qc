# Walmart × Emery Jensen Distribution (EJD) — Automated QC Tool

Desktop QC automation (Electron + React) that cross-verifies **Emery Jensen Distribution (EJD / Ace Wholesale)** catalog data against live **Walmart Marketplace** listings before listing and fulfillment.

**Stack:** Electron 34 · React 18 · Vite · Playwright · TypeScript  
**Author:** Amber Worldwide LLC · **License:** UNLICENSED

---

## Desktop UI (9 Tabs)

1. **`BATCH UPLOAD`** — TSV/CSV paste and Excel/CSV upload with pre-flight validation.
2. **`TELEMETRY`** — Start / Pause / Resume / Stop, KPI chips, SKU/min rate, ETA, live event stream.
3. **`OUTPUT`** — Paginated results grid, verdict filters, side-by-side image inspector.
4. **`EXPORT`** — Excel (KPI sheet), CSV, JSON, Markdown with column filters.
5. **`LOGS`** — Live log stream, clear / purge, level filters.
6. **`SANDBOX`** — Single-SKU debugger with step trace and raw JSON inspectors.
7. **`AI USAGE`** — Claude token / cost analytics and model selector.
8. **`CREDENTIALS`** — AES-256-GCM vault for EJD, Walmart OAuth, and Claude keys; EJD headless toggle for login testing.
9. **`SETTINGS`** — Browser / stealth, QC thresholds, proxy, theme, auto-export path.

---

## Setup

```bash
npm install
npx playwright install chromium
```

---

## Run (development)

```bash
npm run dev
```

Starts Vite + Electron. Config and encrypted credentials live under `~/.walmart_emry_qc/`.

---

## Build

```bash
# Typecheck + Vite + Electron main/preload
npm run build

# Windows x64 installer / packaged app via electron-builder
npm run build:electron
```

---

## Test

```bash
npm test
```

Runs Node unit tests for normalize, QC, vault, and export (`test/backend_unit_test.ts`).

---

## License

Internal Proprietary Software — Amber Worldwide LLC.
