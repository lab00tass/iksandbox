import React, {useEffect, useRef} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {Check} from 'lucide-react';

export type DesktopMenuEntry =
  | {
      type: 'header';
      id: string;
      label: string;
    }
  | {
      type: 'separator';
      id: string;
    }
  | {
      type?: 'item';
      id: string;
      label: string;
      icon?: React.ReactNode;
      shortcut?: string;
      checked?: boolean;
      danger?: boolean;
      disabled?: boolean;
      onSelect: () => void;
    };

export interface DesktopMenuProps {
  open: boolean;
  x: number;
  y: number;
  width?: number;
  entries: DesktopMenuEntry[];
  onClose: () => void;
}

export function DesktopMenu({
  open,
  x,
  y,
  width = 224,
  entries,
  onClose,
}: DesktopMenuProps) {
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && menuRef.current.contains(e.target as Node)) return;
      onClose();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('blur', onClose);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('blur', onClose);
    };
  }, [open, onClose]);

  const maxLeft = typeof window !== 'undefined' ? Math.max(8, window.innerWidth - width - 8) : x;
  const clampedX = Math.max(8, Math.min(x, maxLeft));
  const estimatedHeight = entries.length * 30 + 16;
  const maxTop =
    typeof window !== 'undefined' ? Math.max(8, window.innerHeight - estimatedHeight - 8) : y;
  const clampedY = Math.max(8, Math.min(y, maxTop));

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          ref={menuRef}
          initial={{opacity: 0, y: -4, scale: 0.98}}
          animate={{opacity: 1, y: 0, scale: 1}}
          exit={{opacity: 0, y: -3, scale: 0.98}}
          transition={{duration: 0.11, ease: [0.16, 1, 0.3, 1]}}
          style={{left: clampedX, top: clampedY, width}}
          onContextMenu={(e) => e.preventDefault()}
          role="menu"
          className="fixed z-50 py-1.5 px-1.5 bg-white border border-[#CFD5DF] rounded-lg shadow-[0_12px_32px_-8px_rgba(15,23,42,0.22)] select-none"
        >
          {entries.map((entry) => {
            if (entry.type === 'separator') {
              return <div key={entry.id} className="my-1 border-t border-[#E6EAF0]" />;
            }
            if (entry.type === 'header') {
              return (
                <div
                  key={entry.id}
                  className="px-2.5 py-1 text-[11px] font-medium text-slate-400 truncate"
                >
                  {entry.label}
                </div>
              );
            }
            return (
              <button
                key={entry.id}
                type="button"
                role="menuitem"
                disabled={entry.disabled}
                onClick={() => {
                  entry.onSelect();
                  onClose();
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors text-left cursor-pointer disabled:opacity-40 disabled:pointer-events-none ${
                  entry.danger
                    ? 'text-red-600 hover:bg-red-50'
                    : 'text-slate-700 hover:bg-[#F0F4FA] hover:text-slate-900'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className="w-3.5 h-3.5 flex items-center justify-center shrink-0">
                    {entry.checked ? (
                      <Check className="w-3.5 h-3.5 text-blue-600" />
                    ) : (
                      entry.icon || null
                    )}
                  </span>
                  <span className="truncate font-medium">{entry.label}</span>
                </span>
                {entry.shortcut && (
                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                    {entry.shortcut}
                  </span>
                )}
              </button>
            );
          })}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
