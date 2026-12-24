'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { AdminShell } from '@/components/layout/AdminShell';
import { Badge } from '@/components/ui/Badge';
import { KpiCard } from '@/components/ui/KpiCard';
import { EmptyState, ErrorState, LoadingState } from '@/components/ui/StateViews';
import { apiRequest } from '@/lib/api-client';
import { formatDateTime, formatInr } from '@/lib/format';

type DiscountType = 'PERCENTAGE' | 'FIXED' | 'FREE_DELIVERY';

interface CouponRecord {
  id: string;
  code: string;
  title: string;
  description: string | null;
  terms: string | null;
  discountType: DiscountType;
  discountValue: string | number;
  maxDiscountAmountInr: string | number | null;
  minOrderAmountInr: string | number;
  startDate: string;
  expiryDate: string;
  usageLimit: number | null;
  perCustomerLimit: number;
  usedCount: number;
  firstOrderOnly: boolean;
  isActive: boolean;
  allowStacking: boolean;
  campaignTag: string | null;
  applicableCategories: Array<{ category: string }>;
  applicableProducts: Array<{ produceItem: { id: string; name: string } }>;
  _count?: { redemptions: number };
}

interface CouponAnalytics {
  summary: {
    totalCoupons: number;
    activeCoupons: number;
    expiredCoupons: number;
    totalRedemptions: number;
    restoredRedemptions: number;
    totalDiscountGivenInr: number;
    couponRevenueInr: number;
  };
  topCoupons: Array<{
    couponId: string;
    code: string;
    title: string;
    redemptions: number;
    discountGivenInr: number;
    revenueGeneratedInr: number;
  }>;
  customerUsage: Array<{
    customerId: string;
    name: string;
    email: string;
    redemptions: number;
    totalSavedInr: number;
  }>;
}

interface RedemptionEntry {
  id: string;
  status: string;
  discountAmountInr: string | number;
  orderSubtotalInr: string | number;
  redeemedAt: string;
  restoredAt: string | null;
  order: {
    orderNumber: string;
    totalInr: string | number;
    status: string;
    customer: { fullName: string; email: string };
  };
}

