import React, {useEffect, useRef, useState} from 'react';
import {
  ChevronDown,
  CopyPlus,
  Database,
  Edit3,
  Minus,
  Moon,
  Play,
  Plus,
  Shield,
  Square,
  X,
} from 'lucide-react';
import {APP_VERSION} from '../../config/version';
import {
  isTauriRuntime,
  tauriWindowClose,
  tauriWindowMinimize,
  tauriWindowStartDrag,
  tauriWindowToggleMaximize,
} from '../../modules/sandboxes/TauriBridge';
import type {ModuleId, SandboxSummary} from '../../types/sandbox';
import {DesktopMenu, type DesktopMenuEntry} from '../ui/DesktopMenu';

export interface BrowserTopChromeProps {
  sandboxes: SandboxSummary[];
  openSandboxIds: string[];
  activeSandboxId: string | null;
  sleepingSandboxIds: string[];
  autoSleepMinutes: number;
  activeModule: ModuleId;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseOtherTabs: (keepId: string) => void;
  onSleepTab: (id: string) => void;
  onWakeTab: (id: string) => void;
  onInspectTab: (id: string) => void;
  onEditTab: (sandbox: SandboxSummary) => void;
  onCloneTab: (sandbox: SandboxSummary) => void;
  onSleepInactiveTabs: () => void;
  onChangeAutoSleep: (minutes: number) => void;
  onNewSandbox: () => void;
  onSwitchModule: (mode: ModuleId) => void;
  onMenuOpenChange?: (open: boolean) => void;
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
  onCloseOtherTabs,
  onSleepTab,
  onWakeTab,
  onInspectTab,
  onEditTab,
  onCloneTab,
  onSleepInactiveTabs,
  onChangeAutoSleep,
  onNewSandbox,
  onSwitchModule,
  onMenuOpenChange,
}: BrowserTopChromeProps) {
  const openSandboxes = sandboxes.filter((s) => openSandboxIds.includes(s.id));
  const awakeCount = openSandboxes.filter((s) => !sleepingSandboxIds.includes(s.id)).length;
  const sleepingCount = openSandboxes.length - awakeCount;
  const awakeInactiveCount = openSandboxes.filter(
    (s) => s.id !== activeSandboxId && !sleepingSandboxIds.includes(s.id)
  ).length;
  const inTauri = isTauriRuntime();

  const ramButtonRef = useRef<HTMLButtonElement | null>(null);
  const [ramMenuPos, setRamMenuPos] = useState<{x: number; y: number} | null>(null);
  const [tabContextMenu, setTabContextMenu] = useState<{
    sandbox: SandboxSummary;
    x: number;
    y: number;
  } | null>(null);

  const anyMenuOpen = Boolean(ramMenuPos || tabContextMenu);
  useEffect(() => {
    onMenuOpenChange?.(anyMenuOpen);
  }, [anyMenuOpen, onMenuOpenChange]);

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

  const toggleRamMenu = () => {
    if (ramMenuPos) {
      setRamMenuPos(null);
      return;
    }
    const rect = ramButtonRef.current?.getBoundingClientRect();
    setTabContextMenu(null);
    setRamMenuPos({
      x: rect ? rect.right - 228 : window.innerWidth - 260,
      y: rect ? rect.bottom + 4 : 42,
    });
  };

  const ramMenuEntries: DesktopMenuEntry[] = [
    {
      type: 'header',
      id: 'ram-status',
      label: `${awakeCount} Awake · ${sleepingCount} Sleeping`,
    },
    {
      id: 'sleep-inactive',
      label:
        awakeInactiveCount > 0
          ? `Sleep ${awakeInactiveCount} Inactive Tab${awakeInactiveCount > 1 ? 's' : ''}`
          : 'All Inactive Tabs Sleeping',
      icon: <Moon className="w-3.5 h-3.5 text-amber-600" />,
      disabled: awakeInactiveCount === 0,
      onSelect: onSleepInactiveTabs,
    },
    {type: 'separator', id: 'ram-sep'},
    {
      type: 'header',
      id: 'ram-timer-hdr',
      label: 'Auto-Sleep Inactive Tabs',
    },
    ...[
      {value: 0, label: 'Off (Keep all awake)'},
      {value: 1, label: 'After 1 minute'},
      {value: 5, label: 'After 5 minutes'},
      {value: 15, label: 'After 15 minutes'},
    ].map((opt) => ({
      id: `autosleep-${opt.value}`,
      label: opt.label,
      checked: autoSleepMinutes === opt.value,
      onSelect: () => onChangeAutoSleep(opt.value),
    })),
  ];

  const tabMenuEntries: DesktopMenuEntry[] = tabContextMenu
    ? (() => {
        const target = tabContextMenu.sandbox;
        const isSleeping = sleepingSandboxIds.includes(target.id);
        return [
          {
            type: 'header',
            id: 'tab-hdr',
            label: target.name,
          },
          isSleeping
            ? {
                id: 'tab-wake',
                label: 'Wake Tab',
                icon: <Play className="w-3.5 h-3.5 text-blue-600" />,
                onSelect: () => {
                  onSelectTab(target.id);
                  onWakeTab(target.id);
                  onSwitchModule('browser-workspace');
                },
              }
            : {
                id: 'tab-sleep',
                label: 'Sleep Tab (Free RAM)',
                icon: <Moon className="w-3.5 h-3.5 text-amber-600" />,
                onSelect: () => onSleepTab(target.id),
              },
          {
            id: 'tab-inspect',
            label: 'Inspect Cookies & Storage',
            icon: <Database className="w-3.5 h-3.5 text-slate-600" />,
            onSelect: () => onInspectTab(target.id),
          },
          {
            id: 'tab-clone',
            label: 'Clone Sandbox',
            icon: <CopyPlus className="w-3.5 h-3.5 text-slate-600" />,
            onSelect: () => onCloneTab(target),
          },
          {
            id: 'tab-edit',
            label: 'Sandbox Settings & Proxy',
            icon: <Edit3 className="w-3.5 h-3.5 text-slate-600" />,
            onSelect: () => onEditTab(target),
          },
          {type: 'separator', id: 'tab-sep'},
          {
            id: 'tab-close',
            label: 'Close Tab',
            shortcut: 'Ctrl+W',
            onSelect: () => onCloseTab(target.id),
          },
          {
            id: 'tab-close-others',
            label: 'Close Other Tabs',
            disabled: openSandboxes.length <= 1,
            onSelect: () => onCloseOtherTabs(target.id),
          },
        ];
      })()
    : [];

  return (
    <>
      <header
        onMouseDown={handleBarMouseDown}
        onDoubleClick={handleBarDoubleClick}
        className="w-full max-w-full h-10 shrink-0 pl-2.5 pr-0 flex items-stretch justify-between gap-2 bg-[#E6EAF0] border-b border-[#CFD5DF] select-none overflow-hidden"
      >
        {/* Left: Native Brand Mark + Joined Browser Tabs + New Tab (+) + Drag Spacer */}
        <div className="flex items-end pt-1.5 gap-0.5 min-w-0 flex-1 overflow-x-auto overflow-y-hidden no-scrollbar">
          <div
            className="h-[34px] px-2 flex items-center gap-2 text-slate-800 shrink-0"
            title={`SandVault Desktop v${APP_VERSION}`}
          >
            <div className="w-5 h-5 rounded-md bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
              <Shield className="w-3 h-3" />
            </div>
            <span className="text-xs font-semibold tracking-tight whitespace-nowrap hidden sm:inline">
              SandVault
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap hidden md:inline">
              v{APP_VERSION}
            </span>
          </div>

          <div className="flex items-end gap-0.5 min-w-0">
            {openSandboxes.map((sbx, idx) => {
              const isActive = activeModule === 'browser-workspace' && activeSandboxId === sbx.id;
              const isSleeping = sleepingSandboxIds.includes(sbx.id);
              const nextIsActive =
                idx + 1 < openSandboxes.length &&
                activeModule === 'browser-workspace' &&
                openSandboxes[idx + 1].id === activeSandboxId;

              return (
                <div key={sbx.id} className="flex items-end shrink-0">
                  <div
                    data-no-drag="true"
                    onMouseDown={(e) => {
                      if (e.button === 1) {
                        e.preventDefault();
                        onCloseTab(sbx.id);
                      }
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      setRamMenuPos(null);
                      setTabContextMenu({sandbox: sbx, x: e.clientX, y: e.clientY});
                    }}
                    title={
                      isSleeping
                        ? `${sbx.name} — Sleeping (RAM freed). Right-click for options`
                        : `${sbx.name} — Right-click for options`
                    }
                    className={`group flex items-center gap-1.5 pl-2.5 pr-1.5 text-xs transition-colors max-w-[200px] shrink-0 ${
                      isActive
                        ? 'h-[34px] -mb-px z-10 bg-white text-slate-900 border-t border-x border-[#CFD5DF] rounded-t-lg font-semibold'
                        : isSleeping
                          ? 'h-[30px] mb-0.5 rounded-md text-slate-500 hover:bg-white/55 hover:text-slate-800 border border-transparent'
                          : 'h-[30px] mb-0.5 rounded-md text-slate-700 hover:bg-white/65 hover:text-slate-900 border border-transparent'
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
                          className="w-2 h-2 rounded-xs shrink-0"
                          style={{backgroundColor: sbx.accentColor}}
                          aria-hidden="true"
                        />
                      )}
                      <span className={`truncate ${isSleeping ? 'opacity-75' : ''}`}>
                        {sbx.name}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCloseTab(sbx.id);
                      }}
                      title="Close tab (Ctrl+W)"
                      aria-label={`Close ${sbx.name} tab`}
                      className={`p-0.5 rounded hover:bg-slate-200/80 text-slate-400 hover:text-slate-800 transition-opacity shrink-0 cursor-pointer ${
                        isActive ? 'opacity-80 hover:opacity-100' : 'opacity-0 group-hover:opacity-100'
                      }`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>

                  {!isActive && !nextIsActive && idx < openSandboxes.length - 1 && (
                    <span
                      aria-hidden="true"
                      className="w-px h-3.5 mb-2.5 mx-0.5 bg-[#C3CAD5] shrink-0"
                    />
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onNewSandbox}
            title="New isolated sandbox tab (Ctrl+T)"
            aria-label="New Sandbox"
            className="h-7 w-7 mb-1 ml-1 rounded-md flex items-center justify-center text-slate-600 hover:text-slate-900 hover:bg-white/65 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          {/* Empty drag handle space between tabs and right controls */}
          <div className="flex-1 h-full min-w-[24px]" />
        </div>

        {/* Right: RAM Saver Menu + Saved Data + Windows 11 Caption Controls */}
        <div className={`flex items-center h-full shrink-0 ${inTauri ? 'gap-1.5' : 'gap-1.5 pr-2.5'}`}>
          <button
            ref={ramButtonRef}
            type="button"
            data-no-drag="true"
            onClick={toggleRamMenu}
            title="RAM Saver settings and inactive tab suspension"
            className="hidden md:inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md bg-white/80 hover:bg-white border border-[#CFD5DF] text-[11px] font-medium text-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Moon
              className={`w-3 h-3 ${awakeInactiveCount > 0 ? 'text-amber-600' : 'text-slate-400'}`}
            />
            <span>RAM: {autoSleepMinutes === 0 ? 'Off' : `${autoSleepMinutes}m`}</span>
            {awakeInactiveCount > 0 && (
              <span className="font-mono tabular-nums text-amber-700">
                ({awakeInactiveCount})
              </span>
            )}
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={() =>
              onSwitchModule(activeModule === 'data-manager' ? 'browser-workspace' : 'data-manager')
            }
            title="Manage saved sandboxes, credentials & partitions (Ctrl+Shift+D)"
            className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeModule === 'data-manager'
                ? 'bg-blue-600 text-white border border-blue-600'
                : 'bg-white/85 text-slate-700 border border-[#CFD5DF] hover:bg-white hover:text-slate-900'
            }`}
          >
            <Database className="w-3.5 h-3.5" />
            <span>Saved Data</span>
            <span
              className={`font-mono tabular-nums text-[11px] ${
                activeModule === 'data-manager' ? 'text-blue-100' : 'text-slate-500'
              }`}
            >
              {sandboxes.length}
            </span>
          </button>

          {inTauri && (
            <div className="flex items-center h-full ml-1" data-no-drag="true">
              <button
                type="button"
                onClick={() => tauriWindowMinimize().catch(() => {})}
                title="Minimize"
                aria-label="Minimize window"
                className="w-[46px] h-full flex items-center justify-center text-slate-700 hover:bg-black/6 active:bg-black/10 transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => tauriWindowToggleMaximize().catch(() => {})}
                title="Maximize / Restore"
                aria-label="Maximize or restore window"
                className="w-[46px] h-full flex items-center justify-center text-slate-700 hover:bg-black/6 active:bg-black/10 transition-colors cursor-pointer"
              >
                <Square className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => tauriWindowClose().catch(() => {})}
                title="Close SandVault"
                aria-label="Close window"
                className="w-[46px] h-full flex items-center justify-center text-slate-700 hover:bg-[#C42B1C] hover:text-white active:bg-[#B22619] transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </header>

      <DesktopMenu
        open={Boolean(ramMenuPos)}
        x={ramMenuPos?.x ?? 0}
        y={ramMenuPos?.y ?? 0}
        width={228}
        entries={ramMenuEntries}
        onClose={() => setRamMenuPos(null)}
      />

      <DesktopMenu
        open={Boolean(tabContextMenu)}
        x={tabContextMenu?.x ?? 0}
        y={tabContextMenu?.y ?? 0}
        width={236}
        entries={tabMenuEntries}
        onClose={() => setTabContextMenu(null)}
      />
    </>
  );
}
