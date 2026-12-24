import { create } from 'zustand';

export type ToastTone = 'success' | 'info' | 'error';

interface ToastState {
  visible: boolean;
  message: string;
  tone: ToastTone;
  id: number;
  show: (message: string, tone?: ToastTone) => void;
  hide: () => void;
}

export const useToastStore = create<ToastState>((set) => ({
  visible: false,
  message: '',
  tone: 'success',
  id: 0,
  show: (message, tone = 'success') =>
    set((s) => ({ visible: true, message, tone, id: s.id + 1 })),
  hide: () => set({ visible: false }),
}));

export function showFarmoraToast(message: string, tone: ToastTone = 'success') {
  useToastStore.getState().show(message, tone);
}
