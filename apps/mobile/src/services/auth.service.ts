import { UserRole } from '@farmora/types';
import type { AuthSessionPayload, CustomerUser } from '@/types/marketplace';
import { apiRequest } from './api-client';
import { tokenStorage } from './token-storage';

export interface RegisterCustomerInput {
  email: string;
  fullName: string;
  password: string;
  phone?: string;
}

export interface LoginCustomerInput {
  email: string;
  password: string;
}

export interface RegisterFarmerInput {
  email: string;
  fullName: string;
  password: string;
  phone?: string;
  farmName: string;
  addressLine?: string;
  locationName: string;
  city: string;
  state: string;
  postalCode: string;
  bio?: string;
}

export interface RegisterDeliveryInput {
  email: string;
  fullName: string;
  password: string;
  phone?: string;
  vehicleType: string;
  vehicleNumber?: string;
  licenseReference?: string;
  serviceArea: string;
  addressLine?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

export const authService = {
  async registerCustomer(
    input: RegisterCustomerInput,
  ): Promise<AuthSessionPayload> {
    const session = await apiRequest<AuthSessionPayload>(
      '/auth/register/customer',
      {
        method: 'POST',
        body: input,
        authenticated: false,
      },
    );
    await tokenStorage.saveTokens(session.accessToken, session.refreshToken);
    return session;
  },

  async registerFarmer(
    input: RegisterFarmerInput,
  ): Promise<AuthSessionPayload> {
    const session = await apiRequest<AuthSessionPayload>(
      '/auth/register/farmer',
      {
        method: 'POST',
        body: input,
        authenticated: false,
      },
    );
    await tokenStorage.saveTokens(session.accessToken, session.refreshToken);
    return session;
  },

  async registerDeliveryPartner(
    input: RegisterDeliveryInput,
  ): Promise<AuthSessionPayload> {
    const session = await apiRequest<AuthSessionPayload>(
      '/auth/register/delivery',
      {
        method: 'POST',
        body: input,
        authenticated: false,
      },
    );
    await tokenStorage.saveTokens(session.accessToken, session.refreshToken);
    return session;
  },

  async loginCustomer(input: LoginCustomerInput): Promise<AuthSessionPayload> {
    return this.loginWithRole(input, UserRole.CUSTOMER);
  },

  async loginFarmer(input: LoginCustomerInput): Promise<AuthSessionPayload> {
    return this.loginWithRole(input, UserRole.FARMER);
  },

  async loginWithRole(
    input: LoginCustomerInput,
    expectedRole: UserRole,
  ): Promise<AuthSessionPayload> {
    const session = await apiRequest<AuthSessionPayload>('/auth/login', {
      method: 'POST',
      body: {
        ...input,
        expectedRole,
      },
      authenticated: false,
    });
    await tokenStorage.saveTokens(session.accessToken, session.refreshToken);
    return session;
  },

  async forgotPassword(email: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: { email },
      authenticated: false,
    });
  },

  async resetPassword(
    token: string,
    newPassword: string,
  ): Promise<{ reset: boolean }> {
    return apiRequest<{ reset: boolean }>('/auth/reset-password', {
      method: 'POST',
      body: { token, newPassword },
      authenticated: false,
    });
  },

  async requestEmailVerification(): Promise<{
    sent?: boolean;
    alreadyVerified?: boolean;
  }> {
    return apiRequest('/auth/verify/email/request', {
      method: 'POST',
    });
  },

  async confirmEmailVerification(
    token: string,
  ): Promise<{ emailVerified: boolean }> {
    return apiRequest('/auth/verify/email/confirm', {
      method: 'POST',
      body: { token },
    });
  },

  async requestPhoneVerification(
    phone?: string,
  ): Promise<{ sent: boolean }> {
    return apiRequest('/auth/verify/phone/request', {
      method: 'POST',
      body: phone ? { phone } : {},
    });
  },

  async confirmPhoneVerification(
    token: string,
  ): Promise<{ phoneVerified: boolean }> {
    return apiRequest('/auth/verify/phone/confirm', {
      method: 'POST',
      body: { token },
    });
  },

  async logout(): Promise<void> {
    const refreshToken = await tokenStorage.getRefreshToken();
    try {
      if (refreshToken) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: { refreshToken },
          retryOnUnauthorized: false,
        });
      }
    } finally {
      await tokenStorage.clearTokens();
    }
  },

  async logoutAll(): Promise<void> {
    try {
      await apiRequest('/auth/logout-all', {
        method: 'POST',
        retryOnUnauthorized: false,
      });
    } finally {
      await tokenStorage.clearTokens();
    }
  },

  async fetchCurrentUser(): Promise<CustomerUser> {
    return apiRequest<CustomerUser>('/users/me', {
      method: 'GET',
    });
  },
};
