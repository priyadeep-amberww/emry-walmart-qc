import { BrowserWindow } from 'electron';
import { AppConfig } from '../types/config';
import { BatchProgressPayload, EJDSkuData, InputItem, QCResult, WalmartItemData } from '../types/models';
import { AIVerdictEngine } from './aiVerdictEngine';
import { CredentialVault } from './credentialVault';
import { EJDScraper } from './ejdScraper';
import { EJDSessionManager } from './ejdSessionManager';
import { logger } from './loggerService';
import { QCEngine } from './qcEngine';
import { WalmartClient } from './walmartClient';

export class BatchOrchestrator {
  private static instance: BatchOrchestrator;
  private config: AppConfig;
  private qcEngine: QCEngine;
  private aiEngine: AIVerdictEngine;
  private walmartClient: WalmartClient;
  private ejdSession: EJDSessionManager | null = null;

  private isRunning = false;
  private isPaused = false;
  private cancelRequested = false;

  private queue: InputItem[] = [];
  private results: QCResult[] = [];
  private completedCount = 0;
  private passCount = 0;
  private failCount = 0;
  private reviewCount = 0;
  private startTime = 0;

  private constructor() {
    this.config = CredentialVault.loadFullConfig();
    this.qcEngine = new QCEngine(this.config.thresholds);
    this.aiEngine = new AIVerdictEngine(this.config.claude);
    this.walmartClient = new WalmartClient(this.config.walmart);
  }

  public static getInstance(): BatchOrchestrator {
    if (!BatchOrchestrator.instance) {
      BatchOrchestrator.instance = new BatchOrchestrator();
    }
    return BatchOrchestrator.instance;
  }

  public updateConfig(config: AppConfig): void {
    this.config = config;
    this.qcEngine.updateThresholds(config.thresholds);
    this.aiEngine.updateCredentials(config.claude);
    this.walmartClient.updateCredentials(config.walmart);
  }

  public getStatus(): {
    isRunning: boolean;
    isPaused: boolean;
    completed: number;
    total: number;
    passes: number;
    fails: number;
    reviews: number;
  } {
    return {
      isRunning: this.isRunning,
      isPaused: this.isPaused,
      completed: this.completedCount,
      total: this.queue.length,
      passes: this.passCount,
      fails: this.failCount,
      reviews: this.reviewCount,
    };
  }

  public getResults(): QCResult[] {
    return [...this.results];
  }

  private broadcast(channel: string, data?: any): void {
    BrowserWindow.getAllWindows().forEach((win) => {
      if (!win.isDestroyed()) {
        win.webContents.send(channel, data);
      }
    });
  }

  public async startBatch(items: InputItem[]): Promise<boolean> {
    if (this.isRunning) {
      logger.warn('BATCH', 'A QC batch is already running.');
      return false;
    }

    if (!items || items.length === 0) {
      logger.warn('BATCH', 'Cannot start batch: item queue is empty.');
      return false;
    }

    this.queue = [...items];
    this.results = [];
    this.completedCount = 0;
    this.passCount = 0;
    this.failCount = 0;
    this.reviewCount = 0;
    this.startTime = Date.now();
    this.isRunning = true;
    this.isPaused = false;
    this.cancelRequested = false;

    const total = this.queue.length;
    this.broadcast('batch-started', { total });
    logger.info('START', `Starting Batch QC for ${total} items...`);

    // Run batch asynchronously in background
    this.runLoop().catch((err) => {
      logger.error('BATCH', `Batch execution error: ${err.message}`);
      this.finishBatch();
    });

    return true;
  }

  public pause(): void {
    if (!this.isRunning || this.isPaused) return;
    this.isPaused = true;
    this.broadcast('batch-paused');
    logger.warn('PAUSE', 'Batch execution paused by user.');
  }

  public resume(): void {
    if (!this.isRunning || !this.isPaused) return;
    this.isPaused = false;
    this.broadcast('batch-resumed');
    logger.info('RESUME', 'Batch execution resumed.');
  }

  public stop(): void {
    if (!this.isRunning) return;
    this.cancelRequested = true;
    this.isRunning = false;
    this.isPaused = false;
    logger.warn('STOP', 'Batch execution aborted by user.');
    this.finishBatch();
  }

