import {useCallback, useEffect, useRef, useState} from 'react';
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

  // Auto-Sleep background timer for unused open tabs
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

  const handleSelectTab = (id: string) => {
    setActiveSandboxId(id);
    handleWakeSandbox(id);
  };

  const handleToggleOpenSandbox = async (id: string, open: boolean) => {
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
  };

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

  return (
    <div className="flex flex-col h-full w-full max-w-full overflow-hidden bg-white text-slate-900">
      <BrowserTopChrome
        sandboxes={sandboxes}
        openSandboxIds={openSandboxIds}
        activeSandboxId={activeSandboxId}
        sleepingSandboxIds={sleepingSandboxIds}
        autoSleepMinutes={autoSleepMinutes}
        activeModule={activeModule}
        onSelectTab={handleSelectTab}
        onCloseTab={(id) => handleToggleOpenSandbox(id, false)}
        onSleepTab={handleSleepSandbox}
        onSleepInactiveTabs={handleSleepInactiveTabs}
        onChangeAutoSleep={handleChangeAutoSleep}
        onNewSandbox={() => {
          setEditingSandbox(null);
          setCloningSandbox(null);
          setFormModalOpen(true);
        }}
        onSwitchModule={setActiveModule}
      />

      <main className="flex-1 w-full min-w-0 min-h-0 flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 p-6 bg-slate-50">
            <div className="h-full rounded-xl bg-white border border-slate-200 animate-pulse" />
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
          <div className="flex-1 overflow-y-auto p-6 bg-slate-50">
            <div className="max-w-6xl mx-auto">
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
            </div>
          </div>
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
