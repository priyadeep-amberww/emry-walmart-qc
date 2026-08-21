# Master Specification & Research Prompt for Claude Opus: Walmart × Emery Jensen Distribution (EJD) Automated QC Desktop Tool

---

## Instructions for Claude Opus
You are acting as a **Principal Software Architect, Lead Reverse-Engineer, and Desktop Automation Specialist**.
You are tasked with conducting an exhaustive, end-to-end research and architectural design for a production-grade **Desktop Quality Control (QC) Automation Tool** built with **Python, PyQt6, Playwright (Stealth), and Walmart Marketplace APIs**.

This tool cross-verifies vendor product catalog data from **Emery Jensen Distribution (EJD)** against live product listings on **Walmart Marketplace** to detect discrepancies in titles, model numbers, pack sizes, UPCs/GTINs, pricing, and images prior to listing and fulfillment.

Read the exhaustive architectural specifications, reverse-engineered portal dynamics, authentication flows, and requirements below, then deliver a complete, battle-tested engineering blueprint.

---

## 1. Project Background & Objective

### 1.1 Context
Previously, an internal QC tool was designed for *IMC Parts Authority vs. Amazon*. This project is a complete evolution and overhaul tailored to:
1. **Target Vendor:** Emery Jensen Distribution (EJD / Emery-Waterhouse / Ace Hardware Wholesale Portal: `https://ejdportal.com/`).
2. **Target Marketplace:** Walmart Marketplace (via Walmart Developer APIs & Catalog / Item Feeds).
3. **Primary Objective:** Build a resilient, high-performance desktop application that ingests SKU/Item ID lists, automates headless/stealth authentication and session management on the EJD portal (handling F5 BIG-IP APM and ASP.NET WebForms store selection), retrieves Walmart listing metadata, performs deterministic and AI-assisted QC matching, and outputs comprehensive discrepancy reports.

---

## 2. Reverse-Engineered Architecture of Emery Jensen Portal (`ejdportal.com`)

Based on thorough static analysis of production HTML dumps, DevTools network captures, and UI state dumps from `INTERNAL-DEV-FILES`, here are the exact mechanics of the EJD portal:

### 2.1 Infrastructure & Security Stack
- **Access Gateway:** **F5 BIG-IP Access Policy Manager (APM)** handling authentication at `https://ejdportal.com/my.policy`.
- **Backend Application:** Microsoft ASP.NET WebForms (`AppHost.aspx?p=Home`) with AJAX `ScriptResource.axd` / `WebResource.axd` and **Telerik RadGrid** components.
- **Frontend / Client Libraries:** jQuery, Kendo UI (`/WhItemDetail/bundles/kendo`), Bootstrap, FontAwesome Pro.
- **Client-Side Telemetry & Trackers:**
  - **Datadog RUM:** `https://www.datadoghq-browser-agent.com/us3/v5/datadog-rum.js` (tracks session replay, user interactions, user ID, active store number).
  - **GroupBy Cloud:** `https://cdn.groupbycloud.com/gb-tracker-client-5.1.2.min.js` (product view beacon and search tracking).

---

### 2.2 EJD Authentication & F5 BIG-IP APM Session Lifecycle

#### The Login Page Structure (`https://ejdportal.com/my.policy`)
- Form element: `<form id="auth_form" name="e1" method="post" action="" onsubmit="javascript: return masterSubmit(this);" autocomplete="off">`
- Credentials Inputs:
  - **User ID Field:** `<input type="text" name="username" class="credentials_input_text" value="" id="input_1" autocomplete="off" autocapitalize="off" />` (Label: `label_input_1` = "User ID")
  - **Password Field:** `<input type="password" name="password" class="credentials_input_password" value="" id="input_2" autocomplete="off" autocapitalize="off" />` (Label: `label_input_2` = "Password")
  - **Hidden Input:** `<input type="hidden" name="vhost" value="standard">`
  - **Submit Button:** `<input type="submit" class="credentials_input_submit" value="Login">` (located in `<tr id="submit_row">`)

#### Session Expiration / Logout / "Stale Session" Loop Handling
F5 APM enforces strict inactivity timeouts and displays intermediary session expiration or successful logout screens:
1. **Client-Side Timeout Splash Screen (`APMSessionTimeout`):**
   ```html
   <h3>Session Expired/Timeout</h3>
   Due to user inactivity, your session expired. Click the following link to start a new session.
   <table id="IHoptions">
     <tr><td><a href="[SESSION_RESTART_URL]">Start a new session</a></td></tr>
   </table>
   ```
