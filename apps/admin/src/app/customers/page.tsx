'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PaginationBar,
} from '@/components/ui/StateViews';
import { useAdminCustomers, useSetCustomerStatus } from '@/hooks/useAdminQueries';
import { formatDateShort, formatInr } from '@/lib/format';
import type { AdminCustomerListItem } from '@/types/admin';

export default function CustomersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<'all' | 'active' | 'suspended'>('all');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AdminCustomerListItem | null>(null);

  const query = useAdminCustomers({ search, status, page, limit: 15 });
  const setCustomerStatus = useSetCustomerStatus();

  const handleConfirm = async (reason: string) => {
    if (!selected) return;
    await setCustomerStatus.mutateAsync({
      id: selected.id,
      isActive: !selected.isActive,
      reason,
    });
    setSelected(null);
  };

  return (
    <AdminShell
      title="Customer Management"
      subtitle="Search customers, inspect delivery addresses and order history, and manage account status"
    >
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sage-green bg-white p-4 sm:flex-row sm:items-center">
          <div className="flex gap-1.5">
            {(['all', 'active', 'suspended'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => {
                  setStatus(tab);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold capitalize transition ${
                  status === tab
                    ? 'bg-forest-green text-white'
                    : 'bg-light-bg text-dark-text hover:bg-sage-green/60'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>

          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search customer name, email, phone..."
            className="w-full rounded-xl border border-sage-green bg-cream px-3.5 py-2 text-sm text-dark-text outline-none focus:border-primary-green sm:w-72"
          />
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading customers..." />
        ) : query.isError || !query.data ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            title="No customers matched your filters"
            description="Adjust the search or status filter."
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-sage-green bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-sage-green bg-cream text-xs font-semibold uppercase tracking-wider text-forest-green">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Contact</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Orders / Addresses</th>
                      <th className="px-4 py-3">Lifetime Spend</th>
                      <th className="px-4 py-3">Joined</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-green/50">
                    {query.data.items.map((c) => (
                      <tr key={c.id} className="hover:bg-light-bg/50">
                        <td className="px-4 py-3">
                          <Link
                            href={`/customers/${c.id}`}
                            className="font-bold text-forest-green hover:underline"
                          >
                            {c.fullName}
                          </Link>
                        </td>
                        <td className="px-4 py-3 text-xs text-dark-text/75">
                          <p>{c.email}</p>
                          <p>{c.phone ?? 'No phone'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge
                            label={c.isActive ? 'ACTIVE' : 'SUSPENDED'}
                            tone={c.isActive ? 'forest' : 'danger'}
                          />
                        </td>
                        <td className="px-4 py-3 text-xs">
                          {c._count.orders} orders · {c._count.addresses} addresses
                        </td>
                        <td className="px-4 py-3 font-semibold text-forest-green">
                          {formatInr(c.totalSpentInr)}
                        </td>
                        <td className="px-4 py-3 text-xs text-dark-text/70">
                          {formatDateShort(c.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex justify-end gap-1.5">
                            <Link
                              href={`/customers/${c.id}`}
                              className="rounded-lg border border-sage-green px-2.5 py-1 text-xs font-semibold text-forest-green hover:bg-light-bg"
                            >
                              View Profile
                            </Link>
                            <button
                              type="button"
                              onClick={() => setSelected(c)}
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                c.isActive
                                  ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                  : 'bg-primary-green text-white hover:bg-forest-green'
                              }`}
                            >
                              {c.isActive ? 'Suspend' : 'Reactivate'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <PaginationBar
              page={query.data.page}
              totalPages={query.data.totalPages}
              total={query.data.total}
              onPageChange={setPage}
            />
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(selected)}
        title={
          selected?.isActive
            ? `Suspend ${selected.fullName}?`
            : `Reactivate ${selected?.fullName}?`
        }
        description={
          selected?.isActive
            ? 'Suspending blocks customer login and revokes active refresh sessions.'
            : 'Restores customer access to place COD orders.'
        }
        confirmLabel={selected?.isActive ? 'Suspend Customer' : 'Reactivate'}
        tone={selected?.isActive ? 'danger' : 'forest'}
        requireReason={Boolean(selected?.isActive)}
        isSubmitting={setCustomerStatus.isPending}
        onCancel={() => setSelected(null)}
        onConfirm={(reason) => void handleConfirm(reason)}
      />
    </AdminShell>
  );
}
