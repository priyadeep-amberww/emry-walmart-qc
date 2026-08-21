import { dialog, ipcMain, shell } from 'electron';
import { AppConfig, ClaudeCredentials, EJDCredentials, WalmartCredentials } from '../types/config';
import { InputItem, QCResult } from '../types/models';
import { AIVerdictEngine } from '../services/aiVerdictEngine';
import { BatchOrchestrator } from '../services/batchOrchestrator';
import { CredentialVault } from '../services/credentialVault';
import { EJDScraper } from '../services/ejdScraper';
import { EJDSessionManager } from '../services/ejdSessionManager';
import { ExportEngine } from '../services/exportEngine';
import { logger } from '../services/loggerService';
import { QCEngine } from '../services/qcEngine';
import { WalmartClient } from '../services/walmartClient';

export function registerIpcHandlers(): void {
  const orchestrator = BatchOrchestrator.getInstance();

  // ── 1. Configuration & Vault ──
  ipcMain.handle('config:get', async () => {
    return CredentialVault.loadFullConfig();
  });

  ipcMain.handle('config:save', async (_, config: AppConfig) => {
    const ok = CredentialVault.saveFullConfig(config);
    if (ok) orchestrator.updateConfig(config);
    return ok;
  });

  ipcMain.handle('vault:load', async () => {
    return CredentialVault.loadCredentials();
  });

  ipcMain.handle(
    'vault:save',
    async (
      _,
      creds: {
        ejd?: Partial<EJDCredentials>;
        walmart?: Partial<WalmartCredentials>;
        claude?: Partial<ClaudeCredentials>;
      }
    ) => {
      const ok = CredentialVault.saveCredentials(creds.ejd, creds.walmart, creds.claude);
      if (ok) {
        const full = CredentialVault.loadFullConfig();
        orchestrator.updateConfig(full);
      }
      return ok;
    }
  );

  ipcMain.handle('vault:clear', async () => {
    return CredentialVault.clearCredentials();
  });

  // ── 2. Connection Testers ──
  ipcMain.handle('ejd:test-connection', async (_, creds: EJDCredentials, headless: boolean = true) => {
    const session = new EJDSessionManager(creds);
    return await session.testConnection(headless);
  });

  ipcMain.handle('walmart:test-connection', async (_, creds: WalmartCredentials) => {
    const client = new WalmartClient(creds);
    return await client.testConnection();
  });

  // ── 3. Sandbox Single-SKU Debugger ──
  ipcMain.handle(
    'sandbox:run',
    async (
      _,
      params: {
        refId: string;
        asin: string;
        itemId: string;
        upc: string;
        gtin: string;
        config?: AppConfig;
      }
    ) => {
      const cfg = params.config || CredentialVault.loadFullConfig();
      logger.info('SANDBOX', `Starting Sandbox Debugger for SKU '${params.asin}' (Walmart: '${params.itemId}')...`);

      // 1. EJD Fetch
      const session = new EJDSessionManager(cfg.ejd, cfg.browser);
      let ejdData;
      try {
        const loginOk = await session.login(cfg.browser.headless);
        if (!loginOk) {
          throw new Error('EJD Login Failed. Check credentials in CREDENTIALS tab.');
        }
        const scraper = new EJDScraper(session.page!);
        ejdData = await scraper.fetchSku(params.asin, 0);
      } finally {
        await session.close();
      }

      // 2. Walmart Fetch
      const wmtClient = new WalmartClient(cfg.walmart);
      let wmData = await wmtClient.fetchItemMulti({
        itemId: params.itemId,
        sku: params.asin,
        gtin: params.gtin || params.upc,
        upc: params.upc,
      });

      if (!wmData) {
        wmData = {
          item_id: params.itemId || params.asin,
          sku: params.asin,
          product_name: '[WALMART ITEM NOT FOUND]',
          brand: '',
          model_number: '',
          manufacturer_part_number: '',
          upc: params.upc,
          gtin: params.gtin,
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

      // 3. QC Engine Evaluate
      const qcEngine = new QCEngine(cfg.thresholds);
      let qcResult = await qcEngine.evaluate(params.refId || 'SANDBOX-001', ejdData, wmData, true);
      qcResult.asin = params.asin;
      qcResult.item_id = params.itemId;
      qcResult.input_upc = params.upc;
      qcResult.input_gtin = params.gtin;

      // 4. Optional AI Evaluate
      if (cfg.claude.enabled && cfg.claude.api_key) {
        const aiEngine = new AIVerdictEngine(cfg.claude);
        qcResult = await aiEngine.resolveQCResult(qcResult, ejdData, wmData);
      }

      return {
        ejdData,
        walmartData: wmData,
        qcResult,
      };
    }
  );

  // ── 4. Batch Orchestrator ──
  ipcMain.handle('batch:start', async (_, items: InputItem[]) => {
    return await orchestrator.startBatch(items);
  });

  ipcMain.handle('batch:pause', () => {
    orchestrator.pause();
    return true;
  });

  ipcMain.handle('batch:resume', () => {
    orchestrator.resume();
    return true;
  });

  ipcMain.handle('batch:stop', () => {
    orchestrator.stop();
    return true;
  });

  ipcMain.handle('batch:get-status', () => {
    return orchestrator.getStatus();
  });

  ipcMain.handle('batch:get-results', () => {
    return orchestrator.getResults();
  });

  // ── 5. Exporters ──
  ipcMain.handle(
    'export:excel',
    async (
      _,
      results: QCResult[],
      outputPath: string,
      options?: { includeKpiSummary?: boolean; selectedColumns?: string[] }
    ) => {
      return await ExportEngine.exportToExcel(results, outputPath, options);
    }
  );

  ipcMain.handle(
    'export:csv',
    async (_, results: QCResult[], outputPath: string, selectedColumns?: string[]) => {
      return ExportEngine.exportToCsv(results, outputPath, selectedColumns);
    }
  );

  ipcMain.handle('export:json', async (_, results: QCResult[], outputPath: string) => {
    return ExportEngine.exportToJson(results, outputPath);
  });

  ipcMain.handle('export:markdown', async (_, results: QCResult[], outputPath: string) => {
    return ExportEngine.exportToMarkdown(results, outputPath);
  });

  // ── 6. Logs ──
  ipcMain.handle('logs:get', () => {
    return logger.getLogs();
  });

  ipcMain.handle('logs:clear', () => {
    logger.clearScreen();
    return true;
  });

  ipcMain.handle('logs:purge-disk', () => {
    return logger.purgeDiskLogs();
  });

  ipcMain.handle('logs:export', (_, targetPath: string) => {
    return logger.exportLogs(targetPath);
  });

  // ── 7. AI Usage Accounting ──
  ipcMain.handle('ai:get-usage', () => {
    return AIVerdictEngine.getUsageStats();
  });

  ipcMain.handle('ai:reset-usage', () => {
    return AIVerdictEngine.resetUsage();
  });

  // ── 8. System Dialogs & Shell ──
  ipcMain.handle('dialog:open-file', async (_, options?: any) => {
    const res = await dialog.showOpenDialog(options || { properties: ['openFile'] });
    return res.filePaths[0] || null;
  });

  ipcMain.handle('dialog:save-file', async (_, options?: any) => {
    const res = await dialog.showSaveDialog(options || {});
    return res.filePath || null;
  });

  ipcMain.handle('dialog:open-directory', async () => {
    const res = await dialog.showOpenDialog({ properties: ['openDirectory'] });
    return res.filePaths[0] || null;
  });

  ipcMain.handle('fs:read-file', async (_, filePath: string) => {
    try {
      const fsModule = await import('node:fs');
      return fsModule.readFileSync(filePath, 'utf8');
    } catch (e: any) {
      return null;
    }
  });

  ipcMain.handle('fs:write-file', async (_, filePath: string, content: string) => {
    try {
      const fsModule = await import('node:fs');
      fsModule.writeFileSync(filePath, content, 'utf8');
      return true;
    } catch (e: any) {
      return false;
    }
  });

  ipcMain.handle('shell:open-path', async (_, filePath: string) => {
    return await shell.openPath(filePath);
  });
}
