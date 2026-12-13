import {useMemo} from 'react';
import {Database, Layers, ShieldCheck, Wrench} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import {APP_VERSION} from '../../config/version';
import type {
  CreateGlobalAccountInput,
  CreateSandboxInput,
  GlobalGoogleAccount,
  SandboxSummary,
} from '../../types/sandbox';
import {formatBytes} from '../sandboxes/SandboxApi';
import {GoogleVaultTab} from '../vault/GoogleVaultTab';
import {MaintenanceTab} from './MaintenanceTab';
import {SandboxesTab} from './SandboxesTab';

export type DashboardTabId = 'sandboxes' | 'google-vault' | 'maintenance';

export interface DataManagerProps {
  activeTab: DashboardTabId;
  onChangeTab: (tab: DashboardTabId) => void;
  sandboxes: SandboxSummary[];
  globalAccounts: GlobalGoogleAccount[];
  openSandboxIds: string[];
  sleepingSandboxIds: string[];
  autoSleepMinutes: number;
  copy: Translations;
  onOpenSandbox: (id: string) => void;
  onSleepSandbox: (id: string) => Promise<void>;
  onWakeSandbox: (id: string) => void;
  onInspectSandbox: (id: string) => void;
  onEditSandbox: (sandbox: SandboxSummary) => void;
  onCloneSandbox: (sandbox: SandboxSummary) => void;
  onRequestDelete: (sandbox: SandboxSummary) => void;
  onNewSandbox: () => void;
  onBulkOpen: (ids: string[]) => Promise<void>;
  onBulkSleep: (ids: string[]) => Promise<void>;
  onBulkWake: (ids: string[]) => void;
  onBulkClearCookies: (ids: string[]) => Promise<void>;
  onBulkClearCache: (ids: string[]) => Promise<void>;
  onBulkDelete: (ids: string[]) => Promise<void>;
  onAddGlobalAccount: () => void;
  onEditGlobalAccount: (account: GlobalGoogleAccount) => void;
  onDeleteGlobalAccount: (account: GlobalGoogleAccount) => void;
  onLaunchReLoginInSandbox: (account: GlobalGoogleAccount, sandboxId: string) => void;
  onCreateSandboxWithAccount: (account: GlobalGoogleAccount) => void;
  onChangeAutoSleep: (minutes: number) => void;
  onSleepInactiveTabs: () => Promise<void>;
  onWakeAllTabs: () => void;
  onClearAllCaches: () => Promise<void>;
  onRefreshStats: () => Promise<void>;
  onImportBackup: (payload: {
    sandboxes: CreateSandboxInput[];
    globalAccounts: CreateGlobalAccountInput[];
  }) => Promise<{sandboxesAdded: number; accountsAdded: number}>;
}

