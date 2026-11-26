import type {
  CreateSandboxInput,
  SandboxDetail,
  SandboxProfile,
  SandboxSummary,
} from '../../types/sandbox';
import {
  isTauriRuntime,
  tauriDeleteSandbox,
  tauriGetStorageStats,
  tauriListSandboxes,
  tauriSaveSandbox,
} from './TauriBridge';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export async function fetchSandboxes(): Promise<SandboxSummary[]> {
  if (isTauriRuntime()) {
    const profiles = await tauriListSandboxes();
    const summaries = await Promise.all(
      profiles.map(async (p) => {
        const stats = await tauriGetStorageStats(p.id);
        return {
          ...p,
          cookieCount: stats ? stats.fileCount : 0,
          localStorageCount: 0,
          sessionStorageCount: 0,
          cacheCount: stats ? stats.fileCount : 0,
          cacheSizeBytes: stats ? stats.diskBytes : 0,
        };
      })
    );
    return summaries;
  }

  const res = await fetch('/api/sandboxes');
  if (!res.ok) throw new Error('Failed to load sandboxes');
  const data = (await res.json()) as {sandboxes: SandboxSummary[]};
  return data.sandboxes;
}

export async function createSandboxApi(input: CreateSandboxInput): Promise<SandboxSummary> {
  if (isTauriRuntime()) {
    const now = Date.now();
    const id = `sbx_${now.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const normalizedUrl = /^https?:\/\//i.test(input.targetUrl.trim())
      ? input.targetUrl.trim()
      : `https://${input.targetUrl.trim()}`;
    const profile: SandboxProfile = {
      id,
      name: input.name.trim() || 'New Sandbox',
      targetUrl: normalizedUrl,
      currentUrl: normalizedUrl,
      username: input.username.trim(),
      password: input.password,
      notes: input.notes.trim(),
      userAgent: input.userAgent?.trim() || DEFAULT_UA,
      accentColor: input.accentColor || '#2563EB',
      group: input.group.trim() || 'General',
      createdAt: now,
      lastActiveAt: now,
      isOpenInWorkspace: true,
    };
    const saved = (await tauriSaveSandbox(profile)) || profile;
    return {
      ...saved,
      cookieCount: 0,
      localStorageCount: 0,
      sessionStorageCount: 0,
      cacheCount: 0,
      cacheSizeBytes: 0,
    };
  }

  const res = await fetch('/api/sandboxes', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {error?: string};
    throw new Error(err.error || 'Failed to create sandbox');
  }
  const data = (await res.json()) as {sandbox: SandboxSummary};
  return data.sandbox;
}

export async function updateSandboxApi(
  id: string,
  patch: Partial<SandboxProfile>
): Promise<SandboxProfile> {
  if (isTauriRuntime()) {
    const all = await tauriListSandboxes();
    const existing = all.find((s) => s.id === id);
    if (!existing) throw new Error('Sandbox not found');
    const updated: SandboxProfile = {
      ...existing,
      ...patch,
      lastActiveAt: Date.now(),
    };
    return (await tauriSaveSandbox(updated)) || updated;
  }

  const res = await fetch(`/api/sandboxes/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error('Failed to update sandbox');
  const data = (await res.json()) as {profile: SandboxProfile};
  return data.profile;
}

export async function deleteSandboxApi(id: string): Promise<void> {
  if (isTauriRuntime()) {
    await tauriDeleteSandbox(id);
    return;
  }

  const res = await fetch(`/api/sandboxes/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Failed to delete sandbox');
}

export async function fetchSandboxDetail(id: string): Promise<SandboxDetail> {
  if (isTauriRuntime()) {
    const all = await tauriListSandboxes();
    const profile = all.find((s) => s.id === id);
    if (!profile) throw new Error('Sandbox not found');
    const stats = await tauriGetStorageStats(id);
    return {
      profile,
      cookies: [],
      storage: [],
      cache: stats
        ? [
            {
              id: stats.sandboxId,
              url: stats.dataDirectory,
              method: 'DISK',
              status: 200,
              contentType: 'WebView2 Partition Directory',
              sizeBytes: stats.diskBytes,
              cachedAt: profile.lastActiveAt,
            },
          ]
        : [],
    };
  }

  const res = await fetch(`/api/sandboxes/${encodeURIComponent(id)}`);
  if (!res.ok) throw new Error('Failed to load sandbox details');
  return (await res.json()) as SandboxDetail;
}

export async function deleteCookieApi(sandboxId: string, cookieId: string): Promise<void> {
  if (isTauriRuntime()) return;
  await fetch(`/api/sandboxes/${encodeURIComponent(sandboxId)}/cookies/${encodeURIComponent(cookieId)}`, {
    method: 'DELETE',
  });
}

export async function clearCookiesApi(sandboxId: string): Promise<void> {
  if (isTauriRuntime()) return;
  await fetch(`/api/sandboxes/${encodeURIComponent(sandboxId)}/cookies`, {method: 'DELETE'});
}

export async function clearStorageApi(sandboxId: string): Promise<void> {
  if (isTauriRuntime()) return;
  await fetch(`/api/sandboxes/${encodeURIComponent(sandboxId)}/storage`, {method: 'DELETE'});
}

export async function clearCacheApi(sandboxId: string): Promise<void> {
  if (isTauriRuntime()) return;
  await fetch(`/api/sandboxes/${encodeURIComponent(sandboxId)}/cache`, {method: 'DELETE'});
}

export function buildProxyUrl(sandboxId: string, targetUrl: string): string {
  return `/proxy/${encodeURIComponent(sandboxId)}?url=${encodeURIComponent(targetUrl)}`;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, idx);
  return `${value.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`;
}

export function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(timestamp).toLocaleDateString();
}
