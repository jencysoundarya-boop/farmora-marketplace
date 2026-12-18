'use client';

import { DeliveryStatus } from '@farmora/types';
import Link from 'next/link';
import { useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PaginationBar,
} from '@/components/ui/StateViews';
import { useAdminDeliveries, useReconcileCod } from '@/hooks/useAdminQueries';
import { formatDateTime, formatInr, getStatusBadgeTone } from '@/lib/format';

export default function DeliveriesPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);

  const query = useAdminDeliveries({
    search,
    status: status || undefined,
    page,
    limit: 15,
  });
  const reconcileCod = useReconcileCod();

  return (
    <AdminShell
      title="Delivery Operations"
      subtitle="Monitor multi-farmer pickup stops, failed deliveries, customer confirmation timestamps, and COD collection"
    >
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-3 rounded-2xl border border-sage-green bg-white p-4 sm:flex-row sm:items-center">
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-sage-green bg-cream px-3.5 py-2 text-xs font-semibold text-dark-text"
          >
            <option value="">All Delivery Statuses</option>
            {Object.values(DeliveryStatus).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>

          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search order #, partner name, city..."
            className="w-full rounded-xl border border-sage-green bg-cream px-3.5 py-2 text-xs text-dark-text outline-none focus:border-primary-green sm:w-72"
          />
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading delivery assignments..." />
        ) : query.isError || !query.data ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            title="No delivery assignments found"
            description="Assignments appear once orders are claimed by or assigned to verified delivery partners."
          />
        ) : (
          <>
            <div className="space-y-3">
              {query.data.items.map((del) => (
                <div
                  key={del.id}
                  className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/orders/${del.orderId}`}
                          className="font-mono text-sm font-bold text-forest-green hover:underline"
                        >
                          {del.order.orderNumber}
                        </Link>
                        <Badge
                          label={del.status}
                          tone={getStatusBadgeTone(del.status)}
                        />
                        {del.otpVerifiedAt ? (
                          <Badge label="OTP VERIFIED" tone="forest" />
                        ) : null}
                      </div>
                      <p className="text-xs text-dark-text/80">
                        Rider:{' '}
                        <Link
                          href={`/delivery-partners/${del.deliveryPartnerId}`}
                          className="font-semibold text-forest-green hover:underline"
                        >
                          {del.deliveryPartner?.user.fullName ?? 'Partner'}
                        </Link>{' '}
                        ({del.deliveryPartner?.vehicleType}) · Customer:{' '}
                        <strong>{del.order.customer.fullName}</strong> (
                        {del.order.shippingCity})
                      </p>
                      <p className="text-[11px] text-dark-text/65">
                        Assigned {formatDateTime(del.assignedAt)}
                        {del.deliveredAt
                          ? ` · Delivered ${formatDateTime(del.deliveredAt)}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 text-right text-xs">
                      <p className="font-bold text-forest-green">
                        Order COD: {formatInr(del.order.totalInr)}
                      </p>
                      {del.codCollectedAmountInr ? (
                        <p>
                          Collected: {formatInr(del.codCollectedAmountInr)} ·{' '}
                          {del.codReconciledAt ? 'Reconciled' : 'Pending Remit'}
                        </p>
                      ) : null}
                      {del.codCollectedAmountInr && !del.codReconciledAt ? (
                        <button
                          type="button"
                          disabled={reconcileCod.isPending}
                          onClick={() =>
                            reconcileCod.mutate({
                              assignmentId: del.id,
                              notes: 'Reconciled from Delivery Operations',
                            })
                          }
                          className="rounded-xl bg-forest-green px-3 py-1.5 font-semibold text-white hover:bg-primary-green"
                        >
                          Reconcile COD
                        </button>
                      ) : null}
                    </div>
                  </div>

                  {del.failureReason ? (
                    <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                      Failure Reason: {del.failureReason}
                    </div>
                  ) : null}

                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {del.pickupStops.map((stop) => (
                      <div
                        key={stop.id}
                        className="rounded-xl border border-sage-green/70 bg-cream px-3 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-forest-green">
                            Stop {stop.stopSequence}: {stop.farmNameSnapshot}
                          </span>
                          <Badge
                            label={stop.status}
                            tone={getStatusBadgeTone(stop.status)}
                          />
                        </div>
                        {stop.pickedUpItemsSummary ? (
                          <p className="mt-1 text-[11px] text-dark-text/75">
                            {stop.pickedUpItemsSummary}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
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
    </AdminShell>
  );
}
