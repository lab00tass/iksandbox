import {useEffect, useState} from 'react';
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Fingerprint,
  KeyRound,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import type {GlobalGoogleAccount, SandboxSummary} from '../../types/sandbox';
import {PASSKEY_METHOD_LABELS} from './GlobalVaultApi';
import {generateTotpCode, getTotpSecondsRemaining} from './totp';
import {Button} from '../../components/ui/Button';
import {DesktopMenu, type DesktopMenuEntry} from '../../components/ui/DesktopMenu';
import {EmptyState} from '../../components/ui/EmptyState';

export interface GoogleVaultTabProps {
  accounts: GlobalGoogleAccount[];
  sandboxes: SandboxSummary[];
  onAddAccount: () => void;
  onEditAccount: (account: GlobalGoogleAccount) => void;
  onDeleteAccount: (account: GlobalGoogleAccount) => void;
  onLaunchReLoginInSandbox: (account: GlobalGoogleAccount, sandboxId: string) => void;
  onCreateSandboxWithAccount: (account: GlobalGoogleAccount) => void;
}

export function GoogleVaultTab({
  accounts,
  sandboxes,
  onAddAccount,
  onEditAccount,
  onDeleteAccount,
  onLaunchReLoginInSandbox,
  onCreateSandboxWithAccount,
}: GoogleVaultTabProps) {
  const [search, setSearch] = useState('');
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [totpCodes, setTotpCodes] = useState<Record<string, string>>({});
  const [otpSecondsLeft, setOtpSecondsLeft] = useState<number>(getTotpSecondsRemaining());
  const [reloginMenu, setReloginMenu] = useState<{
    account: GlobalGoogleAccount;
    x: number;
    y: number;
  } | null>(null);

  useEffect(() => {
    const withSecret = accounts.filter((a) => a.totpSecret.trim().length > 0);
    if (withSecret.length === 0) {
      setTotpCodes({});
      return;
    }
    let active = true;
    const tick = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        withSecret.map(async (acct) => {
          const code = await generateTotpCode(acct.totpSecret);
          if (code) next[acct.id] = code;
        })
      );
      if (active) {
        setTotpCodes(next);
        setOtpSecondsLeft(getTotpSecondsRemaining());
      }
    };
    tick();
    const interval = window.setInterval(tick, 1000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [accounts]);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard.writeText(value);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1400);
  };

  const filtered = accounts.filter((a) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      a.label.toLowerCase().includes(q) ||
      a.email.toLowerCase().includes(q) ||
      a.passkeyHint.toLowerCase().includes(q) ||
      a.notes.toLowerCase().includes(q)
    );
  });

  const reloginEntries: DesktopMenuEntry[] = reloginMenu
    ? [
        {
          type: 'header',
          id: 'relogin-header',
          label: `Re-login ${reloginMenu.account.email}`,
        },
        ...sandboxes.map((sbx) => ({
          id: `launch-${sbx.id}`,
          label: sbx.name,
          icon: (
            <span
              className="w-2 h-2 rounded-xs inline-block"
              style={{backgroundColor: sbx.accentColor}}
            />
          ),
          checked: sbx.globalAccountId === reloginMenu.account.id,
          onSelect: () => onLaunchReLoginInSandbox(reloginMenu.account, sbx.id),
        })),
        ...(sandboxes.length > 0 ? [{type: 'separator' as const, id: 'sep-new'}] : []),
        {
          id: 'create-linked-sbx',
          label: 'New Sandbox with this Google Account...',
          icon: <Plus className="w-3.5 h-3.5 text-blue-600" />,
          onSelect: () => onCreateSandboxWithAccount(reloginMenu.account),
        },
      ]
    : [];

  return (
    <div className="space-y-4">
      <div className="bg-white border border-[#DFE4EC] rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-md bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-semibold text-slate-900">
              Global Google &amp; Passkey Vault ({accounts.length})
            </div>
            <p className="text-[11px] text-slate-500">
              Shared globally for instant re-login across sandboxes; cookies, localStorage, and site data stay 100% isolated per sandbox.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Google accounts..."
              className="w-full h-8 pl-8 pr-7 text-xs rounded-md border border-[#D4DAE3] bg-[#F8F9FB] focus:bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Button variant="primary" size="md" onClick={onAddAccount}>
            <Plus className="w-3.5 h-3.5" />
            Add Google Account
          </Button>
        </div>
      </div>

      {accounts.length === 0 ? (
        <div className="flex justify-center pt-4">
          <EmptyState
            icon={<Fingerprint className="w-5 h-5" />}
            title="No global Google accounts saved yet"
            description="Store Google emails, passwords, passkey hints, and 2FA TOTP secrets once here to re-login inside any sandbox or OAuth popup."
            action={
              <Button variant="primary" onClick={onAddAccount}>
                <Plus className="w-4 h-4" />
                Add Google Account
              </Button>
            }
          />
        </div>
      ) : (
        <div className="bg-white border border-[#DFE4EC] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-[#F8F9FB] border-b border-[#DFE4EC] text-[11px] font-semibold text-slate-500">
                  <th className="py-2.5 px-4 whitespace-nowrap">Google Account</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Password</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Passkey / 2FA Setup</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Live 2FA Code</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Linked Sandboxes</th>
                  <th className="py-2.5 px-4 whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EBEEF3] text-xs">
                {filtered.map((acct) => {
                  const isRevealed = Boolean(revealedIds[acct.id]);
                  const code = totpCodes[acct.id];
                  const linkedSandboxes = sandboxes.filter((s) => s.globalAccountId === acct.id);
                  return (
                    <tr key={acct.id} className="hover:bg-[#F7F9FC] transition-colors">
                      <td className="py-2.5 px-4 select-text">
                        <div className="font-medium text-slate-900 truncate max-w-[200px]">
                          {acct.label}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-mono text-slate-600 mt-0.5">
                          <span className="truncate max-w-[180px]">{acct.email}</span>
                          <button
                            type="button"
                            onClick={() => handleCopy(`${acct.id}-email`, acct.email)}
                            title="Copy Google email"
                            className="text-slate-400 hover:text-slate-700 cursor-pointer"
                          >
                            {copiedKey === `${acct.id}-email` ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-2.5 px-4 font-mono text-slate-600 select-text whitespace-nowrap">
                        {acct.password ? (
                          <div className="flex items-center gap-1.5">
                            <span>{isRevealed ? acct.password : '••••••••••'}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({
                                  ...prev,
                                  [acct.id]: !prev[acct.id],
                                }))
                              }
                              title={isRevealed ? 'Hide password' : 'Show password'}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              {isRevealed ? (
                                <EyeOff className="w-3 h-3" />
                              ) : (
                                <Eye className="w-3 h-3" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleCopy(`${acct.id}-pw`, acct.password)}
                              title="Copy password"
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              {copiedKey === `${acct.id}-pw` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        ) : (
                          <span className="text-slate-400">Passkey only</span>
                        )}
                      </td>

                      <td className="py-2.5 px-4 max-w-[230px]">
                        <div className="flex items-center gap-1.5 text-slate-800 font-medium truncate">
                          <Fingerprint className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="truncate">
                            {PASSKEY_METHOD_LABELS[acct.passkeyMethod] || acct.passkeyMethod}
                          </span>
                        </div>
                        {acct.passkeyHint && (
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {acct.passkeyHint}
                          </div>
                        )}
                        {acct.recoveryCodes && (
                          <button
                            type="button"
                            onClick={() => handleCopy(`${acct.id}-rec`, acct.recoveryCodes)}
                            className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline mt-0.5 cursor-pointer"
                          >
                            {copiedKey === `${acct.id}-rec` ? 'Recovery copied' : 'Copy backup codes'}
                          </button>
                        )}
                      </td>

                      <td className="py-2.5 px-4 whitespace-nowrap">
                        {code ? (
                          <button
                            type="button"
                            onClick={() => handleCopy(`${acct.id}-otp`, code)}
                            title="Click to copy 6-digit TOTP code"
                            className="inline-flex items-center gap-1.5 font-mono tabular-nums font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>
                              {code.slice(0, 3)} {code.slice(3)}
                            </span>
                            <span className="text-[11px] font-normal text-slate-400">
                              ({otpSecondsLeft}s)
                            </span>
                            {copiedKey === `${acct.id}-otp` && (
                              <Check className="w-3 h-3 text-emerald-600" />
                            )}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-4 text-slate-600 max-w-[190px]">
                        {linkedSandboxes.length > 0 ? (
                          <span className="text-xs font-mono tabular-nums">
                            {linkedSandboxes.length} sandbox{linkedSandboxes.length > 1 ? 'es' : ''} (
                            {linkedSandboxes.map((s) => s.name).join(', ')})
                          </span>
                        ) : (
                          <span className="text-slate-400">Any sandbox</span>
                        )}
                      </td>

                      <td className="py-2.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={(e) => {
                              const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                              setReloginMenu({
                                account: acct,
                                x: rect.left,
                                y: rect.bottom + 4,
                              });
                            }}
                          >
                            <ExternalLink className="w-3 h-3" />
                            Re-Login
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onEditAccount(acct)}
                            title="Edit Google account & passkey"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => onDeleteAccount(acct)}
                            title="Delete from global vault"
                            className="text-red-600 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <DesktopMenu
        open={Boolean(reloginMenu)}
        x={reloginMenu?.x ?? 0}
        y={reloginMenu?.y ?? 0}
        width={260}
        entries={reloginEntries}
        onClose={() => setReloginMenu(null)}
      />
    </div>
  );
}
