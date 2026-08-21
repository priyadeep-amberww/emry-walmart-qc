# Walmart × Emery Jensen Distribution (EJD) — Automated QC Desktop Tool

## Implementation Plan

> [!IMPORTANT]
> This is the complete, production-ready engineering blueprint for the **EJD × Walmart QC Automation Tool**. It covers every layer: F5 BIG-IP APM session management, stealth browser automation, Walmart Marketplace API integration, deterministic + AI QC comparison engine, multi-threaded PyQt6 desktop GUI, and deployment packaging. **Please review carefully before approving.**

---

## 1. Background & Objective

### Problem Statement
The business needs to **cross-verify vendor product catalog data** from **Emery Jensen Distribution (EJD)** against live **Walmart Marketplace** listings before listing and fulfillment. Currently, this QC process is manual — opening the EJD portal in a browser, looking up each SKU, then comparing against Walmart data field-by-field.

### Solution
A **standalone Windows desktop application** (Python + PyQt6) that:
1. Authenticates into the EJD portal via stealth Playwright automation
2. Extracts product data from EJD's embedded JavaScript view model (`_itemDetailViewModel`)
3. Fetches corresponding Walmart product data via the Walmart Marketplace API (OAuth 2.0)
4. Performs deterministic field-by-field QC comparison (title, model, pack size, UPC, margin, images)
5. Optionally uses Claude AI for ambiguous match resolution
6. Exports structured Excel/CSV reports with pass/fail/manual-review verdicts

### Key Constants
| Parameter | Value |
|:---|:---|
| **Vendor Portal** | `https://ejdportal.com/my.policy` (F5 BIG-IP APM Gateway) |
| **Target Store** | Store #34533 — **Amber Worldwide LLC**, Cypress, TX |
| **Secondary Store (DO NOT USE)** | Store #35084 — EZE Amber Worldwide LLC |
| **Walmart API Base** | `https://marketplace.walmartapis.com` |
| **Session Timeout** | 180 minutes (server-side), warning at 175 min |
| **Item Detail URL Pattern** | `https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo={SKU}&IsFromSearch=1` |

---

## 2. User Review Required

> [!WARNING]
> **Walmart API Credentials:** This plan assumes you have an active Walmart Marketplace Seller/Partner account with API access (Client ID + Client Secret). If you only have the consumer-facing Walmart.com and not the Marketplace API, the Walmart data layer will need to use web scraping instead. Please confirm.

> [!IMPORTANT]
> **Anti-Bot Risk Assessment:** The EJD portal runs F5 BIG-IP APM with Datadog RUM telemetry. While our stealth measures are thorough, aggressive scraping (>100 SKUs/minute) could trigger rate limiting. The plan implements conservative throttling (2–5 second delays between SKU fetches). Do you want tighter or looser throttling?

> [!CAUTION]
> **Store Selection:** The account has 2 stores (34533 & 35084). This tool will ALWAYS auto-select Store 34533 (Amber Worldwide LLC). If you ever need to switch to 35084, that would require a settings change. Confirm this is correct.

---

## 3. Open Questions

1. **Walmart Item Lookup Key:** When the user provides `Walmart_ID_or_SKU` in the input — is this the Walmart *Item ID*, the seller's *SKU*, or a *UPC/GTIN*? The API endpoint differs:
   - `GET /v3/items/{id}` for Walmart-assigned Item ID
   - `GET /v3/items?sku={sku}` for seller SKU
   - `GET /v3/items/{gtin}?productIdType=GTIN` for GTIN lookup

2. **EJD Credentials Source:** Should the app support multiple EJD accounts, or is it always the same single account? This affects whether we need per-user credential profiles.

3. **Claude API Integration:** The AI verdict feature is marked as optional. Should we build it in Phase 1 or defer to Phase 2?

4. **Proxy Support:** Do you want the tool to support optional HTTP/SOCKS5 proxy configuration for the Playwright browser, or will it always run from a fixed office IP?

---

## 4. Architecture Overview

### 4.1 High-Level Data Flow

```mermaid
flowchart TB
    subgraph USER["👤 User"]
        INPUT["Upload SKU List<br/>(CSV/Excel/Paste)"]
    end

    subgraph GUI["🖥️ PyQt6 Desktop App"]
        UPLOAD["Tab 1: Upload & Validate"]
        CREDS["Tab 2: Credentials"]
        BATCH["Tab 3: Batch QC Control"]
        OUTPUT["Tab 4: Results Grid"]
        SANDBOX["Tab 5: Single SKU Debugger"]
        LOGS["Tab 6: Log Viewer"]
        SETTINGS["Tab 7: Settings"]
        STATUS["Status Bar"]
    end

    subgraph CORE["⚙️ Core Engine (QThread Workers)"]
        EJD_MGR["EJDSessionManager<br/>F5 APM Auth + Store Select"]
        EJD_SCRAPER["EJDScraper<br/>_itemDetailViewModel Extraction"]
        WMT_CLIENT["WalmartClient<br/>OAuth + Items API"]
        QC_ENGINE["QCEngine<br/>Comparison + Verdicts"]
        AI_ENGINE["AIVerdictEngine<br/>Claude Haiku/Sonnet"]
    end

    subgraph EXTERNAL["🌐 External Systems"]
        EJD_PORTAL["EJD Portal<br/>ejdportal.com"]
        WMT_API["Walmart API<br/>marketplace.walmartapis.com"]
        CLAUDE_API["Claude API<br/>api.anthropic.com"]
    end

    INPUT --> UPLOAD
    UPLOAD --> BATCH
    CREDS --> EJD_MGR
    CREDS --> WMT_CLIENT
    BATCH --> EJD_SCRAPER
    BATCH --> WMT_CLIENT
    EJD_MGR --> EJD_SCRAPER
    EJD_SCRAPER --> EJD_PORTAL
    WMT_CLIENT --> WMT_API
    EJD_SCRAPER --> QC_ENGINE
    WMT_CLIENT --> QC_ENGINE
    QC_ENGINE --> AI_ENGINE
    AI_ENGINE --> CLAUDE_API
    QC_ENGINE --> OUTPUT
    OUTPUT --> LOGS
```

