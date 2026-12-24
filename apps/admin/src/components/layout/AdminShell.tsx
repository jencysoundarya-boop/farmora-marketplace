'use client';

import { useQueryClient } from '@tanstack/react-query';
import { FARMORA_BRAND } from '@farmora/shared';
import { UserRole } from '@farmora/types';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import {
  AuditIcon,
  BellIcon,
  CodIcon,
  CustomersIcon,
  DashboardIcon,
  DeliveryIcon,
  FarmersIcon,
  LogoutIcon,
  MenuIcon,
  OrdersIcon,
  ProduceIcon,
  ReportsIcon,
} from '@/components/ui/Icons';
import {
  useAdminNotifications,
  useApiHealth,
  useMarkAllNotificationsRead,
} from '@/hooks/useAdminQueries';
import { API_BASE_URL } from '@/lib/api-client';
import { formatDateTime } from '@/lib/format';
import { adminService } from '@/services/admin.service';
import { useAdminAuthStore } from '@/store/useAdminAuthStore';
import { useAdminUIStore } from '@/store/useAdminUIStore';

interface NavItem {
  href: string;
  label: string;
  icon: (props: { className?: string }) => ReactNode;
  badgeKey?:
    | 'pendingFarmers'
    | 'pendingDeliveryPartners'
    | 'failedDeliveries'
    | 'lowStockProducts'
    | 'pendingCodReconciliations';
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: 'Overview', icon: DashboardIcon },
  {
    href: '/farmers',
    label: 'Farmers',
    icon: FarmersIcon,
    badgeKey: 'pendingFarmers',
  },
  { href: '/customers', label: 'Customers', icon: CustomersIcon },
  {
    href: '/delivery-partners',
    label: 'Delivery Partners',
    icon: DeliveryIcon,
    badgeKey: 'pendingDeliveryPartners',
  },
  {
    href: '/products',
    label: 'Products & Stock',
    icon: ProduceIcon,
    badgeKey: 'lowStockProducts',
  },
  { href: '/orders', label: 'Orders', icon: OrdersIcon },
  {
    href: '/deliveries',
    label: 'Deliveries',
    icon: DeliveryIcon,
    badgeKey: 'failedDeliveries',
  },
  {
    href: '/cod',
    label: 'COD & Settlements',
    icon: CodIcon,
    badgeKey: 'pendingCodReconciliations',
  },
  { href: '/reports', label: 'Reports & CSV', icon: ReportsIcon },
  { href: '/coupons', label: 'Coupons & Offers', icon: CodIcon },
  { href: '/notifications', label: 'Notifications', icon: BellIcon },
  { href: '/audit-logs', label: 'Audit Logs', icon: AuditIcon },
];

