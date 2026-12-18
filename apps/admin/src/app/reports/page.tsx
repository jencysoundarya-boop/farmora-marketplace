'use client';

import { useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { useAdminReport } from '@/hooks/useAdminQueries';
import { downloadCsv } from '@/lib/format';
import type { ReportType } from '@/types/admin';

const REPORT_TABS: Array<{ key: ReportType; label: string }> = [
  { key: 'sales', label: 'Sales Report' },
  { key: 'orders', label: 'Order Report' },
  { key: 'farmers', label: 'Farmer Performance' },
  { key: 'customers', label: 'Customer Report' },
  { key: 'inventory', label: 'Inventory Report' },
  { key: 'deliveries', label: 'Delivery Report' },
  { key: 'cod', label: 'COD Collection Report' },
];

export default function ReportsPage() {
  const [type, setType] = useState<ReportType>('sales');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const query = useAdminReport({
    type,
    from: from || undefined,
    to: to || undefined,
  });

  const rows = query.data?.rows ?? [];
  const columns = rows.length > 0 ? Object.keys(rows[0]) : [];

  const handleExportCsv = () => {
    if (rows.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsv(`farmora-${type}-report-${stamp}.csv`, rows);
  };

  return (
    <AdminShell
      title="Reports & Analytics"
      subtitle="Generate real-database operational reports across sales, farms, customers, inventory, deliveries, and COD"
    >
      <div className="space-y-4">
        <div className="flex flex-col gap-3 rounded-2xl border border-sage-green bg-white p-4">
          <div className="flex flex-wrap gap-1.5">
            {REPORT_TABS.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setType(t.key)}
                className={`rounded-xl px-3.5 py-2 text-xs font-semibold transition ${
                  type === t.key
                    ? 'bg-forest-green text-white'
                    : 'bg-light-bg text-dark-text hover:bg-sage-green/60'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-sage-green/60 pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <label className="font-semibold text-dark-text/75">From:</label>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="rounded-xl border border-sage-green bg-cream px-3 py-1.5"
              />
              <label className="font-semibold text-dark-text/75">To:</label>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="rounded-xl border border-sage-green bg-cream px-3 py-1.5"
              />
              {(from || to) ? (
                <button
                  type="button"
                  onClick={() => {
                    setFrom('');
                    setTo('');
                  }}
                  className="font-semibold text-primary-green hover:underline"
                >
                  Clear dates
                </button>
              ) : null}
            </div>

            <button
              type="button"
              disabled={rows.length === 0}
              onClick={handleExportCsv}
              className="rounded-xl bg-accent-gold px-4 py-2 font-bold text-dark-text shadow-xs transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-45"
            >
              Export CSV ({rows.length} rows)
            </button>
          </div>
        </div>

        {query.isLoading ? (
          <LoadingState label="Generating report from PostgreSQL..." />
        ) : query.isError ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : rows.length === 0 ? (
          <EmptyState
            title="No records for this report range"
            description="Adjust your date filter or switch report categories."
          />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-sage-green bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-sage-green bg-cream font-semibold uppercase tracking-wider text-forest-green">
                  <tr>
                    {columns.map((col) => (
                      <th key={col} className="whitespace-nowrap px-4 py-3">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-sage-green/40">
                  {rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-light-bg/50">
                      {columns.map((col) => (
                        <td
                          key={col}
                          className="max-w-[240px] truncate whitespace-nowrap px-4 py-2.5 text-dark-text"
                        >
                          {String(row[col] ?? '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
