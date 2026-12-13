import React, {useRef, useState} from 'react';
import {
  Download,
  HardDrive,
  Moon,
  Play,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';
import {APP_VERSION} from '../../config/version';
import type {
  CreateGlobalAccountInput,
  CreateSandboxInput,
  GlobalGoogleAccount,
  SandboxSummary,
} from '../../types/sandbox';
import {formatBytes} from '../sandboxes/SandboxApi';
import {Button} from '../../components/ui/Button';

export interface MaintenanceTabProps {
  sandboxes: SandboxSummary[];
  globalAccounts: GlobalGoogleAccount[];
  openSandboxIds: string[];
  sleepingSandboxIds: string[];
  autoSleepMinutes: number;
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

export function MaintenanceTab({
  sandboxes,
  globalAccounts,
  openSandboxIds,
  sleepingSandboxIds,
  autoSleepMinutes,
  onChangeAutoSleep,
  onSleepInactiveTabs,
  onWakeAllTabs,
  onClearAllCaches,
  onRefreshStats,
  onImportBackup,
}: MaintenanceTabProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const awakeCount = openSandboxIds.filter((id) => !sleepingSandboxIds.includes(id)).length;
  const sleepingOpenCount = openSandboxIds.filter((id) => sleepingSandboxIds.includes(id)).length;
  const totalDiskBytes = sandboxes.reduce((sum, s) => sum + s.cacheSizeBytes, 0);

  const runAction = async (key: string, fn: () => Promise<void>, successText: string) => {
    setBusyKey(key);
    setNotice(null);
    try {
      await fn();
      setNotice(successText);
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportWorkspaceBackup = () => {
    const payload = {
      app: 'SandVault',
      version: APP_VERSION,
      exportedAt: new Date().toISOString(),
      sandboxes: sandboxes.map((s) => ({
        name: s.name,
        targetUrl: s.targetUrl,
        username: s.username,
        password: s.password,
        notes: s.notes,
        userAgent: s.userAgent,
        proxyUrl: s.proxyUrl || '',
        globalAccountId: s.globalAccountId || '',
        accentColor: s.accentColor,
        group: s.group,
      })),
      globalAccounts: globalAccounts.map((a) => ({
        label: a.label,
        email: a.email,
        password: a.password,
        passkeyMethod: a.passkeyMethod,
        passkeyHint: a.passkeyHint,
        totpSecret: a.totpSecret,
        recoveryCodes: a.recoveryCodes,
        notes: a.notes,
      })),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sandvault-backup-v${APP_VERSION}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setNotice(
      `Exported ${sandboxes.length} sandboxes and ${globalAccounts.length} global Google accounts.`
    );
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusyKey('import');
    setNotice(null);
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as {
        sandboxes?: CreateSandboxInput[];
        globalAccounts?: CreateGlobalAccountInput[];
      };
      const result = await onImportBackup({
        sandboxes: Array.isArray(parsed.sandboxes) ? parsed.sandboxes : [],
        globalAccounts: Array.isArray(parsed.globalAccounts) ? parsed.globalAccounts : [],
      });
      setNotice(
        `Imported ${result.sandboxesAdded} sandboxes and ${result.accountsAdded} global Google accounts.`
      );
    } catch (err) {
      setNotice(err instanceof Error ? `Import failed: ${err.message}` : 'Invalid backup JSON.');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-4">
      {notice && (
        <div className="px-3.5 py-2.5 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-center justify-between gap-2">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-medium text-blue-700 hover:underline cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: Memory & Auto-Sleep */}
        <div className="bg-white border border-[#DFE4EC] rounded-lg p-4 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Moon className="w-4 h-4 text-amber-600" />
              <span>RAM Saver &amp; Tab Sleep</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              <span className="font-mono tabular-nums font-medium text-slate-800">{awakeCount}</span>{' '}
              awake ·{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {sleepingOpenCount}
              </span>{' '}
              sleeping tabs. Sleeping frees WebView2 memory while keeping cookies intact.
            </p>
            <div className="pt-1">
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Auto-Sleep Idle Tabs
              </label>
              <select
                value={autoSleepMinutes}
                onChange={(e) => onChangeAutoSleep(Number(e.target.value))}
                className="w-full h-8 px-2.5 text-xs rounded-md border border-[#CFD5DF] bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
              >
                <option value={0}>Off (keep all tabs awake)</option>
                <option value={1}>After 1 minute</option>
                <option value={5}>After 5 minutes</option>
                <option value={15}>After 15 minutes</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EBEEF3]">
            <Button
              size="sm"
              variant="secondary"
              disabled={busyKey !== null}
              onClick={() =>
                runAction('sleep', onSleepInactiveTabs, 'Inactive open tabs put to sleep.')
              }
            >
              <Moon className="w-3.5 h-3.5 text-amber-600" />
              Sleep Inactive
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busyKey !== null || sleepingOpenCount === 0}
              onClick={() => {
                onWakeAllTabs();
                setNotice('Woke all sleeping workspace tabs.');
              }}
            >
              <Play className="w-3.5 h-3.5 text-blue-600" />
              Wake All
            </Button>
          </div>
        </div>

        {/* Card 2: Cache & Partition Hygiene */}
        <div className="bg-white border border-[#DFE4EC] rounded-lg p-4 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <HardDrive className="w-4 h-4 text-slate-700" />
              <span>Disk Cache &amp; Storage Hygiene</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Total tracked disk &amp; HTTP cache across{' '}
              <span className="font-mono tabular-nums font-medium text-slate-800">
                {sandboxes.length}
              </span>{' '}
              sandboxes:{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-900">
                {formatBytes(totalDiskBytes)}
              </span>
              . Clearing HTTP cache reclaims disk space without logging you out.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EBEEF3]">
            <Button
              size="sm"
              variant="secondary"
              disabled={busyKey !== null || sandboxes.length === 0}
              onClick={() =>
                runAction(
                  'cache',
                  onClearAllCaches,
                  'Cleared HTTP cache across all sandboxes (cookies preserved).'
                )
              }
            >
              <Trash2 className="w-3.5 h-3.5 text-red-600" />
              Clear All HTTP Cache
            </Button>
            <Button
              size="sm"
              variant="ghost"
              disabled={busyKey !== null}
              onClick={() => runAction('stats', onRefreshStats, 'Refreshed storage & cookie counts.')}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busyKey === 'stats' ? 'animate-spin' : ''}`} />
              Refresh Stats
            </Button>
          </div>
        </div>

        {/* Card 3: Portable Backup & Restore */}
        <div className="bg-white border border-[#DFE4EC] rounded-lg p-4 flex flex-col justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
              <Download className="w-4 h-4 text-blue-600" />
              <span>Workspace JSON Backup &amp; Restore</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Export all sandbox profiles, proxy configurations, and Global Google &amp; Passkey Vault entries into a single portable JSON file, or restore them on another PC.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EBEEF3]">
            <Button size="sm" variant="primary" onClick={handleExportWorkspaceBackup}>
              <Download className="w-3.5 h-3.5" />
              Export Backup
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={busyKey === 'import'}
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload className="w-3.5 h-3.5" />
              {busyKey === 'import' ? 'Importing...' : 'Import JSON'}
            </Button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelected}
              className="hidden"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
