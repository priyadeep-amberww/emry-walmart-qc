# Emery Jensen Distribution (EJD) × Walmart QC Tool – Specification

## Overview

This is a **standalone desktop QC automation tool** that compares vendor product listings from **Emery Jensen Distribution (EJD)** against their corresponding **Walmart Marketplace** listings to ensure data accuracy, price profitability, and packaging integrity before listing and fulfillment. The tool fetches vendor data via headless/stealth browser automation (Playwright), fetches Walmart data via the Walmart Marketplace APIs (Item & Catalog API), and produces structured comparison reports with deterministic and AI-assisted verdicts.

- **Vendor:** Emery Jensen Distribution (EJD / Ace Wholesale)
- **Vendor Portal URL:** `https://ejdportal.com/` (`https://ejdportal.com/my.policy`)
- **Comparison Target:** Walmart Marketplace product listings
- **Target Store Selection:** `AMBERWORLDWIDE LLC` (Store Number: `34533`, Cypress, TX)
- **Input:** CSV/Excel or copy-paste text (`Reference_ID`, `Vendor_SKU`, `Walmart_ID_or_SKU`)
- **Output:** Excel (.xlsx) or CSV with detailed pass/fail/manual-review verdicts, margin calculations, and side-by-side comparison metadata

---

## Architecture Overview

### High-Level Flow

1. **Upload Input** → User provides a list of Emery Jensen SKUs + Walmart Item IDs/SKUs (via file or text paste).
2. **Validate Input** → Confirm format, check for duplicates, validate SKU and Walmart ID formats.
3. **Authenticate & Maintain EJD Session** → Playwright logs into EJD portal via F5 BIG-IP APM gateway (`https://ejdportal.com/my.policy`), handles session reset/timeouts, and selects the designated active store (`34533 - Amber Worldwide LLC`).
4. **Fetch Vendor Data** → Playwright navigates to direct SKU item view (`https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo={SKU}&IsFromSearch=1`) and extracts high-fidelity JSON data from `window._itemDetailViewModel` (with fallback DOM scraping).
5. **Fetch Walmart Data** → Walmart Marketplace API retrieves product metadata (title, price, brand, model/MPN, UPC/GTIN, images, pack count).
6. **Run QC Comparison** → Deterministic matching of Title, Model/MFR Number, Pack Size/UOM, UPC/GTIN, Gross Margin, and Image Similarity (Perceptual Hash).
7. **AI Verdict (Optional)** → Batch evaluation via Claude (Haiku/Sonnet) for ambiguous matches flagged as `MANUAL_REVIEW`.
8. **Export Report** → Generate Excel/CSV report with complete verdict breakdown and comparison metadata.
9. **Live Output & Logging** → Real-time multi-threaded UI display with persistent logs for auditing and debugging.

### Key Technologies

- **Frontend:** PyQt6 (Desktop GUI, multi-tab navigation, sortable/paginated output tables, dark/light theme).
- **Browser Automation:** Playwright with `playwright-stealth` (Python) in headless or headed mode with session persistence.
- **Marketplace API Integration:** Walmart Marketplace Developer APIs (OAuth 2.0 Token Flow, Item API).
- **AI Integration:** Anthropic Claude API (Haiku / Sonnet for batch match resolution).
- **Data & Image Processing:** Pandas (data batching/validation), Pillow / OpenCV / imagehash (perceptual image comparison).
- **Export & Security:** openpyxl (Excel generation), cryptography (Fernet AES encryption for local credential vault).
- **Logging:** Python `logging` module with color codes, timestamps, and log file rotation.

---

## Input Format

### Supported Inputs

