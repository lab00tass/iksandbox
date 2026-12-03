import React from 'react';

export interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  hint?: string;
}

export function EmptyState({icon, title, description, action, hint}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-8 border border-[#DFE4EC] rounded-xl bg-white shadow-2xs max-w-md w-full">
      <div className="w-11 h-11 rounded-lg bg-[#F1F4F9] border border-[#E2E7F0] text-slate-600 flex items-center justify-center mb-4">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-slate-900 mb-1.5">
        {title}
      </h3>
      <p className="text-xs text-slate-500 max-w-sm leading-relaxed mb-5">
        {description}
      </p>
      {action}
      {hint && (
        <p className="mt-4 text-[11px] font-mono text-slate-400">
          {hint}
        </p>
      )}
    </div>
  );
}