2. **Server-Side Logged Off Screen:**
   Displays `homepage_emery_jensen_logo.png` with a prompt indicating you have logged out, containing a link or button to log back in (e.g. `<a href="/">click here</a>` or `Start a new session`).
3. **Session Recovery State Machine:**
   The automation must detect when navigation lands on a session-expired / logged-off page rather than `#auth_form`:
   - If `[SESSION_RESTART_URL]`, `Start a new session`, or `click here` is present: click the link or navigate directly to `https://ejdportal.com/` to reset the F5 session cookies (`MRHSession`, `LastMRH_Session`, `F5_ST`).
   - Wait for `#auth_form` and `#input_1` to become visible.
   - Input credentials with human-like keystroke delays (50–120ms).
   - Submit the form and wait for navigation to `AppHost.aspx`.

---

### 2.3 Post-Login Store Selection (`storeselector-html.html` & `STORESELECTOR-IMAGE.png`)

Upon successful login, EJD routes the session to `https://ejdportal.com/AppHost.aspx?p=Home`. Because the account possesses multi-store privileges, an **Active Store Selection Modal** (`#storeSelectPopup`) opens.

#### Target Store Requirements:
- **Store Number:** `34533`
- **Store Name:** `Amber Worldwide LLC`
- **Address:** `18611 FM 529, Suite 100, Cypress, TX 77433-8701`
*(Note: There is also a secondary store `35084 - EZE Amber Worldwide LLC`, but the system MUST strictly select `34533 - Amber Worldwide LLC`).*

#### Store Selector DOM Structure & Interaction Mechanics:
- **Modal Container:** `<div id="storeSelectPopup" class="modalWindow">`
- **Search Controls:**
  - Column dropdown: `<select id="awhStoreSelPopup_ddlSearchColumn"><option value="StoreName">Store Name</option><option value="StoreNo">Store Number</option></select>`
  - Search Input: `<input id="awhStoreSelPopup_tbxSearchGrid" class="searchGridTbx" />`
  - Search Icon / Clear: `img.gridHourGlass`, `#btnClearSearch`
- **Telerik RadGrid Table:**
  - Grid master table: `#ctl00_awhStoreSelPopup_telGridStoreSelection_ctl00`
  - Row 0 (Amber Worldwide LLC): `<tr class="rgRow" id="ctl00_awhStoreSelPopup_telGridStoreSelection_ctl00__0"><td>34533</td><td>Amber Worldwide LLC</td><td>18611 FM 529, Suite 100</td><td>Cypress</td><td>TX</td><td>77433-8701</td></tr>`
  - Hidden fields submitted: `#awhStoreSelPopup_hdnSelectedIndex` (value: `34533`), `#awhStoreSelPopup_hdnActiveStore`
  - Submit Trigger: `$('#awhStoreSelPopup_btnSelectStore').click()` or clicking the row directly in the Telerik grid.
- **Potential Warning Modal Handling:**
  - If store switching occurs, `#warningStoreSelectPopup` ("Active Store Warning") may pop up.
  - The automation must automatically check `#awhStoreSelPopup_chkWarningPopup` ("Do not show this message again") and click `#awhStoreSelPopup_btnOKWarning`.
- **Validation of Active Store:**
  - Verify that cookie `.AUTHTICKET` and `ActiveStoreNumber` == `"34533"`.
  - Verify header element `#header_lblActiveStore` contains `"Amber Worldwide LLC"`.

---

### 2.4 Product Data Extraction Mechanics (`Item Detail page.html` & `item-detail-viewstock-response.html`)

#### Direct Navigation Endpoint:
- **URL Pattern:** `https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo={STOCK_NUMBER}&IsFromSearch=1`
- **Example:** `https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo=6062475&IsFromSearch=1`