  private async runLoop(): Promise<void> {
    const total = this.queue.length;

    // 1. Initialize EJD Browser Session
    this.ejdSession = new EJDSessionManager(this.config.ejd, this.config.browser);
    logger.info('EJD', 'Authenticating into EJD Portal in background...');
    const ejdOk = await this.ejdSession.login(this.config.browser.headless);

    if (!ejdOk) {
      logger.error('EJD', 'Failed to authenticate into EJD Portal. Halting batch.');
      this.finishBatch();
      return;
    }

    const scraper = new EJDScraper(this.ejdSession.page!);

    // 2. Loop through items
    for (let i = 0; i < this.queue.length; i++) {
      if (this.cancelRequested) break;

      // Handle pause loop
      while (this.isPaused && !this.cancelRequested) {
        await new Promise((r) => setTimeout(r, 500));
      }
      if (this.cancelRequested) break;

      const item = this.queue[i];
      const refId = item.Reference_ID || `REF-${i + 1}`;
      const vendorSku = item.ASIN || item.Vendor_SKU || '';
      const walmartId = item.ITEM_ID || item.Walmart_ID || '';
      const upc = item.UPC || item.Walmart_UPC || '';
      const gtin = item.GTIN || item.Walmart_GTIN || '';

      logger.info('BATCH', `[${i + 1}/${total}] Evaluating ${refId} (SKU: ${vendorSku})...`);

      // ── Step A: EJD Extraction ──
      let ejdData: EJDSkuData;
      try {
        await this.ejdSession.ensureSession();
        ejdData = await scraper.fetchSku(vendorSku, i > 0 ? (this.config.browser.inter_sku_delay_min_s * 1000) : 0);
      } catch (err: any) {
        logger.warn('EJD', `EJD fetch failed for SKU ${vendorSku}: ${err.message}`);
        ejdData = {
          stock_number: vendorSku,
          title: '[EJD SKU NOT FOUND]',
          material_description: '',
          model_number: '',
          vendor_name: '',
          vendor_code: '',
          each_cost: 0.0,
          case_cost: 0.0,
          retail_price: 0.0,
          store_retail: 0.0,
          order_multiple: 1,
          unit_of_measure: '',
          case_pack: 1,
          primary_upc: upc,
          upc_list: upc ? [upc] : [],
          primary_image_url: '',
          image_urls: [],
          stock_indicator: '',
          rsc_quantity: 0,
          is_rsc_available: false,
          is_dropship_available: false,
          each_weight: 0.0,
          weight_uom: 'LB',
          romance_text: '',
          features: [],
          hierarchy: { department: '', category: '', subcategory: '', department_code: '', category_code: '', subcategory_code: '' },
          vendor_info: { vendor_name: '', vendor_number: '', minimum_order: '', lead_time: '', freight_terms: '' },
        };
      }

      if (this.cancelRequested) break;

      // ── Step B: Walmart API Fetch ──
      let wmData: WalmartItemData | null = null;
      try {
        wmData = await this.walmartClient.fetchItemMulti({
          itemId: walmartId,
          sku: vendorSku,
          gtin: gtin || upc,
          upc: upc,
        });
      } catch (err: any) {
        logger.warn('WMT', `Walmart lookup failed for ${walmartId || vendorSku}: ${err.message}`);
      }

      if (!wmData) {
        wmData = {
          item_id: walmartId || vendorSku,
          sku: vendorSku,
          product_name: '[WALMART ITEM NOT FOUND]',
          brand: '',
          model_number: '',
          manufacturer_part_number: '',
          upc: upc,
          gtin: gtin,
          multipack_quantity: 1,
          count_per_pack: 1,
          price: 0.0,
          currency: 'USD',
          main_image_url: '',
          additional_images: [],
          short_description: '',
          long_description: '',
          published_status: '',
          lifecycle_status: '',
        };
      }

      if (this.cancelRequested) break;

      // ── Step C: Deterministic QC Engine Evaluation ──
      let qcRes = await this.qcEngine.evaluate(refId, ejdData, wmData, true);
      qcRes.asin = vendorSku;
      qcRes.item_id = walmartId;
      qcRes.input_upc = upc;
      qcRes.input_gtin = gtin;

      // ── Step D: Optional Claude AI Evaluation ──
      if (this.config.claude.enabled && this.config.claude.api_key) {
        qcRes = await this.aiEngine.resolveQCResult(qcRes, ejdData, wmData);
      }

      this.results.push(qcRes);
      this.completedCount++;

      if (qcRes.overall_verdict === 'PASS') this.passCount++;
      else if (qcRes.overall_verdict === 'FAIL') this.failCount++;
      else this.reviewCount++;

      // Compute rate & ETA
      const elapsedSec = Math.max(1, (Date.now() - this.startTime) / 1000);
      const rate = Math.round((this.completedCount / elapsedSec) * 60 * 10) / 10; // SKU/min
      const remainingItems = total - this.completedCount;
      const etaSec = rate > 0 ? Math.round(remainingItems / (rate / 60)) : 0;
      const etaMin = Math.floor(etaSec / 60);
      const etaRemSec = etaSec % 60;
      const etaStr = `${String(etaMin).padStart(2, '0')}:${String(etaRemSec).padStart(2, '0')}`;

      const progressPayload: BatchProgressPayload = {
        current: this.completedCount,
        total,
        rate,
        eta: etaStr,
        passes: this.passCount,
        fails: this.failCount,
        reviews: this.reviewCount,
      };

      const tag = qcRes.overall_verdict === 'PASS' ? 'PASS' : qcRes.overall_verdict === 'FAIL' ? 'FAIL' : 'REVIEW';
      const logMsg = `[${tag}] ${refId} (SKU: ${vendorSku}) -> Margin: ${qcRes.estimated_gross_margin_pct.toFixed(1)}% | ${qcRes.notes}`;

      if (tag === 'PASS') logger.success(tag, logMsg);
      else if (tag === 'FAIL') logger.error(tag, logMsg);
      else logger.warn(tag, logMsg);

      this.broadcast('qc-result-ready', qcRes);
      this.broadcast('batch-progress', progressPayload);
    }

    this.finishBatch();
  }

  private async finishBatch(): Promise<void> {
    this.isRunning = false;
    this.isPaused = false;
    if (this.ejdSession) {
      await this.ejdSession.close();
      this.ejdSession = null;
    }

    logger.info(
      'COMPLETE',
      `Batch finished! Total: ${this.completedCount} | Pass: ${this.passCount} | Fail: ${this.failCount} | Review: ${this.reviewCount}`
    );
    this.broadcast('batch-finished', { results: this.results });
  }
}
