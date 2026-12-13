import React, {useEffect, useRef, useState} from 'react';
import {CopyPlus, Eye, EyeOff, Globe, ShieldCheck} from 'lucide-react';
import {DEFAULT_DEMO_URL} from '../../config/version';
import type {CreateSandboxInput, GlobalGoogleAccount, SandboxSummary} from '../../types/sandbox';
import {isTauriRuntime} from './TauriBridge';
import {Button} from '../../components/ui/Button';
import {Modal} from '../../components/ui/Modal';

export interface SandboxFormModalProps {
  open: boolean;
  editingSandbox: SandboxSummary | null;
  cloningSandbox?: SandboxSummary | null;
  prefillGlobalAccount?: GlobalGoogleAccount | null;
  globalAccounts?: GlobalGoogleAccount[];
  existingNames?: string[];
  title: string;
  submitLabel: string;
  cancelLabel: string;
  onClose: () => void;
  onSubmit: (input: CreateSandboxInput, editingId?: string) => Promise<void>;
}

const ACCENT_OPTIONS = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#DC2626', '#0891B2'];

const USER_AGENT_PRESETS = [
  {
    label: 'Chrome 134 (Windows)',
    value:
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  },
  {
    label: 'Safari 18 (macOS)',
    value:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  },
  {
    label: 'Firefox 132 (Linux)',
    value:
      'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
  },
];

function suggestCloneName(sourceName: string, existingNames: string[]): string {
  const taken = new Set(existingNames.map((n) => n.trim().toLowerCase()));
  const trimmed = sourceName.trim() || 'Account 1';

  const trailingNumMatch = trimmed.match(/^(.*?)(\d+)$/);
  if (trailingNumMatch) {
    const prefix = trailingNumMatch[1];
    let n = Number(trailingNumMatch[2]) + 1;
    while (taken.has(`${prefix}${n}`.trim().toLowerCase())) {
      n += 1;
    }
    return `${prefix}${n}`;
  }

  let idx = 2;
  while (taken.has(`${trimmed} (${idx})`.toLowerCase())) {
    idx += 1;
  }
  return `${trimmed} (${idx})`;
}

function pickNextAccentColor(sourceColor?: string): string {
  if (!sourceColor) return ACCENT_OPTIONS[0];
  const idx = ACCENT_OPTIONS.findIndex((c) => c.toLowerCase() === sourceColor.toLowerCase());
  return idx >= 0 ? ACCENT_OPTIONS[(idx + 1) % ACCENT_OPTIONS.length] : ACCENT_OPTIONS[1];
}

const INPUT_CLASS =
  'w-full h-8 px-2.5 text-xs rounded-md border border-[#CFD5DF] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500';

