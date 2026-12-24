import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  deliveryService,
  type UpdateDeliveryProfileInput,
} from '@/services/delivery.service';
import { useAuthStore } from '@/store/useAuthStore';
import type { DeliveryStatus, PickupStopStatus } from '@/types/marketplace';

export const DELIVERY_QUERY_KEYS = {
  profile: ['delivery', 'profile'] as const,
  dashboard: ['delivery', 'dashboard'] as const,
  history: ['delivery', 'history'] as const,
  available: ['delivery', 'available'] as const,
  list: (status?: DeliveryStatus) =>
    ['delivery', 'list', status ?? 'ALL'] as const,
  detail: (id: string) => ['delivery', 'detail', id] as const,
  route: (id: string) => ['delivery', 'route', id] as const,
  notifications: ['notifications'] as const,
};

export function useDeliveryProfile() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.profile,
    queryFn: () => deliveryService.getMyProfile(),
    enabled: status === 'authenticated',
  });
}

export function useDeliveryDashboard() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.dashboard,
    queryFn: () => deliveryService.getDashboard(),
    enabled: status === 'authenticated',
  });
}

export function useDeliveryHistory() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.history,
    queryFn: () => deliveryService.getHistoryAndEarnings(),
    enabled: status === 'authenticated',
  });
}

export function useAvailableDeliveries() {
  const status = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.available,
    queryFn: () => deliveryService.listAvailableOrders(),
    enabled: status === 'authenticated',
  });
}

export function useDeliveryList(status?: DeliveryStatus) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.list(status),
    queryFn: () => deliveryService.listDeliveries(status),
    enabled: authStatus === 'authenticated',
  });
}

export function useDeliveryDetail(id: string) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.detail(id),
    queryFn: () => deliveryService.getDeliveryDetail(id),
    enabled: authStatus === 'authenticated' && Boolean(id),
  });
}

export function useDeliveryRoute(
  id: string,
  options?: { refetchInterval?: number | false },
) {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.route(id),
    queryFn: () => deliveryService.getDeliveryRoute(id),
    enabled: authStatus === 'authenticated' && Boolean(id),
    refetchInterval: options?.refetchInterval ?? false,
    refetchIntervalInBackground: false,
  });
}

export function useNotifications() {
  const authStatus = useAuthStore((s) => s.status);
  return useQuery({
    queryKey: DELIVERY_QUERY_KEYS.notifications,
    queryFn: () => deliveryService.listNotifications(),
    enabled: authStatus === 'authenticated',
  });
}

export function useDeliveryProfileMutations() {
  const queryClient = useQueryClient();
  const setSessionUser = useAuthStore((s) => s.setSessionUser);
  const currentUser = useAuthStore((s) => s.user);

  const updateProfile = useMutation({
    mutationFn: (input: UpdateDeliveryProfileInput) =>
      deliveryService.updateMyProfile(input),
    onSuccess: async (profile) => {
      queryClient.setQueryData(DELIVERY_QUERY_KEYS.profile, profile);
      if (currentUser) {
        setSessionUser({
          ...currentUser,
          fullName: profile.user.fullName,
          phone: profile.user.phone,
        });
      }
      await queryClient.invalidateQueries({
        queryKey: DELIVERY_QUERY_KEYS.dashboard,
      });
    },
  });

  const setAvailability = useMutation({
    mutationFn: (isAvailable: boolean) =>
      deliveryService.setAvailability(isAvailable),
    onSuccess: async (profile) => {
      queryClient.setQueryData(DELIVERY_QUERY_KEYS.profile, profile);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.dashboard }),
        queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.available }),
      ]);
    },
  });

  return { updateProfile, setAvailability };
}

export function useDeliveryWorkflowMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = async (assignmentId?: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.dashboard }),
      queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.available }),
      queryClient.invalidateQueries({ queryKey: ['delivery', 'list'] }),
      queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.history }),
      queryClient.invalidateQueries({ queryKey: DELIVERY_QUERY_KEYS.notifications }),
      ...(assignmentId
        ? [
            queryClient.invalidateQueries({
              queryKey: DELIVERY_QUERY_KEYS.detail(assignmentId),
            }),
          ]
        : []),
    ]);
  };

  const claimOrder = useMutation({
    mutationFn: (orderId: string) => deliveryService.claimOrder(orderId),
    onSuccess: async (assignment) => {
      await invalidateAll(assignment.id);
    },
  });

  const acceptAssignment = useMutation({
    mutationFn: (id: string) => deliveryService.acceptAssignment(id),
    onSuccess: async (_res, id) => {
      await invalidateAll(id);
    },
  });

  const rejectAssignment = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      deliveryService.rejectAssignment(id, reason),
    onSuccess: async () => {
      await invalidateAll();
    },
  });

  const updatePickupStop = useMutation({
    mutationFn: ({
      assignmentId,
      stopId,
      status,
      notes,
      pickedUpItemsSummary,
    }: {
      assignmentId: string;
      stopId: string;
      status: PickupStopStatus;
      notes?: string;
      pickedUpItemsSummary?: string;
    }) =>
      deliveryService.updatePickupStop(assignmentId, stopId, {
        status,
        notes,
        pickedUpItemsSummary,
      }),
    onSuccess: async (_res, vars) => {
      await invalidateAll(vars.assignmentId);
    },
  });

  const startCustomerDelivery = useMutation({
    mutationFn: (id: string) => deliveryService.startCustomerDelivery(id),
    onSuccess: async (_res, id) => {
      await invalidateAll(id);
    },
  });

  const completeDelivery = useMutation({
    mutationFn: ({
      id,
      otp,
      codCollectedAmountInr,
      proofImageUrl,
    }: {
      id: string;
      otp: string;
      codCollectedAmountInr?: number;
      proofImageUrl?: string;
    }) =>
      deliveryService.completeDelivery(id, {
        otp,
        codCollectedAmountInr,
        proofImageUrl,
      }),
    onSuccess: async (_res, vars) => {
      await invalidateAll(vars.id);
    },
  });

  const failDelivery = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      deliveryService.failDelivery(id, reason),
    onSuccess: async (_res, vars) => {
      await invalidateAll(vars.id);
    },
  });

  const updateLocation = useMutation({
    mutationFn: ({
      id,
      latitude,
      longitude,
      consent,
    }: {
      id: string;
      latitude: number;
      longitude: number;
      consent: boolean;
    }) => deliveryService.updateDeliveryLocation(id, { latitude, longitude, consent }),
    onSuccess: async (_res, vars) => {
      await queryClient.invalidateQueries({
        queryKey: DELIVERY_QUERY_KEYS.route(vars.id),
      });
    },
  });

  const markNotificationRead = useMutation({
    mutationFn: (id: string) => deliveryService.markNotificationRead(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({
        queryKey: DELIVERY_QUERY_KEYS.notifications,
      });
    },
  });

  return {
    claimOrder,
    acceptAssignment,
    rejectAssignment,
    updatePickupStop,
    startCustomerDelivery,
    completeDelivery,
    failDelivery,
    updateLocation,
    markNotificationRead,
  };
}
