import { create } from 'zustand';
import type { CouponValidationResult } from '@/types/marketplace';

interface CouponState {
  appliedCoupon: CouponValidationResult | null;
  setAppliedCoupon: (result: CouponValidationResult | null) => void;
  clearCoupon: () => void;
}

export const useCouponStore = create<CouponState>((set) => ({
  appliedCoupon: null,
  setAppliedCoupon: (appliedCoupon) => set({ appliedCoupon }),
  clearCoupon: () => set({ appliedCoupon: null }),
}));
