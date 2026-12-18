'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { KpiCard } from '@/components/ui/KpiCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { useAdminFarmerDetail, useFarmerActions } from '@/hooks/useAdminQueries';
import { resolveMediaUrl } from '@/lib/api-client';
import { formatDateTime, formatInr, getStatusBadgeTone } from '@/lib/format';

function FarmerDetailContent() {
  const { id } = useParams<{ id: string }>();
  const query = useAdminFarmerDetail(id ?? '');
  const actions = useFarmerActions();
  const [modalAction, setModalAction] = useState<
    'verify' | 'reject' | 'suspend' | 'reactivate' | null
  >(null);

  const farmer = query.data;

  const handleConfirm = async (reason: string) => {
    if (!farmer || !modalAction) return;
    if (modalAction === 'verify') {
      await actions.verify.mutateAsync(farmer.id);
    } else if (modalAction === 'reject') {
      await actions.reject.mutateAsync({ id: farmer.id, reason });
    } else {
      await actions.setStatus.mutateAsync({
        id: farmer.id,
        isActive: modalAction === 'reactivate',
        reason,
      });
    }
    setModalAction(null);
  };

  const docPhotos = [
    ...(farmer?.coverImageUrl ? [farmer.coverImageUrl] : []),
    ...(farmer?.galleryImageUrls ?? []),
    ...(farmer?.documentUrls ?? []),
  ];

  return (
    <AdminShell
      title={farmer?.farmName ?? 'Farmer Details'}
      subtitle="Farm verification documents, inventory catalog, and sub-order fulfilment history"
    >
      <div className="space-y-6">
        <Link
          href="/farmers"
          className="inline-flex items-center text-xs font-semibold text-forest-green hover:underline"
        >
          ← Back to Farmers
        </Link>

        {query.isLoading ? (
          <LoadingState label="Loading farmer profile..." />
        ) : query.isError || !farmer ? (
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
                    {farmer.farmName}
                  </h2>
                  {farmer.isVerified ? (
                    <Badge label="VERIFIED" tone="forest" />
                  ) : farmer.verificationRejectedAt ? (
                    <Badge label="REJECTED" tone="danger" />
                  ) : (
                    <Badge label="PENDING VERIFICATION" tone="gold" />
                  )}
                  <Badge
                    label={farmer.user.isActive ? 'ACTIVE' : 'SUSPENDED'}
                    tone={farmer.user.isActive ? 'sage' : 'danger'}
                  />
                </div>
                <p className="text-sm text-dark-text/80">
                  Owner: <strong>{farmer.user.fullName}</strong> ·{' '}
                  {farmer.user.email} · {farmer.user.phone ?? 'No phone'}
                </p>
                <p className="text-xs text-dark-text/70">
                  Address: {farmer.addressLine ?? farmer.locationName} —{' '}
                  {farmer.city}, {farmer.state} {farmer.postalCode}
                </p>
                {farmer.bio ? (
                  <p className="max-w-2xl text-xs text-dark-text/75">
                    {farmer.bio}
                  </p>
                ) : null}
                {farmer.verificationRejectionReason ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                    Rejection note: {farmer.verificationRejectionReason}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap gap-2">
                {!farmer.isVerified ? (
                  <button
                    type="button"
                    onClick={() => setModalAction('verify')}
                    className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-primary-green"
                  >
                    Approve Farmer
                  </button>
                ) : null}
                {!farmer.isVerified ? (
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
                    setModalAction(farmer.user.isActive ? 'suspend' : 'reactivate')
                  }
                  className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                    farmer.user.isActive
                      ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                      : 'bg-primary-green text-white hover:bg-forest-green'
                  }`}
                >
                  {farmer.user.isActive ? 'Suspend Account' : 'Reactivate Account'}
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <KpiCard title="Gross Sales" value={formatInr(farmer.metrics.totalSalesInr)} highlight="forest" />
              <KpiCard title="Total Sub-Orders" value={farmer.metrics.totalOrders} />
              <KpiCard title="Total Products" value={farmer.metrics.productCount} />
              <KpiCard title="Active Listings" value={farmer.metrics.activeProducts} />
            </div>

            {/* Uploaded Farm Gallery & Documents */}
            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="text-base font-bold text-forest-green">
                Farm Photos &amp; Verification Documents ({docPhotos.length})
              </h3>
              {docPhotos.length === 0 ? (
                <p className="mt-2 text-xs text-dark-text/65">
                  No cover image, gallery images, or documents uploaded by this farmer yet.
                </p>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {docPhotos.map((rawUrl, idx) => {
                    const resolved = resolveMediaUrl(rawUrl) ?? rawUrl;
                    return (
                      <a
                        key={`${rawUrl}-${idx}`}
                        href={resolved}
                        target="_blank"
                        rel="noreferrer"
                        className="group overflow-hidden rounded-xl border border-sage-green bg-cream"
                      >
                        <img
                          src={resolved}
                          alt={`Farm document ${idx + 1}`}
                          className="h-32 w-full object-cover transition group-hover:scale-105"
                        />
                        <p className="truncate px-2 py-1 text-[11px] font-medium text-forest-green">
                          Document / Photo #{idx + 1}
                        </p>
                      </a>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Products Table */}
            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Produce Catalog ({farmer.produceItems.length})
              </h3>
              {farmer.produceItems.length === 0 ? (
                <EmptyState title="No products listed by this farm yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-sage-green bg-cream text-forest-green">
                      <tr>
                        <th className="px-3 py-2">Produce</th>
                        <th className="px-3 py-2">Category</th>
                        <th className="px-3 py-2">Price / Discount</th>
                        <th className="px-3 py-2">Available Qty</th>
                        <th className="px-3 py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-green/40">
                      {farmer.produceItems.map((item) => (
                        <tr key={item.id}>
                          <td className="px-3 py-2 font-semibold text-dark-text">
                            {item.name}
                          </td>
                          <td className="px-3 py-2">
                            {item.category}
                            {item.subcategory ? ` / ${item.subcategory}` : ''}
                          </td>
                          <td className="px-3 py-2">
                            {formatInr(item.priceInr)} / {item.unit}
                            {Number(item.discountPercent) > 0
                              ? ` (-${Number(item.discountPercent)}%)`
                              : ''}
                          </td>
                          <td className="px-3 py-2">
                            {item.availableQty} {item.unit}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              label={item.isAvailable ? 'ACTIVE' : 'INACTIVE'}
                              tone={item.isAvailable ? 'forest' : 'neutral'}
                            />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Recent Farmer Sub-Orders */}
            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Recent Farm Orders ({farmer.farmerOrders.length})
              </h3>
              {farmer.farmerOrders.length === 0 ? (
                <EmptyState title="No orders received yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-sage-green bg-cream text-forest-green">
                      <tr>
                        <th className="px-3 py-2">Sub-Order</th>
                        <th className="px-3 py-2">Parent Order</th>
                        <th className="px-3 py-2">Customer</th>
                        <th className="px-3 py-2">Subtotal</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Created</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-green/40">
                      {farmer.farmerOrders.map((fo) => (
                        <tr key={fo.id}>
                          <td className="px-3 py-2 font-mono font-semibold text-forest-green">
                            {fo.farmerOrderNumber}
                          </td>
                          <td className="px-3 py-2">
                            <Link
                              href={`/orders/${fo.order.id}`}
                              className="font-semibold text-primary-green hover:underline"
                            >
                              {fo.order.orderNumber}
                            </Link>
                          </td>
                          <td className="px-3 py-2">{fo.order.customer.fullName}</td>
                          <td className="px-3 py-2 font-semibold">
                            {formatInr(fo.subtotalInr)}
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              label={fo.status}
                              tone={getStatusBadgeTone(fo.status)}
                            />
                          </td>
                          <td className="px-3 py-2 text-dark-text/65">
                            {formatDateTime(fo.createdAt)}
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
            ? 'Approve Farmer?'
            : modalAction === 'reject'
              ? 'Reject Farmer Registration?'
              : modalAction === 'suspend'
                ? 'Suspend Farmer Account?'
                : 'Reactivate Farmer Account?'
        }
        description="This action will be recorded in the FARMORA Admin Audit Log."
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

export default function FarmerDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-light-bg" />}>
      <FarmerDetailContent />
    </Suspense>
  );
}
