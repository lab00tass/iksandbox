import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AppOverlays} from './components/AppOverlays';
import {BrowserTopChrome} from './components/browser/BrowserTopChrome';
import {COPY} from './config/i18n';
import {useAutoSleep} from './hooks/useAutoSleep';
import {useDesktopShortcuts} from './hooks/useDesktopShortcuts';
import {BrowserWorkspace} from './modules/browser/BrowserWorkspace';
import {DataManager, type DashboardTabId} from './modules/credentials/DataManager';
import {
  clearCacheApi,
  clearCookiesApi,
  createSandboxApi,
  deleteSandboxApi,
  fetchSandboxes,
  updateSandboxApi,
} from './modules/sandboxes/SandboxApi';
import {
  tauriAutoFillEmbeddedWebview,
  tauriCloseEmbeddedWebview,
  tauriHideAllEmbeddedWebviews,
  tauriSuspendEmbeddedWebview,
} from './modules/sandboxes/TauriBridge';
import {
  deleteGlobalAccountApi,
  fetchGlobalAccounts,
  saveGlobalAccountApi,
} from './modules/vault/GlobalVaultApi';
import type {
  CreateGlobalAccountInput,
  CreateSandboxInput,
  GlobalGoogleAccount,
  ModuleId,
  SandboxSummary,
} from './types/sandbox';

const AUTO_SLEEP_STORAGE_KEY = 'sandvault_auto_sleep_minutes';

function readInitialAutoSleepMinutes(): number {
  if (typeof window === 'undefined') return 5;
  const raw = window.localStorage.getItem(AUTO_SLEEP_STORAGE_KEY);
  const parsed = raw !== null ? Number(raw) : 5;
  return [0, 1, 5, 15].includes(parsed) ? parsed : 5;
}

