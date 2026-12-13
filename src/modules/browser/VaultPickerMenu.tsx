import {useEffect, useState} from 'react';
import {Copy, KeyRound, ShieldCheck} from 'lucide-react';
import type {GlobalGoogleAccount, SandboxSummary} from '../../types/sandbox';
import {generateTotpCode, getTotpSecondsRemaining} from '../vault/totp';
import {DesktopMenu, type DesktopMenuEntry} from '../../components/ui/DesktopMenu';

export interface VaultPickerMenuProps {
  menuPos: {x: number; y: number} | null;
  sandbox: SandboxSummary;
  globalAccounts: GlobalGoogleAccount[];
  onClose: () => void;
  onAutoFillAccount: (email: string, password: string, notice: string) => void;
  onCopyOtp: (code: string) => void;
  onSaveToGlobalVault: (email: string, password: string, label: string) => void;
  onOpenGlobalVault: () => void;
}

export function VaultPickerMenu({
  menuPos,
  sandbox,
  globalAccounts,
  onClose,
  onAutoFillAccount,
  onCopyOtp,
  onSaveToGlobalVault,
  onOpenGlobalVault,
}: VaultPickerMenuProps) {
  const [otpCodes, setOtpCodes] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(getTotpSecondsRemaining());

  useEffect(() => {
    if (!menuPos) return;
    const withTotp = globalAccounts.filter((a) => a.totpSecret.trim().length > 0);
    if (withTotp.length === 0) return;
    let active = true;
    const refresh = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        withTotp.map(async (acct) => {
          const code = await generateTotpCode(acct.totpSecret);
          if (code) next[acct.id] = code;
        })
      );
      if (active) {
        setOtpCodes(next);
        setSecondsLeft(getTotpSecondsRemaining());
      }
    };
    refresh();
    const id = window.setInterval(refresh, 1000);
    return () => {
      active = false;
      window.clearInterval(id);
    };
  }, [menuPos, globalAccounts]);

  const entries: DesktopMenuEntry[] = [
    {
      type: 'header',
      id: 'vault-hdr',
      label: 'Global Google & Passkey Vault (Tab + OAuth Popups)',
    },
    ...(globalAccounts.length === 0
      ? [
          {
            id: 'vault-empty',
            label: 'No global Google accounts saved yet',
            disabled: true,
            onSelect: () => {},
          },
        ]
      : globalAccounts.flatMap((acct) => {
          const otp = otpCodes[acct.id];
          const items: DesktopMenuEntry[] = [
            {
              id: `fill-${acct.id}`,
              label: `Auto-Fill ${acct.label} (${acct.email})`,
              icon: <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />,
              checked: sandbox.globalAccountId === acct.id,
              onSelect: () => onAutoFillAccount(acct.email, acct.password, 'Google Filled'),
            },
          ];
          if (otp) {
            items.push({
              id: `otp-${acct.id}`,
              label: `Copy 2FA Code: ${otp.slice(0, 3)} ${otp.slice(3)} (${secondsLeft}s)`,
              icon: <Copy className="w-3.5 h-3.5 text-emerald-600" />,
              onSelect: () => onCopyOtp(otp),
            });
          }
          return items;
        })),
    {type: 'separator', id: 'vault-sep'},
    ...(sandbox.username
      ? [
          {
            id: 'save-current-global',
            label: `Save "${sandbox.username}" to Global Vault...`,
            icon: <KeyRound className="w-3.5 h-3.5 text-slate-600" />,
            onSelect: () =>
              onSaveToGlobalVault(sandbox.username, sandbox.password, sandbox.name),
          },
        ]
      : []),
    {
      id: 'open-global-vault',
      label: 'Manage Global Google & Passkey Vault...',
      icon: <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />,
      onSelect: onOpenGlobalVault,
    },
  ];

  return (
    <DesktopMenu
      open={Boolean(menuPos)}
      x={menuPos?.x ?? 0}
      y={menuPos?.y ?? 0}
      width={296}
      entries={entries}
      onClose={onClose}
    />
  );
}