### 4.2 Threading Architecture

```mermaid
flowchart LR
    subgraph MAIN_THREAD["Main Thread (Qt Event Loop)"]
        MW["MainWindow"]
        TAB1["UploadTab"]
        TAB2["CredentialsTab"]
        TAB3["BatchTab"]
        TAB4["OutputTab"]
    end

    subgraph WORKER_THREAD_1["QThread #1: Browser Worker"]
        PW["Playwright sync_api"]
        SM["EJDSessionManager"]
        SC["EJDScraper"]
    end

    subgraph WORKER_THREAD_2["QThread #2: API Worker"]
        WC["WalmartClient"]
        TK["Token Manager"]
    end

    subgraph WORKER_THREAD_3["QThread #3: QC Worker"]
        QE["QCEngine"]
        IH["ImageHasher"]
        AI["AIVerdictEngine"]
    end

    MW -->|"start_batch signal"| PW
    MW -->|"start_batch signal"| WC
    PW -->|"sku_data_ready signal"| QE
    WC -->|"walmart_data_ready signal"| QE
    QE -->|"qc_result signal"| MW
    SC -->|"progress signal"| TAB3
    QE -->|"verdict signal"| TAB4
```

> [!NOTE]
> **Critical Rule:** Playwright is NOT thread-safe. The browser instance, context, and all page objects MUST be created and used exclusively within QThread #1. No sharing across threads. Data is passed between threads via Qt signals carrying serialized Pydantic model dicts.

---

## 5. Proposed Changes

### 5.1 Project File Structure

```
WALMART-EMRY-QC/
├── src/
│   ├── __init__.py
│   ├── main.py                          # Application entry point
│   │
│   ├── core/                            # Business logic layer
│   │   ├── __init__.py
│   │   ├── ejd_session_manager.py       # F5 APM auth + session lifecycle
│   │   ├── ejd_scraper.py               # SKU data extraction via _itemDetailViewModel
│   │   ├── walmart_client.py            # OAuth 2.0 + Items API
│   │   ├── qc_engine.py                 # Comparison logic + verdicts
│   │   ├── ai_verdict.py                # Claude API batch evaluation
│   │   └── image_hasher.py              # Perceptual hash comparison (dHash/pHash)
│   │
│   ├── models/                          # Pydantic data models
│   │   ├── __init__.py
│   │   ├── ejd_models.py               # EJDSkuData, EJDItemDetail, VendorInfo
│   │   ├── walmart_models.py           # WalmartItemData
│   │   ├── qc_models.py                # QCResult, QCVerdict, FieldComparison
│   │   └── config_models.py            # AppConfig, EJDCredentials, WalmartCredentials
│   │
│   ├── gui/                             # PyQt6 UI layer
│   │   ├── __init__.py
│   │   ├── main_window.py              # QMainWindow with tab bar + status bar
│   │   ├── tabs/
│   │   │   ├── __init__.py
│   │   │   ├── upload_tab.py           # Tab 1: Input management
│   │   │   ├── credentials_tab.py      # Tab 2: Credential storage & testing
│   │   │   ├── batch_tab.py            # Tab 3: Batch execution control
│   │   │   ├── output_tab.py           # Tab 4: Results grid + export
│   │   │   ├── sandbox_tab.py          # Tab 5: Single SKU debugger
│   │   │   ├── logs_tab.py             # Tab 6: Log viewer
│   │   │   └── settings_tab.py         # Tab 7: Configuration
│   │   ├── widgets/
│   │   │   ├── __init__.py
│   │   │   ├── status_bar.py           # Persistent status indicators
│   │   │   ├── progress_widget.py      # Batch progress bar + ETA
│   │   │   └── image_compare.py        # Side-by-side image viewer
│   │   └── styles/
│   │       ├── dark_theme.qss
│   │       └── light_theme.qss
│   │
│   ├── workers/                         # QThread worker classes
│   │   ├── __init__.py
│   │   ├── browser_worker.py           # Playwright thread (EJD login + scrape)
│   │   ├── api_worker.py               # Walmart API thread
│   │   ├── qc_worker.py                # QC comparison thread
│   │   └── batch_orchestrator.py       # Coordinates all workers for batch runs
│   │
│   └── utils/                           # Shared utilities
│       ├── __init__.py
│       ├── credential_vault.py         # Fernet encryption / OS Keyring
│       ├── export.py                   # Excel/CSV generation (openpyxl)
│       ├── logger.py                   # Centralized logging with rotation
│       ├── text_normalize.py           # Title tokenization, unit standardization
│       └── constants.py                # URLs, selectors, timeouts, thresholds
│
├── tests/                               # Unit & integration tests
│   ├── test_ejd_session.py
│   ├── test_ejd_scraper.py
│   ├── test_walmart_client.py
│   ├── test_qc_engine.py
│   └── test_text_normalize.py
│
├── requirements.txt
├── pyproject.toml
├── README.md
├── prompt-v1.md                         # Specification document
├── OPUS_RESEARCH_PROMPT_WALMART_EMRY_QC.md
└── INTERNAL-DEV-FILES/                  # Reference HTML dumps (not shipped)
```

---

### Component 1: EJD Portal Session Management

#### [NEW] [`constants.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/utils/constants.py)

Central configuration file containing all EJD portal selectors, URLs, and timing constants. Derived directly from the reverse-engineered HTML files:

