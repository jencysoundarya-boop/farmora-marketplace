import type { ProduceCategory } from '@farmora/types';
import type {
  FarmerDetail,
  FarmerSummary,
  ProduceItem,
} from '@/types/marketplace';
import { apiRequest } from './api-client';

export interface ProduceQueryParams {
  category?: ProduceCategory;
  farmerId?: string;
  organic?: boolean;
  search?: string;
}

export const marketplaceService = {
  async listProduce(params: ProduceQueryParams = {}): Promise<ProduceItem[]> {
    const query = new URLSearchParams();
    if (params.category) query.set('category', params.category);
    if (params.farmerId) query.set('farmerId', params.farmerId);
    if (params.organic !== undefined) query.set('organic', String(params.organic));
    if (params.search?.trim()) query.set('search', params.search.trim());

    const qs = query.toString();
    return apiRequest<ProduceItem[]>(`/produce${qs ? `?${qs}` : ''}`, {
      authenticated: false,
    });
  },

  async getProduceById(id: string): Promise<ProduceItem> {
    return apiRequest<ProduceItem>(`/produce/${id}`, {
      authenticated: false,
    });
  },

  async listFarmers(): Promise<FarmerSummary[]> {
    return apiRequest<FarmerSummary[]>('/farmers', {
      authenticated: false,
    });
  },

  async getFarmerById(id: string): Promise<FarmerDetail> {
    return apiRequest<FarmerDetail>(`/farmers/${id}`, {
      authenticated: false,
    });
  },
};
