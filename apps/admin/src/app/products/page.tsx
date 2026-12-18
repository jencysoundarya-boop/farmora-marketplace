'use client';

import { ProduceCategory } from '@farmora/types';
import { useState } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import {
  EmptyState,
  ErrorState,
  LoadingState,
  PaginationBar,
} from '@/components/ui/StateViews';
import {
  useAdminProducts,
  useProductActions,
  useStockLogs,
} from '@/hooks/useAdminQueries';
import { resolveMediaUrl } from '@/lib/api-client';
import { formatDateTime, formatInr } from '@/lib/format';
import type { AdminProduceItem } from '@/types/admin';

const STOCK_FILTERS = [
  { key: 'all', label: 'All Stock' },
  { key: 'active', label: 'Active' },
  { key: 'inactive', label: 'Inactive' },
  { key: 'low', label: 'Low Stock Alerts' },
  { key: 'out', label: 'Out of Stock' },
] as const;

export default function ProductsPage() {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [stockStatus, setStockStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [tab, setTab] = useState<'catalog' | 'logs'>('catalog');

  const [editItem, setEditItem] = useState<AdminProduceItem | null>(null);
  const [editCategory, setEditCategory] = useState<ProduceCategory>(
    ProduceCategory.VEGETABLES,
  );
  const [editSubcategory, setEditSubcategory] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editDiscount, setEditDiscount] = useState('');
  const [editThreshold, setEditThreshold] = useState('');

  const [stockItem, setStockItem] = useState<AdminProduceItem | null>(null);
  const [stockMode, setStockMode] = useState<'SET' | 'DELTA'>('DELTA');
  const [stockQty, setStockQty] = useState('');
  const [stockReason, setStockReason] = useState('');

  const productsQuery = useAdminProducts({
    search,
    category: category || undefined,
    stockStatus,
    page,
    limit: 15,
  });
  const stockLogsQuery = useStockLogs(50);
  const actions = useProductActions();

  const openEditModal = (item: AdminProduceItem) => {
    setEditItem(item);
    setEditCategory(item.category);
    setEditSubcategory(item.subcategory ?? '');
    setEditPrice(String(item.priceInr));
    setEditDiscount(String(item.discountPercent ?? 0));
    setEditThreshold(String(item.lowStockThreshold ?? 5));
  };

  const handleSaveEdit = async () => {
    if (!editItem) return;
    await actions.update.mutateAsync({
      id: editItem.id,
      payload: {
        category: editCategory,
        subcategory: editSubcategory.trim() || undefined,
        priceInr: Number(editPrice),
        discountPercent: Number(editDiscount),
        lowStockThreshold: Number(editThreshold),
      },
    });
    setEditItem(null);
  };

  const openStockModal = (item: AdminProduceItem) => {
    setStockItem(item);
    setStockMode('DELTA');
    setStockQty('');
    setStockReason('');
  };

  const handleSaveStock = async () => {
    if (!stockItem || !stockReason.trim()) return;
    await actions.adjustStock.mutateAsync({
      id: stockItem.id,
      payload: {
        mode: stockMode,
        quantity: Number(stockQty),
        reason: stockReason.trim(),
      },
    });
    setStockItem(null);
  };

  return (
    <AdminShell
      title="Products & Inventory Management"
      subtitle="Manage produce categories, pricing & discounts, stock availability, and audit inventory logs"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-sage-green bg-white p-1 text-xs">
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`rounded-lg px-4 py-2 font-semibold transition ${
                tab === 'catalog'
                  ? 'bg-forest-green text-white'
                  : 'text-dark-text hover:bg-light-bg'
              }`}
            >
              Produce Catalog &amp; Low Stock
            </button>
            <button
              type="button"
              onClick={() => setTab('logs')}
              className={`rounded-lg px-4 py-2 font-semibold transition ${
                tab === 'logs'
                  ? 'bg-forest-green text-white'
                  : 'text-dark-text hover:bg-light-bg'
              }`}
            >
              Stock Adjustment Logs
            </button>
          </div>
        </div>

        {tab === 'catalog' ? (
          <>
            <div className="flex flex-col gap-3 rounded-2xl border border-sage-green bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap gap-1.5">
                {STOCK_FILTERS.map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => {
                      setStockStatus(f.key);
                      setPage(1);
                    }}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                      stockStatus === f.key
                        ? 'bg-forest-green text-white'
                        : 'bg-light-bg text-dark-text hover:bg-sage-green/60'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                <select
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setPage(1);
                  }}
                  className="rounded-xl border border-sage-green bg-cream px-3 py-2 text-xs font-medium text-dark-text outline-none"
                >
                  <option value="">All Categories</option>
                  {Object.values(ProduceCategory).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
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
                  placeholder="Search produce, farm, subcategory..."
                  className="w-full rounded-xl border border-sage-green bg-cream px-3.5 py-2 text-xs text-dark-text outline-none focus:border-primary-green sm:w-64"
                />
              </div>
            </div>

            {productsQuery.isLoading ? (
              <LoadingState label="Loading produce inventory..." />
            ) : productsQuery.isError || !productsQuery.data ? (
              <ErrorState
                message={productsQuery.error?.message}
                onRetry={() => void productsQuery.refetch()}
              />
            ) : productsQuery.data.items.length === 0 ? (
              <EmptyState
                title="No produce items found"
                description="Try clearing search or category filters."
              />
            ) : (
              <>
                <div className="overflow-hidden rounded-2xl border border-sage-green bg-white shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-sage-green bg-cream font-semibold uppercase tracking-wider text-forest-green">
                        <tr>
                          <th className="px-4 py-3">Produce &amp; Farm</th>
                          <th className="px-4 py-3">Category</th>
                          <th className="px-4 py-3">Price / Discount</th>
                          <th className="px-4 py-3">Stock / Threshold</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-sage-green/50">
                        {productsQuery.data.items.map((item) => {
                          const qty = Number(item.availableQty);
                          const threshold = Number(item.lowStockThreshold);
                          const isOut = qty <= 0;
                          const isLow = qty > 0 && qty <= threshold;
                          const imgUrl = resolveMediaUrl(item.imageUrl);

                          return (
                            <tr key={item.id} className="hover:bg-light-bg/50">
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-3">
                                  {imgUrl ? (
                                    <img
                                      src={imgUrl}
                                      alt={item.name}
                                      className="h-10 w-10 rounded-lg border border-sage-green object-cover"
                                    />
                                  ) : (
                                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sage-green text-xs font-bold text-forest-green">
                                      {item.name.slice(0, 2).toUpperCase()}
                                    </div>
                                  )}
                                  <div>
                                    <p className="font-bold text-forest-green">
                                      {item.name}
                                    </p>
                                    <p className="text-[11px] text-dark-text/70">
                                      {item.farmer?.farmName ?? 'Farm'} ·{' '}
                                      {item.farmer?.city ?? ''}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium">{item.category}</p>
                                {item.subcategory ? (
                                  <p className="text-[11px] text-dark-text/65">
                                    {item.subcategory}
                                  </p>
                                ) : null}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-forest-green">
                                  {formatInr(item.priceInr)} / {item.unit}
                                </p>
                                {Number(item.discountPercent) > 0 ? (
                                  <Badge
                                    label={`${Number(item.discountPercent)}% OFF`}
                                    tone="gold"
                                  />
                                ) : null}
                              </td>
                              <td className="px-4 py-3">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold">
                                    {item.availableQty} {item.unit}
                                  </span>
                                  {isOut ? (
                                    <Badge label="OUT" tone="danger" />
                                  ) : isLow ? (
                                    <Badge label="LOW" tone="gold" />
                                  ) : null}
                                </div>
                                <p className="text-[11px] text-dark-text/60">
                                  Alert &le; {item.lowStockThreshold} {item.unit}
                                </p>
                              </td>
                              <td className="px-4 py-3">
                                <Badge
                                  label={item.isAvailable ? 'ACTIVE' : 'INACTIVE'}
                                  tone={item.isAvailable ? 'forest' : 'neutral'}
                                />
                              </td>
                              <td className="px-4 py-3 text-right">
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => openEditModal(item)}
                                    className="rounded-lg border border-sage-green px-2.5 py-1 font-semibold text-forest-green hover:bg-light-bg"
                                  >
                                    Edit Price/Cat
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openStockModal(item)}
                                    className="rounded-lg border border-sage-green bg-cream px-2.5 py-1 font-semibold text-dark-text hover:bg-sage-green/50"
                                  >
                                    Adjust Stock
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      actions.update.mutate({
                                        id: item.id,
                                        payload: {
                                          isAvailable: !item.isAvailable,
                                        },
                                      })
                                    }
                                    className={`rounded-lg px-2.5 py-1 font-semibold ${
                                      item.isAvailable
                                        ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                                        : 'bg-forest-green text-white hover:bg-primary-green'
                                    }`}
                                  >
                                    {item.isAvailable ? 'Deactivate' : 'Activate'}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                <PaginationBar
                  page={productsQuery.data.page}
                  totalPages={productsQuery.data.totalPages}
                  total={productsQuery.data.total}
                  onPageChange={setPage}
                />
              </>
            )}
          </>
        ) : (
          <section className="rounded-2xl border border-sage-green bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-base font-bold text-forest-green">
              Recent Stock Adjustment Logs
            </h3>
            {stockLogsQuery.isLoading ? (
              <LoadingState label="Loading stock logs..." />
            ) : (stockLogsQuery.data ?? []).length === 0 ? (
              <EmptyState title="No inventory stock movements logged yet" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-sage-green bg-cream text-forest-green">
                    <tr>
                      <th className="px-3 py-2">Produce</th>
                      <th className="px-3 py-2">Farm</th>
                      <th className="px-3 py-2">Previous</th>
                      <th className="px-3 py-2">Delta</th>
                      <th className="px-3 py-2">New Qty</th>
                      <th className="px-3 py-2">Reason</th>
                      <th className="px-3 py-2">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sage-green/40">
                    {(stockLogsQuery.data ?? []).map((log) => (
                      <tr key={log.id}>
                        <td className="px-3 py-2 font-semibold text-forest-green">
                          {log.produceItem.name}
                        </td>
                        <td className="px-3 py-2">
                          {log.produceItem.farmer.farmName}
                        </td>
                        <td className="px-3 py-2">
                          {log.previousQty} {log.produceItem.unit}
                        </td>
                        <td
                          className={`px-3 py-2 font-bold ${
                            Number(log.deltaQty) < 0
                              ? 'text-red-700'
                              : 'text-primary-green'
                          }`}
                        >
                          {Number(log.deltaQty) > 0 ? '+' : ''}
                          {log.deltaQty}
                        </td>
                        <td className="px-3 py-2 font-semibold">
                          {log.newQty} {log.produceItem.unit}
                        </td>
                        <td className="px-3 py-2">{log.reason}</td>
                        <td className="px-3 py-2 text-dark-text/65">
                          {formatDateTime(log.createdAt)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
      </div>

      {/* Edit Pricing/Category Modal */}
      {editItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-sage-green bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-forest-green">
              Edit {editItem.name}
            </h3>
            <div className="mt-4 space-y-3 text-xs">
              <div>
                <label className="font-semibold text-dark-text/75">
                  Category
                </label>
                <select
                  value={editCategory}
                  onChange={(e) =>
                    setEditCategory(e.target.value as ProduceCategory)
                  }
                  className="mt-1 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm"
                >
                  {Object.values(ProduceCategory).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-semibold text-dark-text/75">
                  Subcategory
                </label>
                <input
                  type="text"
                  value={editSubcategory}
                  onChange={(e) => setEditSubcategory(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-semibold text-dark-text/75">
                    Price (₹)
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={editPrice}
                    onChange={(e) => setEditPrice(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-dark-text/75">
                    Discount (%)
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="90"
                    step="0.5"
                    value={editDiscount}
                    onChange={(e) => setEditDiscount(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="font-semibold text-dark-text/75">
                    Low Alert
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={editThreshold}
                    onChange={(e) => setEditThreshold(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="rounded-xl border border-sage-green px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actions.update.isPending}
                onClick={() => void handleSaveEdit()}
                className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-primary-green"
              >
                {actions.update.isPending ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* Adjust Stock Modal */}
      {stockItem ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-dark-text/50 p-4">
          <div className="w-full max-w-md rounded-2xl border border-sage-green bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-forest-green">
              Adjust Stock: {stockItem.name}
            </h3>
            <p className="mt-1 text-xs text-dark-text/70">
              Current Stock: {stockItem.availableQty} {stockItem.unit}
            </p>
            <div className="mt-4 space-y-3 text-xs">
              <div className="flex gap-2">
                {(['DELTA', 'SET'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setStockMode(m)}
                    className={`flex-1 rounded-xl border px-3 py-2 font-semibold ${
                      stockMode === m
                        ? 'border-forest-green bg-forest-green text-white'
                        : 'border-sage-green bg-cream text-dark-text'
                    }`}
                  >
                    {m === 'DELTA' ? 'Add / Subtract Delta' : 'Set Exact Qty'}
                  </button>
                ))}
              </div>
              <div>
                <label className="font-semibold text-dark-text/75">
                  {stockMode === 'DELTA' ? 'Quantity Change (+/-)' : 'New Exact Quantity'}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={stockQty}
                  onChange={(e) => setStockQty(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="font-semibold text-dark-text/75">
                  Audit Reason *
                </label>
                <input
                  type="text"
                  value={stockReason}
                  onChange={(e) => setStockReason(e.target.value)}
                  placeholder="e.g. Spoilage deduction / QA recount"
                  className="mt-1 w-full rounded-xl border border-sage-green bg-cream px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setStockItem(null)}
                className="rounded-xl border border-sage-green px-4 py-2 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  actions.adjustStock.isPending ||
                  !stockQty ||
                  !stockReason.trim()
                }
                onClick={() => void handleSaveStock()}
                className="rounded-xl bg-forest-green px-4 py-2 text-xs font-semibold text-white hover:bg-primary-green disabled:opacity-50"
              >
                {actions.adjustStock.isPending ? 'Updating...' : 'Apply Stock Update'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}
