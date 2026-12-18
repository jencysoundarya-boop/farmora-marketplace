'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  BarMetricChart,
  HorizontalRankChart,
} from '@/components/charts/AdminCharts';
import { AdminShell } from '@/components/layout/AdminShell';
import {
  CodIcon,
  CustomersIcon,
  DeliveryIcon,
  FarmersIcon,
  OrdersIcon,
  ProduceIcon,
} from '@/components/ui/Icons';
import { KpiCard } from '@/components/ui/KpiCard';
import { ErrorState, LoadingState } from '@/components/ui/StateViews';
import { useDashboardOverview } from '@/hooks/useAdminQueries';
import { formatInr } from '@/lib/format';

export function AdminOverview() {
  const query = useDashboardOverview();
  const [salesWindow, setSalesWindow] = useState<'daily' | 'weekly' | 'monthly'>(
    'daily',
  );

  const data = query.data;

  const salesChartData =
    salesWindow === 'daily'
      ? (data?.charts.dailySales ?? []).map((d) => ({
          label: d.label,
          value: d.salesInr,
          secondary: `${d.orders} orders`,
        }))
      : salesWindow === 'weekly'
        ? (data?.charts.weeklySales ?? []).map((w) => ({
            label: w.label,
            value: w.salesInr,
            secondary: `${w.orders} orders`,
          }))
        : (data?.charts.monthlySales ?? []).map((m) => ({
            label: m.label,
            value: m.salesInr,
            secondary: `${m.orders} orders`,
          }));

  return (
    <AdminShell
      title="Marketplace Operations Overview"
      subtitle="Live database metrics across customers, farmers, deliveries, inventory, and COD settlement"
    >
      {query.isLoading ? (
        <LoadingState label="Aggregating FARMORA live metrics..." />
      ) : query.isError || !data ? (
        <ErrorState
          message={query.error?.message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="space-y-6">
          {/* Actionable Alert Banner */}
          {data.metrics.pendingFarmerApprovals > 0 ||
          data.metrics.pendingDeliveryApprovals > 0 ||
          data.metrics.codPendingRemittanceInr > 0 ||
          data.metrics.deliveryPerformance.failedCount > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-accent-gold bg-cream px-5 py-4">
              <div className="flex flex-wrap items-center gap-3 text-xs font-medium text-dark-text">
                <span className="rounded-full bg-accent-gold px-2.5 py-0.5 font-bold text-dark-text">
                  Attention Required
                </span>
                {data.metrics.pendingFarmerApprovals > 0 ? (
                  <Link href="/farmers" className="underline hover:text-forest-green">
                    {data.metrics.pendingFarmerApprovals} farmer approval(s)
                  </Link>
                ) : null}
                {data.metrics.pendingDeliveryApprovals > 0 ? (
                  <Link
                    href="/delivery-partners"
                    className="underline hover:text-forest-green"
                  >
                    {data.metrics.pendingDeliveryApprovals} rider verification(s)
                  </Link>
                ) : null}
                {data.metrics.codPendingRemittanceInr > 0 ? (
                  <Link href="/cod" className="underline hover:text-forest-green">
                    {formatInr(data.metrics.codPendingRemittanceInr)} COD pending
                    reconciliation
                  </Link>
                ) : null}
                {data.metrics.deliveryPerformance.failedCount > 0 ? (
                  <Link
                    href="/deliveries"
                    className="underline hover:text-red-800"
                  >
                    {data.metrics.deliveryPerformance.failedCount} failed
                    delivery(ies)
                  </Link>
                ) : null}
              </div>
              <Link
                href="/notifications"
                className="text-xs font-semibold text-forest-green hover:underline"
              >
                View All Alerts →
              </Link>
            </div>
          ) : null}

          {/* Primary KPI Grid */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Total Order Value"
              value={formatInr(data.metrics.totalOrderValueInr)}
              subtitle={`${data.metrics.totalOrders} total (${data.metrics.completedOrders} delivered)`}
              icon={<OrdersIcon className="h-5 w-5" />}
              highlight="forest"
            />
            <KpiCard
              title="COD Collected (Total)"
              value={formatInr(data.metrics.codCollectedInr)}
              subtitle={`Reconciled ${formatInr(data.metrics.codReconciledInr)} · Pending ${formatInr(data.metrics.codPendingRemittanceInr)}`}
              icon={<CodIcon className="h-5 w-5" />}
              highlight="gold"
            />
            <KpiCard
              title="COD Outstanding"
              value={formatInr(data.metrics.codOutstandingInr)}
              subtitle="Awaiting collection on active COD orders"
              icon={<CodIcon className="h-5 w-5" />}
            />
            <KpiCard
              title="Delivery Performance"
              value={`${data.metrics.deliveryPerformance.completionRatePct}%`}
              subtitle={`${data.metrics.deliveryPerformance.deliveredCount} delivered · ${data.metrics.deliveryPerformance.activeCount} active · ${data.metrics.deliveryPerformance.failedCount} failed`}
              icon={<DeliveryIcon className="h-5 w-5" />}
            />
          </section>

          {/* Secondary Marketplace KPIs */}
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Customers"
              value={data.metrics.totalCustomers}
              subtitle="Registered customer accounts"
              icon={<CustomersIcon className="h-5 w-5" />}
            />
            <KpiCard
              title="Farmers"
              value={`${data.metrics.verifiedFarmers} / ${data.metrics.totalFarmers}`}
              subtitle={`${data.metrics.pendingFarmerApprovals} pending verification`}
              icon={<FarmersIcon className="h-5 w-5" />}
              highlight={
                data.metrics.pendingFarmerApprovals > 0 ? 'warning' : 'default'
              }
            />
            <KpiCard
              title="Delivery Partners"
              value={data.metrics.totalDeliveryPartners}
              subtitle={`${data.metrics.pendingDeliveryApprovals} pending verification`}
              icon={<DeliveryIcon className="h-5 w-5" />}
              highlight={
                data.metrics.pendingDeliveryApprovals > 0 ? 'warning' : 'default'
              }
            />
            <KpiCard
              title="Products & Orders"
              value={`${data.metrics.activeProducts} / ${data.metrics.totalProducts}`}
              subtitle={`${data.metrics.lowStockProductsCount} low stock · ${data.metrics.pendingOrders} active / ${data.metrics.cancelledOrders} cancelled orders`}
              icon={<ProduceIcon className="h-5 w-5" />}
            />
          </section>

          {/* Sales + Order Trends Charts */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-forest-green">
                  Sales Analytics
                </span>
                <div className="inline-flex rounded-xl border border-sage-green bg-white p-1 text-xs">
                  {(['daily', 'weekly', 'monthly'] as const).map((win) => (
                    <button
                      key={win}
                      type="button"
                      onClick={() => setSalesWindow(win)}
                      className={`rounded-lg px-3 py-1 font-semibold capitalize transition ${
                        salesWindow === win
                          ? 'bg-forest-green text-white'
                          : 'text-dark-text/75 hover:bg-light-bg'
                      }`}
                    >
                      {win}
                    </button>
                  ))}
                </div>
              </div>
              <BarMetricChart
                title={`${salesWindow.charAt(0).toUpperCase() + salesWindow.slice(1)} Sales Revenue`}
                subtitle="Excludes cancelled orders"
                data={salesChartData}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-forest-green">
                  Order Volume (Last 14 Days)
                </span>
              </div>
              <BarMetricChart
                title="Daily Order Trends"
                subtitle="Total customer orders placed per day"
                data={(data.charts.orderTrends ?? []).map((t) => ({
                  label: t.label,
                  value: t.orders,
                  secondary: `${t.cancelled} cancelled`,
                }))}
                valueFormatter={(v) => String(v)}
              />
            </div>
          </section>

          {/* Farmer Performance + Delivery Partner Performance */}
          <section className="grid gap-6 lg:grid-cols-2">
            <HorizontalRankChart
              title="Top Farmer Performance"
              subtitle="Gross revenue across active & fulfilled farmer sub-orders"
              items={(data.charts.farmerPerformance ?? []).map((f) => ({
                id: f.farmerId,
                label: f.farmName,
                value: f.revenueInr,
                valueLabel: formatInr(f.revenueInr),
                meta: `${f.orders} sub-orders (${f.rejected} rejected)`,
              }))}
            />

            <HorizontalRankChart
              title="Delivery Partner Performance"
              subtitle="Completed vs active and failed deliveries by partner"
              items={(data.charts.deliveryPerformance ?? []).map((dp) => ({
                id: dp.partnerId,
                label: dp.name,
                value: dp.delivered,
                valueLabel: `${dp.delivered} delivered`,
                meta: `${dp.active} active · ${dp.failed} failed`,
              }))}
            />
          </section>
        </div>
      )}
    </AdminShell>
  );
}
