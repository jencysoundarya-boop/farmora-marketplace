'use client';

import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { adminService } from '@/services/admin.service';
import type { ReportType } from '@/types/admin';

export const ADMIN_KEYS = {
  health: ['admin', 'health'] as const,
  dashboard: ['admin', 'dashboard'] as const,
  notifications: ['admin', 'notifications'] as const,
  farmers: (params: object) => ['admin', 'farmers', params] as const,
  farmer: (id: string) => ['admin', 'farmer', id] as const,
  customers: (params: object) => ['admin', 'customers', params] as const,
  customer: (id: string) => ['admin', 'customer', id] as const,
  partners: (params: object) => ['admin', 'partners', params] as const,
  partner: (id: string) => ['admin', 'partner', id] as const,
  products: (params: object) => ['admin', 'products', params] as const,
  stockLogs: ['admin', 'stockLogs'] as const,
  orders: (params: object) => ['admin', 'orders', params] as const,
  order: (id: string) => ['admin', 'order', id] as const,
  deliveries: (params: object) => ['admin', 'deliveries', params] as const,
  assignablePartners: ['admin', 'assignablePartners'] as const,
  codOverview: ['admin', 'codOverview'] as const,
  reports: (params: object) => ['admin', 'reports', params] as const,
  auditLogs: (params: object) => ['admin', 'auditLogs', params] as const,
};

export function useApiHealth() {
  return useQuery({
    queryKey: ADMIN_KEYS.health,
    queryFn: adminService.getHealth,
    refetchInterval: 45_000,
  });
}

export function useDashboardOverview() {
  return useQuery({
    queryKey: ADMIN_KEYS.dashboard,
    queryFn: adminService.getDashboard,
  });
}

export function useAdminNotifications() {
  return useQuery({
    queryKey: ADMIN_KEYS.notifications,
    queryFn: adminService.getNotifications,
    refetchInterval: 30_000,
  });
}

export function useMarkNotificationRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => adminService.markNotificationRead(id),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.notifications });
    },
  });
}

export function useMarkAllNotificationsRead() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => adminService.markAllNotificationsRead(),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.notifications });
    },
  });
}

export function useAdminFarmers(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.farmers(params),
    queryFn: () => adminService.listFarmers(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminFarmerDetail(id: string) {
  return useQuery({
    queryKey: ADMIN_KEYS.farmer(id),
    queryFn: () => adminService.getFarmerDetail(id),
    enabled: Boolean(id),
  });
}

export function useFarmerActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'farmers'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'farmer'] });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.notifications });
  };

  return {
    verify: useMutation({
      mutationFn: (id: string) => adminService.verifyFarmer(id),
      onSuccess: invalidate,
    }),
    reject: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) =>
        adminService.rejectFarmer(id, reason),
      onSuccess: invalidate,
    }),
    setStatus: useMutation({
      mutationFn: ({
        id,
        isActive,
        reason,
      }: {
        id: string;
        isActive: boolean;
        reason?: string;
      }) => adminService.setFarmerStatus(id, isActive, reason),
      onSuccess: invalidate,
    }),
  };
}

export function useAdminCustomers(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.customers(params),
    queryFn: () => adminService.listCustomers(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminCustomerDetail(id: string) {
  return useQuery({
    queryKey: ADMIN_KEYS.customer(id),
    queryFn: () => adminService.getCustomerDetail(id),
    enabled: Boolean(id),
  });
}

export function useSetCustomerStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      isActive,
      reason,
    }: {
      id: string;
      isActive: boolean;
      reason?: string;
    }) => adminService.setCustomerStatus(id, isActive, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'customers'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'customer'] });
    },
  });
}

export function useAdminDeliveryPartners(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.partners(params),
    queryFn: () => adminService.listDeliveryPartners(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminDeliveryPartnerDetail(id: string) {
  return useQuery({
    queryKey: ADMIN_KEYS.partner(id),
    queryFn: () => adminService.getDeliveryPartnerDetail(id),
    enabled: Boolean(id),
  });
}

export function useDeliveryPartnerActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'partners'] });
    void qc.invalidateQueries({ queryKey: ['admin', 'partner'] });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.assignablePartners });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.notifications });
  };

  return {
    verify: useMutation({
      mutationFn: (id: string) => adminService.verifyDeliveryPartner(id),
      onSuccess: invalidate,
    }),
    reject: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) =>
        adminService.rejectDeliveryPartner(id, reason),
      onSuccess: invalidate,
    }),
    setStatus: useMutation({
      mutationFn: ({
        id,
        isActive,
        reason,
      }: {
        id: string;
        isActive: boolean;
        reason?: string;
      }) => adminService.setDeliveryPartnerStatus(id, isActive, reason),
      onSuccess: invalidate,
    }),
  };
}

