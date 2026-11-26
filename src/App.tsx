import {useCallback, useEffect, useState} from 'react';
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
  tauriDeleteSandbox,
  tauriHideAllEmbeddedWebviews,
  tauriSaveSandbox,
} from './modules/sandboxes/TauriBridge';
import type {
  CreateSandboxInput,
  ModuleId,
  SandboxSummary,
  WorkspaceLayoutMode,
} from './types/sandbox';

export default function App() {
  const [sandboxes, setSandboxes] = useState<SandboxSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('browser-workspace');
  const [layoutMode, setLayoutMode] = useState<WorkspaceLayoutMode>('single');
  const [openSandboxIds, setOpenSandboxIds] = useState<string[]>([]);
  const [activeSandboxId, setActiveSandboxId] = useState<string | null>(null);

  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingSandbox, setEditingSandbox] = useState<SandboxSummary | null>(null);
  const [inspectingSandboxId, setInspectingSandboxId] = useState<string | null>(null);
  const [deletingSandbox, setDeletingSandbox] = useState<SandboxSummary | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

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

  const loadSandboxes = useCallback(async (syncOpenState = false) => {
    try {
      const list = await fetchSandboxes();
      setSandboxes(list);
      if (syncOpenState) {
        const initiallyOpen = list.filter((s) => s.isOpenInWorkspace).map((s) => s.id);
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

  const handleToggleOpenSandbox = async (id: string, open: boolean) => {
    setOpenSandboxIds((prev) => {
      if (open) return prev.includes(id) ? prev : [...prev, id];
      return prev.filter((item) => item !== id);
    });
    if (open) {
      setActiveSandboxId(id);
    } else {
      await tauriCloseEmbeddedWebview(id);
      if (activeSandboxId === id) {
        const remaining = openSandboxIds.filter((item) => item !== id);
        setActiveSandboxId(remaining[0] || null);
      }
    }
    const updated = await updateSandboxApi(id, {isOpenInWorkspace: open});
    await tauriSaveSandbox(updated);
  };

  const handleQuickOpenSandbox = async (id: string) => {
    if (!openSandboxIds.includes(id)) {
      await handleToggleOpenSandbox(id, true);
    }
    setActiveSandboxId(id);
    setActiveModule('browser-workspace');
  };

  const handleSaveSandbox = async (input: CreateSandboxInput, editingId?: string) => {
    if (editingId) {
      const updated = await updateSandboxApi(editingId, input);
      await tauriSaveSandbox(updated);
      await loadSandboxes(false);
    } else {
      const created = await createSandboxApi(input);
      await tauriSaveSandbox(created);
      await loadSandboxes(false);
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
      await tauriDeleteSandbox(deletingSandbox.id);

      setOpenSandboxIds((prev) => prev.filter((id) => id !== deletingSandbox.id));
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
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-white text-slate-900">
      <BrowserTopChrome
        sandboxes={sandboxes}
        openSandboxIds={openSandboxIds}
        activeSandboxId={activeSandboxId}
        activeModule={activeModule}
        layoutMode={layoutMode}
        onSelectTab={setActiveSandboxId}
        onCloseTab={(id) => handleToggleOpenSandbox(id, false)}
        onNewSandbox={() => {
          setEditingSandbox(null);
          setFormModalOpen(true);
        }}
        onChangeLayout={setLayoutMode}
        onSwitchModule={setActiveModule}
      />

      <main className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {loading ? (
          <div className="flex-1 p-6 bg-slate-50">
            <div className="h-full rounded-xl bg-white border border-slate-200 animate-pulse" />
          </div>
        ) : activeModule === 'browser-workspace' ? (
          <BrowserWorkspace
            sandboxes={sandboxes}
            openSandboxIds={openSandboxIds}
            activeSandboxId={activeSandboxId}
            layoutMode={layoutMode}
            overlayActive={overlayActive}
            copy={copy}
            onSelectSandbox={setActiveSandboxId}
            onToggleOpenSandbox={handleToggleOpenSandbox}
            onInspect={setInspectingSandboxId}
            onNewSandbox={() => {
              setEditingSandbox(null);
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
                  setEditingSandbox(sbx);
                  setFormModalOpen(true);
                }}
                onRequestDelete={setDeletingSandbox}
                onNewSandbox={() => {
                  setEditingSandbox(null);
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
        title={editingSandbox ? copy.editSandbox : copy.createSandbox}
        submitLabel={editingSandbox ? copy.saveChanges : copy.createSandbox}
        cancelLabel={copy.cancel}
        onClose={() => {
          setFormModalOpen(false);
          setEditingSandbox(null);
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
