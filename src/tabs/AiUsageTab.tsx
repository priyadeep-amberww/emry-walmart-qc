import React, { useEffect, useState } from 'react';
import { BrainCircuit, RefreshCw, Download, Trash2, CheckCircle2, XCircle, DollarSign, Zap } from 'lucide-react';
import { KpiCard } from '../components/KpiCard';
import { LiveEventPayload } from '../../electron/types/models';

interface AIUsageStats {
  total_calls: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  verdicts: {
    'Same Product': number;
    'Different Product': number;
    'Uncertain': number;
    'Error': number;
  };
  recent_evaluations: Array<{
    timestamp: string;
    sku: string;
    title: string;
    model: string;
    prompt_tokens: number;
    completion_tokens: number;
    cost_usd: number;
    verdict: string;
    explanation: string;
  }>;
}

export const AiUsageTab: React.FC = () => {
  const [stats, setStats] = useState<AIUsageStats>({
    total_calls: 0,
    prompt_tokens: 0,
    completion_tokens: 0,
    total_tokens: 0,
    estimated_cost_usd: 0.0,
    verdicts: {
      'Same Product': 0,
      'Different Product': 0,
      'Uncertain': 0,
      'Error': 0,
    },
    recent_evaluations: [],
  });
  const [statusMsg, setStatusMsg] = useState<string>('');

  const loadUsageStats = async () => {
    if (!window.electronAPI) return;
    try {
      const data = await window.electronAPI.getAiUsage();
      if (data) {
        setStats(data);
      }
    } catch (e) {
      console.error('Failed to load AI stats:', e);
    }
  };

  useEffect(() => {
    loadUsageStats();
  }, []);

  const handleResetCounters = async () => {
    if (!window.electronAPI) return;
    const confirm = window.confirm(
      'Are you sure you want to reset all accumulated AI token counters and evaluation audit history?'
    );
    if (!confirm) return;

    await window.electronAPI.resetAiUsage();
    await loadUsageStats();
    setStatusMsg('Counters reset to zero.');
  };

  const handleExportCsv = async () => {
    if (!window.electronAPI) return;
    if (stats.recent_evaluations.length === 0) {
      setStatusMsg('⚠️ No AI evaluations recorded yet.');
      return;
    }

    const savePath = await window.electronAPI.saveFileDialog({
      defaultPath: 'Claude_AI_Usage_Audit.csv',
      filters: [{ name: 'CSV File', extensions: ['csv'] }],
    });

    if (savePath) {
      // Build CSV
      const headers = ['Timestamp', 'SKU', 'Title', 'Model', 'Prompt Tokens', 'Completion Tokens', 'Cost USD', 'Verdict', 'Explanation'];
      const rows = stats.recent_evaluations.map((e) => [
        `"${e.timestamp}"`,
        `"${e.sku}"`,
        `"${e.title.replace(/"/g, '""')}"`,
        `"${e.model}"`,
        e.prompt_tokens,
        e.completion_tokens,
        e.cost_usd,
        `"${e.verdict}"`,
        `"${(e.explanation || '').replace(/"/g, '""')}"`,
      ]);

      const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
      if (window.electronAPI) {
        await window.electronAPI.writeFile(savePath, '\ufeff' + csvContent);
        setStatusMsg(`📄 AI Audit History exported to: ${savePath}`);
      }
    }
  };

  return (
    <div className="flex flex-col h-full space-y-4 overflow-y-auto pr-1">
      {/* ── 1. Top KPI Metrics Row ── */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 shrink-0">
        <KpiCard
          label="Total AI Calls"
          value={stats.total_calls.toLocaleString()}
          subValue="Evaluations"
          accentColor="brand"
          icon={BrainCircuit}
        />
        <KpiCard
          label="Tokens Consumed"
          value={stats.total_tokens.toLocaleString()}
          subValue={`In: ${stats.prompt_tokens} / Out: ${stats.completion_tokens}`}
          accentColor="purple"
          icon={Zap}
        />
        <KpiCard
          label="Estimated Cost (USD)"
          value={`$${stats.estimated_cost_usd.toFixed(4)}`}
          subValue="Cumulative"
          accentColor="green"
          icon={DollarSign}
        />
        <KpiCard
          label="Same Product (PASS)"
          value={(stats.verdicts['Same Product'] || 0).toLocaleString()}
          subValue="Approved by AI"
          accentColor="green"
          icon={CheckCircle2}
        />
        <KpiCard
          label="Different Product (FAIL)"
          value={(stats.verdicts['Different Product'] || 0).toLocaleString()}
          subValue="Rejected by AI"
          accentColor="red"
          icon={XCircle}
        />
      </div>

      {/* ── 2. Action Toolbar ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-3 shadow-md flex items-center justify-between shrink-0">
        <div className="flex items-center space-x-3">
          <button
            onClick={() => {
              loadUsageStats();
              setStatusMsg('Usage metrics refreshed.');
            }}
            className="px-3.5 py-2 bg-surface-800 hover:bg-surface-700 text-slate-200 text-xs font-bold rounded-lg border border-surface-700 flex items-center gap-1.5 transition-colors"
          >
            <RefreshCw className="w-3.5 h-3.5 text-brand-400" />
            <span>Refresh Usage Metrics</span>
          </button>

          <button
            onClick={handleExportCsv}
            className="px-3.5 py-2 bg-surface-800 hover:bg-surface-700 text-brand-300 text-xs font-bold rounded-lg border border-surface-700 flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export AI Audit History (.csv)</span>
          </button>

          {statusMsg && <span className="text-xs font-mono text-brand-300 pl-2">{statusMsg}</span>}
        </div>

        <button
          onClick={handleResetCounters}
          className="px-3 py-1.5 bg-rose-950 hover:bg-rose-900 text-rose-300 text-xs font-bold rounded-lg border border-rose-800/60 flex items-center gap-1.5 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Reset Usage Counters</span>
        </button>
      </div>

      {/* ── 3. Recent AI Evaluations Table ── */}
      <div className="bg-surface-900 border border-surface-800 rounded-xl p-4 shadow-md flex-1 flex flex-col min-h-[300px] overflow-hidden">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2.5 flex items-center justify-between">
          <span>Recent Claude AI Evaluations Log</span>
          <span className="text-xs font-mono text-slate-500">
            Showing last {stats.recent_evaluations.length} calls
          </span>
        </h3>

        <div className="flex-1 overflow-auto rounded-lg border border-surface-800 bg-surface-950">
          <table className="w-full text-left text-xs font-mono border-collapse">
            <thead className="bg-surface-900 sticky top-0 border-b border-surface-800 text-slate-400 font-bold uppercase text-[11px]">
              <tr>
                <th className="p-2.5">Timestamp</th>
                <th className="p-2.5 text-brand-400">SKU</th>
                <th className="p-2.5">Product Title</th>
                <th className="p-2.5">Model</th>
                <th className="p-2.5">Tokens (In / Out)</th>
                <th className="p-2.5 text-right">Cost ($)</th>
                <th className="p-2.5 text-center">AI Verdict</th>
                <th className="p-2.5">Claude Rationale / Explanation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-surface-800/60">
              {stats.recent_evaluations.map((item, idx) => (
                <tr key={idx} className="hover:bg-surface-800/40 transition-colors">
                  <td className="p-2 text-slate-500">{item.timestamp}</td>
                  <td className="p-2 text-brand-300 font-bold">{item.sku}</td>
                  <td className="p-2 text-slate-300 truncate max-w-[180px]" title={item.title}>
                    {item.title}
                  </td>
                  <td className="p-2 text-slate-400">{item.model}</td>
                  <td className="p-2 text-slate-300">
                    {item.prompt_tokens} / {item.completion_tokens}
                  </td>
                  <td className="p-2 text-right text-emerald-400 font-bold">${item.cost_usd.toFixed(5)}</td>
                  <td className="p-2 text-center">
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        item.verdict === 'Same Product'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : item.verdict === 'Different Product'
                          ? 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'
                      }`}
                    >
                      {item.verdict}
                    </span>
                  </td>
                  <td className="p-2 text-slate-300 font-sans text-xs max-w-[280px]">{item.explanation}</td>
                </tr>
              ))}

              {stats.recent_evaluations.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-12 text-center text-slate-600 font-sans text-xs">
                    No Claude AI calls executed yet. Enable Claude AI in CREDENTIALS or SETTINGS to run AI-assisted evaluations.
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
