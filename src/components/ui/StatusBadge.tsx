import React from 'react';

export type SemanticTone = 'neutral' | 'accent' | 'critical' | 'warning' | 'success' | 'info';

export interface StatusBadgeProps {
  children: React.ReactNode;
  tone?: SemanticTone;
  icon?: React.ReactNode;
  dot?: boolean;
  size?: 'xs' | 'sm';
  className?: string;
}

const TONE_STYLES: Record<SemanticTone, { pill: string; dot: string }> = {
  neutral: {
    pill: 'bg-slate-100 text-slate-700 border-slate-300',
    dot: 'bg-slate-500',
  },
  accent: {
    pill: 'bg-teal-50 text-teal-800 border-teal-200',
    dot: 'bg-teal-600',
  },
  critical: {
    pill: 'bg-rose-50 text-rose-700 border-rose-200',
    dot: 'bg-rose-600',
  },
  warning: {
    pill: 'bg-amber-50 text-amber-800 border-amber-200',
    dot: 'bg-amber-600',
  },
  success: {
    pill: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  info: {
    pill: 'bg-sky-50 text-sky-800 border-sky-200',
    dot: 'bg-sky-600',
  },
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  children,
  tone = 'neutral',
  icon,
  dot = false,
  size = 'xs',
  className = '',
}) => {
  const style = TONE_STYLES[tone];
  const sizeClass =
    size === 'xs'
      ? 'text-[11px] px-2 py-0.5 gap-1'
      : 'text-xs px-2.5 py-1 gap-1.5';

  return (
    <span
      className={`inline-flex items-center font-semibold rounded-md border tabular-nums ${style.pill} ${sizeClass} ${className}`.trim()}
    >
      {dot && <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />}
      {icon && <span className="shrink-0 flex items-center">{icon}</span>}
      <span>{children}</span>
    </span>
  );
};
