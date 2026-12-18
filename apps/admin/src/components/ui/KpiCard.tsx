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
        ? 'bg-cream text-dark-text border-accent-gold/70'
        : highlight === 'warning'
          ? 'bg-amber-50 text-dark-text border-accent-gold'
          : 'bg-white text-dark-text border-sage-green';

  const subtitleClass =
    highlight === 'forest' ? 'text-sage-green' : 'text-dark-text/65';
  const titleClass =
    highlight === 'forest' ? 'text-sage-green' : 'text-dark-text/70';

  return (
    <div
      className={`rounded-2xl border p-5 shadow-sm transition hover:shadow-md ${containerClass}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={`text-xs font-semibold uppercase tracking-wider ${titleClass}`}>
            {title}
          </p>
          <p className="mt-2 text-2xl font-bold tracking-tight">{value}</p>
          {subtitle ? (
            <p className={`mt-1 text-xs ${subtitleClass}`}>{subtitle}</p>
          ) : null}
        </div>
        {icon ? (
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              highlight === 'forest'
                ? 'bg-primary-green text-accent-gold'
                : 'bg-sage-green/70 text-forest-green'
            }`}
          >
            {icon}
          </div>
        ) : null}
      </div>
    </div>
  );
}
