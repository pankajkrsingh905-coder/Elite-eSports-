import type { ReactNode } from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="bg-[#111318] border border-zinc-800/80 rounded-2xl p-8 text-center flex flex-col items-center gap-3">
      <div className="w-11 h-11 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 flex items-center justify-center">
        {icon}
      </div>
      <div className="space-y-1 max-w-xs">
        <h3 className="text-base font-semibold text-zinc-100">{title}</h3>
        <p className="text-xs text-zinc-400 leading-relaxed">{description}</p>
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}
