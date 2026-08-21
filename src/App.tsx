import React from 'react';
import { useApp } from './context/AppContext';
import { Navbar } from './components/Navbar';
import { StatusBar } from './components/StatusBar';

import { UploadTab } from './tabs/UploadTab';
import { TelemetryTab } from './tabs/TelemetryTab';
import { OutputTab } from './tabs/OutputTab';
import { ExportTab } from './tabs/ExportTab';
import { LogsTab } from './tabs/LogsTab';
import { SandboxTab } from './tabs/SandboxTab';
import { AiUsageTab } from './tabs/AiUsageTab';
import { CredentialsTab } from './tabs/CredentialsTab';
import { SettingsTab } from './tabs/SettingsTab';

export const App: React.FC = () => {
  const { activeTab } = useApp();

  return (
    <div className="flex flex-col h-screen w-screen bg-surface-950 text-slate-100 overflow-hidden font-sans">
      {/* 9 Uppercase Navigation Navbar */}
      <Navbar />

      {/* Main Tab Content Display */}
      <main className="flex-1 p-4 overflow-hidden">
        {activeTab === 'BATCH UPLOAD' && <UploadTab />}
        {activeTab === 'TELEMETRY' && <TelemetryTab />}
        {activeTab === 'OUTPUT' && <OutputTab />}
        {activeTab === 'EXPORT' && <ExportTab />}
        {activeTab === 'LOGS' && <LogsTab />}
        {activeTab === 'SANDBOX' && <SandboxTab />}
        {activeTab === 'AI USAGE' && <AiUsageTab />}
        {activeTab === 'CREDENTIALS' && <CredentialsTab />}
        {activeTab === 'SETTINGS' && <SettingsTab />}
      </main>

      {/* Persistent Bottom Status Bar */}
      <StatusBar />
    </div>
  );
};

export default App;
