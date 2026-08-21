import { AppConfig, ClaudeCredentials, EJDCredentials, WalmartCredentials } from '../../electron/types/config';
import { BatchProgressPayload, InputItem, LiveEventPayload, QCResult } from '../../electron/types/models';

declare global {
  interface Window {
    electronAPI: {
      getConfig: () => Promise<AppConfig>;
      saveConfig: (config: AppConfig) => Promise<boolean>;
      loadVault: () => Promise<{ ejd: EJDCredentials; walmart: WalmartCredentials; claude: ClaudeCredentials }>;
      saveVault: (creds: {
        ejd?: Partial<EJDCredentials>;
        walmart?: Partial<WalmartCredentials>;
        claude?: Partial<ClaudeCredentials>;
      }) => Promise<boolean>;
      clearVault: () => Promise<boolean>;

      testEjdConnection: (creds: EJDCredentials, headless?: boolean) => Promise<{ success: boolean; message: string }>;
      testWalmartConnection: (creds: WalmartCredentials) => Promise<{ success: boolean; message: string }>;

      runSandbox: (params: {
        refId: string;
        asin: string;
        itemId: string;
        upc: string;
        gtin: string;
        config?: AppConfig;
      }) => Promise<{ ejdData: any; walmartData: any; qcResult: QCResult }>;

      startBatch: (items: InputItem[]) => Promise<boolean>;
      pauseBatch: () => Promise<boolean>;
      resumeBatch: () => Promise<boolean>;
      stopBatch: () => Promise<boolean>;
      getBatchStatus: () => Promise<any>;
      getBatchResults: () => Promise<QCResult[]>;

      exportExcel: (
        results: QCResult[],
        outputPath: string,
        options?: { includeKpiSummary?: boolean; selectedColumns?: string[] }
      ) => Promise<boolean>;
      exportCsv: (results: QCResult[], outputPath: string, selectedColumns?: string[]) => Promise<boolean>;
      exportJson: (results: QCResult[], outputPath: string) => Promise<boolean>;
      exportMarkdown: (results: QCResult[], outputPath: string) => Promise<boolean>;

      getLogs: () => Promise<LiveEventPayload[]>;
      clearLogs: () => Promise<boolean>;
      purgeDiskLogs: () => Promise<{ count: number; error?: string }>;
      exportLogs: (targetPath: string) => Promise<boolean>;

      getAiUsage: () => Promise<any>;
      resetAiUsage: () => Promise<boolean>;

      openFileDialog: (options?: any) => Promise<string | null>;
      saveFileDialog: (options?: any) => Promise<string | null>;
      openDirectoryDialog: () => Promise<string | null>;
      openPath: (filePath: string) => Promise<string>;
      readFile: (filePath: string) => Promise<string | null>;
      writeFile: (filePath: string, content: string) => Promise<boolean>;

      onLogEvent: (callback: (event: LiveEventPayload) => void) => () => void;
      onBatchStarted: (callback: (data: { total: number }) => void) => () => void;
      onBatchProgress: (callback: (data: BatchProgressPayload) => void) => () => void;
      onQcResultReady: (callback: (data: QCResult) => void) => () => void;
      onBatchPaused: (callback: () => void) => () => void;
      onBatchResumed: (callback: () => void) => () => void;
      onBatchFinished: (callback: (data: { results: QCResult[] }) => void) => () => void;
    };
  }
}
