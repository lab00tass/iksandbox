import {AppWindow, Plus} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {GlobalGoogleAccount, SandboxSummary} from '../../types/sandbox';
import {Button} from '../../components/ui/Button';
import {EmptyState} from '../../components/ui/EmptyState';
import {SandboxViewport} from './SandboxViewport';

export interface BrowserWorkspaceProps {
  sandboxes: SandboxSummary[];
  globalAccounts: GlobalGoogleAccount[];
  openSandboxIds: string[];
  activeSandboxId: string | null;
  sleepingSandboxIds: string[];
  overlayActive: boolean;
  copy: Translations;
  onSelectSandbox: (id: string) => void;
  onToggleOpenSandbox: (id: string, open: boolean) => void;
  onInspect: (id: string) => void;
  onEditSandbox: (sandbox: SandboxSummary) => void;
  onCloneSandbox: (sandbox: SandboxSummary) => void;
  onSleepSandbox: (id: string) => void;
  onWakeSandbox: (id: string) => void;
  onNewSandbox: () => void;
  onUrlUpdated: (id: string, newUrl: string) => void;
  onRefreshSandboxes: () => void;
  onSaveToGlobalVault: (email: string, password: string, label: string) => void;
  onOpenGlobalVault: () => void;
  onMenuOpenChange: (open: boolean) => void;
}

export function BrowserWorkspace({
  sandboxes,
  globalAccounts,
  openSandboxIds,
  activeSandboxId,
  sleepingSandboxIds,
  overlayActive,
  copy,
  onSelectSandbox,
  onToggleOpenSandbox,
  onInspect,
  onEditSandbox,
  onCloneSandbox,
  onSleepSandbox,
  onWakeSandbox,
  onNewSandbox,
  onUrlUpdated,
  onRefreshSandboxes,
  onSaveToGlobalVault,
  onOpenGlobalVault,
  onMenuOpenChange,
}: BrowserWorkspaceProps) {
  const openSandboxes = sandboxes.filter((s) => openSandboxIds.includes(s.id));
  const activeSandbox =
    openSandboxes.find((s) => s.id === activeSandboxId) || openSandboxes[0] || null;

  if (!activeSandbox) {
    return (
      <div className="flex-1 w-full h-full flex items-center justify-center p-6 bg-[#F6F7FA] overflow-hidden">
        <EmptyState
          icon={<AppWindow className="w-5 h-5" />}
          title={copy.noOpenWindowsTitle}
          description={copy.noOpenWindowsDesc}
          hint="Shortcuts: Ctrl+T New Tab · Ctrl+Shift+D Saved Data"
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
        globalAccounts={globalAccounts}
        copy={copy}
        overlayActive={overlayActive}
        isSleeping={sleepingSandboxIds.includes(activeSandbox.id)}
        onInspect={onInspect}
        onEditSandbox={onEditSandbox}
        onCloneSandbox={onCloneSandbox}
        onSleepSandbox={onSleepSandbox}
        onWakeSandbox={onWakeSandbox}
        onUrlUpdated={onUrlUpdated}
        onRefreshSandboxes={onRefreshSandboxes}
        onSaveToGlobalVault={onSaveToGlobalVault}
        onOpenGlobalVault={onOpenGlobalVault}
        onMenuOpenChange={onMenuOpenChange}
      />
    </div>
  );
}
