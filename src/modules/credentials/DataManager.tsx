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
  X,
} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import {APP_VERSION} from '../../config/version';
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
    <div className="flex flex-col h-full bg-[#F6F7FA]">
      {/* Native Desktop Directory Command Header */}
      <div className="px-6 py-3.5 bg-white border-b border-[#DFE4EC] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="min-w-0">
          <h1 className="text-sm font-semibold text-slate-900">Saved Sandboxes &amp; Partitions</h1>
          <p className="text-xs text-slate-500">
            SandVault Desktop v{APP_VERSION} · Permanent isolated WebView2 profiles
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={copy.searchPlaceholder}
              className="w-full h-8 pl-8 pr-7 text-xs rounded-md border border-[#D4DAE3] bg-[#F8F9FB] focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <select
            value={selectedGroup}
            onChange={(e) => setSelectedGroup(e.target.value)}
            aria-label="Filter by group"
            className="h-8 px-2.5 text-xs rounded-md border border-[#D4DAE3] bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">{copy.allGroups}</option>
            {groups.map((grp) => (
              <option key={grp} value={grp}>
                {grp}
              </option>
            ))}
          </select>

          <Button variant="primary" size="md" onClick={onNewSandbox}>
            <Plus className="w-3.5 h-3.5" />
            {copy.newSandbox}
          </Button>
        </div>
      </div>

      {/* Scrollable Directory Content */}
      <div className="flex-1 overflow-y-auto p-5">
        <div className="max-w-6xl mx-auto space-y-4">
          {/* Unified Single-Elevation Summary Strip */}
          <div className="bg-white border border-[#DFE4EC] rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[#EBEEF3]">
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">
                {copy.permanentSandboxes}
              </div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {sandboxes.length}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">{copy.cookiesLabel}</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {totals.cookies}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">{copy.storageLabel}</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {totals.storage}
              </div>
            </div>
            <div className="px-4 py-3">
              <div className="text-[11px] font-medium text-slate-500">{copy.cacheLabel}</div>
              <div className="text-lg font-semibold font-mono tabular-nums text-slate-900 mt-0.5">
                {formatBytes(totals.cacheBytes)}
              </div>
            </div>
          </div>

          {/* High-Density Permanent Sandboxes Table */}
          {sandboxes.length === 0 ? (
            <div className="flex justify-center pt-6">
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
            </div>
          ) : (
            <div className="bg-white border border-[#DFE4EC] rounded-lg overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8F9FB] border-b border-[#DFE4EC] text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 px-4 whitespace-nowrap">{copy.colSandbox}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{copy.colTargetSite}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{copy.colCredentials}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap">{copy.colIsolationData}</th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">
                        {copy.colLastActive}
                      </th>
                      <th className="py-2.5 px-4 whitespace-nowrap text-right">
                        {copy.colActions}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EBEEF3] text-xs">
                    {filtered.map((sbx) => {
                      const isRevealed = Boolean(revealedIds[sbx.id]);
                      return (
                        <tr key={sbx.id} className="hover:bg-[#F7F9FC] transition-colors">
                          <td className="py-2.5 px-4">
                            <div className="flex items-center gap-2.5">
                              <span
                                className="w-2 h-2 rounded-xs shrink-0"
                                style={{backgroundColor: sbx.accentColor}}
                                aria-hidden="true"
                              />
                              <div className="min-w-0">
                                <div className="font-medium text-slate-900 truncate max-w-[200px]">
                                  {sbx.name}
                                </div>
                                <div className="text-[11px] text-slate-500">
                                  {sbx.group} · {copy.permanentLabel}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-2.5 px-4 font-mono text-xs text-slate-700 max-w-[220px] select-text">
                            <div className="truncate">{sbx.targetUrl}</div>
                            <div
                              className={`text-[11px] truncate mt-0.5 ${
                                sbx.proxyUrl ? 'text-emerald-700' : 'text-slate-400'
                              }`}
                            >
                              Network: {formatProxyDisplay(sbx.proxyUrl)}
                            </div>
                          </td>

                          <td className="py-2.5 px-4 select-text">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
                                <span className="truncate max-w-[160px]">
                                  {sbx.username || '—'}
                                </span>
                                {sbx.username && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(`${sbx.id}-u`, sbx.username)}
                                    title="Copy username"
                                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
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
                                <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500">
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
                                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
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
                                    className="text-slate-400 hover:text-slate-700 cursor-pointer"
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

                          <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {sbx.cookieCount} {copy.cookiesLabel} ·{' '}
                            {sbx.localStorageCount + sbx.sessionStorageCount} keys ·{' '}
                            {formatBytes(sbx.cacheSizeBytes)}
                          </td>

                          <td className="py-2.5 px-4 text-xs font-mono tabular-nums text-right text-slate-500 whitespace-nowrap">
                            {formatRelativeTime(sbx.lastActiveAt)}
                          </td>

                          <td className="py-2.5 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => onOpenSandbox(sbx.id)}
                              >
                                <ExternalLink className="w-3 h-3" />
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
                                className="text-red-600 hover:text-red-700 hover:bg-red-50"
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
      </div>
    </div>
  );
}
