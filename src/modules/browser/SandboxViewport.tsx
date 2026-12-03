import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CopyPlus,
  Database,
  Globe,
  KeyRound,
  Lock,
  Moon,
  Play,
  RotateCw,
} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {SandboxSummary} from '../../types/sandbox';
import {buildProxyUrl, formatProxyDisplay} from '../sandboxes/SandboxApi';
import {
  isTauriRuntime,
  tauriAutoFillEmbeddedWebview,
  tauriGoBackEmbeddedWebview,
  tauriGoForwardEmbeddedWebview,
  tauriNavigateEmbeddedWebview,
  tauriReloadEmbeddedWebview,
  tauriSyncEmbeddedWebview,
} from '../sandboxes/TauriBridge';
import {Button} from '../../components/ui/Button';

export interface SandboxViewportProps {
  sandbox: SandboxSummary;
  copy: Translations;
  overlayActive: boolean;
  isSleeping: boolean;
  onInspect: (sandboxId: string) => void;
  onEditSandbox: (sandbox: SandboxSummary) => void;
  onCloneSandbox: (sandbox: SandboxSummary) => void;
  onSleepSandbox: (sandboxId: string) => void;
  onWakeSandbox: (sandboxId: string) => void;
  onUrlUpdated: (sandboxId: string, newUrl: string) => void;
  onRefreshSandboxes: () => void;
}

