'use client';

import type { ReactNode } from 'react';

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  highlight = 'default',
}: {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: ReactNode;
  highlight?: 'default' | 'forest' | 'gold' | 'warning';
}) {
  const containerClass =
    highlight === 'forest'
      ? 'bg-forest-green text-white border-forest-green'
      : highlight === 'gold'
        ? 'bg-[#FFFDF0] text-dark-text border-accent-gold'
        : highlight === 'warning'
          ? 'bg-warning-yellow text-dark-text border-accent-gold'
          : 'bg-white text-dark-text border-border-grey';

  const subtitleClass =
    highlight === 'forest' ? 'text-white/85' : 'text-secondary-text';
  const titleClass =
    highlight === 'forest' ? 'text-white/80' : 'text-secondary-text';

  return (
    <div
      className={`rounded-2xl border p-5 shadow-xs transition hover:shadow-sm ${containerClass}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-[11px] font-bold uppercase tracking-wider ${titleClass}`}>
            {title}
          </p>
          <p className="mt-2 truncate text-2xl font-extrabold tracking-tight">
            {value}
          </p>
          {subtitle ? (
            <p className={`mt-1 text-xs ${subtitleClass}`}>{subtitle}</p>
          ) : null}
        </div>
        {icon ? (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              highlight === 'forest'
                ? 'bg-white/15 text-accent-gold'
                : highlight === 'gold' || highlight === 'warning'
                  ? 'bg-accent-gold text-dark-text'
                  : 'bg-sage-green text-forest-green'
            }`}
          >
            {icon}
          </div>
        ) : null}
      </div>
    </div>
  );
}
