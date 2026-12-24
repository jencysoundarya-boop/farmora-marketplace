import type { CartResponse } from '@/types/marketplace';
import { apiRequest } from './api-client';

export const cartService = {
  async getCart(): Promise<CartResponse> {
    return apiRequest<CartResponse>('/cart');
  },

  async addToCart(
    produceItemId: string,
    quantity: number,
    selectedLabel?: string,
  ): Promise<CartResponse> {
    return apiRequest<CartResponse>('/cart/items', {
      method: 'POST',
      body: {
        produceItemId,
        quantity,
        ...(selectedLabel ? { selectedLabel } : {}),
      },
    });
  },

  async updateItemQuantity(
    produceItemId: string,
    quantity: number,
  ): Promise<CartResponse> {
    return apiRequest<CartResponse>(`/cart/items/${produceItemId}`, {
      method: 'PATCH',
      body: { quantity },
    });
  },

  async removeItem(produceItemId: string): Promise<CartResponse> {
    return apiRequest<CartResponse>(`/cart/items/${produceItemId}`, {
      method: 'DELETE',
    });
  },

  async clearCart(): Promise<CartResponse> {
    return apiRequest<CartResponse>('/cart', {
      method: 'DELETE',
    });
  },
};
