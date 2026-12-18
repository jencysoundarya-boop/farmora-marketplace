'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { KpiCard } from '@/components/ui/KpiCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import {
  useAdminDeliveryPartnerDetail,
  useDeliveryPartnerActions,
} from '@/hooks/useAdminQueries';
import { resolveMediaUrl } from '@/lib/api-client';
import { formatDateTime, formatInr, getStatusBadgeTone } from '@/lib/format';

function DeliveryPartnerDetailContent() {
  const { id } = useParams<{ id: string }>();
  const query = useAdminDeliveryPartnerDetail(id ?? '');
  const actions = useDeliveryPartnerActions();
  const [modalAction, setModalAction] = useState<
    'verify' | 'reject' | 'suspend' | 'reactivate' | null
  >(null);

  const dp = query.data;

  const handleConfirm = async (reason: string) => {
    if (!dp || !modalAction) return;
    if (modalAction === 'verify') {
      await actions.verify.mutateAsync(dp.id);
    } else if (modalAction === 'reject') {
      await actions.reject.mutateAsync({ id: dp.id, reason });
    } else {
      await actions.setStatus.mutateAsync({
        id: dp.id,
        isActive: modalAction === 'reactivate',
        reason,
      });
    }
    setModalAction(null);
  };

  const completedDeliveries = (dp?.deliveries ?? []).filter(
    (d) => d.status === 'DELIVERED',
  );
  const failedDeliveries = (dp?.deliveries ?? []).filter(
    (d) => d.status === 'FAILED',
  );
  const totalEarnedInr = completedDeliveries.reduce(
    (sum, d) => sum + Number(d.deliveryFeeEarnedInr),
    0,
  );
  const docs = [
    ...(dp?.profilePhotoUrl
      ? [{ label: 'Profile Photo', url: dp.profilePhotoUrl }]
      : []),
    ...(dp?.licenseImageUrl
      ? [{ label: 'Driving Licence', url: dp.licenseImageUrl }]
      : []),
    ...(dp?.documentUrls ?? []).map((url, idx) => ({
      label: `Document #${idx + 1}`,
      url,
    })),
  ];

  return (
    <AdminShell
      title={dp?.user.fullName ?? 'Delivery Partner Details'}
      subtitle="Driving licence verification, uploaded KYC documents, delivery assignments, and earnings"
    >
      <div className="space-y-6">
        <Link
          href="/delivery-partners"
          className="inline-flex items-center text-xs font-semibold text-forest-green hover:underline"
        >
          ← Back to Delivery Partners
        </Link>

        {query.isLoading ? (
          <LoadingState label="Loading partner profile..." />
        ) : query.isError || !dp ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-sage-green bg-white p-6 shadow-sm">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-xl font-bold text-forest-green">
                    {dp.user.fullName}
                  </h2>
                  {dp.isVerified ? (
                    <Badge label="VERIFIED" tone="forest" />
                  ) : dp.verificationRejectedAt ? (
                    <Badge label="REJECTED" tone="danger" />
                  ) : (
                    <Badge label="PENDING REVIEW" tone="gold" />
                  )}
                  <Badge
                    label={dp.isAvailable ? 'ONLINE' : 'OFFLINE'}
                    tone={dp.isAvailable ? 'sage' : 'neutral'}
                  />
                  {!dp.user.isActive ? (
                    <Badge label="SUSPENDED" tone="danger" />
                  ) : null}
                </div>
                <p className="text-sm text-dark-text/80">
                  {dp.user.email} · {dp.user.phone ?? 'No phone'} · Service Zone:{' '}
                  <strong>{dp.serviceArea}</strong>
                </p>
                <p className="text-xs text-dark-text/70">
                  Vehicle: {dp.vehicleType}
                  {dp.vehicleNumber ? ` (${dp.vehicleNumber})` : ''} · Licence
                  Ref: <strong>{dp.licenseReference ?? 'Not provided'}</strong>
                </p>
                {dp.addressLine || dp.city ? (
                  <p className="text-xs text-dark-text/70">
                    Address: {[dp.addressLine, dp.city, dp.state, dp.postalCode].filter(Boolean).join(', ')}
                  </p>
                ) : null}
                {dp.verificationRejectionReason ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                    Rejection note: {dp.verificationRejectionReason}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {!dp.isVerified ? (
                  <button
                    type="button"
                    onClick={() => setModalAction('verify')}
                    className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-primary-green"
                  >
                    Approve Partner
                  </button>
                ) : null}
                {!dp.isVerified ? (
                  <button
                    type="button"
                    onClick={() => setModalAction('reject')}
                    className="rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-900 hover:bg-red-100"
                  >
                    Reject Verification
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() =>
                    setModalAction(dp.user.isActive ? 'suspend' : 'reactivate')
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                    dp.user.isActive
                      ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'bg-primary-green text-white hover:bg-forest-green'
                  }`}
                >
                  {dp.user.isActive ? 'Suspend Partner' : 'Reactivate Partner'}
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard title="Earnings (Delivered)" value={formatInr(totalEarnedInr)} highlight="forest" />
              <KpiCard title="Total Assignments" value={dp.deliveries.length} />
              <KpiCard title="Completed" value={completedDeliveries.length} />
              <KpiCard
                title="Failed Deliveries"
                value={failedDeliveries.length}
                highlight={failedDeliveries.length > 0 ? 'warning' : 'default'}
              />
            </div>

            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="text-base font-bold text-forest-green">
                Licence &amp; Uploaded KYC Documents ({docs.length})
              </h3>
              {docs.length === 0 ? (
                <p className="mt-2 text-xs text-dark-text/65">
                  No profile photo, licence scan, or supporting documents uploaded yet.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {docs.map((doc, idx) => {
                    const resolved = resolveMediaUrl(doc.url) ?? doc.url;
                    return (
                      <a
                        key={`${doc.url}-${idx}`}
                        href={resolved}
                        target="_blank"
                        rel="noreferrer"
                        className="group overflow-hidden rounded-xl border border-sage-green bg-cream"
                      >
                        <img
                          src={resolved}
                          alt={doc.label}
                          className="h-32 w-full object-cover transition group-hover:scale-105"
                        />
                        <p className="truncate px-2 py-1 text-[11px] font-semibold text-forest-green">
                          {doc.label}
                        </p>
                      </a>
                    );
                  })}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Assigned, Completed &amp; Failed Deliveries ({dp.deliveries.length})
              </h3>
              {dp.deliveries.length === 0 ? (
                <EmptyState title="No delivery assignments recorded yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-sage-green bg-cream text-forest-green">
                      <tr>
                        <th className="px-3 py-2">Order</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Customer / City</th>
                        <th className="px-3 py-2">COD Collected / Reconciled</th>
                        <th className="px-3 py-2">Fee Earned</th>
                        <th className="px-3 py-2">Failure / Notes</th>
                        <th className="px-3 py-2">Assigned</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-green/40">
                      {dp.deliveries.map((del) => (
                        <tr key={del.id}>
                          <td className="px-3 py-2 font-mono font-bold">
                            <Link
                              href={`/orders/${del.order.id}`}
                              className="text-forest-green hover:underline"
                            >
                              {del.order.orderNumber}
                            </Link>
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              label={del.status}
                              tone={getStatusBadgeTone(del.status)}
                            />
                          </td>
                          <td className="px-3 py-2">
                            {del.order.customer.fullName} · {del.order.shippingCity}
                          </td>
                          <td className="px-3 py-2">
                            {del.codCollectedAmountInr
                              ? `${formatInr(del.codCollectedAmountInr)} (${del.codReconciledAt ? 'Reconciled' : 'Pending'})`
                              : '—'}
                          </td>
                          <td className="px-3 py-2 font-semibold text-forest-green">
                            {formatInr(del.deliveryFeeEarnedInr)}
                          </td>
                          <td className="px-3 py-2 text-red-800">
                            {del.failureReason ?? del.rejectionReason ?? '—'}
                          </td>
                          <td className="px-3 py-2 text-dark-text/70">
                            {formatDateTime(del.assignedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(modalAction)}
        title={
          modalAction === 'verify'
            ? 'Approve Delivery Partner?'
            : modalAction === 'reject'
              ? 'Reject Delivery Partner?'
              : modalAction === 'suspend'
                ? 'Suspend Delivery Partner?'
                : 'Reactivate Delivery Partner?'
        }
        description="Action is logged to the Admin Audit Log."
        tone={
          modalAction === 'reject' || modalAction === 'suspend'
            ? 'danger'
            : 'forest'
        }
        requireReason={modalAction === 'reject' || modalAction === 'suspend'}
        onCancel={() => setModalAction(null)}
        onConfirm={(r) => void handleConfirm(r)}
      />
    </AdminShell>
  );
}

export default function DeliveryPartnerDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-light-bg" />}>
      <DeliveryPartnerDetailContent />
    </Suspense>
  );
}
