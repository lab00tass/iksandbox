import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {upsertCookies} from './cookieJar.ts';
import type {
  CacheEntry,
  CookieEntry,
  CreateSandboxInput,
  SandboxDetail,
  SandboxProfile,
  SandboxSummary,
  StorageEntry,
  UpdateSandboxInput,
} from './types.ts';

const DATA_ROOT = path.resolve(process.cwd(), '.sandboxes');
const INIT_FLAG = path.join(DATA_ROOT, '.initialized');

const DEFAULT_USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

const ACCENT_PALETTE = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#DC2626', '#0891B2'];

function ensureDir(dir: string): void {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {recursive: true});
  }
}

function readJson<T>(filePath: string, fallback: T): T {
  try {
    if (!fs.existsSync(filePath)) return fallback;
    const raw = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson(filePath: string, data: unknown): void {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function sandboxDir(id: string): string {
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(DATA_ROOT, safeId);
}

export function normalizeUrlInput(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return 'http://127.0.0.1:3000/demo-portal';
  if (trimmed.startsWith('/')) {
    return `http://127.0.0.1:3000${trimmed}`;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function normalizeProxyInput(rawProxy?: string): string {
  const trimmed = (rawProxy || '').trim();
  if (!trimmed) return '';
  if (/^socks5h:\/\//i.test(trimmed)) {
    return `socks5://${trimmed.slice(10)}`;
  }
  if (/^(https?|socks5):\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `http://${trimmed}`;
}

export class SandboxStore {
  constructor() {
    ensureDir(DATA_ROOT);
    this.seedInitialSandboxesIfNeeded();
  }

  private seedInitialSandboxesIfNeeded(): void {
    if (fs.existsSync(INIT_FLAG)) return;
    const existing = this.listSandboxIds();
    if (existing.length === 0) {
      const now = Date.now();
      const first: SandboxProfile = {
        id: 'sbx_alpha_01',
        name: 'Workspace Alpha (Alice)',
        targetUrl: 'http://127.0.0.1:3000/demo-portal',
        currentUrl: 'http://127.0.0.1:3000/demo-portal',
        username: 'alice@acme.io',
        password: 'alpha-pass-2026',
        notes: 'Primary admin credential sandbox for Demo Portal',
        userAgent: DEFAULT_USER_AGENT,
        proxyUrl: '',
        accentColor: '#2563EB',
        group: 'Production',
        createdAt: now - 3600_000,
        lastActiveAt: now - 120_000,
        isOpenInWorkspace: true,
      };
      const second: SandboxProfile = {
        id: 'sbx_beta_02',
        name: 'Workspace Beta (Bob)',
        targetUrl: 'http://127.0.0.1:3000/demo-portal',
        currentUrl: 'http://127.0.0.1:3000/demo-portal',
        username: 'bob@acme.io',
        password: 'beta-pass-2026',
        notes: 'Secondary reviewer credential sandbox for the exact same site',
        userAgent: DEFAULT_USER_AGENT,
        proxyUrl: '',
        accentColor: '#059669',
        group: 'Staging',
        createdAt: now - 1800_000,
        lastActiveAt: now - 60_000,
        isOpenInWorkspace: true,
      };
      this.saveProfile(first);
      this.saveCookies(first.id, []);
      this.saveStorage(first.id, []);
      this.saveCache(first.id, []);

      this.saveProfile(second);
      this.saveCookies(second.id, []);
      this.saveStorage(second.id, []);
      this.saveCache(second.id, []);
    }
    fs.writeFileSync(INIT_FLAG, new Date().toISOString(), 'utf8');
  }

  private listSandboxIds(): string[] {
    ensureDir(DATA_ROOT);
    const entries = fs.readdirSync(DATA_ROOT, {withFileTypes: true});
    return entries
      .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
      .map((e) => e.name);
  }

  private saveProfile(profile: SandboxProfile): void {
    writeJson(path.join(sandboxDir(profile.id), 'profile.json'), profile);
  }

  getProfile(id: string): SandboxProfile | null {
    const file = path.join(sandboxDir(id), 'profile.json');
    if (!fs.existsSync(file)) return null;
    return readJson<SandboxProfile | null>(file, null);
  }

  listSandboxes(): SandboxSummary[] {
    const ids = this.listSandboxIds();
    const summaries: SandboxSummary[] = [];

    for (const id of ids) {
      const profile = this.getProfile(id);
      if (!profile) continue;
      const cookies = this.getCookies(id);
      const storage = this.getStorage(id);
      const cache = this.getCache(id);
      const localStorageCount = storage.filter((s) => s.scope === 'local').length;
      const sessionStorageCount = storage.filter((s) => s.scope === 'session').length;
      const cacheSizeBytes = cache.reduce((sum, item) => sum + item.sizeBytes, 0);

      summaries.push({
        ...profile,
        cookieCount: cookies.length,
        localStorageCount,
        sessionStorageCount,
        cacheCount: cache.length,
        cacheSizeBytes,
      });
    }

    return summaries.sort((a, b) => a.createdAt - b.createdAt);
  }

  createSandbox(input: CreateSandboxInput): SandboxSummary {
    const id = `sbx_${crypto.randomBytes(5).toString('hex')}`;
    const now = Date.now();
    const normalizedUrl = normalizeUrlInput(input.targetUrl);
    const existingCount = this.listSandboxIds().length;
    const profile: SandboxProfile = {
      id,
      name: input.name.trim() || `Sandbox ${existingCount + 1}`,
      targetUrl: normalizedUrl,
      currentUrl: normalizedUrl,
      username: (input.username || '').trim(),
      password: input.password || '',
      notes: (input.notes || '').trim(),
      userAgent: (input.userAgent || '').trim() || DEFAULT_USER_AGENT,
      proxyUrl: normalizeProxyInput(input.proxyUrl),
      globalAccountId: (input.globalAccountId || '').trim(),
      accentColor: input.accentColor || ACCENT_PALETTE[existingCount % ACCENT_PALETTE.length],
      group: (input.group || 'General').trim() || 'General',
      createdAt: now,
      lastActiveAt: now,
      isOpenInWorkspace: true,
    };

    this.saveProfile(profile);
    this.saveCookies(id, []);
    this.saveStorage(id, []);
    this.saveCache(id, []);

    return {
      ...profile,
      cookieCount: 0,
      localStorageCount: 0,
      sessionStorageCount: 0,
      cacheCount: 0,
      cacheSizeBytes: 0,
    };
  }

  updateSandbox(id: string, patch: UpdateSandboxInput): SandboxProfile | null {
    const existing = this.getProfile(id);
    if (!existing) return null;

    const updated: SandboxProfile = {
      ...existing,
      ...patch,
      targetUrl: patch.targetUrl !== undefined ? normalizeUrlInput(patch.targetUrl) : existing.targetUrl,
      currentUrl: patch.currentUrl !== undefined ? normalizeUrlInput(patch.currentUrl) : existing.currentUrl,
      proxyUrl: patch.proxyUrl !== undefined ? normalizeProxyInput(patch.proxyUrl) : existing.proxyUrl || '',
      globalAccountId:
        patch.globalAccountId !== undefined
          ? patch.globalAccountId.trim()
          : existing.globalAccountId || '',
    };
    this.saveProfile(updated);
    return updated;
  }

  deleteSandbox(id: string): boolean {
    const dir = sandboxDir(id);
    if (!fs.existsSync(dir)) return false;
    fs.rmSync(dir, {recursive: true, force: true});
    return true;
  }

  getCookies(id: string): CookieEntry[] {
    return readJson<CookieEntry[]>(path.join(sandboxDir(id), 'cookies.json'), []);
  }

  saveCookies(id: string, cookies: CookieEntry[]): void {
    writeJson(path.join(sandboxDir(id), 'cookies.json'), cookies);
  }

  mergeCookies(id: string, incoming: CookieEntry[]): CookieEntry[] {
    const existing = this.getCookies(id);
    const next = upsertCookies(existing, incoming);
    this.saveCookies(id, next);
    return next;
  }

  deleteCookie(id: string, cookieId: string): CookieEntry[] {
    const next = this.getCookies(id).filter((c) => c.id !== cookieId);
    this.saveCookies(id, next);
    return next;
  }

  clearCookies(id: string): void {
    this.saveCookies(id, []);
  }

  getStorage(id: string): StorageEntry[] {
    return readJson<StorageEntry[]>(path.join(sandboxDir(id), 'storage.json'), []);
  }

  saveStorage(id: string, entries: StorageEntry[]): void {
    writeJson(path.join(sandboxDir(id), 'storage.json'), entries);
  }

  syncStorageOp(
    id: string,
    scope: 'local' | 'session',
    origin: string,
    op: 'set' | 'remove' | 'clear',
    key: string,
    value: string
  ): StorageEntry[] {
    const entries = this.getStorage(id);
    let next: StorageEntry[];

    if (op === 'clear') {
      next = entries.filter((e) => !(e.scope === scope && e.origin === origin));
    } else if (op === 'remove') {
      next = entries.filter((e) => !(e.scope === scope && e.origin === origin && e.key === key));
    } else {
      const idx = entries.findIndex((e) => e.scope === scope && e.origin === origin && e.key === key);
      const item: StorageEntry = {scope, origin, key, value, updatedAt: Date.now()};
      if (idx >= 0) {
        next = [...entries];
        next[idx] = item;
      } else {
        next = [...entries, item];
      }
    }
    this.saveStorage(id, next);
    return next;
  }

  clearStorage(id: string): void {
    this.saveStorage(id, []);
  }

  getCache(id: string): CacheEntry[] {
    return readJson<CacheEntry[]>(path.join(sandboxDir(id), 'cache.json'), []);
  }

  saveCache(id: string, cache: CacheEntry[]): void {
    writeJson(path.join(sandboxDir(id), 'cache.json'), cache);
  }

  recordCacheEntry(id: string, entry: Omit<CacheEntry, 'id' | 'cachedAt'>): void {
    const cache = this.getCache(id);
    const entryId = crypto.createHash('sha256').update(`${entry.method}|${entry.url}`).digest('hex').slice(0, 14);
    const nextItem: CacheEntry = {...entry, id: entryId, cachedAt: Date.now()};
    const filtered = cache.filter((c) => c.id !== entryId);
    filtered.unshift(nextItem);
    this.saveCache(id, filtered.slice(0, 120));
  }

  clearCache(id: string): void {
    this.saveCache(id, []);
  }

  getDetail(id: string): SandboxDetail | null {
    const profile = this.getProfile(id);
    if (!profile) return null;
    return {
      profile,
      cookies: this.getCookies(id),
      storage: this.getStorage(id),
      cache: this.getCache(id),
    };
  }
}
