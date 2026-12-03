import {useCallback, useEffect, useState} from 'react';
import {Check, Copy, Download, RotateCw, Trash2, X} from 'lucide-react';
import type {SandboxDetail} from '../../types/sandbox';
import {
  clearAllBrowsingDataApi,
  clearCacheApi,
  clearCookiesApi,
  clearStorageApi,
  deleteCookieApi,
  fetchSandboxDetail,
  formatBytes,
  formatProxyDisplay,
} from '../sandboxes/SandboxApi';
import {isTauriRuntime} from '../sandboxes/TauriBridge';
import {Button} from '../../components/ui/Button';

export interface SandboxInspectorDrawerProps {
  sandboxId: string | null;
  onClose: () => void;
  onMutated: () => void;
}

type InspectorTab = 'cookies' | 'storage' | 'cache';

export function SandboxInspectorDrawer({
  sandboxId,
  onClose,
  onMutated,
}: SandboxInspectorDrawerProps) {
  const [detail, setDetail] = useState<SandboxDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [tab, setTab] = useState<InspectorTab>('cookies');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const inTauri = isTauriRuntime();

  const loadDetail = useCallback(async () => {
    if (!sandboxId) return;
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await fetchSandboxDetail(sandboxId);
      setDetail(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to inspect sandbox');
    } finally {
      setLoading(false);
    }
  }, [sandboxId]);

  useEffect(() => {
    if (sandboxId) {
      setTab('cookies');
      loadDetail();
    } else {
      setDetail(null);
      setErrorMsg('');
    }
  }, [sandboxId, loadDetail]);

  if (!sandboxId) return null;

  const handleCopy = (id: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  const handleExportJson = () => {
    if (!detail) return;
    const blob = new Blob([JSON.stringify(detail, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${detail.profile.id}-sandbox-backup.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const runMutation = async (fn: () => Promise<void>) => {
    setBusyAction(true);
    setErrorMsg('');
    try {
      await fn();
      await loadDetail();
      onMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Operation failed');
    } finally {
      setBusyAction(false);
    }
  };

  const totalCacheBytes = detail
    ? detail.cache.reduce((sum, item) => sum + item.sizeBytes, 0)
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/40 backdrop-blur-[1px]">
      <div className="w-full max-w-2xl h-full bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              {detail && (
                <span
                  className="w-2.5 h-2.5 rounded-xs shrink-0"
                  style={{backgroundColor: detail.profile.accentColor}}
                />
              )}
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {detail ? detail.profile.name : 'Loading sandbox...'}
              </h2>
            </div>
            {detail && (
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-1 truncate">
                ID: {detail.profile.id} · {detail.profile.username || 'No username'} ·{' '}
                {detail.profile.proxyUrl
                  ? `Proxy: ${formatProxyDisplay(detail.profile.proxyUrl)}`
                  : inTauri
                    ? 'WebView2 Partition'
                    : 'Direct Network'}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="ghost"
              onClick={loadDetail}
              disabled={loading || busyAction}
              title="Refresh live WebView2 data"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button size="sm" variant="secondary" onClick={handleExportJson} disabled={!detail}>
              <Download className="w-3.5 h-3.5" />
              Export JSON
            </Button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close inspector"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Segmented Tab Selector & Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-6 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/50">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => setTab('cookies')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'cookies'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Cookies ({detail?.cookies.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab('storage')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'storage'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Web Storage ({detail?.storage.length ?? 0})
            </button>
            <button
              type="button"
              onClick={() => setTab('cache')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'cache'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              Cache &amp; Disk ({detail?.cache.length ?? 0} · {formatBytes(totalCacheBytes)})
            </button>
          </div>

          <div className="flex items-center gap-2">
            {tab === 'cookies' && (detail?.cookies.length ?? 0) > 0 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busyAction}
                onClick={() => runMutation(() => clearCookiesApi(sandboxId))}
              >
                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                Clear Cookies
              </Button>
            )}
            {tab === 'storage' && (detail?.storage.length ?? 0) > 0 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busyAction}
                onClick={() => runMutation(() => clearStorageApi(sandboxId))}
              >
                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                Clear Storage
              </Button>
            )}
            {tab === 'cache' && (detail?.cache.length ?? 0) > 0 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busyAction}
                onClick={() => runMutation(() => clearCacheApi(sandboxId))}
              >
                <Trash2 className="w-3.5 h-3.5 text-red-600" />
                Clear Cache Only
              </Button>
            )}
            {inTauri && (
              <Button
                size="sm"
                variant="secondary"
                disabled={busyAction}
                onClick={() => runMutation(() => clearAllBrowsingDataApi(sandboxId))}
                title="Reset all cookies, storage, and cache inside WebView2"
                className="text-red-600 hover:text-red-700"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Reset Session
              </Button>
            )}
          </div>
        </div>

        {/* Drawer Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-4">
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/60 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
              {errorMsg}
            </div>
          )}

          {loading && !detail ? (
            <div className="space-y-2.5">
              <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
              <div className="h-10 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            </div>
          ) : tab === 'cookies' ? (
            detail && detail.cookies.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No cookies stored in this sandbox yet. Log in inside the Sandbox Browser to capture isolated session cookies.
              </p>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Name</th>
                      <th className="py-2.5 px-3">Value</th>
                      <th className="py-2.5 px-3">Domain / Flags</th>
                      <th className="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {detail?.cookies.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100 max-w-[140px] truncate">
                          {c.name}
                        </td>
                        <td
                          title={c.value}
                          className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 max-w-[180px] truncate"
                        >
                          {c.value}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 dark:text-slate-400">
                          {c.domain || 'host-only'} · {c.path}
                          {c.httpOnly ? ' · HttpOnly' : ''}
                          {c.secure ? ' · Secure' : ''}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleCopy(c.id, c.value)}
                              title="Copy cookie value"
                              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            >
                              {copiedId === c.id ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => runMutation(() => deleteCookieApi(sandboxId, c.id))}
                              title="Delete cookie"
                              className="p-1 text-slate-400 hover:text-red-600 disabled:opacity-40 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : tab === 'storage' ? (
            detail && detail.storage.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">
                No localStorage, sessionStorage, or IndexedDB data saved for this sandbox yet.
              </p>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                      <th className="py-2.5 px-3">Scope</th>
                      <th className="py-2.5 px-3">Key / Partition</th>
                      <th className="py-2.5 px-3">Value / Size</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                    {detail?.storage.map((item, idx) => (
                      <tr key={`${item.scope}-${item.origin}-${item.key}-${idx}`}>
                        <td className="py-2.5 px-3 font-mono text-slate-500 dark:text-slate-400">
                          {item.scope}Storage
                        </td>
                        <td className="py-2.5 px-3 font-mono font-medium text-slate-900 dark:text-slate-100">
                          {item.key}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 break-all">
                          {item.value}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )
          ) : detail && detail.cache.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No HTTP cache entries recorded for this sandbox yet.
            </p>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-3">Partition / Status</th>
                    <th className="py-2.5 px-3">Path / URL</th>
                    <th className="py-2.5 px-3 text-right">Size</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs">
                  {detail?.cache.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {entry.contentType || `${entry.method} ${entry.status}`}
                      </td>
                      <td
                        title={entry.url}
                        className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300 max-w-[260px] truncate"
                      >
                        {entry.url}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {formatBytes(entry.sizeBytes)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
