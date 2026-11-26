import type {Request, Response} from 'express';
import express from 'express';
import {parse as parseHtml} from 'node-html-parser';
import {getMatchingCookies, parseSetCookieHeader, serializeCookieHeader} from './cookieJar.ts';
import {buildIsolationShim} from './isolationShim.ts';
import {SandboxStore} from './sandboxStore.ts';

function toProxyHref(sandboxId: string, rawUrl: string, baseUrl: string): string {
  const trimmed = rawUrl.trim();
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('data:') ||
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('javascript:') ||
    trimmed.startsWith('mailto:') ||
    trimmed.startsWith('tel:')
  ) {
    return rawUrl;
  }
  if (trimmed.startsWith(`/proxy/${sandboxId}`)) {
    return rawUrl;
  }
  try {
    const resolved = new URL(trimmed, baseUrl).toString();
    return `/proxy/${encodeURIComponent(sandboxId)}?url=${encodeURIComponent(resolved)}`;
  } catch {
    return rawUrl;
  }
}

function rewriteCssUrls(css: string, sandboxId: string, baseUrl: string): string {
  return css.replace(/url\((['"]?)([^'")]+)\1\)/gi, (full, quote: string, assetUrl: string) => {
    const proxied = toProxyHref(sandboxId, assetUrl, baseUrl);
    return `url(${quote}${proxied}${quote})`;
  });
}

function rewriteHtmlDocument(
  html: string,
  sandboxId: string,
  targetUrl: string,
  store: SandboxStore
): string {
  const root = parseHtml(html, {comment: true});
  const urlAttrs: Array<[string, string]> = [
    ['a', 'href'],
    ['area', 'href'],
    ['form', 'action'],
    ['img', 'src'],
    ['script', 'src'],
    ['link', 'href'],
    ['source', 'src'],
    ['video', 'src'],
    ['audio', 'src'],
    ['iframe', 'src'],
  ];

  for (const [tag, attr] of urlAttrs) {
    const nodes = root.querySelectorAll(`${tag}[${attr}]`);
    for (const node of nodes) {
      const orig = node.getAttribute(attr);
      if (orig) {
        node.setAttribute(attr, toProxyHref(sandboxId, orig, targetUrl));
      }
      if (tag === 'a' && node.getAttribute('target') === '_blank') {
        node.setAttribute('target', '_self');
      }
    }
  }

  const cookies = store.getCookies(sandboxId);
  const storage = store.getStorage(sandboxId);
  const shim = buildIsolationShim({sandboxId, targetUrl, cookies, storage});

  const head = root.querySelector('head');
  if (head) {
    head.insertAdjacentHTML('afterbegin', shim);
  } else {
    const htmlNode = root.querySelector('html');
    if (htmlNode) {
      htmlNode.insertAdjacentHTML('afterbegin', `<head>${shim}</head>`);
    } else {
      return `${shim}\n${root.toString()}`;
    }
  }

  return root.toString();
}

function readRawBody(req: Request): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createProxyRouter(store: SandboxStore, serverPort: number): express.Router {
  const router = express.Router();

  router.all('/:sandboxId', async (req: Request, res: Response) => {
    const sandboxId = String(req.params.sandboxId);
    const profile = store.getProfile(sandboxId);
    if (!profile) {
      res.status(404).send(`<h2>Sandbox not found</h2><p>ID: ${sandboxId}</p>`);
      return;
    }

    const rawTarget = typeof req.query.url === 'string' && req.query.url.trim()
      ? req.query.url.trim()
      : profile.currentUrl || profile.targetUrl;

    let parsedTarget: URL;
    try {
      parsedTarget = new URL(rawTarget);
    } catch {
      res.status(400).send(`<h2>Invalid target URL</h2><p>${rawTarget}</p>`);
      return;
    }

    // Rewrite localhost:3000/demo-portal or external URLs safely
    const fetchUrl =
      parsedTarget.hostname === 'localhost' && parsedTarget.port === String(serverPort)
        ? new URL(parsedTarget.pathname + parsedTarget.search, `http://127.0.0.1:${serverPort}`)
        : parsedTarget;

    // Append non-url query params (for GET forms submitted to /proxy/:sandboxId?...)
    const extraParams = new URLSearchParams();
    for (const [k, v] of Object.entries(req.query)) {
      if (k === 'url') continue;
      if (typeof v === 'string') extraParams.append(k, v);
    }
    if (extraParams.toString()) {
      for (const [k, v] of extraParams.entries()) {
        fetchUrl.searchParams.append(k, v);
      }
    }

    const sandboxCookies = store.getCookies(sandboxId);
    const matchingCookies = getMatchingCookies(sandboxCookies, parsedTarget);
    const cookieHeader = serializeCookieHeader(matchingCookies);

    const outgoingHeaders = new Headers();
    outgoingHeaders.set('user-agent', profile.userAgent);
    outgoingHeaders.set('accept', req.headers.accept || 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');
    outgoingHeaders.set('accept-language', 'en-US,en;q=0.9');
    if (cookieHeader) {
      outgoingHeaders.set('cookie', cookieHeader);
    }
    if (req.headers['content-type']) {
      outgoingHeaders.set('content-type', String(req.headers['content-type']));
    }

    let requestBody: BodyInit | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const rawBuf = await readRawBody(req);
      if (rawBuf.length > 0) {
        requestBody = new Uint8Array(rawBuf);
      }
    }

    try {
      const upstream = await fetch(fetchUrl.toString(), {
        method: req.method,
        headers: outgoingHeaders,
        body: requestBody,
        redirect: 'manual',
      });

      // Capture Set-Cookie strictly into THIS sandbox's private jar
      const setCookies = typeof upstream.headers.getSetCookie === 'function'
        ? upstream.headers.getSetCookie()
        : [];
      if (setCookies.length > 0) {
        const parsedIncoming = setCookies
          .map((sc) => parseSetCookieHeader(sc, parsedTarget))
          .filter((item): item is NonNullable<typeof item> => item !== null);
        if (parsedIncoming.length > 0) {
          store.mergeCookies(sandboxId, parsedIncoming);
        }
      }

      // Handle Redirects cleanly within the sandbox
      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location');
        if (location) {
          const resolvedRedirect = new URL(location, parsedTarget.toString()).toString();
          store.updateSandbox(sandboxId, {
            currentUrl: resolvedRedirect,
            lastActiveAt: Date.now(),
          });
          res.redirect(
            upstream.status,
            `/proxy/${encodeURIComponent(sandboxId)}?url=${encodeURIComponent(resolvedRedirect)}`
          );
          return;
        }
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const arrayBuf = await upstream.arrayBuffer();
      const bodyBuffer = Buffer.from(arrayBuf);

      // Update sandbox metadata and cache record
      if (contentType.includes('text/html') && req.method === 'GET') {
        store.updateSandbox(sandboxId, {
          currentUrl: parsedTarget.toString(),
          lastActiveAt: Date.now(),
        });
      } else {
        store.updateSandbox(sandboxId, {lastActiveAt: Date.now()});
      }

      store.recordCacheEntry(sandboxId, {
        url: parsedTarget.toString(),
        method: req.method,
        status: upstream.status,
        contentType: contentType.split(';')[0].trim(),
        sizeBytes: bodyBuffer.byteLength,
      });

      res.status(upstream.status);
      // Forward safe response headers (never forward Set-Cookie or frame blockers!)
      res.setHeader('content-type', contentType);
      res.setHeader('x-sandvault-sandbox', sandboxId);
      res.setHeader('cache-control', 'no-store');

      if (contentType.includes('text/html')) {
        const html = bodyBuffer.toString('utf8');
        const rewritten = rewriteHtmlDocument(html, sandboxId, parsedTarget.toString(), store);
        res.send(rewritten);
        return;
      }

      if (contentType.includes('text/css')) {
        const css = bodyBuffer.toString('utf8');
        res.send(rewriteCssUrls(css, sandboxId, parsedTarget.toString()));
        return;
      }

      res.send(bodyBuffer);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown network error';
      res.status(502).send(`
        <!doctype html>
        <html>
          <head><meta charset="utf-8"><title>Sandbox Connection Notice</title></head>
          <body style="font-family: system-ui, sans-serif; padding: 32px; color: #0f172a; background: #f8fafc;">
            <div style="max-width: 560px; margin: 40px auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px;">
              <h2 style="margin: 0 0 8px; font-size: 18px;">Unable to load target URL inside web sandbox proxy</h2>
              <p style="margin: 0 0 12px; color: #475569; font-size: 14px; line-height: 1.5;">
                Target: <code style="background: #f1f5f9; padding: 2px 6px; border-radius: 4px;">${parsedTarget.toString()}</code>
              </p>
              <p style="margin: 0 0 16px; color: #64748b; font-size: 13px;">Error: ${message}</p>
              <a href="/proxy/${encodeURIComponent(sandboxId)}?url=${encodeURIComponent('http://127.0.0.1:3000/demo-portal')}" style="display: inline-block; padding: 8px 14px; background: #2563eb; color: #fff; text-decoration: none; border-radius: 8px; font-size: 13px; font-weight: 500;">Open Built-in Demo Portal</a>
            </div>
          </body>
        </html>
      `);
    }
  });

  return router;
}
