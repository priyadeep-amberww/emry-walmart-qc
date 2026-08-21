import React, { useState } from 'react';
import { UploadCloud, FileSpreadsheet, Sparkles, CheckCircle2, AlertTriangle, Trash2, ArrowRight, FileText } from 'lucide-react';
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { useApp } from '../context/AppContext';
import { InputItem } from '../../electron/types/models';

export const UploadTab: React.FC = () => {
  const { setBatchItems, setActiveTab, clearQcResults, setStatusMessage } = useApp();

  const [rawText, setRawText] = useState<string>('');
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [parsedItems, setParsedItems] = useState<InputItem[]>([]);
  const [validationErrors, setValidationErrors] = useState<Record<number, string[]>>({});
  const [statusMessageLocal, setStatusMessageLocal] = useState<string>('Ready for validation');
  const [isDragOver, setIsDragOver] = useState<boolean>(false);

  const sampleDataText = `Reference ID\tASIN\tITEM-ID\tUPC\tGTIN
REF-001\t6062475\t109283746\t850021474744\t00850021474744
REF-002\t1029384\t293847561\t043374829104\t00043374829104
REF-003\t4582910\t592817402\t071164928174\t00071164928174
REF-004\t7821940\t192847563\t081928471928\t00081928471928
REF-005\t3918274\t482910482\t091827364519\t00091827364519`;

  const handleLoadSample = () => {
    setRawText(sampleDataText);
    setSelectedFileName('Sample_Catalog_5_SKUs.txt');
    validateInput(sampleDataText);
  };

  const handleClear = () => {
    setRawText('');
    setSelectedFileName('');
    setParsedItems([]);
    setValidationErrors({});
    setStatusMessageLocal('Ready for validation');
  };

  const handleBrowseFile = async () => {
    if (!window.electronAPI) return;
    const filePath = await window.electronAPI.openFileDialog({
      filters: [
        { name: 'Spreadsheets & CSV', extensions: ['xlsx', 'xls', 'csv'] },
        { name: 'All Files', extensions: ['*'] },
      ],
    });
    if (!filePath) return;

    processFileFromPath(filePath);
  };

  const processFileFromPath = async (filePath: string) => {
    try {
      const fileName = filePath.split(/[\\/]/).pop() || filePath;
      setSelectedFileName(fileName);

      if (filePath.endsWith('.csv')) {
        const fileContent = window.electronAPI ? await window.electronAPI.readFile(filePath) : null;
        if (fileContent) {
          setRawText(fileContent);
          validateInput(fileContent);
        }
      } else {
        // Excel file
        const workbook = XLSX.readFile(filePath);
        const firstSheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[firstSheetName];
        const csvContent = XLSX.utils.sheet_to_csv(sheet, { FS: '\t' });
        setRawText(csvContent);
        validateInput(csvContent);
      }
    } catch (err: any) {
      setStatusMessageLocal(`❌ Failed to read file: ${err.message}`);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const file = e.dataTransfer.files[0];
      setSelectedFileName(file.name);
      const reader = new FileReader();

      if (file.name.endsWith('.csv') || file.name.endsWith('.txt')) {
        reader.onload = (event) => {
          const content = event.target?.result as string;
          if (content) {
            setRawText(content);
            validateInput(content);
          }
        };
        reader.readAsText(file);
      } else {
        reader.onload = (event) => {
          const data = new Uint8Array(event.target?.result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          const tsv = XLSX.utils.sheet_to_csv(firstSheet, { FS: '\t' });
          setRawText(tsv);
          validateInput(tsv);
        };
        reader.readAsArrayBuffer(file);
      }
    }
  };

  const validateInput = (textToValidate?: string) => {
    const text = (textToValidate !== undefined ? textToValidate : rawText).trim();
    if (!text) {
      setStatusMessageLocal('⚠️ Input text is empty.');
      setParsedItems([]);
      setValidationErrors({});
      return;
    }

    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return;

    // Detect delimiter
    const firstLine = lines[0];
    const delimiter = firstLine.includes('\t') ? '\t' : firstLine.includes(',') ? ',' : '';

    const parsed = Papa.parse<any>(text, {
      delimiter: delimiter || undefined,
      header: true,
      skipEmptyLines: true,
    });

    let rows = parsed.data;

    // Fallback if headers were missing or positional
    if (!rows || rows.length === 0 || Object.keys(rows[0] || {}).length < 2) {
      const rawRows = lines.map((l) => l.split(delimiter || /\s+/).map((t) => t.trim()));
      rows = rawRows.map((cols, idx) => ({
        Reference_ID: cols[0] || `REF-${String(idx + 1).padStart(3, '0')}`,
        ASIN: cols[1] || '',
        ITEM_ID: cols[2] || '',
        UPC: cols[3] || '',
        GTIN: cols[4] || '',
      }));
    }

    const items: InputItem[] = [];
    const errors: Record<number, string[]> = {};
    const seenRefs = new Set<string>();

    rows.forEach((row: any, idx: number) => {
      // Map columns heuristically
      let refId = '';
      let asin = '';
      let itemId = '';
      let upc = '';
      let gtin = '';

      Object.entries(row).forEach(([key, val]) => {
        const k = key.toLowerCase().replace(/[\s-_]/g, '');
        const v = String(val || '').trim();
        if (k.includes('ref') || k === 'id') refId = v;
        else if (k.includes('asin') || k.includes('vendor') || k.includes('ejd') || k.includes('stock') || k.includes('sku'))
          asin = v;
        else if (k.includes('item') || k.includes('walmart') || k.includes('wmt')) itemId = v;
        else if (k.includes('upc')) upc = v;
        else if (k.includes('gtin')) gtin = v;
      });

      // Positional fallback if keys didn't match
      const values = Object.values(row).map((v) => String(v || '').trim());
      if (!asin && values[1]) asin = values[1];
      if (!itemId && values[2]) itemId = values[2];
      if (!upc && values[3]) upc = values[3];
      if (!gtin && values[4]) gtin = values[4];
      if (!refId) refId = values[0] || `REF-${String(idx + 1).padStart(3, '0')}`;

      const rowErrs: string[] = [];
      if (!asin) rowErrs.push('Missing ASIN (Vendor SKU)');
      if (!itemId && !upc && !gtin) rowErrs.push('Missing Walmart ID / UPC / GTIN');
      if (seenRefs.has(refId)) rowErrs.push('Duplicate Reference ID');
      seenRefs.add(refId);

      if (rowErrs.length > 0) {
        errors[idx] = rowErrs;
      }

      items.push({
        Reference_ID: refId,
        ASIN: asin,
        Vendor_SKU: asin,
        ITEM_ID: itemId,
        Walmart_ID: itemId,
        UPC: upc,
        Walmart_UPC: upc,
        GTIN: gtin,
        Walmart_GTIN: gtin,
      });
    });

    setParsedItems(items);
    setValidationErrors(errors);

    const errorCount = Object.keys(errors).length;
    const validCount = items.length - errorCount;

    if (errorCount === 0 && items.length > 0) {
      setStatusMessageLocal(`✅ All ${items.length} rows valid and ready for Batch QC.`);
    } else if (items.length > 0) {
      setStatusMessageLocal(`⚠️ ${validCount}/${items.length} rows valid. ${errorCount} row(s) contain errors.`);
    } else {
      setStatusMessageLocal('⚠️ No items parsed.');
    }
  };

  const handleSendToBatch = () => {
    const validItems = parsedItems.filter((_, idx) => !validationErrors[idx]);
    if (validItems.length === 0) return;

    setBatchItems(validItems);
    clearQcResults();
    setStatusMessage(`Loaded ${validItems.length} items ready for batch processing.`);
    setActiveTab('TELEMETRY');
  };

  const errorCount = Object.keys(validationErrors).length;
  const canSend = parsedItems.length > 0 && parsedItems.length - errorCount > 0;

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto pr-1">
      {/* ── 1. Top Input Card ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md shrink-0">
        <h2 className="text-xs font-bold text-brand-400 uppercase tracking-wider mb-3 flex items-center gap-2">
          <UploadCloud className="w-4 h-4" />
          <span>1. Provide SKU & Listing Input Data (Text Paste or Spreadsheet Upload)</span>
        </h2>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Left 2 Cols: Multi-line Text Paste Area */}
          <div className="lg:col-span-2 flex flex-col space-y-1.5">
            <label className="text-xs font-semibold text-slate-300 flex items-center justify-between">
              <span>Paste tabular rows directly (Reference ID | ASIN | ITEM-ID | UPC | GTIN):</span>
              <span className="text-[11px] font-mono text-slate-500">Tab / Comma / Space separated</span>
            </label>
            <textarea
              value={rawText}
              onChange={(e) => {
                setRawText(e.target.value);
              }}
              placeholder={`Reference ID\tASIN\tITEM-ID\tUPC\tGTIN\nREF-001\t6062475\t109283746\t850021474744\t00850021474744\nREF-002\t1029384\t293847561\t043374829104\t00043374829104`}
              className="w-full h-36 bg-surface-950 border border-surface-700 rounded-lg p-3 text-xs font-mono text-slate-200 placeholder-slate-600 focus:outline-none focus:border-brand-500 transition-colors resize-none"
            />
          </div>

          {/* Right Col: Drag & Drop / File Browser */}
          <div className="flex flex-col justify-between space-y-2">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={handleDrop}
              className={`border-2 border-dashed rounded-lg p-4 flex flex-col items-center justify-center text-center transition-all cursor-pointer h-28 ${
                isDragOver
                  ? 'border-brand-400 bg-brand-500/10'
                  : 'border-surface-700 hover:border-surface-600 bg-surface-950/60'
              }`}
              onClick={handleBrowseFile}
            >
              <FileSpreadsheet className="w-7 h-7 text-brand-400 mb-1" />
              <span className="text-xs font-bold text-slate-200">
                {selectedFileName || 'Browse Excel (.xlsx) / CSV'}
              </span>
              <span className="text-[10px] text-slate-400 mt-0.5">Drag & drop spreadsheet here</span>
            </div>

            <button
              onClick={handleLoadSample}
              className="w-full py-2 px-3 bg-surface-800 hover:bg-surface-700 text-brand-300 rounded-lg text-xs font-bold flex items-center justify-center gap-2 border border-surface-700 transition-colors shadow-sm"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span>Load Sample Template Batch (5 SKUs)</span>
            </button>
          </div>
        </div>

        {/* Action Controls Toolbar */}
        <div className="flex items-center justify-between mt-4 pt-3 border-t border-surface-800">
          <div className="flex items-center space-x-3">
            <button
              onClick={() => validateInput()}
              className="px-5 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-bold rounded-lg shadow-md flex items-center gap-2 transition-all"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>Parse & Validate Input</span>
            </button>

            <button
              onClick={handleClear}
              className="px-3.5 py-2 bg-surface-800 hover:bg-surface-700 text-slate-300 hover:text-white text-xs font-semibold rounded-lg border border-surface-700 flex items-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>

            <span className="text-xs font-bold font-mono pl-2">{statusMessageLocal}</span>
          </div>

          <button
            onClick={handleSendToBatch}
            disabled={!canSend}
            className={`px-5 py-2 text-xs font-extrabold tracking-wide rounded-lg flex items-center gap-2 transition-all shadow-md ${
              canSend
                ? 'bg-gradient-to-r from-brand-500 to-blue-600 hover:from-brand-400 hover:to-blue-500 text-white cursor-pointer shadow-brand-500/20'
                : 'bg-surface-800 text-slate-500 border border-surface-700 cursor-not-allowed'
            }`}
          >
            <span>Send Validated Items to Batch QC</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* ── 2. Pre-Flight Validation Preview Grid ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex-1 flex flex-col min-h-[260px] overflow-hidden">
        <div className="flex items-center justify-between mb-3 shrink-0">
          <h2 className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-2">
            <FileText className="w-4 h-4 text-brand-400" />
            <span>2. Pre-Flight Validation Preview Grid</span>
          </h2>
          <span className="text-xs font-mono text-slate-400 font-semibold">
            Total Parsed: <b className="text-slate-200">{parsedItems.length}</b> rows
          </span>
        </div>

        <div className="flex-1 overflow-auto rounded-lg border border-surface-800 bg-surface-950">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead className="bg-surface-900 sticky top-0 border-b border-surface-800 text-slate-400 font-bold uppercase text-[11px] select-none">
              <tr>
                <th className="p-2.5 w-14 text-center">Row #</th>
                <th className="p-2.5">Reference ID</th>
                <th className="p-2.5 text-brand-400 font-extrabold">ASIN (Vendor SKU)</th>
                <th className="p-2.5 text-blue-400 font-extrabold">ITEM-ID (Walmart)</th>
                <th className="p-2.5">UPC</th>
                <th className="p-2.5">GTIN</th>
                <th className="p-2.5 text-center">Validation Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-800/60">
              {parsedItems.map((item, idx) => {
                const rowErrors = validationErrors[idx];
                const hasError = Boolean(rowErrors && rowErrors.length > 0);
                return (
                  <tr
                    key={idx}
                    className={`hover:bg-surface-800/40 transition-colors ${
                      hasError ? 'bg-rose-950/20' : 'even:bg-surface-900/30'
                    }`}
                  >
                    <td className="p-2 text-center text-slate-500">{idx + 1}</td>
                    <td className="p-2 font-semibold text-slate-200">{item.Reference_ID}</td>
                    <td className="p-2 text-brand-300 font-bold">{item.ASIN || '—'}</td>
                    <td className="p-2 text-blue-300 font-bold">{item.ITEM_ID || '—'}</td>
                    <td className="p-2 text-slate-400">{item.UPC || '—'}</td>
                    <td className="p-2 text-slate-400">{item.GTIN || '—'}</td>
                    <td className="p-2 text-center">
                      {hasError ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-400 bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/30">
                          <AlertTriangle className="w-3 h-3" />
                          <span>{rowErrors.join(', ')}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/30">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Valid</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}

              {parsedItems.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-12 text-center text-slate-500 font-sans text-xs">
                    No items in buffer. Paste tab-separated text or load sample batch to begin.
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
