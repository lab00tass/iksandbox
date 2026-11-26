import {Columns2, Database, LayoutGrid, Plus, Shield, Square, X} from 'lucide-react';
import {APP_VERSION} from '../../config/version';
import type {ModuleId, SandboxSummary, WorkspaceLayoutMode} from '../../types/sandbox';

export interface BrowserTopChromeProps {
  sandboxes: SandboxSummary[];
  openSandboxIds: string[];
  activeSandboxId: string | null;
  activeModule: ModuleId;
  layoutMode: WorkspaceLayoutMode;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onNewSandbox: () => void;
  onChangeLayout: (mode: WorkspaceLayoutMode) => void;
  onSwitchModule: (mode: ModuleId) => void;
}

export function BrowserTopChrome({
  sandboxes,
  openSandboxIds,
  activeSandboxId,
  activeModule,
  layoutMode,
  onSelectTab,
  onCloseTab,
  onNewSandbox,
  onChangeLayout,
  onSwitchModule,
}: BrowserTopChromeProps) {
  const openSandboxes = sandboxes.filter((s) => openSandboxIds.includes(s.id));

  return (
    <header className="h-11 shrink-0 px-3 pt-1.5 flex items-end justify-between gap-3 bg-slate-200/80 border-b border-slate-300 select-none">
      {/* Left: Brand + Browser Tabs + New Tab (+) */}
      <div className="flex items-end gap-1 min-w-0 flex-1 overflow-x-auto">
        <div
          className="h-9 px-2.5 flex items-center gap-2 text-slate-800 shrink-0"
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
                className={`group flex items-center gap-2 h-9 pl-3 pr-2 rounded-t-lg text-xs transition-colors max-w-[220px] shrink-0 border-t border-x ${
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
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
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
      </div>

      {/* Right: Split Layout Controls + Saved Data Manager Switch */}
      <div className="flex items-center gap-2 pb-1.5 shrink-0">
        {activeModule === 'browser-workspace' && (
          <div
            className="hidden md:flex items-center gap-0.5 p-0.5 bg-slate-300/60 rounded-lg"
            role="group"
            aria-label="Browser viewport layout"
          >
            <button
              type="button"
              onClick={() => onChangeLayout('single')}
              title="Single Browser View"
              className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                layoutMode === 'single'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Square className="w-3 h-3" />
              <span>1x</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeLayout('split')}
              title="Side-by-Side Split View"
              className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                layoutMode === 'split'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>2x</span>
            </button>
            <button
              type="button"
              onClick={() => onChangeLayout('grid')}
              title="4-Window Grid View"
              className={`inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                layoutMode === 'grid'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3 h-3" />
              <span>4x</span>
            </button>
          </div>
        )}

        <button
          type="button"
          onClick={() =>
            onSwitchModule(activeModule === 'data-manager' ? 'browser-workspace' : 'data-manager')
          }
          className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            activeModule === 'data-manager'
              ? 'bg-blue-600 text-white'
              : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Saved Data ({sandboxes.length})</span>
        </button>
      </div>
    </header>
  );
}
