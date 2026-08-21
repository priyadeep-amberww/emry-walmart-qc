import React, { useMemo, useState } from 'react';
import {
  Terminal,
  Search,
  Trash2,
  Flame,
  Download,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Info,
  AlertTriangle,
  XCircle,
  Bug,
  Store,
  ShoppingBag,
  BrainCircuit,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { LiveEventPayload } from '../../electron/types/models';

export const LogsTab: React.FC = () => {
  const { liveEvents, clearLiveEvents } = useApp();

  const [activeFilter, setActiveFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(100);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [autoTail, setAutoTail] = useState<boolean>(true);
  const [statusMsg, setStatusMsg] = useState<string>('');

  // Counters
  const counts = useMemo(() => {
    const c = {
      ALL: liveEvents.length,
      INFO: 0,
      WARN: 0,
      ERROR: 0,
      DEBUG: 0,
      EJD: 0,
      WMT: 0,
      AI: 0,
    };
    liveEvents.forEach((evt) => {
      if (evt.level === 'INFO') c.INFO++;
      if (evt.level === 'WARNING') c.WARN++;
      if (evt.level === 'ERROR') c.ERROR++;
      if (evt.level === 'DEBUG') c.DEBUG++;
      const tagUpper = evt.tag.toUpperCase();
      const msgUpper = evt.message.toUpperCase();
      if (tagUpper.includes('EJD') || msgUpper.includes('EJD')) c.EJD++;
      if (tagUpper.includes('WMT') || msgUpper.includes('WALMART') || msgUpper.includes('WMT')) c.WMT++;
      if (tagUpper.includes('AI') || msgUpper.includes('CLAUDE') || msgUpper.includes('AI')) c.AI++;
    });
    return c;
  }, [liveEvents]);

  // Filtered items
  const filteredEvents = useMemo(() => {
    return liveEvents.filter((evt) => {
      if (activeFilter === 'INFO' && evt.level !== 'INFO') return false;
      if (activeFilter === 'WARN' && evt.level !== 'WARNING') return false;
      if (activeFilter === 'ERROR' && evt.level !== 'ERROR') return false;
      if (activeFilter === 'DEBUG' && evt.level !== 'DEBUG') return false;

      const tagUpper = evt.tag.toUpperCase();
      const msgUpper = evt.message.toUpperCase();
      if (activeFilter === 'EJD' && !tagUpper.includes('EJD') && !msgUpper.includes('EJD')) return false;
      if (activeFilter === 'WMT' && !tagUpper.includes('WMT') && !msgUpper.includes('WALMART') && !msgUpper.includes('WMT')) return false;
      if (activeFilter === 'AI' && !tagUpper.includes('AI') && !msgUpper.includes('CLAUDE') && !msgUpper.includes('AI')) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${evt.timestamp} ${evt.level} ${evt.tag} ${evt.message}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [liveEvents, activeFilter, searchQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredEvents.length / pageSize));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedEvents = useMemo(() => {
    const start = (validPage - 1) * pageSize;
    return filteredEvents.slice(start, start + pageSize);
  }, [filteredEvents, validPage, pageSize]);

  const handleClearScreen = () => {
    clearLiveEvents();
    setStatusMsg('Screen logs cleared.');
  };

  const handlePurgeDiskLogs = async () => {
    if (!window.electronAPI) return;
    const confirm = window.confirm('Are you sure you want to permanently delete all log files from disk (~/.walmart_emry_qc/logs)?');
    if (!confirm) return;

    const res = await window.electronAPI.purgeDiskLogs();
    if (res.error) {
      setStatusMsg(`❌ Error deleting disk logs: ${res.error}`);
    } else {
      setStatusMsg(`🔥 Deleted ${res.count} log files from disk.`);
    }
  };

  const handleExportLogs = async () => {
    if (!window.electronAPI) return;
    const now = new Date();
    const ts = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
    const savePath = await window.electronAPI.saveFileDialog({
      defaultPath: `Walmart_EJD_QC_Log_${ts}.txt`,
      filters: [{ name: 'Log & Text Files', extensions: ['txt', 'log'] }],
    });

    if (savePath) {
      const ok = await window.electronAPI.exportLogs(savePath);
      if (ok) {
        setStatusMsg(`💾 All logs saved to: ${savePath}`);
      } else {
        setStatusMsg('❌ Failed to save logs.');
      }
    }
  };

  return (
    <div className="flex flex-col h-full space-y-3 overflow-hidden">
      {/* ── 1. Top Filter Buttons Row ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-3 shadow-md flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => {
              setActiveFilter('ALL');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all border ${
              activeFilter === 'ALL'
                ? 'bg-brand-500 text-white border-brand-400 shadow-md shadow-brand-500/20'
                : 'bg-surface-800 text-slate-300 border-surface-700 hover:bg-surface-700'
            }`}
          >
            ALL ({counts.ALL})
          </button>

          <button
            onClick={() => {
              setActiveFilter('INFO');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-all border ${
              activeFilter === 'INFO'
                ? 'bg-sky-600 text-white border-sky-500'
                : 'bg-surface-800 text-sky-400 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <Info className="w-3.5 h-3.5" />
            <span>INFO ({counts.INFO})</span>
          </button>

          <button
            onClick={() => {
              setActiveFilter('WARN');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-all border ${
              activeFilter === 'WARN'
                ? 'bg-amber-600 text-white border-amber-500'
                : 'bg-surface-800 text-amber-400 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>WARN ({counts.WARN})</span>
          </button>

          <button
            onClick={() => {
              setActiveFilter('ERROR');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-all border ${
              activeFilter === 'ERROR'
                ? 'bg-rose-600 text-white border-rose-500'
                : 'bg-surface-800 text-rose-400 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>ERROR ({counts.ERROR})</span>
          </button>

          <button
            onClick={() => {
              setActiveFilter('DEBUG');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-all border ${
              activeFilter === 'DEBUG'
                ? 'bg-slate-600 text-white border-slate-500'
                : 'bg-surface-800 text-slate-400 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <Bug className="w-3.5 h-3.5" />
            <span>DEBUG ({counts.DEBUG})</span>
          </button>

          <button
            onClick={() => {
              setActiveFilter('EJD');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-all border ${
              activeFilter === 'EJD'
                ? 'bg-brand-600 text-white border-brand-500'
                : 'bg-surface-800 text-brand-300 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <Store className="w-3.5 h-3.5" />
            <span>EJD ({counts.EJD})</span>
          </button>

          <button
            onClick={() => {
              setActiveFilter('WMT');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-all border ${
              activeFilter === 'WMT'
                ? 'bg-purple-600 text-white border-purple-500'
                : 'bg-surface-800 text-purple-300 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>WMT ({counts.WMT})</span>
          </button>

          <button
            onClick={() => {
              setActiveFilter('AI');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1 transition-all border ${
              activeFilter === 'AI'
                ? 'bg-indigo-600 text-white border-indigo-500'
                : 'bg-surface-800 text-indigo-300 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <BrainCircuit className="w-3.5 h-3.5" />
            <span>AI ({counts.AI})</span>
          </button>
        </div>

        {/* Search & Page Size */}
        <div className="flex items-center space-x-3">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              placeholder="Search log entries..."
              className="pl-8 pr-3 py-1.5 bg-surface-950 border border-surface-700 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-brand-500 w-48 font-mono"
            />
          </div>

          <select
            value={pageSize}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setCurrentPage(1);
            }}
            className="bg-surface-950 border border-surface-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none font-mono"
          >
            <option value={50}>50 / page</option>
            <option value={100}>100 / page</option>
            <option value={250}>250 / page</option>
            <option value={500}>500 / page</option>
            <option value={999999}>All</option>
          </select>
        </div>
      </div>

      {/* ── 2. Console Terminal ── */}
      <div className="bg-surface-950 border border-surface-800 rounded-xl shadow-md flex-1 p-4 overflow-auto font-mono text-xs space-y-1.5">
        {paginatedEvents.map((evt, idx) => {
          let badgeColor = 'bg-slate-800 text-slate-300 border-slate-700';
          let textColor = 'text-slate-200';

          if (evt.level === 'INFO') {
            badgeColor = 'bg-sky-500/10 text-sky-400 border-sky-500/30';
            textColor = 'text-sky-200';
          } else if (evt.level === 'WARNING') {
            badgeColor = 'bg-amber-500/10 text-amber-400 border-amber-500/30';
            textColor = 'text-amber-200';
          } else if (evt.level === 'ERROR') {
            badgeColor = 'bg-rose-500/10 text-rose-400 border-rose-500/30';
            textColor = 'text-rose-200';
          } else if (evt.level === 'SUCCESS') {
            badgeColor = 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30';
            textColor = 'text-emerald-200';
          } else if (evt.level === 'DEBUG') {
            badgeColor = 'bg-slate-800 text-slate-400 border-slate-700';
            textColor = 'text-slate-400';
          }

          return (
            <div key={idx} className="flex items-start space-x-2 leading-relaxed hover:bg-surface-900/60 px-1 py-0.5 rounded">
              <span className="text-slate-500 select-none">[{evt.timestamp}]</span>
              <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${badgeColor}`}>
                {evt.tag}
              </span>
              <span className={`flex-1 break-all ${textColor}`}>{evt.message}</span>
            </div>
          );
        })}

        {paginatedEvents.length === 0 && (
          <div className="p-12 text-center text-slate-600 font-sans text-xs">
            No log entries match the current filter or search criteria.
          </div>
        )}
      </div>

      {/* ── 3. Bottom Toolbar & Actions ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-3 shadow-md flex flex-wrap items-center justify-between gap-3 shrink-0 font-mono text-xs">
        {/* Pagination */}
        <div className="flex items-center space-x-1.5">
          <button
            onClick={() => setCurrentPage(1)}
            disabled={validPage === 1}
            className="p-1 rounded bg-surface-800 hover:bg-surface-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed border border-surface-700"
            title="First Page"
          >
            <ChevronsLeft className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            disabled={validPage === 1}
            className="p-1 rounded bg-surface-800 hover:bg-surface-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed border border-surface-700"
            title="Previous Page"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <span className="px-3 font-bold text-brand-400">
            Page {validPage} of {totalPages} ({filteredEvents.length} entries)
          </span>

          <button
            onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            disabled={validPage >= totalPages}
            className="p-1 rounded bg-surface-800 hover:bg-surface-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed border border-surface-700"
            title="Next Page"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            onClick={() => setCurrentPage(totalPages)}
            disabled={validPage >= totalPages}
            className="p-1 rounded bg-surface-800 hover:bg-surface-700 text-slate-300 disabled:opacity-40 disabled:cursor-not-allowed border border-surface-700"
            title="Last Page"
          >
            <ChevronsRight className="w-4 h-4" />
          </button>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-2">
          {statusMsg && <span className="text-brand-300 font-sans text-xs mr-2">{statusMsg}</span>}

          <button
            onClick={handleClearScreen}
            className="px-3 py-1.5 bg-surface-800 hover:bg-surface-700 text-slate-300 hover:text-white rounded-lg border border-surface-700 flex items-center gap-1.5 transition-colors font-sans"
            title="Clear current screen logs"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Screen (1-Click)</span>
          </button>

          <button
            onClick={handlePurgeDiskLogs}
            className="px-3 py-1.5 bg-rose-950 hover:bg-rose-900 text-rose-300 rounded-lg border border-rose-800/60 flex items-center gap-1.5 transition-colors font-sans"
            title="Purge persistent log files from disk"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Delete Disk Log Files</span>
          </button>

          <button
            onClick={handleExportLogs}
            className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg flex items-center gap-1.5 transition-colors font-bold font-sans shadow-sm"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export Logs...</span>
          </button>
        </div>
      </div>
    </div>
  );
};
