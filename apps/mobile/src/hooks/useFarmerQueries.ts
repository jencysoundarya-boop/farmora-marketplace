import type { ProduceCategory } from '@farmora/types';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  farmerService,
  type SaveProduceInput,
  type UpdateFarmerProfileInput,
} from '@/services/farmer.service';
import { useAuthStore } from '@/store/useAuthStore';
import type { FarmerOrderStatus } from '@/types/marketplace';

export const FARMER_QUERY_KEYS = {
  profile: ['farmer', 'profile'] as const,
  dashboard: ['farmer', 'dashboard'] as const,
  analytics: (period: '7d' | '30d' | '90d') =>
    ['farmer', 'analytics', period] as const,
  produce: (params: Record<string, unknown>) =>
    ['farmer', 'produce', params] as const,
  stockLogs: (id: string) => ['farmer', 'produce', id, 'stock-logs'] as const,
  orders: (status?: FarmerOrderStatus) =>
    ['farmer', 'orders', status ?? 'ALL'] as const,
  orderDetail: (id: string) => ['farmer', 'orders', 'detail', id] as const,
};

export function useFarmerProfile() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: FARMER_QUERY_KEYS.profile,
    queryFn: () => farmerService.getMyProfile(),
    enabled: status === 'authenticated',
  });
}

export function useUpdateFarmerProfile() {
  const queryClient = useQueryClient();
  const setSessionUser = useAuthStore((s) => s.setSessionUser);
  const currentUser = useAuthStore((s) => s.user);

  return useMutation({
    mutationFn: (input: UpdateFarmerProfileInput) =>
      farmerService.updateMyProfile(input),
    onSuccess: async (profile) => {
      queryClient.setQueryData(FARMER_QUERY_KEYS.profile, profile);
      if (currentUser) {
        setSessionUser({
          ...currentUser,
          fullName: profile.user.fullName,
          phone: profile.user.phone,
        });
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: FARMER_QUERY_KEYS.dashboard }),
        queryClient.invalidateQueries({ queryKey: ['farmers'] }),
      ]);
    },
  });
}

export function useFarmerDashboard() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: FARMER_QUERY_KEYS.dashboard,
    queryFn: () => farmerService.getDashboard(),
    enabled: status === 'authenticated',
  });
}

export function useFarmerAnalytics(period: '7d' | '30d' | '90d' = '30d') {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: FARMER_QUERY_KEYS.analytics(period),
    queryFn: () => farmerService.getAnalytics(period),
    enabled: status === 'authenticated',
  });
}

export function useFarmerProduceList(
  params: {
    filter?: 'all' | 'active' | 'inactive' | 'low_stock' | 'out_of_stock';
    category?: ProduceCategory;
    search?: string;
  } = {},
) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: FARMER_QUERY_KEYS.produce(params),
    queryFn: () => farmerService.listMyProduce(params),
    enabled: status === 'authenticated',
  });
}

export function useProduceStockLogs(produceId: string) {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: FARMER_QUERY_KEYS.stockLogs(produceId),
    queryFn: () => farmerService.getStockLogs(produceId),
    enabled: status === 'authenticated' && Boolean(produceId),
  });
}

export function useFarmerProduceMutations() {
  const queryClient = useQueryClient();

  const invalidateCatalog = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['farmer', 'produce'] }),
      queryClient.invalidateQueries({ queryKey: FARMER_QUERY_KEYS.dashboard }),
      queryClient.invalidateQueries({ queryKey: ['farmer', 'analytics'] }),
      queryClient.invalidateQueries({ queryKey: ['produce'] }),
      queryClient.invalidateQueries({ queryKey: ['farmers'] }),
    ]);
  };

  const createProduce = useMutation({
    mutationFn: (input: SaveProduceInput & { availableQty: number }) =>
      farmerService.createProduce(input),
    onSuccess: invalidateCatalog,
  });

  const updateProduce = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Partial<SaveProduceInput>;
    }) => farmerService.updateProduce(id, input),
    onSuccess: invalidateCatalog,
  });

  const adjustStock = useMutation({
    mutationFn: ({
      id,
      mode,
      quantity,
      reason,
    }: {
      id: string;
      mode: 'SET' | 'DELTA';
      quantity: number;
      reason: string;
    }) => farmerService.adjustStock(id, { mode, quantity, reason }),
    onSuccess: async (_data, vars) => {
      await Promise.all([
        invalidateCatalog(),
        queryClient.invalidateQueries({
          queryKey: FARMER_QUERY_KEYS.stockLogs(vars.id),
        }),
      ]);
    },
  });

  const deleteProduce = useMutation({
    mutationFn: (id: string) => farmerService.deleteProduce(id),
    onSuccess: invalidateCatalog,
  });

  return { createProduce, updateProduce, adjustStock, deleteProduce };
}

export function useFarmerOrders(status?: FarmerOrderStatus) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: FARMER_QUERY_KEYS.orders(status),
    queryFn: () => farmerService.listFarmerOrders(status),
    enabled: authStatus === 'authenticated',
  });
}

export function useFarmerOrderDetail(id: string) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: FARMER_QUERY_KEYS.orderDetail(id),
    queryFn: () => farmerService.getFarmerOrderById(id),
    enabled: authStatus === 'authenticated' && Boolean(id),
  });
}

export function useUpdateFarmerOrderStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      farmerOrderId,
      status,
      reason,
    }: {
      farmerOrderId: string;
      status: FarmerOrderStatus;
      reason?: string;
    }) => farmerService.updateFarmerOrderStatus(farmerOrderId, status, reason),
    onSuccess: async (_updated, vars) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['farmer', 'orders'] }),
        queryClient.invalidateQueries({
          queryKey: FARMER_QUERY_KEYS.orderDetail(vars.farmerOrderId),
        }),
        queryClient.invalidateQueries({ queryKey: FARMER_QUERY_KEYS.dashboard }),
        queryClient.invalidateQueries({ queryKey: ['farmer', 'analytics'] }),
        queryClient.invalidateQueries({ queryKey: ['farmer', 'produce'] }),
      ]);
    },
  });
}
