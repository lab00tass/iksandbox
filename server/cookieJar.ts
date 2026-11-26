import crypto from 'node:crypto';
import type {CookieEntry} from './types.ts';

function normalizeDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^\./, '');
}

export function parseSetCookieHeader(setCookieStr: string, requestUrl: URL): CookieEntry | null {
  const parts = setCookieStr.split(';').map((p) => p.trim()).filter(Boolean);
  if (parts.length === 0) return null;

  const eqIdx = parts[0].indexOf('=');
  if (eqIdx <= 0) return null;

  const name = parts[0].slice(0, eqIdx).trim();
  const value = parts[0].slice(eqIdx + 1).trim();
  if (!name) return null;

  let domain = requestUrl.hostname.toLowerCase();
  let path = '/';
  let expiresAt: number | null = null;
  let httpOnly = false;
  let secure = false;
  let sameSite = 'Lax';

  for (let i = 1; i < parts.length; i++) {
    const attr = parts[i];
    const attrEq = attr.indexOf('=');
    const attrKey = (attrEq >= 0 ? attr.slice(0, attrEq) : attr).trim().toLowerCase();
    const attrVal = attrEq >= 0 ? attr.slice(attrEq + 1).trim() : '';

    if (attrKey === 'domain' && attrVal) {
      domain = normalizeDomain(attrVal);
    } else if (attrKey === 'path' && attrVal) {
      path = attrVal.startsWith('/') ? attrVal : `/${attrVal}`;
    } else if (attrKey === 'max-age' && attrVal) {
      const secs = Number(attrVal);
      if (!Number.isNaN(secs)) {
        expiresAt = secs <= 0 ? 0 : Date.now() + secs * 1000;
      }
    } else if (attrKey === 'expires' && attrVal && expiresAt === null) {
      const parsed = Date.parse(attrVal);
      if (!Number.isNaN(parsed)) {
        expiresAt = parsed;
      }
    } else if (attrKey === 'httponly') {
      httpOnly = true;
    } else if (attrKey === 'secure') {
      secure = true;
    } else if (attrKey === 'samesite' && attrVal) {
      sameSite = attrVal;
    }
  }

  const now = Date.now();
  return {
    id: crypto.createHash('sha256').update(`${domain}|${path}|${name}`).digest('hex').slice(0, 16),
    name,
    value,
    domain,
    path,
    expiresAt,
    httpOnly,
    secure,
    sameSite,
    createdAt: now,
    updatedAt: now,
  };
}

export function domainMatches(cookieDomain: string, requestHost: string): boolean {
  const cDom = normalizeDomain(cookieDomain);
  const rHost = requestHost.toLowerCase();
  if (cDom === rHost) return true;
  return rHost.endsWith(`.${cDom}`);
}

export function pathMatches(cookiePath: string, requestPath: string): boolean {
  if (cookiePath === '/') return true;
  if (requestPath === cookiePath) return true;
  if (requestPath.startsWith(cookiePath)) {
    return cookiePath.endsWith('/') || requestPath[cookiePath.length] === '/';
  }
  return false;
}

export function getMatchingCookies(cookies: CookieEntry[], targetUrl: URL): CookieEntry[] {
  const now = Date.now();
  return cookies.filter((c) => {
    if (c.expiresAt !== null && c.expiresAt <= now) return false;
    if (!domainMatches(c.domain, targetUrl.hostname)) return false;
    if (!pathMatches(c.path, targetUrl.pathname || '/')) return false;
    if (c.secure && targetUrl.protocol !== 'https:' && targetUrl.hostname !== 'localhost' && targetUrl.hostname !== '127.0.0.1') {
      return false;
    }
    return true;
  });
}

export function serializeCookieHeader(cookies: CookieEntry[]): string {
  return cookies.map((c) => `${c.name}=${c.value}`).join('; ');
}

export function upsertCookies(existing: CookieEntry[], incoming: CookieEntry[]): CookieEntry[] {
  const now = Date.now();
  const map = new Map<string, CookieEntry>();

  for (const c of existing) {
    if (c.expiresAt !== null && c.expiresAt <= now) continue;
    map.set(c.id, c);
  }

  for (const inc of incoming) {
    if (inc.expiresAt !== null && inc.expiresAt <= now) {
      map.delete(inc.id);
      continue;
    }
    const prev = map.get(inc.id);
    map.set(inc.id, {
      ...inc,
      createdAt: prev ? prev.createdAt : inc.createdAt,
      updatedAt: now,
    });
  }

  return Array.from(map.values());
}