#### Critical Discovery: The Embedded JavaScript View Model
Instead of relying on fragile DOM scraping, EJD renders an entire, high-fidelity JSON data model directly in a client-side JavaScript variable:
```javascript
var _itemDetailViewModel = {
  "ItemDetail": {
    "ExpandedDescription": "Liquid IV Lemon-Lime Drink Mix 0.56 oz",
    "MaterialDescription": "DRINK MIX LEMON LIME 3PK",
    "ManufactureNumber": "LVM0301",
    "VendorName": "MIDWEST DISTRIBUTION INC",
    "VendorCode": "55882",
    "VendorCost": 4.62,
    "VendorCasePack": 6,
    "VendorOrderMultiple": 6,
    "VendorOrderMultipleCost": 27.72,
    "VendorOrderMultipleWeight": 0.840,
    "VendorUnitOfMeasure": "BX/3",
    "OrderMultipleCost": 36.84,
    "EachCost": 6.14,
    "OrderMultiple": 6,
    "OrderMultipleWeight": 0.840,
    "CasePack": 6,
    "StockIndicator": "In Stock",
    "Retail": "8.99",
    "StoreRetailAmount": 8.99,
    "LongDescription": "Brand Name: Liquid IV *Flavor: Lemon-Lime *Product Type: Drink Mix *Container Size: 0.56 oz *Packaging Type: Pouch *Number in Package: 3 pk *Product Form: Powder",
    "UpcList": ["850021474744"],
    "PrimaryUpc": "850021474744",
    "PrimaryImageURL": "https://images.ejdportal.com/60/62/6062475_A.eps_High.jpg",
    "ImageUrlList": [
      { "HigherResolutionImageURL": "https://images.ejdportal.com/60/62/6062475_A.eps_High.jpg", "IsPrimary": true },
      { "HigherResolutionImageURL": "https://images.ejdportal.com/60/62/6062475_A_V1.eps_High.jpg", "IsPrimary": false }
    ],
    "QuantityOnOrder": "0",
    "IsRscAvailable": true,
    "RscQuantity": 300,
    "UnitOfMeasure": "BX/3",
    "RetailUnit": 6.0,
    "EachWeight": 0.140,
    "EachWeightUnitOfMeasure": "LB",
    "RomanceText": "Hydration Multiplier is a great-tasting, non-GMO electrolyte drink mix...",
    "FillRscNameWithState": "Dallas, TX",
    "ProductFeatures": [
      { "FeatureText": "Hydrates faster than water alone" },
      { "FeatureText": "5 essential vitamins B3, B5, B6, B12 and vitamin C" },
      { "FeatureText": "Non-GMO and no artificial ingredients" }
    ],
    "Hierarchy": {
      "Department": "Home and Decor",
      "Cateogry": "Food and Beverage",
      "SubCategory": "Drink Mixes"
    }
  },
  "VendorInfo": {
    "VendorName": "MIDWEST DISTRIBUTION INC",
    "VendorNumber": "0000055882",
    "DropshipContact": "Faith Crane",
    "MinimumOrderRequirement": "$200.00"
  }
};
```

#### Extraction Strategy:
1. **Primary Method (Instant & Robust):** Execute `page.evaluate(() => window._itemDetailViewModel)` or extract the JSON block via regex `r"var\s+_itemDetailViewModel\s*=\s*(\{.*?\});"` from HTML.
2. **Fallback DOM Selectors:**
   - Title: `.longDescription`, `#divPrintExtendedDescription`
   - SKU: `#skunum`, `#divPrintSKU`
   - MFR / Model Number: `#spnMfgNr`, `#divPrintMFG`
   - Cost / Each Price: `.costBox .amount`, `.eachCostTd`, `#divPrintYourRetail`
   - Order Multiple / Pack: `.omBox .amount`, `OrderMultiple`
   - UPC: `.rscDetail table`, `#divPrintUPC`, `UpcList`
   - Image URLs: `#imgMain`, `https://images.ejdportal.com/{prefix}/{sub}/{stockNo}_A.eps_High.jpg`
   - RSC Inventory / Availability: `RSC QTY: 300`, `StockIndicator`

---

## 3. Walmart Marketplace Integration Architecture

### 3.1 Authentication & Credential Storage
- **Walmart Developer Portal API Credentials:**
  - `Client ID`
  - `Client Secret`
  - `Channel Type ID` (optional / partner header)
  - `Environment` (Production: `https://marketplace.walmartapis.com`)
- **OAuth Token Flow:**
  - Endpoint: `POST https://marketplace.walmartapis.com/v3/token`
  - Headers:
    - `Authorization`: Basic Auth (`base64(client_id:client_secret)`)
    - `WM_SVC.NAME`: `Walmart Marketplace`
    - `WM_QOS.CORRELATION_ID`: Unique UUID v4
    - `Accept`: `application/json`
    - `Content-Type`: `application/x-www-form-urlencoded`
  - Body: `grant_type=client_credentials`
  - Caching: Cache `access_token` with expiration countdown (tokens typically valid for 15 minutes / 900 seconds; refresh proactively at 800 seconds).

### 3.2 Walmart Item / Catalog Fetching Strategies
1. **Direct Item Lookup by Item ID / SKU / GTIN:**
   - `GET /v3/items/{itemId}` (or `GET /v3/items?sku={sku}`)
   - Headers: `WM_SEC.ACCESS_TOKEN`, `WM_CONSUMER.CHANNEL.TYPE`, `WM_SVC.NAME`, `WM_QOS.CORRELATION_ID`