```python
# ── EJD Portal URLs ──
EJD_BASE_URL = "https://ejdportal.com"
EJD_LOGIN_URL = "https://ejdportal.com/my.policy"
EJD_HOME_URL_PATTERN = "AppHost.aspx"
EJD_ITEM_DETAIL_URL = "https://ejdportal.com/WhItemDetail/ItemDetail/View?StockNo={sku}&IsFromSearch=1"

# ── Login Form Selectors (from ejdportalcom-loginpage.html) ──
SEL_AUTH_FORM = "#auth_form"
SEL_USERNAME_INPUT = "#input_1"           # name="username"
SEL_PASSWORD_INPUT = "#input_2"           # name="password"
SEL_SUBMIT_BUTTON = "tr#submit_row input[type='submit']"
SEL_VHOST_HIDDEN = "input[name='vhost']"

# ── Session Expiration Detection ──
SESSION_EXPIRED_TEXTS = [
    "Session Expired/Timeout",
    "your session expired",
    "Start a new session",
    "logged off successfully",
    "Logged Off",
]
SEL_SESSION_RESTART_LINK = "a:has-text('Start a new session'), a:has-text('click here')"
SEL_EMERY_LOGO = "img[src*='homepage_emery_jensen_logo']"

# ── Store Selector Selectors (from storeselector-html.html) ──
SEL_STORE_POPUP = "#storeSelectPopup"
SEL_STORE_SEARCH_COLUMN = "#awhStoreSelPopup_ddlSearchColumn"
SEL_STORE_SEARCH_INPUT = "#awhStoreSelPopup_tbxSearchGrid"
SEL_STORE_GRID = "#ctl00_awhStoreSelPopup_telGridStoreSelection_ctl00"
SEL_STORE_ROW_34533 = "#ctl00_awhStoreSelPopup_telGridStoreSelection_ctl00__0"
SEL_STORE_SELECT_BTN = "#awhStoreSelPopup_btnSelectStore"
SEL_STORE_HDN_INDEX = "#awhStoreSelPopup_hdnSelectedIndex"
SEL_STORE_HDN_ACTIVE = "#awhStoreSelPopup_hdnActiveStore"
SEL_ACTIVE_STORE_LABEL = "#header_lblActiveStore"

# ── Warning Popup Selectors ──
SEL_WARNING_POPUP = "#warningStoreSelectPopup"
SEL_WARNING_CHECKBOX = "#awhStoreSelPopup_chkWarningPopup"
SEL_WARNING_OK_BTN = "#awhStoreSelPopup_btnOKWarning"

# ── Timing Constants ──
TARGET_STORE_NUMBER = "34533"
TARGET_STORE_NAME = "Amber Worldwide LLC"
SESSION_TIMEOUT_MINUTES = 180
TYPING_DELAY_MIN_MS = 50
TYPING_DELAY_MAX_MS = 120
INTER_SKU_DELAY_MIN_S = 2.0
INTER_SKU_DELAY_MAX_S = 5.0
PAGE_LOAD_TIMEOUT_MS = 30000
```

---

#### [NEW] [`ejd_session_manager.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/core/ejd_session_manager.py)

**The most critical module.** Manages the complete F5 BIG-IP APM authentication lifecycle as a finite state machine.

**State Machine Design:**

```mermaid
stateDiagram-v2
    [*] --> DISCONNECTED
    DISCONNECTED --> NAVIGATING_TO_LOGIN: launch_browser()
    NAVIGATING_TO_LOGIN --> CHECKING_PAGE_STATE: page loaded
    CHECKING_PAGE_STATE --> LOGIN_FORM_VISIBLE: #auth_form detected
    CHECKING_PAGE_STATE --> SESSION_EXPIRED_SCREEN: expired text detected
    CHECKING_PAGE_STATE --> LOGGED_OFF_SCREEN: logo + restart link detected
    CHECKING_PAGE_STATE --> ALREADY_AUTHENTICATED: AppHost.aspx detected
    
    SESSION_EXPIRED_SCREEN --> NAVIGATING_TO_LOGIN: click restart link
    LOGGED_OFF_SCREEN --> NAVIGATING_TO_LOGIN: click "log back in" / navigate to /
    
    LOGIN_FORM_VISIBLE --> SUBMITTING_CREDENTIALS: fill + submit
    SUBMITTING_CREDENTIALS --> POST_LOGIN_CHECK: navigation complete
    
    POST_LOGIN_CHECK --> STORE_SELECTOR_OPEN: #storeSelectPopup visible
    POST_LOGIN_CHECK --> AUTHENTICATED: store already selected
    
    STORE_SELECTOR_OPEN --> SELECTING_STORE: click row 34533
    SELECTING_STORE --> WARNING_POPUP_OPEN: #warningStoreSelectPopup visible
    SELECTING_STORE --> AUTHENTICATED: store selected OK
    
    WARNING_POPUP_OPEN --> AUTHENTICATED: check + click OK
    
    ALREADY_AUTHENTICATED --> STORE_SELECTOR_OPEN: popup visible
    ALREADY_AUTHENTICATED --> AUTHENTICATED: store active
    
    AUTHENTICATED --> SESSION_EXPIRED_SCREEN: timeout detected mid-batch
    AUTHENTICATED --> DISCONNECTED: browser crash / close
```

**Key Implementation Details:**

1. **Page State Detection Function:** On every navigation, the manager calls `_detect_page_state()` which checks (in order):
   - Is `#auth_form` visible? → `LOGIN_FORM_VISIBLE`
   - Does body text contain any `SESSION_EXPIRED_TEXTS`? → `SESSION_EXPIRED_SCREEN`
   - Is the Emery Jensen logo visible + restart link present? → `LOGGED_OFF_SCREEN`
   - Is URL matching `AppHost.aspx`? → `ALREADY_AUTHENTICATED`

