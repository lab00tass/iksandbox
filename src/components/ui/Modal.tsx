import React, {useEffect} from 'react';
import {AnimatePresence, motion} from 'motion/react';
import {X} from 'lucide-react';

export interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidthClass?: string;
}

export function Modal({
  open,
  title,
  onClose,
  children,
  maxWidthClass = 'max-w-lg',
}: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.14, ease: [0.16, 1, 0.3, 1]}}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/35 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={title}
        >
          <motion.div
            initial={{opacity: 0, scale: 0.97, y: 6}}
            animate={{opacity: 1, scale: 1, y: 0}}
            exit={{opacity: 0, scale: 0.97, y: 4}}
            transition={{duration: 0.15, ease: [0.16, 1, 0.3, 1]}}
            className={`w-full ${maxWidthClass} bg-white border border-[#CFD5DF] rounded-xl shadow-[0_24px_48px_-12px_rgba(15,23,42,0.22)] overflow-hidden`}
          >
            <div className="flex items-center justify-between px-5 py-3.5 bg-[#F7F8FA] border-b border-[#E2E6EC]">
              <h2 className="text-sm font-semibold text-slate-900 truncate">
                {title}
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close dialog"
                className="w-7 h-7 rounded-md flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 max-h-[82vh] overflow-y-auto bg-white">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
