import React from 'react';
import {Database, Minus, Moon, Plus, Shield, Square, X} from 'lucide-react';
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
  sleepingSandboxIds: string[];
  autoSleepMinutes: number;
  activeModule: ModuleId;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onSleepTab: (id: string) => void;
  onSleepInactiveTabs: () => void;
  onChangeAutoSleep: (minutes: number) => void;
  onNewSandbox: () => void;
  onSwitchModule: (mode: ModuleId) => void;
}

export function BrowserTopChrome({
  sandboxes,
  openSandboxIds,
  activeSandboxId,
  sleepingSandboxIds,
  autoSleepMinutes,
  activeModule,
  onSelectTab,
  onCloseTab,
  onSleepTab,
  onSleepInactiveTabs,
  onChangeAutoSleep,
  onNewSandbox,
  onSwitchModule,
}: BrowserTopChromeProps) {
  const openSandboxes = sandboxes.filter((s) => openSandboxIds.includes(s.id));
  const awakeInactiveCount = openSandboxes.filter(
    (s) => s.id !== activeSandboxId && !sleepingSandboxIds.includes(s.id)
  ).length;
  const inTauri = isTauriRuntime();

  const handleBarMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!inTauri || e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, a, [data-no-drag="true"]')) return;
    tauriWindowStartDrag().catch(() => {});
  };

  const handleBarDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!inTauri) return;
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, a, [data-no-drag="true"]')) return;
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
            const isSleeping = sleepingSandboxIds.includes(sbx.id);
            return (
              <div
                key={sbx.id}
                data-no-drag="true"
                title={
                  isSleeping
                    ? `${sbx.name} — Sleeping (RAM freed). Click to wake`
                    : sbx.name
                }
                className={`group flex items-center gap-1.5 h-9 pl-2.5 pr-1.5 rounded-t-lg text-xs transition-colors max-w-[205px] shrink-0 border-t border-x ${
                  isActive
                    ? 'bg-white text-slate-900 border-slate-300 font-semibold'
                    : isSleeping
                      ? 'bg-slate-200/40 text-slate-500 border-transparent hover:bg-slate-100/70 hover:text-slate-800'
                      : 'bg-slate-200/60 text-slate-700 border-transparent hover:bg-slate-100/80 hover:text-slate-900'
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
                  {isSleeping ? (
                    <Moon className="w-3 h-3 text-amber-600 shrink-0" aria-hidden="true" />
                  ) : (
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{backgroundColor: sbx.accentColor}}
                      aria-hidden="true"
                    />
                  )}
                  <span className={`truncate ${isSleeping ? 'opacity-75' : ''}`}>
                    {sbx.name}
                  </span>
                </button>

                {!isSleeping && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSleepTab(sbx.id);
                    }}
                    title="Sleep tab to free RAM"
                    aria-label={`Sleep ${sbx.name} tab`}
                    className="p-0.5 rounded opacity-0 group-hover:opacity-100 hover:bg-slate-200 text-slate-400 hover:text-amber-700 transition-all shrink-0 cursor-pointer"
                  >
                    <Moon className="w-3 h-3" />
                  </button>
                )}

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
        <div className="flex-1 h-9 min-w-[20px]" />
      </div>

      {/* Right: RAM Saver + Saved Data + Native Window Controls */}
      <div className={`flex items-center h-full shrink-0 ${inTauri ? 'gap-1.5' : 'gap-1.5 pr-3'}`}>
        <div
          data-no-drag="true"
          className="hidden md:flex items-center h-7 bg-white/90 border border-slate-300 rounded-md overflow-hidden shrink-0"
          title="RAM Saver: Automatically suspend unused tabs to free memory"
        >
          {awakeInactiveCount > 0 && (
            <button
              type="button"
              onClick={onSleepInactiveTabs}
              title={`Sleep ${awakeInactiveCount} unused tab(s) now to free RAM`}
              className="h-full px-2 flex items-center gap-1 text-[11px] font-medium text-amber-700 hover:bg-amber-50 border-r border-slate-200 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Moon className="w-3 h-3" />
              <span className="font-mono tabular-nums">{awakeInactiveCount}</span>
            </button>
          )}
          <div className="flex items-center h-full px-1.5 gap-1 text-[11px] text-slate-600">
            <Moon className="w-3 h-3 text-slate-400 shrink-0" />
            <select
              value={autoSleepMinutes}
              onChange={(e) => onChangeAutoSleep(Number(e.target.value))}
              aria-label="Auto-sleep unused tabs timer"
              className="bg-transparent text-[11px] font-medium text-slate-700 focus:outline-none cursor-pointer pr-0.5"
            >
              <option value={0}>Sleep: Off</option>
              <option value={1}>Sleep: 1m</option>
              <option value={5}>Sleep: 5m</option>
              <option value={15}>Sleep: 15m</option>
            </select>
          </div>
        </div>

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
