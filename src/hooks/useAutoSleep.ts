import {useEffect} from 'react';
import type {ModuleId} from '../types/sandbox';

export interface UseAutoSleepParams {
  autoSleepMinutes: number;
  openSandboxIds: string[];
  activeSandboxId: string | null;
  activeModule: ModuleId;
  sleepingSandboxIds: string[];
  lastViewedAtMap: Record<string, number>;
  onSleepSandbox: (id: string) => Promise<void>;
}

export function useAutoSleep({
  autoSleepMinutes,
  openSandboxIds,
  activeSandboxId,
  activeModule,
  sleepingSandboxIds,
  lastViewedAtMap,
  onSleepSandbox,
}: UseAutoSleepParams) {
  useEffect(() => {
    if (autoSleepMinutes <= 0) return;
    const thresholdMs = autoSleepMinutes * 60_000;
    const interval = window.setInterval(() => {
      const now = Date.now();
      for (const id of openSandboxIds) {
        if (id === activeSandboxId && activeModule === 'browser-workspace') {
          lastViewedAtMap[id] = now;
          continue;
        }
        if (sleepingSandboxIds.includes(id)) continue;
        const lastActive = lastViewedAtMap[id] ?? now;
        if (now - lastActive >= thresholdMs) {
          onSleepSandbox(id);
        }
      }
    }, 15_000);
    return () => window.clearInterval(interval);
  }, [
    autoSleepMinutes,
    openSandboxIds,
    activeSandboxId,
    activeModule,
    sleepingSandboxIds,
    lastViewedAtMap,
    onSleepSandbox,
  ]);
}
