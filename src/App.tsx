import React, {useCallback, useEffect, useRef, useState} from 'react';
import {BrowserTopChrome} from './components/browser/BrowserTopChrome';
import {ConfirmDialog} from './components/ui/ConfirmDialog';
import {COPY} from './config/i18n';
import {BrowserWorkspace} from './modules/browser/BrowserWorkspace';
import {DataManager} from './modules/credentials/DataManager';
import {SandboxInspectorDrawer} from './modules/credentials/SandboxInspectorDrawer';
import {
  createSandboxApi,
  deleteSandboxApi,
  fetchSandboxes,
  updateSandboxApi,
} from './modules/sandboxes/SandboxApi';
import {SandboxFormModal} from './modules/sandboxes/SandboxFormModal';
import {
  tauriCloseEmbeddedWebview,
  tauriHideAllEmbeddedWebviews,
  tauriSuspendEmbeddedWebview,
} from './modules/sandboxes/TauriBridge';
import type {CreateSandboxInput, ModuleId, SandboxSummary} from './types/sandbox';

const AUTO_SLEEP_STORAGE_KEY = 'sandvault_auto_sleep_minutes';

function readInitialAutoSleepMinutes(): number {
  if (typeof window === 'undefined') return 5;
  const raw = window.localStorage.getItem(AUTO_SLEEP_STORAGE_KEY);
  const parsed = raw !== null ? Number(raw) : 5;
  return [0, 1, 5, 15].includes(parsed) ? parsed : 5;
}

