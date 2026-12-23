import React from 'react';
import { SemanticTone } from './StatusBadge';

export interface KpiStatCardProps {
  label: string;
  value: string | number;
  helper?: React.ReactNode;
  icon?: React.ReactNode;
  tone?: SemanticTone;
  badge?: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
  className?: string;
}

const ACCENT_STRIP: Record<SemanticTone, { border: string; iconBox: string; valueText: string }> = {
  neutral: {
    border: 'border-slate-200',
    iconBox: 'bg-slate-100 text-slate-700 border-slate-200',
    valueText: 'text-slate-900',
  },
  accent: {
    border: 'border-teal-200',
    iconBox: 'bg-teal-50 text-teal-700 border-teal-200',
    valueText: 'text-teal-800',
  },
  critical: {
    border: 'border-rose-200',
    iconBox: 'bg-rose-50 text-rose-700 border-rose-200',
    valueText: 'text-rose-700',
  },
  warning: {
    border: 'border-amber-200',
    iconBox: 'bg-amber-50 text-amber-700 border-amber-200',
    valueText: 'text-amber-800',
  },
  success: {
    border: 'border-emerald-200',
    iconBox: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    valueText: 'text-emerald-800',
  },
  info: {
    border: 'border-sky-200',
    iconBox: 'bg-sky-50 text-sky-700 border-sky-200',
    valueText: 'text-sky-800',
  },
};

export const KpiStatCard: React.FC<KpiStatCardProps> = ({
  label,
  value,
  helper,
  icon,
  tone = 'neutral',
  badge,
  onClick,
  active = false,
  className = '',
}) => {
  const palette = ACCENT_STRIP[tone];
  const interactiveClass = onClick
    ? 'cursor-pointer hover:bg-slate-50 transition-colors text-left w-full'
    : '';
  const ringClass = active ? 'ring-2 ring-teal-600 border-teal-600' : palette.border;

  const Wrapper = onClick ? 'button' : 'div';

  return (
    <Wrapper
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={`bg-white border ${ringClass} rounded-xl p-4 shadow-xs flex flex-col justify-between gap-2 ${interactiveClass} ${className}`.trim()}
    >
      <div className="flex items-start justify-between gap-2 w-full">
        <span className="text-xs font-medium text-slate-600 leading-tight">{label}</span>
        {icon && (
          <span className={`p-1.5 rounded-lg border shrink-0 ${palette.iconBox}`}>
            {icon}
          </span>
        )}
      </div>

      <div className="flex items-baseline justify-between gap-2 w-full">
        <span className={`text-2xl font-bold tracking-tight tabular-nums ${palette.valueText}`}>
          {value}
        </span>
        {badge && <div className="shrink-0">{badge}</div>}
      </div>

      {helper && (
        <div className="text-[11px] text-slate-500 leading-snug tabular-nums">
          {helper}
        </div>
      )}
    </Wrapper>
  );
};