export function DataManager({
  activeTab,
  onChangeTab,
  sandboxes,
  globalAccounts,
  openSandboxIds,
  sleepingSandboxIds,
  autoSleepMinutes,
  copy,
  onOpenSandbox,
  onSleepSandbox,
  onWakeSandbox,
  onInspectSandbox,
  onEditSandbox,
  onCloneSandbox,
  onRequestDelete,
  onNewSandbox,
  onBulkOpen,
  onBulkSleep,
  onBulkWake,
  onBulkClearCookies,
  onBulkClearCache,
  onBulkDelete,
  onAddGlobalAccount,
  onEditGlobalAccount,
  onDeleteGlobalAccount,
  onLaunchReLoginInSandbox,
  onCreateSandboxWithAccount,
  onChangeAutoSleep,
  onSleepInactiveTabs,
  onWakeAllTabs,
  onClearAllCaches,
  onRefreshStats,
  onImportBackup,
}: DataManagerProps) {
  const totals = useMemo(() => {
    const awake = openSandboxIds.filter((id) => !sleepingSandboxIds.includes(id)).length;
    const sleeping = openSandboxIds.filter((id) => sleepingSandboxIds.includes(id)).length;
    return sandboxes.reduce(
      (acc, s) => {
        acc.cookies += s.cookieCount;
        acc.cacheBytes += s.cacheSizeBytes;
        return acc;
      },
      {cookies: 0, cacheBytes: 0, awake, sleeping}
    );
  }, [sandboxes, openSandboxIds, sleepingSandboxIds]);

  return (
    <div className="flex flex-col h-full bg-[#F6F7FA]">
      {/* Command Dashboard Header & Section Tabs */}
      <div className="px-6 py-3 bg-white border-b border-[#DFE4EC] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-slate-900">SandVault Command Dashboard</h1>
          <p className="text-xs text-slate-500">
            v{APP_VERSION} · Isolated WebView2 Partitions, Global Google Vault &amp; Batch Controls
          </p>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-[#EDF0F5] rounded-md border border-[#DFE4EC]">
          <button
            type="button"
            onClick={() => onChangeTab('sandboxes')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'sandboxes'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Sandboxes &amp; Sessions ({sandboxes.length})</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('google-vault')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'google-vault'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
            <span>Google &amp; Passkeys ({globalAccounts.length})</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('maintenance')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === 'maintenance'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            <span>Maintenance &amp; Backup</span>
          </button>
        </div>
      </div>

      {/* Scrollable Dashboard Content */}
      <div className="flex-1 overflow-y-auto p-5">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* Unified 4-Stat Command Strip */}
          <div className="bg-white border border-[#DFE4EC] rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EBEEF3]">
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">Sandboxes &amp; RAM</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {sandboxes.length}{' '}
                <span className="text-xs font-normal text-slate-500">
                  ({totals.awake} awake · {totals.sleeping} sleep)
                </span>
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">Global Google Vault</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {globalAccounts.length}{' '}
                <span className="text-xs font-normal text-slate-500">accounts &amp; passkeys</span>
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">{copy.cookiesLabel}</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {totals.cookies}
              </div>
            </div>
            <div className="px-4 py-3 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-medium text-slate-500">Disk &amp; Cache</div>
                <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatBytes(totals.cacheBytes)}
                </div>
              </div>
              <Database className="w-4 h-4 text-slate-300" />
            </div>
          </div>

          {activeTab === 'sandboxes' && (
            <SandboxesTab
              sandboxes={sandboxes}
              globalAccounts={globalAccounts}
              openSandboxIds={openSandboxIds}
              sleepingSandboxIds={sleepingSandboxIds}
              copy={copy}
              onOpenSandbox={onOpenSandbox}
              onSleepSandbox={onSleepSandbox}
              onWakeSandbox={onWakeSandbox}
              onInspectSandbox={onInspectSandbox}
              onEditSandbox={onEditSandbox}
              onCloneSandbox={onCloneSandbox}
              onRequestDelete={onRequestDelete}
              onNewSandbox={onNewSandbox}
              onBulkOpen={onBulkOpen}
              onBulkSleep={onBulkSleep}
              onBulkWake={onBulkWake}
              onBulkClearCookies={onBulkClearCookies}
              onBulkClearCache={onBulkClearCache}
              onBulkDelete={onBulkDelete}
            />
          )}

          {activeTab === 'google-vault' && (
            <GoogleVaultTab
              accounts={globalAccounts}
              sandboxes={sandboxes}
              onAddAccount={onAddGlobalAccount}
              onEditAccount={onEditGlobalAccount}
              onDeleteAccount={onDeleteGlobalAccount}
              onLaunchReLoginInSandbox={onLaunchReLoginInSandbox}
              onCreateSandboxWithAccount={onCreateSandboxWithAccount}
            />
          )}

          {activeTab === 'maintenance' && (
            <MaintenanceTab
              sandboxes={sandboxes}
              globalAccounts={globalAccounts}
              openSandboxIds={openSandboxIds}
              sleepingSandboxIds={sleepingSandboxIds}
              autoSleepMinutes={autoSleepMinutes}
              onChangeAutoSleep={onChangeAutoSleep}
              onSleepInactiveTabs={onSleepInactiveTabs}
              onWakeAllTabs={onWakeAllTabs}
              onClearAllCaches={onClearAllCaches}
              onRefreshStats={onRefreshStats}
              onImportBackup={onImportBackup}
            />
          )}
        </div>
      </div>
    </div>
  );
}