2. **Human-Like Typing:** Uses `page.type(selector, char, delay=random.randint(50, 120))` per character to avoid bot detection fingerprinting.

3. **Store Selection Logic (from storeselector-html.html lines 3428-3469):**
   ```python
   async def _select_store(self):
       # Wait for store popup
       await page.wait_for_selector(SEL_STORE_POPUP, state="visible", timeout=10000)
       # Click first row (Store 34533)
       await page.click(SEL_STORE_ROW_34533)
       # Set hidden field value
       await page.evaluate(f"document.querySelector('{SEL_STORE_HDN_INDEX}').value = '{TARGET_STORE_NUMBER}'")
       # Trigger selection
       await page.click(SEL_STORE_SELECT_BTN)
       # Handle warning popup if it appears
       try:
           await page.wait_for_selector(SEL_WARNING_POPUP, state="visible", timeout=3000)
           await page.check(SEL_WARNING_CHECKBOX)
           await page.click(SEL_WARNING_OK_BTN)
       except TimeoutError:
           pass  # No warning — good
       # Validate active store
       label = await page.text_content(SEL_ACTIVE_STORE_LABEL)
       assert TARGET_STORE_NAME in label
   ```

4. **Session Health Monitor:** Before each SKU fetch, calls `ensure_session()` which:
   - Checks if the current URL is still on `ejdportal.com`
   - Checks if `_last_activity_time` + `SESSION_TIMEOUT_MINUTES` is still valid
   - If not, triggers a full re-login cycle

5. **Cookie Serialization:** After successful login + store selection, saves cookies to `~/.walmart_emry_qc/ejd_cookies.json` for potential session reuse across app restarts.

---

#### [NEW] [`ejd_scraper.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/core/ejd_scraper.py)

**Zero-DOM-scraping data extraction** using the embedded `_itemDetailViewModel` JavaScript variable.

**Primary Extraction (from Item Detail page.html, line 822):**
```python
async def fetch_sku(self, sku: str) -> EJDSkuData:
    url = EJD_ITEM_DETAIL_URL.format(sku=sku)
    await self.page.goto(url, wait_until="domcontentloaded", timeout=PAGE_LOAD_TIMEOUT_MS)
    
    # Primary: Extract full JSON from window._itemDetailViewModel
    raw_data = await self.page.evaluate("() => window._itemDetailViewModel")
    
    if raw_data is None:
        # Fallback: regex extraction from HTML source
        html = await self.page.content()
        match = re.search(r'var\s+_itemDetailViewModel\s*=\s*({.*?});', html, re.DOTALL)
        if match:
            raw_data = json.loads(match.group(1))
        else:
            raise EJDSkuNotFoundError(f"SKU {sku}: _itemDetailViewModel not found")
    
    return EJDSkuData.from_view_model(raw_data)
```

**Data Fields Extracted (from reverse-engineered JSON):**

| EJD JSON Path | Mapped Field | Example Value |
|:---|:---|:---|
| `ItemDetail.ExpandedDescription` | `title` | "Liquid IV Lemon-Lime Drink Mix 0.56 oz" |
| `ItemDetail.MaterialDescription` | `material_desc` | "DRINK MIX LEMON LIME 3PK" |
| `ItemDetail.ManufactureNumber` | `model_number` | "LVM0301" |
| `ItemDetail.VendorName` | `vendor_name` | "MIDWEST DISTRIBUTION INC" |
| `ItemDetail.VendorCode` | `vendor_code` | "55882" |
| `ItemDetail.EachCost` | `each_cost` | 6.14 |
| `ItemDetail.OrderMultipleCost` | `case_cost` | 36.84 |
| `ItemDetail.OrderMultiple` | `order_multiple` | 6 |
| `ItemDetail.UnitOfMeasure` | `unit_of_measure` | "BX/3" |
| `ItemDetail.CasePack` | `case_pack` | 6 |
| `ItemDetail.PrimaryUpc` | `primary_upc` | "850021474744" |
| `ItemDetail.UpcList` | `upc_list` | ["850021474744"] |
| `ItemDetail.PrimaryImageURL` | `primary_image_url` | `https://images.ejdportal.com/60/62/6062475_A.eps_High.jpg` |
| `ItemDetail.ImageUrlList` | `image_urls` | Array of {URL, IsPrimary} |
| `ItemDetail.Retail` | `retail_price` | "8.99" |
| `ItemDetail.StoreRetailAmount` | `store_retail` | 8.99 |
| `ItemDetail.StockIndicator` | `stock_status` | "In Stock" |
| `ItemDetail.RscQuantity` | `rsc_quantity` | 300 |
| `ItemDetail.EachWeight` | `each_weight` | 0.140 |
| `ItemDetail.RomanceText` | `romance_text` | "Hydration Multiplier is a great-tasting..." |
| `ItemDetail.ProductFeatures` | `features` | Array of feature texts |
| `ItemDetail.Hierarchy.Department` | `department` | "Home and Decor" |
| `ItemDetail.Hierarchy.Cateogry` | `category` | "Food and Beverage" (note: typo in source) |
| `ItemDetail.Hierarchy.SubCategory` | `subcategory` | "Drink Mixes" |
| `VendorInfo.MinimumOrderRequirement` | `min_order` | "$200.00" |

---

### Component 2: Walmart Marketplace API Integration

#### [NEW] [`walmart_client.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/core/walmart_client.py)

**OAuth 2.0 token management + Items API integration.**

