import type {SandboxProfile} from '../../types/sandbox';

export interface TauriDiskStats {
  sandboxId: string;
  dataDirectory: string;
  diskBytes: number;
  fileCount: number;
}

interface TauriInternals {
  invoke: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
}

function getTauriInternals(): TauriInternals | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {__TAURI_INTERNALS__?: TauriInternals};
  return win.__TAURI_INTERNALS__ && typeof win.__TAURI_INTERNALS__.invoke === 'function'
    ? win.__TAURI_INTERNALS__
    : null;
}

export function isTauriRuntime(): boolean {
  return getTauriInternals() !== null;
}

export async function tauriListSandboxes(): Promise<SandboxProfile[]> {
  const tauri = getTauriInternals();
  if (!tauri) return [];
  return tauri.invoke<SandboxProfile[]>('list_sandboxes');
}

export async function tauriGetStorageStats(sandboxId: string): Promise<TauriDiskStats | null> {
  const tauri = getTauriInternals();
  if (!tauri) return null;
  try {
    return await tauri.invoke<TauriDiskStats>('get_storage_stats', {sandboxId});
  } catch {
    return null;
  }
}

export async function tauriSaveSandbox(profile: SandboxProfile): Promise<SandboxProfile | null> {
  const tauri = getTauriInternals();
  if (!tauri) return null;
  return tauri.invoke<SandboxProfile>('save_sandbox', {profile});
}

export async function tauriDeleteSandbox(sandboxId: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('delete_sandbox_permanently', {sandboxId});
}

export async function tauriOpenIsolatedWindow(
  sandboxId: string,
  overrideUrl?: string
): Promise<boolean> {
  const tauri = getTauriInternals();
  if (!tauri) return false;
  await tauri.invoke('open_isolated_window', {sandboxId, overrideUrl});
  return true;
}

export async function tauriNavigateWindow(sandboxId: string, url: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('navigate_isolated_window', {sandboxId, url});
}

export async function tauriReloadWindow(sandboxId: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('reload_isolated_window', {sandboxId});
}

export async function tauriAutoFillWindow(
  sandboxId: string,
  username: string,
  password: string
): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('autofill_isolated_window', {sandboxId, username, password});
}

export async function tauriCloseIsolatedWindow(sandboxId: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('close_isolated_window', {sandboxId});
}
