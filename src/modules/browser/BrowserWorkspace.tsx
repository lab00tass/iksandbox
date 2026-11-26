import {AppWindow, Plus} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {SandboxSummary} from '../../types/sandbox';
import {Button} from '../../components/ui/Button';
import {EmptyState} from '../../components/ui/EmptyState';
import {SandboxViewport} from './SandboxViewport';

export interface BrowserWorkspaceProps {
  sandboxes: SandboxSummary[];
  openSandboxIds: string[];
  activeSandboxId: string | null;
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
  const activeSandbox =
    openSandboxes.find((s) => s.id === activeSandboxId) || openSandboxes[0] || null;

  if (!activeSandbox) {
    return (
      <div className="flex-1 w-full h-full flex items-center justify-center p-6 bg-slate-50 overflow-hidden">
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

  return (
    <div className="flex-1 w-full h-full min-w-0 min-h-0 flex flex-col bg-white overflow-hidden">
      <SandboxViewport
        key={activeSandbox.id}
        sandbox={activeSandbox}
        copy={copy}
        overlayActive={overlayActive}
        onInspect={onInspect}
        onUrlUpdated={onUrlUpdated}
        onRefreshSandboxes={onRefreshSandboxes}
      />
    </div>
  );
}