export default function App() {
  const [sandboxes, setSandboxes] = useState<SandboxSummary[]>([]);
  const [globalAccounts, setGlobalAccounts] = useState<GlobalGoogleAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeModule, setActiveModule] = useState<ModuleId>('browser-workspace');
  const [dashboardTab, setDashboardTab] = useState<DashboardTabId>('sandboxes');
  const [openSandboxIds, setOpenSandboxIds] = useState<string[]>([]);
  const [activeSandboxId, setActiveSandboxId] = useState<string | null>(null);
  const [sleepingSandboxIds, setSleepingSandboxIds] = useState<string[]>([]);
  const [autoSleepMinutes, setAutoSleepMinutes] = useState<number>(readInitialAutoSleepMinutes);

  const [chromeMenuOpen, setChromeMenuOpen] = useState(false);
  const [viewportMenuOpen, setViewportMenuOpen] = useState(false);
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingSandbox, setEditingSandbox] = useState<SandboxSummary | null>(null);
  const [cloningSandbox, setCloningSandbox] = useState<SandboxSummary | null>(null);
  const [prefillSandboxGlobal, setPrefillSandboxGlobal] = useState<GlobalGoogleAccount | null>(null);
  const [inspectingSandboxId, setInspectingSandboxId] = useState<string | null>(null);
  const [deletingSandbox, setDeletingSandbox] = useState<SandboxSummary | null>(null);
  const [bulkDeleteIds, setBulkDeleteIds] = useState<string[] | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const [globalModalOpen, setGlobalModalOpen] = useState(false);
  const [editingGlobalAccount, setEditingGlobalAccount] = useState<GlobalGoogleAccount | null>(null);
  const [prefillGlobalSeed, setPrefillGlobalSeed] = useState<{
    email: string;
    password: string;
    label: string;
  }>({email: '', password: '', label: ''});
  const [deletingGlobalAccount, setDeletingGlobalAccount] = useState<GlobalGoogleAccount | null>(
    null
  );

  const lastViewedAtRef = useRef<Record<string, number>>({});
  const copy = COPY.en;

  const modalOrDrawerOpen =
    formModalOpen ||
    globalModalOpen ||
    Boolean(inspectingSandboxId) ||
    Boolean(deletingSandbox) ||
    Boolean(bulkDeleteIds) ||
    Boolean(deletingGlobalAccount);

  const overlayActive =
    activeModule !== 'browser-workspace' ||
    chromeMenuOpen ||
    viewportMenuOpen ||
    modalOrDrawerOpen;

  useEffect(() => {
    if (overlayActive) {
      tauriHideAllEmbeddedWebviews().catch(() => {});
    }
  }, [overlayActive]);

  const loadGlobalAccounts = useCallback(async () => {
    try {
      const list = await fetchGlobalAccounts();
      setGlobalAccounts(list);
    } catch {
      // ignore load failure
    }
  }, []);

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
    loadGlobalAccounts();
  }, [loadSandboxes, loadGlobalAccounts]);

  useEffect(() => {
    if (activeModule === 'data-manager') {
      loadSandboxes(false);
      loadGlobalAccounts();
    }
  }, [activeModule, loadSandboxes, loadGlobalAccounts]);

  useEffect(() => {
    if (activeSandboxId && !sleepingSandboxIds.includes(activeSandboxId)) {
      lastViewedAtRef.current[activeSandboxId] = Date.now();
    }
  }, [activeSandboxId, sleepingSandboxIds]);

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

  useAutoSleep({
    autoSleepMinutes,
    openSandboxIds,
    activeSandboxId,
    activeModule,
    sleepingSandboxIds,
    lastViewedAtMap: lastViewedAtRef.current,
    onSleepSandbox: handleSleepSandbox,
  });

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

  const openNewSandboxModal = useCallback(() => {
    setEditingSandbox(null);
    setCloningSandbox(null);
    setPrefillSandboxGlobal(null);
    setFormModalOpen(true);
  }, []);

  const openEditSandboxModal = useCallback((sbx: SandboxSummary) => {
    setCloningSandbox(null);
    setPrefillSandboxGlobal(null);
    setEditingSandbox(sbx);
    setFormModalOpen(true);
  }, []);

  const openCloneSandboxModal = useCallback((sbx: SandboxSummary) => {
    setEditingSandbox(null);
    setPrefillSandboxGlobal(null);
    setCloningSandbox(sbx);
    setFormModalOpen(true);
  }, []);

  useDesktopShortcuts({
    modalOrDrawerOpen,
    activeModule,
    activeSandboxId,
    openSandboxIds,
    onNewSandbox: openNewSandboxModal,
    onToggleDashboard: () =>
      setActiveModule((m) => (m === 'data-manager' ? 'browser-workspace' : 'data-manager')),
    onCloseTab: (id) => handleToggleOpenSandbox(id, false),
    onSelectTab: handleSelectTab,
    onSwitchToWorkspace: () => setActiveModule('browser-workspace'),
  });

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
      if (inspectingSandboxId === deletingSandbox.id) setInspectingSandboxId(null);
      setDeletingSandbox(null);
      await loadSandboxes(false);
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleConfirmBulkDelete = async () => {
    if (!bulkDeleteIds || bulkDeleteIds.length === 0) return;
    setDeletingBusy(true);
    try {
      await Promise.all(bulkDeleteIds.map((id) => deleteSandboxApi(id)));
      const deletedSet = new Set(bulkDeleteIds);
      setOpenSandboxIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      setSleepingSandboxIds((prev) => prev.filter((id) => !deletedSet.has(id)));
      if (activeSandboxId && deletedSet.has(activeSandboxId)) {
        const remaining = openSandboxIds.filter((id) => !deletedSet.has(id));
        setActiveSandboxId(remaining[0] || null);
      }
      if (inspectingSandboxId && deletedSet.has(inspectingSandboxId)) setInspectingSandboxId(null);
      setBulkDeleteIds(null);
      await loadSandboxes(false);
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleSaveGlobalAccount = async (input: CreateGlobalAccountInput) => {
    await saveGlobalAccountApi(input);
    await loadGlobalAccounts();
  };

  const handleConfirmDeleteGlobalAccount = async () => {
    if (!deletingGlobalAccount) return;
    setDeletingBusy(true);
    try {
      await deleteGlobalAccountApi(deletingGlobalAccount.id);
      setDeletingGlobalAccount(null);
      await loadGlobalAccounts();
    } finally {
      setDeletingBusy(false);
    }
  };

  const handleLaunchReLoginInSandbox = async (account: GlobalGoogleAccount, sandboxId: string) => {
    await updateSandboxApi(sandboxId, {globalAccountId: account.id});
    await loadSandboxes(false);
    await handleQuickOpenSandbox(sandboxId);
    window.setTimeout(() => {
      tauriAutoFillEmbeddedWebview(sandboxId, account.email, account.password).catch(() => {});
    }, 350);
  };

  const handleImportBackup = async (payload: {
    sandboxes: CreateSandboxInput[];
    globalAccounts: CreateGlobalAccountInput[];
  }) => {
    const existingEmails = new Set(globalAccounts.map((a) => a.email.toLowerCase()));
    let accountsAdded = 0;
    for (const acct of payload.globalAccounts) {
      if (!acct.email || existingEmails.has(acct.email.toLowerCase())) continue;
      await saveGlobalAccountApi(acct);
      existingEmails.add(acct.email.toLowerCase());
      accountsAdded += 1;
    }

    const existingNames = new Set(sandboxes.map((s) => s.name.toLowerCase()));
    let sandboxesAdded = 0;
    for (const sbx of payload.sandboxes) {
      if (!sbx.name || existingNames.has(sbx.name.toLowerCase())) continue;
      await createSandboxApi(sbx);
      existingNames.add(sbx.name.toLowerCase());
      sandboxesAdded += 1;
    }

    await Promise.all([loadSandboxes(false), loadGlobalAccounts()]);
    return {sandboxesAdded, accountsAdded};
  };

  const handleUrlUpdated = useCallback((id: string, newUrl: string) => {
    setSandboxes((prev) =>
      prev.map((sbx) => (sbx.id === id ? {...sbx, currentUrl: newUrl} : sbx))
    );
  }, []);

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
        onEditTab={openEditSandboxModal}
        onCloneTab={openCloneSandboxModal}
        onSleepInactiveTabs={handleSleepInactiveTabs}
        onChangeAutoSleep={handleChangeAutoSleep}
        onNewSandbox={openNewSandboxModal}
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
            globalAccounts={globalAccounts}
            openSandboxIds={openSandboxIds}
            activeSandboxId={activeSandboxId}
            sleepingSandboxIds={sleepingSandboxIds}
            overlayActive={overlayActive}
            copy={copy}
            onSelectSandbox={handleSelectTab}
            onToggleOpenSandbox={handleToggleOpenSandbox}
            onInspect={setInspectingSandboxId}
            onEditSandbox={openEditSandboxModal}
            onCloneSandbox={openCloneSandboxModal}
            onSleepSandbox={handleSleepSandbox}
            onWakeSandbox={handleWakeSandbox}
            onNewSandbox={openNewSandboxModal}
            onUrlUpdated={handleUrlUpdated}
            onRefreshSandboxes={() => loadSandboxes(false)}
            onSaveToGlobalVault={(email, password, label) => {
              setEditingGlobalAccount(null);
              setPrefillGlobalSeed({email, password, label});
              setGlobalModalOpen(true);
            }}
            onOpenGlobalVault={() => {
              setDashboardTab('google-vault');
              setActiveModule('data-manager');
            }}
            onMenuOpenChange={setViewportMenuOpen}
          />
        ) : (
          <DataManager
            activeTab={dashboardTab}
            onChangeTab={setDashboardTab}
            sandboxes={sandboxes}
            globalAccounts={globalAccounts}
            openSandboxIds={openSandboxIds}
            sleepingSandboxIds={sleepingSandboxIds}
            autoSleepMinutes={autoSleepMinutes}
            copy={copy}
            onOpenSandbox={handleQuickOpenSandbox}
            onSleepSandbox={handleSleepSandbox}
            onWakeSandbox={handleWakeSandbox}
            onInspectSandbox={setInspectingSandboxId}
            onEditSandbox={openEditSandboxModal}
            onCloneSandbox={openCloneSandboxModal}
            onRequestDelete={setDeletingSandbox}
            onNewSandbox={openNewSandboxModal}
            onBulkOpen={async (ids) => {
              await Promise.all(ids.map((id) => handleToggleOpenSandbox(id, true)));
              setActiveSandboxId(ids[0] || activeSandboxId);
              setActiveModule('browser-workspace');
            }}
            onBulkSleep={async (ids) => {
              await Promise.all(ids.map((id) => handleSleepSandbox(id)));
            }}
            onBulkWake={(ids) => ids.forEach((id) => handleWakeSandbox(id))}
            onBulkClearCookies={async (ids) => {
              await Promise.all(ids.map((id) => clearCookiesApi(id)));
              await loadSandboxes(false);
            }}
            onBulkClearCache={async (ids) => {
              await Promise.all(ids.map((id) => clearCacheApi(id)));
              await loadSandboxes(false);
            }}
            onBulkDelete={async (ids) => setBulkDeleteIds(ids)}
            onAddGlobalAccount={() => {
              setEditingGlobalAccount(null);
              setPrefillGlobalSeed({email: '', password: '', label: ''});
              setGlobalModalOpen(true);
            }}
            onEditGlobalAccount={(acct) => {
              setEditingGlobalAccount(acct);
              setPrefillGlobalSeed({email: '', password: '', label: ''});
              setGlobalModalOpen(true);
            }}
            onDeleteGlobalAccount={setDeletingGlobalAccount}
            onLaunchReLoginInSandbox={handleLaunchReLoginInSandbox}
            onCreateSandboxWithAccount={(acct) => {
              setEditingSandbox(null);
              setCloningSandbox(null);
              setPrefillSandboxGlobal(acct);
              setFormModalOpen(true);
            }}
            onChangeAutoSleep={handleChangeAutoSleep}
            onSleepInactiveTabs={handleSleepInactiveTabs}
            onWakeAllTabs={() => {
              setSleepingSandboxIds([]);
              openSandboxIds.forEach((id) => {
                lastViewedAtRef.current[id] = Date.now();
              });
            }}
            onClearAllCaches={async () => {
              await Promise.all(sandboxes.map((s) => clearCacheApi(s.id)));
              await loadSandboxes(false);
            }}
            onRefreshStats={() => loadSandboxes(false)}
            onImportBackup={handleImportBackup}
          />
        )}
      </main>

      <AppOverlays
        copy={copy}
        sandboxes={sandboxes}
        globalAccounts={globalAccounts}
        formModalOpen={formModalOpen}
        editingSandbox={editingSandbox}
        cloningSandbox={cloningSandbox}
        prefillSandboxGlobal={prefillSandboxGlobal}
        onCloseFormModal={() => {
          setFormModalOpen(false);
          setEditingSandbox(null);
          setCloningSandbox(null);
          setPrefillSandboxGlobal(null);
        }}
        onSubmitSandbox={handleSaveSandbox}
        globalModalOpen={globalModalOpen}
        editingGlobalAccount={editingGlobalAccount}
        prefillGlobalSeed={prefillGlobalSeed}
        onCloseGlobalModal={() => {
          setGlobalModalOpen(false);
          setEditingGlobalAccount(null);
        }}
        onSubmitGlobalAccount={handleSaveGlobalAccount}
        inspectingSandboxId={inspectingSandboxId}
        onCloseInspector={() => setInspectingSandboxId(null)}
        onMutatedInspector={() => loadSandboxes(false)}
        deletingSandbox={deletingSandbox}
        bulkDeleteIds={bulkDeleteIds}
        deletingGlobalAccount={deletingGlobalAccount}
        deletingBusy={deletingBusy}
        onConfirmDeleteSandbox={handleConfirmDelete}
        onCancelDeleteSandbox={() => setDeletingSandbox(null)}
        onConfirmBulkDelete={handleConfirmBulkDelete}
        onCancelBulkDelete={() => setBulkDeleteIds(null)}
        onConfirmDeleteGlobal={handleConfirmDeleteGlobalAccount}
        onCancelDeleteGlobal={() => setDeletingGlobalAccount(null)}
      />
    </div>
  );
}
