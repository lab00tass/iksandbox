import {Database, Moon, Play} from 'lucide-react';
import type {SandboxSummary} from '../../types/sandbox';
import {Button} from '../../components/ui/Button';

export interface SleepingTabViewProps {
  sandbox: SandboxSummary;
  onWake: (sandboxId: string) => void;
  onInspect: (sandboxId: string) => void;
}

export function SleepingTabView({sandbox, onWake, onInspect}: SleepingTabViewProps) {
  return (
    <div className="w-full h-full flex items-center justify-center p-6 bg-[#F6F7FA]">
      <div className="max-w-md w-full bg-white border border-[#DFE4EC] rounded-xl p-6 text-center shadow-2xs space-y-4">
        <div className="w-11 h-11 rounded-lg bg-amber-50 text-amber-600 border border-amber-200 mx-auto flex items-center justify-center">
          <Moon className="w-5 h-5" />
        </div>
        <div className="space-y-1.5">
          <div className="flex items-center justify-center gap-2">
            <span
              className="w-2 h-2 rounded-xs shrink-0"
              style={{backgroundColor: sandbox.accentColor}}
            />
            <h3 className="text-base font-semibold text-slate-900">{sandbox.name}</h3>
          </div>
          <p className="text-xs font-medium text-amber-700">Tab Sleeping — Memory Freed</p>
          <p className="text-xs text-slate-500 leading-relaxed">
            The WebView2 process for this tab was suspended to free RAM. Your{' '}
            <span className="font-mono font-medium tabular-nums text-slate-700">
              {sandbox.cookieCount}
            </span>{' '}
            cookies and login session remain permanently saved.
          </p>
          <p className="text-[11px] font-mono text-slate-400 truncate pt-1">
            {sandbox.currentUrl || sandbox.targetUrl}
          </p>
        </div>
        <div className="pt-1 flex items-center justify-center gap-2.5">
          <Button variant="primary" onClick={() => onWake(sandbox.id)}>
            <Play className="w-3.5 h-3.5" />
            Wake Tab
          </Button>
          <Button variant="secondary" onClick={() => onInspect(sandbox.id)}>
            <Database className="w-3.5 h-3.5" />
            Inspect Data
          </Button>
        </div>
      </div>
    </div>
  );
}