export function SandboxFormModal({
  open,
  editingSandbox,
  cloningSandbox = null,
  prefillGlobalAccount = null,
  globalAccounts = [],
  existingNames = [],
  title,
  submitLabel,
  cancelLabel,
  onClose,
  onSubmit,
}: SandboxFormModalProps) {
  const defaultNewUrl = isTauriRuntime() ? 'https://example.com' : DEFAULT_DEMO_URL;
  const usernameInputRef = useRef<HTMLInputElement | null>(null);
  const existingNamesRef = useRef<string[]>(existingNames);
  existingNamesRef.current = existingNames;
  const [name, setName] = useState('');
  const [targetUrl, setTargetUrl] = useState(defaultNewUrl);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [globalAccountId, setGlobalAccountId] = useState('');
  const [group, setGroup] = useState('General');
  const [notes, setNotes] = useState('');
  const [accentColor, setAccentColor] = useState(ACCENT_OPTIONS[0]);
  const [userAgent, setUserAgent] = useState(USER_AGENT_PRESETS[0].value);
  const [proxyUrl, setProxyUrl] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingSandbox) {
      setName(editingSandbox.name);
      setTargetUrl(editingSandbox.targetUrl);
      setUsername(editingSandbox.username);
      setPassword(editingSandbox.password);
      setGlobalAccountId(editingSandbox.globalAccountId || '');
      setGroup(editingSandbox.group || 'General');
      setNotes(editingSandbox.notes || '');
      setAccentColor(editingSandbox.accentColor || ACCENT_OPTIONS[0]);
      setUserAgent(editingSandbox.userAgent || USER_AGENT_PRESETS[0].value);
      setProxyUrl(editingSandbox.proxyUrl || '');
    } else if (cloningSandbox) {
      setName(suggestCloneName(cloningSandbox.name, existingNamesRef.current));
      setTargetUrl(cloningSandbox.targetUrl);
      setUsername('');
      setPassword('');
      setGlobalAccountId('');
      setGroup(cloningSandbox.group || 'General');
      setNotes(cloningSandbox.notes || '');
      setAccentColor(pickNextAccentColor(cloningSandbox.accentColor));
      setUserAgent(cloningSandbox.userAgent || USER_AGENT_PRESETS[0].value);
      setProxyUrl(cloningSandbox.proxyUrl || '');
      setTimeout(() => usernameInputRef.current?.focus(), 40);
    } else if (prefillGlobalAccount) {
      setName(prefillGlobalAccount.label || prefillGlobalAccount.email);
      setTargetUrl('https://accounts.google.com');
      setUsername(prefillGlobalAccount.email);
      setPassword(prefillGlobalAccount.password);
      setGlobalAccountId(prefillGlobalAccount.id);
      setGroup('Google Accounts');
      setNotes(prefillGlobalAccount.notes || '');
      setAccentColor(ACCENT_OPTIONS[0]);
      setUserAgent(USER_AGENT_PRESETS[0].value);
      setProxyUrl('');
    } else {
      setName('');
      setTargetUrl(isTauriRuntime() ? 'https://example.com' : DEFAULT_DEMO_URL);
      setUsername('');
      setPassword('');
      setGlobalAccountId('');
      setGroup('General');
      setNotes('');
      setAccentColor(ACCENT_OPTIONS[0]);
      setUserAgent(USER_AGENT_PRESETS[0].value);
      setProxyUrl('');
    }
    setShowPassword(false);
    setError('');
  }, [open, editingSandbox, cloningSandbox, prefillGlobalAccount]);

  const handleSelectGlobalAccount = (nextId: string) => {
    setGlobalAccountId(nextId);
    const found = globalAccounts.find((a) => a.id === nextId);
    if (found) {
      setUsername(found.email);
      if (found.password) setPassword(found.password);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a profile name for this permanent sandbox.');
      return;
    }
    if (!targetUrl.trim()) {
      setError('Please enter a target website URL.');
      return;
    }
    const trimmedProxy = proxyUrl.trim();
    if (
      trimmedProxy &&
      trimmedProxy.includes('://') &&
      !/^(http|https|socks5|socks5h):\/\//i.test(trimmedProxy)
    ) {
      setError('Proxy URL must use http://, https://, or socks5://');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit(
        {
          name: name.trim(),
          targetUrl: targetUrl.trim(),
          username: username.trim(),
          password,
          notes: notes.trim(),
          group: group.trim() || 'General',
          accentColor,
          userAgent,
          proxyUrl: trimmedProxy,
          globalAccountId,
        },
        editingSandbox?.id
      );
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save sandbox');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} title={title} onClose={onClose} maxWidthClass="max-w-xl">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {cloningSandbox && !editingSandbox && (
          <div className="flex items-start gap-2.5 p-2.5 rounded-md bg-blue-50 border border-blue-200 text-xs text-blue-800">
            <CopyPlus className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
            <span>
              Cloned URL, User-Agent, and Proxy from <strong>{cloningSandbox.name}</strong> into a fresh isolated cookie partition. Enter the new account credentials below.
            </span>
          </div>
        )}

        {error && (
          <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Sandbox Profile Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Account 3 — Marketing"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Workspace Group
            </label>
            <input
              type="text"
              value={group}
              onChange={(e) => setGroup(e.target.value)}
              placeholder="Production, Personal, Client..."
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-medium text-slate-600">
              Target Website URL
            </label>
            {!isTauriRuntime() && (
              <button
                type="button"
                onClick={() => setTargetUrl(DEFAULT_DEMO_URL)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 hover:underline cursor-pointer"
              >
                <Globe className="w-3 h-3" />
                Use Built-in Demo Portal
              </button>
            )}
          </div>
          <input
            type="text"
            value={targetUrl}
            onChange={(e) => setTargetUrl(e.target.value)}
            placeholder="https://example.com"
            className={`${INPUT_CLASS} font-mono`}
          />
        </div>

        {globalAccounts.length > 0 && (
          <div>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 mb-1">
              <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
              Link Global Google Account (Shared Vault, Isolated Cookies)
            </label>
            <select
              value={globalAccountId}
              onChange={(e) => handleSelectGlobalAccount(e.target.value)}
              className={INPUT_CLASS}
            >
              <option value="">None (use sandbox-local credentials below)</option>
              {globalAccounts.map((acct) => (
                <option key={acct.id} value={acct.id}>
                  {acct.label} ({acct.email})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Login Email / Username
            </label>
            <input
              ref={usernameInputRef}
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="user@company.com"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Password (for Auto-Fill)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                className={`${INPUT_CLASS} pr-8`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Browser User-Agent Isolation
            </label>
            <select
              value={userAgent}
              onChange={(e) => setUserAgent(e.target.value)}
              className={INPUT_CLASS}
            >
              {USER_AGENT_PRESETS.map((preset) => (
                <option key={preset.label} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Sandbox Identity Color
            </label>
            <div className="flex items-center gap-2 h-8">
              {ACCENT_OPTIONS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setAccentColor(hex)}
                  aria-label={`Select color ${hex}`}
                  className={`w-5 h-5 rounded-sm transition-transform cursor-pointer ${
                    accentColor === hex
                      ? 'ring-2 ring-offset-2 ring-slate-900 scale-110'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{backgroundColor: hex}}
                />
              ))}
            </div>
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="text-[11px] font-medium text-slate-600">
              IP Isolation Proxy (HTTP / SOCKS5)
            </label>
            {proxyUrl && (
              <button
                type="button"
                onClick={() => setProxyUrl('')}
                className="text-[11px] text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Use Direct IP
              </button>
            )}
          </div>
          <input
            type="text"
            value={proxyUrl}
            onChange={(e) => setProxyUrl(e.target.value)}
            placeholder="Optional — e.g. socks5://127.0.0.1:1080 or http://user:pass@host:8080"
            className={`${INPUT_CLASS} font-mono`}
          />
          <p className="mt-1 text-[11px] text-slate-500">
            Routes this sandbox&apos;s WebView2 network traffic through an isolated proxy endpoint. Leave blank for direct connection.
          </p>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional account notes or role details..."
            className="w-full p-2.5 text-xs rounded-md border border-[#CFD5DF] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6EAF0]">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            {cancelLabel}
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving...' : submitLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
