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
  useAdminCustomerDetail,
  useSetCustomerStatus,
} from '@/hooks/useAdminQueries';
import { formatDateTime, formatInr, getStatusBadgeTone } from '@/lib/format';

function CustomerDetailContent() {
  const { id } = useParams<{ id: string }>();
  const query = useAdminCustomerDetail(id ?? '');
  const setStatus = useSetCustomerStatus();
  const [confirmOpen, setConfirmOpen] = useState(false);

  const customer = query.data;

  const handleToggleStatus = async (reason: string) => {
    if (!customer) return;
    await setStatus.mutateAsync({
      id: customer.id,
      isActive: !customer.isActive,
      reason,
    });
    setConfirmOpen(false);
  };

  return (
    <AdminShell
      title={customer?.fullName ?? 'Customer Profile'}
      subtitle="Customer contact information, saved addresses, and COD order history"
    >
      <div className="space-y-6">
        <Link
          href="/customers"
          className="inline-flex items-center text-xs font-semibold text-forest-green hover:underline"
        >
          ← Back to Customers
        </Link>

        {query.isLoading ? (
          <LoadingState label="Loading customer details..." />
        ) : query.isError || !customer ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-sage-green bg-white p-6 shadow-sm">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-forest-green">
                    {customer.fullName}
                  </h2>
                  <Badge
                    label={customer.isActive ? 'ACTIVE' : 'SUSPENDED'}
                    tone={customer.isActive ? 'forest' : 'danger'}
                  />
                </div>
                <p className="text-sm text-dark-text/75">
                  {customer.email} · {customer.phone ?? 'No phone'}
                </p>
                <p className="text-xs text-dark-text/60">
                  Last login: {formatDateTime(customer.lastLoginAt)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setConfirmOpen(true)}
                className={`rounded-xl px-4 py-2 text-xs font-semibold ${
                  customer.isActive
                    ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'bg-forest-green text-white hover:bg-primary-green'
                }`}
              >
                {customer.isActive ? 'Suspend Customer' : 'Reactivate Customer'}
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <KpiCard
                title="Total Spent"
                value={formatInr(customer.metrics.totalSpentInr)}
                highlight="forest"
              />
              <KpiCard title="Total Orders" value={customer.metrics.totalOrders} />
              <KpiCard
                title="Cancelled Orders"
                value={customer.metrics.cancelledOrders}
              />
            </div>

            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Saved Delivery Addresses ({customer.addresses.length})
              </h3>
              {customer.addresses.length === 0 ? (
                <EmptyState title="No saved delivery addresses" />
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {customer.addresses.map((addr) => (
                    <div
                      key={addr.id}
                      className="rounded-xl border border-sage-green bg-cream p-4 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-forest-green">
                          {addr.label}
                        </span>
                        <div className="flex gap-1">
                          {addr.isDefault ? (
                            <Badge label="DEFAULT" tone="forest" />
                          ) : null}
                          {addr.isArchived ? (
                            <Badge label="ARCHIVED" tone="neutral" />
                          ) : null}
                        </div>
                      </div>
                      <p className="mt-1 font-medium text-dark-text">
                        {addr.recipientName ?? customer.fullName} ·{' '}
                        {addr.phone ?? customer.phone ?? '—'}
                      </p>
                      <p className="mt-1 text-dark-text/75">
                        {addr.street}, {addr.city}, {addr.state} {addr.postalCode}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Order History ({customer.orders.length})
              </h3>
              {customer.orders.length === 0 ? (
                <EmptyState title="This customer has not placed any orders yet" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-sage-green bg-cream text-forest-green">
                      <tr>
                        <th className="px-3 py-2">Order #</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Items / Farms</th>
                        <th className="px-3 py-2">Payment (COD)</th>
                        <th className="px-3 py-2">Total</th>
                        <th className="px-3 py-2">Placed</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-sage-green/40">
                      {customer.orders.map((order) => (
                        <tr key={order.id}>
                          <td className="px-3 py-2 font-mono font-bold">
                            <Link
                              href={`/orders/${order.id}`}
                              className="text-forest-green hover:underline"
                            >
                              {order.orderNumber}
                            </Link>
                          </td>
                          <td className="px-3 py-2">
                            <Badge
                              label={order.status}
                              tone={getStatusBadgeTone(order.status)}
                            />
                          </td>
                          <td className="px-3 py-2">
                            {order._count.items} items ·{' '}
                            {order._count.farmerOrders} farm(s)
                          </td>
                          <td className="px-3 py-2">
                            {order.payments[0]?.status ?? 'PENDING'} (COD)
                          </td>
                          <td className="px-3 py-2 font-semibold">
                            {formatInr(order.totalInr)}
                          </td>
                          <td className="px-3 py-2 text-dark-text/70">
                            {formatDateTime(order.createdAt)}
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
        open={confirmOpen}
        title={
          customer?.isActive
            ? 'Suspend Customer Account?'
            : 'Reactivate Customer Account?'
        }
        description="Account status changes are written to the Admin Audit Log."
        tone={customer?.isActive ? 'danger' : 'forest'}
        requireReason={Boolean(customer?.isActive)}
        isSubmitting={setStatus.isPending}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={(r) => void handleToggleStatus(r)}
      />
    </AdminShell>
  );
}

export default function CustomerDetailPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-light-bg" />}>
      <CustomerDetailContent />
    </Suspense>
  );
}
