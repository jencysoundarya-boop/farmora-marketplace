import { UserRole } from '@farmora/types';
import { create } from 'zustand';
import { ApiError, registerSessionExpiredListener } from '@/services/api-client';
import { authService } from '@/services/auth.service';
import { tokenStorage } from '@/services/token-storage';
import type { CustomerUser } from '@/types/marketplace';

export type AuthStatus =
  | 'bootstrapping'
  | 'authenticated'
  | 'unauthenticated';

interface AuthState {
  status: AuthStatus;
  user: CustomerUser | null;
  hasSeenOnboarding: boolean;
  bootstrapSession: () => Promise<void>;
  setSessionUser: (user: CustomerUser) => void;
  clearSession: () => Promise<void>;
  completeOnboarding: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => {
  registerSessionExpiredListener(() => {
    set({ status: 'unauthenticated', user: null });
  });

  return {
    status: 'bootstrapping',
    user: null,
    hasSeenOnboarding: false,

    bootstrapSession: async () => {
      try {
        const [seenOnboarding, accessToken] = await Promise.all([
          tokenStorage.getOnboardingCompleted(),
          tokenStorage.getAccessToken(),
        ]);

        if (!accessToken) {
          set({
            status: 'unauthenticated',
            user: null,
            hasSeenOnboarding: seenOnboarding,
          });
          return;
        }

        const user = await authService.fetchCurrentUser();
        if (
          user.role !== UserRole.CUSTOMER &&
          user.role !== UserRole.FARMER &&
          user.role !== UserRole.DELIVERY_PARTNER
        ) {
          await tokenStorage.clearTokens();
          set({
            status: 'unauthenticated',
            user: null,
            hasSeenOnboarding: seenOnboarding,
          });
          return;
        }

        set({
          status: 'authenticated',
          user,
          hasSeenOnboarding: seenOnboarding,
        });
      } catch (err) {
        const isAuthFailure =
          err instanceof ApiError &&
          (err.statusCode === 401 || err.statusCode === 403);
        if (isAuthFailure) {
          await tokenStorage.clearTokens();
        }
        const seenOnboarding = await tokenStorage
          .getOnboardingCompleted()
          .catch(() => false);
        set({
          status: 'unauthenticated',
          user: null,
          hasSeenOnboarding: seenOnboarding,
        });
      }
    },

    setSessionUser: (user) => {
      set({ status: 'authenticated', user });
    },

    clearSession: async () => {
      await tokenStorage.clearTokens();
      set({ status: 'unauthenticated', user: null });
    },

    completeOnboarding: async () => {
      await tokenStorage.setOnboardingCompleted();
      set({ hasSeenOnboarding: true });
    },
  };
});
