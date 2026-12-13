import type {Translations} from '../config/i18n';
import {SandboxInspectorDrawer} from '../modules/credentials/SandboxInspectorDrawer';
import {SandboxFormModal} from '../modules/sandboxes/SandboxFormModal';
import {GlobalAccountModal} from '../modules/vault/GlobalAccountModal';
import type {
  CreateGlobalAccountInput,
  CreateSandboxInput,
  GlobalGoogleAccount,
  SandboxSummary,
} from '../types/sandbox';
import {ConfirmDialog} from './ui/ConfirmDialog';

export interface AppOverlaysProps {
  copy: Translations;
  sandboxes: SandboxSummary[];
  globalAccounts: GlobalGoogleAccount[];
  formModalOpen: boolean;
  editingSandbox: SandboxSummary | null;
  cloningSandbox: SandboxSummary | null;
  prefillSandboxGlobal: GlobalGoogleAccount | null;
  onCloseFormModal: () => void;
  onSubmitSandbox: (input: CreateSandboxInput, editingId?: string) => Promise<void>;
  globalModalOpen: boolean;
  editingGlobalAccount: GlobalGoogleAccount | null;
  prefillGlobalSeed: {email: string; password: string; label: string};
  onCloseGlobalModal: () => void;
  onSubmitGlobalAccount: (input: CreateGlobalAccountInput) => Promise<void>;
  inspectingSandboxId: string | null;
  onCloseInspector: () => void;
  onMutatedInspector: () => void;
  deletingSandbox: SandboxSummary | null;
  bulkDeleteIds: string[] | null;
  deletingGlobalAccount: GlobalGoogleAccount | null;
  deletingBusy: boolean;
  onConfirmDeleteSandbox: () => void;
  onCancelDeleteSandbox: () => void;
  onConfirmBulkDelete: () => void;
  onCancelBulkDelete: () => void;
  onConfirmDeleteGlobal: () => void;
  onCancelDeleteGlobal: () => void;
}

export function AppOverlays({
  copy,
  sandboxes,
  globalAccounts,
  formModalOpen,
  editingSandbox,
  cloningSandbox,
  prefillSandboxGlobal,
  onCloseFormModal,
  onSubmitSandbox,
  globalModalOpen,
  editingGlobalAccount,
  prefillGlobalSeed,
  onCloseGlobalModal,
  onSubmitGlobalAccount,
  inspectingSandboxId,
  onCloseInspector,
  onMutatedInspector,
  deletingSandbox,
  bulkDeleteIds,
  deletingGlobalAccount,
  deletingBusy,
  onConfirmDeleteSandbox,
  onCancelDeleteSandbox,
  onConfirmBulkDelete,
  onCancelBulkDelete,
  onConfirmDeleteGlobal,
  onCancelDeleteGlobal,
}: AppOverlaysProps) {
  return (
    <>
      <SandboxFormModal
        open={formModalOpen}
        editingSandbox={editingSandbox}
        cloningSandbox={cloningSandbox}
        prefillGlobalAccount={prefillSandboxGlobal}
        globalAccounts={globalAccounts}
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
        onClose={onCloseFormModal}
        onSubmit={onSubmitSandbox}
      />

      <GlobalAccountModal
        open={globalModalOpen}
        editingAccount={editingGlobalAccount}
        prefillEmail={prefillGlobalSeed.email}
        prefillPassword={prefillGlobalSeed.password}
        prefillLabel={prefillGlobalSeed.label}
        onClose={onCloseGlobalModal}
        onSubmit={onSubmitGlobalAccount}
      />

      <SandboxInspectorDrawer
        sandboxId={inspectingSandboxId}
        onClose={onCloseInspector}
        onMutated={onMutatedInspector}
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
        onConfirm={onConfirmDeleteSandbox}
        onCancel={onCancelDeleteSandbox}
      />

      <ConfirmDialog
        open={Boolean(bulkDeleteIds && bulkDeleteIds.length > 0)}
        title={`Permanently Remove ${bulkDeleteIds?.length ?? 0} Sandboxes?`}
        description="This will permanently erase the selected sandboxes along with their isolated cookies, storage, and cached files."
        confirmLabel="Remove Selected"
        cancelLabel={copy.cancel}
        busy={deletingBusy}
        onConfirm={onConfirmBulkDelete}
        onCancel={onCancelBulkDelete}
      />

      <ConfirmDialog
        open={Boolean(deletingGlobalAccount)}
        title="Remove Global Google Account?"
        description={
          deletingGlobalAccount
            ? `Remove "${deletingGlobalAccount.email}" and its passkey/2FA notes from the Global Vault? Existing sandbox cookies remain unaffected.`
            : ''
        }
        confirmLabel="Remove Account"
        cancelLabel={copy.cancel}
        busy={deletingBusy}
        onConfirm={onConfirmDeleteGlobal}
        onCancel={onCancelDeleteGlobal}
      />
    </>
  );
}