2. **Walmart Search / Catalog Feed Lookup:**
   - Fallback extraction for Public Product Pages / Scraped Walmart Item Pages (if API rate limited or for unpublished competitor catalog verification).
3. **Walmart Data Extraction Fields:**
   - `product_name` / `title`
   - `brand`
   - `model_number` / `manufacturer_part_number`
   - `gtin` / `upc`
   - `multipack_quantity` / `pack_size` / `count_per_pack`
   - `price` (current listing price / buy box price)
   - `main_image_url` & `asset_images`
   - `product_description` & `short_description`
   - `lifecycle_status` / `published_status`

---

## 4. QC Matching & Comparison Engine (Deterministic + AI Verdict)

### 4.1 Field Comparison Rules
1. **Title Matching:**
   - Tokenize and normalize both titles (lower-casing, removing punctuation, standardizing units like "oz", "pk", "pack", "count").
   - Calculate Levenshtein similarity / token sort ratio (threshold default: ≥ 70%).
   - Verify presence of key model/flavor/size keywords.
2. **Model / MFR Number Match:**
   - Compare `ItemDetail.ManufactureNumber` vs Walmart `model_number` / `mpn`.
   - Normalize string (strip dashes, spaces, leading zeros).
   - Verdict: `YES` (exact match), `PARTIAL` (substring), `NO` (mismatch).
3. **Pack Size / Unit Count Match:**
   - EJD: Parse `VendorOrderMultiple`, `OrderMultiple`, `VendorUnitOfMeasure` (e.g., `"BX/3"` -> 3 pack; `RetailUnit` = 6).
   - Walmart: Parse `multipack_quantity`, `count_per_pack`, title unit indicators.
   - Verdict: `YES` if equal, `NO` if pack size differs (e.g. 1-pack vs 3-pack is an instant FAIL).
4. **UPC / GTIN Validation:**
   - Check if any UPC in EJD's `UpcList` / `PrimaryUpc` matches Walmart's `upc` or 14-digit `gtin` (with padded zeros).
   - Verdict: `YES` if found, `NO` if both have UPCs but differ, `N/A` if missing.
5. **Cost & Margin Analysis:**
   - Compare EJD `EachCost` & `OrderMultipleCost` against Walmart listing price.
   - Compute estimated Gross Margin: `((Walmart_Price - EJD_Cost) / Walmart_Price) * 100%`.
   - Flag if margin is negative or below configured target (e.g., < 15%).
6. **Image Perceptual Hashing (dHash / pHash / OpenCV):**
   - Download primary image from `https://images.ejdportal.com/...` and Walmart image URL.
   - Compute difference hash (dHash) / perceptual hash (pHash).
   - Distance score converted to 0–100% similarity score.
   - Verdict: `PASS` (≥ 70%), `UNCERTAIN` (50–70%), `FAIL` (< 50%).

### 4.2 Automated Verdict Resolution
- **AUTO-PASS:** Model match == YES, Pack size match == YES, (UPC match == YES or N/A), Margin ≥ target, Image score ≥ 70%.
- **AUTO-FAIL:** Model match == NO, Pack size ratio ≠ 1, or Gross Margin negative.
- **MANUAL-REVIEW / AI-VERDICT:** Ambiguous title matching, UPC conflicting, or image similarity between 50–70%.
- **AI-Assisted Match (Claude 3.5 Haiku / Claude 3.7 Sonnet batch call):**
  - Sends high-uncertainty rows in a single batch prompt to determine `"Same Product"` vs `"Different Product"`.

---

## 5. Desktop Application Architecture (PyQt6)

The tool must be structured with a responsive, multi-threaded **PyQt6** GUI containing 8 core tabs:

1. **Tab 1: Upload (Input Management)**
   - Modes: Tab-delimited text paste OR Excel/CSV file drop.
   - Columns: `Reference_ID`, `Vendor_SKU` (EJD Stock #), `Walmart_ID_or_SKU`.
   - Data validation with real-time error highlight (e.g., invalid SKU lengths, duplicates).
2. **Tab 2: Credentials (Secure Keyring & Auth Tester)**
   - **EJD Portal Credentials:** User ID, Password.
   - **Walmart Marketplace Credentials:** Client ID, Client Secret, Environment dropdown.
   - **Claude API Key:** (Optional for AI match resolution).
   - **Action Buttons:** "Save & Encrypt" (Fernet / OS Keyring), "Test EJD Login" (headless Playwright test with live progress dialog), "Test Walmart API" (token generation test).
3. **Tab 3: Batch QC (Execution Control)**
   - Process chunking (batches of 50–100 SKUs with persistent session reuse).
   - Progress bar, SKU rate counter, ETA timer, Pause / Resume / Stop controls.
   - Live color-coded event stream (`[PASS]`, `[FAIL]`, `[REVIEW]`).
4. **Tab 4: Output (Interactive QC Data Grid)**
   - Searchable, sortable, paginated table with verdict filters (Pass, Fail, Manual Review).
   - Row expansion detailing full side-by-side comparison, images, and JSON payloads.
   - Export: Filtered or Full Excel (.xlsx) / CSV generation.
5. **Tab 5: Sandbox (Single SKU Live Debugger)**
   - Input single EJD SKU + Walmart Item ID.
   - Step-by-step execution viewer showing:
     - EJD raw `_itemDetailViewModel` JSON
     - Walmart API raw response
     - Field-by-field QC diff breakdown
     - Image side-by-side preview with hash scores
     - Live execution log.
6. **Tab 6: Logs (System Log Stream)**
   - Color-coded levels (INFO, WARNING, ERROR, DEBUG).
   - Search & component filter (`VENDOR_AUTH`, `EJD_SCRAPER`, `WALMART_API`, `QC_ENGINE`).
   - Auto-scroll, copy, clear, and export to log file.
7. **Tab 7: Settings (Configuration & AI Cost Tracking)**
   - Browser behavior: Headless toggle (headed mode for debugging), stealth level, timeouts.
   - QC tolerances: Price variance %, margin threshold %, image similarity threshold %.
   - AI usage tracking: Input/output tokens used, cumulative cost calculation.
8. **Tab 8: Persistent Top Info Bar (Status Bar)**
   - Session status indicators: EJD Session (🟢 Active / 🔴 Disconnected), Walmart API (🟢 Authorized / 🟡 Throttled), Active Batch Status.

---

## 6. What Claude Opus Must Deliver in its Research Blueprint

Claude Opus, produce an **exhaustive, production-ready technical design document and implementation roadmap**. Your response must cover:

### 1. EJD F5 APM & Big-IP Session Resilience Deep Dive
- Exact Playwright stealth configuration and browser fingerprint obfuscation to avoid bot detection and F5 APM security blocks.
- Complete state machine for handling:
  - Fresh login.
  - Session timeout / "Due to user inactivity, your session expired" splash screen recovery.
  - Post-login store selector handling (`34533 - Amber Worldwide LLC`).
  - Active store warning dialog dismissal.
  - Cookie serialization / deserialization across batch runs.
- Production-ready Python/Playwright implementation code for the `EJDSessionManager` class.

### 2. EJD Product Scraper Implementation (`EJDScraper`)
- Code to navigate to `https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo={SKU}&IsFromSearch=1`.
- Clean extraction of `window._itemDetailViewModel` via `page.evaluate()` with robust fallback regex parsing and DOM fallback.
- Data sanitation and type conversion into a strongly-typed Pydantic model `EJDSkuData`.

### 3. Walmart Marketplace API Integration (`WalmartClient`)
- Production-ready Python class handling OAuth 2.0 token acquisition, token refresh before 15-minute expiry, and correlation ID generation.
- Item API request dispatching and parsing into a unified Pydantic model `WalmartItemData`.
- Resilient rate-limit handling with exponential backoff and jitter.

### 4. QC Engine & Comparison Logic (`QCEngine`)
- Algorithms for title normalization, MFR/Model comparison, pack size reconciliation, and UPC cross-checking.
- OpenCV / Pillow perceptual image hashing implementation for side-by-side product image comparison.
- Margin calculations and automated verdict assignment (`PASS`, `FAIL`, `MANUAL_REVIEW`).
- Optional Claude Haiku / Sonnet batch evaluation prompt & pipeline for uncertain matches.

### 5. Multi-Threaded PyQt6 Application Architecture
- `QThread` and `QObject` worker architecture ensuring the UI never freezes during Playwright scraping or Walmart API batch calls.
- Signal/slot communication pattern between scraping workers, QC engine, and UI tables.
- Checkpointing mechanism allowing batches to pause, stop, and resume seamlessly after crashes or internet drops.

### 6. Project Structure & Dependency Spec
- Complete file tree layout for the application (`src/core/`, `src/gui/`, `src/models/`, `src/utils/`, etc.).
- Exact `requirements.txt` listing all necessary packages (PyQt6, Playwright, playwright-stealth, pydantic, openpyxl, pillow, opencv-python, cryptography, requests, etc.).

Provide clean, modular, and extensively documented Python code for all core modules.
