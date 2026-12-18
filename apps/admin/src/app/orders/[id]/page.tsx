'use client';

import { OrderStatus } from '@farmora/types';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import {
  useAdminOrderDetail,
  useAssignablePartners,
  useAssignDeliveryPartner,
  useCancelOrderAsAdmin,
  useReconcileCod,
} from '@/hooks/useAdminQueries';
import { formatDateTime, formatInr, getStatusBadgeTone } from '@/lib/format';

function OrderDetailContent() {
  const { id } = useParams<{ id: string }>();
  const query = useAdminOrderDetail(id ?? '');
  const assignableQuery = useAssignablePartners();
  const assignPartner = useAssignDeliveryPartner();
  const cancelOrder = useCancelOrderAsAdmin();
  const reconcileCod = useReconcileCod();

  const [cancelOpen, setCancelOpen] = useState(false);
  const [selectedPartnerId, setSelectedPartnerId] = useState('');

  const order = query.data;
  const canCancel = Boolean(
    order &&
      (order.status === OrderStatus.PENDING ||
        order.status === OrderStatus.CONFIRMED ||
        order.status === OrderStatus.PACKED),
  );

  const canAssignDelivery = Boolean(
    order &&
      !order.delivery &&
      order.status !== OrderStatus.CANCELLED &&
      order.status !== OrderStatus.DELIVERED,
  );

  const handleCancelOrder = async (reason: string) => {
    if (!order) return;
    await cancelOrder.mutateAsync({ id: order.id, reason });
    setCancelOpen(false);
  };

  const handleAssignPartner = async () => {
    if (!order || !selectedPartnerId) return;
    await assignPartner.mutateAsync({
      orderId: order.id,
      deliveryPartnerId: selectedPartnerId,
    });
    setSelectedPartnerId('');
  };

  return (
    <AdminShell
      title={order?.orderNumber ?? 'Order Details'}
      subtitle="Multi-farm breakdown, pickup stops, COD collection, and full status timeline"
    >
      <div className="space-y-6">
        <Link
          href="/orders"
          className="inline-flex items-center text-xs font-semibold text-forest-green hover:underline"
        >
          ← Back to Orders
        </Link>

        {query.isLoading ? (
          <LoadingState label="Loading order details..." />
        ) : query.isError || !order ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            {/* Parent Order Summary */}
            <section className="flex flex-wrap items-start justify-between gap-4 rounded-2xl border border-sage-green bg-white p-6 shadow-sm">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-mono text-xl font-bold text-forest-green">
                    {order.orderNumber}
                  </h2>
                  <Badge
                    label={order.status}
                    tone={getStatusBadgeTone(order.status)}
                  />
                  <Badge
                    label={`COD: ${order.payments[0]?.status ?? 'PENDING'}`}
                    tone={getStatusBadgeTone(
                      order.payments[0]?.status ?? 'PENDING',
                    )}
                  />
                </div>
                <p className="text-sm text-dark-text">
                  Customer:{' '}
                  <Link
                    href={`/customers/${order.customer.id}`}
                    className="font-semibold text-forest-green hover:underline"
                  >
                    {order.customer.fullName}
                  </Link>{' '}
                  · {order.customer.email} · {order.customer.phone ?? 'No phone'}
                </p>
                <p className="text-xs text-dark-text/75">
                  Delivery Address ({order.shippingLabel}):{' '}
                  {order.shippingRecipientName ?? order.customer.fullName} ·{' '}
                  {order.shippingStreet}, {order.shippingCity},{' '}
                  {order.shippingState} {order.shippingPostalCode}
                </p>
                {order.notes ? (
                  <p className="text-xs italic text-dark-text/70">
                    Customer Note: {order.notes}
                  </p>
                ) : null}
                {order.cancellationReason ? (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
                    Cancelled: {order.cancellationReason}
                  </div>
                ) : null}
              </div>

              <div className="flex flex-col items-end gap-2 text-right">
                <p className="text-xs text-dark-text/70">
                  Subtotal {formatInr(order.subtotalInr)} + Fee{' '}
                  {formatInr(order.deliveryFeeInr)}
                </p>
                <p className="text-2xl font-bold text-forest-green">
                  {formatInr(order.totalInr)}
                </p>
                {canCancel ? (
                  <button
                    type="button"
                    onClick={() => setCancelOpen(true)}
                    className="rounded-xl border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-900 hover:bg-red-100"
                  >
                    Cancel Eligible Order
                  </button>
                ) : null}
              </div>
            </section>

            {/* Delivery Assignment Panel */}
            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-bold text-forest-green">
                  Delivery &amp; Multi-Farmer Pickup Status
                </h3>
                {order.delivery?.codCollectedAmountInr &&
                !order.delivery.codReconciledAt ? (
                  <button
                    type="button"
                    disabled={reconcileCod.isPending}
                    onClick={() =>
                      reconcileCod.mutate({
                        assignmentId: order.delivery!.id,
                        notes: `Reconciled from order ${order.orderNumber}`,
                      })
                    }
                    className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-primary-green disabled:opacity-50"
                  >
                    {reconcileCod.isPending
                      ? 'Reconciling...'
                      : `Reconcile COD ${formatInr(order.delivery.codCollectedAmountInr)}`}
                  </button>
                ) : null}
              </div>

              {order.delivery ? (
                <div className="mt-3 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-cream p-3">
                    <span>
                      Partner:{' '}
                      <strong>
                        {order.delivery.deliveryPartner.user.fullName}
                      </strong>{' '}
                      ({order.delivery.deliveryPartner.vehicleType})
                    </span>
                    <Badge
                      label={order.delivery.status}
                      tone={getStatusBadgeTone(order.delivery.status)}
                    />
                    <span>
                      OTP Verified:{' '}
                      <strong>
                        {order.delivery.otpVerifiedAt
                          ? formatDateTime(order.delivery.otpVerifiedAt)
                          : 'Not yet'}
                      </strong>
                    </span>
                    {order.delivery.codCollectedAmountInr ? (
                      <span>
                        COD Collected:{' '}
                        <strong>
                          {formatInr(order.delivery.codCollectedAmountInr)}
                        </strong>{' '}
                        (
                        {order.delivery.codReconciledAt
                          ? `Reconciled ${formatDateTime(order.delivery.codReconciledAt)}`
                          : 'Pending Reconciliation'}
                        )
                      </span>
                    ) : null}
                  </div>
                  {order.delivery.failureReason ? (
                    <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-900">
                      Failure Reason: {order.delivery.failureReason}
                    </p>
                  ) : null}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {order.delivery.pickupStops.map((stop) => (
                      <div
                        key={stop.id}
                        className="rounded-xl border border-sage-green p-3"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-forest-green">
                            Stop {stop.stopSequence}: {stop.farmNameSnapshot}
                          </span>
                          <Badge
                            label={stop.status}
                            tone={getStatusBadgeTone(stop.status)}
                          />
                        </div>
                        {stop.farmAddressSnapshot ? (
                          <p className="mt-1 text-dark-text/70">
                            {stop.farmAddressSnapshot}
                          </p>
                        ) : null}
                        {stop.pickedUpItemsSummary ? (
                          <p className="mt-1 font-medium text-dark-text">
                            Items: {stop.pickedUpItemsSummary}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                </div>
              ) : canAssignDelivery ? (
                <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-cream p-4 text-xs">
                  <span className="font-semibold text-dark-text">
                    Assign Approved Online Delivery Partner:
                  </span>
                  <select
                    value={selectedPartnerId}
                    onChange={(e) => setSelectedPartnerId(e.target.value)}
                    className="rounded-xl border border-sage-green bg-white px-3 py-2 text-xs"
                  >
                    <option value="">Select partner...</option>
                    {(assignableQuery.data ?? []).map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.user.fullName} — {p.vehicleType} ({p.serviceArea})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!selectedPartnerId || assignPartner.isPending}
                    onClick={() => void handleAssignPartner()}
                    className="rounded-xl bg-forest-green px-4 py-2 font-semibold text-white hover:bg-primary-green disabled:opacity-50"
                  >
                    {assignPartner.isPending ? 'Assigning...' : 'Assign Partner'}
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-xs text-dark-text/65">
                  No delivery assignment attached to this order.
                </p>
              )}
            </section>

            {/* Farmer Sub-Orders Breakdown */}
            <section className="space-y-3">
              <h3 className="text-base font-bold text-forest-green">
                Farmer Sub-Orders ({order.farmerOrders.length})
              </h3>
              <div className="grid gap-4 lg:grid-cols-2">
                {order.farmerOrders.map((fo) => (
                  <div
                    key={fo.id}
                    className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-mono text-xs font-bold text-primary-green">
                          {fo.farmerOrderNumber}
                        </p>
                        <Link
                          href={`/farmers/${fo.farmer.id}`}
                          className="text-sm font-bold text-forest-green hover:underline"
                        >
                          {fo.farmer.farmName}
                        </Link>
                        <p className="text-[11px] text-dark-text/65">
                          {fo.farmer.city}, {fo.farmer.state}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge
                          label={fo.status}
                          tone={getStatusBadgeTone(fo.status)}
                        />
                        <p className="mt-1 font-bold text-forest-green">
                          {formatInr(fo.subtotalInr)}
                        </p>
                      </div>
                    </div>

                    {fo.rejectionReason ? (
                      <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-900">
                        Farmer Rejection: {fo.rejectionReason}
                      </p>
                    ) : null}

                    <div className="mt-3 divide-y divide-sage-green/40 border-t border-sage-green/60 text-xs">
                      {fo.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between py-2"
                        >
                          <span>
                            {item.produceNameSnapshot} ({item.quantity}{' '}
                            {item.unitSnapshot})
                          </span>
                          <span className="font-semibold">
                            {formatInr(item.lineTotalInr)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Status Timeline */}
            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Order Status History
              </h3>
              <div className="space-y-2 text-xs">
                {order.statusHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sage-green/50 bg-cream px-4 py-2.5"
                  >
                    <div>
                      <span className="font-bold text-forest-green">
                        {h.fromStatus ? `${h.fromStatus} -> ` : ''}
                        {h.toStatus}
                      </span>{' '}
                      <span className="text-dark-text/70">
                        ({h.actorRole})
                      </span>
                      {h.reason ? (
                        <p className="text-dark-text/80">{h.reason}</p>
                      ) : null}
                    </div>
                    <span className="text-[11px] text-dark-text/60">
                      {formatDateTime(h.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      <ConfirmDialog
        open={cancelOpen}
        title={`Cancel Order ${order?.orderNumber}?`}
        description="Cancelling restores reserved farm inventory atomically and writes an entry to the Admin Audit Log."
        confirmLabel="Cancel Order"
        tone="danger"
        requireReason
        reasonPlaceholder="Explain reason for admin cancellation..."
        isSubmitting={cancelOrder.isPending}
        onCancel={() => setCancelOpen(false)}
        onConfirm={(r) => void handleCancelOrder(r)}
      />
    </AdminShell>
  );
}

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-light-bg" />}>
      <OrderDetailContent />
    </Suspense>
  );
}
