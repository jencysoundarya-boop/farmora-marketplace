import type { OrderStatus } from '@farmora/types';
import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  addressesService,
  type SaveAddressInput,
} from '@/services/addresses.service';
import { cartService } from '@/services/cart.service';
import {
  marketplaceService,
  type ProduceQueryParams,
} from '@/services/marketplace.service';
import { ordersService, type CreateOrderInput } from '@/services/orders.service';
import { paymentsService } from '@/services/payments.service';
import {
  profileService,
  type UpdateProfileInput,
} from '@/services/profile.service';
import { useAuthStore } from '@/store/useAuthStore';

export const QUERY_KEYS = {
  produce: (params: ProduceQueryParams) => ['produce', params] as const,
  produceDetail: (id: string) => ['produce', 'detail', id] as const,
  farmers: ['farmers'] as const,
  farmerDetail: (id: string) => ['farmers', 'detail', id] as const,
  cart: ['cart'] as const,
  addresses: ['addresses'] as const,
  orders: (status?: OrderStatus) => ['orders', status ?? 'ALL'] as const,
  orderDetail: (id: string) => ['orders', 'detail', id] as const,
  paymentMethods: ['payments', 'methods'] as const,
  orderPayments: (id: string) => ['payments', 'order', id] as const,
  me: ['users', 'me'] as const,
};

export function useProduceList(params: ProduceQueryParams = {}) {
  return useQuery({
    queryKey: QUERY_KEYS.produce(params),
    queryFn: () => marketplaceService.listProduce(params),
  });
}

export function useProduceDetail(id: string) {
  return useQuery({
    queryKey: QUERY_KEYS.produceDetail(id),
    queryFn: () => marketplaceService.getProduceById(id),
    enabled: Boolean(id),
  });
}

export function useFarmersList() {
  return useQuery({
    queryKey: QUERY_KEYS.farmers,
    queryFn: () => marketplaceService.listFarmers(),
  });
}

export function useFarmerDetail(id: string) {
  return useQuery({
    queryKey: QUERY_KEYS.farmerDetail(id),
    queryFn: () => marketplaceService.getFarmerById(id),
    enabled: Boolean(id),
  });
}

export function useCart() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: QUERY_KEYS.cart,
    queryFn: () => cartService.getCart(),
    enabled: status === 'authenticated',
  });
}

export function useCartMutations() {
  const queryClient = useQueryClient();

  const addToCart = useMutation({
    mutationFn: ({
      produceItemId,
      quantity,
      selectedLabel,
    }: {
      produceItemId: string;
      quantity: number;
      selectedLabel?: string;
    }) => cartService.addToCart(produceItemId, quantity, selectedLabel),
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.cart, data);
    },
  });

  const updateQuantity = useMutation({
    mutationFn: ({
      produceItemId,
      quantity,
    }: {
      produceItemId: string;
      quantity: number;
    }) => cartService.updateItemQuantity(produceItemId, quantity),
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.cart, data);
    },
  });

  const removeItem = useMutation({
    mutationFn: (produceItemId: string) =>
      cartService.removeItem(produceItemId),
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.cart, data);
    },
  });

  const clearCart = useMutation({
    mutationFn: () => cartService.clearCart(),
    onSuccess: (data) => {
      queryClient.setQueryData(QUERY_KEYS.cart, data);
    },
  });

  return { addToCart, updateQuantity, removeItem, clearCart };
}

export function useAddresses() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: QUERY_KEYS.addresses,
    queryFn: () => addressesService.listAddresses(),
    enabled: status === 'authenticated',
  });
}

export function useAddressMutations() {
  const queryClient = useQueryClient();
  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.addresses });

  const createAddress = useMutation({
    mutationFn: (input: SaveAddressInput) =>
      addressesService.createAddress(input),
    onSuccess: invalidate,
  });

  const updateAddress = useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string;
      input: Partial<SaveAddressInput>;
    }) => addressesService.updateAddress(id, input),
    onSuccess: invalidate,
  });

  const removeAddress = useMutation({
    mutationFn: (id: string) => addressesService.removeAddress(id),
    onSuccess: invalidate,
  });

  return { createAddress, updateAddress, removeAddress };
}

export function useOrders(status?: OrderStatus) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: QUERY_KEYS.orders(status),
    queryFn: () => ordersService.listOrders(status),
    enabled: authStatus === 'authenticated',
  });
}

export function useOrderDetail(id: string) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: QUERY_KEYS.orderDetail(id),
    queryFn: () => ordersService.getOrderById(id),
    enabled: authStatus === 'authenticated' && Boolean(id),
  });
}

export function useCreateOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateOrderInput) => ordersService.createOrder(input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.cart }),
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        queryClient.invalidateQueries({ queryKey: ['produce'] }),
      ]);
    },
  });
}

export function useCancelOrder() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ orderId, reason }: { orderId: string; reason?: string }) =>
      ordersService.cancelOrder(orderId, reason),
    onSuccess: async (order) => {
      queryClient.setQueryData(QUERY_KEYS.orderDetail(order.id), order);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['orders'] }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.orderPayments(order.id) }),
        queryClient.invalidateQueries({ queryKey: ['produce'] }),
      ]);
    },
  });
}

export function useSupportedPaymentMethods() {
  return useQuery({
    queryKey: QUERY_KEYS.paymentMethods,
    queryFn: () => paymentsService.getSupportedMethods(),
  });
}

export function useOrderPayments(orderId: string) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: QUERY_KEYS.orderPayments(orderId),
    queryFn: () => paymentsService.getOrderPayments(orderId),
    enabled: authStatus === 'authenticated' && Boolean(orderId),
  });
}

export function useMyProfile() {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: QUERY_KEYS.me,
    queryFn: () => profileService.getMe(),
    enabled: authStatus === 'authenticated',
  });
}

export function useUpdateProfile() {
  const queryClient = useQueryClient();
  const setSessionUser = useAuthStore((s) => s.setSessionUser);

  return useMutation({
    mutationFn: (input: UpdateProfileInput) => profileService.updateMe(input),
    onSuccess: (user) => {
      setSessionUser(user);
      queryClient.setQueryData(QUERY_KEYS.me, user);
    },
  });
}
