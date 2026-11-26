import {AppWindow, Plus} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {SandboxSummary, WorkspaceLayoutMode} from '../../types/sandbox';
import {Button} from '../../components/ui/Button';
import {EmptyState} from '../../components/ui/EmptyState';
import {SandboxViewport} from './SandboxViewport';

export interface BrowserWorkspaceProps {
  sandboxes: SandboxSummary[];
  openSandboxIds: string[];
  activeSandboxId: string | null;
  layoutMode: WorkspaceLayoutMode;
  overlayActive: boolean;
  copy: Translations;
  onSelectSandbox: (id: string) => void;
  onToggleOpenSandbox: (id: string, open: boolean) => void;
  onInspect: (id: string) => void;
  onNewSandbox: () => void;
  onUrlUpdated: (id: string, newUrl: string) => void;
  onRefreshSandboxes: () => void;
}

export function BrowserWorkspace({
  sandboxes,
  openSandboxIds,
  activeSandboxId,
  layoutMode,
  overlayActive,
  copy,
  onSelectSandbox,
  onToggleOpenSandbox,
  onInspect,
  onNewSandbox,
  onUrlUpdated,
  onRefreshSandboxes,
}: BrowserWorkspaceProps) {
  const openSandboxes = sandboxes.filter((s) => openSandboxIds.includes(s.id));

  let visibleSandboxes: SandboxSummary[] = [];
  if (openSandboxes.length > 0) {
    if (layoutMode === 'single') {
      const active = openSandboxes.find((s) => s.id === activeSandboxId) || openSandboxes[0];
      visibleSandboxes = active ? [active] : [];
    } else if (layoutMode === 'split') {
      const sorted = [...openSandboxes].sort((a, b) =>
        a.id === activeSandboxId ? -1 : b.id === activeSandboxId ? 1 : 0
      );
      visibleSandboxes = sorted.slice(0, 2);
    } else {
      visibleSandboxes = openSandboxes.slice(0, 4);
    }
  }

  if (visibleSandboxes.length === 0) {
    return (
      <div className="flex-1 h-full flex items-center justify-center p-6 bg-slate-50">
        <EmptyState
          icon={<AppWindow className="w-5 h-5" />}
          title={copy.noOpenWindowsTitle}
          description={copy.noOpenWindowsDesc}
          action={
            sandboxes.length > 0 ? (
              <Button
                variant="primary"
                onClick={() => {
                  onToggleOpenSandbox(sandboxes[0].id, true);
                  onSelectSandbox(sandboxes[0].id);
                }}
              >
                {copy.openWindow}: {sandboxes[0].name}
              </Button>
            ) : (
              <Button variant="primary" onClick={onNewSandbox}>
                <Plus className="w-4 h-4" />
                {copy.newSandbox}
              </Button>
            )
          }
        />
      </div>
    );
  }

  const gridClass =
    visibleSandboxes.length <= 1
      ? 'grid-cols-1'
      : visibleSandboxes.length === 2
        ? 'grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200'
        : 'grid-cols-1 lg:grid-cols-2 lg:grid-rows-2 divide-y lg:divide-x divide-slate-200';

  return (
    <div className={`flex-1 h-full grid ${gridClass} min-h-0 bg-white`}>
      {visibleSandboxes.map((sbx) => (
        <SandboxViewport
          key={sbx.id}
          sandbox={sbx}
          copy={copy}
          showPaneLabel={visibleSandboxes.length > 1}
          overlayActive={overlayActive}
          onInspect={onInspect}
          onUrlUpdated={onUrlUpdated}
          onRefreshSandboxes={onRefreshSandboxes}
        />
      ))}
    </div>
  );
}