**Token Lifecycle:**
```python
class WalmartClient:
    TOKEN_URL = "https://marketplace.walmartapis.com/v3/token"
    ITEMS_URL = "https://marketplace.walmartapis.com/v3/items"
    TOKEN_REFRESH_BUFFER_SECONDS = 120  # Refresh 2 min before expiry (15 min total)
    
    def __init__(self, client_id: str, client_secret: str):
        self._client_id = client_id
        self._client_secret = client_secret
        self._access_token = None
        self._token_expiry = 0  # Unix timestamp
    
    def _get_auth_header(self) -> str:
        """Base64 encode client_id:client_secret for Basic auth."""
        credentials = f"{self._client_id}:{self._client_secret}"
        return base64.b64encode(credentials.encode()).decode()
    
    def _ensure_token(self):
        """Acquire or refresh OAuth token if expired/about-to-expire."""
        if self._access_token and time.time() < (self._token_expiry - self.TOKEN_REFRESH_BUFFER_SECONDS):
            return  # Token still valid
        
        response = requests.post(
            self.TOKEN_URL,
            headers={
                "Authorization": f"Basic {self._get_auth_header()}",
                "Content-Type": "application/x-www-form-urlencoded",
                "Accept": "application/json",
                "WM_SVC.NAME": "Walmart Marketplace",
                "WM_QOS.CORRELATION_ID": str(uuid.uuid4()),
            },
            data="grant_type=client_credentials",
        )
        response.raise_for_status()
        data = response.json()
        self._access_token = data["access_token"]
        self._token_expiry = time.time() + data.get("expires_in", 900)
```

**Item Fetch with Retry + Backoff:**
```python
    def fetch_item(self, item_id: str, id_type: str = "ITEM_ID") -> WalmartItemData:
        """Fetch item from Walmart API with exponential backoff on 429s."""
        self._ensure_token()
        
        for attempt in range(3):
            response = requests.get(
                f"{self.ITEMS_URL}/{item_id}" if id_type == "ITEM_ID" 
                    else f"{self.ITEMS_URL}?sku={item_id}",
                headers={
                    "WM_SEC.ACCESS_TOKEN": self._access_token,
                    "WM_SVC.NAME": "Walmart Marketplace",
                    "WM_QOS.CORRELATION_ID": str(uuid.uuid4()),
                    "Accept": "application/json",
                },
            )
            
            if response.status_code == 429:
                wait = (2 ** attempt) * 15 + random.uniform(0, 5)
                time.sleep(wait)
                continue
            elif response.status_code == 404:
                raise WalmartItemNotFoundError(f"Item {item_id} not found")
            
            response.raise_for_status()
            return WalmartItemData.from_api_response(response.json())
        
        raise WalmartRateLimitError("Rate limited after 3 retries")
```

**Mandatory API Headers (per Walmart docs):**
| Header | Value |
|:---|:---|
| `Authorization` | `Basic {base64(client_id:client_secret)}` (token requests only) |
| `WM_SEC.ACCESS_TOKEN` | OAuth access token (all API calls) |
| `WM_SVC.NAME` | `"Walmart Marketplace"` |
| `WM_QOS.CORRELATION_ID` | Unique UUID v4 per request |
| `WM_CONSUMER.CHANNEL.TYPE` | Channel type ID (from onboarding, if applicable) |
| `Accept` | `application/json` |

---

### Component 3: Pydantic Data Models

#### [NEW] [`ejd_models.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/models/ejd_models.py)

```python
from pydantic import BaseModel, Field
from typing import Optional

class EJDImageInfo(BaseModel):
    url: str
    is_primary: bool = False

class EJDHierarchy(BaseModel):
    department: str = ""
    category: str = ""       # Note: source JSON has typo "Cateogry"
    subcategory: str = ""

class EJDSkuData(BaseModel):
    stock_number: str
    title: str                           # ExpandedDescription
    material_description: str = ""       # MaterialDescription
    model_number: str = ""               # ManufactureNumber
    vendor_name: str = ""
    vendor_code: str = ""
    each_cost: float = 0.0
    case_cost: float = 0.0              # OrderMultipleCost
    retail_price: float = 0.0
    store_retail: float = 0.0
    order_multiple: int = 1
    unit_of_measure: str = ""           # e.g., "BX/3"
    case_pack: int = 1
    primary_upc: str = ""
    upc_list: list[str] = Field(default_factory=list)
    primary_image_url: str = ""
    image_urls: list[EJDImageInfo] = Field(default_factory=list)
    stock_indicator: str = ""
    rsc_quantity: int = 0
    each_weight: float = 0.0
    weight_uom: str = "LB"
    romance_text: str = ""
    features: list[str] = Field(default_factory=list)
    hierarchy: EJDHierarchy = Field(default_factory=EJDHierarchy)
    raw_json: dict = Field(default_factory=dict)  # Original _itemDetailViewModel
```

#### [NEW] [`walmart_models.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/models/walmart_models.py)

```python
class WalmartItemData(BaseModel):
    item_id: str = ""
    sku: str = ""
    product_name: str = ""
    brand: str = ""
    model_number: str = ""
    manufacturer_part_number: str = ""
    upc: str = ""
    gtin: str = ""
    multipack_quantity: int = 1
    count_per_pack: int = 1
    price: float = 0.0
    currency: str = "USD"
    main_image_url: str = ""
    additional_images: list[str] = Field(default_factory=list)
    short_description: str = ""
    long_description: str = ""
    published_status: str = ""
    lifecycle_status: str = ""
    raw_json: dict = Field(default_factory=dict)
```

#### [NEW] [`qc_models.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/models/qc_models.py)