export function SandboxViewport({
  sandbox,
  copy,
  overlayActive,
  isSleeping,
  onInspect,
  onEditSandbox,
  onCloneSandbox,
  onSleepSandbox,
  onWakeSandbox,
  onUrlUpdated,
  onRefreshSandboxes,
}: SandboxViewportProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inTauri = isTauriRuntime();
  const initialUrl = sandbox.currentUrl || sandbox.targetUrl;
  const [addressInput, setAddressInput] = useState(initialUrl);
  const [navHistory, setNavHistory] = useState<{items: string[]; idx: number}>(() => ({
    items: [initialUrl],
    idx: 0,
  }));
  const [frameSrc, setFrameSrc] = useState(() => buildProxyUrl(sandbox.id, initialUrl));
  const [autoFillNotice, setAutoFillNotice] = useState(false);

  const latestUrlRef = useRef(initialUrl);
  latestUrlRef.current = addressInput || sandbox.targetUrl;
  const lastBoundsKeyRef = useRef('');

  useEffect(() => {
    setAddressInput(sandbox.currentUrl || sandbox.targetUrl);
  }, [sandbox.currentUrl, sandbox.targetUrl]);

  const syncBounds = useCallback(
    (visibleOverride?: boolean) => {
      if (!inTauri) return;
      if (isSleeping) {
        lastBoundsKeyRef.current = '';
        return;
      }
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const shouldShow = visibleOverride !== undefined ? visibleOverride : !overlayActive;
      const x = Math.max(0, Math.round(rect.left));
      const y = Math.max(0, Math.round(rect.top));
      const width = Math.max(0, Math.floor(rect.width));
      const height = Math.max(0, Math.floor(rect.height));
      const visible = shouldShow && width > 20 && height > 20;

      const key = `${sandbox.id}|${x}|${y}|${width}|${height}|${visible}`;
      if (lastBoundsKeyRef.current === key) return;
      lastBoundsKeyRef.current = key;

      tauriSyncEmbeddedWebview({
        sandboxId: sandbox.id,
        url: latestUrlRef.current,
        x,
        y,
        width,
        height,
        visible,
      }).catch(() => {
        lastBoundsKeyRef.current = '';
      });
    },
    [inTauri, isSleeping, sandbox.id, overlayActive]
  );

  useEffect(() => {
    if (!inTauri || isSleeping) return;
    let rafId = requestAnimationFrame(() => syncBounds());
    const scheduleSync = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => syncBounds());
    };
    const el = containerRef.current;
    const observer = el ? new ResizeObserver(scheduleSync) : null;
    if (el && observer) observer.observe(el);
    window.addEventListener('resize', scheduleSync);

    return () => {
      cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', scheduleSync);
      lastBoundsKeyRef.current = '';
      syncBounds(false);
    };
  }, [inTauri, isSleeping, syncBounds]);

  useEffect(() => {
    const handleMessage = (ev: MessageEvent) => {
      if (!ev.data || ev.data.type !== 'SANDVAULT_NAVIGATED') return;
      if (ev.data.sandboxId !== sandbox.id) return;
      if (typeof ev.data.url === 'string') {
        const nextUrl = ev.data.url;
        setAddressInput(nextUrl);
        onUrlUpdated(sandbox.id, nextUrl);
        setNavHistory((prev) => {
          if (prev.items[prev.idx] === nextUrl) return prev;
          const sliced = prev.items.slice(0, prev.idx + 1);
          return {items: [...sliced, nextUrl], idx: sliced.length};
        });
      }
      onRefreshSandboxes();
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [sandbox.id, onUrlUpdated, onRefreshSandboxes]);

  const navigateTo = async (rawUrl: string, pushHistory = true) => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return;
    const normalized = trimmed.startsWith('/')
      ? `http://127.0.0.1:3000${trimmed}`
      : /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;

    setAddressInput(normalized);
    onUrlUpdated(sandbox.id, normalized);

    if (pushHistory) {
      setNavHistory((prev) => {
        const sliced = prev.items.slice(0, prev.idx + 1);
        return {items: [...sliced, normalized], idx: sliced.length};
      });
    }

    if (isSleeping) {
      onWakeSandbox(sandbox.id);
      return;
    }

    if (inTauri) {
      await tauriNavigateEmbeddedWebview(sandbox.id, normalized);
      syncBounds(true);
    } else {
      setFrameSrc(buildProxyUrl(sandbox.id, normalized) + `&t=${Date.now()}`);
    }
  };

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    navigateTo(addressInput, true);
  };

  const handleBack = async () => {
    if (isSleeping) return;
    if (inTauri) {
      await tauriGoBackEmbeddedWebview(sandbox.id);
      return;
    }
    if (navHistory.idx <= 0) return;
    const nextIdx = navHistory.idx - 1;
    const target = navHistory.items[nextIdx];
    setNavHistory((prev) => ({...prev, idx: nextIdx}));
    setAddressInput(target);
    setFrameSrc(buildProxyUrl(sandbox.id, target) + `&t=${Date.now()}`);
  };

  const handleForward = async () => {
    if (isSleeping) return;
    if (inTauri) {
      await tauriGoForwardEmbeddedWebview(sandbox.id);
      return;
    }
    if (navHistory.idx >= navHistory.items.length - 1) return;
    const nextIdx = navHistory.idx + 1;
    const target = navHistory.items[nextIdx];
    setNavHistory((prev) => ({...prev, idx: nextIdx}));
    setAddressInput(target);
    setFrameSrc(buildProxyUrl(sandbox.id, target) + `&t=${Date.now()}`);
  };

  const handleReload = async () => {
    if (isSleeping) {
      onWakeSandbox(sandbox.id);
      return;
    }
    if (inTauri) {
      await tauriReloadEmbeddedWebview(sandbox.id);
    } else {
      setFrameSrc(buildProxyUrl(sandbox.id, addressInput || sandbox.targetUrl) + `&t=${Date.now()}`);
    }
  };

  const handleAutoFill = async () => {
    if (isSleeping) return;
    if (inTauri) {
      await tauriAutoFillEmbeddedWebview(sandbox.id, sandbox.username, sandbox.password);
    } else {
      const win = iframeRef.current?.contentWindow;
      if (win) {
        win.postMessage(
          {
            type: 'SANDVAULT_AUTOFILL',
            sandboxId: sandbox.id,
            username: sandbox.username,
            password: sandbox.password,
          },
          '*'
        );
      }
    }
    setAutoFillNotice(true);
    setTimeout(() => setAutoFillNotice(false), 1800);
  };

  return (
    <section className="flex flex-col w-full h-full min-w-0 min-h-0 bg-white overflow-hidden">
      {/* Browser Navigation & Omnibox Toolbar */}
      <form
        onSubmit={handleSubmitUrl}
        className="w-full h-11 shrink-0 flex items-center gap-1.5 px-3 border-b border-slate-200 bg-white overflow-hidden"
      >
        <button
          type="button"
          onClick={handleBack}
          disabled={isSleeping || (!inTauri && navHistory.idx <= 0)}
          aria-label="Back"
          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleForward}
          disabled={isSleeping || (!inTauri && navHistory.idx >= navHistory.items.length - 1)}
          aria-label="Forward"
          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 cursor-pointer"
        >
          <ArrowRight className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleReload}
          aria-label={copy.reload}
          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors shrink-0 cursor-pointer"
        >
          <RotateCw className="w-3.5 h-3.5" />
        </button>

        {/* Browser Address Omnibox */}
        <div className="flex-1 flex items-center gap-2 h-8 px-3 rounded-lg bg-slate-100 border border-transparent focus-within:bg-white focus-within:border-blue-500 transition-colors min-w-0">
          <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            aria-label="Browser address bar"
            className="w-full min-w-0 bg-transparent text-xs font-mono text-slate-800 focus:outline-none"
          />
        </div>

        {(sandbox.username || sandbox.password) && !isSleeping && (
          <button
            type="button"
            onClick={handleAutoFill}
            title={`Auto-fill credentials (${sandbox.username})`}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            <span>{autoFillNotice ? 'Filled' : copy.autoFill}</span>
          </button>
        )}

        {sandbox.proxyUrl && (
          <button
            type="button"
            onClick={() => onEditSandbox(sandbox)}
            title={`Isolated Proxy: ${formatProxyDisplay(sandbox.proxyUrl)} (click to change)`}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-mono font-medium bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors whitespace-nowrap max-w-[160px] shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">{formatProxyDisplay(sandbox.proxyUrl)}</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => onInspect(sandbox.id)}
          title="Inspect isolated sandbox storage"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Database className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">{sandbox.cookieCount}</span>
        </button>

        <button
          type="button"
          onClick={() => onCloneSandbox(sandbox)}
          title="Clone this sandbox for another account"
          aria-label="Clone sandbox"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <CopyPlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Clone</span>
        </button>

        {isSleeping ? (
          <button
            type="button"
            onClick={() => onWakeSandbox(sandbox.id)}
            title="Wake tab and restore session"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium bg-blue-600 text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Wake</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onSleepSandbox(sandbox.id)}
            title="Sleep this tab to free RAM (keeps cookies & login saved)"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Moon className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Sleep</span>
          </button>
        )}
      </form>

      {/* Sleeping Tab Placeholder OR Embedded WebView2 / Isolated Iframe */}
      <div ref={containerRef} className="flex-1 w-full relative bg-white overflow-hidden">
        {isSleeping ? (
          <div className="w-full h-full flex items-center justify-center p-6 bg-slate-50">
            <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 text-center shadow-xs space-y-4">
              <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 border border-amber-200 mx-auto flex items-center justify-center">
                <Moon className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-center gap-2">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{backgroundColor: sandbox.accentColor}}
                  />
                  <h3 className="text-base font-semibold text-slate-900">{sandbox.name}</h3>
                </div>
                <p className="text-xs font-medium text-amber-700">
                  Tab Sleeping — Memory Freed
                </p>
                <p className="text-xs text-slate-500 leading-relaxed">
                  The WebView2 process for this tab was suspended to save RAM. Your{' '}
                  <span className="font-mono font-medium text-slate-700">
                    {sandbox.cookieCount}
                  </span>{' '}
                  cookies and login session remain permanently saved.
                </p>
                <p className="text-[11px] font-mono text-slate-400 truncate pt-1">
                  {sandbox.currentUrl || sandbox.targetUrl}
                </p>
              </div>
              <div className="pt-1 flex items-center justify-center gap-2.5">
                <Button variant="primary" onClick={() => onWakeSandbox(sandbox.id)}>
                  <Play className="w-3.5 h-3.5" />
                  Wake Tab
                </Button>
                <Button variant="secondary" onClick={() => onInspect(sandbox.id)}>
                  <Database className="w-3.5 h-3.5" />
                  Inspect Data
                </Button>
              </div>
            </div>
          </div>
        ) : inTauri ? (
          <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
            Loading isolated WebView2 session...
          </div>
        ) : (
          <iframe
            ref={iframeRef}
            src={frameSrc}
            title={`${sandbox.name} browser viewport`}
            sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
            className="w-full h-full border-0 bg-white"
          />
        )}
      </div>
    </section>
  );
}
