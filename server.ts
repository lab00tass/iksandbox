import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import {parseSetCookieHeader} from './server/cookieJar.ts';
import {createDemoPortalRouter} from './server/demoPortal.ts';
import {GlobalVaultStore} from './server/globalVaultStore.ts';
import {createProxyRouter} from './server/proxyEngine.ts';
import {SandboxStore} from './server/sandboxStore.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer(): Promise<void> {
  const app = express();
  const store = new SandboxStore();
  const vaultStore = new GlobalVaultStore();

  // Mount isolated proxy and built-in demo portal BEFORE global body parsers so raw proxy bodies stream cleanly
  app.use('/proxy', createProxyRouter(store, PORT));
  app.use('/demo-portal', createDemoPortalRouter());

  // JSON API routes for Sandbox & Credential Manager
  const api = express.Router();
  api.use(express.json({limit: '2mb'}));

  api.get('/sandboxes', (_req, res) => {
    res.json({sandboxes: store.listSandboxes()});
  });

  api.post('/sandboxes', (req, res) => {
    const body = req.body || {};
    if (!body.name && !body.targetUrl) {
      res.status(400).json({error: 'Sandbox name or target URL is required.'});
      return;
    }
    const created = store.createSandbox({
      name: String(body.name || 'New Sandbox'),
      targetUrl: String(body.targetUrl || '/demo-portal'),
      username: typeof body.username === 'string' ? body.username : '',
      password: typeof body.password === 'string' ? body.password : '',
      notes: typeof body.notes === 'string' ? body.notes : '',
      userAgent: typeof body.userAgent === 'string' ? body.userAgent : '',
      proxyUrl: typeof body.proxyUrl === 'string' ? body.proxyUrl : '',
      globalAccountId: typeof body.globalAccountId === 'string' ? body.globalAccountId : '',
      accentColor: typeof body.accentColor === 'string' ? body.accentColor : undefined,
      group: typeof body.group === 'string' ? body.group : 'General',
    });
    res.status(201).json({sandbox: created});
  });

  api.get('/sandboxes/:id', (req, res) => {
    const detail = store.getDetail(req.params.id);
    if (!detail) {
      res.status(404).json({error: 'Sandbox not found'});
      return;
    }
    res.json(detail);
  });

  api.patch('/sandboxes/:id', (req, res) => {
    const updated = store.updateSandbox(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({error: 'Sandbox not found'});
      return;
    }
    res.json({profile: updated});
  });

  api.delete('/sandboxes/:id', (req, res) => {
    const deleted = store.deleteSandbox(req.params.id);
    if (!deleted) {
      res.status(404).json({error: 'Sandbox not found'});
      return;
    }
    res.json({deleted: true, id: req.params.id});
  });

  // Cookie operations
  api.post('/sandboxes/:id/cookies/client-set', (req, res) => {
    const {rawCookie, targetUrl} = req.body || {};
    if (!rawCookie || !targetUrl) {
      res.status(400).json({error: 'rawCookie and targetUrl required'});
      return;
    }
    try {
      const parsedUrl = new URL(String(targetUrl));
      const entry = parseSetCookieHeader(String(rawCookie), parsedUrl);
      if (entry) {
        store.mergeCookies(req.params.id, [entry]);
      }
      res.json({ok: true});
    } catch {
      res.status(400).json({error: 'Invalid targetUrl'});
    }
  });

  api.delete('/sandboxes/:id/cookies/:cookieId', (req, res) => {
    const cookies = store.deleteCookie(req.params.id, req.params.cookieId);
    res.json({cookies});
  });

  api.delete('/sandboxes/:id/cookies', (req, res) => {
    store.clearCookies(req.params.id);
    res.json({cleared: true});
  });

  // Storage operations
  api.post('/sandboxes/:id/storage/sync', (req, res) => {
    const {scope, origin, op, key, value} = req.body || {};
    if (scope !== 'local' && scope !== 'session') {
      res.status(400).json({error: 'Invalid scope'});
      return;
    }
    const entries = store.syncStorageOp(
      req.params.id,
      scope,
      String(origin || ''),
      op === 'remove' || op === 'clear' ? op : 'set',
      String(key || ''),
      String(value || '')
    );
    res.json({count: entries.length});
  });

  api.delete('/sandboxes/:id/storage', (req, res) => {
    store.clearStorage(req.params.id);
    res.json({cleared: true});
  });

  // Cache operations
  api.delete('/sandboxes/:id/cache', (req, res) => {
    store.clearCache(req.params.id);
    res.json({cleared: true});
  });

  // Global Google & Passkey Vault routes
  api.get('/global-vault', (_req, res) => {
    res.json({accounts: vaultStore.listAccounts()});
  });

  api.post('/global-vault', (req, res) => {
    try {
      const saved = vaultStore.saveAccount(req.body || {});
      res.status(201).json({account: saved});
    } catch (err) {
      res.status(400).json({error: err instanceof Error ? err.message : 'Invalid account'});
    }
  });

  api.delete('/global-vault/:id', (req, res) => {
    const deleted = vaultStore.deleteAccount(req.params.id);
    if (!deleted) {
      res.status(404).json({error: 'Global account not found'});
      return;
    }
    res.json({deleted: true, id: req.params.id});
  });

  app.use('/api', api);

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);

    // Fallback for SPA HTML if needed
    app.use('*', async (req, res, next) => {
      try {
        const indexPath = path.resolve(process.cwd(), 'index.html');
        let template = fs.readFileSync(indexPath, 'utf8');
        template = await vite.transformIndexHtml(req.originalUrl, template);
        res.status(200).set({'Content-Type': 'text/html'}).end(template);
      } catch (e) {
        next(e);
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SandVault server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
