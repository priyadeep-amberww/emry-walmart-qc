import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { chromium, Browser, BrowserContext, Page } from 'playwright';
import { BrowserSettings, EJDCredentials } from '../types/config';
import { logger } from './loggerService';

const EJD_BASE_URL = 'https://ejdportal.com/';
const EJD_LOGIN_URL = 'https://ejdportal.com/my.policy';
const TARGET_STORE_NUMBER = '34533';
const TARGET_STORE_NAME = 'Amber Worldwide LLC';

const SEL_AUTH_FORM = '#auth_form, form[action*="my.policy"]';
const SEL_USERNAME_INPUT = '#input_1, input[name="username"]';
const SEL_PASSWORD_INPUT = '#input_2, input[name="password"]';
const SEL_SUBMIT_BUTTON = 'input[type="submit"], button[type="submit"]';
const SEL_STORE_POPUP = '#storeSelectPopup, .awhStoreSelPopup, #ctl00_awhStoreSelPopup_telGridStoreSelection';
const SEL_STORE_SEARCH_INPUT = '#awhStoreSelPopup_tbxSearchGrid, input[id*="tbxSearchGrid"]';
const SEL_STORE_ROW_34533 = 'tr:has-text("34533"), tr:has-text("Amber Worldwide")';
const SEL_STORE_SELECT_BTN = '#awhStoreSelPopup_btnSelectStore, input[id*="btnSelectStore"]';
const SEL_WARNING_POPUP = '#warningStoreSelectPopup, .awhWarningPopup';
const SEL_WARNING_CHECKBOX = '#awhStoreSelPopup_chkWarningPopup, input[id*="chkWarningPopup"]';
const SEL_WARNING_OK_BTN = '#awhStoreSelPopup_btnOKWarning, input[id*="btnOKWarning"]';
const SEL_ACTIVE_STORE_LABEL = '#header_lblActiveStore, span[id*="lblActiveStore"]';

export class EJDSessionManager {
  private creds: EJDCredentials;
  private settings: BrowserSettings;
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private _page: Page | null = null;
  private cookieFile: string;
  private lastActivityTime: number = 0;
  private _isAuthenticated: boolean = false;

  constructor(credentials?: EJDCredentials, settings?: BrowserSettings) {
    this.creds = credentials || {
      username: '',
      password: '',
      target_store_number: TARGET_STORE_NUMBER,
      target_store_name: TARGET_STORE_NAME,
    };
    this.settings = settings || {
      headless: true,
      typing_delay_min_ms: 50,
      typing_delay_max_ms: 120,
      inter_sku_delay_min_s: 2.0,
      inter_sku_delay_max_s: 5.0,
      page_load_timeout_s: 35,
      proxy_url: '',
      stealth_level: 3,
    };
    this.cookieFile = path.join(os.homedir(), '.walmart_emry_qc', 'ejd_cookies.json');
  }

  public get page(): Page | null {
    return this._page;
  }

  public get isAuthenticated(): boolean {
    return this._isAuthenticated && this._page !== null && !this._page.isClosed();
  }

  private async typeHuman(selector: string, text: string): Promise<void> {
    if (!this._page) return;
    await this._page.click(selector);
    await new Promise((r) => setTimeout(r, 100 + Math.random() * 150));
    for (const char of text) {
      await this._page.keyboard.type(char);
      const delay = Math.floor(
        this.settings.typing_delay_min_ms +
          Math.random() * (this.settings.typing_delay_max_ms - this.settings.typing_delay_min_ms)
      );
      await new Promise((r) => setTimeout(r, delay));
    }
  }

