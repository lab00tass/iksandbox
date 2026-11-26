import crypto from 'node:crypto';
import type {Request, Response} from 'express';
import express from 'express';

interface PortalSession {
  token: string;
  email: string;
  displayName: string;
  role: string;
  loginTime: string;
  requestCount: number;
}

const portalSessions = new Map<string, PortalSession>();

function parseRequestCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const eq = part.indexOf('=');
    if (eq > 0) {
      out[part.slice(0, eq).trim()] = decodeURIComponent(part.slice(eq + 1).trim());
    }
  }
  return out;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function createDemoPortalRouter(): express.Router {
  const router = express.Router();

  router.get('/', (req: Request, res: Response) => {
    const cookies = parseRequestCookies(req.headers.cookie);
    const token = cookies.sv_portal_session;
    const session = token ? portalSessions.get(token) : undefined;

    if (session) {
      session.requestCount += 1;
      res.setHeader('content-type', 'text/html; charset=utf-8');
      res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(session.displayName)} — Acme Cloud Portal</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; padding: 24px; }
    .shell { max-width: 680px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-weight: 700; font-size: 16px; }
    .user { font-size: 13px; color: #475569; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 20px; }
    .metric { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; }
    .metric-label { font-size: 12px; color: #64748b; margin-bottom: 4px; }
    .metric-val { font-size: 14px; font-weight: 600; font-family: ui-monospace, monospace; word-break: break-all; }
    textarea { width: 100%; min-height: 90px; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px; font-family: inherit; font-size: 13px; margin-top: 6px; }
    .btn { border: 0; border-radius: 8px; padding: 9px 16px; font-size: 13px; font-weight: 600; cursor: pointer; }
    .btn-primary { background: #2563eb; color: #fff; }
    .btn-danger { background: #fee2e2; color: #b91c1c; }
    .row { display: flex; justify-content: space-between; align-items: center; margin-top: 12px; gap: 12px; }
  </style>
</head>
<body>
  <div class="shell">
    <div class="top">
      <div>
        <div class="brand">Acme Cloud Portal</div>
        <div class="user">Signed in as <strong>${escapeHtml(session.email)}</strong> · ${escapeHtml(session.role)}</div>
      </div>
      <form method="POST" action="/demo-portal/logout">
        <button type="submit" class="btn btn-danger">Sign Out</button>
      </form>
    </div>

    <div class="grid">
      <div class="metric">
        <div class="metric-label">Session Cookie Token (HttpOnly)</div>
        <div class="metric-val">${escapeHtml(session.token.slice(0, 18))}...</div>
      </div>
      <div class="metric">
        <div class="metric-label">Authenticated Page Visits</div>
        <div class="metric-val">${session.requestCount}</div>
      </div>
      <div class="metric">
        <div class="metric-label">Logged In At</div>
        <div class="metric-val">${escapeHtml(session.loginTime)}</div>
      </div>
      <div class="metric">
        <div class="metric-label">Client Cookie (sv_portal_theme)</div>
        <div class="metric-val" id="client-cookie-val">${escapeHtml(cookies.sv_portal_theme || 'default')}</div>
      </div>
    </div>

    <div>
      <label for="sandbox-note" style="font-size: 13px; font-weight: 600;">Isolated LocalStorage Scratchpad (stays locked to this sandbox)</label>
      <textarea id="sandbox-note" placeholder="Type private notes for this account..."></textarea>
      <div class="row">
        <span id="save-status" style="font-size: 12px; color: #64748b;">Saved automatically to isolated localStorage</span>
        <button type="button" class="btn btn-primary" onclick="toggleClientCookie()">Toggle Client Cookie</button>
      </div>
    </div>
  </div>
  <script>
    var noteEl = document.getElementById('sandbox-note');
    noteEl.value = localStorage.getItem('acme_private_note') || '';
    noteEl.addEventListener('input', function() {
      localStorage.setItem('acme_private_note', noteEl.value);
      document.getElementById('save-status').textContent = 'Saved ' + noteEl.value.length + ' chars to isolated localStorage';
    });
    function toggleClientCookie() {
      var next = document.cookie.indexOf('compact') >= 0 ? 'standard' : 'compact';
      document.cookie = 'sv_portal_theme=' + next + '; path=/; max-age=86400';
      document.getElementById('client-cookie-val').textContent = next;
    }
  </script>
</body>
</html>`);
      return;
    }

    res.setHeader('content-type', 'text/html; charset=utf-8');
    res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Sign In — Acme Cloud Portal</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; background: #f8fafc; color: #0f172a; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 20px; }
    .card { width: 100%; max-width: 390px; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 24px; }
    h1 { margin: 0 0 6px; font-size: 18px; }
    p { margin: 0 0 18px; font-size: 13px; color: #64748b; line-height: 1.5; }
    label { display: block; font-size: 12px; font-weight: 600; color: #334155; margin-bottom: 5px; }
    input { width: 100%; padding: 9px 11px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13px; margin-bottom: 14px; }
    button { width: 100%; padding: 10px; border: 0; border-radius: 8px; background: #2563eb; color: #fff; font-size: 13px; font-weight: 600; cursor: pointer; }
    .hint { margin-top: 14px; font-size: 12px; color: #64748b; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 10px; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Acme Cloud Portal</h1>
    <p>Sign in with any credential or click Auto-Fill in the sandbox toolbar above.</p>
    <form method="POST" action="/demo-portal/login">
      <label for="email">Account Email / Username</label>
      <input id="email" name="email" type="email" required placeholder="alice@acme.io" autocomplete="username" />
      <label for="password">Password</label>
      <input id="password" name="password" type="password" required placeholder="Enter password" autocomplete="current-password" />
      <button type="submit">Sign In to Portal</button>
    </form>
    <div class="hint">
      Test multi-account isolation: log into Sandbox Alpha as <strong>alice@acme.io</strong> and Sandbox Beta as <strong>bob@acme.io</strong> simultaneously.
    </div>
  </div>
</body>
</html>`);
  });

  router.post('/login', express.urlencoded({extended: false}), (req: Request, res: Response) => {
    const email = String(req.body?.email || 'guest@acme.io').trim();
    const token = crypto.randomBytes(16).toString('hex');
    const localName = email.split('@')[0] || 'User';
    const displayName = localName.charAt(0).toUpperCase() + localName.slice(1);
    const role = email.toLowerCase().includes('alice') ? 'Workspace Owner' : 'Member';

    portalSessions.set(token, {
      token,
      email,
      displayName,
      role,
      loginTime: new Date().toLocaleTimeString('en-US', {hour12: false}),
      requestCount: 0,
    });

    res.setHeader('Set-Cookie', [
      `sv_portal_session=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800`,
      `sv_portal_theme=standard; Path=/; SameSite=Lax; Max-Age=604800`,
    ]);
    res.redirect('/demo-portal');
  });

  router.post('/logout', (req: Request, res: Response) => {
    const cookies = parseRequestCookies(req.headers.cookie);
    if (cookies.sv_portal_session) {
      portalSessions.delete(cookies.sv_portal_session);
    }
    res.setHeader('Set-Cookie', [
      'sv_portal_session=; Path=/; HttpOnly; Max-Age=0',
      'sv_portal_theme=; Path=/; Max-Age=0',
    ]);
    res.redirect('/demo-portal');
  });

  return router;
}
