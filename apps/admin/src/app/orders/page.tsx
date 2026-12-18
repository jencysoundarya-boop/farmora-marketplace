'use client';

import { OrderStatus } from '@farmora/types';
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
import { useAdminOrders } from '@/hooks/useAdminQueries';
import { formatDateTime, formatInr, getStatusBadgeTone } from '@/lib/format';

export default function OrdersPage() {
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);

  const query = useAdminOrders({
    search,
    status: status || undefined,
    from: from || undefined,
    to: to || undefined,
    page,
    limit: 15,
  });

  return (
    <AdminShell
      title="Order Management"
      subtitle="Search parent orders, inspect multi-farm sub-orders, track COD payment status, and review cancellations"
    >
      <div className="space-y-4">
        <div className="grid gap-3 rounded-2xl border border-sage-green bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search FRM-#, customer name or email..."
            className="rounded-xl border border-sage-green bg-cream px-3 py-2 text-xs text-dark-text outline-none focus:border-primary-green lg:col-span-2"
          />
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-sage-green bg-cream px-3 py-2 text-xs font-medium text-dark-text"
          >
            <option value="">All Order Statuses</option>
            {Object.values(OrderStatus).map((st) => (
              <option key={st} value={st}>
                {st}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setFrom(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-sage-green bg-cream px-3 py-2 text-xs text-dark-text"
            aria-label="From date"
          />
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setTo(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-sage-green bg-cream px-3 py-2 text-xs text-dark-text"
            aria-label="To date"
          />
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading marketplace orders..." />
        ) : query.isError || !query.data ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : query.data.items.length === 0 ? (
          <EmptyState
            title="No orders matched your filters"
            description="Try clearing search or date range filters."
          />
        ) : (
          <>
            <div className="overflow-hidden rounded-2xl border border-sage-green bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-sage-green bg-cream font-semibold uppercase tracking-wider text-forest-green">
                    <tr>
                      <th className="px-4 py-3">Order #</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Farm Sub-Orders</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">COD Payment</th>
                      <th className="px-4 py-3">Delivery</th>
                      <th className="px-4 py-3">Total</th>
                      <th className="px-4 py-3 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-green/50">
                    {query.data.items.map((order) => {
                      const payment = order.payments[0];
                      return (
                        <tr key={order.id} className="hover:bg-light-bg/50">
                          <td className="px-4 py-3">
                            <Link
                              href={`/orders/${order.id}`}
                              className="font-mono font-bold text-forest-green hover:underline"
                            >
                              {order.orderNumber}
                            </Link>
                            <p className="text-[11px] text-dark-text/60">
                              {formatDateTime(order.createdAt)}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <Link
                              href={`/customers/${order.customer.id}`}
                              className="font-semibold text-dark-text hover:underline"
                            >
                              {order.customer.fullName}
                            </Link>
                            <p className="text-[11px] text-dark-text/65">
                              {order.shippingCity}, {order.shippingState}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-semibold">
                              {order.farmerOrders.length} farm(s) ·{' '}
                              {order._count.items} item(s)
                            </p>
                            <p className="truncate max-w-[200px] text-[11px] text-dark-text/65">
                              {order.farmerOrders
                                .map((fo) => fo.farmer.farmName)
                                .join(', ')}
                            </p>
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              label={order.status}
                              tone={getStatusBadgeTone(order.status)}
                            />
                          </td>
                          <td className="px-4 py-3">
                            <Badge
                              label={`${payment?.status ?? 'PENDING'} (COD)`}
                              tone={getStatusBadgeTone(
                                payment?.status ?? 'PENDING',
                              )}
                            />
                          </td>
                          <td className="px-4 py-3">
                            {order.delivery ? (
                              <div>
                                <Badge
                                  label={order.delivery.status}
                                  tone={getStatusBadgeTone(
                                    order.delivery.status,
                                  )}
                                />
                                <p className="mt-1 text-[11px] text-dark-text/65">
                                  {order.delivery.deliveryPartner.user.fullName}
                                </p>
                              </div>
                            ) : (
                              <span className="text-dark-text/50">
                                Unassigned
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 font-bold text-forest-green">
                            {formatInr(order.totalInr)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <Link
                              href={`/orders/${order.id}`}
                              className="rounded-lg border border-sage-green px-3 py-1.5 font-semibold text-forest-green hover:bg-light-bg"
                            >
                              Inspect
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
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
    </AdminShell>
  );
}
