import type { PaymentMethod, PaymentRecord } from '@/types/marketplace';
import { apiRequest } from './api-client';

export interface PaymentMethodDescriptor {
  method: PaymentMethod;
  label: string;
  description: string;
  enabled: boolean;
}

export const paymentsService = {
  async getSupportedMethods(): Promise<PaymentMethodDescriptor[]> {
    return apiRequest<PaymentMethodDescriptor[]>('/payments/methods', {
      authenticated: false,
    });
  },

  async getOrderPayments(orderId: string): Promise<PaymentRecord[]> {
    return apiRequest<PaymentRecord[]>(`/payments/orders/${orderId}`);
  },
};
