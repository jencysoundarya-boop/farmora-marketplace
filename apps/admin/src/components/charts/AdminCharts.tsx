'use client';

import { formatInr } from '@/lib/format';

export function BarMetricChart({
  title,
  subtitle,
  data,
  valueFormatter = (v) => formatInr(v),
}: {
  title: string;
  subtitle?: string;
  data: Array<{ label: string; value: number; secondary?: string }>;
  valueFormatter?: (v: number) => string;
}) {
  const maxVal = Math.max(1, ...data.map((d) => d.value));

  return (
    <div className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-forest-green">{title}</h3>
          {subtitle ? (
            <p className="text-xs text-dark-text/65">{subtitle}</p>
          ) : null}
        </div>
      </div>

      {data.length === 0 ? (
        <div className="flex h-48 items-center justify-center rounded-xl bg-cream text-xs text-dark-text/60">
          No activity recorded in this window yet.
        </div>
      ) : (
        <div className="flex h-52 items-end gap-2 overflow-x-auto pb-2 pt-6">
          {data.map((bar) => {
            const pct = Math.max(4, Math.round((bar.value / maxVal) * 100));
            return (
              <div
                key={bar.label}
                className="group flex min-w-[40px] flex-1 flex-col items-center justify-end gap-1.5"
              >
                <span className="text-[10px] font-semibold text-forest-green opacity-80 group-hover:opacity-100">
                  {valueFormatter(bar.value)}
                </span>
                <div className="flex h-36 w-full max-w-[34px] items-end rounded-lg bg-light-bg p-1">
                  <div
                    style={{ height: `${pct}%` }}
                    className="w-full rounded-md bg-gradient-to-t from-forest-green to-primary-green transition-all group-hover:from-primary-green group-hover:to-accent-gold"
                    title={`${bar.label}: ${valueFormatter(bar.value)}${bar.secondary ? ` (${bar.secondary})` : ''}`}
                  />
                </div>
                <span className="text-[10px] font-medium text-dark-text/75">
                  {bar.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function HorizontalRankChart({
  title,
  subtitle,
  items,
}: {
  title: string;
  subtitle?: string;
  items: Array<{
    id: string;
    label: string;
    valueLabel: string;
    meta?: string;
    value: number;
  }>;
}) {
  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
      <div className="mb-4">
        <h3 className="text-base font-bold text-forest-green">{title}</h3>
        {subtitle ? (
          <p className="text-xs text-dark-text/65">{subtitle}</p>
        ) : null}
      </div>

      {items.length === 0 ? (
        <div className="flex h-36 items-center justify-center rounded-xl bg-cream text-xs text-dark-text/60">
          No performance records available yet.
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => {
            const widthPct = Math.max(6, Math.round((item.value / maxVal) * 100));
            return (
              <div key={item.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="truncate font-semibold text-dark-text">
                    {item.label}
                  </span>
                  <span className="shrink-0 font-bold text-forest-green">
                    {item.valueLabel}
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-light-bg">
                  <div
                    style={{ width: `${widthPct}%` }}
                    className="h-full rounded-full bg-primary-green"
                  />
                </div>
                {item.meta ? (
                  <p className="text-[11px] text-dark-text/60">{item.meta}</p>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
