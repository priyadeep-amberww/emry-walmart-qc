import React from 'react';
import { CheckCircle2, AlertCircle, Clock, Zap, Store, ShoppingBag } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const StatusBar: React.FC = () => {
  const { batchStatus, statusMessage, config } = useApp();

  const progressPercent =
    batchStatus.total > 0 ? Math.round((batchStatus.current / batchStatus.total) * 100) : 0;

  return (
    <footer className="bg-surface-900 border-t border-surface-800 px-4 py-2 flex items-center justify-between text-xs text-slate-300 select-none shrink-0 font-mono shadow-inner">
      {/* Left: Session Indicators */}
      <div className="flex items-center space-x-4">
        {/* EJD Status */}
        <div className="flex items-center space-x-1.5">
          <Store className="w-3.5 h-3.5 text-brand-400" />
          <span className="text-slate-400">EJD:</span>
          <span className="flex items-center text-emerald-400 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1 animate-pulse"></span>
            Store #{config.ejd.target_store_number || '34533'}
          </span>
        </div>

        <span className="text-slate-700">|</span>

        {/* Walmart API Status */}
        <div className="flex items-center space-x-1.5">
          <ShoppingBag className="w-3.5 h-3.5 text-blue-400" />
          <span className="text-slate-400">Walmart API:</span>
          <span className="flex items-center text-emerald-400 font-semibold">
            <span className="w-2 h-2 rounded-full bg-emerald-500 mr-1"></span>
            OAuth 2.0
          </span>
        </div>

        <span className="text-slate-700">|</span>

        {/* Status Message */}
        <div className="flex items-center space-x-1.5 text-slate-300 truncate max-w-md font-sans">
          <span>{statusMessage}</span>
        </div>
      </div>

      {/* Right: Batch Telemetry Metrics */}
      <div className="flex items-center space-x-4">
        {batchStatus.isRunning && (
          <>
            <div className="flex items-center space-x-1 text-slate-300">
              <Zap className="w-3.5 h-3.5 text-amber-400" />
              <span>{batchStatus.rate} SKU/min</span>
            </div>

            <div className="flex items-center space-x-1 text-slate-300">
              <Clock className="w-3.5 h-3.5 text-cyan-400" />
              <span>ETA: {batchStatus.eta}</span>
            </div>

            <div className="w-28 bg-surface-950 rounded-full h-2 overflow-hidden border border-surface-700">
              <div
                className="bg-gradient-to-r from-brand-500 to-emerald-500 h-full transition-all duration-300"
                style={{ width: `${progressPercent}%` }}
              ></div>
            </div>

            <span className="text-brand-300 font-bold">
              {batchStatus.current}/{batchStatus.total} ({progressPercent}%)
            </span>
          </>
        )}

        {!batchStatus.isRunning && batchStatus.total > 0 && (
          <span className="text-slate-400">
            Last Batch: <b className="text-slate-200">{batchStatus.total}</b> items processed
          </span>
        )}
      </div>
    </footer>
  );
};