export default function App() {
  const [sandboxes, setSandboxes] = useState<SandboxSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('browser-workspace');
  const [openSandboxIds, setOpenSandboxIds] = useState<string[]>([]);
  const [activeSandboxId, setActiveSandboxId] = useState<string | null>(null);
  const [sleepingSandboxIds, setSleepingSandboxIds] = useState<string[]>([]);
  const [autoSleepMinutes, setAutoSleepMinutes] = useState<number>(readInitialAutoSleepMinutes);

  const [chromeMenuOpen, setChromeMenuOpen] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingSandbox, setEditingSandbox] = useState<SandboxSummary | null>(null);
  const [cloningSandbox, setCloningSandbox] = useState<SandboxSummary | null>(null);
  const [inspectingSandboxId, setInspectingSandboxId] = useState<string | null>(null);
  const [deletingSandbox, setDeletingSandbox] = useState<SandboxSummary | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const lastViewedAtRef = useRef<Record<string, number>>({});
  const copy = COPY.en;

  const overlayActive =
    activeModule !== 'browser-workspace' ||
    chromeMenuOpen ||
    formModalOpen ||
    Boolean(inspectingSandboxId) ||
    Boolean(deletingSandbox);

  useEffect(() => {
    if (overlayActive) {
      tauriHideAllEmbeddedWebviews().catch(() => {});
    }
  }, [overlayActive]);

  useEffect(() => {
    if (activeModule === 'data-manager') {
      fetchSandboxes().then(setSandboxes).catch(() => {});
    }
  }, [activeModule]);

  useEffect(() => {
    if (activeSandboxId && !sleepingSandboxIds.includes(activeSandboxId)) {
      lastViewedAtRef.current[activeSandboxId] = Date.now();
    }
  }, [activeSandboxId, sleepingSandboxIds]);

  const loadSandboxes = useCallback(async (syncOpenState = false) => {
    try {
      const list = await fetchSandboxes();
      setSandboxes(list);
      if (syncOpenState) {
        const initiallyOpen = list.filter((s) => s.isOpenInWorkspace).map((s) => s.id);
        const now = Date.now();
        for (const id of initiallyOpen) {
          lastViewedAtRef.current[id] = now;
        }
        setOpenSandboxIds(initiallyOpen);
        setActiveSandboxId(initiallyOpen[0] || list[0]?.id || null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSandboxes(true);
  }, [loadSandboxes]);

  const handleSleepSandbox = useCallback(async (id: string) => {
    const capturedUrl = await tauriSuspendEmbeddedWebview(id).catch(() => null);
    setSleepingSandboxIds((prev) => (prev.includes(id) ? prev : [...prev, id]));
    if (capturedUrl) {
      setSandboxes((prev) =>
        prev.map((sbx) => (sbx.id === id ? {...sbx, currentUrl: capturedUrl} : sbx))
      );
    }
  }, []);

  const handleWakeSandbox = useCallback((id: string) => {
    lastViewedAtRef.current[id] = Date.now();
    setSleepingSandboxIds((prev) => prev.filter((item) => item !== id));
  }, []);

  const handleSleepInactiveTabs = useCallback(async () => {
    const candidates = openSandboxIds.filter(
      (id) => id !== activeSandboxId && !sleepingSandboxIds.includes(id)
    );
    await Promise.all(candidates.map((id) => handleSleepSandbox(id)));
  }, [openSandboxIds, activeSandboxId, sleepingSandboxIds, handleSleepSandbox]);

  const handleChangeAutoSleep = (minutes: number) => {
    setAutoSleepMinutes(minutes);
    window.localStorage.setItem(AUTO_SLEEP_STORAGE_KEY, String(minutes));
  };

  useEffect(() => {
    if (autoSleepMinutes <= 0) return;
    const thresholdMs = autoSleepMinutes * 60_000;
    const interval = window.setInterval(() => {
      const now = Date.now();
      for (const id of openSandboxIds) {
        if (id === activeSandboxId && activeModule === 'browser-workspace') {
          lastViewedAtRef.current[id] = now;
          continue;
        }
        if (sleepingSandboxIds.includes(id)) continue;
        const lastActive = lastViewedAtRef.current[id] ?? now;
        if (now - lastActive >= thresholdMs) {
          handleSleepSandbox(id);
        }
      }
    }, 15_000);

    return () => window.clearInterval(interval);
  }, [
    autoSleepMinutes,
    openSandboxIds,
    activeSandboxId,
    activeModule,
    sleepingSandboxIds,
    handleSleepSandbox,
  ]);

  const handleSelectTab = useCallback(
    (id: string) => {
      setActiveSandboxId(id);
      handleWakeSandbox(id);
    },
    [handleWakeSandbox]
  );

  const handleToggleOpenSandbox = useCallback(
    async (id: string, open: boolean) => {
      setOpenSandboxIds((prev) => {
        if (open) return prev.includes(id) ? prev : [...prev, id];
        return prev.filter((item) => item !== id);
      });
      if (open) {
        setActiveSandboxId(id);
        handleWakeSandbox(id);
      } else {
        setSleepingSandboxIds((prev) => prev.filter((item) => item !== id));
        await tauriCloseEmbeddedWebview(id);
        if (activeSandboxId === id) {
          const remaining = openSandboxIds.filter((item) => item !== id);
          setActiveSandboxId(remaining[0] || null);
        }
      }
      await updateSandboxApi(id, {isOpenInWorkspace: open});
    },
    [activeSandboxId, openSandboxIds, handleWakeSandbox]
  );

  const handleCloseOtherTabs = useCallback(
    async (keepId: string) => {
      const toClose = openSandboxIds.filter((id) => id !== keepId);
      setOpenSandboxIds([keepId]);
      setActiveSandboxId(keepId);
      setSleepingSandboxIds((prev) => prev.filter((id) => id === keepId));
      await Promise.all(
        toClose.map(async (id) => {
          await tauriCloseEmbeddedWebview(id);
          await updateSandboxApi(id, {isOpenInWorkspace: false});
        })
      );
    },
    [openSandboxIds]
  );

  const handleQuickOpenSandbox = async (id: string) => {
    if (!openSandboxIds.includes(id)) {
      await handleToggleOpenSandbox(id, true);
    }
    handleWakeSandbox(id);
    setActiveSandboxId(id);
    setActiveModule('browser-workspace');
  };

  const handleSaveSandbox = async (input: CreateSandboxInput, editingId?: string) => {
    if (editingId) {
      await updateSandboxApi(editingId, input);
      await loadSandboxes(false);
    } else {
      const created = await createSandboxApi(input);
      await loadSandboxes(false);
      lastViewedAtRef.current[created.id] = Date.now();
      setOpenSandboxIds((prev) => [...prev, created.id]);
      setActiveSandboxId(created.id);
      setActiveModule('browser-workspace');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingSandbox) return;
    setDeletingBusy(true);
    try {
      await deleteSandboxApi(deletingSandbox.id);

      setOpenSandboxIds((prev) => prev.filter((id) => id !== deletingSandbox.id));
      setSleepingSandboxIds((prev) => prev.filter((id) => id !== deletingSandbox.id));
      if (activeSandboxId === deletingSandbox.id) {
        const remaining = openSandboxIds.filter((id) => id !== deletingSandbox.id);
        setActiveSandboxId(remaining[0] || null);
      }
      if (inspectingSandboxId === deletingSandbox.id) {
        setInspectingSandboxId(null);
      }
      setDeletingSandbox(null);
      await loadSandboxes(false);
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleUrlUpdated = useCallback((id: string, newUrl: string) => {
    setSandboxes((prev) =>
      prev.map((sbx) => (sbx.id === id ? {...sbx, currentUrl: newUrl} : sbx))
    );
  }, []);

  // Native Desktop Keyboard Shortcuts (Ctrl+T, Ctrl+W, Ctrl+L, Ctrl+R, Ctrl+Tab, Ctrl+Shift+D)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const mod = e.ctrlKey || e.metaKey;
      const modalOrDrawerOpen =
        formModalOpen || Boolean(inspectingSandboxId) || Boolean(deletingSandbox);

      if (mod && !e.shiftKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        setEditingSandbox(null);
        setCloningSandbox(null);
        setFormModalOpen(true);
        return;
      }

      if (mod && e.shiftKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setActiveModule((m) => (m === 'data-manager' ? 'browser-workspace' : 'data-manager'));
        return;
      }

      if (modalOrDrawerOpen) return;

      if (mod && !e.shiftKey && e.key.toLowerCase() === 'w') {
        if (activeModule === 'browser-workspace' && activeSandboxId) {
          e.preventDefault();
          handleToggleOpenSandbox(activeSandboxId, false);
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
        handleSelectTab(openSandboxIds[nextIdx]);
        setActiveModule('browser-workspace');
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    formModalOpen,
    inspectingSandboxId,
    deletingSandbox,
    activeModule,
    activeSandboxId,
    openSandboxIds,
    handleToggleOpenSandbox,
    handleSelectTab,
  ]);

  const handleRootContextMenu = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (target.closest('input, textarea, [contenteditable="true"], .select-text')) return;
    e.preventDefault();
  };

  return (
    <div
      onContextMenu={handleRootContextMenu}
      className="flex flex-col h-full w-full max-w-full overflow-hidden bg-[#F6F7FA] text-slate-900 select-none"
    >
      <BrowserTopChrome
        sandboxes={sandboxes}
        openSandboxIds={openSandboxIds}
        activeSandboxId={activeSandboxId}
        sleepingSandboxIds={sleepingSandboxIds}
        autoSleepMinutes={autoSleepMinutes}
        activeModule={activeModule}
        onSelectTab={handleSelectTab}
        onCloseTab={(id) => handleToggleOpenSandbox(id, false)}
        onCloseOtherTabs={handleCloseOtherTabs}
        onSleepTab={handleSleepSandbox}
        onWakeTab={handleWakeSandbox}
        onInspectTab={setInspectingSandboxId}
        onEditTab={(sbx) => {
          setCloningSandbox(null);
          setEditingSandbox(sbx);
          setFormModalOpen(true);
        }}
        onCloneTab={(sbx) => {
          setEditingSandbox(null);
          setCloningSandbox(sbx);
          setFormModalOpen(true);
        }}
        onSleepInactiveTabs={handleSleepInactiveTabs}
        onChangeAutoSleep={handleChangeAutoSleep}
        onNewSandbox={() => {
          setEditingSandbox(null);
          setCloningSandbox(null);
          setFormModalOpen(true);
        }}
        onSwitchModule={setActiveModule}
        onMenuOpenChange={setChromeMenuOpen}
      />

      <main className="flex-1 w-full min-w-0 min-h-0 flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 p-5 bg-[#F6F7FA]">
            <div className="h-full rounded-lg bg-white border border-[#DFE4EC] animate-pulse" />
          </div>
        ) : activeModule === 'browser-workspace' ? (
          <BrowserWorkspace
            sandboxes={sandboxes}
            openSandboxIds={openSandboxIds}
            activeSandboxId={activeSandboxId}
            sleepingSandboxIds={sleepingSandboxIds}
            overlayActive={overlayActive}
            copy={copy}
            onSelectSandbox={handleSelectTab}
            onToggleOpenSandbox={handleToggleOpenSandbox}
            onInspect={setInspectingSandboxId}
            onEditSandbox={(sbx) => {
              setCloningSandbox(null);
              setEditingSandbox(sbx);
              setFormModalOpen(true);
            }}
            onCloneSandbox={(sbx) => {
              setEditingSandbox(null);
              setCloningSandbox(sbx);
              setFormModalOpen(true);
            }}
            onSleepSandbox={handleSleepSandbox}
            onWakeSandbox={handleWakeSandbox}
            onNewSandbox={() => {
              setEditingSandbox(null);
              setCloningSandbox(null);
              setFormModalOpen(true);
            }}
            onUrlUpdated={handleUrlUpdated}
            onRefreshSandboxes={() => loadSandboxes(false)}
          />
        ) : (
          <DataManager
            sandboxes={sandboxes}
            copy={copy}
            onOpenSandbox={handleQuickOpenSandbox}
            onInspectSandbox={setInspectingSandboxId}
            onEditSandbox={(sbx) => {
              setCloningSandbox(null);
              setEditingSandbox(sbx);
              setFormModalOpen(true);
            }}
            onCloneSandbox={(sbx) => {
              setEditingSandbox(null);
              setCloningSandbox(sbx);
              setFormModalOpen(true);
            }}
            onRequestDelete={setDeletingSandbox}
            onNewSandbox={() => {
              setEditingSandbox(null);
              setCloningSandbox(null);
              setFormModalOpen(true);
            }}
          />
        )}
      </main>

      <SandboxFormModal
        open={formModalOpen}
        editingSandbox={editingSandbox}
        cloningSandbox={cloningSandbox}
        existingNames={sandboxes.map((s) => s.name)}
        title={
          editingSandbox
            ? copy.editSandbox
            : cloningSandbox
              ? copy.cloneSandbox
              : copy.createSandbox
        }
        submitLabel={
          editingSandbox
            ? copy.saveChanges
            : cloningSandbox
              ? copy.cloneSandbox
              : copy.createSandbox
        }
        cancelLabel={copy.cancel}
        onClose={() => {
          setFormModalOpen(false);
          setEditingSandbox(null);
          setCloningSandbox(null);
        }}
        onSubmit={handleSaveSandbox}
      />

      <SandboxInspectorDrawer
        sandboxId={inspectingSandboxId}
        onClose={() => setInspectingSandboxId(null)}
        onMutated={() => loadSandboxes(false)}
      />

      <ConfirmDialog
        open={Boolean(deletingSandbox)}
        title={copy.deleteConfirmTitle}
        description={
          deletingSandbox
            ? `${deletingSandbox.name} (${deletingSandbox.id}): ${copy.deleteConfirmBody}`
            : copy.deleteConfirmBody
        }
        confirmLabel={copy.confirmDelete}
        cancelLabel={copy.cancel}
        busy={deletingBusy}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingSandbox(null)}
      />
    </div>
  );
}
