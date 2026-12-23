import React from 'react';
import { Search, X } from 'lucide-react';

export interface FilterToolbarProps {
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
  actions?: React.ReactNode;
  activeFiltersCount?: number;
  onResetFilters?: () => void;
  summaryText?: React.ReactNode;
  className?: string;
}

export const FilterToolbar: React.FC<FilterToolbarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Buscar...',
  children,
  actions,
  activeFiltersCount = 0,
  onResetFilters,
  summaryText,
  className = '',
}) => {
  return (
    <div
      className={`bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 ${className}`.trim()}
    >
      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
        {onSearchChange !== undefined && (
          <div className="relative min-w-[200px] flex-1 sm:flex-initial sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="w-full pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder-slate-500 focus:outline-none focus:border-teal-600 focus:ring-1 focus:ring-teal-600"
            />
            {searchValue && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-800"
                aria-label="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {children}

        {activeFiltersCount > 0 && onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg transition-colors tabular-nums"
          >
            <X className="w-3 h-3" />
            <span>Limpiar ({activeFiltersCount})</span>
          </button>
        )}
      </div>

      {(summaryText || actions) && (
        <div className="flex items-center justify-between lg:justify-end gap-2.5 shrink-0">
          {summaryText && (
            <span className="text-xs text-slate-600 font-medium tabular-nums">
              {summaryText}
            </span>
          )}
          {actions}
        </div>
      )}
    </div>
  );
};
