'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { CodIcon } from '@/components/ui/Icons';
import { KpiCard } from '@/components/ui/KpiCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { useCodOverview, useReconcileCod } from '@/hooks/useAdminQueries';
import { formatDateTime, formatInr, getStatusBadgeTone } from '@/lib/format';

export default function CodManagementPage() {
  const query = useCodOverview();
  const reconcile = useReconcileCod();
  const [selectedReconcile, setSelectedReconcile] = useState<{
    id: string;
    orderNumber: string;
    amount: string | number;
    partnerName: string;
  } | null>(null);

  const data = query.data;

  const handleConfirmReconcile = async (notes: string) => {
    if (!selectedReconcile) return;
    await reconcile.mutateAsync({
      assignmentId: selectedReconcile.id,
      notes: notes || 'Verified and settled with delivery partner',
    });
    setSelectedReconcile(null);
  };

  return (
    <AdminShell
      title="Cash on Delivery (COD) & Reconciliation"
      subtitle="COD is the sole active payment method. Track outstanding cash, partner remittances, refunds, and audit logs."
    >
      {query.isLoading ? (
        <LoadingState label="Loading COD ledger..." />
      ) : query.isError || !data ? (
        <ErrorState
          message={query.error?.message}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              title="Pending Partner Remittance"
              value={formatInr(data.summary.collectedPendingReconciliationInr)}
              subtitle={`${data.summary.pendingReconciliationCount} delivery(ies) waiting counter verify`}
              icon={<CodIcon className="h-5 w-5" />}
              highlight={
                data.summary.pendingReconciliationCount > 0 ? 'warning' : 'gold'
              }
            />
            <KpiCard
              title="Reconciled & Settled COD"
              value={formatInr(data.summary.reconciledInr)}
              subtitle={`${data.summary.reconciledCount} verified settlement(s)`}
              icon={<CodIcon className="h-5 w-5" />}
              highlight="forest"
            />
            <KpiCard
              title="Outstanding Customer COD"
              value={formatInr(data.summary.outstandingCustomerCodInr)}
              subtitle="Orders awaiting delivery & cash collection"
              icon={<CodIcon className="h-5 w-5" />}
            />
            <KpiCard
              title="Refund Records"
              value={data.summary.refundCount}
              subtitle="COD-only operations (no external gateways)"
              icon={<CodIcon className="h-5 w-5" />}
            />
          </div>

          {/* Pending Partner Reconciliations */}
          <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-bold text-forest-green">
              Pending Delivery Partner COD Reconciliations (
              {data.pendingReconciliations.length})
            </h3>
            {data.pendingReconciliations.length === 0 ? (
              <EmptyState
                title="All collected COD amounts are reconciled"
                description="No delivery partner currently holds unverified cash."
              />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-sage-green bg-cream text-forest-green">
                    <tr>
                      <th className="px-3 py-2">Order</th>
                      <th className="px-3 py-2">Delivery Partner</th>
                      <th className="px-3 py-2">Customer</th>
                      <th className="px-3 py-2">Cash Collected</th>
                      <th className="px-3 py-2">Delivered At</th>
                      <th className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-green/40">
                    {data.pendingReconciliations.map((row) => (
                      <tr key={row.id}>
                        <td className="px-3 py-2 font-mono font-bold">
                          <Link
                            href={`/orders/${row.orderId}`}
                            className="text-forest-green hover:underline"
                          >
                            {row.order.orderNumber}
                          </Link>
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {row.deliveryPartner.user.fullName}
                        </td>
                        <td className="px-3 py-2">
                          {row.order.customer.fullName}
                        </td>
                        <td className="px-3 py-2 font-bold text-amber-800">
                          {formatInr(row.codCollectedAmountInr)}
                        </td>
                        <td className="px-3 py-2 text-dark-text/70">
                          {formatDateTime(row.deliveredAt)}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedReconcile({
                                id: row.id,
                                orderNumber: row.order.orderNumber,
                                amount: row.codCollectedAmountInr,
                                partnerName: row.deliveryPartner.user.fullName,
                              })
                            }
                            className="rounded-xl bg-forest-green px-3 py-1.5 font-semibold text-white hover:bg-primary-green"
                          >
                            Reconcile Cash
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Delivery Partner COD Balance Summary + Awaiting Customer Collection */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Partner-Wise COD Balances
              </h3>
              {data.partnerBalances.length === 0 ? (
                <EmptyState title="No partner COD collections recorded yet" />
              ) : (
                <div className="space-y-2 text-xs">
                  {data.partnerBalances.map((pb) => (
                    <div
                      key={pb.partnerId}
                      className="flex items-center justify-between rounded-xl border border-sage-green/60 bg-cream px-4 py-3"
                    >
                      <div>
                        <Link
                          href={`/delivery-partners/${pb.partnerId}`}
                          className="font-bold text-forest-green hover:underline"
                        >
                          {pb.partnerName}
                        </Link>
                        <p className="text-dark-text/70">
                          Pending: {pb.pendingCount} · Reconciled:{' '}
                          {pb.reconciledCount}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-amber-800">
                          Pending: {formatInr(pb.pendingAmountInr)}
                        </p>
                        <p className="font-semibold text-primary-green">
                          Settled: {formatInr(pb.reconciledAmountInr)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Settlement History ({data.settlementHistory.length})
              </h3>
              {data.settlementHistory.length === 0 ? (
                <EmptyState title="No completed settlements yet" />
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {data.settlementHistory.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded-xl border border-sage-green/60 bg-white px-4 py-2.5"
                    >
                      <div>
                        <Link
                          href={`/orders/${s.orderId}`}
                          className="font-mono font-bold text-forest-green hover:underline"
                        >
                          {s.order.orderNumber}
                        </Link>
                        <p className="text-dark-text/70">
                          Partner: {s.deliveryPartner.user.fullName} ·{' '}
                          {s.codReconcileNotes ?? 'Reconciled'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-forest-green">
                          {formatInr(s.codCollectedAmountInr)}
                        </p>
                        <p className="text-[11px] text-dark-text/60">
                          {formatDateTime(s.codReconciledAt)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Refund Records & COD Audit Logs */}
          <section className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                Refund Records ({data.refunds.length})
              </h3>
              {data.refunds.length === 0 ? (
                <EmptyState title="No refund records in database" />
              ) : (
                <div className="space-y-2 text-xs">
                  {data.refunds.map((ref) => (
                    <div
                      key={ref.id}
                      className="flex items-center justify-between rounded-xl border border-sage-green/60 bg-cream px-4 py-2.5"
                    >
                      <div>
                        <p className="font-mono font-bold text-forest-green">
                          {ref.order.orderNumber}
                        </p>
                        <p className="text-dark-text/70">
                          {ref.reason ?? 'Refund record'}
                        </p>
                      </div>
                      <div className="text-right">
                        <Badge
                          label={ref.status}
                          tone={getStatusBadgeTone(ref.status)}
                        />
                        <p className="mt-1 font-bold">
                          {formatInr(ref.amountInr)}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-base font-bold text-forest-green">
                COD Audit Trail ({data.auditLogs.length})
              </h3>
              {data.auditLogs.length === 0 ? (
                <EmptyState title="No COD reconciliations audited yet" />
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto text-xs">
                  {data.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-sage-green/50 bg-white px-4 py-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-forest-green">
                          {log.action}
                        </span>
                        <span className="text-[11px] text-dark-text/60">
                          {formatDateTime(log.createdAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 text-dark-text/75">
                        Admin: {log.adminUser.fullName} · Resource:{' '}
                        {log.resourceType}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(selectedReconcile)}
        title={`Reconcile ${formatInr(selectedReconcile?.amount ?? 0)} for ${selectedReconcile?.orderNumber}?`}
        description={`Confirm that delivery partner ${selectedReconcile?.partnerName ?? ''} has remitted exact COD cash. Payment status will update to PAID and log to AdminAuditLog.`}
        confirmLabel="Confirm COD Reconciliation"
        requireReason={false}
        reasonLabel="Settlement Notes"
        reasonPlaceholder="Optional receipt / counter note..."
        isSubmitting={reconcile.isPending}
        onCancel={() => setSelectedReconcile(null)}
        onConfirm={(notes) => void handleConfirmReconcile(notes)}
      />
    </AdminShell>
  );
}
