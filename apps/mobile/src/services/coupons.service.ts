import type {
  AvailableCoupon,
  CouponValidationResult,
} from '@/types/marketplace';
import { apiRequest } from './api-client';

export const couponsService = {
  async listAvailable(): Promise<AvailableCoupon[]> {
    return apiRequest<AvailableCoupon[]>('/coupons/available', {
      authenticated: false,
    });
  },

  async getEligibility(): Promise<AvailableCoupon[]> {
    return apiRequest<AvailableCoupon[]>('/coupons/eligibility');
  },

  async validateCoupon(code: string): Promise<CouponValidationResult> {
    return apiRequest<CouponValidationResult>('/coupons/validate', {
      method: 'POST',
      body: { code: code.trim().toUpperCase() },
    });
  },
};
