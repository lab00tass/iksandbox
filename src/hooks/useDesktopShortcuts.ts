import {useEffect} from 'react';
import type {ModuleId} from '../types/sandbox';

export interface UseDesktopShortcutsParams {
  modalOrDrawerOpen: boolean;
  activeModule: ModuleId;
  activeSandboxId: string | null;
  openSandboxIds: string[];
  onNewSandbox: () => void;
  onToggleDashboard: () => void;
  onCloseTab: (id: string) => void;
  onSelectTab: (id: string) => void;
  onSwitchToWorkspace: () => void;
}

export function useDesktopShortcuts({
  modalOrDrawerOpen,
  activeModule,
  activeSandboxId,
  openSandboxIds,
  onNewSandbox,
  onToggleDashboard,
  onCloseTab,
  onSelectTab,
  onSwitchToWorkspace,
}: UseDesktopShortcutsParams) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;

      if (mod && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        onNewSandbox();
        return;
      }

      if (mod && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        onToggleDashboard();
        return;
      }

      if (modalOrDrawerOpen) return;

      if (mod && !e.shiftKey && e.key.toLowerCase() === 'w') {
        if (activeModule === 'browser-workspace' && activeSandboxId) {
          e.preventDefault();
          onCloseTab(activeSandboxId);
        }
        return;
      }

      if ((mod && e.key.toLowerCase() === 'l') || (e.altKey && e.key.toLowerCase() === 'd')) {
        if (activeModule === 'browser-workspace' && activeSandboxId) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent('sandvault:command', {detail: {type: 'focus-omnibox'}})
          );
        }
        return;
      }

      if ((mod && e.key.toLowerCase() === 'r') || e.key === 'F5') {
        if (activeModule === 'browser-workspace' && activeSandboxId) {
          e.preventDefault();
          window.dispatchEvent(
            new CustomEvent('sandvault:command', {detail: {type: 'reload-tab'}})
          );
        }
        return;
      }

      if (e.ctrlKey && e.key === 'Tab' && openSandboxIds.length > 1) {
        e.preventDefault();
        const curIdx = openSandboxIds.indexOf(activeSandboxId || '');
        const delta = e.shiftKey ? -1 : 1;
        const nextIdx = (curIdx + delta + openSandboxIds.length) % openSandboxIds.length;
        onSelectTab(openSandboxIds[nextIdx]);
        onSwitchToWorkspace();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    modalOrDrawerOpen,
    activeModule,
    activeSandboxId,
    openSandboxIds,
    onNewSandbox,
    onToggleDashboard,
    onCloseTab,
    onSelectTab,
    onSwitchToWorkspace,
  ]);
}
