import React, {useEffect, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Database,
  ExternalLink,
  Globe,
  KeyRound,
  Lock,
  RotateCw,
} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {SandboxSummary} from '../../types/sandbox';
import {buildProxyUrl, formatBytes} from '../sandboxes/SandboxApi';
import {
  isTauriRuntime,
  tauriAutoFillWindow,
  tauriNavigateWindow,
  tauriOpenIsolatedWindow,
  tauriReloadWindow,
} from '../sandboxes/TauriBridge';

export interface SandboxViewportProps {
  sandbox: SandboxSummary;
  copy: Translations;
  showPaneLabel: boolean;
  onInspect: (sandboxId: string) => void;
  onUrlUpdated: (sandboxId: string, newUrl: string) => void;
  onRefreshSandboxes: () => void;
}

export function SandboxViewport({
  sandbox,
  copy,
  showPaneLabel,
  onInspect,
  onUrlUpdated,
  onRefreshSandboxes,
}: SandboxViewportProps) {
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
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

    if (!inTauri) {
      setFrameSrc(buildProxyUrl(sandbox.id, normalized) + `&t=${Date.now()}`);
    }

    if (pushHistory) {
      setHistory((prev) => [...prev.slice(0, historyIdx + 1), normalized]);
      setHistoryIdx((idx) => idx + 1);
    }

    if (inTauri) {
      await tauriOpenIsolatedWindow(sandbox.id, normalized);
      await tauriNavigateWindow(sandbox.id, normalized);
      onRefreshSandboxes();
    }
  };

  const handleSubmitUrl = (e: React.FormEvent) => {
    e.preventDefault();
    navigateTo(addressInput, true);
  };

  const handleBack = () => {
    if (historyIdx <= 0) return;
    const target = history[historyIdx - 1];
    setHistoryIdx(historyIdx - 1);
    setAddressInput(target);
    if (inTauri) {
      tauriNavigateWindow(sandbox.id, target);
    } else {
      setFrameSrc(buildProxyUrl(sandbox.id, target) + `&t=${Date.now()}`);
    }
  };

  const handleForward = () => {
    if (historyIdx >= history.length - 1) return;
    const target = history[historyIdx + 1];
    setHistoryIdx(historyIdx + 1);
    setAddressInput(target);
    if (inTauri) {
      tauriNavigateWindow(sandbox.id, target);
    } else {
      setFrameSrc(buildProxyUrl(sandbox.id, target) + `&t=${Date.now()}`);
    }
  };

  const handleReload = async () => {
    if (inTauri) {
      await tauriReloadWindow(sandbox.id);
    } else {
      setFrameSrc(buildProxyUrl(sandbox.id, addressInput || sandbox.targetUrl) + `&t=${Date.now()}`);
    }
  };

  const handleAutoFill = async () => {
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
    if (inTauri) {
      await tauriAutoFillWindow(sandbox.id, sandbox.username, sandbox.password);
    }
    setAutoFillNotice(true);
    setTimeout(() => setAutoFillNotice(false), 1800);
  };

  const handleOpenWebView2Window = async () => {
    if (inTauri) {
      await tauriOpenIsolatedWindow(sandbox.id, addressInput || sandbox.targetUrl);
      onRefreshSandboxes();
    } else {
      window.open(buildProxyUrl(sandbox.id, addressInput || sandbox.targetUrl), '_blank', 'noopener');
    }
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
          disabled={historyIdx <= 0}
          aria-label="Back"
          className="p-1.5 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100 disabled:opacity-35 disabled:pointer-events-none transition-colors shrink-0 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={handleForward}
          disabled={historyIdx >= history.length - 1}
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
          title="Inspect isolated cookies, storage, and cache"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Database className="w-3.5 h-3.5" />
          <span className="font-mono tabular-nums">{sandbox.cookieCount}</span>
        </button>

        <button
          type="button"
          onClick={handleOpenWebView2Window}
          title="Open in isolated WebView2 window"
          className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">WebView2</span>
        </button>
      </form>

      {/* Viewport Content: Live Native WebView2 Launcher in Tauri .exe OR Isolated Proxy Frame in Web Mode */}
      {inTauri ? (
        <div className="flex-1 flex flex-col items-center justify-center p-8 bg-slate-50 text-center">
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <Globe className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-semibold text-slate-900">{sandbox.name}</h3>
              <p className="text-xs font-mono text-slate-500 break-all">{addressInput}</p>
            </div>
            <div className="text-xs text-slate-600 space-y-1">
              <div>Account: <span className="font-medium text-slate-900">{sandbox.username || 'No username saved'}</span></div>
              <div className="font-mono tabular-nums text-slate-500">
                Isolated WebView2 Data: {formatBytes(sandbox.cacheSizeBytes)}
              </div>
            </div>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleOpenWebView2Window}
                className="h-9 px-4 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors cursor-pointer"
              >
                Open WebView2 Window
              </button>
              {(sandbox.username || sandbox.password) && (
                <button
                  type="button"
                  onClick={handleAutoFill}
                  className="h-9 px-4 rounded-lg bg-slate-100 text-slate-800 text-sm font-medium hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {autoFillNotice ? 'Filled' : copy.autoFill}
                </button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="flex-1 relative bg-white">
          <iframe
            ref={iframeRef}
            src={frameSrc}
            title={`${sandbox.name} browser viewport`}
            sandbox="allow-forms allow-scripts allow-same-origin allow-popups"
            className="w-full h-full border-0 bg-white"
          />
        </div>
      )}
    </section>
  );
}
