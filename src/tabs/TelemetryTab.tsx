import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Square,
  Activity,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Zap,
  Clock,
  ArrowRight,
  Trash2,
  Radio,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { KpiCard } from '../components/KpiCard';

export const TelemetryTab: React.FC = () => {
  const {
    batchStatus,
    batchItems,
    startBatch,
    pauseBatch,
    resumeBatch,
    stopBatch,
    liveEvents,
    clearLiveEvents,
    setActiveTab,
  } = useApp();

  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const streamEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (autoScroll && streamEndRef.current) {
      streamEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [liveEvents, autoScroll]);

  const progressPercent =
    batchStatus.total > 0 ? Math.round((batchStatus.current / batchStatus.total) * 100) : 0;

  const handleStart = () => {
    if (batchItems.length > 0) {
      startBatch(batchItems);
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto pr-1">
      {/* ── 1. Batch Execution Controls ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0">
        <h2 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3 flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-brand-400" />
            <span>Batch Execution Controls</span>
          </span>
          <span className="text-xs font-mono">
            Status:{' '}
            <b
              className={
                batchStatus.isRunning
                  ? 'text-emerald-400 animate-pulse'
                  : batchStatus.isPaused
                  ? 'text-amber-400'
                  : 'text-slate-400'
              }
            >
              {batchStatus.isRunning ? 'RUNNING' : batchStatus.isPaused ? 'PAUSED' : 'IDLE'}
            </b>
          </span>
        </h2>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {/* Start Button */}
          <button
            onClick={handleStart}
            disabled={batchStatus.isRunning || batchItems.length === 0}
            className={`h-12 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${
              batchStatus.isRunning || batchItems.length === 0
                ? 'bg-surface-800 text-slate-500 border border-surface-700 cursor-not-allowed'
                : 'bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white shadow-emerald-500/20 active:scale-95'
            }`}
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Start Batch QC</span>
          </button>

          {/* Pause Button */}
          <button
            onClick={pauseBatch}
            disabled={!batchStatus.isRunning || batchStatus.isPaused}
            className={`h-12 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-all ${
              !batchStatus.isRunning || batchStatus.isPaused
                ? 'bg-surface-800 text-slate-500 border border-surface-700 cursor-not-allowed'
                : 'bg-amber-600 hover:bg-amber-500 text-white shadow-amber-500/20 active:scale-95'
            }`}
          >
            <Pause className="w-5 h-5 fill-current" />
            <span>Pause</span>
          </button>

          {/* Resume Button */}
          <button
            onClick={resumeBatch}
            disabled={!batchStatus.isPaused}
            className={`h-12 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-all ${
              !batchStatus.isPaused
                ? 'bg-surface-800 text-slate-500 border border-surface-700 cursor-not-allowed'
                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/20 active:scale-95'
            }`}
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Resume</span>
          </button>

          {/* Stop Button */}
          <button
            onClick={stopBatch}
            disabled={!batchStatus.isRunning && !batchStatus.isPaused}
            className={`h-12 px-4 rounded-xl font-extrabold text-sm flex items-center justify-center gap-2 shadow-md transition-all ${
              !batchStatus.isRunning && !batchStatus.isPaused
                ? 'bg-surface-800 text-slate-500 border border-surface-700 cursor-not-allowed'
                : 'bg-rose-700 hover:bg-rose-600 text-white shadow-rose-500/20 active:scale-95'
            }`}
          >
            <Square className="w-4 h-4 fill-current" />
            <span>Stop / Abort</span>
          </button>
        </div>
      </div>

      {/* ── 2. Live Metrics & KPI Dashboard ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 shrink-0">
        <KpiCard
          label="Total Items"
          value={batchStatus.total}
          subValue={`Queue: ${batchItems.length}`}
          accentColor="brand"
        />
        <KpiCard
          label="Pass Verdict"
          value={batchStatus.passes}
          subValue={batchStatus.total > 0 ? `${Math.round((batchStatus.passes / batchStatus.total) * 100)}%` : '0%'}
          accentColor="green"
          icon={CheckCircle2}
        />
        <KpiCard
          label="Fail Verdict"
          value={batchStatus.fails}
          subValue={batchStatus.total > 0 ? `${Math.round((batchStatus.fails / batchStatus.total) * 100)}%` : '0%'}
          accentColor="red"
          icon={XCircle}
        />
        <KpiCard
          label="Manual Review"
          value={batchStatus.reviews}
          subValue={batchStatus.total > 0 ? `${Math.round((batchStatus.reviews / batchStatus.total) * 100)}%` : '0%'}
          accentColor="amber"
          icon={AlertCircle}
        />
        <KpiCard
          label="Throughput Speed"
          value={`${batchStatus.rate}`}
          subValue="SKU / min"
          accentColor="purple"
          icon={Zap}
        />
        <KpiCard
          label="Estimated Time"
          value={batchStatus.eta}
          subValue="Remaining (ETA)"
          accentColor="brand"
          icon={Clock}
        />
      </div>

      {/* Progress Bar Container */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0 flex flex-col space-y-2">
        <div className="flex items-center justify-between text-xs font-mono">
          <span className="text-slate-300 font-bold flex items-center gap-1.5">
            <Radio className={`w-3.5 h-3.5 ${batchStatus.isRunning ? 'text-emerald-400 animate-pulse' : 'text-slate-500'}`} />
            <span>Overall Batch Progress</span>
          </span>
          <span className="text-brand-300 font-extrabold">
            {batchStatus.current} / {batchStatus.total} Completed ({progressPercent}%)
          </span>
        </div>
        <div className="w-full bg-surface-950 rounded-full h-3 overflow-hidden border border-surface-800">
          <div
            className="bg-gradient-to-r from-brand-500 via-teal-500 to-emerald-500 h-full transition-all duration-300 ease-out"
            style={{ width: `${progressPercent}%` }}
          ></div>
        </div>
      </div>

      {/* ── 3. Live QC Event Stream ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex-1 flex flex-col min-h-[260px] overflow-hidden">
        <div className="flex items-center justify-between mb-2.5 shrink-0">
          <h2 className="text-xs font-bold text-brand-400 uppercase tracking-wider flex items-center gap-2">
            <Activity className="w-4 h-4" />
            <span>Live QC Event Stream</span>
          </h2>

          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5 text-xs text-slate-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={autoScroll}
                onChange={(e) => setAutoScroll(e.target.checked)}
                className="rounded bg-surface-950 border-surface-700 text-brand-500 focus:ring-0"
              />
              <span>Auto-scroll</span>
            </label>

            <button
              onClick={clearLiveEvents}
              className="p-1 text-slate-400 hover:text-white rounded hover:bg-surface-800 transition-colors"
              title="Clear Stream"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto rounded-lg border border-surface-800 bg-surface-950 p-3 font-mono text-xs space-y-1">
          {liveEvents.map((evt, idx) => {
            let textColor = 'text-slate-300';
            if (evt.level === 'SUCCESS' || evt.tag === 'PASS') textColor = 'text-emerald-400 font-semibold';
            else if (evt.level === 'ERROR' || evt.tag === 'FAIL') textColor = 'text-rose-400 font-semibold';
            else if (evt.level === 'WARNING' || evt.tag === 'REVIEW') textColor = 'text-amber-400 font-semibold';
            else if (evt.tag === 'EJD') textColor = 'text-brand-300';
            else if (evt.tag === 'WMT') textColor = 'text-purple-300';

            return (
              <div key={idx} className="leading-relaxed hover:bg-surface-900/50 px-1 py-0.5 rounded">
                <span className="text-slate-500 font-bold mr-2">[{evt.timestamp}]</span>
                <span className="text-slate-400 font-extrabold mr-2">[{evt.tag}]</span>
                <span className={textColor}>{evt.message}</span>
              </div>
            );
          })}

          {liveEvents.length === 0 && (
            <div className="p-8 text-center text-slate-600 font-sans text-xs">
              Live events will stream here once batch execution begins.
            </div>
          )}
          <div ref={streamEndRef} />
        </div>

        {/* Bottom Switcher */}
        <div className="mt-3 pt-2 border-t border-surface-800 flex items-center justify-between">
          <span className="text-xs text-slate-400">
            {batchStatus.isRunning ? 'Processing SKU queue in background...' : 'Batch is currently idle.'}
          </span>

          <button
            onClick={() => setActiveTab('OUTPUT')}
            className="px-4 py-2 bg-surface-800 hover:bg-surface-700 text-brand-300 hover:text-white rounded-lg text-xs font-bold flex items-center gap-2 border border-surface-700 transition-colors shadow-sm"
          >
            <span>View Results Grid & Export</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
