import type { ProduceCategory } from '@farmora/types';
import type {
  ApiEnvelope,
  FarmerAnalyticsResponse,
  FarmerDashboardResponse,
  FarmerManagedOrder,
  FarmerOrderStatus,
  FarmerProfileDetail,
  ProduceItem,
  ProduceStockLog,
  ProduceUnit,
} from '@/types/marketplace';
import { API_BASE_URL, ApiError, apiRequest } from './api-client';
import { tokenStorage } from './token-storage';

export interface UpdateFarmerProfileInput {
  fullName?: string;
  phone?: string;
  farmName?: string;
  addressLine?: string;
  locationName?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  bio?: string;
  coverImageUrl?: string;
  galleryImageUrls?: string[];
}

export interface SaveProduceInput {
  name: string;
  description?: string;
  category: ProduceCategory;
  subcategory?: string;
  unit: ProduceUnit;
  priceInr: number;
  discountPercent?: number;
  availableQty?: number;
  lowStockThreshold?: number;
  minOrderQty?: number | null;
  isOrganic?: boolean;
  isAvailable?: boolean;
  imageUrl?: string | null;
  imageUrls?: string[];
}

export const farmerService = {
  async getMyProfile(): Promise<FarmerProfileDetail> {
    return apiRequest<FarmerProfileDetail>('/farmers/me');
  },

  async updateMyProfile(
    input: UpdateFarmerProfileInput,
  ): Promise<FarmerProfileDetail> {
    return apiRequest<FarmerProfileDetail>('/farmers/me', {
      method: 'PATCH',
      body: input,
    });
  },

  async getDashboard(): Promise<FarmerDashboardResponse> {
    return apiRequest<FarmerDashboardResponse>('/farmers/me/dashboard');
  },

  async getAnalytics(period: '7d' | '30d' | '90d' = '30d'): Promise<FarmerAnalyticsResponse> {
    return apiRequest<FarmerAnalyticsResponse>(
      `/farmers/me/analytics?period=${encodeURIComponent(period)}`,
    );
  },

  async listMyProduce(params: {
    filter?: 'all' | 'active' | 'inactive' | 'low_stock' | 'out_of_stock';
    category?: ProduceCategory;
    search?: string;
  } = {}): Promise<ProduceItem[]> {
    const searchParams = new URLSearchParams();
    if (params.filter && params.filter !== 'all') {
      searchParams.set('filter', params.filter);
    }
    if (params.category) {
      searchParams.set('category', params.category);
    }
    if (params.search?.trim()) {
      searchParams.set('search', params.search.trim());
    }
    const qs = searchParams.toString();
    return apiRequest<ProduceItem[]>(`/produce/mine${qs ? `?${qs}` : ''}`);
  },

  async createProduce(
    input: SaveProduceInput & { availableQty: number },
  ): Promise<ProduceItem> {
    return apiRequest<ProduceItem>('/produce', {
      method: 'POST',
      body: input,
    });
  },

  async updateProduce(
    id: string,
    input: Partial<SaveProduceInput>,
  ): Promise<ProduceItem> {
    return apiRequest<ProduceItem>(`/produce/${id}`, {
      method: 'PATCH',
      body: input,
    });
  },

  async adjustStock(
    id: string,
    input: { mode: 'SET' | 'DELTA'; quantity: number; reason: string },
  ): Promise<ProduceItem> {
    return apiRequest<ProduceItem>(`/produce/${id}/stock`, {
      method: 'PATCH',
      body: input,
    });
  },

  async getStockLogs(id: string): Promise<ProduceStockLog[]> {
    return apiRequest<ProduceStockLog[]>(`/produce/${id}/stock-logs`);
  },

  async deleteProduce(id: string): Promise<{ deleted: boolean; id: string }> {
    return apiRequest<{ deleted: boolean; id: string }>(`/produce/${id}`, {
      method: 'DELETE',
    });
  },

  async listFarmerOrders(
    status?: FarmerOrderStatus,
  ): Promise<FarmerManagedOrder[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<FarmerManagedOrder[]>(`/orders/farmer-orders${qs}`);
  },

  async getFarmerOrderById(id: string): Promise<FarmerManagedOrder> {
    return apiRequest<FarmerManagedOrder>(`/orders/farmer-orders/${id}`);
  },

  async updateFarmerOrderStatus(
    id: string,
    status: FarmerOrderStatus,
    reason?: string,
  ): Promise<FarmerManagedOrder> {
    return apiRequest<FarmerManagedOrder>(
      `/orders/farmer-orders/${id}/status`,
      {
        method: 'PATCH',
        body: {
          status,
          ...(reason?.trim() ? { reason: reason.trim() } : {}),
        },
      },
    );
  },

  async uploadImage(asset: {
    uri: string;
    fileName?: string | null;
    mimeType?: string | null;
  }): Promise<{ url: string; path: string; filename: string }> {
    const accessToken = await tokenStorage.getAccessToken();
    const formData = new FormData();
    const fallbackName = `farmora-${Date.now()}.jpg`;
    formData.append('file', {
      uri: asset.uri,
      name: asset.fileName ?? fallbackName,
      type: asset.mimeType ?? 'image/jpeg',
    } as unknown as Blob);

    const response = await fetch(`${API_BASE_URL}/uploads/images`, {
      method: 'POST',
      headers: {
        Accept: 'application/json',
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
      body: formData,
    });

    const json = (await response.json()) as ApiEnvelope<{
      url: string;
      path: string;
      filename: string;
    }> & { message?: string };

    if (!response.ok) {
      throw new ApiError(
        response.status,
        json?.message ?? 'Image upload failed.',
        json,
      );
    }

    return json.data;
  },
};
