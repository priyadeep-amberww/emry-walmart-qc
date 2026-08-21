import React, { useState } from 'react';
import {
  Cpu,
  Play,
  Trash2,
  Sparkles,
  Maximize2,
  FileCode,
  CheckCircle2,
  AlertCircle,
  XCircle,
  Copy,
  Check,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { QCResult } from '../../electron/types/models';
import { ImageCompareModal } from '../components/ImageCompareModal';

export const SandboxTab: React.FC = () => {
  const { config } = useApp();

  const [quickPaste, setQuickPaste] = useState<string>('');
  const [refId, setRefId] = useState<string>('REF-001');
  const [asin, setAsin] = useState<string>('6062475');
  const [itemId, setItemId] = useState<string>('109283746');
  const [upc, setUpc] = useState<string>('850021474744');
  const [gtin, setGtin] = useState<string>('00850021474744');

  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [traceLogs, setTraceLogs] = useState<string[]>([]);
  const [rawEjd, setRawEjd] = useState<any>(null);
  const [rawWalmart, setRawWalmart] = useState<any>(null);
  const [qcResult, setQcResult] = useState<QCResult | null>(null);

  const [activeSubTab, setActiveSubTab] = useState<'verdict' | 'ejd_json' | 'walmart_json'>('verdict');
  const [isImageModalOpen, setIsImageModalOpen] = useState<boolean>(false);
  const [copied, setCopied] = useState<string>('');

  const handleQuickPasteChange = (val: string) => {
    setQuickPaste(val);
    const clean = val.trim();
    if (!clean) return;

    const tokens = clean
      .replace(/,/g, '\t')
      .replace(/;/g, '\t')
      .split('\t')
      .map((t) => t.trim())
      .filter(Boolean);

    const parts = tokens.length > 1 ? tokens : clean.split(/\s+/).filter(Boolean);

    if (parts.length >= 5) {
      setRefId(parts[0]);
      setAsin(parts[1]);
      setItemId(parts[2]);
      setUpc(parts[3]);
      setGtin(parts[4]);
    } else if (parts.length === 4) {
      setRefId(parts[0]);
      setAsin(parts[1]);
      setItemId(parts[2]);
      setUpc(parts[3]);
    } else if (parts.length === 3) {
      setRefId(parts[0]);
      setAsin(parts[1]);
      setItemId(parts[2]);
    } else if (parts.length === 2) {
      setRefId('REF-001');
      setAsin(parts[0]);
      setItemId(parts[1]);
    } else if (parts.length === 1) {
      setAsin(parts[0]);
    }
  };

  const handleLoadSample = () => {
    setQuickPaste('REF-001\t6062475\t109283746\t850021474744\t00850021474744');
    setRefId('REF-001');
    setAsin('6062475');
    setItemId('109283746');
    setUpc('850021474744');
    setGtin('00850021474744');
  };

  const handleClearInputs = () => {
    setQuickPaste('');
    setRefId('');
    setAsin('');
    setItemId('');
    setUpc('');
    setGtin('');
    setTraceLogs([]);
    setRawEjd(null);
    setRawWalmart(null);
    setQcResult(null);
  };

  const handleRunSandbox = async () => {
    if (!asin.trim()) {
      setTraceLogs(['❌ Error: ASIN (EJD SKU) cannot be empty.']);
      return;
    }
    if (!itemId.trim() && !upc.trim() && !gtin.trim()) {
      setTraceLogs(['❌ Error: Please provide at least one Walmart identifier (ITEM-ID, UPC, or GTIN).']);
      return;
    }

    setIsRunning(true);
    setTraceLogs([
      `🚀 Step 1/4: Authenticating into EJD Portal (Store #${config.ejd.target_store_number || '34533'})...`,
    ]);
    setQcResult(null);
    setRawEjd(null);
    setRawWalmart(null);

    try {
      if (!window.electronAPI) {
        throw new Error('Electron API not available');
      }

      setTraceLogs((prev) => [...prev, `📦 Step 1/4: Extracting EJD SKU '${asin}' via _itemDetailViewModel...`]);

      const res = await window.electronAPI.runSandbox({
        refId: refId || 'SANDBOX-001',
        asin: asin.trim(),
        itemId: itemId.trim(),
        upc: upc.trim(),
        gtin: gtin.trim(),
        config,
      });

      setRawEjd(res.ejdData?.raw_json || res.ejdData);
      setRawWalmart(res.walmartData?.raw_json || res.walmartData);
      setQcResult(res.qcResult);

      setTraceLogs((prev) => [
        ...prev,
        `✅ EJD Extracted: '${res.ejdData?.title}' (Cost: $${(res.ejdData?.each_cost || 0).toFixed(2)})`,
        `🌐 Step 2/4: Querying Walmart API with multi-input cascade...`,
        `✅ Walmart Retrieved: '${res.walmartData?.product_name}' (Price: $${(res.walmartData?.price || 0).toFixed(2)})`,
        `⚙️ Step 3/4: Executing Deterministic QC Engine algorithms...`,
        `📊 QC Verdict: [${res.qcResult?.overall_verdict}] (Margin: ${res.qcResult?.estimated_gross_margin_pct?.toFixed(1)}%)`,
        `🤖 Step 4/4: AI Verdict: ${res.qcResult?.ai_verdict} (${res.qcResult?.ai_explanation || 'N/A'})`,
      ]);
    } catch (err: any) {
      setTraceLogs((prev) => [...prev, `❌ Error during Sandbox execution: ${err.message}`]);
    } finally {
      setIsRunning(false);
    }
  };

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(''), 2000);
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto pr-1">
      {/* ── 1. Single SKU Input Card ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-brand-400 uppercase tracking-wider flex items-center gap-2">
            <Cpu className="w-4 h-4" />
            <span>Single SKU Interactive Debugger</span>
          </h2>

          <button
            onClick={handleLoadSample}
            className="px-3 py-1 bg-surface-800 hover:bg-surface-700 text-brand-300 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-surface-700 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Load Sample</span>
          </button>
        </div>

        {/* Quick Row Paste */}
        <div className="flex items-center space-x-2">
          <label className="text-xs font-bold text-slate-300 shrink-0 font-mono">Quick Row Paste:</label>
          <input
            type="text"
            value={quickPaste}
            onChange={(e) => handleQuickPasteChange(e.target.value)}
            placeholder="Paste full row (e.g. REF-001    6062475    109283746    850021474744    00850021474744)"
            className="flex-1 bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500"
          />
        </div>

        {/* 5 Column Inputs Grid */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 pt-1">
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-400">Reference ID:</label>
            <input
              type="text"
              value={refId}
              onChange={(e) => setRefId(e.target.value)}
              placeholder="REF-001"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-bold text-brand-400">ASIN (EJD SKU) *:</label>
            <input
              type="text"
              value={asin}
              onChange={(e) => setAsin(e.target.value)}
              placeholder="6062475"
              className="w-full bg-surface-950 border border-brand-500/60 rounded-lg p-2 text-xs font-mono text-brand-200 font-bold focus:outline-none focus:border-brand-400"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-blue-400">ITEM-ID (Walmart):</label>
            <input
              type="text"
              value={itemId}
              onChange={(e) => setItemId(e.target.value)}
              placeholder="109283746"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-400">UPC:</label>
            <input
              type="text"
              value={upc}
              onChange={(e) => setUpc(e.target.value)}
              placeholder="850021474744"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-400">GTIN:</label>
            <input
              type="text"
              value={gtin}
              onChange={(e) => setGtin(e.target.value)}
              placeholder="00850021474744"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center space-x-3 pt-2 border-t border-surface-800">
          <button
            onClick={handleRunSandbox}
            disabled={isRunning}
            className={`px-6 py-2.5 rounded-xl font-extrabold text-xs flex items-center gap-2 shadow-md transition-all ${
              isRunning
                ? 'bg-surface-800 text-slate-500 border border-surface-700 cursor-not-allowed'
                : 'bg-gradient-to-r from-brand-500 to-blue-600 hover:from-brand-400 hover:to-blue-500 text-white shadow-brand-500/20 active:scale-95'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>{isRunning ? 'Running Diagnostics...' : 'Run Single SKU QC Diagnostics'}</span>
          </button>

          <button
            onClick={handleClearInputs}
            className="px-3.5 py-2.5 bg-surface-800 hover:bg-surface-700 text-slate-300 rounded-xl text-xs font-semibold border border-surface-700 flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Inputs</span>
          </button>
        </div>
      </div>

      {/* ── 2. Live Diagnostics Trace Log ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0 space-y-1.5">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">
          Execution Trace & Diagnostic Logs
        </h3>
        <div className="bg-surface-950 border border-surface-800 rounded-lg p-3 font-mono text-xs text-slate-300 h-24 overflow-y-auto space-y-1">
          {traceLogs.map((log, idx) => (
            <div key={idx} className="leading-relaxed">
              {log}
            </div>
          ))}
          {traceLogs.length === 0 && (
            <div className="text-slate-600 font-sans">
              Enter SKU details above and click 'Run Single SKU QC Diagnostics'.
            </div>
          )}
        </div>
      </div>

      {/* ── 3. Diagnostic Findings & Raw Data Inspectors ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex-1 flex flex-col min-h-[300px] overflow-hidden">
        {/* Sub-tabs header */}
        <div className="flex items-center justify-between border-b border-surface-800 pb-2 mb-3">
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setActiveSubTab('verdict')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                activeSubTab === 'verdict'
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-surface-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              QC Verdict & Visual Hashing
            </button>

            <button
              onClick={() => setActiveSubTab('ejd_json')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeSubTab === 'ejd_json'
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-surface-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>Raw EJD ViewModel JSON</span>
            </button>

            <button
              onClick={() => setActiveSubTab('walmart_json')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-all ${
                activeSubTab === 'walmart_json'
                  ? 'bg-brand-500 text-white shadow-sm'
                  : 'bg-surface-800 text-slate-400 hover:text-slate-200'
              }`}
            >
              <FileCode className="w-3.5 h-3.5" />
              <span>Raw Walmart API JSON</span>
            </button>
          </div>

          {qcResult && activeSubTab === 'verdict' && (
            <button
              onClick={() => setIsImageModalOpen(true)}
              className="px-3 py-1 bg-surface-800 hover:bg-surface-700 text-brand-300 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-surface-700"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Expand Images</span>
            </button>
          )}
        </div>

        {/* Content Area */}
        <div className="flex-1 overflow-auto bg-surface-950 rounded-lg border border-surface-800 p-4">
          {activeSubTab === 'verdict' && qcResult && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="md:col-span-2 space-y-2 font-mono">
                <div className="flex items-center justify-between pb-2 border-b border-surface-800 font-sans">
                  <h4 className="text-sm font-bold text-slate-100">{qcResult.reference_id}</h4>
                  <span
                    className={`px-2.5 py-0.5 rounded text-xs font-bold ${
                      qcResult.overall_verdict === 'PASS'
                        ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                        : qcResult.overall_verdict === 'FAIL'
                        ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                        : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                    }`}
                  >
                    OVERALL VERDICT: [{qcResult.overall_verdict}]
                  </span>
                </div>

                <div className="grid grid-cols-3 bg-surface-900 p-2 rounded text-slate-400 font-bold font-sans">
                  <span>Dimension</span>
                  <span className="text-brand-400">Vendor (EJD)</span>
                  <span className="text-blue-400">Walmart Listing</span>
                </div>
                <div className="grid grid-cols-3 px-2 py-1 text-slate-300">
                  <span className="font-semibold text-slate-400 font-sans">Title ({qcResult.title_match})</span>
                  <span className="truncate pr-2">{qcResult.vendor_title}</span>
                  <span className="truncate pr-2">{qcResult.walmart_title}</span>
                </div>
                <div className="grid grid-cols-3 px-2 py-1 text-slate-300 bg-surface-900/50 rounded">
                  <span className="font-semibold text-slate-400 font-sans">Model # ({qcResult.model_match})</span>
                  <span>{qcResult.vendor_model || '—'}</span>
                  <span>{qcResult.walmart_model || '—'}</span>
                </div>
                <div className="grid grid-cols-3 px-2 py-1 text-slate-300">
                  <span className="font-semibold text-slate-400 font-sans">Pack Size ({qcResult.pack_size_match})</span>
                  <span>{qcResult.vendor_pack_size}</span>
                  <span>{qcResult.walmart_pack_size}</span>
                </div>
                <div className="grid grid-cols-3 px-2 py-1 text-slate-300 bg-surface-900/50 rounded">
                  <span className="font-semibold text-slate-400 font-sans">Financials</span>
                  <span>Cost: <b>${qcResult.vendor_cost.toFixed(2)}</b></span>
                  <span>Price: <b>${qcResult.walmart_price.toFixed(2)}</b> (Margin: <b className="text-brand-300">{qcResult.estimated_gross_margin_pct.toFixed(1)}%</b>)</span>
                </div>
                <div className="grid grid-cols-3 px-2 py-1 text-slate-300">
                  <span className="font-semibold text-slate-400 font-sans">UPC Match ({qcResult.upc_match})</span>
                  <span>{qcResult.vendor_upc || '—'}</span>
                  <span>{qcResult.walmart_upc || '—'}</span>
                </div>
                <div className="grid grid-cols-3 px-2 py-1 text-slate-300 bg-surface-900/50 rounded">
                  <span className="font-semibold text-slate-400 font-sans">AI Verdict</span>
                  <span className="col-span-2 font-sans font-semibold text-slate-200">
                    {qcResult.ai_verdict} {qcResult.ai_explanation ? `— ${qcResult.ai_explanation}` : ''}
                  </span>
                </div>
                <div className="pt-2 text-slate-400 font-sans text-xs">
                  <b>Notes & Warnings:</b> {qcResult.notes || 'None'}
                </div>
              </div>

              {/* Side-by-side Images */}
              <div className="flex flex-col items-center justify-around bg-surface-900 p-3 rounded-lg border border-surface-800 space-y-3">
                <div className="text-center">
                  <span className="text-[10px] text-brand-400 font-bold block mb-1">EJD Primary Image</span>
                  {qcResult.vendor_image_url ? (
                    <img
                      src={qcResult.vendor_image_url}
                      alt="EJD"
                      className="w-28 h-28 object-contain rounded border border-surface-700 bg-black/40"
                    />
                  ) : (
                    <div className="w-28 h-28 bg-surface-950 rounded flex items-center justify-center text-[10px] text-slate-600">
                      No Image
                    </div>
                  )}
                </div>

                <div className="text-center">
                  <span className="text-[10px] text-blue-400 font-bold block mb-1">Walmart Primary Image</span>
                  {qcResult.walmart_image_url ? (
                    <img
                      src={qcResult.walmart_image_url}
                      alt="Walmart"
                      className="w-28 h-28 object-contain rounded border border-surface-700 bg-black/40"
                    />
                  ) : (
                    <div className="w-28 h-28 bg-surface-950 rounded flex items-center justify-center text-[10px] text-slate-600">
                      No Image
                    </div>
                  )}
                </div>

                <span className="text-xs font-mono font-bold text-brand-300">
                  Image Similarity: {qcResult.image_similarity_score > 0 ? `${qcResult.image_similarity_score.toFixed(0)}%` : 'N/A'}
                </span>
              </div>
            </div>
          )}

          {activeSubTab === 'verdict' && !qcResult && (
            <div className="p-12 text-center text-slate-600 font-sans text-xs">
              Diagnostics have not been executed yet. Click 'Run Single SKU QC Diagnostics' above.
            </div>
          )}

          {activeSubTab === 'ejd_json' && (
            <div className="relative font-mono text-xs text-slate-300">
              <button
                onClick={() => copyToClipboard(JSON.stringify(rawEjd, null, 2), 'ejd')}
                className="absolute top-2 right-2 px-2.5 py-1 bg-surface-800 hover:bg-surface-700 text-slate-200 rounded text-xs flex items-center gap-1 border border-surface-700"
              >
                {copied === 'ejd' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied === 'ejd' ? 'Copied' : 'Copy JSON'}</span>
              </button>
              <pre className="overflow-auto whitespace-pre-wrap">
                {rawEjd ? JSON.stringify(rawEjd, null, 2) : '// No EJD data loaded yet.'}
              </pre>
            </div>
          )}

          {activeSubTab === 'walmart_json' && (
            <div className="relative font-mono text-xs text-slate-300">
              <button
                onClick={() => copyToClipboard(JSON.stringify(rawWalmart, null, 2), 'wm')}
                className="absolute top-2 right-2 px-2.5 py-1 bg-surface-800 hover:bg-surface-700 text-slate-200 rounded text-xs flex items-center gap-1 border border-surface-700"
              >
                {copied === 'wm' ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied === 'wm' ? 'Copied' : 'Copy JSON'}</span>
              </button>
              <pre className="overflow-auto whitespace-pre-wrap">
                {rawWalmart ? JSON.stringify(rawWalmart, null, 2) : '// No Walmart API data loaded yet.'}
              </pre>
            </div>
          )}
        </div>
      </div>

      {qcResult && (
        <ImageCompareModal
          isOpen={isImageModalOpen}
          onClose={() => setIsImageModalOpen(false)}
          ejdUrl={qcResult.vendor_image_url}
          walmartUrl={qcResult.walmart_image_url}
          similarityScore={qcResult.image_similarity_score}
          title={`SANDBOX: ${qcResult.vendor_sku} vs ${qcResult.walmart_id}`}
        />
      )}
    </div>
  );
};