export function useAdminProducts(params: {
  search?: string;
  category?: string;
  farmerId?: string;
  stockStatus?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.products(params),
    queryFn: () => adminService.listProducts(params),
    placeholderData: keepPreviousData,
  });
}

export function useStockLogs(limit = 40) {
  return useQuery({
    queryKey: ADMIN_KEYS.stockLogs,
    queryFn: () => adminService.listStockLogs(limit),
  });
}

export function useProductActions() {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['admin', 'products'] });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.stockLogs });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
    void qc.invalidateQueries({ queryKey: ADMIN_KEYS.notifications });
  };

  return {
    update: useMutation({
      mutationFn: ({
        id,
        payload,
      }: {
        id: string;
        payload: Parameters<typeof adminService.updateProduct>[1];
      }) => adminService.updateProduct(id, payload),
      onSuccess: invalidate,
    }),
    adjustStock: useMutation({
      mutationFn: ({
        id,
        payload,
      }: {
        id: string;
        payload: Parameters<typeof adminService.adjustProductStock>[1];
      }) => adminService.adjustProductStock(id, payload),
      onSuccess: invalidate,
    }),
  };
}

export function useAdminOrders(params: {
  search?: string;
  status?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.orders(params),
    queryFn: () => adminService.listOrders(params),
    placeholderData: keepPreviousData,
  });
}

export function useAdminOrderDetail(id: string) {
  return useQuery({
    queryKey: ADMIN_KEYS.order(id),
    queryFn: () => adminService.getOrderDetail(id),
    enabled: Boolean(id),
  });
}

export function useCancelOrderAsAdmin() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      adminService.cancelOrder(id, reason),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'order'] });
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.codOverview });
    },
  });
}

export function useAdminDeliveries(params: {
  search?: string;
  status?: string;
  page?: number;
  limit?: number;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.deliveries(params),
    queryFn: () => adminService.listDeliveries(params),
    placeholderData: keepPreviousData,
  });
}

export function useAssignablePartners() {
  return useQuery({
    queryKey: ADMIN_KEYS.assignablePartners,
    queryFn: adminService.listAssignablePartners,
  });
}

export function useAssignDeliveryPartner() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      orderId,
      deliveryPartnerId,
    }: {
      orderId: string;
      deliveryPartnerId: string;
    }) => adminService.assignDeliveryPartner(orderId, deliveryPartnerId),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin', 'deliveries'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'order'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
    },
  });
}

export function useCodOverview() {
  return useQuery({
    queryKey: ADMIN_KEYS.codOverview,
    queryFn: adminService.getCodOverview,
  });
}

export function useReconcileCod() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      assignmentId,
      notes,
    }: {
      assignmentId: string;
      notes?: string;
    }) => adminService.reconcileCod(assignmentId, notes),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.codOverview });
      void qc.invalidateQueries({ queryKey: ['admin', 'deliveries'] });
      void qc.invalidateQueries({ queryKey: ['admin', 'orders'] });
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.dashboard });
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.notifications });
      void qc.invalidateQueries({ queryKey: ['admin', 'auditLogs'] });
    },
  });
}

export function useAdminReport(params: {
  type: ReportType;
  from?: string;
  to?: string;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.reports(params),
    queryFn: () => adminService.getReport(params),
  });
}

export function useAdminAuditLogs(params: {
  limit?: number;
  action?: string;
  resourceType?: string;
}) {
  return useQuery({
    queryKey: ADMIN_KEYS.auditLogs(params),
    queryFn: () => adminService.listAuditLogs(params),
  });
}

export function useIntegrationsStatus() {
  return useQuery({
    queryKey: ['admin', 'integrations', 'status'] as const,
    queryFn: adminService.getIntegrationsStatus,
    refetchInterval: 30_000,
  });
}

export function useRetryFailedNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: adminService.retryFailedNotifications,
    onSuccess: () => {
      void qc.invalidateQueries({
        queryKey: ['admin', 'integrations', 'status'],
      });
      void qc.invalidateQueries({ queryKey: ADMIN_KEYS.notifications });
    },
  });
}