```python
from enum import Enum

class Verdict(str, Enum):
    PASS = "PASS"
    FAIL = "FAIL"
    MANUAL_REVIEW = "MANUAL_REVIEW"

class MatchResult(str, Enum):
    YES = "YES"
    NO = "NO"
    PARTIAL = "PARTIAL"
    NA = "N/A"

class QCResult(BaseModel):
    reference_id: str
    vendor_sku: str
    walmart_id: str
    overall_verdict: Verdict
    
    # Title
    vendor_title: str = ""
    walmart_title: str = ""
    title_match: MatchResult = MatchResult.NA
    title_similarity_score: float = 0.0
    
    # Model Number
    vendor_model: str = ""
    walmart_model: str = ""
    model_match: MatchResult = MatchResult.NA
    
    # Pack Size
    vendor_pack_size: str = ""
    walmart_pack_size: str = ""
    pack_size_match: MatchResult = MatchResult.NA
    
    # Pricing
    vendor_cost: float = 0.0
    walmart_price: float = 0.0
    estimated_gross_margin_pct: float = 0.0
    
    # UPC
    vendor_upc: str = ""
    walmart_upc: str = ""
    upc_match: MatchResult = MatchResult.NA
    
    # Inventory
    ejd_stock_qty: int = 0
    
    # Image
    image_similarity_score: float = 0.0
    
    # AI
    ai_verdict: str = "Not Run"
    
    # Meta
    qc_timestamp: str = ""
    notes: str = ""
    errors: list[str] = Field(default_factory=list)
```

---

### Component 4: QC Comparison Engine

#### [NEW] [`qc_engine.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/core/qc_engine.py)

**Six deterministic comparison algorithms:**

##### 4.1 Title Matching
```python
def compare_titles(ejd_title: str, walmart_title: str, threshold: float = 0.70) -> tuple[MatchResult, float]:
    """
    Tokenized similarity comparison with unit normalization.
    1. Lowercase both titles
    2. Remove punctuation
    3. Normalize units: "oz" → "ounce", "pk" → "pack", "ct" → "count", "lb" → "pound"
    4. Compute token_sort_ratio (fuzzywuzzy/rapidfuzz)
    5. Return YES if score >= threshold, else NO
    """
```

##### 4.2 Model Number Matching
```python
def compare_model_numbers(ejd_model: str, walmart_model: str) -> MatchResult:
    """
    Normalize: strip dashes, spaces, leading zeros, lowercase.
    - Exact match after normalization → YES
    - One is substring of other → PARTIAL
    - No overlap → NO
    """
```

##### 4.3 Pack Size Reconciliation
```python
def compare_pack_sizes(ejd_uom: str, ejd_order_multiple: int, 
                        walmart_multipack: int, walmart_count: int) -> MatchResult:
    """
    Parse EJD UnitOfMeasure (e.g., "BX/3" → pack_count=3).
    Compare against Walmart multipack_quantity or count_per_pack.
    Pack size mismatch is an INSTANT FAIL trigger.
    """
```

##### 4.4 UPC/GTIN Cross-Check
```python
def compare_upcs(ejd_upc_list: list[str], walmart_upc: str, walmart_gtin: str) -> MatchResult:
    """
    - Pad UPCs to 14 digits for GTIN comparison (left-pad with zeros)
    - Check if any EJD UPC matches Walmart UPC or GTIN
    - YES if match, NO if both have values but differ, N/A if either missing
    """
```

##### 4.5 Margin Calculation
```python
def calculate_margin(ejd_each_cost: float, walmart_price: float, 
                     target_margin_pct: float = 15.0) -> tuple[float, Verdict]:
    """
    Gross Margin = ((Walmart_Price - EJD_Cost) / Walmart_Price) * 100
    - PASS if margin >= target_margin_pct
    - WARNING if 0 <= margin < target_margin_pct  
    - FAIL if margin < 0 (negative — selling at a loss)
    """
```

##### 4.6 Image Perceptual Hashing
```python
def compare_images(ejd_image_url: str, walmart_image_url: str) -> tuple[float, Verdict]:
    """
    1. Download both images via requests (with User-Agent header)
    2. Convert to PIL Image, resize to 256x256, convert to grayscale
    3. Compute difference hash (dhash) using imagehash library
    4. Calculate Hamming distance → similarity percentage
    5. PASS (>=70%), UNCERTAIN (50-70%), FAIL (<50%)
    """
```

**Overall Verdict Resolution:**
```python
def resolve_verdict(result: QCResult) -> Verdict:
    # INSTANT FAIL conditions
    if result.model_match == MatchResult.NO:
        return Verdict.FAIL
    if result.pack_size_match == MatchResult.NO:
        return Verdict.FAIL
    if result.estimated_gross_margin_pct < 0:
        return Verdict.FAIL
    
    # AUTO-PASS conditions
    if (result.model_match == MatchResult.YES
        and result.pack_size_match == MatchResult.YES
        and result.upc_match in (MatchResult.YES, MatchResult.NA)
        and result.estimated_gross_margin_pct >= target_margin
        and result.image_similarity_score >= 70.0):
        return Verdict.PASS
    
    # Everything else
    return Verdict.MANUAL_REVIEW
```

---

### Component 5: Anti-Bot Stealth Strategy

#### [NEW] [`browser_worker.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/workers/browser_worker.py)

> [!IMPORTANT]
> The EJD portal runs **Datadog RUM** (session replay + user interaction tracking) and **GroupBy Cloud** (search/product view beacons). We must look like a real human user, not a bot.

**Multi-Layer Stealth Configuration:**