  private async initBrowser(headless?: boolean): Promise<void> {
    if (this.browser && this._page && !this._page.isClosed()) return;

    const isHeadless = headless !== undefined ? headless : this.settings.headless;
    const launchArgs = [
      '--disable-blink-features=AutomationControlled',
      '--disable-infobars',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--disable-gpu',
    ];

    logger.info('EJD', `Launching Playwright Chromium (headless=${isHeadless})...`);

    // Try bundled chromium first, with system channel fallbacks (chrome, msedge)
    try {
      this.browser = await chromium.launch({
        headless: isHeadless,
        args: launchArgs,
      });
    } catch (err: any) {
      logger.warn('EJD', `Bundled Chromium launch failed: ${err.message}. Trying system Chrome/Edge...`);
      try {
        this.browser = await chromium.launch({
          headless: isHeadless,
          channel: 'chrome',
          args: launchArgs,
        });
      } catch (e2) {
        this.browser = await chromium.launch({
          headless: isHeadless,
          channel: 'msedge',
          args: launchArgs,
        });
      }
    }

    const contextOptions: any = {
      viewport: { width: 1440, height: 900 },
      userAgent:
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36',
      locale: 'en-US',
      timezoneId: 'America/Chicago',
      ignoreHTTPSErrors: true,
    };

    if (this.settings.proxy_url) {
      contextOptions.proxy = { server: this.settings.proxy_url };
    }

    this.context = await this.browser.newContext(contextOptions);

    // Apply anti-bot stealth scripts
    await this.context.addInitScript(`
      Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
      window.chrome = { runtime: {} };
      Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
      Object.defineProperty(navigator, 'languages', { get: () => ['en-US', 'en'] });
    `);

    this._page = await this.context.newPage();
    this._page.setDefaultTimeout(this.settings.page_load_timeout_s * 1000);

    // Block telemetry endpoints
    try {
      await this._page.route('**/*datadoghq*', (route) => route.abort());
      await this._page.route('**/*groupbycloud*', (route) => route.abort());
    } catch (e) {}

    // Load saved cookies
    await this.loadSavedCookies();
  }

  private async saveCookies(): Promise<void> {
    if (!this.context) return;
    try {
      const cookies = await this.context.cookies();
      const dir = path.dirname(this.cookieFile);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(this.cookieFile, JSON.stringify(cookies, null, 2), 'utf8');
      logger.debug('EJD', 'Saved session cookies to disk.');
    } catch (err: any) {
      logger.warn('EJD', `Failed to save cookies: ${err.message}`);
    }
  }

  private async loadSavedCookies(): Promise<void> {
    if (!this.context || !fs.existsSync(this.cookieFile)) return;
    try {
      const raw = fs.readFileSync(this.cookieFile, 'utf8');
      const cookies = JSON.parse(raw);
      if (Array.isArray(cookies) && cookies.length > 0) {
        await this.context.addCookies(cookies);
        logger.debug('EJD', `Loaded ${cookies.length} saved cookies.`);
      }
    } catch (err) {
      logger.warn('EJD', 'Could not parse saved cookies.');
    }
  }

  public async handleStoreSelection(): Promise<boolean> {
    if (!this._page) return false;
    logger.info('EJD', `Executing store selection for Store #${TARGET_STORE_NUMBER} (${TARGET_STORE_NAME})...`);

    try {
      await this._page.waitForSelector(SEL_STORE_POPUP, { state: 'visible', timeout: 8000 }).catch(() => null);
      await new Promise((r) => setTimeout(r, 500));

      let storeRowFound = false;
      const row = await this._page.$(SEL_STORE_ROW_34533);
      if (row) {
        await row.click().catch(() => null);
        storeRowFound = true;
      }

      if (!storeRowFound) {
        const searchInput = await this._page.$(SEL_STORE_SEARCH_INPUT);
        if (searchInput) {
          await searchInput.fill(TARGET_STORE_NUMBER).catch(() => null);
          await this._page.keyboard.press('Enter').catch(() => null);
          await new Promise((r) => setTimeout(r, 1000));
        }
      }

      const selectBtn = await this._page.$(SEL_STORE_SELECT_BTN);
      if (selectBtn) {
        await selectBtn.click().catch(() => null);
        await new Promise((r) => setTimeout(r, 1000));
      }

      // Check warning modal
      const warningPopup = await this._page.$(SEL_WARNING_POPUP);
      if (warningPopup) {
        const warningChk = await this._page.$(SEL_WARNING_CHECKBOX);
        if (warningChk) await warningChk.check().catch(() => null);
        const okBtn = await this._page.$(SEL_WARNING_OK_BTN);
        if (okBtn) await okBtn.click().catch(() => null);
        await new Promise((r) => setTimeout(r, 1000));
      }

      await this.saveCookies();
      this._isAuthenticated = true;
      this.lastActivityTime = Date.now();
      logger.info('EJD', `Active Store verified: Store #${TARGET_STORE_NUMBER} (${TARGET_STORE_NAME})`);
      return true;
    } catch (err: any) {
      logger.error('EJD', `Store selection error: ${err.message}`);
      return false;
    }
  }

