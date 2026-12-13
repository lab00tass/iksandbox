import type {CreateGlobalAccountInput, GlobalGoogleAccount, PasskeyMethod} from '../../types/sandbox';
import {
  isTauriRuntime,
  tauriDeleteGlobalAccount,
  tauriListGlobalAccounts,
  tauriSaveGlobalAccount,
} from '../sandboxes/TauriBridge';

export const PASSKEY_METHOD_LABELS: Record<PasskeyMethod, string> = {
  'passkey-windows-hello': 'Passkey (Windows Hello / Device PIN)',
  'hardware-key': 'Hardware Security Key (FIDO2 USB / NFC)',
  'totp-app': '2FA Authenticator (TOTP)',
  'google-prompt': 'Google Prompt (Phone Tap)',
  'password-only': 'Password Only',
};

export async function fetchGlobalAccounts(): Promise<GlobalGoogleAccount[]> {
  if (isTauriRuntime()) {
    return tauriListGlobalAccounts();
  }
  const res = await fetch('/api/global-vault');
  if (!res.ok) throw new Error('Failed to load global Google vault');
  const data = (await res.json()) as {accounts: GlobalGoogleAccount[]};
  return data.accounts;
}

export async function saveGlobalAccountApi(
  input: CreateGlobalAccountInput
): Promise<GlobalGoogleAccount> {
  if (isTauriRuntime()) {
    const now = Date.now();
    const record: GlobalGoogleAccount = {
      id: input.id || `gacct_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      label: input.label.trim() || input.email.trim(),
      email: input.email.trim(),
      password: input.password,
      passkeyMethod: input.passkeyMethod,
      passkeyHint: input.passkeyHint.trim(),
      totpSecret: input.totpSecret.replace(/\s+/g, '').toUpperCase(),
      recoveryCodes: input.recoveryCodes.trim(),
      notes: input.notes.trim(),
      createdAt: now,
      updatedAt: now,
    };
    const saved = await tauriSaveGlobalAccount(record);
    return saved || record;
  }

  const res = await fetch('/api/global-vault', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {error?: string};
    throw new Error(err.error || 'Failed to save global Google account');
  }
  const data = (await res.json()) as {account: GlobalGoogleAccount};
  return data.account;
}

export async function deleteGlobalAccountApi(accountId: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriDeleteGlobalAccount(accountId);
    return;
  }
  const res = await fetch(`/api/global-vault/${encodeURIComponent(accountId)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete global Google account');
}
