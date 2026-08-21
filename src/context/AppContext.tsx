import React, { createContext, useContext, useEffect, useState } from 'react';
import { AppConfig, DEFAULT_CONFIG } from '../../electron/types/config';
import { BatchProgressPayload, InputItem, LiveEventPayload, QCResult } from '../../electron/types/models';

export type TabKey =
  | 'BATCH UPLOAD'
  | 'TELEMETRY'
  | 'OUTPUT'
  | 'EXPORT'
  | 'LOGS'
  | 'SANDBOX'
  | 'AI USAGE'
  | 'CREDENTIALS'
  | 'SETTINGS';

interface AppContextType {
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  config: AppConfig;
  updateConfig: (cfg: AppConfig) => Promise<boolean>;
  reloadConfig: () => Promise<void>;

  batchItems: InputItem[];
  setBatchItems: (items: InputItem[]) => void;
  qcResults: QCResult[];
  addQcResult: (res: QCResult) => void;
  setQcResults: (results: QCResult[]) => void;
  clearQcResults: () => void;

  batchStatus: {
    isRunning: boolean;
    isPaused: boolean;
    current: number;
    total: number;
    rate: number;
    eta: string;
    passes: number;
    fails: number;
    reviews: number;
  };
  liveEvents: LiveEventPayload[];
  clearLiveEvents: () => void;

  statusMessage: string;
  setStatusMessage: (msg: string) => void;

  startBatch: (items: InputItem[]) => Promise<boolean>;
  pauseBatch: () => Promise<boolean>;
  resumeBatch: () => Promise<boolean>;
  stopBatch: () => Promise<boolean>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeTab, setActiveTab] = useState<TabKey>('BATCH UPLOAD');
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);

  const [batchItems, setBatchItems] = useState<InputItem[]>([]);
  const [qcResults, setQcResults] = useState<QCResult[]>([]);
  const [liveEvents, setLiveEvents] = useState<LiveEventPayload[]>([]);
  const [statusMessage, setStatusMessage] = useState<string>('Ready for QC inspection');

  const [batchStatus, setBatchStatus] = useState({
    isRunning: false,
    isPaused: false,
    current: 0,
    total: 0,
    rate: 0,
    eta: '00:00',
    passes: 0,
    fails: 0,
    reviews: 0,
  });

  const reloadConfig = async () => {
    if (window.electronAPI) {
      try {
        const cfg = await window.electronAPI.getConfig();
        if (cfg) setConfig(cfg);
      } catch (err) {
        console.error('Failed to load config:', err);
      }
    }
  };

  useEffect(() => {
    reloadConfig();
  }, []);

  // Listen to IPC events from Electron Main
  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubLog = window.electronAPI.onLogEvent((event) => {
      setLiveEvents((prev) => [...prev.slice(-3000), event]);
    });

    const unsubStarted = window.electronAPI.onBatchStarted(({ total }) => {
      setBatchStatus((prev) => ({
        ...prev,
        isRunning: true,
        isPaused: false,
        current: 0,
        total,
        passes: 0,
        fails: 0,
        reviews: 0,
      }));
      setStatusMessage(`Running batch (0/${total})...`);
    });

    const unsubProgress = window.electronAPI.onBatchProgress((progress: BatchProgressPayload) => {
      setBatchStatus((prev) => ({
        ...prev,
        current: progress.current,
        total: progress.total,
        rate: progress.rate,
        eta: progress.eta,
        passes: progress.passes,
        fails: progress.fails,
        reviews: progress.reviews,
      }));
      setStatusMessage(
        `Processing (${progress.current}/${progress.total}) — Speed: ${progress.rate} SKU/min — ETA: ${progress.eta}`
      );
    });

    const unsubQcResult = window.electronAPI.onQcResultReady((res: QCResult) => {
      setQcResults((prev) => {
        // Prevent duplicate results by reference_id
        if (prev.some((r) => r.reference_id === res.reference_id)) {
          return prev;
        }
        return [...prev, res];
      });
    });

    const unsubPaused = window.electronAPI.onBatchPaused(() => {
      setBatchStatus((prev) => ({ ...prev, isPaused: true }));
      setStatusMessage('Batch execution paused');
    });

    const unsubResumed = window.electronAPI.onBatchResumed(() => {
      setBatchStatus((prev) => ({ ...prev, isPaused: false }));
      setStatusMessage('Batch execution resumed');
    });

    const unsubFinished = window.electronAPI.onBatchFinished(({ results }) => {
      setBatchStatus((prev) => ({ ...prev, isRunning: false, isPaused: false }));
      if (results && results.length > 0) {
        setQcResults(results);
      }
      setStatusMessage('Batch completed successfully');
    });

    return () => {
      unsubLog();
      unsubStarted();
      unsubProgress();
      unsubQcResult();
      unsubPaused();
      unsubResumed();
      unsubFinished();
    };
  }, []);

  const updateConfig = async (cfg: AppConfig): Promise<boolean> => {
    setConfig(cfg);
    if (window.electronAPI) {
      return await window.electronAPI.saveConfig(cfg);
    }
    return true;
  };

  const addQcResult = (res: QCResult) => {
    setQcResults((prev) => [...prev, res]);
  };

  const clearQcResults = () => {
    setQcResults([]);
  };

  const clearLiveEvents = () => {
    setLiveEvents([]);
    if (window.electronAPI) {
      window.electronAPI.clearLogs();
    }
  };

  const startBatch = async (items: InputItem[]): Promise<boolean> => {
    if (!window.electronAPI) return false;
    setBatchItems(items);
    setQcResults([]);
    return await window.electronAPI.startBatch(items);
  };

  const pauseBatch = async (): Promise<boolean> => {
    if (!window.electronAPI) return false;
    return await window.electronAPI.pauseBatch();
  };

  const resumeBatch = async (): Promise<boolean> => {
    if (!window.electronAPI) return false;
    return await window.electronAPI.resumeBatch();
  };

  const stopBatch = async (): Promise<boolean> => {
    if (!window.electronAPI) return false;
    return await window.electronAPI.stopBatch();
  };

  return (
    <AppContext.Provider
      value={{
        activeTab,
        setActiveTab,
        config,
        updateConfig,
        reloadConfig,
        batchItems,
        setBatchItems,
        qcResults,
        addQcResult,
        setQcResults,
        clearQcResults,
        batchStatus,
        liveEvents,
        clearLiveEvents,
        statusMessage,
        setStatusMessage,
        startBatch,
        pauseBatch,
        resumeBatch,
        stopBatch,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
