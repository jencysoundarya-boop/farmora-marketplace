import type { CustomerUser } from '@/types/marketplace';
import { apiRequest } from './api-client';

export interface UpdateProfileInput {
  fullName?: string;
  phone?: string;
}

export const profileService = {
  async getMe(): Promise<CustomerUser> {
    return apiRequest<CustomerUser>('/users/me');
  },

  async updateMe(input: UpdateProfileInput): Promise<CustomerUser> {
    return apiRequest<CustomerUser>('/users/me', {
      method: 'PATCH',
      body: input,
    });
  },
};
