import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthNotificationService } from './auth-notification.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  let authService: AuthService;
  let jwtService: JwtService;
  let prismaMock: {
    $transaction: ReturnType<typeof vi.fn>;
    refreshToken: {
      findUnique: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    authToken: {
      findFirst: ReturnType<typeof vi.fn>;
    };
  };

  beforeEach(async () => {
    prismaMock = {
      $transaction: vi.fn(async (cb: (tx: typeof prismaMock) => unknown) =>
        cb(prismaMock),
      ),
      refreshToken: {
        findUnique: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
      },
      authToken: {
        findFirst: vi.fn(),
      },
    };

    const configValues: Record<string, string> = {
      JWT_ACCESS_SECRET: 'unit-test-access-secret-123456',
      JWT_REFRESH_SECRET: 'unit-test-refresh-secret-123456',
      AUTH_TOKEN_PEPPER: 'unit-test-token-pepper-123456',
      JWT_ACCESS_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
    };

    const moduleRef = await Test.createTestingModule({
      providers: [
        AuthService,
        JwtService,
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) => configValues[key],
          },
        },
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
        {
          provide: AuthNotificationService,
          useValue: {
            sendPasswordReset: vi.fn(),
            sendEmailVerification: vi.fn(),
            sendPhoneVerification: vi.fn(),
          },
        },
      ],
    }).compile();

    authService = moduleRef.get(AuthService);
    jwtService = moduleRef.get(JwtService);
  });

  it('hashes and verifies passwords with Argon2id', async () => {
    const hash = await authService.hashPassword('HarvestPass123');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(
      authService.verifyPassword(hash, 'HarvestPass123'),
    ).resolves.toBe(true);
    await expect(
      authService.verifyPassword(hash, 'WrongPassword1'),
    ).resolves.toBe(false);
  });

  it('rejects expired refresh JWTs', async () => {
    const expiredToken = jwtService.sign(
      {
        sub: 'user-1',
        email: 'customer@farmora.local',
        role: UserRole.CUSTOMER,
        type: 'refresh',
        jti: 'tok-1',
        familyId: 'fam-1',
      },
      {
        secret: 'unit-test-refresh-secret-123456',
        expiresIn: -10,
      },
    );

    await expect(
      authService.refreshTokens(expiredToken, {}),
    ).rejects.toThrow(UnauthorizedException);
  });

  it('revokes entire token family on revoked refresh token reuse', async () => {
    const replayedToken = jwtService.sign(
      {
        sub: 'user-1',
        email: 'customer@farmora.local',
        role: UserRole.CUSTOMER,
        type: 'refresh',
        jti: 'tok-1',
        familyId: 'fam-99',
      },
      {
        secret: 'unit-test-refresh-secret-123456',
        expiresIn: 600,
      },
    );

    prismaMock.refreshToken.findUnique.mockResolvedValue({
      id: 'tok-1',
      familyId: 'fam-99',
      revokedAt: new Date(),
      replacedByTokenId: 'tok-2',
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user-1',
        email: 'customer@farmora.local',
        role: UserRole.CUSTOMER,
        isActive: true,
      },
    });

    await expect(
      authService.refreshTokens(replayedToken, {}),
    ).rejects.toThrow(UnauthorizedException);

    expect(prismaMock.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { familyId: 'fam-99', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('rejects invalid or expired password reset tokens', async () => {
    prismaMock.authToken.findFirst.mockResolvedValue(null);

    await expect(
      authService.resetPassword('non-existent-reset-token-123456', 'NewPass123'),
    ).rejects.toThrow(BadRequestException);
  });
});
