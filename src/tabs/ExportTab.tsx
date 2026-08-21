import React, { useState } from 'react';
import { Download, FileSpreadsheet, FileText, CheckCircle2, FolderOpen, ExternalLink, RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { EXPORT_COLUMNS } from '../types/constants';

interface ExportHistoryItem {
  timestamp: string;
  fileName: string;
  filePath: string;
  format: string;
  count: number;
}

export const ExportTab: React.FC = () => {
  const { qcResults } = useApp();

  const [format, setFormat] = useState<'excel' | 'csv' | 'json' | 'markdown'>('excel');
  const [scope, setScope] = useState<'ALL' | 'PASS' | 'FAIL' | 'MANUAL_REVIEW'>('ALL');
  const [destPath, setDestPath] = useState<string>('');
  const [selectedColumns, setSelectedColumns] = useState<string[]>(EXPORT_COLUMNS.map((c) => c.key));
  const [includeKpiSummary, setIncludeKpiSummary] = useState<boolean>(true);
  const [history, setHistory] = useState<ExportHistoryItem[]>([]);
  const [statusText, setStatusText] = useState<string>('');
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const totalCount = qcResults.length;
  const passCount = qcResults.filter((r) => r.overall_verdict === 'PASS').length;
  const failCount = qcResults.filter((r) => r.overall_verdict === 'FAIL').length;
  const reviewCount = qcResults.filter((r) => r.overall_verdict === 'MANUAL_REVIEW').length;

  const handleBrowseDestination = async () => {
    if (!window.electronAPI) return;
    const now = new Date();
    const ts = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);

    let ext = 'xlsx';
    let filterName = 'Excel Workbook';
    if (format === 'csv') {
      ext = 'csv';
      filterName = 'CSV File';
    } else if (format === 'json') {
      ext = 'json';
      filterName = 'JSON File';
    } else if (format === 'markdown') {
      ext = 'md';
      filterName = 'Markdown File';
    }

    const defaultName = `Walmart_EJD_QC_Report_${ts}.${ext}`;
    const selected = await window.electronAPI.saveFileDialog({
      defaultPath: defaultName,
      filters: [{ name: filterName, extensions: [ext] }],
    });

    if (selected) {
      setDestPath(selected);
    }
  };

  const handleToggleAllColumns = (checked: boolean) => {
    if (checked) {
      setSelectedColumns(EXPORT_COLUMNS.map((c) => c.key));
    } else {
      setSelectedColumns([]);
    }
  };

  const handleToggleColumn = (key: string) => {
    setSelectedColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
  };

  const handleExecuteExport = async () => {
    if (qcResults.length === 0) {
      setStatusText('⚠️ No QC results available to export. Run a batch or sandbox first.');
      return;
    }

    let targetPath = destPath.trim();
    if (!targetPath) {
      // Auto-generate path
      const now = new Date();
      const ts = now.toISOString().replace(/[-:T]/g, '').slice(0, 14);
      let ext = format === 'excel' ? 'xlsx' : format === 'csv' ? 'csv' : format === 'json' ? 'json' : 'md';
      targetPath = `Walmart_EJD_QC_Report_${ts}.${ext}`;
    }

    // Filter by Scope
    let itemsToExport = qcResults;
    if (scope === 'PASS') itemsToExport = qcResults.filter((r) => r.overall_verdict === 'PASS');
    else if (scope === 'FAIL') itemsToExport = qcResults.filter((r) => r.overall_verdict === 'FAIL');
    else if (scope === 'MANUAL_REVIEW') itemsToExport = qcResults.filter((r) => r.overall_verdict === 'MANUAL_REVIEW');

    if (itemsToExport.length === 0) {
      setStatusText(`⚠️ No records matched the scope filter: '${scope}'`);
      return;
    }

    setIsExporting(true);
    setStatusText('Generating export report...');

    try {
      let ok = false;
      if (format === 'excel') {
        ok = await window.electronAPI.exportExcel(itemsToExport, targetPath, {
          includeKpiSummary,
          selectedColumns,
        });
      } else if (format === 'csv') {
        ok = await window.electronAPI.exportCsv(itemsToExport, targetPath, selectedColumns);
      } else if (format === 'json') {
        ok = await window.electronAPI.exportJson(itemsToExport, targetPath);
      } else if (format === 'markdown') {
        ok = await window.electronAPI.exportMarkdown(itemsToExport, targetPath);
      }

      if (ok) {
        setStatusText(`✅ Successfully exported ${itemsToExport.length} records to ${targetPath}`);
        const fileName = targetPath.split(/[\\/]/).pop() || targetPath;
        setHistory((prev) => [
          {
            timestamp: new Date().toLocaleTimeString(),
            fileName,
            filePath: targetPath,
            format: format.toUpperCase(),
            count: itemsToExport.length,
          },
          ...prev,
        ]);
      } else {
        setStatusText('❌ Export failed. Check logs for details.');
      }
    } catch (err: any) {
      setStatusText(`❌ Export error: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  const handleOpenFile = (pathStr: string) => {
    if (window.electronAPI) {
      window.electronAPI.openPath(pathStr);
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto pr-1">
      {/* ── 1. Top Summary Banner ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-brand-500/20 text-brand-400 border border-brand-500/30 flex items-center justify-center">
            <Download className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-slate-100">Dedicated Export Center</h2>
            <p className="text-xs font-mono text-slate-400">
              In-Memory Data: <b className="text-slate-200">{totalCount}</b> records (
              <span className="text-emerald-400 font-bold">{passCount} PASS</span>,{' '}
              <span className="text-rose-400 font-bold">{failCount} FAIL</span>,{' '}
              <span className="text-amber-400 font-bold">{reviewCount} REVIEW</span>)
            </p>
          </div>
        </div>

        <button
          onClick={() => setStatusText('Refreshed in-memory records.')}
          className="px-3 py-1.5 bg-surface-800 hover:bg-surface-700 text-slate-300 text-xs font-semibold rounded-lg border border-surface-700 flex items-center gap-1.5 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Refresh</span>
        </button>
      </div>

      {/* ── 2. Export Configuration Card ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0 space-y-4">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">
          Export Parameters & Format
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Format Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-400">Export Format:</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as any)}
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-brand-500 font-mono"
            >
              <option value="excel">Excel Workbook (.xlsx) — Professional Colored Rows & KPI Summary</option>
              <option value="csv">Comma Separated Values (.csv) — Standard UTF-8 Data</option>
              <option value="json">Structured JSON (.json) — Full Raw Schema</option>
              <option value="markdown">Markdown Summary (.md) — Human-readable Audit Report</option>
            </select>
          </div>

          {/* Scope Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-400">Record Scope:</label>
            <select
              value={scope}
              onChange={(e) => setScope(e.target.value as any)}
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none focus:border-brand-500 font-mono"
            >
              <option value="ALL">All Records (PASS + FAIL + MANUAL_REVIEW)</option>
              <option value="PASS">PASS Only (Auto-Approved for Listing)</option>
              <option value="FAIL">FAIL Only (Rejected Items)</option>
              <option value="MANUAL_REVIEW">MANUAL_REVIEW Only (Needs Human Attention)</option>
            </select>
          </div>
        </div>

        {/* Destination Path */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-slate-400">Destination File Path:</label>
          <div className="flex items-center space-x-2">
            <input
              type="text"
              value={destPath}
              onChange={(e) => setDestPath(e.target.value)}
              placeholder="Click 'Browse...' to select destination file path..."
              className="flex-1 bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500 font-mono"
            />
            <button
              onClick={handleBrowseDestination}
              className="px-4 py-2.5 bg-surface-800 hover:bg-surface-700 text-brand-300 font-semibold text-xs rounded-lg border border-surface-700 transition-colors"
            >
              Browse...
            </button>
          </div>
        </div>
      </div>

      {/* ── 3. Column Selection Options ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0 space-y-3">
        <div className="flex items-center justify-between border-b border-surface-800 pb-2">
          <label className="flex items-center space-x-2 text-xs font-bold text-slate-200 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={selectedColumns.length === EXPORT_COLUMNS.length}
              onChange={(e) => handleToggleAllColumns(e.target.checked)}
              className="rounded bg-surface-950 border-surface-700 text-brand-500 focus:ring-0"
            />
            <span>Select All 26 Columns (Recommended)</span>
          </label>

          {format === 'excel' && (
            <label className="flex items-center space-x-2 text-xs font-semibold text-brand-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeKpiSummary}
                onChange={(e) => setIncludeKpiSummary(e.target.checked)}
                className="rounded bg-surface-950 border-surface-700 text-brand-500 focus:ring-0"
              />
              <span>Include Executive Summary KPI Sheet in Excel</span>
            </label>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 pt-1">
          {EXPORT_COLUMNS.map((col) => (
            <label
              key={col.key}
              className="flex items-center space-x-2 text-xs text-slate-300 hover:text-white cursor-pointer select-none p-1 rounded hover:bg-surface-800/40"
            >
              <input
                type="checkbox"
                checked={selectedColumns.includes(col.key)}
                onChange={() => handleToggleColumn(col.key)}
                className="rounded bg-surface-950 border-surface-700 text-brand-500 focus:ring-0"
              />
              <span className="truncate">{col.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* ── 4. Main Export Action ── */}
      <div className="flex items-center justify-between bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0">
        <div className="flex items-center space-x-3">
          <button
            onClick={handleExecuteExport}
            disabled={isExporting || totalCount === 0}
            className={`px-8 py-3 rounded-xl font-extrabold text-sm flex items-center gap-2 shadow-lg transition-all ${
              isExporting || totalCount === 0
                ? 'bg-surface-800 text-slate-500 border border-surface-700 cursor-not-allowed'
                : 'bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white shadow-emerald-500/20 active:scale-95'
            }`}
          >
            <Download className="w-5 h-5" />
            <span>Generate & Export Report Now</span>
          </button>

          <span className="text-xs font-mono font-bold text-slate-300 pl-2">{statusText}</span>
        </div>
      </div>

      {/* ── 5. Export History Table ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex-1 flex flex-col min-h-[160px] overflow-hidden">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2">
          Recent Export Operations History
        </h3>

        <div className="flex-1 overflow-auto rounded-lg border border-surface-800 bg-surface-950">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead className="bg-surface-900 sticky top-0 border-b border-surface-800 text-slate-400 font-bold uppercase text-[11px]">
              <tr>
                <th className="p-2.5">Timestamp</th>
                <th className="p-2.5">File Name</th>
                <th className="p-2.5">Format</th>
                <th className="p-2.5">Count</th>
                <th className="p-2.5 text-center">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-800/60">
              {history.map((item, idx) => (
                <tr key={idx} className="hover:bg-surface-800/40 transition-colors">
                  <td className="p-2 text-slate-500">{item.timestamp}</td>
                  <td className="p-2 text-slate-200 font-semibold">{item.fileName}</td>
                  <td className="p-2 text-brand-400">{item.format}</td>
                  <td className="p-2 text-slate-300">{item.count} items</td>
                  <td className="p-2 text-center">
                    <button
                      onClick={() => handleOpenFile(item.filePath)}
                      className="px-2.5 py-1 bg-surface-800 hover:bg-surface-700 text-brand-300 rounded text-xs font-semibold flex items-center gap-1 mx-auto border border-surface-700"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                      <span>Open File</span>
                    </button>
                  </td>
                </tr>
              ))}

              {history.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-slate-600 font-sans text-xs">
                    No export operations performed in this session yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
