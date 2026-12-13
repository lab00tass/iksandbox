import {
  Check,
  Copy,
  CopyPlus,
  Database,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Moon,
  Play,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type {Translations} from '../../config/i18n';
import type {GlobalGoogleAccount, SandboxSummary} from '../../types/sandbox';
import {formatBytes, formatProxyDisplay, formatRelativeTime} from '../sandboxes/SandboxApi';
import {Button} from '../../components/ui/Button';

export interface SandboxTableRowProps {
  sbx: SandboxSummary;
  copy: Translations;
  isChecked: boolean;
  isOpen: boolean;
  isSleeping: boolean;
  isRevealed: boolean;
  copiedKey: string | null;
  linkedGoogle?: GlobalGoogleAccount;
  onToggleSelect: (id: string) => void;
  onToggleReveal: (id: string) => void;
  onCopy: (key: string, value: string) => void;
  onOpenSandbox: (id: string) => void;
  onSleepSandbox: (id: string) => Promise<void>;
  onWakeSandbox: (id: string) => void;
  onInspectSandbox: (id: string) => void;
  onCloneSandbox: (sandbox: SandboxSummary) => void;
  onEditSandbox: (sandbox: SandboxSummary) => void;
  onRequestDelete: (sandbox: SandboxSummary) => void;
}

export function SandboxTableRow({
  sbx,
  copy,
  isChecked,
  isOpen,
  isSleeping,
  isRevealed,
  copiedKey,
  linkedGoogle,
  onToggleSelect,
  onToggleReveal,
  onCopy,
  onOpenSandbox,
  onSleepSandbox,
  onWakeSandbox,
  onInspectSandbox,
  onCloneSandbox,
  onEditSandbox,
  onRequestDelete,
}: SandboxTableRowProps) {
  return (
    <tr className={`transition-colors ${isChecked ? 'bg-blue-50/40' : 'hover:bg-[#F7F9FC]'}`}>
      <td className="py-2.5 pl-3.5 pr-2">
        <input
          type="checkbox"
          checked={isChecked}
          onChange={() => onToggleSelect(sbx.id)}
          aria-label={`Select ${sbx.name}`}
          className="rounded border-slate-300 cursor-pointer"
        />
      </td>
      <td className="py-2.5 px-3">
        <div className="flex items-center gap-2.5">
          <span
            className="w-2 h-2 rounded-xs shrink-0"
            style={{backgroundColor: sbx.accentColor}}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <div className="font-medium text-slate-900 truncate max-w-[180px]">{sbx.name}</div>
            <div className="text-[11px] text-slate-500">{sbx.group}</div>
          </div>
        </div>
      </td>

      <td className="py-2.5 px-3 whitespace-nowrap">
        {isSleeping ? (
          <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
            <Moon className="w-3 h-3" />
            Sleeping
          </span>
        ) : isOpen ? (
          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
            <Play className="w-3 h-3" />
            Awake
          </span>
        ) : (
          <span className="text-slate-400">Closed</span>
        )}
      </td>

      <td className="py-2.5 px-3 font-mono text-xs text-slate-700 max-w-[200px] select-text">
        <div className="truncate">{sbx.targetUrl}</div>
        <div
          className={`text-[11px] truncate mt-0.5 ${
            sbx.proxyUrl ? 'text-emerald-700' : 'text-slate-400'
          }`}
        >
          {formatProxyDisplay(sbx.proxyUrl)}
        </div>
      </td>

      <td className="py-2.5 px-3 select-text">
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-800">
            {linkedGoogle && (
              <span title={`Linked Global Google: ${linkedGoogle.email}`}>
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600 shrink-0" />
              </span>
            )}
            <span className="truncate max-w-[150px]">
              {sbx.username || linkedGoogle?.email || '—'}
            </span>
            {(sbx.username || linkedGoogle?.email) && (
              <button
                type="button"
                onClick={() => onCopy(`${sbx.id}-u`, sbx.username || linkedGoogle?.email || '')}
                title="Copy username"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {copiedKey === `${sbx.id}-u` ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            )}
          </div>
          {sbx.password && (
            <div className="flex items-center gap-1.5 text-xs font-mono text-slate-500">
              <span>{isRevealed ? sbx.password : '••••••••••'}</span>
              <button
                type="button"
                onClick={() => onToggleReveal(sbx.id)}
                title={isRevealed ? 'Hide password' : 'Show password'}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {isRevealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
              <button
                type="button"
                onClick={() => onCopy(`${sbx.id}-p`, sbx.password)}
                title="Copy password"
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {copiedKey === `${sbx.id}-p` ? (
                  <Check className="w-3 h-3 text-emerald-600" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
            </div>
          )}
        </div>
      </td>

      <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-slate-600 whitespace-nowrap">
        {sbx.cookieCount} {copy.cookiesLabel} · {sbx.localStorageCount + sbx.sessionStorageCount}{' '}
        keys · {formatBytes(sbx.cacheSizeBytes)}
      </td>

      <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-right text-slate-500 whitespace-nowrap">
        {formatRelativeTime(sbx.lastActiveAt)}
      </td>

      <td className="py-2.5 px-4 text-right whitespace-nowrap">
        <div className="inline-flex items-center justify-end gap-1">
          <Button size="sm" variant="secondary" onClick={() => onOpenSandbox(sbx.id)}>
            <ExternalLink className="w-3 h-3" />
            {copy.openWindow}
          </Button>
          {isOpen &&
            (isSleeping ? (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onWakeSandbox(sbx.id)}
                title="Wake tab"
              >
                <Play className="w-3.5 h-3.5 text-blue-600" />
              </Button>
            ) : (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => onSleepSandbox(sbx.id)}
                title="Sleep tab to free RAM"
              >
                <Moon className="w-3.5 h-3.5 text-amber-600" />
              </Button>
            ))}
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onInspectSandbox(sbx.id)}
            title={copy.inspectData}
          >
            <Database className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onCloneSandbox(sbx)}
            title="Clone for another account"
          >
            <CopyPlus className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onEditSandbox(sbx)}
            title={copy.editSandbox}
          >
            <Edit3 className="w-3.5 h-3.5" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onRequestDelete(sbx)}
            title="Delete permanently"
            className="text-red-600 hover:text-red-700 hover:bg-red-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </Button>
        </div>
      </td>
    </tr>
  );
}
