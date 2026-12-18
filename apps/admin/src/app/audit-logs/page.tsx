'use client';

import { useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { useAdminAuditLogs } from '@/hooks/useAdminQueries';
import { formatDateTime } from '@/lib/format';

export default function AuditLogsPage() {
  const [actionFilter, setActionFilter] = useState('');
  const [resourceFilter, setResourceFilter] = useState('');

  const query = useAdminAuditLogs({
    limit: 100,
    action: actionFilter.trim() || undefined,
    resourceType: resourceFilter.trim() || undefined,
  });

  return (
    <AdminShell
      title="Administrator Audit Logs"
      subtitle="Immutable trail of logins, verifications, account suspensions, inventory edits, and COD reconciliations"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-sage-green bg-white p-4 text-xs">
          <input
            type="text"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            placeholder="Filter exact action (e.g. COD_RECONCILED)..."
            className="w-full rounded-xl border border-sage-green bg-cream px-3.5 py-2 sm:w-72"
          />
          <select
            value={resourceFilter}
            onChange={(e) => setResourceFilter(e.target.value)}
            className="rounded-xl border border-sage-green bg-cream px-3.5 py-2 font-medium"
          >
            <option value="">All Resource Types</option>
            <option value="User">User</option>
            <option value="FarmerProfile">FarmerProfile</option>
            <option value="DeliveryPartnerProfile">DeliveryPartnerProfile</option>
            <option value="ProduceItem">ProduceItem</option>
            <option value="Order">Order</option>
            <option value="DeliveryAssignment">DeliveryAssignment</option>
          </select>
        </div>

        {query.isLoading ? (
          <LoadingState label="Loading admin audit trail..." />
        ) : query.isError ? (
          <ErrorState
            message={query.error?.message}
            onRetry={() => void query.refetch()}
          />
        ) : (query.data ?? []).length === 0 ? (
          <EmptyState title="No audit logs matched" />
        ) : (
          <div className="overflow-hidden rounded-2xl border border-sage-green bg-white shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-sage-green bg-cream font-semibold uppercase tracking-wider text-forest-green">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Action</th>
                    <th className="px-4 py-3">Admin</th>
                    <th className="px-4 py-3">Resource</th>
                    <th className="px-4 py-3">Metadata</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-sage-green/40">
                  {(query.data ?? []).map((entry) => (
                    <tr key={entry.id} className="hover:bg-light-bg/50">
                      <td className="whitespace-nowrap px-4 py-3 text-dark-text/70">
                        {formatDateTime(entry.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge label={entry.action} tone="forest" />
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-dark-text">
                          {entry.adminUser.fullName}
                        </p>
                        <p className="text-[11px] text-dark-text/60">
                          {entry.adminUser.email}
                        </p>
                      </td>
                      <td className="px-4 py-3 font-mono text-[11px]">
                        {entry.resourceType}: {entry.resourceId}
                      </td>
                      <td className="max-w-xs truncate px-4 py-3 font-mono text-[11px] text-dark-text/75">
                        {entry.metadata ? JSON.stringify(entry.metadata) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
