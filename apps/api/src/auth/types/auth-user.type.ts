import type { UserRole } from '../../generated/prisma/enums.js';

export interface JwtTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: 'access' | 'refresh';
  jti?: string;
  familyId?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedUser {
  userId: string;
  email: string;
  role: UserRole;
}

export interface RequestClientMeta {
  ipAddress?: string;
  deviceInfo?: string;
}
