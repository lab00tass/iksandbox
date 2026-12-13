import {useMemo, useState} from 'react';
import {ExternalLink, Moon, Play, Plus, Search, Shield, Trash2, X} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {GlobalGoogleAccount, SandboxSummary} from '../../types/sandbox';
import {Button} from '../../components/ui/Button';
import {EmptyState} from '../../components/ui/EmptyState';
import {SandboxTableRow} from './SandboxTableRow';

export type SandboxStateFilter = 'ALL' | 'OPEN' | 'AWAKE' | 'SLEEPING' | 'PROXIED';
export type SandboxSortKey = 'lastActive' | 'name' | 'cookies' | 'cache';

export interface SandboxesTabProps {
  sandboxes: SandboxSummary[];
  globalAccounts: GlobalGoogleAccount[];
  openSandboxIds: string[];
  sleepingSandboxIds: string[];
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
}

export function SandboxesTab({
  sandboxes,
  globalAccounts,
  openSandboxIds,
  sleepingSandboxIds,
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
}: SandboxesTabProps) {
  const [search, setSearch] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('ALL');
  const [stateFilter, setStateFilter] = useState<SandboxStateFilter>('ALL');
  const [sortBy, setSortBy] = useState<SandboxSortKey>('lastActive');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

  const globalById = useMemo(() => {
    const map = new Map<string, GlobalGoogleAccount>();
    for (const a of globalAccounts) map.set(a.id, a);
    return map;
  }, [globalAccounts]);

  const groups = useMemo(() => {
    const set = new Set<string>();
    for (const s of sandboxes) {
      if (s.group) set.add(s.group);
    }
    return Array.from(set).sort();
  }, [sandboxes]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sandboxes.filter((s) => {
      if (selectedGroup !== 'ALL' && s.group !== selectedGroup) return false;
      const isOpen = openSandboxIds.includes(s.id);
      const isSleeping = isOpen && sleepingSandboxIds.includes(s.id);
      if (stateFilter === 'OPEN' && !isOpen) return false;
      if (stateFilter === 'AWAKE' && (!isOpen || isSleeping)) return false;
      if (stateFilter === 'SLEEPING' && !isSleeping) return false;
      if (stateFilter === 'PROXIED' && !s.proxyUrl) return false;
      if (!q) return true;
      const linked = s.globalAccountId ? globalById.get(s.globalAccountId) : undefined;
      return (
        s.name.toLowerCase().includes(q) ||
        s.targetUrl.toLowerCase().includes(q) ||
        s.username.toLowerCase().includes(q) ||
        s.group.toLowerCase().includes(q) ||
        (linked?.email.toLowerCase().includes(q) ?? false)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.name.localeCompare(b.name);
      if (sortBy === 'cookies') return b.cookieCount - a.cookieCount;
      if (sortBy === 'cache') return b.cacheSizeBytes - a.cacheSizeBytes;
      return b.lastActiveAt - a.lastActiveAt;
    });
  }, [
    sandboxes,
    search,
    selectedGroup,
    stateFilter,
    sortBy,
    openSandboxIds,
    sleepingSandboxIds,
    globalById,
  ]);

  const visibleSelectedIds = useMemo(() => {
    const visibleSet = new Set(filtered.map((s) => s.id));
    return selectedIds.filter((id) => visibleSet.has(id));
  }, [filtered, selectedIds]);

  const allVisibleSelected =
    filtered.length > 0 && visibleSelectedIds.length === filtered.length;

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((s) => s.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1400);
  };

  const runBulk = async (fn: (ids: string[]) => Promise<void> | void, clearSelection = false) => {
    if (visibleSelectedIds.length === 0) return;
    setBulkBusy(true);
    try {
      await fn(visibleSelectedIds);
      if (clearSelection) setSelectedIds([]);
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div className="space-y-3">
      {/* Filter & Sort Command Bar */}
      <div className="bg-white border border-[#DFE4EC] rounded-lg p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-60 max-w-full">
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

          <select
            value={stateFilter}
            onChange={(e) => setStateFilter(e.target.value as SandboxStateFilter)}
            aria-label="Filter by runtime state"
            className="h-8 px-2.5 text-xs rounded-md border border-[#D4DAE3] bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
          >
            <option value="ALL">All States</option>
            <option value="OPEN">Open Tabs</option>
            <option value="AWAKE">Awake Now</option>
            <option value="SLEEPING">Sleeping</option>
            <option value="PROXIED">Proxied Only</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SandboxSortKey)}
            aria-label="Sort sandboxes"
            className="h-8 px-2.5 text-xs rounded-md border border-[#D4DAE3] bg-white text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 cursor-pointer"
          >
            <option value="lastActive">Sort: Last Active</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="cookies">Sort: Most Cookies</option>
            <option value="cache">Sort: Largest Cache</option>
          </select>
        </div>

        <Button variant="primary" size="md" onClick={onNewSandbox}>
          <Plus className="w-3.5 h-3.5" />
          {copy.newSandbox}
        </Button>
      </div>

      {/* Multi-Select Batch Action Bar */}
      {visibleSelectedIds.length > 0 && (
        <div className="bg-slate-900 text-white rounded-lg px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-medium">
            <span className="font-mono tabular-nums font-semibold">{visibleSelectedIds.length}</span>{' '}
            sandbox{visibleSelectedIds.length > 1 ? 'es' : ''} selected
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              size="sm"
              variant="secondary"
              disabled={bulkBusy}
              onClick={() => runBulk(onBulkOpen)}
            >
              <ExternalLink className="w-3 h-3" />
              Open
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={bulkBusy}
              onClick={() => runBulk(onBulkSleep)}
            >
              <Moon className="w-3 h-3 text-amber-600" />
              Sleep
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={bulkBusy}
              onClick={() => runBulk(onBulkWake)}
            >
              <Play className="w-3 h-3 text-blue-600" />
              Wake
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={bulkBusy}
              onClick={() => runBulk(onBulkClearCookies)}
            >
              Clear Cookies
            </Button>
            <Button
              size="sm"
              variant="secondary"
              disabled={bulkBusy}
              onClick={() => runBulk(onBulkClearCache)}
            >
              Clear Cache
            </Button>
            <Button
              size="sm"
              variant="danger"
              disabled={bulkBusy}
              onClick={() => runBulk(onBulkDelete, true)}
            >
              <Trash2 className="w-3 h-3" />
              Delete
            </Button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1 text-[11px] text-slate-300 hover:text-white cursor-pointer"
            >
              Clear
            </button>
          </div>
        </div>
      )}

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
                  <th className="py-2.5 pl-3.5 pr-2 w-8">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Select all visible sandboxes"
                      className="rounded border-slate-300 cursor-pointer"
                    />
                  </th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{copy.colSandbox}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">Session</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{copy.colTargetSite}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{copy.colCredentials}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap">{copy.colIsolationData}</th>
                  <th className="py-2.5 px-3 whitespace-nowrap text-right">
                    {copy.colLastActive}
                  </th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">
                    {copy.colActions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEEF3] text-xs">
                {filtered.map((sbx) => {
                  const isOpen = openSandboxIds.includes(sbx.id);
                  return (
                    <SandboxTableRow
                      key={sbx.id}
                      sbx={sbx}
                      copy={copy}
                      isChecked={selectedIds.includes(sbx.id)}
                      isOpen={isOpen}
                      isSleeping={isOpen && sleepingSandboxIds.includes(sbx.id)}
                      isRevealed={Boolean(revealedIds[sbx.id])}
                      copiedKey={copiedKey}
                      linkedGoogle={
                        sbx.globalAccountId ? globalById.get(sbx.globalAccountId) : undefined
                      }
                      onToggleSelect={toggleSelectOne}
                      onToggleReveal={(id) =>
                        setRevealedIds((prev) => ({...prev, [id]: !prev[id]}))
                      }
                      onCopy={handleCopy}
                      onOpenSandbox={onOpenSandbox}
                      onSleepSandbox={onSleepSandbox}
                      onWakeSandbox={onWakeSandbox}
                      onInspectSandbox={onInspectSandbox}
                      onCloneSandbox={onCloneSandbox}
                      onEditSandbox={onEditSandbox}
                      onRequestDelete={onRequestDelete}
                    />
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