| Layer | Technique | Implementation |
|:---|:---|:---|
| **1. Browser Identity** | `playwright-stealth` plugin | Patches `navigator.webdriver`, `chrome.runtime`, `Permissions.query`, `plugins.length`, `languages` |
| **2. User Agent** | Realistic Chrome UA | Match latest stable Chrome version on Windows 10/11 |
| **3. Viewport** | Random realistic resolution | Randomly pick from: 1920×1080, 1366×768, 1440×900 |
| **4. Timezone & Locale** | Match target location | `America/Chicago` (Cypress, TX), `en-US` |
| **5. Human Typing** | Randomized keystroke delays | 50–120ms per character, with occasional 200ms pauses |
| **6. Page Interaction** | Random mouse movements | Move mouse to random positions before clicking form elements |
| **7. Navigation Timing** | Random inter-page delays | 2–5 seconds between SKU fetches |
| **8. Datadog Evasion** | Block tracking scripts | Route-block `datadoghq-browser-agent` and `groupbycloud.com` via `page.route()` |

**Playwright Launch Configuration:**
```python
browser = playwright.chromium.launch(
    headless=headless_mode,
    args=[
        "--disable-blink-features=AutomationControlled",
        "--disable-infobars",
        "--no-sandbox",
        "--disable-dev-shm-usage",
        "--disable-extensions",
    ]
)
context = browser.new_context(
    viewport={"width": 1920, "height": 1080},
    user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ...",
    locale="en-US",
    timezone_id="America/Chicago",
    color_scheme="light",
)
# Apply stealth patches
from playwright_stealth import stealth_sync
stealth_sync(context)

# Block telemetry
await page.route("**/*datadoghq*", lambda route: route.abort())
await page.route("**/*groupbycloud*", lambda route: route.abort())
```

---

### Component 6: PyQt6 Desktop GUI

#### [NEW] [`main_window.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/gui/main_window.py)

**8-Section Layout:**

| # | Tab | Widget Class | Key Features |
|:---|:---|:---|:---|
| 1 | **Upload** | `UploadTab` | Text paste area (QPlainTextEdit) + file drag-drop (QFileDialog). Data preview in QTableWidget. Inline validation with red-highlighted error rows. |
| 2 | **Credentials** | `CredentialsTab` | EJD (User ID + Password) + Walmart (Client ID + Client Secret) + Claude API Key. "Save & Encrypt" (Fernet). "Test EJD Login" button launches headless Playwright test. "Test Walmart API" button validates token. |
| 3 | **Batch QC** | `BatchTab` | QProgressBar + SKU rate counter + ETA label. Pause/Resume/Stop buttons. Live QListWidget event stream: green `[PASS]`, red `[FAIL]`, yellow `[REVIEW]`. |
| 4 | **Output** | `OutputTab` | QTableView with QSortFilterProxyModel for filtering by verdict. Row expansion shows side-by-side comparison. Export buttons: `.xlsx` (openpyxl) and `.csv`. |
| 5 | **Sandbox** | `SandboxTab` | Single SKU input. Step-by-step execution log. Raw JSON viewers (EJD + Walmart). Image side-by-side with hash score. Field diff breakdown. |
| 6 | **Logs** | `LogsTab` | QPlainTextEdit with color-coded log levels. Search bar (QLineEdit). Component filter dropdown. Auto-scroll toggle. Export log file. |
| 7 | **Settings** | `SettingsTab` | Headless/headed toggle. Stealth level slider. Margin threshold spinner. Image similarity threshold spinner. AI cost tracking labels. |
| — | **Status Bar** | `StatusBar` | Persistent bottom bar: EJD Session 🟢/🔴, Walmart API 🟢/🟡, Batch Progress |

**Signal Architecture:**
```python
# Browser Worker → UI
class BrowserWorker(QObject):
    login_success = pyqtSignal()
    login_failed = pyqtSignal(str)
    sku_fetched = pyqtSignal(dict)      # Serialized EJDSkuData
    progress = pyqtSignal(int, int)      # current, total
    session_expired = pyqtSignal()
    error = pyqtSignal(str)

# API Worker → UI  
class APIWorker(QObject):
    item_fetched = pyqtSignal(dict)     # Serialized WalmartItemData
    token_refreshed = pyqtSignal()
    rate_limited = pyqtSignal(int)       # wait seconds
    error = pyqtSignal(str)

# QC Worker → UI
class QCWorker(QObject):
    result_ready = pyqtSignal(dict)     # Serialized QCResult
    batch_complete = pyqtSignal(list)    # All results
    error = pyqtSignal(str)
```

---

### Component 7: Credential Vault

#### [NEW] [`credential_vault.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/utils/credential_vault.py)

- **Encryption:** Fernet symmetric encryption (AES-128-CBC with HMAC-SHA256)
- **Key Derivation:** PBKDF2 from machine-specific seed (hostname + username + salt)
- **Storage Location:** `~/.walmart_emry_qc/credentials.enc`
- **Stored Fields:** EJD username, EJD password, Walmart client_id, Walmart client_secret, Claude API key

---

### Component 8: Export Engine

#### [NEW] [`export.py`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/src/utils/export.py)

**24-Column Excel Output:**

| # | Column | Source |
|:---|:---|:---|
| 1 | `Reference_ID` | User input |
| 2 | `Vendor_SKU` | EJD Stock Number |
| 3 | `Walmart_ID` | Walmart Item ID / SKU |
| 4 | **`Overall_Verdict`** | PASS / FAIL / MANUAL_REVIEW |
| 5 | `Vendor_Title` | EJD ExpandedDescription |
| 6 | `Walmart_Title` | Walmart productName |
| 7 | `Title_Match` | YES / NO |
| 8 | `Vendor_Model` | EJD ManufactureNumber |
| 9 | `Walmart_Model` | Walmart modelNumber |
| 10 | `Model_Match` | YES / NO / PARTIAL |
| 11 | `Vendor_Pack_Size` | EJD OrderMultiple + UOM |
| 12 | `Walmart_Pack_Size` | Walmart multipackQuantity |
| 13 | `Pack_Size_Match` | YES / NO |
| 14 | `Vendor_Cost` | EJD EachCost ($) |
| 15 | `Walmart_Price` | Walmart listing price ($) |
| 16 | `Estimated_Gross_Margin_%` | Calculated |
| 17 | `Vendor_UPC` | EJD PrimaryUpc |
| 18 | `Walmart_UPC_GTIN` | Walmart UPC / GTIN |
| 19 | `UPC_Match` | YES / NO / N/A |
| 20 | `EJD_Stock_Qty` | EJD RscQuantity |
| 21 | `Image_Similarity_Score` | Perceptual hash % |
| 22 | `AI_Verdict` | Same Product / Different Product / Not Run |
| 23 | `QC_Timestamp` | ISO 8601 |
| 24 | `Notes` | Warnings & errors |