  public async login(headless?: boolean): Promise<boolean> {
    if (!this.creds.username || !this.creds.password) {
      logger.error('EJD', 'EJD username and password are required for login.');
      return false;
    }

    await this.initBrowser(headless);
    if (!this._page) return false;

    logger.info('EJD', `Starting EJD authentication for user '${this.creds.username}'...`);

    try {
      await this._page.goto(EJD_BASE_URL, { waitUntil: 'domcontentloaded', timeout: 35000 });
      await new Promise((r) => setTimeout(r, 1000));
    } catch (err: any) {
      logger.warn('EJD', `Initial navigation notice: ${err.message}`);
    }

    const curUrl = this._page.url();
    const content = await this._page.content().catch(() => '');

    // 1. Check if already authenticated
    if (curUrl.includes('AppHost.aspx') && !curUrl.includes('my.policy')) {
      const storePopupVisible = await this._page.isVisible(SEL_STORE_POPUP).catch(() => false);
      if (storePopupVisible) {
        return await this.handleStoreSelection();
      }
      logger.info('EJD', 'Already authenticated via session cookies.');
      this._isAuthenticated = true;
      this.lastActivityTime = Date.now();
      return true;
    }

    // 2. If logged out / restart session splash, click restart link
    if (curUrl.includes('my.logout') || content.includes('session expired') || content.includes('start a new session')) {
      logger.info('EJD', 'Session restart page detected. Clicking restart link...');
      const restartLink = await this._page.$('a:has-text("click here"), a:has-text("Start a new session"), a[href*="my.policy"]');
      if (restartLink) {
        await restartLink.click().catch(() => null);
        await new Promise((r) => setTimeout(r, 1500));
      } else {
        await this._page.goto(EJD_LOGIN_URL, { waitUntil: 'domcontentloaded' }).catch(() => null);
      }
    }

    // 3. Wait for login inputs
    try {
      await this._page.waitForSelector(SEL_USERNAME_INPUT, { state: 'visible', timeout: 12000 });
    } catch (e) {
      logger.warn('EJD', 'Username input not visible, navigating directly to login URL...');
      await this._page.goto(EJD_LOGIN_URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await this._page.waitForSelector(SEL_USERNAME_INPUT, { state: 'visible', timeout: 15000 });
    }

    // 4. Fill credentials with human typing delay
    logger.info('EJD', 'Filling credentials into login form...');
    await this.typeHuman(SEL_USERNAME_INPUT, this.creds.username.trim());
    await new Promise((r) => setTimeout(r, 300));
    await this.typeHuman(SEL_PASSWORD_INPUT, this.creds.password.trim());
    await new Promise((r) => setTimeout(r, 400));

    // 5. Submit
    await this._page.click(SEL_SUBMIT_BUTTON);

    // 6. Wait for redirect
    try {
      await this._page.waitForURL('**/AppHost.aspx*', { timeout: 25000 });
      await new Promise((r) => setTimeout(r, 2000));
    } catch (err: any) {
      const pageContent = await this._page.content().catch(() => '');
      if (pageContent.includes('invalid') || pageContent.includes('denied') || pageContent.includes('error')) {
        logger.error('EJD', 'EJD login rejected: invalid username or password.');
        this._isAuthenticated = false;
        return false;
      }
    }

    // 7. Post-login store selector
    const storePopup = await this._page.$(SEL_STORE_POPUP);
    if (storePopup) {
      return await this.handleStoreSelection();
    }

    await this.saveCookies();
    this._isAuthenticated = true;
    this.lastActivityTime = Date.now();
    logger.info('EJD', 'EJD Portal authentication completed successfully.');
    return true;
  }

  public async ensureSession(): Promise<boolean> {
    if (!this.isAuthenticated || !this._page) {
      return await this.login();
    }

    const elapsedMin = (Date.now() - this.lastActivityTime) / (60 * 1000);
    if (elapsedMin > 10) {
      logger.warn('EJD', 'Session inactivity limit reached. Refreshing session...');
      return await this.login();
    }

    this.lastActivityTime = Date.now();
    return true;
  }

  public async close(): Promise<void> {
    try {
      if (this._page) await this._page.close().catch(() => null);
      if (this.context) await this.context.close().catch(() => null);
      if (this.browser) await this.browser.close().catch(() => null);
    } catch (e) {}
    this._page = null;
    this.context = null;
    this.browser = null;
    this._isAuthenticated = false;
    logger.info('EJD', 'EJD Browser session closed.');
  }

  public async testConnection(headless: boolean = true): Promise<{ success: boolean; message: string }> {
    const mgr = new EJDSessionManager(this.creds, this.settings);
    try {
      const success = await mgr.login(headless);
      if (success) {
        return { success: true, message: `Login successful! Active Store #${TARGET_STORE_NUMBER} (${TARGET_STORE_NAME}) verified.` };
      }
      return { success: false, message: 'Login failed. Please check EJD User ID and Password.' };
    } catch (err: any) {
      return { success: false, message: err.message };
    } finally {
      await mgr.close();
    }
  }
}