export function AdminShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const {
    hydrated,
    hydrate,
    accessToken,
    refreshToken,
    user,
    clearSession,
  } = useAdminAuthStore();
  const { sidebarOpen, toggleSidebar, mobileMenuOpen, setMobileMenuOpen } =
    useAdminUIStore();

  const [bellOpen, setBellOpen] = useState(false);

  const healthQuery = useApiHealth();
  const notificationsQuery = useAdminNotifications();
  const markAllRead = useMarkAllNotificationsRead();

  useEffect(() => {
    hydrate();
  }, [hydrate]);

  const isAuthorized = Boolean(
    hydrated && accessToken && user?.role === UserRole.ADMIN,
  );

  useEffect(() => {
    if (hydrated && !isAuthorized) {
      router.replace('/login');
    }
  }, [hydrated, isAuthorized, router]);

  // Real-time SSE subscription for live order & delivery updates (ignores heartbeats, reconnects with backoff)
  useEffect(() => {
    if (!isAuthorized || !accessToken) return;
    const controller = new AbortController();
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let attempt = 0;

    const connect = async () => {
      try {
        const res = await fetch(`${API_BASE_URL}/realtime/orders/stream`, {
          headers: {
            Accept: 'text/event-stream',
            Authorization: `Bearer ${accessToken}`,
          },
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`SSE status ${res.status}`);
        }
        attempt = 0;
        const reader = res.body?.getReader();
        if (!reader) return;
        const decoder = new TextDecoder();
        let buffer = '';
        while (!controller.signal.aborted) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split('\n\n');
          buffer = frames.pop() ?? '';
          const hasDomainEvent = frames.some(
            (f) => f.includes('data:') && !f.includes('event: HEARTBEAT') && !f.includes('"type":"HEARTBEAT"'),
          );
          if (hasDomainEvent) {
            void queryClient.invalidateQueries({ queryKey: ['admin', 'dashboard'] });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'orders'] });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'deliveries'] });
            void queryClient.invalidateQueries({ queryKey: ['admin', 'notifications'] });
          }
        }
      } catch {
        // Reconnect below unless unmounted
      }
      if (!controller.signal.aborted) {
        const delayMs = Math.min(30_000, 2_000 * 2 ** attempt);
        attempt += 1;
        reconnectTimer = setTimeout(() => {
          void connect();
        }, delayMs);
      }
    };

    void connect();
    return () => {
      controller.abort();
      if (reconnectTimer) clearTimeout(reconnectTimer);
    };
  }, [isAuthorized, accessToken, queryClient]);

  const handleLogout = async () => {
    try {
      await adminService.logout(refreshToken);
    } catch {
      // Clear local session regardless of server revocation status
    } finally {
      queryClient.clear();
      clearSession();
      router.replace('/login');
    }
  };

  if (!hydrated || !isAuthorized) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-light-bg text-dark-text">
        <div className="rounded-2xl border border-sage-green bg-white px-8 py-6 text-center shadow-sm">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-4 border-sage-green border-t-forest-green" />
          <p className="mt-3 text-sm font-semibold text-forest-green">
            Verifying FARMORA Admin Session...
          </p>
        </div>
      </div>
    );
  }

  const notifSummary = notificationsQuery.data?.summary;
  const unreadCount = notificationsQuery.data?.unreadCount ?? 0;

  const renderSidebarLinks = (compact: boolean) => (
    <nav className="flex-1 space-y-1 px-3 py-4">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;
        const badgeValue = item.badgeKey && notifSummary ? notifSummary[item.badgeKey] : 0;

        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              active
                ? 'bg-white/18 text-white ring-1 ring-white/25'
                : 'text-white/85 hover:bg-white/10 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-3">
              <Icon className="h-4 w-4 shrink-0 text-accent-gold" />
              {!compact ? <span>{item.label}</span> : null}
            </span>
            {!compact && badgeValue > 0 ? (
              <span className="rounded-full bg-accent-gold px-2 py-0.5 text-[10px] font-bold text-dark-text">
                {badgeValue}
              </span>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-light-bg text-dark-text">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden shrink-0 flex-col border-r border-forest-green/20 bg-forest-green text-white transition-all lg:flex ${
          sidebarOpen ? 'w-64' : 'w-20'
        }`}
      >
        <div className="flex h-16 items-center justify-between border-b border-white/15 px-4">
          <Link href="/" className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs">
              <Image
                src="/farmora-logo-mark.png"
                alt="FARMORA logo"
                width={28}
                height={28}
                className="h-7 w-7 object-contain"
                priority
              />
            </div>
            {sidebarOpen ? (
              <div>
                <p className="text-sm font-bold tracking-wide">
                  {FARMORA_BRAND.name}
                </p>
                <p className="text-[11px] text-sage-green">Admin Console</p>
              </div>
            ) : null}
          </Link>
          <button
            type="button"
            onClick={toggleSidebar}
            title="Toggle Sidebar"
            className="rounded-lg p-1.5 text-sage-green transition hover:bg-white/10 hover:text-white"
          >
            <MenuIcon className="h-4 w-4" />
          </button>
        </div>

        {renderSidebarLinks(!sidebarOpen)}

        <div className="border-t border-white/15 p-3">
          {sidebarOpen ? (
            <div className="mb-2 rounded-xl bg-white/10 px-3 py-2 text-xs">
              <p className="truncate font-semibold text-white">
                {user?.fullName}
              </p>
              <p className="truncate text-[11px] text-sage-green">
                {user?.email}
              </p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => void handleLogout()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-cream transition hover:bg-red-700 hover:text-white"
          >
            <LogoutIcon className="h-4 w-4" />
            {sidebarOpen ? <span>Sign Out</span> : null}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-dark-text/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 flex-col bg-forest-green text-white shadow-2xl">
            <div className="flex h-16 items-center justify-between border-b border-white/15 px-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white p-1">
                  <Image
                    src="/farmora-logo-mark.png"
                    alt="FARMORA logo"
                    width={24}
                    height={24}
                    className="h-6 w-6 object-contain"
                  />
                </div>
                <span className="font-bold tracking-wide">
                  {FARMORA_BRAND.name} Admin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1 text-xs text-sage-green hover:bg-white/10"
              >
                Close
              </button>
            </div>
            {renderSidebarLinks(false)}
            <div className="border-t border-white/15 p-4">
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 px-3 py-2.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                <LogoutIcon className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-sage-green bg-white/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg border border-sage-green p-2 text-forest-green lg:hidden"
            >
              <MenuIcon className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-lg font-bold text-forest-green sm:text-xl">
                {title}
              </h1>
              {subtitle ? (
                <p className="hidden truncate text-xs text-dark-text/65 sm:block">
                  {subtitle}
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-1.5 rounded-full border border-sage-green bg-cream px-3 py-1 text-xs font-semibold text-forest-green sm:inline-flex">
              <span className="h-2 w-2 rounded-full bg-primary-green" />
              COD Only Active
            </span>

            <span className="hidden items-center gap-1.5 rounded-full bg-light-bg px-3 py-1 text-xs font-medium text-dark-text md:inline-flex">
              <span
                className={`h-2 w-2 rounded-full ${
                  healthQuery.isSuccess
                    ? 'bg-primary-green'
                    : healthQuery.isLoading
                      ? 'bg-accent-gold'
                      : 'bg-red-500'
                }`}
              />
              {healthQuery.isSuccess ? 'API Connected' : 'API Status'}
            </span>

            <div className="relative">
              <button
                type="button"
                onClick={() => setBellOpen((o) => !o)}
                className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-sage-green bg-cream text-forest-green transition hover:bg-sage-green/50"
                title="Admin Alerts"
              >
                <BellIcon className="h-4 w-4" />
                {unreadCount > 0 ? (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent-gold px-1 text-[10px] font-bold text-dark-text">
                    {unreadCount}
                  </span>
                ) : null}
              </button>

              {bellOpen ? (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-sage-green bg-white p-4 shadow-xl sm:w-96">
                  <div className="flex items-center justify-between border-b border-sage-green pb-2">
                    <span className="text-sm font-bold text-forest-green">
                      Admin Notifications
                    </span>
                    <button
                      type="button"
                      onClick={() => markAllRead.mutate()}
                      className="text-xs font-semibold text-primary-green hover:underline"
                    >
                      Mark all read
                    </button>
                  </div>

                  {notifSummary ? (
                    <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
                      <Link
                        href="/farmers"
                        onClick={() => setBellOpen(false)}
                        className="rounded-lg bg-cream px-2 py-1.5 text-dark-text hover:bg-sage-green/40"
                      >
                        Pending Farmers:{' '}
                        <strong>{notifSummary.pendingFarmers}</strong>
                      </Link>
                      <Link
                        href="/delivery-partners"
                        onClick={() => setBellOpen(false)}
                        className="rounded-lg bg-cream px-2 py-1.5 text-dark-text hover:bg-sage-green/40"
                      >
                        Pending Riders:{' '}
                        <strong>{notifSummary.pendingDeliveryPartners}</strong>
                      </Link>
                      <Link
                        href="/deliveries"
                        onClick={() => setBellOpen(false)}
                        className="rounded-lg bg-cream px-2 py-1.5 text-dark-text hover:bg-sage-green/40"
                      >
                        Failed Deliveries:{' '}
                        <strong>{notifSummary.failedDeliveries}</strong>
                      </Link>
                      <Link
                        href="/cod"
                        onClick={() => setBellOpen(false)}
                        className="rounded-lg bg-cream px-2 py-1.5 text-dark-text hover:bg-sage-green/40"
                      >
                        COD Pending:{' '}
                        <strong>{notifSummary.pendingCodReconciliations}</strong>
                      </Link>
                    </div>
                  ) : null}

                  <div className="mt-3 max-h-60 space-y-2 overflow-y-auto">
                    {(notificationsQuery.data?.items ?? [])
                      .slice(0, 6)
                      .map((item) => (
                        <div
                          key={item.id}
                          className={`rounded-xl border p-2.5 text-xs ${
                            item.readAt
                              ? 'border-sage-green/50 bg-white'
                              : 'border-accent-gold bg-cream'
                          }`}
                        >
                          <p className="font-semibold text-forest-green">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-dark-text/75">
                            {item.message}
                          </p>
                          <p className="mt-1 text-[10px] text-dark-text/50">
                            {formatDateTime(item.createdAt)}
                          </p>
                        </div>
                      ))}
                  </div>

                  <div className="mt-3 border-t border-sage-green pt-2 text-center">
                    <Link
                      href="/notifications"
                      onClick={() => setBellOpen(false)}
                      className="text-xs font-semibold text-forest-green hover:underline"
                    >
                      Open Notification Center →
                    </Link>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
