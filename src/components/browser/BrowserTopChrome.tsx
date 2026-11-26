import React from 'react';
import {Database, Minus, Plus, Shield, Square, X} from 'lucide-react';
import {APP_VERSION} from '../../config/version';
import {
  isTauriRuntime,
  tauriWindowClose,
  tauriWindowMinimize,
  tauriWindowStartDrag,
  tauriWindowToggleMaximize,
} from '../../modules/sandboxes/TauriBridge';
import type {ModuleId, SandboxSummary} from '../../types/sandbox';

export interface BrowserTopChromeProps {
  sandboxes: SandboxSummary[];
  openSandboxIds: string[];
  activeSandboxId: string | null;
  activeModule: ModuleId;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewSandbox: () => void;
  onSwitchModule: (mode: ModuleId) => void;
}

export function BrowserTopChrome({
  sandboxes,
  openSandboxIds,
  activeSandboxId,
  activeModule,
  onSelectTab,
  onCloseTab,
  onNewSandbox,
  onSwitchModule,
}: BrowserTopChromeProps) {
  const openSandboxes = sandboxes.filter((s) => openSandboxIds.includes(s.id));
  const inTauri = isTauriRuntime();

  const handleBarMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!inTauri || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, a, [data-no-drag="true"]')) return;
    tauriWindowStartDrag().catch(() => {});
  };

  const handleBarDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!inTauri) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, a, [data-no-drag="true"]')) return;
    tauriWindowToggleMaximize().catch(() => {});
  };

  return (
    <header
      onMouseDown={handleBarMouseDown}
      onDoubleClick={handleBarDoubleClick}
      className="w-full max-w-full h-11 shrink-0 pl-3 pr-0 flex items-stretch justify-between gap-2 bg-slate-200/85 border-b border-slate-300 select-none overflow-hidden"
    >
      {/* Left: Brand + Browser Tabs + New Tab (+) + Draggable Spacer */}
      <div className="flex items-end pt-1.5 gap-1 min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
        <div
          className="h-9 px-2 flex items-center gap-1.5 text-slate-800 shrink-0"
          title={`SandVault WebView2 Browser v${APP_VERSION}`}
        >
          <div className="w-6 h-6 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0">
            <Shield className="w-3.5 h-3.5" />
          </div>
          <span className="text-xs font-bold tracking-tight whitespace-nowrap hidden sm:inline">
            SandVault
          </span>
          <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap hidden md:inline">
            v{APP_VERSION}
          </span>
        </div>

        <div className="flex items-end gap-1 min-w-0">
          {openSandboxes.map((sbx) => {
            const isActive = activeModule === 'browser-workspace' && activeSandboxId === sbx.id;
            return (
              <div
                key={sbx.id}
                data-no-drag="true"
                className={`group flex items-center gap-1.5 h-9 pl-2.5 pr-1.5 rounded-t-lg text-xs transition-colors max-w-[190px] shrink-0 border-t border-x ${
                  isActive
                    ? 'bg-white text-slate-900 border-slate-300 font-semibold'
                    : 'bg-slate-200/60 text-slate-600 border-transparent hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectTab(sbx.id);
                    onSwitchModule('browser-workspace');
                  }}
                  className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{backgroundColor: sbx.accentColor}}
                    aria-hidden="true"
                  />
                  <span className="truncate">{sbx.name}</span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCloseTab(sbx.id);
                  }}
                  title="Close tab (permanent sandbox stays saved)"
                  aria-label={`Close ${sbx.name} tab`}
                  className="p-0.5 rounded hover:bg-slate-200 text-slate-400 hover:text-slate-800 transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onNewSandbox}
          title="New isolated sandbox tab"
          aria-label="New Sandbox"
          className="h-8 w-8 mb-0.5 ml-0.5 rounded-lg flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-slate-300/60 transition-colors shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
        </button>

        {/* Empty drag handle space between tabs and right controls */}
        <div className="flex-1 h-9 min-w-[24px]" />
      </div>

      {/* Right: Saved Data Switch + Native Window Controls (Minimize / Maximize / Close) */}
      <div className={`flex items-center h-full shrink-0 ${inTauri ? 'gap-2' : 'pr-3'}`}>
        <button
          type="button"
          onClick={() =>
            onSwitchModule(activeModule === 'data-manager' ? 'browser-workspace' : 'data-manager')
          }
          className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeModule === 'data-manager'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Saved Data ({sandboxes.length})</span>
        </button>

        {inTauri && (
          <div className="flex items-center h-full ml-1" data-no-drag="true">
            <button
              type="button"
              onClick={() => tauriWindowMinimize().catch(() => {})}
              title="Minimize"
              aria-label="Minimize window"
              className="w-11 h-full flex items-center justify-center text-slate-600 hover:bg-slate-300/70 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => tauriWindowToggleMaximize().catch(() => {})}
              title="Maximize / Restore"
              aria-label="Maximize or restore window"
              className="w-11 h-full flex items-center justify-center text-slate-600 hover:bg-slate-300/70 hover:text-slate-900 transition-colors cursor-pointer"
            >
              <Square className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => tauriWindowClose().catch(() => {})}
              title="Close SandVault"
              aria-label="Close window"
              className="w-11 h-full flex items-center justify-center text-slate-600 hover:bg-red-600 hover:text-white transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
