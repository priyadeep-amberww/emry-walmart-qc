import React from 'react';
import {
  UploadCloud,
  Activity,
  TableProperties,
  Download,
  Terminal,
  Cpu,
  BrainCircuit,
  KeyRound,
  SlidersHorizontal,
  Sun,
  Moon,
  ShieldCheck
} from 'lucide-react';
import { useApp, TabKey } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';

interface TabItem {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
}

export const Navbar: React.FC = () => {
  const { activeTab, setActiveTab, batchStatus, qcResults, batchItems } = useApp();
  const { theme, toggleTheme } = useTheme();

  const tabs: TabItem[] = [
    { key: 'BATCH UPLOAD', label: 'BATCH UPLOAD', icon: UploadCloud, badge: batchItems.length > 0 ? batchItems.length : undefined },
    { key: 'TELEMETRY', label: 'TELEMETRY', icon: Activity, badge: batchStatus.isRunning ? 'LIVE' : undefined },
    { key: 'OUTPUT', label: 'OUTPUT', icon: TableProperties, badge: qcResults.length > 0 ? qcResults.length : undefined },
    { key: 'EXPORT', label: 'EXPORT', icon: Download },
    { key: 'LOGS', label: 'LOGS', icon: Terminal },
    { key: 'SANDBOX', label: 'SANDBOX', icon: Cpu },
    { key: 'AI USAGE', label: 'AI USAGE', icon: BrainCircuit },
    { key: 'CREDENTIALS', label: 'CREDENTIALS', icon: KeyRound },
    { key: 'SETTINGS', label: 'SETTINGS', icon: SlidersHorizontal },
  ];

  return (
    <header className="bg-surface-900 border-b border-surface-800 select-none shadow-md shrink-0">
      {/* Top Header Row */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-surface-800/60">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-brand-500 to-blue-700 flex items-center justify-center shadow-md">
            <ShieldCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-wide text-slate-100 flex items-center gap-2">
              <span>WALMART × EMERY JENSEN DISTRIBUTION (EJD)</span>
              <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-brand-500/20 text-brand-400 border border-brand-500/30">
                Automated QC v2.0
              </span>
            </h1>
            <p className="text-[11px] text-slate-400">
              Active Store: <span className="text-brand-300 font-semibold">Store #34533 (Amber Worldwide LLC)</span>
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-3">
          {/* Quick Metrics Header Pill */}
          {qcResults.length > 0 && (
            <div className="flex items-center space-x-2 bg-surface-950/80 px-3 py-1 rounded-full border border-surface-700 text-xs font-mono">
              <span className="text-slate-400 font-semibold">BATCH:</span>
              <span className="text-pass-text font-bold">✓ {qcResults.filter((r) => r.overall_verdict === 'PASS').length}</span>
              <span className="text-slate-600">|</span>
              <span className="text-fail-text font-bold">✗ {qcResults.filter((r) => r.overall_verdict === 'FAIL').length}</span>
              <span className="text-slate-600">|</span>
              <span className="text-review-text font-bold">⚠ {qcResults.filter((r) => r.overall_verdict === 'MANUAL_REVIEW').length}</span>
            </div>
          )}

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className="p-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-300 hover:text-white transition-colors border border-surface-700"
            title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`}
          >
            {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-slate-700" />}
          </button>
        </div>
      </div>

      {/* 9 Uppercase Navigation Tabs */}
      <nav className="flex items-center space-x-1 px-3 pt-1 overflow-x-auto">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex items-center space-x-2 px-3.5 py-2.5 text-xs font-bold tracking-wider rounded-t-lg transition-all border-t-2 relative ${
                isActive
                  ? 'bg-surface-950 text-brand-400 border-brand-400 shadow-inner'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-surface-800/60 border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-brand-400' : 'text-slate-400'}`} />
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono font-bold ${
                    tab.badge === 'LIVE'
                      ? 'bg-red-500/20 text-red-400 animate-pulse border border-red-500/40'
                      : isActive
                      ? 'bg-brand-500/20 text-brand-300'
                      : 'bg-surface-800 text-slate-400'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
