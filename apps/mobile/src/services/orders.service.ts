import type { OrderStatus } from '@farmora/types';
import type { CustomerOrder, PaymentMethod } from '@/types/marketplace';
import { apiRequest } from './api-client';

export interface CreateOrderInput {
  addressId: string;
  items: Array<{ produceItemId: string; quantity: number }>;
  notes?: string;
  paymentMethod?: PaymentMethod;
  couponCode?: string;
  clearCart?: boolean;
  idempotencyKey?: string;
}

export const ordersService = {
  async listOrders(status?: OrderStatus): Promise<CustomerOrder[]> {
    const qs = status ? `?status=${encodeURIComponent(status)}` : '';
    return apiRequest<CustomerOrder[]>(`/orders${qs}`);
  },

  async getOrderById(id: string): Promise<CustomerOrder> {
    return apiRequest<CustomerOrder>(`/orders/${id}`);
  },

  async createOrder(input: CreateOrderInput): Promise<CustomerOrder> {
    return apiRequest<CustomerOrder>('/orders', {
      method: 'POST',
      body: input,
    });
  },

  async cancelOrder(orderId: string, reason?: string): Promise<CustomerOrder> {
    return apiRequest<CustomerOrder>(`/orders/${orderId}/cancel`, {
      method: 'POST',
      body: reason ? { reason } : {},
    });
  },
};
