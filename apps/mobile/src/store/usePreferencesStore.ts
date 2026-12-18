import { create } from 'zustand';
import type { PaymentMethod } from '@/types/marketplace';

interface PreferencesState {
  orderUpdatesEnabled: boolean;
  harvestAlertsEnabled: boolean;
  defaultPaymentMethod: PaymentMethod;
  toggleOrderUpdates: () => void;
  toggleHarvestAlerts: () => void;
  setDefaultPaymentMethod: (method: PaymentMethod) => void;
}

export const usePreferencesStore = create<PreferencesState>((set) => ({
  orderUpdatesEnabled: true,
  harvestAlertsEnabled: true,
  defaultPaymentMethod: 'COD',
  toggleOrderUpdates: () =>
    set((state) => ({ orderUpdatesEnabled: !state.orderUpdatesEnabled })),
  toggleHarvestAlerts: () =>
    set((state) => ({ harvestAlertsEnabled: !state.harvestAlertsEnabled })),
  setDefaultPaymentMethod: (method) => set({ defaultPaymentMethod: method }),
}));
