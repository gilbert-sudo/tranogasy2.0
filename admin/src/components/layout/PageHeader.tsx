import React from 'react';
import { Sparkles } from 'lucide-react';

interface PageHeaderProps {
  badge?: string;
  subtitle?: string;
  title: string;
  description?: string;
  actions?: React.ReactNode;
}

export default function PageHeader({
  badge,
  subtitle,
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <div className="sticky top-[68px] z-30 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-xl py-4 -mx-4 px-4 sm:-mx-5 sm:px-5 lg:-mx-6 lg:px-6 2xl:-mx-10 2xl:px-10 border-b border-slate-200/60 dark:border-slate-800/60 transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
      <div>
        {(badge || subtitle) && (
          <div className="flex items-center gap-2 mb-1">
            {badge && (
              <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-brand-green text-white">
                <Sparkles size={11} />
                {badge}
              </span>
            )}
            {subtitle && (
              <span className="text-xs font-semibold text-slate-400">
                • {subtitle}
              </span>
            )}
          </div>
        )}
        <h1 className="text-2xl md:text-3xl font-display font-black text-slate-900 dark:text-white tracking-tight">
          {title}
        </h1>
        {description && (
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {description}
          </p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {actions}
        </div>
      )}
    </div>
  );
}
