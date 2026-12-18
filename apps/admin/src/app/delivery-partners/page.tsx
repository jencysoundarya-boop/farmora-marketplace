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
import {
  useAdminDeliveryPartners,
  useDeliveryPartnerActions,
} from '@/hooks/useAdminQueries';
import { formatInr } from '@/lib/format';
import type { AdminDeliveryPartnerListItem } from '@/types/admin';

const FILTER_TABS = [
  { key: 'all', label: 'All Riders' },
  { key: 'pending', label: 'Pending Approval' },
  { key: 'verified', label: 'Verified' },
  { key: 'online', label: 'Online' },
  { key: 'offline', label: 'Offline' },
  { key: 'rejected', label: 'Rejected' },
  { key: 'suspended', label: 'Suspended' },
] as const;

export default function DeliveryPartnersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<string>('all');
  const [page, setPage] = useState(1);

  const [dialog, setDialog] = useState<{
    type: 'verify' | 'reject' | 'suspend' | 'reactivate';
    partner: AdminDeliveryPartnerListItem;
  } | null>(null);

  const query = useAdminDeliveryPartners({ search, status, page, limit: 15 });
  const actions = useDeliveryPartnerActions();

  const handleConfirm = async (reason: string) => {
    if (!dialog) return;
    if (dialog.type === 'verify') {
      await actions.verify.mutateAsync(dialog.partner.id);
    } else if (dialog.type === 'reject') {
      await actions.reject.mutateAsync({ id: dialog.partner.id, reason });
    } else {
      await actions.setStatus.mutateAsync({
        id: dialog.partner.id,
        isActive: dialog.type === 'reactivate',
        reason,
      });
    }
    setDialog(null);
  };

  return (
    <AdminShell
      title="Delivery Partner Management"
      subtitle="Verify driver licences & KYC uploads, track online status, delivery earnings, and COD cash held"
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
            placeholder="Search rider, licence, vehicle, zone..."
            className="w-full rounded-xl border border-sage-green bg-cream px-3.5 py-2 text-sm text-dark-text outline-none focus:border-primary-green sm:w-72"
          />
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading delivery partners..." />
        ) : query.isError || !query.data ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            title="No delivery partners found"
            description="Adjust search terms or status filter."
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-sage-green bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-sage-green bg-cream text-xs font-semibold uppercase tracking-wider text-forest-green">
                    <tr>
                      <th className="px-4 py-3">Partner &amp; Vehicle</th>
                      <th className="px-4 py-3">Verification &amp; Online</th>
                      <th className="px-4 py-3">Deliveries</th>
                      <th className="px-4 py-3">Earnings</th>
                      <th className="px-4 py-3">Pending COD Cash</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-green/50">
                    {query.data.items.map((dp) => (
                      <tr key={dp.id} className="hover:bg-light-bg/50">
                        <td className="px-4 py-3">
                          <Link
                            href={`/delivery-partners/${dp.id}`}
                            className="font-bold text-forest-green hover:underline"
                          >
                            {dp.user.fullName}
                          </Link>
                          <p className="text-xs text-dark-text/75">
                            {dp.vehicleType}
                            {dp.vehicleNumber ? ` (${dp.vehicleNumber})` : ''} ·{' '}
                            {dp.serviceArea}
                          </p>
                          <p className="text-[11px] text-dark-text/60">
                            {dp.user.email}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1.5">
                            {dp.isVerified ? (
                              <Badge label="VERIFIED" tone="forest" />
                            ) : dp.verificationRejectedAt ? (
                              <Badge label="REJECTED" tone="danger" />
                            ) : (
                              <Badge label="PENDING" tone="gold" />
                            )}
                            <Badge
                              label={dp.isAvailable ? 'ONLINE' : 'OFFLINE'}
                              tone={dp.isAvailable ? 'sage' : 'neutral'}
                            />
                            {!dp.user.isActive ? (
                              <Badge label="SUSPENDED" tone="danger" />
                            ) : null}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="font-semibold text-forest-green">
                            {dp.stats.completedCount} done
                          </span>{' '}
                          · {dp.stats.activeCount} active ·{' '}
                          <span
                            className={
                              dp.stats.failedCount > 0 ? 'text-red-700 font-semibold' : ''
                            }
                          >
                            {dp.stats.failedCount} failed
                          </span>
                        </td>
                        <td className="px-4 py-3 font-semibold text-forest-green">
                          {formatInr(dp.stats.totalEarningsInr)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`font-semibold ${
                              dp.stats.pendingCodRemittanceInr > 0
                                ? 'text-amber-800'
                                : 'text-dark-text/60'
                            }`}
                          >
                            {formatInr(dp.stats.pendingCodRemittanceInr)}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <Link
                              href={`/delivery-partners/${dp.id}`}
                              className="rounded-lg border border-sage-green px-2.5 py-1 text-xs font-semibold text-forest-green hover:bg-light-bg"
                            >
                              Documents &amp; History
                            </Link>
                            {!dp.isVerified ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDialog({ type: 'verify', partner: dp })
                                }
                                className="rounded-lg bg-forest-green px-2.5 py-1 text-xs font-semibold text-white hover:bg-primary-green"
                              >
                                Approve
                              </button>
                            ) : null}
                            {!dp.isVerified && !dp.verificationRejectedAt ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDialog({ type: 'reject', partner: dp })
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
                                  type: dp.user.isActive
                                    ? 'suspend'
                                    : 'reactivate',
                                  partner: dp,
                                })
                              }
                              className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                dp.user.isActive
                                  ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                  : 'bg-primary-green text-white hover:bg-forest-green'
                              }`}
                            >
                              {dp.user.isActive ? 'Suspend' : 'Reactivate'}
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
            ? `Approve ${dialog.partner.user.fullName}?`
            : dialog?.type === 'reject'
              ? `Reject ${dialog?.partner.user.fullName}?`
              : dialog?.type === 'suspend'
                ? `Suspend ${dialog?.partner.user.fullName}?`
                : `Reactivate ${dialog?.partner.user.fullName}?`
        }
        description={
          dialog?.type === 'verify'
            ? 'Approving allows this delivery partner to claim and complete farm pickups and customer deliveries.'
            : dialog?.type === 'reject'
              ? 'Provide a clear reason regarding licence/document requirements.'
              : dialog?.type === 'suspend'
                ? 'Suspending blocks rider login, marks them offline, and revokes active tokens.'
                : 'Restores rider account eligibility.'
        }
        confirmLabel={
          dialog?.type === 'verify'
            ? 'Approve Rider'
            : dialog?.type === 'reject'
              ? 'Reject Verification'
              : dialog?.type === 'suspend'
                ? 'Suspend Rider'
                : 'Reactivate'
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
