import {useMemo, useState} from 'react';
import {
  Check,
  Copy,
  CopyPlus,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Search,
  Shield,
  Trash2,
} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {SandboxSummary} from '../../types/sandbox';
import {formatBytes, formatProxyDisplay, formatRelativeTime} from '../sandboxes/SandboxApi';
import {Button} from '../../components/ui/Button';
import {EmptyState} from '../../components/ui/EmptyState';

export interface DataManagerProps {
  sandboxes: SandboxSummary[];
  copy: Translations;
  onOpenSandbox: (id: string) => void;
  onInspectSandbox: (id: string) => void;
  onEditSandbox: (sandbox: SandboxSummary) => void;
  onCloneSandbox: (sandbox: SandboxSummary) => void;
  onRequestDelete: (sandbox: SandboxSummary) => void;
  onNewSandbox: () => void;
}

export function DataManager({
  sandboxes,
  copy,
  onOpenSandbox,
  onInspectSandbox,
  onEditSandbox,
  onCloneSandbox,
  onRequestDelete,
  onNewSandbox,
}: DataManagerProps) {
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const s of sandboxes) {
      if (s.group) set.add(s.group);
    }
    return Array.from(set).sort();
  }, [sandboxes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sandboxes.filter((s) => {
      if (selectedGroup !== 'ALL' && s.group !== selectedGroup) return false;
      if (!q) return true;
      return (
        s.name.toLowerCase().includes(q) ||
        s.targetUrl.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q)
      );
    });
  }, [sandboxes, search, selectedGroup]);

  const totals = useMemo(() => {
    return sandboxes.reduce(
      (acc, s) => {
        acc.cookies += s.cookieCount;
        acc.storage += s.localStorageCount + s.sessionStorageCount;
        acc.cacheBytes += s.cacheSizeBytes;
        return acc;
      },
      {cookies: 0, storage: 0, cacheBytes: 0}
    );
  }, [sandboxes]);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1400);
  };

  return (
    <div className="space-y-6">
      {/* Summary Metric Strip (Single-Elevation, Tabular Numerals) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {copy.permanentSandboxes}
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {sandboxes.length}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {copy.cookiesLabel}
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {totals.cookies}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {copy.storageLabel}
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {totals.storage}
          </div>
        </div>

        <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {copy.cacheLabel}
          </div>
          <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900 dark:text-slate-100 mt-1">
            {formatBytes(totals.cacheBytes)}
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={copy.searchPlaceholder}
            className="w-full h-9 pl-9 pr-3 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            aria-label="Filter by group"
            className="h-9 px-3 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="ALL">{copy.allGroups}</option>
            {groups.map((grp) => (
              <option key={grp} value={grp}>
                {grp}
              </option>
            ))}
          </select>

          <Button variant="primary" size="md" onClick={onNewSandbox}>
            <Plus className="w-4 h-4" />
            {copy.newSandbox}
          </Button>
        </div>
      </div>

      {/* High-Density Permanent Sandboxes & Credentials Table */}
      {sandboxes.length === 0 ? (
        <EmptyState
          icon={<Shield className="w-5 h-5" />}
          title={copy.emptySandboxesTitle}
          description={copy.emptySandboxesDesc}
          action={
            <Button variant="primary" onClick={onNewSandbox}>
              <Plus className="w-4 h-4" />
              {copy.newSandbox}
            </Button>
          }
        />
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-3 px-4 whitespace-nowrap">{copy.colSandbox}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{copy.colTargetSite}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{copy.colCredentials}</th>
                  <th className="py-3 px-4 whitespace-nowrap">{copy.colIsolationData}</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">{copy.colLastActive}</th>
                  <th className="py-3 px-4 whitespace-nowrap text-right">{copy.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                {filtered.map((sbx) => {
                  const isRevealed = Boolean(revealedIds[sbx.id]);
                  return (
                    <tr
                      key={sbx.id}
                      className="hover:bg-slate-50/90 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2.5">
                          <span
                            className="w-2.5 h-2.5 rounded-xs shrink-0"
                            style={{backgroundColor: sbx.accentColor}}
                            aria-hidden="true"
                          />
                          <div className="min-w-0">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                              {sbx.name}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-slate-400">
                              {sbx.group} · {copy.permanentLabel}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300 max-w-[220px]">
                        <div className="truncate">{sbx.targetUrl}</div>
                        <div
                          className={`text-[11px] truncate mt-0.5 ${
                            sbx.proxyUrl
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          Network: {formatProxyDisplay(sbx.proxyUrl)}
                        </div>
                      </td>

                      <td className="py-3 px-4">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800 dark:text-slate-200">
                            <span className="truncate max-w-[160px]">
                              {sbx.username || '—'}
                            </span>
                            {sbx.username && (
                              <button
                                type="button"
                                onClick={() => handleCopy(`${sbx.id}-u`, sbx.username)}
                                title="Copy username"
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {copiedKey === `${sbx.id}-u` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            )}
                          </div>
                          {sbx.password && (
                            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500 dark:text-slate-400">
                              <span>{isRevealed ? sbx.password : '••••••••••'}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setRevealedIds((prev) => ({
                                    ...prev,
                                    [sbx.id]: !prev[sbx.id],
                                  }))
                                }
                                title={isRevealed ? 'Hide password' : 'Show password'}
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {isRevealed ? (
                                  <EyeOff className="w-3 h-3" />
                                ) : (
                                  <Eye className="w-3 h-3" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCopy(`${sbx.id}-p`, sbx.password)}
                                title="Copy password"
                                className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                              >
                                {copiedKey === `${sbx.id}-p` ? (
                                  <Check className="w-3 h-3 text-emerald-600" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                              </button>
                            </div>
                          )}
                        </div>
                      </td>

                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        {sbx.cookieCount} {copy.cookiesLabel} ·{' '}
                        {sbx.localStorageCount + sbx.sessionStorageCount} keys ·{' '}
                        {formatBytes(sbx.cacheSizeBytes)}
                      </td>

                      <td className="py-3 px-4 text-xs font-mono tabular-nums text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatRelativeTime(sbx.lastActiveAt)}
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => onOpenSandbox(sbx.id)}
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            {copy.openWindow}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onInspectSandbox(sbx.id)}
                            title={copy.inspectData}
                          >
                            <Database className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onCloneSandbox(sbx)}
                            title="Clone for another account"
                          >
                            <CopyPlus className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onEditSandbox(sbx)}
                            title={copy.editSandbox}
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onRequestDelete(sbx)}
                            title="Delete permanently"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
