import type { PaymentMethod, PaymentRecord } from '@/types/marketplace';
import { apiRequest } from './api-client';

export interface PaymentMethodDescriptor {
  method: PaymentMethod;
  label: string;
  description: string;
  enabled: boolean;
}

export interface UpiPaymentSession {
  payment: PaymentRecord;
  orderNumber: string;
  orderStatus: string;
  merchantVpa: string | null;
  merchantName: string;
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

  async initiateUpiPayment(orderId: string): Promise<UpiPaymentSession> {
    return apiRequest<UpiPaymentSession>('/payments/upi/initiate', {
      method: 'POST',
      body: { orderId },
    });
  },

  async getUpiPaymentStatus(paymentId: string): Promise<UpiPaymentSession> {
    return apiRequest<UpiPaymentSession>(`/payments/upi/${paymentId}/status`);
  },
};
