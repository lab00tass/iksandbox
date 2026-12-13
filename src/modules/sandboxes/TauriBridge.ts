import type {GlobalGoogleAccount, SandboxDetail, SandboxProfile} from '../../types/sandbox';

export interface TauriDiskStats {
  sandboxId: string;
  dataDirectory: string;
  diskBytes: number;
  fileCount: number;
  cookieCount: number;
  storageCount: number;
  cacheCount: number;
  cacheBytes: number;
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

export async function tauriInspectSandboxData(sandboxId: string): Promise<SandboxDetail | null> {
  const tauri = getTauriInternals();
  if (!tauri) return null;
  return tauri.invoke<SandboxDetail>('inspect_sandbox_data', {sandboxId});
}

export async function tauriDeleteSandboxCookie(
  sandboxId: string,
  cookieId: string
): Promise<boolean> {
  const tauri = getTauriInternals();
  if (!tauri) return false;
  return tauri.invoke<boolean>('delete_sandbox_cookie', {sandboxId, cookieId});
}

export async function tauriClearSandboxCookies(sandboxId: string): Promise<number> {
  const tauri = getTauriInternals();
  if (!tauri) return 0;
  return tauri.invoke<number>('clear_sandbox_cookies', {sandboxId});
}

export async function tauriClearSandboxStorageOnly(sandboxId: string): Promise<boolean> {
  const tauri = getTauriInternals();
  if (!tauri) return false;
  return tauri.invoke<boolean>('clear_sandbox_storage_only', {sandboxId});
}

export async function tauriClearSandboxCacheOnly(sandboxId: string): Promise<boolean> {
  const tauri = getTauriInternals();
  if (!tauri) return false;
  return tauri.invoke<boolean>('clear_sandbox_cache_only', {sandboxId});
}

export async function tauriClearSandboxAllData(sandboxId: string): Promise<boolean> {
  const tauri = getTauriInternals();
  if (!tauri) return false;
  return tauri.invoke<boolean>('clear_sandbox_all_data', {sandboxId});
}

export async function tauriSyncEmbeddedWebview(params: {
  sandboxId: string;
  url: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visible: boolean;
}): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('sync_embedded_webview', params);
}

export async function tauriHideAllEmbeddedWebviews(): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('hide_all_embedded_webviews');
}

export async function tauriCloseEmbeddedWebview(sandboxId: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('close_embedded_webview', {sandboxId});
}

export async function tauriSuspendEmbeddedWebview(sandboxId: string): Promise<string | null> {
  const tauri = getTauriInternals();
  if (!tauri) return null;
  return tauri.invoke<string | null>('suspend_embedded_webview', {sandboxId});
}

export async function tauriListAwakeWebviews(): Promise<string[]> {
  const tauri = getTauriInternals();
  if (!tauri) return [];
  return tauri.invoke<string[]>('list_awake_webviews');
}

export async function tauriNavigateEmbeddedWebview(sandboxId: string, url: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('navigate_embedded_webview', {sandboxId, url});
}

export async function tauriReloadEmbeddedWebview(sandboxId: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('reload_embedded_webview', {sandboxId});
}

export async function tauriGoBackEmbeddedWebview(sandboxId: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('go_back_embedded_webview', {sandboxId});
}

export async function tauriGoForwardEmbeddedWebview(sandboxId: string): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('go_forward_embedded_webview', {sandboxId});
}

export async function tauriAutoFillEmbeddedWebview(
  sandboxId: string,
  username: string,
  password: string
): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('autofill_embedded_webview', {sandboxId, username, password});
}

export async function tauriWindowStartDrag(): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('window_start_drag');
}

export async function tauriWindowMinimize(): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('window_minimize');
}

export async function tauriWindowToggleMaximize(): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('window_toggle_maximize');
}

export async function tauriWindowClose(): Promise<void> {
  const tauri = getTauriInternals();
  if (!tauri) return;
  await tauri.invoke('window_close');
}

export async function tauriListGlobalAccounts(): Promise<GlobalGoogleAccount[]> {
  const tauri = getTauriInternals();
  if (!tauri) return [];
  return tauri.invoke<GlobalGoogleAccount[]>('list_global_accounts');
}

export async function tauriSaveGlobalAccount(
  account: GlobalGoogleAccount
): Promise<GlobalGoogleAccount | null> {
  const tauri = getTauriInternals();
  if (!tauri) return null;
  return tauri.invoke<GlobalGoogleAccount>('save_global_account', {account});
}

export async function tauriDeleteGlobalAccount(accountId: string): Promise<boolean> {
  const tauri = getTauriInternals();
  if (!tauri) return false;
  return tauri.invoke<boolean>('delete_global_account', {accountId});
}
