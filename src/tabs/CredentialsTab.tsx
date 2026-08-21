import React, { useEffect, useState } from 'react';
import { ShieldCheck, Eye, EyeOff, Lock, Zap, CheckCircle2, XCircle, Trash2, Save, Store, ShoppingBag, BrainCircuit, Monitor, MonitorOff } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const CredentialsTab: React.FC = () => {
  const { config, updateConfig } = useApp();

  const [ejdUser, setEjdUser] = useState<string>(config.ejd.username || '');
  const [ejdPass, setEjdPass] = useState<string>(config.ejd.password || '');
  const [showEjdPass, setShowEjdPass] = useState<boolean>(false);
  const [ejdHeadless, setEjdHeadless] = useState<boolean>(config.browser.headless);
  const [ejdTestStatus, setEjdTestStatus] = useState<{ status: 'idle' | 'testing' | 'success' | 'fail'; message: string }>({
    status: 'idle',
    message: 'Not tested',
  });

  const [wmtClientId, setWmtClientId] = useState<string>(config.walmart.client_id || '');
  const [wmtClientSecret, setWmtClientSecret] = useState<string>(config.walmart.client_secret || '');
  const [wmtChannel, setWmtChannel] = useState<string>(config.walmart.channel_type || '');
  const [showWmtSecret, setShowWmtSecret] = useState<boolean>(false);
  const [wmtTestStatus, setWmtTestStatus] = useState<{ status: 'idle' | 'testing' | 'success' | 'fail'; message: string }>({
    status: 'idle',
    message: 'Not tested',
  });

  const [claudeKey, setClaudeKey] = useState<string>(config.claude.api_key || '');
  const [claudeEnabled, setClaudeEnabled] = useState<boolean>(config.claude.enabled || false);
  const [claudeModel, setClaudeModel] = useState<string>(config.claude.model_name || 'claude-3-haiku-20240307');
  const [showClaudeKey, setShowClaudeKey] = useState<boolean>(false);

  const [saveStatus, setSaveStatus] = useState<string>('');

  // Keep Credentials toggle in sync if headless is changed from SETTINGS
  useEffect(() => {
    setEjdHeadless(config.browser.headless);
  }, [config.browser.headless]);

  const handleToggleEjdHeadless = async () => {
    const next = !ejdHeadless;
    setEjdHeadless(next);
    // Persist so Sandbox / Batch / Settings all use the same browser mode
    await updateConfig({
      ...config,
      browser: { ...config.browser, headless: next },
    });
  };

  const handleTestEjd = async () => {
    if (!ejdUser.trim() || !ejdPass.trim()) {
      setEjdTestStatus({ status: 'fail', message: 'Please enter EJD Username and Password.' });
      return;
    }

    setEjdTestStatus({
      status: 'testing',
      message: ejdHeadless
        ? 'Testing login in headless mode...'
        : 'Testing login with visible browser...',
    });
    if (window.electronAPI) {
      const res = await window.electronAPI.testEjdConnection(
        {
          username: ejdUser.trim(),
          password: ejdPass.trim(),
          target_store_number: '34533',
          target_store_name: 'Amber Worldwide LLC',
        },
        ejdHeadless
      );
      if (res.success) {
        setEjdTestStatus({ status: 'success', message: res.message });
      } else {
        setEjdTestStatus({ status: 'fail', message: res.message });
      }
    }
  };

  const handleTestWalmart = async () => {
    if (!wmtClientId.trim() || !wmtClientSecret.trim()) {
      setWmtTestStatus({ status: 'fail', message: 'Please enter Client ID and Client Secret.' });
      return;
    }

    setWmtTestStatus({ status: 'testing', message: 'Requesting OAuth access token...' });
    if (window.electronAPI) {
      const res = await window.electronAPI.testWalmartConnection({
        client_id: wmtClientId.trim(),
        client_secret: wmtClientSecret.trim(),
        channel_type: wmtChannel.trim(),
        environment: 'production',
      });
      if (res.success) {
        setWmtTestStatus({ status: 'success', message: res.message });
      } else {
        setWmtTestStatus({ status: 'fail', message: res.message });
      }
    }
  };

  const handleSaveAll = async () => {
    const newConfig = {
      ...config,
      ejd: {
        username: ejdUser.trim(),
        password: ejdPass.trim(),
        target_store_number: '34533',
        target_store_name: 'Amber Worldwide LLC',
      },
      walmart: {
        client_id: wmtClientId.trim(),
        client_secret: wmtClientSecret.trim(),
        channel_type: wmtChannel.trim(),
        environment: 'production',
      },
      claude: {
        api_key: claudeKey.trim(),
        model_name: claudeModel,
        enabled: claudeEnabled,
      },
    };

    const ok = await updateConfig(newConfig);
    if (ok) {
      setSaveStatus('✅ Credentials securely encrypted and saved to local vault.');
      setTimeout(() => setSaveStatus(''), 4000);
    } else {
      setSaveStatus('❌ Failed to save credentials.');
    }
  };

  const handleClearVault = async () => {
    const confirm = window.confirm('Are you sure you want to delete all saved credentials from the local vault?');
    if (!confirm) return;

    if (window.electronAPI) {
      await window.electronAPI.clearVault();
    }

    setEjdUser('');
    setEjdPass('');
    setWmtClientId('');
    setWmtClientSecret('');
    setWmtChannel('');
    setClaudeKey('');
    setClaudeEnabled(false);
    setSaveStatus('🗑️ Local vault cleared.');
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto pr-1">
      {/* ── Group 1: EJD Portal Credentials ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-5 shadow-md space-y-4 shrink-0">
        <h2 className="text-xs font-bold text-brand-400 uppercase tracking-wider flex items-center gap-2">
          <Store className="w-4 h-4" />
          <span>1. Emery Jensen Distribution (EJD) Portal Credentials</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">User ID / Login:</label>
            <input
              type="text"
              value={ejdUser}
              onChange={(e) => setEjdUser(e.target.value)}
              placeholder="Enter EJD portal user ID"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Password:</label>
            <div className="relative">
              <input
                type={showEjdPass ? 'text' : 'password'}
                value={ejdPass}
                onChange={(e) => setEjdPass(e.target.value)}
                placeholder="Enter EJD portal password"
                className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 pr-10 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
              />
              <button
                type="button"
                onClick={() => setShowEjdPass(!showEjdPass)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
              >
                {showEjdPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-surface-800 gap-3 flex-wrap">
          <div className="text-xs text-slate-400 font-mono">
            Active Target Store:{' '}
            <b className="text-brand-300">Store #34533 (Amber Worldwide LLC, Cypress, TX)</b>
          </div>

          <div className="flex items-center space-x-3 flex-wrap justify-end">
            <button
              type="button"
              onClick={handleToggleEjdHeadless}
              disabled={ejdTestStatus.status === 'testing'}
              title={
                ejdHeadless
                  ? 'Headless ON — browser runs hidden. Click to show the browser during login tests / sandbox / batch.'
                  : 'Headless OFF — browser is visible. Click to hide the browser (recommended for production).'
              }
              className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 border transition-colors ${
                ejdHeadless
                  ? 'bg-surface-800 hover:bg-surface-700 text-slate-300 border-surface-700'
                  : 'bg-amber-950/60 hover:bg-amber-900/70 text-amber-300 border-amber-700/60'
              }`}
            >
              {ejdHeadless ? <MonitorOff className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
              <span>Headless: {ejdHeadless ? 'ON' : 'OFF'}</span>
            </button>

            <button
              onClick={handleTestEjd}
              disabled={ejdTestStatus.status === 'testing'}
              className="px-4 py-2 bg-surface-800 hover:bg-surface-700 text-brand-300 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-surface-700 transition-colors"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{ejdTestStatus.status === 'testing' ? 'Testing...' : 'Test EJD Login'}</span>
            </button>

            {ejdTestStatus.status !== 'idle' && (
              <span
                className={`text-xs font-mono font-bold flex items-center gap-1 max-w-md ${
                  ejdTestStatus.status === 'success'
                    ? 'text-emerald-400'
                    : ejdTestStatus.status === 'fail'
                    ? 'text-rose-400'
                    : 'text-sky-400'
                }`}
              >
                {ejdTestStatus.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                {ejdTestStatus.status === 'fail' && <XCircle className="w-3.5 h-3.5 shrink-0" />}
                <span>{ejdTestStatus.message}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Group 2: Walmart Marketplace API ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-5 shadow-md space-y-4 shrink-0">
        <h2 className="text-xs font-bold text-blue-400 uppercase tracking-wider flex items-center gap-2">
          <ShoppingBag className="w-4 h-4" />
          <span>2. Walmart Marketplace API Credentials (OAuth 2.0)</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Client ID:</label>
            <input
              type="text"
              value={wmtClientId}
              onChange={(e) => setWmtClientId(e.target.value)}
              placeholder="e.g., 90123abc-4567-89de-f012-3456789abcde"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Client Secret:</label>
            <div className="relative">
              <input
                type={showWmtSecret ? 'text' : 'password'}
                value={wmtClientSecret}
                onChange={(e) => setWmtClientSecret(e.target.value)}
                placeholder="Enter Walmart Client Secret"
                className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 pr-10 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
              />
              <button
                type="button"
                onClick={() => setShowWmtSecret(!showWmtSecret)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
              >
                {showWmtSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-surface-800">
          <div className="space-y-1 w-72">
            <label className="text-[11px] font-semibold text-slate-400">Channel Type (Optional):</label>
            <input
              type="text"
              value={wmtChannel}
              onChange={(e) => setWmtChannel(e.target.value)}
              placeholder="e.g. channel type ID"
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-1.5 text-xs font-mono text-slate-200 focus:outline-none"
            />
          </div>

          <div className="flex items-center space-x-3">
            <button
              onClick={handleTestWalmart}
              disabled={wmtTestStatus.status === 'testing'}
              className="px-4 py-2 bg-surface-800 hover:bg-surface-700 text-blue-300 rounded-lg text-xs font-bold flex items-center gap-1.5 border border-surface-700 transition-colors"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>{wmtTestStatus.status === 'testing' ? 'Testing...' : 'Test Walmart API Token'}</span>
            </button>

            {wmtTestStatus.status !== 'idle' && (
              <span
                className={`text-xs font-mono font-bold flex items-center gap-1 ${
                  wmtTestStatus.status === 'success'
                    ? 'text-emerald-400'
                    : wmtTestStatus.status === 'fail'
                    ? 'text-rose-400'
                    : 'text-sky-400'
                }`}
              >
                {wmtTestStatus.status === 'success' && <CheckCircle2 className="w-3.5 h-3.5" />}
                {wmtTestStatus.status === 'fail' && <XCircle className="w-3.5 h-3.5" />}
                <span>{wmtTestStatus.message}</span>
              </span>
            )}
          </div>
        </div>
      </div>

      {/* ── Group 3: Anthropic Claude AI ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-5 shadow-md space-y-4 shrink-0">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-bold text-indigo-400 uppercase tracking-wider flex items-center gap-2">
            <BrainCircuit className="w-4 h-4" />
            <span>3. Anthropic Claude AI (Ambiguous Match Resolution)</span>
          </h2>

          <label className="flex items-center space-x-2 text-xs text-slate-200 cursor-pointer select-none font-semibold">
            <input
              type="checkbox"
              checked={claudeEnabled}
              onChange={(e) => setClaudeEnabled(e.target.checked)}
              className="rounded bg-surface-950 border-surface-700 text-brand-500 focus:ring-0"
            />
            <span>Enable Claude AI evaluation for MANUAL_REVIEW items</span>
          </label>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Claude API Key:</label>
            <div className="relative">
              <input
                type={showClaudeKey ? 'text' : 'password'}
                value={claudeKey}
                onChange={(e) => setClaudeKey(e.target.value)}
                placeholder="sk-ant-api03-..."
                className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 pr-10 text-xs font-mono text-slate-200 focus:outline-none focus:border-brand-500"
              />
              <button
                type="button"
                onClick={() => setShowClaudeKey(!showClaudeKey)}
                className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-200"
              >
                {showClaudeKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-slate-300">Model Selection:</label>
            <select
              value={claudeModel}
              onChange={(e) => setClaudeModel(e.target.value)}
              className="w-full bg-surface-950 border border-surface-700 rounded-lg p-2.5 text-xs text-slate-200 focus:outline-none font-mono"
            >
              <option value="claude-3-haiku-20240307">Claude 3 Haiku (Fast & Cost Effective - $0.25/M)</option>
              <option value="claude-3-5-haiku-20241022">Claude 3.5 Haiku (High Speed - $0.80/M)</option>
              <option value="claude-3-5-sonnet-20241022">Claude 3.5 Sonnet (Deep Reasoning - $3.00/M)</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Group 4: Vault Actions ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3">
          <button
            onClick={handleSaveAll}
            className="px-6 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-extrabold flex items-center gap-2 shadow-md transition-all active:scale-95"
          >
            <Save className="w-4 h-4" />
            <span>Save & Encrypt Credentials to Vault</span>
          </button>

          <button
            onClick={handleClearVault}
            className="px-4 py-2.5 bg-surface-800 hover:bg-rose-950 text-rose-300 rounded-xl text-xs font-bold border border-surface-700 hover:border-rose-800 flex items-center gap-1.5 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Clear Stored Vault</span>
          </button>

          {saveStatus && <span className="text-xs font-mono font-bold pl-2">{saveStatus}</span>}
        </div>

        <div className="flex items-center space-x-2 text-slate-400 text-xs font-mono">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>AES-256-GCM / PBKDF2 Machine Encrypted Vault</span>
        </div>
      </div>
    </div>
  );
};
