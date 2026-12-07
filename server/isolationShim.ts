import type {CookieEntry, StorageEntry} from './types.ts';

export function buildIsolationShim(params: {
  sandboxId: string;
  targetUrl: string;
  cookies: CookieEntry[];
  storage: StorageEntry[];
}): string {
  const {sandboxId, targetUrl, cookies, storage} = params;
  const targetOrigin = new URL(targetUrl).origin;

  const clientCookies = cookies
    .filter((c) => !c.httpOnly)
    .map((c) => ({name: c.name, value: c.value, domain: c.domain, path: c.path}));

  const localMap: Record<string, string> = {};
  const sessionMap: Record<string, string> = {};

  for (const item of storage) {
    if (item.origin !== targetOrigin) continue;
    if (item.scope === 'local') {
      localMap[item.key] = item.value;
    } else {
      sessionMap[item.key] = item.value;
    }
  }

  const bootstrap = JSON.stringify({
    sandboxId,
    targetUrl,
    targetOrigin,
    cookies: clientCookies,
    local: localMap,
    session: sessionMap,
  }).replace(/</g, '\\u003c');

  return `<script data-sandvault-shim="true">
(function() {
  if (window.__SANDVAULT_ACTIVE__) return;
  window.__SANDVAULT_ACTIVE__ = true;
  var BOOT = ${bootstrap};
  var proxyBase = '/proxy/' + encodeURIComponent(BOOT.sandboxId);

  function toProxyUrl(rawUrl) {
    try {
      if (!rawUrl || typeof rawUrl !== 'string') return rawUrl;
      if (rawUrl.startsWith('data:') || rawUrl.startsWith('blob:') || rawUrl.startsWith('javascript:') || rawUrl.startsWith('#')) {
        return rawUrl;
      }
      if (rawUrl.startsWith(proxyBase)) return rawUrl;
      var resolved = new URL(rawUrl, BOOT.targetUrl).toString();
      return proxyBase + '?url=' + encodeURIComponent(resolved);
    } catch (e) {
      return rawUrl;
    }
  }

  function createScopedStorage(scopeName, initialObj) {
    var store = Object.assign({}, initialObj || {});
    function sync(op, key, val) {
      try {
        fetch('/api/sandboxes/' + encodeURIComponent(BOOT.sandboxId) + '/storage/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scope: scopeName, origin: BOOT.targetOrigin, op: op, key: key, value: val }),
          keepalive: true
        }).catch(function(){});
      } catch (e) {}
    }
    return {
      get length() { return Object.keys(store).length; },
      key: function(i) { return Object.keys(store)[i] || null; },
      getItem: function(k) { return Object.prototype.hasOwnProperty.call(store, String(k)) ? store[String(k)] : null; },
      setItem: function(k, v) { store[String(k)] = String(v); sync('set', String(k), String(v)); },
      removeItem: function(k) { delete store[String(k)]; sync('remove', String(k), ''); },
      clear: function() { store = {}; sync('clear', '', ''); }
    };
  }

  try {
    var isolatedLocal = createScopedStorage('local', BOOT.local);
    var isolatedSession = createScopedStorage('session', BOOT.session);
    Object.defineProperty(window, 'localStorage', { value: isolatedLocal, configurable: true });
    Object.defineProperty(window, 'sessionStorage', { value: isolatedSession, configurable: true });
  } catch (e) {}

  try {
    var cookieList = BOOT.cookies.slice();
    Object.defineProperty(document, 'cookie', {
      configurable: true,
      get: function() {
        return cookieList.map(function(c) { return c.name + '=' + c.value; }).join('; ');
      },
      set: function(raw) {
        if (!raw) return;
        var eq = raw.indexOf('=');
        if (eq <= 0) return;
        var semi = raw.indexOf(';');
        var name = raw.slice(0, eq).trim();
        var value = (semi > eq ? raw.slice(eq + 1, semi) : raw.slice(eq + 1)).trim();
        var idx = cookieList.findIndex(function(c) { return c.name === name; });
        if (idx >= 0) cookieList[idx].value = value;
        else cookieList.push({ name: name, value: value });
        fetch('/api/sandboxes/' + encodeURIComponent(BOOT.sandboxId) + '/cookies/client-set', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rawCookie: raw, targetUrl: BOOT.targetUrl }),
          keepalive: true
        }).catch(function(){});
      }
    });
  } catch (e) {}

  var origFetch = window.fetch;
  if (origFetch) {
    window.fetch = function(input, init) {
      if (typeof input === 'string' && !input.startsWith('/api/sandboxes/')) {
        input = toProxyUrl(input);
      }
      return origFetch.call(this, input, init);
    };
  }

  var origXhrOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url) {
    if (typeof url === 'string' && !url.startsWith('/api/sandboxes/')) {
      arguments[1] = toProxyUrl(url);
    }
    return origXhrOpen.apply(this, arguments);
  };

  window.open = function(url) {
    if (url && String(url).trim() !== '' && String(url).trim().toLowerCase() !== 'about:blank') {
      window.location.href = toProxyUrl(url);
    }
    return window;
  };

  function setNativeInputValue(el, value) {
    var proto = el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
    var setter = Object.getOwnPropertyDescriptor(proto, 'value');
    if (setter && setter.set) {
      setter.set.call(el, value);
    } else {
      el.value = value;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  window.addEventListener('message', function(ev) {
    if (!ev.data || ev.data.type !== 'SANDVAULT_AUTOFILL') return;
    if (ev.data.sandboxId !== BOOT.sandboxId) return;
    var username = ev.data.username || '';
    var password = ev.data.password || '';
    var inputs = Array.from(document.querySelectorAll('input'));
    var passEl = inputs.find(function(i) { return i.type === 'password' && !i.disabled && i.offsetParent !== null; });
    var userEl = inputs.find(function(i) {
      if (i.disabled || i.offsetParent === null) return false;
      var t = (i.type || 'text').toLowerCase();
      var n = ((i.name || '') + ' ' + (i.id || '') + ' ' + (i.placeholder || '') + ' ' + (i.autocomplete || '')).toLowerCase();
      return t === 'email' || ((t === 'text' || t === 'tel') && /user|email|login|account|name|id/.test(n));
    }) || inputs.find(function(i) {
      var t = (i.type || 'text').toLowerCase();
      return (t === 'text' || t === 'email') && !i.disabled && i.offsetParent !== null;
    });
    if (userEl && username) setNativeInputValue(userEl, username);
    if (passEl && password) setNativeInputValue(passEl, password);
  });

  function notifyParent() {
    try {
      window.parent.postMessage({
        type: 'SANDVAULT_NAVIGATED',
        sandboxId: BOOT.sandboxId,
        url: BOOT.targetUrl,
        title: document.title || BOOT.targetUrl
      }, '*');
    } catch (e) {}
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', notifyParent);
  } else {
    notifyParent();
  }
})();
</script>`;
}
