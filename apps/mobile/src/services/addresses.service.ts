import type { CustomerAddress } from '@/types/marketplace';
import { apiRequest } from './api-client';

export interface SaveAddressInput {
  label: string;
  recipientName?: string;
  phone?: string;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault?: boolean;
}

export const addressesService = {
  async listAddresses(): Promise<CustomerAddress[]> {
    return apiRequest<CustomerAddress[]>('/addresses');
  },

  async createAddress(input: SaveAddressInput): Promise<CustomerAddress> {
    return apiRequest<CustomerAddress>('/addresses', {
      method: 'POST',
      body: input,
    });
  },

  async updateAddress(
    id: string,
    input: Partial<SaveAddressInput>,
  ): Promise<CustomerAddress> {
    return apiRequest<CustomerAddress>(`/addresses/${id}`, {
      method: 'PATCH',
      body: input,
    });
  },

  async removeAddress(id: string): Promise<{ archived: boolean; id: string }> {
    return apiRequest(`/addresses/${id}`, {
      method: 'DELETE',
    });
  },
};
