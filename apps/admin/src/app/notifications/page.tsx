'use client';

import Link from 'next/link';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { KpiCard } from '@/components/ui/KpiCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import {
  useAdminNotifications,
  useIntegrationsStatus,
  useMarkAllNotificationsRead,
  useMarkNotificationRead,
  useRetryFailedNotifications,
} from '@/hooks/useAdminQueries';
import { formatDateTime, getStatusBadgeTone } from '@/lib/format';

export default function NotificationsPage() {
  const query = useAdminNotifications();
  const integrationsQuery = useIntegrationsStatus();
  const retryFailed = useRetryFailedNotifications();
  const markRead = useMarkNotificationRead();
  const markAllRead = useMarkAllNotificationsRead();

  const data = query.data;
  const intData = integrationsQuery.data;

  return (
    <AdminShell
      title="Admin Notification Center"
      subtitle="Pending approvals, new COD orders, delivery failures, low inventory alerts, and COD remittance queues"
    >
      {query.isLoading ? (
        <LoadingState label="Loading alerts..." />
      ) : query.isError || !data ? (
        <ErrorState
          message={query.error?.message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Link href="/farmers" className="block">
              <KpiCard
                title="Pending Farmer Approvals"
                value={data.summary.pendingFarmers}
                subtitle="Click to review farm registrations"
                highlight={data.summary.pendingFarmers > 0 ? 'warning' : 'default'}
              />
            </Link>
            <Link href="/delivery-partners" className="block">
              <KpiCard
                title="Pending Delivery Partner Approvals"
                value={data.summary.pendingDeliveryPartners}
                subtitle="Click to review licences & KYC"
                highlight={
                  data.summary.pendingDeliveryPartners > 0
                    ? 'warning'
                    : 'default'
                }
              />
            </Link>
            <Link href="/orders" className="block">
              <KpiCard
                title="New / Pending Orders"
                value={data.summary.pendingNewOrders}
                subtitle="Awaiting farm confirmation"
              />
            </Link>
            <Link href="/deliveries" className="block">
              <KpiCard
                title="Failed Deliveries"
                value={data.summary.failedDeliveries}
                subtitle="Inspect delivery failure reasons"
                highlight={data.summary.failedDeliveries > 0 ? 'warning' : 'default'}
              />
            </Link>
            <Link href="/products" className="block">
              <KpiCard
                title="Low Inventory Alerts"
                value={data.summary.lowStockProducts}
                subtitle="Produce items at or below threshold"
                highlight={data.summary.lowStockProducts > 0 ? 'warning' : 'default'}
              />
            </Link>
            <Link href="/cod" className="block">
              <KpiCard
                title="COD Reconciliation Alerts"
                value={data.summary.pendingCodReconciliations}
                subtitle="Cash collected awaiting admin counter verify"
                highlight={
                  data.summary.pendingCodReconciliations > 0
                    ? 'gold'
                    : 'default'
                }
              />
            </Link>
          </div>

          <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-forest-green">
                  Notification Event Stream ({data.unreadCount} unread)
                </h3>
                <p className="text-xs text-dark-text/65">
                  Powered by NotificationEvent records emitted across FARMORA
                </p>
              </div>
              {data.unreadCount > 0 ? (
                <button
                  type="button"
                  disabled={markAllRead.isPending}
                  onClick={() => markAllRead.mutate()}
                  className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-primary-green"
                >
                  Mark All Read
                </button>
              ) : null}
            </div>

            {data.items.length === 0 ? (
              <EmptyState
                title="No notification events yet"
                description="Events appear here as farmers/partners register, orders arrive, stock runs low, or COD awaits reconciliation."
              />
            ) : (
              <div className="space-y-2.5">
                {data.items.map((item) => (
                  <div
                    key={item.id}
                    className={`flex flex-wrap items-start justify-between gap-3 rounded-xl border p-4 text-xs ${
                      item.readAt
                        ? 'border-sage-green/60 bg-white'
                        : 'border-accent-gold bg-cream'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge
                          label={item.eventType}
                          tone={item.readAt ? 'neutral' : 'gold'}
                        />
                        <span className="font-bold text-forest-green">
                          {item.title}
                        </span>
                      </div>
                      <p className="text-dark-text/80">{item.message}</p>
                      <p className="text-[11px] text-dark-text/55">
                        {formatDateTime(item.createdAt)}
                      </p>
                    </div>
                    {!item.readAt ? (
                      <button
                        type="button"
                        onClick={() => markRead.mutate(item.id)}
                        className="rounded-lg border border-sage-green bg-white px-3 py-1.5 font-semibold text-forest-green hover:bg-light-bg"
                      >
                        Mark Read
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Phase 9 Integration Providers, Monitoring & Retry Queue */}
          <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-forest-green">
                  External Integrations &amp; Delivery Reliability
                </h3>
                <p className="text-xs text-dark-text/65">
                  Provider adapters, notification delivery retries, and API health monitoring
                </p>
              </div>
              <button
                type="button"
                disabled={retryFailed.isPending}
                onClick={() => retryFailed.mutate()}
                className="rounded-xl bg-accent-gold px-4 py-2 text-xs font-bold text-dark-text hover:brightness-95 disabled:opacity-50"
              >
                {retryFailed.isPending
                  ? 'Retrying...'
                  : 'Run Retry Queue Pass'}
              </button>
            </div>

            {intData ? (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2 text-xs">
                  {Object.entries(intData.providers).map(([key, val]) => (
                    <span
                      key={key}
                      className="rounded-xl border border-sage-green bg-cream px-3 py-1.5 font-semibold text-forest-green"
                    >
                      {key.toUpperCase()}: {val}
                    </span>
                  ))}
                  <span className="rounded-xl border border-sage-green bg-light-bg px-3 py-1.5 font-semibold text-dark-text">
                    Requests: {intData.monitoring.totalRequests} · Avg Latency:{' '}
                    {intData.monitoring.avgLatencyMs}ms · 5xx Errors:{' '}
                    {intData.monitoring.serverErrorCount}
                  </span>
                </div>

                {intData.recentDeliveryLogs.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-sage-green bg-cream text-forest-green">
                        <tr>
                          <th className="px-3 py-2">Channel</th>
                          <th className="px-3 py-2">Provider</th>
                          <th className="px-3 py-2">Status</th>
                          <th className="px-3 py-2">Attempts</th>
                          <th className="px-3 py-2">Note / Error</th>
                          <th className="px-3 py-2">Timestamp</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-green/40">
                        {intData.recentDeliveryLogs.slice(0, 12).map((log) => (
                          <tr key={log.id}>
                            <td className="px-3 py-2 font-semibold">{log.channel}</td>
                            <td className="px-3 py-2">{log.provider}</td>
                            <td className="px-3 py-2">
                              <Badge
                                label={log.status}
                                tone={getStatusBadgeTone(log.status)}
                              />
                            </td>
                            <td className="px-3 py-2">{log.attemptCount}</td>
                            <td className="px-3 py-2 text-dark-text/70">
                              {log.lastError ?? 'Delivered cleanly'}
                            </td>
                            <td className="px-3 py-2 text-dark-text/60">
                              {formatDateTime(log.createdAt)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-dark-text/60">
                Loading provider metrics...
              </p>
            )}
          </section>
        </div>
      )}
    </AdminShell>
  );
}
