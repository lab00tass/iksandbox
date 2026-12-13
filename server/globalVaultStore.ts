import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {GlobalGoogleAccount, PasskeyMethod} from './types.ts';

const DATA_ROOT = path.resolve(process.cwd(), '.sandboxes');
const VAULT_FILE = path.join(DATA_ROOT, 'global_accounts.json');

const ALLOWED_PASSKEY_METHODS = new Set<PasskeyMethod>([
  'passkey-windows-hello',
  'hardware-key',
  'totp-app',
  'google-prompt',
  'password-only',
]);

function ensureRoot(): void {
  if (!fs.existsSync(DATA_ROOT)) {
    fs.mkdirSync(DATA_ROOT, {recursive: true});
  }
}

export class GlobalVaultStore {
  constructor() {
    ensureRoot();
  }

  listAccounts(): GlobalGoogleAccount[] {
    try {
      if (!fs.existsSync(VAULT_FILE)) return [];
      const raw = fs.readFileSync(VAULT_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as GlobalGoogleAccount[]) : [];
    } catch {
      return [];
    }
  }

  private writeAccounts(items: GlobalGoogleAccount[]): void {
    ensureRoot();
    fs.writeFileSync(VAULT_FILE, JSON.stringify(items, null, 2), 'utf8');
  }

  saveAccount(input: Partial<GlobalGoogleAccount>): GlobalGoogleAccount {
    const email = String(input.email || '').trim();
    if (!email) {
      throw new Error('Google email or username is required.');
    }

    const existing = this.listAccounts();
    const rawId = typeof input.id === 'string' ? input.id.replace(/[^a-zA-Z0-9_-]/g, '') : '';
    const id = rawId || `gacct_${crypto.randomBytes(5).toString('hex')}`;
    const prev = existing.find((item) => item.id === id);
    const now = Date.now();

    const method =
      input.passkeyMethod && ALLOWED_PASSKEY_METHODS.has(input.passkeyMethod)
        ? input.passkeyMethod
        : 'passkey-windows-hello';

    const record: GlobalGoogleAccount = {
      id,
      label: String(input.label || '').trim() || email,
      email,
      password: typeof input.password === 'string' ? input.password : prev?.password || '',
      passkeyMethod: method,
      passkeyHint: String(input.passkeyHint || '').trim(),
      totpSecret: String(input.totpSecret || '')
        .replace(/\s+/g, '')
        .toUpperCase(),
      recoveryCodes: String(input.recoveryCodes || '').trim(),
      notes: String(input.notes || '').trim(),
      createdAt: prev?.createdAt || input.createdAt || now,
      updatedAt: now,
    };

    const next = prev
      ? existing.map((item) => (item.id === id ? record : item))
      : [record, ...existing];
    this.writeAccounts(next);
    return record;
  }

  deleteAccount(id: string): boolean {
    const cleanId = id.replace(/[^a-zA-Z0-9_-]/g, '');
    const existing = this.listAccounts();
    const next = existing.filter((item) => item.id !== cleanId);
    if (next.length === existing.length) return false;
    this.writeAccounts(next);
    return true;
  }
}