1. **Text Paste (Recommended)**
   - Copy-paste from Excel directly into a text area.
   - Rows: one per item, columns tab-delimited.
   - Format: `Reference_ID` | `Vendor_SKU` (EJD Stock #) | `Walmart_Item_ID_or_SKU`
   - Example:
     ```
     REF001	6062475	109283746
     REF002	1029384	293847561
     ```

2. **File Upload (CSV/Excel)**
   - Drag-and-drop or file browser picker (.xlsx, .csv).
   - Expected columns: `Reference_ID`, `Vendor_SKU`, `Walmart_ID_or_SKU`.

### Input Validation Rules

- **Check 1:** All required columns present.
- **Check 2:** No duplicate `Reference_ID` values.
- **Check 3:** `Vendor_SKU` is a valid numeric/alphanumeric string (e.g., 5 to 7 digits like `6062475`).
- **Check 4:** `Walmart_ID_or_SKU` is non-empty.
- **On Error:** Inline error highlighting with exact row numbers; allows quick in-place correction.

---

## Vendor Data Fetching (Emery Jensen Distribution)

### 1. Login & F5 BIG-IP APM Session Lifecycle

- **Gateway URL:** `https://ejdportal.com/my.policy`
- **F5 BIG-IP Form Elements:**
  - Form ID: `auth_form` (POST action)
  - User ID Input: `name="username"`, `id="input_1"`
  - Password Input: `name="password"`, `id="input_2"`
  - Hidden input: `name="vhost"`, `value="standard"`
  - Submit Button: `input[type="submit"]` inside `tr#submit_row`

- **Session Expiration / Logout Screen Recovery:**
  - If EJD portal displays "Session Expired/Timeout" (`APMSessionTimeout`), "Due to user inactivity, your session expired", or "Logged off successfully":
    1. Detect restart triggers: links with text `Start a new session`, `click here`, or `[SESSION_RESTART_URL]`.
    2. Click restart link or navigate directly to `https://ejdportal.com/` to refresh F5 APM session tokens (`MRHSession`, `F5_ST`, `LastMRH_Session`).
    3. Wait for `#auth_form` and `#input_1` to become visible.
    4. Fill User ID and Password with human-like typing delays (50–120ms).
    5. Submit and wait for navigation to `AppHost.aspx?p=Home`.

### 2. Post-Login Active Store Selection

- **Designated Store:** `Amber Worldwide LLC` (Store Number: `34533`, `18611 FM 529, Suite 100, Cypress, TX 77433-8701`).
- **Store Selection Flow:**
  1. Upon reaching `AppHost.aspx`, check if `#storeSelectPopup` is visible.
  2. If open, search for `34533` in `#awhStoreSelPopup_tbxSearchGrid` or select row `#ctl00_awhStoreSelPopup_telGridStoreSelection_ctl00__0`.
  3. Execute selection via `$('#awhStoreSelPopup_btnSelectStore').click()` or Telerik RadGrid row activation.
  4. If warning modal `#warningStoreSelectPopup` appears, check `#awhStoreSelPopup_chkWarningPopup` and click `#awhStoreSelPopup_btnOKWarning`.
  5. Verify cookie `ActiveStoreNumber` == `34533` and `#header_lblActiveStore` contains `Amber Worldwide LLC`.

### 3. Fetching Product Details

- **Direct URL:** `https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo={STOCK_NO}&IsFromSearch=1`
- **Data Extraction (Primary - JavaScript Model):**
  - Execute `page.evaluate(() => window._itemDetailViewModel)` or extract JSON from HTML via regex: `r"var\s+_itemDetailViewModel\s*=\s*(\{.*?\});"`.
  - Extracted fields:
    - **Expanded Description / Title:** `ItemDetail.ExpandedDescription`
    - **Material Description:** `ItemDetail.MaterialDescription`
    - **MFR / Model #:** `ItemDetail.ManufactureNumber`
    - **Vendor Name & Code:** `ItemDetail.VendorName`, `ItemDetail.VendorCode`
    - **Cost & Pricing:** `ItemDetail.EachCost`, `ItemDetail.OrderMultipleCost`, `ItemDetail.Retail`, `ItemDetail.StoreRetailAmount`
    - **Pack Size / Unit of Measure:** `ItemDetail.OrderMultiple`, `ItemDetail.VendorOrderMultiple`, `ItemDetail.UnitOfMeasure` (e.g., `BX/3`), `ItemDetail.CasePack`
    - **Weight:** `ItemDetail.EachWeight`, `ItemDetail.OrderMultipleWeight`
    - **Stock & RSC Inventory:** `ItemDetail.StockIndicator`, `ItemDetail.RscQuantity`, `ItemDetail.IsRscAvailable`
    - **UPCs:** `ItemDetail.PrimaryUpc`, `ItemDetail.UpcList`
    - **Images:** `ItemDetail.PrimaryImageURL`, `ItemDetail.ImageUrlList` (URLs matching `https://images.ejdportal.com/...`)
    - **Product Features:** `ItemDetail.ProductFeatures`
    - **Hierarchy:** `ItemDetail.Hierarchy` (Department, Category, SubCategory)

---

## Walmart Data Fetching (Walmart Marketplace API)

### 1. Credentials Storage & OAuth 2.0 Auth
- **Fields:** `Client ID`, `Client Secret`, `Environment` (Production: `https://marketplace.walmartapis.com`).
- **OAuth Token Acquisition:**
  - `POST https://marketplace.walmartapis.com/v3/token` with HTTP Basic Authorization (`base64(client_id:client_secret)`).
  - Automatically caches and refreshes `access_token` before 15-minute expiration.

### 2. Fetching Product Details
- **Endpoint:** `GET /v3/items/{itemId}` (or `GET /v3/items?sku={sku}`)
- **Extracted Fields:**
  - **Product Name / Title:** `productName` / `title`
  - **Brand:** `brand`
  - **Model / MPN:** `modelNumber`, `manufacturerPartNumber`
  - **UPC / GTIN:** `upc`, `gtin`
  - **Pack Count:** `multipackQuantity`, `countPerPack`
  - **Listing Price:** `price.amount`, `price.currency`
  - **Images:** `mainImageUrl`, `assetImages`
  - **Lifecycle Status:** `publishedStatus`, `lifecycleStatus`

---

## QC Comparison Logic & Rules

### Deterministic Field Comparisons

1. **Title Match:** Tokenized similarity + keyword extraction (default threshold: 70%). Verdict: `YES` / `NO`.
2. **Model Number Match:** Normalized alphanumeric comparison of EJD `ManufactureNumber` vs. Walmart `modelNumber` / `mpn`. Verdict: `YES` / `PARTIAL` / `NO`.
3. **Pack Size Match:** Reconciliation of EJD `UnitOfMeasure` / `OrderMultiple` vs. Walmart `multipackQuantity` / `countPerPack`. Verdict: `YES` / `NO` (Pack mismatch triggers instant FAIL).
4. **UPC Match:** Verify if EJD `PrimaryUpc` or `UpcList` contains Walmart `upc` / `gtin`. Verdict: `YES` / `NO` / `N/A`.
5. **Gross Margin & Price Feasibility:**
   - Calculate Gross Margin: `((Walmart_Price - EJD_Cost) / Walmart_Price) * 100%`.
   - Verdict: `PASS` if margin ≥ target threshold (e.g. 15%), `WARNING` if below target, `FAIL` if negative margin.
6. **Image Perceptual Similarity:**
   - Download primary images from EJD and Walmart.
   - Compute perceptual hash distance (dHash/pHash).
   - Verdict: `PASS` (≥ 70%), `UNCERTAIN` (50–70%), `FAIL` (< 50%).

### Overall Verdict Logic

- **AUTO-PASS:** Model match == YES, Pack size == YES, (UPC == YES or N/A), Margin ≥ threshold, Image score ≥ 70%.
- **AUTO-FAIL:** Model mismatch == NO, Pack size ratio ≠ 1, or Gross Margin < 0.
- **MANUAL-REVIEW:** Conflicting UPCs, ambiguous title similarity, or image score between 50–70%.
- **AI VERDICT (Optional):** Batch-evaluates `MANUAL_REVIEW` rows using Claude Haiku / Sonnet to produce `"Same Product"` or `"Different Product"`.

---

## Export Format (Excel & CSV)

### Output Columns (in order):

1. `Reference_ID` – User-provided reference
2. `Vendor_SKU` – EJD Stock Number
3. `Walmart_ID` – Walmart Item ID / SKU
4. **Overall_Verdict** – `PASS` / `FAIL` / `MANUAL_REVIEW`
5. `Vendor_Title` – EJD expanded description
6. `Walmart_Title` – Walmart product title
7. `Title_Match` – `YES` / `NO`
8. `Vendor_Model` – EJD manufacturer part number (`ManufactureNumber`)
9. `Walmart_Model` – Walmart model / MPN
10. `Model_Match` – `YES` / `NO` / `PARTIAL`
11. `Vendor_Pack_Size` – EJD order multiple & UOM
12. `Walmart_Pack_Size` – Walmart pack count
13. `Pack_Size_Match` – `YES` / `NO`
14. `Vendor_Cost` – EJD Each Cost ($)
15. `Walmart_Price` – Walmart Listing Price ($)
16. `Estimated_Gross_Margin_%` – `((Price - Cost) / Price) * 100`
17. `Vendor_UPC` – EJD primary UPC
18. `Walmart_UPC_GTIN` – Walmart UPC / GTIN
19. `UPC_Match` – `YES` / `NO` / `N/A`
20. `EJD_Stock_Qty` – EJD RSC available quantity
21. `Image_Similarity_Score` – Perceptual similarity % (0–100%)
22. `AI_Verdict` – `Same Product` / `Different Product` / `Not Run`
23. `QC_Timestamp` – ISO 8601 completion time
24. `Notes` – Operational notes & diagnostic warnings

---

## Frontend (PyQt6 Tab Layout)

1. **Tab 1: Upload** – Text paste (tab-separated) and Excel/CSV upload with validation preview.
2. **Tab 2: Credentials** – EJD portal credentials (User ID, Password) + Walmart Marketplace credentials (Client ID, Client Secret) + Claude API key with encryption and connection test buttons.
3. **Tab 3: Batch QC** – Progress bar, rate counter, ETA, Pause / Resume / Stop controls, live color-coded event stream.
4. **Tab 4: Output** – Filterable, sortable, paginated results grid with expandable side-by-side comparison details and export buttons (.xlsx / .csv).
5. **Tab 5: Sandbox** – Single SKU debugger for live step-by-step inspection of EJD JSON view model, Walmart API response, image comparison, and QC logic.
6. **Tab 6: Logs** – Color-coded persistent log viewer with keyword search, component filters, auto-scroll, and log file export.
7. **Tab 7: Settings** – Browser headless/headed mode toggle, stealth parameters, margin and similarity thresholds, AI cost tracking.
8. **Tab 8: Persistent Status Bar** – Real-time status indicators for EJD session (🟢/🔴), Walmart API (🟢/🟡), and active batch metrics.

---

## Error Handling & Resiliency Matrix

| Error Condition | EJD Scraper Layer | Walmart API Layer | QC Engine Layer | Action Taken |
| :--- | :--- | :--- | :--- | :--- |
| **SKU Not Found** | EJD returns 404 or empty model | — | — | Mark FAIL, Note: "EJD SKU Not Found", Continue |
| **Walmart Item Not Found** | — | Walmart API 404 / empty | — | Mark MANUAL_REVIEW, Note: "Item ID not found on Walmart", Continue |
| **Session Expired / Logged Out** | Redirected to `my.policy` or timeout splash | — | — | Trigger automatic session reset & re-login; retry SKU once |
| **Rate Limit / 429** | — | Walmart API returns 429 | — | Exponential backoff (wait 15s–30s with jitter); resume |
| **Image Download Failure** | Image URL returns 404/500 | Image URL fails | Skip hash comparison | Set Image Score to `N/A`, Log warning, continue |
| **Claude API Error** | — | — | AI call fails | Log error, mark verdict `MANUAL_REVIEW`, continue |

---

## Deployment & Security

- **Encryption:** Credentials saved locally using symmetric encryption (Fernet / OS Keyring).
- **Packaging:** Standalone Windows executable (.exe) built via PyInstaller.
- **Portability:** File-based data storage (`~/.walmart_emry_qc/`) with zero external database dependencies.