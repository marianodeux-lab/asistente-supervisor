import React from 'react';

export interface SurfaceCardProps {
  children: React.ReactNode;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ReactNode;
  actions?: React.ReactNode;
  variant?: 'white' | 'subtle';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  className?: string;
}

const PADDING_MAP: Record<NonNullable<SurfaceCardProps['padding']>, string> = {
  none: '',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6',
};

export const SurfaceCard: React.FC<SurfaceCardProps> = ({
  children,
  title,
  subtitle,
  icon,
  actions,
  variant = 'white',
  padding = 'md',
  className = '',
}) => {
  const bgClass = variant === 'white' ? 'bg-white' : 'bg-slate-50';
  const hasHeader = Boolean(title || subtitle || icon || actions);

  return (
    <section
      className={`${bgClass} border border-slate-200/90 rounded-xl shadow-xs ${className}`.trim()}
    >
      {hasHeader && (
        <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-5 py-3.5 border-b border-slate-200/80">
          <div className="flex items-start sm:items-center gap-2.5 min-w-0">
            {icon && (
              <div className="p-2 rounded-lg bg-slate-100 text-slate-700 border border-slate-200/80 shrink-0">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              {title && (
                <h3 className="text-sm font-semibold text-slate-900 leading-snug">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                  {subtitle}
                </p>
              )}
            </div>
          </div>
          {actions && (
            <div className="flex items-center gap-2 shrink-0 flex-wrap">
              {actions}
            </div>
          )}
        </header>
      )}
      <div className={PADDING_MAP[padding]}>{children}</div>
    </section>
  );
};
