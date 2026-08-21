import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, ShieldAlert, Cpu, Eye, Palette, FolderOpen, Save, RotateCcw, CheckCircle2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useTheme } from '../context/ThemeContext';
import { DEFAULT_CONFIG } from '../../electron/types/config';

export const SettingsTab: React.FC = () => {
  const { config, updateConfig } = useApp();
  const { theme, setTheme } = useTheme();

  // Browser Settings
  const [headless, setHeadless] = useState<boolean>(config.browser.headless);

  // Stay in sync when headless is toggled from CREDENTIALS
  useEffect(() => {
    setHeadless(config.browser.headless);
  }, [config.browser.headless]);
  const [stealthLevel, setStealthLevel] = useState<number>(config.browser.stealth_level || 3);
  const [typeDelayMin, setTypeDelayMin] = useState<number>(config.browser.typing_delay_min_ms || 50);
  const [typeDelayMax, setTypeDelayMax] = useState<number>(config.browser.typing_delay_max_ms || 120);
  const [skuDelayMin, setSkuDelayMin] = useState<number>(config.browser.inter_sku_delay_min_s || 2.0);
  const [skuDelayMax, setSkuDelayMax] = useState<number>(config.browser.inter_sku_delay_max_s || 5.0);
  const [proxyUrl, setProxyUrl] = useState<string>(config.browser.proxy_url || '');

  // Thresholds
  const [titleSimilarity, setTitleSimilarity] = useState<number>(Math.round(config.thresholds.title_similarity_min * 100));
  const [targetMargin, setTargetMargin] = useState<number>(config.thresholds.target_margin_pct || 15.0);
  const [imagePass, setImagePass] = useState<number>(config.thresholds.image_similarity_min || 70.0);
  const [imageReview, setImageReview] = useState<number>(config.thresholds.image_review_min || 50.0);
  const [requireUpc, setRequireUpc] = useState<boolean>(config.thresholds.require_upc_match || false);

  // Appearance & Auto-Export
  const [autoExportPath, setAutoExportPath] = useState<string>(config.auto_export_path || '');
  const [statusMsg, setStatusMsg] = useState<string>('');

  const handleBrowseExportDir = async () => {
    if (!window.electronAPI) return;
    const dir = await window.electronAPI.openDirectoryDialog();
    if (dir) {
      setAutoExportPath(dir);
    }
  };

  const handleSaveSettings = async () => {
    const updated = {
      ...config,
      browser: {
        ...config.browser,
        headless,
        stealth_level: stealthLevel,
        typing_delay_min_ms: typeDelayMin,
        typing_delay_max_ms: typeDelayMax,
        inter_sku_delay_min_s: skuDelayMin,
        inter_sku_delay_max_s: skuDelayMax,
        proxy_url: proxyUrl.trim(),
      },
      thresholds: {
        ...config.thresholds,
        title_similarity_min: titleSimilarity / 100.0,
        target_margin_pct: targetMargin,
        image_similarity_min: imagePass,
        image_review_min: imageReview,
        require_upc_match: requireUpc,
      },
      theme,
      auto_export_path: autoExportPath.trim(),
    };

    const ok = await updateConfig(updated);
    if (ok) {
      setStatusMsg('✅ Settings saved successfully.');
      setTimeout(() => setStatusMsg(''), 4000);
    } else {
      setStatusMsg('❌ Failed to save settings.');
    }
  };

  const handleResetDefaults = () => {
    setHeadless(DEFAULT_CONFIG.browser.headless);
    setStealthLevel(DEFAULT_CONFIG.browser.stealth_level);
    setTypeDelayMin(DEFAULT_CONFIG.browser.typing_delay_min_ms);
    setTypeDelayMax(DEFAULT_CONFIG.browser.typing_delay_max_ms);
    setSkuDelayMin(DEFAULT_CONFIG.browser.inter_sku_delay_min_s);
    setSkuDelayMax(DEFAULT_CONFIG.browser.inter_sku_delay_max_s);
    setProxyUrl(DEFAULT_CONFIG.browser.proxy_url);

    setTitleSimilarity(Math.round(DEFAULT_CONFIG.thresholds.title_similarity_min * 100));
    setTargetMargin(DEFAULT_CONFIG.thresholds.target_margin_pct);
    setImagePass(DEFAULT_CONFIG.thresholds.image_similarity_min);
    setImageReview(DEFAULT_CONFIG.thresholds.image_review_min);
    setRequireUpc(DEFAULT_CONFIG.thresholds.require_upc_match);

    setAutoExportPath('');
    setStatusMsg('Defaults restored. Click Save to persist.');
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto pr-1">
      {/* ── Group 1: Browser Automation & Stealth ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-5 shadow-md space-y-4 shrink-0">
        <h2 className="text-xs font-bold text-brand-400 uppercase tracking-wider flex items-center gap-2">
          <Cpu className="w-4 h-4" />
          <span>1. Browser Automation & Anti-Bot Hardening</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="flex items-center space-x-2 pt-2">
            <label className="flex items-center space-x-2 text-xs font-bold text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={headless}
                onChange={(e) => setHeadless(e.target.checked)}
                className="rounded bg-surface-950 border-surface-700 text-brand-500 focus:ring-0"
              />
              <span>Run browser in Headless mode (Recommended for background VPS operation)</span>
            </label>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Anti-Bot Stealth Level:</label>
            <select
              value={stealthLevel}
              onChange={(e) => setStealthLevel(Number(e.target.value))}
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs text-slate-200 focus:outline-none"
            >
              <option value={1}>Level 1: Basic (Disabled automation flags)</option>
              <option value={2}>Level 2: Standard (Stealth scripts + randomized viewports)</option>
              <option value={3}>Level 3: Maximum (Stealth + Datadog/GroupBy blocking + Human typing)</option>
            </select>
          </div>

          {/* Typing delay */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Human Typing Delay Range (ms):</label>
            <div className="flex items-center space-x-2">
              <input
                type="number"
                value={typeDelayMin}
                onChange={(e) => setTypeDelayMin(Number(e.target.value))}
                className="w-24 bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-500">to</span>
              <input
                type="number"
                value={typeDelayMax}
                onChange={(e) => setTypeDelayMax(Number(e.target.value))}
                className="w-24 bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-400 text-xs font-mono">ms</span>
            </div>
          </div>

          {/* Inter-SKU delay */}
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Inter-SKU Pause Range (s):</label>
            <div className="flex items-center space-x-2">
              <input
                type="number"
                step="0.5"
                value={skuDelayMin}
                onChange={(e) => setSkuDelayMin(Number(e.target.value))}
                className="w-24 bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-500">to</span>
              <input
                type="number"
                step="0.5"
                value={skuDelayMax}
                onChange={(e) => setSkuDelayMax(Number(e.target.value))}
                className="w-24 bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-400 text-xs font-mono">seconds</span>
            </div>
          </div>

          {/* Proxy */}
          <div className="md:col-span-2 space-y-1">
            <label className="text-xs font-semibold text-slate-300">Proxy Configuration (Optional):</label>
            <input
              type="text"
              value={proxyUrl}
              onChange={(e) => setProxyUrl(e.target.value)}
              placeholder="http://user:pass@host:port or socks5://host:port"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>
        </div>
      </div>

      {/* ── Group 2: Deterministic QC Evaluation Thresholds ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-5 shadow-md space-y-4 shrink-0">
        <h2 className="text-xs font-bold text-emerald-400 uppercase tracking-wider flex items-center gap-2">
          <ShieldAlert className="w-4 h-4" />
          <span>2. Quality Control (QC) Evaluation Thresholds</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Title Match Min Similarity:</label>
            <div className="flex items-center space-x-2">
              <input
                type="number"
                min="40"
                max="100"
                value={titleSimilarity}
                onChange={(e) => setTitleSimilarity(Number(e.target.value))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-400 text-xs font-mono">%</span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Target Gross Margin Threshold:</label>
            <div className="flex items-center space-x-2">
              <input
                type="number"
                step="0.5"
                value={targetMargin}
                onChange={(e) => setTargetMargin(Number(e.target.value))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-400 text-xs font-mono">%</span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Image Perceptual Hash (PASS):</label>
            <div className="flex items-center space-x-2">
              <input
                type="number"
                min="50"
                max="100"
                value={imagePass}
                onChange={(e) => setImagePass(Number(e.target.value))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-400 text-xs font-mono">%</span>
            </div>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Image Perceptual Hash (REVIEW):</label>
            <div className="flex items-center space-x-2">
              <input
                type="number"
                min="30"
                max="80"
                value={imageReview}
                onChange={(e) => setImageReview(Number(e.target.value))}
                className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200"
              />
              <span className="text-slate-400 text-xs font-mono">%</span>
            </div>
          </div>

          <div className="md:col-span-2 lg:col-span-4 pt-1">
            <label className="flex items-center space-x-2 text-xs font-bold text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={requireUpc}
                onChange={(e) => setRequireUpc(e.target.checked)}
                className="rounded bg-surface-950 border-surface-700 text-brand-500 focus:ring-0"
              />
              <span>Enforce strict UPC matching (Fail item instantly if UPC is missing or conflicting)</span>
            </label>
          </div>
        </div>
      </div>

      {/* ── Group 3: Appearance & Automation Defaults ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-5 shadow-md space-y-4 shrink-0">
        <h2 className="text-xs font-bold text-amber-400 uppercase tracking-wider flex items-center gap-2">
          <Palette className="w-4 h-4" />
          <span>3. Appearance & Automation Defaults</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Color Theme:</label>
            <select
              value={theme}
              onChange={(e) => setTheme(e.target.value as any)}
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none"
            >
              <option value="dark">Dark Theme (High-Contrast Cyberpunk & Charcoal)</option>
              <option value="light">Light Theme (Clean Crisp Slate)</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-xs font-semibold text-slate-300">Auto-Export Directory (Optional):</label>
            <div className="flex items-center space-x-2">
              <input
                type="text"
                value={autoExportPath}
                onChange={(e) => setAutoExportPath(e.target.value)}
                placeholder="Directory to auto-save completed reports"
                className="flex-1 bg-surface-950 border border-surface-700 rounded-lg p-2 text-xs font-mono text-slate-200 focus:outline-none"
              />
              <button
                onClick={handleBrowseExportDir}
                className="px-3 py-2 bg-surface-800 hover:bg-surface-700 text-brand-300 rounded-lg text-xs font-semibold border border-surface-700"
              >
                Browse...
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ── Group 4: Save & Reset Actions ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3">
          <button
            onClick={handleSaveSettings}
            className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95"
          >
            <Save className="w-4 h-4" />
            <span>Save All Settings</span>
          </button>

          <button
            onClick={handleResetDefaults}
            className="px-4 py-2.5 bg-surface-800 hover:bg-surface-700 text-slate-300 rounded-xl text-xs font-semibold border border-surface-700 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Defaults</span>
          </button>

          {statusMsg && <span className="text-xs font-mono font-bold text-brand-300 pl-2">{statusMsg}</span>}
        </div>
      </div>
    </div>
  );
};