const CATEGORIES = [
  'VEGETABLES',
  'FRUITS',
  'LEAFY_GREENS',
  'GRAINS_PULSES',
  'DAIRY_EGGS',
  'HERBS_SPICES',
];

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponRecord[]>([]);
  const [analytics, setAnalytics] = useState<CouponAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CouponRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [redemptionsFor, setRedemptionsFor] = useState<CouponRecord | null>(null);
  const [redemptions, setRedemptions] = useState<RedemptionEntry[]>([]);

  // Form state
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [terms, setTerms] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('PERCENTAGE');
  const [discountValue, setDiscountValue] = useState('10');
  const [maxDiscountAmountInr, setMaxDiscountAmountInr] = useState('');
  const [minOrderAmountInr, setMinOrderAmountInr] = useState('0');
  const [expiryDate, setExpiryDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 86400_000);
    return d.toISOString().slice(0, 10);
  });
  const [usageLimit, setUsageLimit] = useState('');
  const [perCustomerLimit, setPerCustomerLimit] = useState('1');
  const [campaignTag, setCampaignTag] = useState('');
  const [firstOrderOnly, setFirstOrderOnly] = useState(false);
  const [allowStacking, setAllowStacking] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('from', fromDate);
      if (toDate) qs.set('to', toDate);
      const qStr = qs.toString() ? `?${qs.toString()}` : '';
      const [list, stats] = await Promise.all([
        apiRequest<CouponRecord[]>('/admin/coupons'),
        apiRequest<CouponAnalytics>(`/admin/coupons/analytics${qStr}`),
      ]);
      setCoupons(list);
      setAnalytics(stats);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load coupons.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    let cancelled = false;
    const qs = new URLSearchParams();
    if (fromDate) qs.set('from', fromDate);
    if (toDate) qs.set('to', toDate);
    const qStr = qs.toString() ? `?${qs.toString()}` : '';

    Promise.all([
      apiRequest<CouponRecord[]>('/admin/coupons'),
      apiRequest<CouponAnalytics>(`/admin/coupons/analytics${qStr}`),
    ])
      .then(([list, stats]) => {
        if (cancelled) return;
        setCoupons(list);
        setAnalytics(stats);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load coupons.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fromDate, toDate]);

  const openCreate = () => {
    setEditing(null);
    setCode('');
    setTitle('');
    setDescription('');
    setTerms('');
    setDiscountType('PERCENTAGE');
    setDiscountValue('10');
    setMaxDiscountAmountInr('');
    setMinOrderAmountInr('0');
    const d = new Date(Date.now() + 30 * 86400_000);
    setExpiryDate(d.toISOString().slice(0, 10));
    setUsageLimit('');
    setPerCustomerLimit('1');
    setCampaignTag('');
    setFirstOrderOnly(false);
    setAllowStacking(false);
    setIsActive(true);
    setSelectedCategories([]);
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (c: CouponRecord) => {
    setEditing(c);
    setCode(c.code);
    setTitle(c.title);
    setDescription(c.description ?? '');
    setTerms(c.terms ?? '');
    setDiscountType(c.discountType);
    setDiscountValue(String(c.discountValue));
    setMaxDiscountAmountInr(
      c.maxDiscountAmountInr !== null ? String(c.maxDiscountAmountInr) : '',
    );
    setMinOrderAmountInr(String(c.minOrderAmountInr));
    setExpiryDate(c.expiryDate.slice(0, 10));
    setUsageLimit(c.usageLimit !== null ? String(c.usageLimit) : '');
    setPerCustomerLimit(String(c.perCustomerLimit));
    setCampaignTag(c.campaignTag ?? '');
    setFirstOrderOnly(c.firstOrderOnly);
    setAllowStacking(c.allowStacking);
    setIsActive(c.isActive);
    setSelectedCategories(c.applicableCategories.map((x) => x.category));
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        ...(!editing ? { code: code.trim().toUpperCase() } : {}),
        title: title.trim(),
        description: description.trim() || undefined,
        terms: terms.trim() || undefined,
        discountType,
        discountValue: discountType === 'FREE_DELIVERY' ? 0 : Number(discountValue),
        maxDiscountAmountInr: maxDiscountAmountInr ? Number(maxDiscountAmountInr) : null,
        minOrderAmountInr: Number(minOrderAmountInr || 0),
        expiryDate: `${expiryDate}T23:59:59.999Z`,
        usageLimit: usageLimit ? Number(usageLimit) : null,
        perCustomerLimit: Number(perCustomerLimit || 1),
        campaignTag: campaignTag.trim() || null,
        firstOrderOnly,
        allowStacking,
        isActive,
        categories: selectedCategories,
      };
      if (editing) {
        await apiRequest(`/admin/coupons/${editing.id}`, {
          method: 'PATCH',
          body: payload,
        });
      } else {
        await apiRequest('/admin/coupons', {
          method: 'POST',
          body: payload,
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save coupon.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async (c: CouponRecord) => {
    await apiRequest(`/admin/coupons/${c.id}/status`, {
      method: 'PATCH',
      body: { isActive: !c.isActive },
    });
    await loadAll();
  };

  const handleDelete = async (c: CouponRecord) => {
    if (!window.confirm(`Delete or deactivate coupon ${c.code}?`)) return;
    await apiRequest(`/admin/coupons/${c.id}`, { method: 'DELETE' });
    await loadAll();
  };

  const openRedemptions = async (c: CouponRecord) => {
    setRedemptionsFor(c);
    const list = await apiRequest<RedemptionEntry[]>(
      `/admin/coupons/${c.id}/redemptions`,
    );
    setRedemptions(list);
  };

  return (
    <AdminShell
      title="Marketing · Coupon Management"
      subtitle="Create promotional campaigns, eligibility rules, redemption history, and ROI analytics"
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="rounded-xl border border-border-grey bg-white px-3 py-2"
            />
            <span className="text-secondary-text">to</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="rounded-xl border border-border-grey bg-white px-3 py-2"
            />
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="rounded-xl bg-forest-green px-4 py-2.5 text-xs font-bold text-white transition hover:opacity-90"
          >
            + Create Coupon
          </button>
        </div>

        {loading ? (
          <LoadingState label="Loading coupons & analytics..." />
        ) : error ? (
          <ErrorState message={error} onRetry={() => void loadAll()} />
        ) : (
          <>
            {analytics ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <KpiCard
                  title="Total Coupons"
                  value={analytics.summary.totalCoupons}
                  subtitle={`${analytics.summary.activeCoupons} active · ${analytics.summary.expiredCoupons} expired`}
                  highlight="forest"
                />
                <KpiCard
                  title="Total Redemptions"
                  value={analytics.summary.totalRedemptions}
                  subtitle={`${analytics.summary.restoredRedemptions} restored on cancel`}
                  highlight="gold"
                />
                <KpiCard
                  title="Discount Given"
                  value={formatInr(analytics.summary.totalDiscountGivenInr)}
                  subtitle="Across applied redemptions"
                />
                <KpiCard
                  title="Coupon Revenue"
                  value={formatInr(analytics.summary.couponRevenueInr)}
                  subtitle="Gross order value with coupons"
                />
              </div>
            ) : null}

            <section className="rounded-2xl border border-border-grey bg-white p-5 shadow-xs">
              <h2 className="mb-3 text-base font-bold text-dark-text">
                All Coupons ({coupons.length})
              </h2>
              {coupons.length === 0 ? (
                <EmptyState title="No coupons created yet. Click + Create Coupon to launch a campaign." />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border-grey bg-light-bg text-dark-text">
                      <tr>
                        <th className="px-3 py-2.5">Code / Campaign</th>
                        <th className="px-3 py-2.5">Offer</th>
                        <th className="px-3 py-2.5">Min Order</th>
                        <th className="px-3 py-2.5">Usage</th>
                        <th className="px-3 py-2.5">Expires</th>
                        <th className="px-3 py-2.5">Status</th>
                        <th className="px-3 py-2.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-grey/60">
                      {coupons.map((c) => {
                        const expired = new Date(c.expiryDate) < new Date();
                        return (
                          <tr key={c.id} className="hover:bg-light-bg/50">
                            <td className="px-3 py-2.5">
                              <span className="rounded-md bg-accent-gold px-2 py-0.5 font-mono font-bold text-dark-text">
                                {c.code}
                              </span>
                              <p className="mt-1 font-medium text-dark-text">
                                {c.title}
                              </p>
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-forest-green">
                              {c.discountType === 'FREE_DELIVERY'
                                ? 'Free Delivery'
                                : c.discountType === 'PERCENTAGE'
                                  ? `${c.discountValue}%${c.maxDiscountAmountInr ? ` (max ${formatInr(c.maxDiscountAmountInr)})` : ''}`
                                  : formatInr(c.discountValue)}
                            </td>
                            <td className="px-3 py-2.5">
                              {formatInr(c.minOrderAmountInr)}
                            </td>
                            <td className="px-3 py-2.5">
                              {c.usedCount} / {c.usageLimit ?? '∞'}
                            </td>
                            <td className="px-3 py-2.5 text-secondary-text">
                              {c.expiryDate.slice(0, 10)}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge
                                label={expired ? 'EXPIRED' : c.isActive ? 'ACTIVE' : 'INACTIVE'}
                                tone={expired ? 'danger' : c.isActive ? 'forest' : 'neutral'}
                              />
                            </td>
                            <td className="space-x-2 px-3 py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => void openRedemptions(c)}
                                className="font-semibold text-forest-green hover:underline"
                              >
                                History
                              </button>
                              <button
                                type="button"
                                onClick={() => openEdit(c)}
                                className="font-semibold text-dark-text hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleToggle(c)}
                                className="font-semibold text-secondary-text hover:underline"
                              >
                                {c.isActive ? 'Pause' : 'Activate'}
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDelete(c)}
                                className="font-semibold text-error-red hover:underline"
                              >
                                Delete
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {analytics && analytics.topCoupons.length > 0 ? (
              <div className="grid gap-6 lg:grid-cols-2">
                <section className="rounded-2xl border border-border-grey bg-white p-5 shadow-xs">
                  <h3 className="mb-3 text-sm font-bold text-dark-text">
                    Most-Used Coupons
                  </h3>
                  <div className="space-y-2 text-xs">
                    {analytics.topCoupons.map((tc) => (
                      <div
                        key={tc.couponId}
                        className="flex items-center justify-between rounded-xl bg-light-bg px-3 py-2"
                      >
                        <div>
                          <span className="font-mono font-bold text-forest-green">
                            {tc.code}
                          </span>{' '}
                          · {tc.title}
                        </div>
                        <span className="font-semibold">
                          {tc.redemptions} uses · {formatInr(tc.revenueGeneratedInr)} rev
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                <section className="rounded-2xl border border-border-grey bg-white p-5 shadow-xs">
                  <h3 className="mb-3 text-sm font-bold text-dark-text">
                    Top Coupon Customers
                  </h3>
                  <div className="space-y-2 text-xs">
                    {analytics.customerUsage.map((cu) => (
                      <div
                        key={cu.customerId}
                        className="flex items-center justify-between rounded-xl bg-light-bg px-3 py-2"
                      >
                        <div>
                          <strong>{cu.name}</strong> ({cu.email})
                        </div>
                        <span className="font-semibold text-forest-green">
                          {cu.redemptions} uses · saved {formatInr(cu.totalSavedInr)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            ) : null}
          </>
        )}
      </div>

      {/* Create / Edit Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="text-lg font-bold text-dark-text">
              {editing ? `Edit Coupon ${editing.code}` : 'Create New Coupon'}
            </h2>
            {formError ? (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-900">
                {formError}
              </div>
            ) : null}
            <form onSubmit={(e) => void handleSave(e)} className="mt-4 grid gap-3 sm:grid-cols-2">
              {!editing ? (
                <label className="text-xs font-semibold">
                  Coupon Code *
                  <input
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    placeholder="FRESH20"
                    className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2 font-mono uppercase"
                  />
                </label>
              ) : null}
              <label className="text-xs font-semibold">
                Campaign Title *
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="20% Off Fresh Vegetables"
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold">
                Discount Type
                <select
                  value={discountType}
                  onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                >
                  <option value="PERCENTAGE">Percentage (%)</option>
                  <option value="FIXED">Fixed Amount (₹)</option>
                  <option value="FREE_DELIVERY">Free Delivery</option>
                </select>
              </label>
              {discountType !== 'FREE_DELIVERY' ? (
                <label className="text-xs font-semibold">
                  Discount Value *
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                  />
                </label>
              ) : null}
              <label className="text-xs font-semibold">
                Max Discount Cap (₹)
                <input
                  type="number"
                  step="0.01"
                  value={maxDiscountAmountInr}
                  onChange={(e) => setMaxDiscountAmountInr(e.target.value)}
                  placeholder="Optional"
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold">
                Min Order Amount (₹)
                <input
                  type="number"
                  step="0.01"
                  value={minOrderAmountInr}
                  onChange={(e) => setMinOrderAmountInr(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold">
                Expiry Date *
                <input
                  type="date"
                  required
                  value={expiryDate}
                  onChange={(e) => setExpiryDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold">
                Global Usage Limit
                <input
                  type="number"
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  placeholder="Unlimited"
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold">
                Per-Customer Limit
                <input
                  type="number"
                  min={1}
                  value={perCustomerLimit}
                  onChange={(e) => setPerCustomerLimit(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold">
                Campaign Tag
                <input
                  value={campaignTag}
                  onChange={(e) => setCampaignTag(e.target.value)}
                  placeholder="PONGAL / DIWALI / WELCOME"
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold sm:col-span-2">
                Description
                <input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>
              <label className="text-xs font-semibold sm:col-span-2">
                Terms &amp; Conditions
                <input
                  value={terms}
                  onChange={(e) => setTerms(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-border-grey px-3 py-2"
                />
              </label>

              <div className="sm:col-span-2">
                <p className="mb-1 text-xs font-semibold">
                  Eligible Categories (leave blank for all)
                </p>
                <div className="flex flex-wrap gap-2">
                  {CATEGORIES.map((cat) => {
                    const checked = selectedCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() =>
                          setSelectedCategories((prev) =>
                            checked ? prev.filter((x) => x !== cat) : [...prev, cat],
                          )
                        }
                        className={`rounded-full border px-3 py-1 text-[11px] font-semibold ${
                          checked
                            ? 'border-forest-green bg-forest-green text-white'
                            : 'border-border-grey bg-light-bg text-dark-text'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 text-xs sm:col-span-2">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={firstOrderOnly}
                    onChange={(e) => setFirstOrderOnly(e.target.checked)}
                  />
                  First Order Only
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={allowStacking}
                    onChange={(e) => setAllowStacking(e.target.checked)}
                  />
                  Allow Stacking
                </label>
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                  />
                  Active Immediately
                </label>
              </div>

              <div className="mt-2 flex justify-end gap-2 sm:col-span-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-border-grey px-4 py-2 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-forest-green px-5 py-2 text-xs font-bold text-white disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Coupon'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Redemptions Drawer */}
      {redemptionsFor ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border-grey pb-3">
              <h3 className="text-base font-bold text-dark-text">
                Redemption History · {redemptionsFor.code}
              </h3>
              <button
                type="button"
                onClick={() => setRedemptionsFor(null)}
                className="text-xs font-semibold text-secondary-text hover:text-dark-text"
              >
                Close
              </button>
            </div>
            <div className="mt-4 space-y-2 text-xs">
              {redemptions.length === 0 ? (
                <p className="text-secondary-text">No redemptions recorded yet.</p>
              ) : (
                redemptions.map((r) => (
                  <div
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-grey bg-light-bg p-3"
                  >
                    <div>
                      <p className="font-bold text-dark-text">
                        {r.order.orderNumber} · {r.order.customer.fullName}
                      </p>
                      <p className="text-secondary-text">
                        {formatDateTime(r.redeemedAt)}
                        {r.restoredAt ? ` · Restored ${formatDateTime(r.restoredAt)}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <Badge
                        label={r.status}
                        tone={r.status === 'APPLIED' ? 'forest' : 'gold'}
                      />
                      <p className="mt-1 font-bold text-forest-green">
                        Saved {formatInr(r.discountAmountInr)}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </AdminShell>
  );
}
