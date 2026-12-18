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
import { useAdminFarmers, useFarmerActions } from '@/hooks/useAdminQueries';
import { formatDateShort, formatInr } from '@/lib/format';
import type { AdminFarmerListItem } from '@/types/admin';

const FILTER_TABS = [
  { key: 'all', label: 'All Farmers' },
  { key: 'pending', label: 'Pending Approval' },
  { key: 'verified', label: 'Verified' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
] as const;

export default function FarmersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [dialog, setDialog] = useState<{
    type: 'verify' | 'reject' | 'suspend' | 'reactivate';
    farmer: AdminFarmerListItem;
  } | null>(null);

  const query = useAdminFarmers({ search, status, page, limit: 15 });
  const actions = useFarmerActions();

  const handleConfirm = async (reason: string) => {
    if (!dialog) return;
    if (dialog.type === 'verify') {
      await actions.verify.mutateAsync(dialog.farmer.id);
    } else if (dialog.type === 'reject') {
      await actions.reject.mutateAsync({ id: dialog.farmer.id, reason });
    } else if (dialog.type === 'suspend') {
      await actions.setStatus.mutateAsync({
        id: dialog.farmer.id,
        isActive: false,
        reason,
      });
    } else {
      await actions.setStatus.mutateAsync({
        id: dialog.farmer.id,
        isActive: true,
        reason,
      });
    }
    setDialog(null);
  };

  return (
    <AdminShell
      title="Farmer Management"
      subtitle="Verify farm registrations, inspect documents, monitor sales, and manage account access"
    >
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sage-green bg-white p-4 sm:flex-row sm:items-center">
          <div className="flex flex-wrap gap-1.5">
            {FILTER_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatus(tab.key);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  status === tab.key
                    ? 'bg-forest-green text-white'
                    : 'bg-light-bg text-dark-text hover:bg-sage-green/60'
                }`}
              >
                {tab.label}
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
            placeholder="Search farm name, owner, email, city..."
            className="w-full rounded-xl border border-sage-green bg-cream px-3.5 py-2 text-sm text-dark-text outline-none focus:border-primary-green sm:w-72"
          />
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading farmers..." />
        ) : query.isError || !query.data ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            title="No farmers found"
            description="Try clearing the search query or switching status filter."
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-sage-green bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-sage-green bg-cream text-xs font-semibold uppercase tracking-wider text-forest-green">
                    <tr>
                      <th className="px-4 py-3">Farm &amp; Owner</th>
                      <th className="px-4 py-3">Location</th>
                      <th className="px-4 py-3">Verification</th>
                      <th className="px-4 py-3">Products / Orders</th>
                      <th className="px-4 py-3">Gross Sales</th>
                      <th className="px-4 py-3">Joined</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-green/50">
                    {query.data.items.map((farmer) => (
                      <tr key={farmer.id} className="hover:bg-light-bg/50">
                        <td className="px-4 py-3">
                          <Link
                            href={`/farmers/${farmer.id}`}
                            className="font-bold text-forest-green hover:underline"
                          >
                            {farmer.farmName}
                          </Link>
                          <p className="text-xs text-dark-text/75">
                            {farmer.user.fullName} · {farmer.user.email}
                          </p>
                          {!farmer.user.isActive ? (
                            <span className="mt-1 inline-block">
                              <Badge label="SUSPENDED" tone="danger" />
                            </span>
                          ) : null}
                        </td>
                        <td className="px-4 py-3 text-xs text-dark-text/80">
                          {farmer.city}, {farmer.state}
                        </td>
                        <td className="px-4 py-3">
                          {farmer.isVerified ? (
                            <Badge label="VERIFIED" tone="forest" />
                          ) : farmer.verificationRejectedAt ? (
                            <Badge label="REJECTED" tone="danger" />
                          ) : (
                            <Badge label="PENDING" tone="gold" />
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-dark-text/80">
                          {farmer._count.produceItems} items ·{' '}
                          {farmer._count.farmerOrders} orders
                        </td>
                        <td className="px-4 py-3 font-semibold text-forest-green">
                          {formatInr(farmer.totalSalesInr)}
                        </td>
                        <td className="px-4 py-3 text-xs text-dark-text/70">
                          {formatDateShort(farmer.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Link
                              href={`/farmers/${farmer.id}`}
                              className="rounded-lg border border-sage-green px-2.5 py-1 text-xs font-semibold text-forest-green hover:bg-light-bg"
                            >
                              Details
                            </Link>
                            {!farmer.isVerified ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDialog({ type: 'verify', farmer })
                                }
                                className="rounded-lg bg-forest-green px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-green"
                              >
                                Approve
                              </button>
                            ) : null}
                            {!farmer.isVerified && !farmer.verificationRejectedAt ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDialog({ type: 'reject', farmer })
                                }
                                className="rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-800 hover:bg-red-100"
                              >
                                Reject
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setDialog({
                                  type: farmer.user.isActive
                                    ? 'suspend'
                                    : 'reactivate',
                                  farmer,
                                })
                              }
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                farmer.user.isActive
                                  ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                  : 'bg-primary-green text-white hover:bg-forest-green'
                              }`}
                            >
                              {farmer.user.isActive ? 'Suspend' : 'Reactivate'}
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
        open={Boolean(dialog)}
        title={
          dialog?.type === 'verify'
            ? `Approve ${dialog.farmer.farmName}?`
            : dialog?.type === 'reject'
              ? `Reject ${dialog?.farmer.farmName}?`
              : dialog?.type === 'suspend'
                ? `Suspend ${dialog?.farmer.farmName}?`
                : `Reactivate ${dialog?.farmer.farmName}?`
        }
        description={
          dialog?.type === 'verify'
            ? 'Approving allows this farmer to publish live produce and receive customer COD orders.'
            : dialog?.type === 'reject'
              ? 'Provide a clear verification rejection reason that will be logged and sent to the farmer.'
              : dialog?.type === 'suspend'
                ? 'Suspending blocks login access and revokes active refresh tokens immediately.'
                : 'Reactivating restores dashboard and marketplace access for this farmer.'
        }
        confirmLabel={
          dialog?.type === 'verify'
            ? 'Approve Farm'
            : dialog?.type === 'reject'
              ? 'Reject Registration'
              : dialog?.type === 'suspend'
                ? 'Suspend Account'
                : 'Reactivate Account'
        }
        tone={
          dialog?.type === 'reject' || dialog?.type === 'suspend'
            ? 'danger'
            : 'forest'
        }
        requireReason={dialog?.type === 'reject' || dialog?.type === 'suspend'}
        isSubmitting={
          actions.verify.isPending ||
          actions.reject.isPending ||
          actions.setStatus.isPending
        }
        onCancel={() => setDialog(null)}
        onConfirm={(reason) => void handleConfirm(reason)}
      />
    </AdminShell>
  );
}
