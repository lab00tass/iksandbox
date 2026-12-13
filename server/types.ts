export type PasskeyMethod =
  | 'passkey-windows-hello'
  | 'hardware-key'
  | 'totp-app'
  | 'google-prompt'
  | 'password-only';

export interface GlobalGoogleAccount {
  id: string;
  label: string;
  email: string;
  password: string;
  passkeyMethod: PasskeyMethod;
  passkeyHint: string;
  totpSecret: string;
  recoveryCodes: string;
  notes: string;
  createdAt: number;
  updatedAt: number;
}

export interface SandboxProfile {
  id: string;
  name: string;
  targetUrl: string;
  currentUrl: string;
  username: string;
  password: string;
  notes: string;
  userAgent: string;
  proxyUrl?: string;
  globalAccountId?: string;
  accentColor: string;
  group: string;
  createdAt: number;
  lastActiveAt: number;
  isOpenInWorkspace: boolean;
}

export interface CookieEntry {
  id: string;
  name: string;
  value: string;
  domain: string;
  path: string;
  expiresAt: number | null;
  httpOnly: boolean;
  secure: boolean;
  sameSite: string;
  createdAt: number;
  updatedAt: number;
}

export interface StorageEntry {
  scope: 'local' | 'session';
  origin: string;
  key: string;
  value: string;
  updatedAt: number;
}

export interface CacheEntry {
  id: string;
  url: string;
  method: string;
  status: number;
  contentType: string;
  sizeBytes: number;
  cachedAt: number;
}

export interface SandboxSummary extends SandboxProfile {
  cookieCount: number;
  localStorageCount: number;
  sessionStorageCount: number;
  cacheCount: number;
  cacheSizeBytes: number;
}

export interface SandboxDetail {
  profile: SandboxProfile;
  cookies: CookieEntry[];
  storage: StorageEntry[];
  cache: CacheEntry[];
}

export interface CreateSandboxInput {
  name: string;
  targetUrl: string;
  username?: string;
  password?: string;
  notes?: string;
  userAgent?: string;
  proxyUrl?: string;
  globalAccountId?: string;
  accentColor?: string;
  group?: string;
}

export interface UpdateSandboxInput {
  name?: string;
  targetUrl?: string;
  currentUrl?: string;
  username?: string;
  password?: string;
  notes?: string;
  userAgent?: string;
  proxyUrl?: string;
  globalAccountId?: string;
  accentColor?: string;
  group?: string;
  isOpenInWorkspace?: boolean;
  lastActiveAt?: number;
}
