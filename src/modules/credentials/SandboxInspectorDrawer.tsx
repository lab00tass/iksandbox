import {useCallback, useEffect, useState} from 'react';
import {AnimatePresence, motion} from 'motion/react';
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

  useEffect(() => {
    if (!sandboxId) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [sandboxId, onClose]);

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
    <AnimatePresence>
      {sandboxId && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.14}}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/35 backdrop-blur-[1px]"
        >
          <motion.div
            initial={{opacity: 0, x: 24}}
            animate={{opacity: 1, x: 0}}
            exit={{opacity: 0, x: 20}}
            transition={{duration: 0.16, ease: [0.16, 1, 0.3, 1]}}
            className="w-full max-w-2xl h-full bg-white border-l border-[#CFD5DF] flex flex-col shadow-[-16px_0_40px_-12px_rgba(15,23,42,0.2)]"
          >
            {/* Native Tool Drawer Header */}
            <div className="flex items-center justify-between gap-4 px-5 py-3.5 bg-[#F7F8FA] border-b border-[#DFE4EC]">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {detail && (
                    <span
                      className="w-2 h-2 rounded-xs shrink-0"
                      style={{backgroundColor: detail.profile.accentColor}}
                    />
                  )}
                  <h2 className="text-sm font-semibold text-slate-900 truncate">
                    {detail ? detail.profile.name : 'Loading sandbox...'}
                  </h2>
                </div>
                {detail && (
                  <p className="text-[11px] font-mono text-slate-500 mt-0.5 truncate select-text">
                    ID: {detail.profile.id} · {detail.profile.username || 'No username'} ·{' '}
                    {detail.profile.proxyUrl
                      ? `Proxy: ${formatProxyDisplay(detail.profile.proxyUrl)}`
                      : inTauri
                        ? 'WebView2 Partition'
                        : 'Direct Network'}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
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
                  className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Segmented Tab Selector & Action Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-2.5 border-b border-[#DFE4EC] bg-white">
              <div className="flex items-center gap-0.5 p-0.5 bg-[#EDF0F5] rounded-md border border-[#DFE4EC]">
                <button
                  type="button"
                  onClick={() => setTab('cookies')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                    tab === 'cookies'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cookies ({detail?.cookies.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('storage')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                    tab === 'storage'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Web Storage ({detail?.storage.length ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setTab('cache')}
                  className={`px-2.5 py-1 text-xs font-medium rounded-sm transition-colors whitespace-nowrap cursor-pointer ${
                    tab === 'cache'
                      ? 'bg-white text-slate-900 shadow-2xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Cache &amp; Disk ({detail?.cache.length ?? 0} · {formatBytes(totalCacheBytes)})
                </button>
              </div>

              <div className="flex items-center gap-1.5">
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
            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#F9FAFC]">
              {errorMsg && (
                <div className="p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                  {errorMsg}
                </div>
              )}

              {loading && !detail ? (
                <div className="space-y-2">
                  <div className="h-9 rounded-md bg-slate-200/70 animate-pulse" />
                  <div className="h-9 rounded-md bg-slate-200/70 animate-pulse" />
                  <div className="h-9 rounded-md bg-slate-200/70 animate-pulse" />
                </div>
              ) : tab === 'cookies' ? (
                detail && detail.cookies.length === 0 ? (
                  <p className="text-xs text-slate-500 bg-white border border-[#DFE4EC] rounded-lg p-4">
                    No cookies stored in this sandbox yet. Log in inside the Sandbox Browser to capture isolated session cookies.
                  </p>
                ) : (
                  <div className="bg-white border border-[#DFE4EC] rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F8F9FB] border-b border-[#DFE4EC] text-[11px] font-semibold text-slate-500">
                          <th className="py-2 px-3">Name</th>
                          <th className="py-2 px-3">Value</th>
                          <th className="py-2 px-3">Domain / Flags</th>
                          <th className="py-2 px-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EBEEF3] text-xs select-text">
                        {detail?.cookies.map((c) => (
                          <tr key={c.id} className="hover:bg-[#F7F9FC]">
                            <td className="py-2 px-3 font-mono font-medium text-slate-900 max-w-[140px] truncate">
                              {c.name}
                            </td>
                            <td
                              title={c.value}
                              className="py-2 px-3 font-mono text-slate-600 max-w-[180px] truncate"
                            >
                              {c.value}
                            </td>
                            <td className="py-2 px-3 text-slate-500">
                              {c.domain || 'host-only'} · {c.path}
                              {c.httpOnly ? ' · HttpOnly' : ''}
                              {c.secure ? ' · Secure' : ''}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleCopy(c.id, c.value)}
                                  title="Copy cookie value"
                                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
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
                  <p className="text-xs text-slate-500 bg-white border border-[#DFE4EC] rounded-lg p-4">
                    No localStorage, sessionStorage, or IndexedDB data saved for this sandbox yet.
                  </p>
                ) : (
                  <div className="bg-white border border-[#DFE4EC] rounded-lg overflow-hidden">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F8F9FB] border-b border-[#DFE4EC] text-[11px] font-semibold text-slate-500">
                          <th className="py-2 px-3">Scope</th>
                          <th className="py-2 px-3">Key / Partition</th>
                          <th className="py-2 px-3">Value / Size</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EBEEF3] text-xs select-text">
                        {detail?.storage.map((item, idx) => (
                          <tr
                            key={`${item.scope}-${item.origin}-${item.key}-${idx}`}
                            className="hover:bg-[#F7F9FC]"
                          >
                            <td className="py-2 px-3 font-mono text-slate-500">
                              {item.scope}Storage
                            </td>
                            <td className="py-2 px-3 font-mono font-medium text-slate-900">
                              {item.key}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-600 break-all">
                              {item.value}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : detail && detail.cache.length === 0 ? (
                <p className="text-xs text-slate-500 bg-white border border-[#DFE4EC] rounded-lg p-4">
                  No HTTP cache entries recorded for this sandbox yet.
                </p>
              ) : (
                <div className="bg-white border border-[#DFE4EC] rounded-lg overflow-hidden">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-[#F8F9FB] border-b border-[#DFE4EC] text-[11px] font-semibold text-slate-500">
                        <th className="py-2 px-3">Partition / Status</th>
                        <th className="py-2 px-3">Path / URL</th>
                        <th className="py-2 px-3 text-right">Size</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBEEF3] text-xs select-text">
                      {detail?.cache.map((entry) => (
                        <tr key={entry.id} className="hover:bg-[#F7F9FC]">
                          <td className="py-2 px-3 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                            {entry.contentType || `${entry.method} ${entry.status}`}
                          </td>
                          <td
                            title={entry.url}
                            className="py-2 px-3 font-mono text-slate-600 max-w-[260px] truncate"
                          >
                            {entry.url}
                          </td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right text-slate-500 whitespace-nowrap">
                            {formatBytes(entry.sizeBytes)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
