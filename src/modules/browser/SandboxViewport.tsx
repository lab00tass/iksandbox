import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Database,
  KeyRound,
  Lock,
  RotateCw,
} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {SandboxSummary} from '../../types/sandbox';
import {buildProxyUrl} from '../sandboxes/SandboxApi';
import {
  isTauriRuntime,
  tauriAutoFillEmbeddedWebview,
  tauriGoBackEmbeddedWebview,
  tauriGoForwardEmbeddedWebview,
  tauriNavigateEmbeddedWebview,
  tauriReloadEmbeddedWebview,
  tauriSyncEmbeddedWebview,
} from '../sandboxes/TauriBridge';

export interface SandboxViewportProps {
  sandbox: SandboxSummary;
  copy: Translations;
  showPaneLabel: boolean;
  overlayActive: boolean;
  onInspect: (sandboxId: string) => void;
  onUrlUpdated: (sandboxId: string, newUrl: string) => void;
  onRefreshSandboxes: () => void;
}

export function SandboxViewport({
  sandbox,
  copy,
  showPaneLabel,
  overlayActive,
  onInspect,
  onUrlUpdated,
  onRefreshSandboxes,
}: SandboxViewportProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inTauri = isTauriRuntime();
  const initialUrl = sandbox.currentUrl || sandbox.targetUrl;
  const [addressInput, setAddressInput] = useState(initialUrl);
  const [history, setHistory] = useState<string[]>([initialUrl]);
  const [historyIdx, setHistoryIdx] = useState(0);
  const [frameSrc, setFrameSrc] = useState(() => buildProxyUrl(sandbox.id, initialUrl));
  const [autoFillNotice, setAutoFillNotice] = useState(false);

  useEffect(() => {
    setAddressInput(sandbox.currentUrl || sandbox.targetUrl);
  }, [sandbox.currentUrl, sandbox.targetUrl]);

  // Measure DOM container and sync embedded WebView2 inside the single browser window
  const syncBounds = useCallback(
    (visibleOverride?: boolean) => {
      if (!inTauri) return;
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const shouldShow = visibleOverride !== undefined ? visibleOverride : !overlayActive;
      tauriSyncEmbeddedWebview({
        sandboxId: sandbox.id,
        url: addressInput || sandbox.targetUrl,
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
        visible: shouldShow && rect.width > 20 && rect.height > 20,
      }).catch(() => {});
    },
    [inTauri, sandbox.id, sandbox.targetUrl, addressInput, overlayActive]
  );

  useEffect(() => {
    if (!inTauri) return;
    const raf = requestAnimationFrame(() => syncBounds());
    const el = containerRef.current;
    const observer = el ? new ResizeObserver(() => syncBounds()) : null;
    if (el && observer) observer.observe(el);
    const onResize = () => syncBounds();
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', onResize);
      syncBounds(false);
    };
  }, [inTauri, syncBounds]);

  useEffect(() => {
    const handleMessage = (ev: MessageEvent) => {
      if (!ev.data || ev.data.type !== 'SANDVAULT_NAVIGATED') return;
      if (ev.data.sandboxId !== sandbox.id) return;
      if (typeof ev.data.url === 'string') {
        const nextUrl = ev.data.url;
        setAddressInput(nextUrl);
        onUrlUpdated(sandbox.id, nextUrl);
        setHistory((prev) => {
          if (prev[historyIdx] === nextUrl) return prev;
          const sliced = prev.slice(0, historyIdx + 1);
          return [...sliced, nextUrl];
        });
        setHistoryIdx((idx) => idx + 1);
      }
      onRefreshSandboxes();
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [sandbox.id, historyIdx, onUrlUpdated, onRefreshSandboxes]);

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
      setHistory((prev) => [...prev.slice(0, historyIdx + 1), normalized]);
      setHistoryIdx((idx) => idx + 1);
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
    if (inTauri) {
      await tauriGoBackEmbeddedWebview(sandbox.id);
      return;
    }
    if (historyIdx <= 0) return;
    const target = history[historyIdx - 1];
    setHistoryIdx(historyIdx - 1);
    setAddressInput(target);
    setFrameSrc(buildProxyUrl(sandbox.id, target) + `&t=${Date.now()}`);
  };

  const handleForward = async () => {
    if (inTauri) {
      await tauriGoForwardEmbeddedWebview(sandbox.id);
      return;
    }
    if (historyIdx >= history.length - 1) return;
    const target = history[historyIdx + 1];
    setHistoryIdx(historyIdx + 1);
    setAddressInput(target);
    setFrameSrc(buildProxyUrl(sandbox.id, target) + `&t=${Date.now()}`);
  };

  const handleReload = async () => {
    if (inTauri) {
      await tauriReloadEmbeddedWebview(sandbox.id);
    } else {
      setFrameSrc(buildProxyUrl(sandbox.id, addressInput || sandbox.targetUrl) + `&t=${Date.now()}`);
    }
  };

  const handleAutoFill = async () => {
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
    <section className="flex flex-col h-full min-h-[380px] bg-white border-slate-200 overflow-hidden">
      {/* Browser Navigation & Omnibox Toolbar */}
      <form
        onSubmit={handleSubmitUrl}
        className="h-11 shrink-0 flex items-center gap-1.5 px-3 border-b border-slate-200 bg-white"
      >
        <button
          type="button"
          onClick={handleBack}
          disabled={!inTauri && historyIdx <= 0}
          aria-label="Back"
          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleForward}
          disabled={!inTauri && historyIdx >= history.length - 1}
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
          {showPaneLabel && (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 shrink-0 pr-2 border-r border-slate-300">
              <span
                className="w-2 h-2 rounded-xs shrink-0"
                style={{backgroundColor: sandbox.accentColor}}
              />
              <span className="truncate max-w-[110px]">{sandbox.name}</span>
            </span>
          )}
          <input
            type="text"
            value={addressInput}
            onChange={(e) => setAddressInput(e.target.value)}
            aria-label="Browser address bar"
            className="w-full bg-transparent text-xs font-mono text-slate-800 focus:outline-none"
          />
        </div>

        {(sandbox.username || sandbox.password) && (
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

        <button
          type="button"
          onClick={() => onInspect(sandbox.id)}
          title="Inspect isolated sandbox storage"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Database className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">{sandbox.cookieCount}</span>
        </button>
      </form>

      {/* Embedded WebView2 Host Area (Tauri) OR Isolated Proxy Iframe (Web Preview) */}
      <div ref={containerRef} className="flex-1 relative bg-white overflow-hidden">
        {inTauri ? (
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
