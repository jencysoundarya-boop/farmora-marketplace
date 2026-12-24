import type {
  AvailableDeliveryOrder,
  DeliveryAssignmentDetail,
  DeliveryAssignmentStopDetail,
  DeliveryDashboardResponse,
  DeliveryHistoryResponse,
  DeliveryPartnerProfileDetail,
  DeliveryStatus,
  NotificationItem,
  PickupStopStatus,
} from '@/types/marketplace';
import { apiRequest } from './api-client';
import { uploadImageAsset } from './upload.service';

export interface UpdateDeliveryProfileInput {
  fullName?: string;
  phone?: string;
  vehicleType?: string;
  vehicleNumber?: string;
  licenseReference?: string;
  serviceArea?: string;
  addressLine?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  profilePhotoUrl?: string;
  licenseImageUrl?: string;
  documentUrls?: string[];
}

export const deliveryService = {
  async getMyProfile(): Promise<DeliveryPartnerProfileDetail> {
    return apiRequest<DeliveryPartnerProfileDetail>('/deliveries/me');
  },

  async updateMyProfile(
    input: UpdateDeliveryProfileInput,
  ): Promise<DeliveryPartnerProfileDetail> {
    return apiRequest<DeliveryPartnerProfileDetail>('/deliveries/me', {
      method: 'PATCH',
      body: input,
    });
  },

  async setAvailability(
    isAvailable: boolean,
  ): Promise<DeliveryPartnerProfileDetail> {
    return apiRequest<DeliveryPartnerProfileDetail>(
      '/deliveries/me/availability',
      {
        method: 'PATCH',
        body: { isAvailable },
      },
    );
  },

  async getDashboard(): Promise<DeliveryDashboardResponse> {
    return apiRequest<DeliveryDashboardResponse>('/deliveries/me/dashboard');
  },

  async getHistoryAndEarnings(): Promise<DeliveryHistoryResponse> {
    return apiRequest<DeliveryHistoryResponse>('/deliveries/me/history');
  },

  async listAvailableOrders(): Promise<AvailableDeliveryOrder[]> {
    return apiRequest<AvailableDeliveryOrder[]>('/deliveries/available');
  },

  async claimOrder(orderId: string): Promise<DeliveryAssignmentDetail> {
    return apiRequest<DeliveryAssignmentDetail>(
      `/deliveries/available/${orderId}/claim`,
      { method: 'POST' },
    );
  },

  async listDeliveries(
    status?: DeliveryStatus,
  ): Promise<DeliveryAssignmentDetail[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<DeliveryAssignmentDetail[]>(`/deliveries${qs}`);
  },

  async getDeliveryDetail(id: string): Promise<DeliveryAssignmentDetail> {
    return apiRequest<DeliveryAssignmentDetail>(`/deliveries/${id}`);
  },

  async acceptAssignment(id: string): Promise<DeliveryAssignmentDetail> {
    return apiRequest<DeliveryAssignmentDetail>(`/deliveries/${id}/accept`, {
      method: 'POST',
    });
  },

  async rejectAssignment(
    id: string,
    reason: string,
  ): Promise<{ rejected: boolean; orderId: string }> {
    return apiRequest(`/deliveries/${id}/reject`, {
      method: 'POST',
      body: { reason },
    });
  },

  async updatePickupStop(
    assignmentId: string,
    stopId: string,
    input: {
      status: PickupStopStatus;
      notes?: string;
      pickedUpItemsSummary?: string;
    },
  ): Promise<DeliveryAssignmentStopDetail> {
    return apiRequest<DeliveryAssignmentStopDetail>(
      `/deliveries/${assignmentId}/stops/${stopId}`,
      {
        method: 'PATCH',
        body: input,
      },
    );
  },

  async startCustomerDelivery(id: string): Promise<DeliveryAssignmentDetail> {
    return apiRequest<DeliveryAssignmentDetail>(
      `/deliveries/${id}/start-delivery`,
      { method: 'POST' },
    );
  },

  async completeDelivery(
    id: string,
    input: {
      otp: string;
      codCollectedAmountInr?: number;
      proofImageUrl?: string;
    },
  ): Promise<DeliveryAssignmentDetail> {
    return apiRequest<DeliveryAssignmentDetail>(`/deliveries/${id}/complete`, {
      method: 'POST',
      body: input,
    });
  },

  async failDelivery(
    id: string,
    reason: string,
  ): Promise<DeliveryAssignmentDetail> {
    return apiRequest<DeliveryAssignmentDetail>(`/deliveries/${id}/fail`, {
      method: 'POST',
      body: { reason },
    });
  },

  async listNotifications(): Promise<{
    items: NotificationItem[];
    unreadCount: number;
  }> {
    return apiRequest('/notifications');
  },

  async markNotificationRead(id: string): Promise<NotificationItem> {
    return apiRequest(`/notifications/${id}/read`, { method: 'PATCH' });
  },

  async markAllNotificationsRead(): Promise<{ updatedCount: number }> {
    return apiRequest('/notifications/read-all', { method: 'POST' });
  },

  async getDeliveryRoute(id: string): Promise<{
    assignmentId: string;
    orderId: string;
    orderNumber: string;
    orderStatus?: string;
    deliveryStatus: DeliveryStatus;
    isLiveTrackingActive?: boolean;
    partner?: {
      name: string;
      phone: string | null;
      vehicleType: string;
      vehicleNumber: string | null;
    };
    stops: Array<{
      stopId: string;
      stopSequence: number;
      status: PickupStopStatus;
      label: string;
      address: string;
      latitude: number | null;
      longitude: number | null;
    }>;
    destination: {
      label: string;
      customerName?: string;
      addressLabel?: string;
      address: string;
      latitude: number | null;
      longitude: number | null;
      directionsUrl?: string | null;
    };
    route: {
      provider: string;
      distanceKm: number | null;
      estimatedMinutes: number | null;
      directionsUrl: string | null;
      routePolyline?: Array<{ latitude: number; longitude: number }>;
    };
    partnerLocation: {
      latitude: number;
      longitude: number;
      updatedAt: string | null;
    } | null;
  }> {
    return apiRequest(`/deliveries/${id}/route`);
  },

  async updateDeliveryLocation(
    id: string,
    input: { latitude: number; longitude: number; consent: boolean },
  ): Promise<{ id: string; partnerLocationConsent: boolean }> {
    return apiRequest(`/deliveries/${id}/location`, {
      method: 'PATCH',
      body: input,
    });
  },

  uploadImage: uploadImageAsset,
};
