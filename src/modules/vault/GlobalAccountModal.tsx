import React, {useEffect, useState} from 'react';
import {Eye, EyeOff, Fingerprint, KeyRound, ShieldCheck} from 'lucide-react';
import type {CreateGlobalAccountInput, GlobalGoogleAccount, PasskeyMethod} from '../../types/sandbox';
import {PASSKEY_METHOD_LABELS} from './GlobalVaultApi';
import {generateTotpCode, getTotpSecondsRemaining} from './totp';
import {Button} from '../../components/ui/Button';
import {Modal} from '../../components/ui/Modal';

export interface GlobalAccountModalProps {
  open: boolean;
  editingAccount: GlobalGoogleAccount | null;
  prefillEmail?: string;
  prefillPassword?: string;
  prefillLabel?: string;
  onClose: () => void;
  onSubmit: (input: CreateGlobalAccountInput) => Promise<void>;
}

const INPUT_CLASS =
  'w-full h-8 px-2.5 text-xs rounded-md border border-[#CFD5DF] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500';

export function GlobalAccountModal({
  open,
  editingAccount,
  prefillEmail = '',
  prefillPassword = '',
  prefillLabel = '',
  onClose,
  onSubmit,
}: GlobalAccountModalProps) {
  const [label, setLabel] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passkeyMethod, setPasskeyMethod] = useState<PasskeyMethod>('passkey-windows-hello');
  const [passkeyHint, setPasskeyHint] = useState('');
  const [totpSecret, setTotpSecret] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState('');
  const [notes, setNotes] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [otpRemaining, setOtpRemaining] = useState(30);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    if (editingAccount) {
      setLabel(editingAccount.label);
      setEmail(editingAccount.email);
      setPassword(editingAccount.password);
      setPasskeyMethod(editingAccount.passkeyMethod || 'passkey-windows-hello');
      setPasskeyHint(editingAccount.passkeyHint || '');
      setTotpSecret(editingAccount.totpSecret || '');
      setRecoveryCodes(editingAccount.recoveryCodes || '');
      setNotes(editingAccount.notes || '');
    } else {
      setLabel(prefillLabel);
      setEmail(prefillEmail);
      setPassword(prefillPassword);
      setPasskeyMethod('passkey-windows-hello');
      setPasskeyHint('');
      setTotpSecret('');
      setRecoveryCodes('');
      setNotes('');
    }
    setShowPassword(false);
    setError('');
  }, [open, editingAccount, prefillEmail, prefillPassword, prefillLabel]);

  useEffect(() => {
    if (!open || !totpSecret.trim()) {
      setPreviewOtp(null);
      return;
    }
    let active = true;
    const refreshOtp = async () => {
      const code = await generateTotpCode(totpSecret);
      if (active) {
        setPreviewOtp(code);
        setOtpRemaining(getTotpSecondsRemaining());
      }
    };
    refreshOtp();
    const timer = window.setInterval(refreshOtp, 1000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [open, totpSecret]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      setError('Google email or account username is required.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSubmit({
        id: editingAccount?.id,
        label: label.trim() || email.trim(),
        email: email.trim(),
        password,
        passkeyMethod,
        passkeyHint: passkeyHint.trim(),
        totpSecret: totpSecret.replace(/\s+/g, '').toUpperCase(),
        recoveryCodes: recoveryCodes.trim(),
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save Google account');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title={editingAccount ? 'Edit Global Google Account & Passkey' : 'Save Google Account to Global Vault'}
      onClose={onClose}
      maxWidthClass="max-w-xl"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div className="flex items-start gap-2.5 p-2.5 rounded-md bg-blue-50 border border-blue-200 text-xs text-blue-800">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
          <span>
            Stored globally across SandVault so you can re-login in any sandbox or OAuth popup while keeping each sandbox&apos;s cookies and site data completely separate.
          </span>
        </div>

        {error && (
          <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Account Alias / Label
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Primary Google Workspace"
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Google Email / Sign-In ID
            </label>
            <input
              type="text"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="user@gmail.com"
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Google Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Account password"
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

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Passkey / 2FA Method
            </label>
            <select
              value={passkeyMethod}
              onChange={(e) => setPasskeyMethod(e.target.value as PasskeyMethod)}
              className={INPUT_CLASS}
            >
              {(Object.keys(PASSKEY_METHOD_LABELS) as PasskeyMethod[]).map((method) => (
                <option key={method} value={method}>
                  {PASSKEY_METHOD_LABELS[method]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600 mb-1">
              <Fingerprint className="w-3 h-3 text-slate-500" />
              Passkey Device / Security Key Hint
            </label>
            <input
              type="text"
              value={passkeyHint}
              onChange={(e) => setPasskeyHint(e.target.value)}
              placeholder="e.g. ThinkPad Windows Hello or YubiKey 5C"
              className={INPUT_CLASS}
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="flex items-center gap-1 text-[11px] font-medium text-slate-600">
                <KeyRound className="w-3 h-3 text-slate-500" />
                2FA Authenticator Secret (Base32)
              </label>
              {previewOtp && (
                <span className="text-[11px] font-mono tabular-nums font-semibold text-emerald-700">
                  {previewOtp.slice(0, 3)} {previewOtp.slice(3)} ({otpRemaining}s)
                </span>
              )}
            </div>
            <input
              type="text"
              value={totpSecret}
              onChange={(e) => setTotpSecret(e.target.value)}
              placeholder="Optional — JBSWY3DPEHPK3PXP"
              className={`${INPUT_CLASS} font-mono`}
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Google Backup Recovery Codes (Optional)
          </label>
          <textarea
            rows={2}
            value={recoveryCodes}
            onChange={(e) => setRecoveryCodes(e.target.value)}
            placeholder="8-digit backup codes for emergency re-login..."
            className="w-full p-2.5 text-xs font-mono rounded-md border border-[#CFD5DF] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">
            Passkey &amp; Re-Login Notes
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes about linked workspaces, passkey PIN reminder, or OAuth rules..."
            className="w-full p-2.5 text-xs rounded-md border border-[#CFD5DF] bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E6EAF0]">
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Saving...' : editingAccount ? 'Save Global Account' : 'Add to Global Vault'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