**Excel Formatting:**
- Header row: Bold, frozen, dark background
- Conditional coloring: PASS rows → light green, FAIL → light red, MANUAL_REVIEW → light yellow
- Auto-column-width based on content

---

## 6. Error Handling & Resiliency Matrix

| Error Condition | Detection | Recovery Action |
|:---|:---|:---|
| **EJD Login Failed** | No navigation to `AppHost.aspx` within 15s | Retry once with fresh browser context; if fails again, emit `login_failed` signal |
| **EJD Session Expired Mid-Batch** | URL redirected to `my.policy` or expired text detected | Full re-login + store selection; retry current SKU |
| **EJD SKU Not Found** | `_itemDetailViewModel` is null/undefined, or HTTP 404 | Mark result as FAIL with note "EJD SKU Not Found"; continue batch |
| **EJD Store Selector Stuck** | `#storeSelectPopup` still visible after 10s | Refresh page; retry store selection |
| **Walmart API 401 Unauthorized** | HTTP 401 response | Force token refresh; retry request |
| **Walmart API 429 Rate Limited** | HTTP 429 response | Exponential backoff: 15s → 30s → 60s with jitter |
| **Walmart Item Not Found** | HTTP 404 response | Mark as MANUAL_REVIEW with note "Walmart item not found" |
| **Image Download Failed** | HTTP error or timeout on image URL | Set image score to N/A; log warning; continue |
| **Claude API Error** | HTTP error or timeout | Mark verdict as MANUAL_REVIEW; log error; continue |
| **Browser Crash** | Playwright exception | Restart browser; re-login; resume from last checkpoint |
| **Network Disconnection** | Connection error on any HTTP request | Retry up to 3 times with 5s delay; then pause batch and notify user |

---

## 7. Dependencies

#### [NEW] [`requirements.txt`](file:///c:/Users/priyadeep/Documents/VENDOR%20PROJECTS/WALMART-EMRY-QC/requirements.txt)

```
# GUI
PyQt6>=6.6.0

# Browser Automation
playwright>=1.40.0
playwright-stealth>=1.0.6

# Data Models & Validation
pydantic>=2.5.0

# HTTP & API
requests>=2.31.0

# Data Processing
pandas>=2.1.0
openpyxl>=3.1.0

# Image Processing & Comparison
Pillow>=10.0.0
imagehash>=4.3.0
opencv-python-headless>=4.8.0

# Text Similarity
rapidfuzz>=3.5.0

# Encryption & Security
cryptography>=41.0.0

# AI Integration (optional)
anthropic>=0.37.0

# Logging & Utilities
colorlog>=6.7.0
```

---

## 8. Implementation Phases

### Phase 1: Core Engine (Week 1-2)
1. Project scaffolding + Pydantic models
2. `credential_vault.py` — Fernet encryption
3. `ejd_session_manager.py` — Full F5 APM auth state machine + store selection
4. `ejd_scraper.py` — `_itemDetailViewModel` extraction
5. `walmart_client.py` — OAuth token + Items API
6. Unit tests for all core modules

### Phase 2: QC Engine + Workers (Week 2-3)
1. `qc_engine.py` — All 6 comparison algorithms
2. `image_hasher.py` — Perceptual hash comparison
3. `text_normalize.py` — Title tokenization + unit standardization
4. `browser_worker.py` — QThread integration with Playwright
5. `api_worker.py` — QThread integration with Walmart API
6. `batch_orchestrator.py` — Coordinates workers

### Phase 3: PyQt6 GUI (Week 3-4)
1. `main_window.py` — Tab structure + status bar
2. Tab 1: Upload (paste + file drop + validation)
3. Tab 2: Credentials (save/load/test)
4. Tab 3: Batch QC (progress + controls)
5. Tab 4: Output (results grid + export)
6. Tab 5: Sandbox (single SKU debugger)
7. Tab 6: Logs + Tab 7: Settings

### Phase 4: Polish & Packaging (Week 4-5)
1. AI Verdict integration (Claude API)
2. Dark/light theme QSS stylesheets
3. PyInstaller packaging for Windows .exe
4. End-to-end integration testing
5. README documentation

---

## 9. Verification Plan

### Automated Tests
```bash
# Unit tests for core modules
python -m pytest tests/ -v

# Playwright install check
python -m playwright install chromium
```

### Manual Verification
1. **EJD Login Test:** Run the Credentials tab "Test EJD Login" button with real credentials — verify store 34533 is selected and header shows "Amber Worldwide LLC"
2. **Single SKU Test:** Use Sandbox tab with SKU `6062475` — verify `_itemDetailViewModel` extraction returns "Liquid IV Lemon-Lime Drink Mix 0.56 oz"
3. **Walmart API Test:** Use Credentials tab "Test Walmart API" button — verify OAuth token is obtained
4. **Batch Test:** Run 5–10 SKUs through Batch QC — verify progress bar, live event stream, and export
5. **Session Recovery Test:** Deliberately wait for session timeout, then verify automatic re-login and batch resume
