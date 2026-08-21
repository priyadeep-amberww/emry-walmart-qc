import React, { useMemo, useState } from 'react';
import {
  TableProperties,
  Search,
  CheckCircle2,
  XCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Maximize2,
  ExternalLink,
  Layers,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QCResult, Verdict } from '../../electron/types/models';
import { ImageCompareModal } from '../components/ImageCompareModal';

export const OutputTab: React.FC = () => {
  const { qcResults } = useApp();

  const [activeVerdictFilter, setActiveVerdictFilter] = useState<'ALL' | Verdict>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [pageSize, setPageSize] = useState<number>(25);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [selectedResult, setSelectedResult] = useState<QCResult | null>(null);
  const [isImageModalOpen, setIsImageModalOpen] = useState<boolean>(false);

  // Verdict counts
  const totalCount = qcResults.length;
  const passCount = qcResults.filter((r) => r.overall_verdict === 'PASS').length;
  const failCount = qcResults.filter((r) => r.overall_verdict === 'FAIL').length;
  const reviewCount = qcResults.filter((r) => r.overall_verdict === 'MANUAL_REVIEW').length;

  // Filtered results
  const filteredResults = useMemo(() => {
    return qcResults.filter((res) => {
      if (activeVerdictFilter !== 'ALL' && res.overall_verdict !== activeVerdictFilter) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const haystack = `${res.reference_id} ${res.vendor_sku} ${res.asin} ${res.walmart_id} ${res.item_id} ${res.vendor_title} ${res.walmart_title} ${res.vendor_model} ${res.walmart_model} ${res.notes}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [qcResults, activeVerdictFilter, searchQuery]);

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredResults.length / pageSize));
  const validPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedItems = useMemo(() => {
    const start = (validPage - 1) * pageSize;
    return filteredResults.slice(start, start + pageSize);
  }, [filteredResults, validPage, pageSize]);

  return (
    <div className="flex flex-col h-full space-y-3 overflow-hidden">
      {/* ── 1. Top Filter & Search Bar ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-3 shadow-md flex flex-wrap items-center justify-between gap-3 shrink-0">
        {/* Verdict Filter Buttons */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => {
              setActiveVerdictFilter('ALL');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition-all border ${
              activeVerdictFilter === 'ALL'
                ? 'bg-brand-500 text-white border-brand-400 shadow-md shadow-brand-500/20'
                : 'bg-surface-800 text-slate-300 border-surface-700 hover:bg-surface-700'
            }`}
          >
            ALL ({totalCount})
          </button>

          <button
            onClick={() => {
              setActiveVerdictFilter('PASS');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
              activeVerdictFilter === 'PASS'
                ? 'bg-emerald-600 text-white border-emerald-500 shadow-md shadow-emerald-600/20'
                : 'bg-surface-800 text-emerald-400 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>PASS ({passCount})</span>
          </button>

          <button
            onClick={() => {
              setActiveVerdictFilter('FAIL');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
              activeVerdictFilter === 'FAIL'
                ? 'bg-rose-600 text-white border-rose-500 shadow-md shadow-rose-600/20'
                : 'bg-surface-800 text-rose-400 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>FAIL ({failCount})</span>
          </button>

          <button
            onClick={() => {
              setActiveVerdictFilter('MANUAL_REVIEW');
              setCurrentPage(1);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-extrabold flex items-center gap-1.5 transition-all border ${
              activeVerdictFilter === 'MANUAL_REVIEW'
                ? 'bg-amber-600 text-white border-amber-500 shadow-md shadow-amber-600/20'
                : 'bg-surface-800 text-amber-400 border-surface-700 hover:bg-surface-700'
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" />
            <span>REVIEW ({reviewCount})</span>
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
              placeholder="Search SKU, ID, Title, Note..."
              className="pl-8 pr-3 py-1.5 bg-surface-950 border border-surface-700 rounded-lg text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-brand-500 w-56 font-mono"
            />
          </div>

          <div className="flex items-center space-x-1.5 text-xs text-slate-400 font-mono">
            <span>Page Size:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              className="bg-surface-950 border border-surface-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── 2. Results Data Grid ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl shadow-md flex-1 flex flex-col min-h-[220px] overflow-hidden">
        <div className="flex-1 overflow-auto bg-surface-950">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead className="bg-surface-900 sticky top-0 border-b border-surface-800 text-slate-400 font-bold uppercase text-[11px] select-none z-10">
              <tr>
                <th className="p-2.5">Reference ID</th>
                <th className="p-2.5 text-brand-400">Vendor SKU</th>
                <th className="p-2.5 text-blue-400">Walmart ID</th>
                <th className="p-2.5 text-center">Verdict</th>
                <th className="p-2.5">Vendor Title</th>
                <th className="p-2.5">Walmart Title</th>
                <th className="p-2.5 text-center">Title</th>
                <th className="p-2.5 text-center">Model</th>
                <th className="p-2.5 text-center">Pack</th>
                <th className="p-2.5 text-right">Margin %</th>
                <th className="p-2.5 text-right">Cost ($)</th>
                <th className="p-2.5 text-right">Price ($)</th>
                <th className="p-2.5 text-center">UPC</th>
                <th className="p-2.5 text-right">Image %</th>
                <th className="p-2.5">AI Verdict</th>
                <th className="p-2.5">Diagnostics / Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-800/60">
              {paginatedItems.map((res, idx) => {
                const isSelected = selectedResult?.reference_id === res.reference_id;

                let rowBg = 'even:bg-surface-900/30';
                if (res.overall_verdict === 'PASS') rowBg = 'bg-emerald-950/20 hover:bg-emerald-950/30';
                else if (res.overall_verdict === 'FAIL') rowBg = 'bg-rose-950/20 hover:bg-rose-950/30';
                else rowBg = 'bg-amber-950/20 hover:bg-amber-950/30';

                return (
                  <tr
                    key={idx}
                    onClick={() => setSelectedResult(res)}
                    className={`cursor-pointer transition-colors ${rowBg} ${
                      isSelected ? 'ring-2 ring-brand-400 font-semibold' : ''
                    }`}
                  >
                    <td className="p-2 text-slate-300">{res.reference_id}</td>
                    <td className="p-2 text-brand-300 font-bold">{res.vendor_sku || res.asin}</td>
                    <td className="p-2 text-blue-300 font-bold">{res.walmart_id || res.item_id}</td>
                    <td className="p-2 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                          res.overall_verdict === 'PASS'
                            ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                            : res.overall_verdict === 'FAIL'
                            ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                            : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                        }`}
                      >
                        {res.overall_verdict}
                      </span>
                    </td>
                    <td className="p-2 text-slate-300 truncate max-w-[140px]" title={res.vendor_title}>
                      {res.vendor_title || '—'}
                    </td>
                    <td className="p-2 text-slate-300 truncate max-w-[140px]" title={res.walmart_title}>
                      {res.walmart_title || '—'}
                    </td>
                    <td className="p-2 text-center">{res.title_match}</td>
                    <td className="p-2 text-center">{res.model_match}</td>
                    <td className="p-2 text-center">{res.pack_size_match}</td>
                    <td className="p-2 text-right text-brand-300 font-bold">
                      {res.estimated_gross_margin_pct.toFixed(1)}%
                    </td>
                    <td className="p-2 text-right">${res.vendor_cost.toFixed(2)}</td>
                    <td className="p-2 text-right font-bold">${res.walmart_price.toFixed(2)}</td>
                    <td className="p-2 text-center">{res.upc_match}</td>
                    <td className="p-2 text-right">
                      {res.image_similarity_score > 0 ? `${res.image_similarity_score.toFixed(0)}%` : 'N/A'}
                    </td>
                    <td className="p-2 text-slate-400 truncate max-w-[100px]">{res.ai_verdict}</td>
                    <td className="p-2 text-slate-400 truncate max-w-[180px]" title={res.notes}>
                      {res.notes || 'None'}
                    </td>
                  </tr>
                );
              })}

              {paginatedItems.length === 0 && (
                <tr>
                  <td colSpan={16} className="p-10 text-center text-slate-500 font-sans text-xs">
                    No results match the current filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination Toolbar */}
        <div className="px-4 py-2.5 bg-surface-900 border-t border-surface-800 flex items-center justify-between shrink-0 font-mono text-xs">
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
              Page {validPage} of {totalPages} ({filteredResults.length} items)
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

          <span className="text-slate-500">
            Click any row to view detailed comparison & side-by-side images.
          </span>
        </div>
      </div>

      {/* ── 3. Selected Item Deep Row Inspector ── */}
      {selectedResult && (
        <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-xl shrink-0 max-h-[220px] overflow-y-auto">
          <div className="flex items-center justify-between border-b border-surface-800 pb-2 mb-3">
            <div className="flex items-center space-x-3">
              <Layers className="w-4 h-4 text-brand-400" />
              <h3 className="text-xs font-bold text-slate-200">
                {selectedResult.reference_id} — EJD SKU: <b className="text-brand-300">{selectedResult.vendor_sku}</b> / Walmart: <b className="text-blue-300">{selectedResult.walmart_id}</b>
              </h3>
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold font-mono ${
                  selectedResult.overall_verdict === 'PASS'
                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                    : selectedResult.overall_verdict === 'FAIL'
                    ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                    : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                }`}
              >
                [{selectedResult.overall_verdict}]
              </span>
            </div>

            <button
              onClick={() => setIsImageModalOpen(true)}
              className="px-3 py-1 bg-surface-800 hover:bg-surface-700 text-brand-300 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-surface-700"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Full Image Compare Modal</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            {/* Field Matrix */}
            <div className="md:col-span-2 space-y-1.5">
              <div className="grid grid-cols-3 bg-surface-950 p-2 rounded border border-surface-800">
                <span className="font-bold text-slate-400">Dimension</span>
                <span className="font-bold text-brand-400">Vendor (EJD)</span>
                <span className="font-bold text-blue-400">Walmart Listing</span>
              </div>
              <div className="grid grid-cols-3 px-2 py-1 text-slate-300">
                <span className="font-semibold text-slate-400">Title ({selectedResult.title_match})</span>
                <span className="truncate pr-2">{selectedResult.vendor_title || '—'}</span>
                <span className="truncate pr-2">{selectedResult.walmart_title || '—'}</span>
              </div>
              <div className="grid grid-cols-3 px-2 py-1 text-slate-300 bg-surface-950/40 rounded">
                <span className="font-semibold text-slate-400">Model # ({selectedResult.model_match})</span>
                <span>{selectedResult.vendor_model || '—'}</span>
                <span>{selectedResult.walmart_model || '—'}</span>
              </div>
              <div className="grid grid-cols-3 px-2 py-1 text-slate-300">
                <span className="font-semibold text-slate-400">Pack ({selectedResult.pack_size_match})</span>
                <span>{selectedResult.vendor_pack_size}</span>
                <span>{selectedResult.walmart_pack_size}</span>
              </div>
              <div className="grid grid-cols-3 px-2 py-1 text-slate-300 bg-surface-950/40 rounded font-mono">
                <span className="font-semibold text-slate-400 font-sans">Financials</span>
                <span>Cost: <b>${selectedResult.vendor_cost.toFixed(2)}</b></span>
                <span>Price: <b>${selectedResult.walmart_price.toFixed(2)}</b> (Margin: <b className="text-brand-300">{selectedResult.estimated_gross_margin_pct.toFixed(1)}%</b>)</span>
              </div>
            </div>

            {/* Side-by-side Thumbnails */}
            <div className="flex items-center space-x-2 bg-surface-950 p-2 rounded-lg border border-surface-800 justify-around">
              <div className="flex flex-col items-center">
                <span className="text-[10px] text-brand-400 font-bold mb-1">EJD Image</span>
                {selectedResult.vendor_image_url ? (
                  <img
                    src={selectedResult.vendor_image_url}
                    alt="EJD"
                    className="w-20 h-20 object-contain rounded border border-surface-800 bg-black/40"
                  />
                ) : (
                  <div className="w-20 h-20 bg-surface-900 rounded flex items-center justify-center text-[10px] text-slate-600">
                    No Image
                  </div>
                )}
              </div>

              <div className="flex flex-col items-center">
                <span className="text-[10px] text-blue-400 font-bold mb-1">Walmart Image</span>
                {selectedResult.walmart_image_url ? (
                  <img
                    src={selectedResult.walmart_image_url}
                    alt="Walmart"
                    className="w-20 h-20 object-contain rounded border border-surface-800 bg-black/40"
                  />
                ) : (
                  <div className="w-20 h-20 bg-surface-900 rounded flex items-center justify-center text-[10px] text-slate-600">
                    No Image
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Image Compare Modal */}
      {selectedResult && (
        <ImageCompareModal
          isOpen={isImageModalOpen}
          onClose={() => setIsImageModalOpen(false)}
          ejdUrl={selectedResult.vendor_image_url}
          walmartUrl={selectedResult.walmart_image_url}
          similarityScore={selectedResult.image_similarity_score}
          title={`${selectedResult.reference_id} — EJD: ${selectedResult.vendor_sku} vs Walmart: ${selectedResult.walmart_id}`}
        />
      )}
    </div>
  );
};
