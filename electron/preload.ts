import { contextBridge, ipcRenderer } from 'electron';
import { AppConfig, ClaudeCredentials, EJDCredentials, WalmartCredentials } from './types/config';
import { BatchProgressPayload, InputItem, LiveEventPayload, QCResult } from './types/models';

export const electronAPI = {
  // Configuration & Vault
  getConfig: (): Promise<AppConfig> => ipcRenderer.invoke('config:get'),
  saveConfig: (config: AppConfig): Promise<boolean> => ipcRenderer.invoke('config:save', config),
  loadVault: (): Promise<{ ejd: EJDCredentials; walmart: WalmartCredentials; claude: ClaudeCredentials }> =>
    ipcRenderer.invoke('vault:load'),
  saveVault: (creds: {
    ejd?: Partial<EJDCredentials>;
    walmart?: Partial<WalmartCredentials>;
    claude?: Partial<ClaudeCredentials>;
  }): Promise<boolean> => ipcRenderer.invoke('vault:save', creds),
  clearVault: (): Promise<boolean> => ipcRenderer.invoke('vault:clear'),

  // Connection Testers
  testEjdConnection: (creds: EJDCredentials, headless: boolean = true): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke('ejd:test-connection', creds, headless),
  testWalmartConnection: (creds: WalmartCredentials): Promise<{ success: boolean; message: string }> =>
    ipcRenderer.invoke('walmart:test-connection', creds),

  // Sandbox Debugger
  runSandbox: (params: {
    refId: string;
    asin: string;
    itemId: string;
    upc: string;
    gtin: string;
    config?: AppConfig;
  }): Promise<{ ejdData: any; walmartData: any; qcResult: QCResult }> =>
    ipcRenderer.invoke('sandbox:run', params),

  // Batch Orchestrator
  startBatch: (items: InputItem[]): Promise<boolean> => ipcRenderer.invoke('batch:start', items),
  pauseBatch: (): Promise<boolean> => ipcRenderer.invoke('batch:pause'),
  resumeBatch: (): Promise<boolean> => ipcRenderer.invoke('batch:resume'),
  stopBatch: (): Promise<boolean> => ipcRenderer.invoke('batch:stop'),
  getBatchStatus: (): Promise<any> => ipcRenderer.invoke('batch:get-status'),
  getBatchResults: (): Promise<QCResult[]> => ipcRenderer.invoke('batch:get-results'),

  // Export
  exportExcel: (
    results: QCResult[],
    outputPath: string,
    options?: { includeKpiSummary?: boolean; selectedColumns?: string[] }
  ): Promise<boolean> => ipcRenderer.invoke('export:excel', results, outputPath, options),
  exportCsv: (results: QCResult[], outputPath: string, selectedColumns?: string[]): Promise<boolean> =>
    ipcRenderer.invoke('export:csv', results, outputPath, selectedColumns),
  exportJson: (results: QCResult[], outputPath: string): Promise<boolean> =>
    ipcRenderer.invoke('export:json', results, outputPath),
  exportMarkdown: (results: QCResult[], outputPath: string): Promise<boolean> =>
    ipcRenderer.invoke('export:markdown', results, outputPath),

  // Logs
  getLogs: (): Promise<LiveEventPayload[]> => ipcRenderer.invoke('logs:get'),
  clearLogs: (): Promise<boolean> => ipcRenderer.invoke('logs:clear'),
  purgeDiskLogs: (): Promise<{ count: number; error?: string }> => ipcRenderer.invoke('logs:purge-disk'),
  exportLogs: (targetPath: string): Promise<boolean> => ipcRenderer.invoke('logs:export', targetPath),

  // AI Usage
  getAiUsage: (): Promise<any> => ipcRenderer.invoke('ai:get-usage'),
  resetAiUsage: (): Promise<boolean> => ipcRenderer.invoke('ai:reset-usage'),

  // Dialogs & Shell
  openFileDialog: (options?: any): Promise<string | null> => ipcRenderer.invoke('dialog:open-file', options),
  saveFileDialog: (options?: any): Promise<string | null> => ipcRenderer.invoke('dialog:save-file', options),
  openDirectoryDialog: (): Promise<string | null> => ipcRenderer.invoke('dialog:open-directory'),
  openPath: (filePath: string): Promise<string> => ipcRenderer.invoke('shell:open-path', filePath),
  readFile: (filePath: string): Promise<string | null> => ipcRenderer.invoke('fs:read-file', filePath),
  writeFile: (filePath: string, content: string): Promise<boolean> => ipcRenderer.invoke('fs:write-file', filePath, content),

  // Event Listeners
  onLogEvent: (callback: (event: LiveEventPayload) => void) => {
    const handler = (_: any, data: LiveEventPayload) => callback(data);
    ipcRenderer.on('log-event', handler);
    return () => ipcRenderer.removeListener('log-event', handler);
  },
  onBatchStarted: (callback: (data: { total: number }) => void) => {
    const handler = (_: any, data: any) => callback(data);
    ipcRenderer.on('batch-started', handler);
    return () => ipcRenderer.removeListener('batch-started', handler);
  },
  onBatchProgress: (callback: (data: BatchProgressPayload) => void) => {
    const handler = (_: any, data: BatchProgressPayload) => callback(data);
    ipcRenderer.on('batch-progress', handler);
    return () => ipcRenderer.removeListener('batch-progress', handler);
  },
  onQcResultReady: (callback: (data: QCResult) => void) => {
    const handler = (_: any, data: QCResult) => callback(data);
    ipcRenderer.on('qc-result-ready', handler);
    return () => ipcRenderer.removeListener('qc-result-ready', handler);
  },
  onBatchPaused: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('batch-paused', handler);
    return () => ipcRenderer.removeListener('batch-paused', handler);
  },
  onBatchResumed: (callback: () => void) => {
    const handler = () => callback();
    ipcRenderer.on('batch-resumed', handler);
    return () => ipcRenderer.removeListener('batch-resumed', handler);
  },
  onBatchFinished: (callback: (data: { results: QCResult[] }) => void) => {
    const handler = (_: any, data: any) => callback(data);
    ipcRenderer.on('batch-finished', handler);
    return () => ipcRenderer.removeListener('batch-finished', handler);
  },
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
