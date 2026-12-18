'use client';

import type { HealthStatus, ProduceCategory } from '@farmora/types';
import { apiRequest } from '@/lib/api-client';
import type {
  AdminAuthSession,
  AdminCustomerDetail,
  AdminCustomerListItem,
  AdminDeliveryAssignmentItem,
  AdminDeliveryPartnerDetail,
  AdminDeliveryPartnerListItem,
  AdminFarmerDetail,
  AdminFarmerListItem,
  AdminNotificationsOverview,
  AdminOrderDetail,
  AdminOrderListItem,
  AdminProduceItem,
  AdminReportResponse,
  AuditLogEntry,
  CodOverviewResponse,
  DashboardOverview,
  PaginatedResult,
  ProduceUnit,
  ReportType,
  StockLogEntry,
} from '@/types/admin';

function toQueryString(params: Record<string, string | number | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const adminService = {
  getHealth: () => apiRequest<HealthStatus>('/health', { auth: false }),

  login: (email: string, password: string) =>
    apiRequest<AdminAuthSession>('/auth/admin/login', {
      method: 'POST',
      auth: false,
      body: { email: email.trim(), password },
    }),

  logout: (refreshToken?: string | null) =>
    apiRequest<{ loggedOut: boolean }>('/auth/logout', {
      method: 'POST',
      body: refreshToken ? { refreshToken } : {},
    }),

  getDashboard: () => apiRequest<DashboardOverview>('/admin/dashboard'),

  getNotifications: () =>
    apiRequest<AdminNotificationsOverview>('/admin/notifications'),

  markNotificationRead: (id: string) =>
    apiRequest(`/notifications/${id}/read`, { method: 'PATCH' }),

  markAllNotificationsRead: () =>
    apiRequest('/notifications/read-all', { method: 'POST' }),

  // Farmers
  listFarmers: (params: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) =>
    apiRequest<PaginatedResult<AdminFarmerListItem>>(
      `/admin/farmers${toQueryString(params)}`,
    ),

  getFarmerDetail: (id: string) =>
    apiRequest<AdminFarmerDetail>(`/admin/farmers/${id}`),

  verifyFarmer: (id: string) =>
    apiRequest<AdminFarmerListItem>(`/admin/farmers/${id}/verify`, {
      method: 'PATCH',
    }),

  rejectFarmer: (id: string, reason: string) =>
    apiRequest<AdminFarmerListItem>(`/admin/farmers/${id}/reject`, {
      method: 'PATCH',
      body: { reason },
    }),

  setFarmerStatus: (id: string, isActive: boolean, reason?: string) =>
    apiRequest<AdminFarmerDetail>(`/admin/farmers/${id}/status`, {
      method: 'PATCH',
      body: { isActive, ...(reason ? { reason } : {}) },
    }),

  // Customers
  listCustomers: (params: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) =>
    apiRequest<PaginatedResult<AdminCustomerListItem>>(
      `/admin/customers${toQueryString(params)}`,
    ),

  getCustomerDetail: (id: string) =>
    apiRequest<AdminCustomerDetail>(`/admin/customers/${id}`),

  setCustomerStatus: (id: string, isActive: boolean, reason?: string) =>
    apiRequest<AdminCustomerDetail>(`/admin/customers/${id}/status`, {
      method: 'PATCH',
      body: { isActive, ...(reason ? { reason } : {}) },
    }),

  // Delivery Partners
  listDeliveryPartners: (params: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) =>
    apiRequest<PaginatedResult<AdminDeliveryPartnerListItem>>(
      `/admin/delivery-partners${toQueryString(params)}`,
    ),

  getDeliveryPartnerDetail: (id: string) =>
    apiRequest<AdminDeliveryPartnerDetail>(`/admin/delivery-partners/${id}`),

  verifyDeliveryPartner: (id: string) =>
    apiRequest<AdminDeliveryPartnerListItem>(
      `/admin/delivery-partners/${id}/verify`,
      { method: 'PATCH' },
    ),

  rejectDeliveryPartner: (id: string, reason: string) =>
    apiRequest<AdminDeliveryPartnerListItem>(
      `/admin/delivery-partners/${id}/reject`,
      { method: 'PATCH', body: { reason } },
    ),

  setDeliveryPartnerStatus: (id: string, isActive: boolean, reason?: string) =>
    apiRequest<AdminDeliveryPartnerDetail>(
      `/admin/delivery-partners/${id}/status`,
      {
        method: 'PATCH',
        body: { isActive, ...(reason ? { reason } : {}) },
      },
    ),

  // Products & Inventory
  listProducts: (params: {
    search?: string;
    category?: string;
    farmerId?: string;
    stockStatus?: string;
    page?: number;
    limit?: number;
  }) =>
    apiRequest<PaginatedResult<AdminProduceItem>>(
      `/admin/products${toQueryString(params)}`,
    ),

  updateProduct: (
    id: string,
    payload: {
      name?: string;
      category?: ProduceCategory;
      subcategory?: string;
      unit?: ProduceUnit;
      priceInr?: number;
      discountPercent?: number;
      lowStockThreshold?: number;
      isAvailable?: boolean;
    },
  ) =>
    apiRequest<AdminProduceItem>(`/admin/products/${id}`, {
      method: 'PATCH',
      body: payload,
    }),

  adjustProductStock: (
    id: string,
    payload: { mode: 'SET' | 'DELTA'; quantity: number; reason: string },
  ) =>
    apiRequest<AdminProduceItem>(`/admin/products/${id}/stock`, {
      method: 'PATCH',
      body: payload,
    }),

  listStockLogs: (limit = 40) =>
    apiRequest<StockLogEntry[]>(`/admin/inventory/stock-logs?limit=${limit}`),

  // Orders
  listOrders: (params: {
    search?: string;
    status?: string;
    from?: string;
    to?: string;
    page?: number;
    limit?: number;
  }) =>
    apiRequest<PaginatedResult<AdminOrderListItem>>(
      `/admin/orders${toQueryString(params)}`,
    ),

  getOrderDetail: (id: string) =>
    apiRequest<AdminOrderDetail>(`/admin/orders/${id}`),

  cancelOrder: (id: string, reason: string) =>
    apiRequest(`/admin/orders/${id}/cancel`, {
      method: 'POST',
      body: { reason },
    }),

  // Deliveries & COD
  listDeliveries: (params: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }) =>
    apiRequest<PaginatedResult<AdminDeliveryAssignmentItem>>(
      `/admin/deliveries${toQueryString(params)}`,
    ),

  listAssignablePartners: () =>
    apiRequest<
      Array<{
        id: string;
        vehicleType: string;
        vehicleNumber: string | null;
        serviceArea: string;
        user: { id: string; fullName: string; phone: string | null };
      }>
    >('/admin/deliveries/assignable-partners'),

  assignDeliveryPartner: (orderId: string, deliveryPartnerId: string) =>
    apiRequest('/deliveries/assign', {
      method: 'POST',
      body: { orderId, deliveryPartnerId },
    }),

  reconcileCod: (assignmentId: string, notes?: string) =>
    apiRequest(`/admin/deliveries/${assignmentId}/reconcile-cod`, {
      method: 'POST',
      body: notes ? { notes } : {},
    }),

  markOrderCodCollected: (orderId: string, notes?: string) =>
    apiRequest(`/payments/orders/${orderId}/cod-collected`, {
      method: 'POST',
      body: notes ? { notes } : {},
    }),

  getCodOverview: () => apiRequest<CodOverviewResponse>('/admin/cod/overview'),

  // Reports & Audit Logs
  getReport: (params: { type: ReportType; from?: string; to?: string }) =>
    apiRequest<AdminReportResponse>(`/admin/reports${toQueryString(params)}`),

  listAuditLogs: (params: {
    limit?: number;
    action?: string;
    resourceType?: string;
  }) =>
    apiRequest<AuditLogEntry[]>(
      `/admin/audit-logs${toQueryString(params)}`,
    ),

  getIntegrationsStatus: () =>
    apiRequest<{
      providers: Record<string, string>;
      monitoring: {
        totalRequests: number;
        serverErrorCount: number;
        avgLatencyMs: number;
        recentErrors: Array<{
          method: string;
          path: string;
          statusCode: number;
          message: string;
          durationMs: number;
          timestamp: string;
        }>;
      };
      notificationDeliveryStats: Array<{
        channel: string;
        status: string;
        _count: { _all: number };
      }>;
      recentDeliveryLogs: Array<{
        id: string;
        channel: string;
        provider: string;
        status: string;
        attemptCount: number;
        lastError: string | null;
        createdAt: string;
      }>;
    }>('/admin/integrations/status'),

  retryFailedNotifications: () =>
    apiRequest<{ retried: number; succeeded: number; failed: number }>(
      '/admin/integrations/retry',
      { method: 'POST' },
    ),
};
