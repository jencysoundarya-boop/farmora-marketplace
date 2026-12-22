import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'node:crypto';
import argon2 from 'argon2';
import { Prisma } from '../generated/prisma/client.js';
import { AuthTokenType, UserRole } from '../generated/prisma/enums.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { loadAuthConfig, type AuthRuntimeConfig } from './auth.config.js';
import { AuthNotificationService } from './auth-notification.service.js';
import type { AdminLoginDto, LoginDto } from './dto/login.dto.js';
import type { RegisterCustomerDto } from './dto/register-customer.dto.js';
import type { RegisterDeliveryDto } from './dto/register-delivery.dto.js';
import type { RegisterFarmerDto } from './dto/register-farmer.dto.js';
import type {
  JwtTokenPayload,
  RequestClientMeta,
} from './types/auth-user.type.js';

const SAFE_AUTH_USER_SELECT = {
  id: true,
  email: true,
  phone: true,
  fullName: true,
  role: true,
  isActive: true,
  lastLoginAt: true,
  emailVerifiedAt: true,
  phoneVerifiedAt: true,
  createdAt: true,
  updatedAt: true,
  farmerProfile: {
    select: {
      id: true,
      farmName: true,
      locationName: true,
      city: true,
      state: true,
      postalCode: true,
      isVerified: true,
    },
  },
  deliveryProfile: {
    select: {
      id: true,
      vehicleType: true,
      serviceArea: true,
      isAvailable: true,
      isVerified: true,
    },
  },
} as const;

@Injectable()
export class AuthService {
  private readonly authConfig: AuthRuntimeConfig;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly notifications: AuthNotificationService,
    @Optional() private readonly notificationEvents?: NotificationsService,
  ) {
    this.authConfig = loadAuthConfig(this.configService);
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private normalizePhone(phone?: string): string | undefined {
    const trimmed = phone?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : undefined;
  }

  private hashToken(rawToken: string): string {
    return crypto
      .createHmac('sha256', this.authConfig.tokenPepper)
      .update(rawToken)
      .digest('hex');
  }

  async hashPassword(password: string): Promise<string> {
    return argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }

  async verifyPassword(hash: string, plainText: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plainText);
    } catch {
      return false;
    }
  }

  private signAccessToken(user: {
    id: string;
    email: string;
    role: UserRole;
  }): string {
    const payload: JwtTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'access',
    };
    return this.jwtService.sign(payload, {
      secret: this.authConfig.accessSecret,
      expiresIn: this.authConfig.accessExpiresInSeconds,
    });
  }

  private signRefreshToken(
    user: { id: string; email: string; role: UserRole },
    jti: string,
    familyId: string,
  ): string {
    const payload: JwtTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: 'refresh',
      jti,
      familyId,
    };
    return this.jwtService.sign(payload, {
      secret: this.authConfig.refreshSecret,
      expiresIn: Math.floor(this.authConfig.refreshExpiresInMs / 1000),
    });
  }

  private async issueSessionTokens(
    tx: Prisma.TransactionClient,
    user: { id: string; email: string; role: UserRole },
    meta: RequestClientMeta,
    existingFamilyId?: string,
  ) {
    const tokenId = crypto.randomUUID();
    const familyId = existingFamilyId ?? crypto.randomUUID();
    const accessToken = this.signAccessToken(user);
    const refreshToken = this.signRefreshToken(user, tokenId, familyId);
    const expiresAt = new Date(Date.now() + this.authConfig.refreshExpiresInMs);

    await tx.refreshToken.create({
      data: {
        id: tokenId,
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        familyId,
        deviceInfo: meta.deviceInfo?.slice(0, 200),
        ipAddress: meta.ipAddress?.slice(0, 64),
        expiresAt,
      },
    });

    return {
      tokenId,
      accessToken,
      refreshToken,
      expiresIn: this.authConfig.accessExpiresInSeconds,
    };
  }

  private async assertUniqueAccount(email: string, phone?: string) {
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, ...(phone ? [{ phone }] : [])],
      },
      select: { id: true },
    });

    if (existing) {
      throw new ConflictException(
        'An account with this email or phone number already exists.',
      );
    }
  }

  async registerCustomer(dto: RegisterCustomerDto, meta: RequestClientMeta) {
    const email = this.normalizeEmail(dto.email);
    const phone = this.normalizePhone(dto.phone);
    await this.assertUniqueAccount(email, phone);
    const passwordHash = await this.hashPassword(dto.password);

    const session = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          phone,
          fullName: dto.fullName.trim(),
          passwordHash,
          role: UserRole.CUSTOMER,
        },
        select: SAFE_AUTH_USER_SELECT,
      });

      const tokens = await this.issueSessionTokens(tx, user, meta);
      return {
        user,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      };
    });

    await this.notifications.sendRegistrationConfirmation?.({
      userId: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      role: UserRole.CUSTOMER,
    });
    return session;
  }

  async registerFarmer(dto: RegisterFarmerDto, meta: RequestClientMeta) {
    const email = this.normalizeEmail(dto.email);
    const phone = this.normalizePhone(dto.phone);
    await this.assertUniqueAccount(email, phone);
    const passwordHash = await this.hashPassword(dto.password);

    const session = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          phone,
          fullName: dto.fullName.trim(),
          passwordHash,
          role: UserRole.FARMER,
          farmerProfile: {
            create: {
              farmName: dto.farmName.trim(),
              addressLine: dto.addressLine?.trim(),
              locationName: dto.locationName.trim(),
              city: dto.city.trim(),
              state: dto.state.trim(),
              postalCode: dto.postalCode.trim(),
              bio: dto.bio?.trim(),
              latitude: dto.latitude,
              longitude: dto.longitude,
              isVerified: false,
            },
          },
        },
        select: SAFE_AUTH_USER_SELECT,
      });

      const tokens = await this.issueSessionTokens(tx, user, meta);
      if (this.notificationEvents) {
        await this.notificationEvents.emitToAdmins(
          {
            eventType: 'ADMIN_FARMER_APPROVAL_PENDING',
            title: 'New Farmer Registration Pending Review',
            message: `${dto.farmName.trim()} (${dto.fullName.trim()}) is awaiting admin verification.`,
            referenceType: 'FarmerProfile',
            referenceId: user.farmerProfile?.id ?? user.id,
          },
          tx,
        );
      }
      return {
        user,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      };
    });

    await this.notifications.sendRegistrationConfirmation?.({
      userId: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      role: UserRole.FARMER,
    });
    return session;
  }

  async registerDeliveryPartner(
    dto: RegisterDeliveryDto,
    meta: RequestClientMeta,
  ) {
    const email = this.normalizeEmail(dto.email);
    const phone = this.normalizePhone(dto.phone);
    await this.assertUniqueAccount(email, phone);
    const passwordHash = await this.hashPassword(dto.password);

    const session = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          phone,
          fullName: dto.fullName.trim(),
          passwordHash,
          role: UserRole.DELIVERY_PARTNER,
          deliveryProfile: {
            create: {
              vehicleType: dto.vehicleType.trim(),
              serviceArea: dto.serviceArea.trim(),
              vehicleNumber: dto.vehicleNumber?.trim(),
              licenseReference: dto.licenseReference?.trim(),
              addressLine: dto.addressLine?.trim(),
              city: dto.city?.trim(),
              state: dto.state?.trim(),
              postalCode: dto.postalCode?.trim(),
              profilePhotoUrl: dto.profilePhotoUrl?.trim(),
              licenseImageUrl: dto.licenseImageUrl?.trim(),
              documentUrls: (dto.documentUrls ?? [])
                .map((u) => u.trim())
                .filter(Boolean)
                .slice(0, 6),
              isAvailable: true,
              isVerified: false,
            },
          },
        },
        select: SAFE_AUTH_USER_SELECT,
      });

      const tokens = await this.issueSessionTokens(tx, user, meta);
      if (this.notificationEvents) {
        await this.notificationEvents.emitToAdmins(
          {
            eventType: 'ADMIN_DELIVERY_APPROVAL_PENDING',
            title: 'New Delivery Partner Pending Review',
            message: `${dto.fullName.trim()} (${dto.vehicleType.trim()}, ${dto.serviceArea.trim()}) is awaiting verification.`,
            referenceType: 'DeliveryPartnerProfile',
            referenceId: user.deliveryProfile?.id ?? user.id,
          },
          tx,
        );
      }
      return {
        user,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      };
    });

    await this.notifications.sendRegistrationConfirmation?.({
      userId: session.user.id,
      email: session.user.email,
      fullName: session.user.fullName,
      role: UserRole.DELIVERY_PARTNER,
    });
    return session;
  }

  async login(dto: LoginDto, meta: RequestClientMeta) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...SAFE_AUTH_USER_SELECT,
        passwordHash: true,
      },
    });

    if (!user || !(await this.verifyPassword(user.passwordHash, dto.password))) {
      throw new UnauthorizedException('Invalid email or password.');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Account is deactivated.');
    }

    if (user.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Administrators must authenticate via the protected admin login endpoint.',
      );
    }

    if (dto.expectedRole && user.role !== dto.expectedRole) {
      throw new ForbiddenException(
        'Account role does not match the requested login role.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
        select: SAFE_AUTH_USER_SELECT,
      });

      const tokens = await this.issueSessionTokens(tx, updatedUser, meta);
      return {
        user: updatedUser,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      };
    });
  }

  async adminLogin(dto: AdminLoginDto, meta: RequestClientMeta) {
    const email = this.normalizeEmail(dto.email);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...SAFE_AUTH_USER_SELECT,
        passwordHash: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid administrator credentials.');
    }

    const passwordValid = await this.verifyPassword(
      user.passwordHash,
      dto.password,
    );

    if (user.role !== UserRole.ADMIN) {
      if (passwordValid) {
        Logger.warn(
          `Denied admin login for non-admin user ${user.id} (role=${user.role}, ip=${meta.ipAddress ?? 'unknown'})`,
          AuthService.name,
        );
      }
      throw new ForbiddenException('Administrator privileges required.');
    }

    if (!passwordValid) {
      await this.prisma.adminAuditLog.create({
        data: {
          adminUserId: user.id,
          action: 'ADMIN_LOGIN_FAILED',
          resourceType: 'User',
          resourceId: user.id,
          ipAddress: meta.ipAddress,
        },
      });
      throw new UnauthorizedException('Invalid administrator credentials.');
    }

    if (!user.isActive) {
      throw new ForbiddenException('Administrator account is deactivated.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updatedUser = await tx.user.update({
        where: { id: user.id },
        data: { lastLoginAt: new Date() },
        select: SAFE_AUTH_USER_SELECT,
      });

      const tokens = await this.issueSessionTokens(tx, updatedUser, meta);

      await tx.adminAuditLog.create({
        data: {
          adminUserId: updatedUser.id,
          action: 'ADMIN_LOGIN_SUCCESS',
          resourceType: 'User',
          resourceId: updatedUser.id,
          metadata: { deviceInfo: meta.deviceInfo ?? null },
          ipAddress: meta.ipAddress,
        },
      });

      return {
        user: updatedUser,
        accessToken: tokens.accessToken,
        refreshToken: tokens.refreshToken,
        expiresIn: tokens.expiresIn,
      };
    });
  }

  async refreshTokens(rawRefreshToken: string, meta: RequestClientMeta) {
    let payload: JwtTokenPayload;
    try {
      payload = this.jwtService.verify<JwtTokenPayload>(rawRefreshToken, {
        secret: this.authConfig.refreshSecret,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token.');
    }

    if (payload.type !== 'refresh' || !payload.jti || !payload.familyId) {
      throw new UnauthorizedException('Malformed refresh token.');
    }

    const tokenHash = this.hashToken(rawRefreshToken);
    const now = new Date();

    const outcome = await this.prisma.$transaction(async (tx) => {
      const tokenRecord = await tx.refreshToken.findUnique({
        where: { tokenHash },
        include: {
          user: { select: SAFE_AUTH_USER_SELECT },
        },
      });

      if (!tokenRecord) {
        return { kind: 'not_found' as const };
      }

      // Reuse detection: if a rotated/revoked token is replayed, revoke entire token family
      if (
        tokenRecord.revokedAt !== null ||
        tokenRecord.replacedByTokenId !== null
      ) {
        await tx.refreshToken.updateMany({
          where: { familyId: tokenRecord.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'reuse' as const };
      }

      if (tokenRecord.expiresAt <= now) {
        await tx.refreshToken.update({
          where: { id: tokenRecord.id },
          data: { revokedAt: now },
        });
        return { kind: 'expired' as const };
      }

      if (!tokenRecord.user.isActive) {
        return { kind: 'inactive' as const };
      }

      const claimed = await tx.refreshToken.updateMany({
        where: {
          id: tokenRecord.id,
          revokedAt: null,
          replacedByTokenId: null,
        },
        data: { revokedAt: now },
      });
      if (claimed.count !== 1) {
        await tx.refreshToken.updateMany({
          where: { familyId: tokenRecord.familyId, revokedAt: null },
          data: { revokedAt: now },
        });
        return { kind: 'reuse' as const };
      }

      const nextTokens = await this.issueSessionTokens(
        tx,
        tokenRecord.user,
        meta,
        tokenRecord.familyId,
      );

      await tx.refreshToken.update({
        where: { id: tokenRecord.id },
        data: {
          replacedByTokenId: nextTokens.tokenId,
        },
      });

      return {
        kind: 'ok' as const,
        result: {
          user: tokenRecord.user,
          accessToken: nextTokens.accessToken,
          refreshToken: nextTokens.refreshToken,
          expiresIn: nextTokens.expiresIn,
        },
      };
    });

    if (outcome.kind === 'not_found') {
      throw new UnauthorizedException('Refresh token not recognized.');
    }
    if (outcome.kind === 'reuse') {
      throw new UnauthorizedException(
        'Refresh token reuse detected. All sessions in this family have been revoked.',
      );
    }
    if (outcome.kind === 'expired') {
      throw new UnauthorizedException('Refresh token expired.');
    }
    if (outcome.kind === 'inactive') {
      throw new ForbiddenException('Account is deactivated.');
    }
    return outcome.result;
  }

  async logout(userId: string, rawRefreshToken: string) {
    const tokenHash = this.hashToken(rawRefreshToken);
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        tokenHash,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    return { revokedCount: result.count };
  }

  async logoutAll(userId: string) {
    const result = await this.prisma.refreshToken.updateMany({
      where: {
        userId,
        revokedAt: null,
      },
      data: { revokedAt: new Date() },
    });

    return { revokedCount: result.count };
  }

  async forgotPassword(rawEmail: string) {
    const email = this.normalizeEmail(rawEmail);
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, isActive: true },
    });

    if (user && user.isActive) {
      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = this.hashToken(rawToken);
      const expiresAt = new Date(Date.now() + 15 * 60_000);
      const now = new Date();

      await this.prisma.$transaction(async (tx) => {
        await tx.authToken.updateMany({
          where: {
            userId: user.id,
            type: AuthTokenType.PASSWORD_RESET,
            consumedAt: null,
          },
          data: { consumedAt: now },
        });

        await tx.authToken.create({
          data: {
            userId: user.id,
            type: AuthTokenType.PASSWORD_RESET,
            tokenHash,
            target: user.email,
            expiresAt,
          },
        });
      });

      await this.notifications.sendPasswordReset({
        userId: user.id,
        target: user.email,
        token: rawToken,
        expiresAt,
      });
    }

    return {
      message:
        'If an active account exists for that email, password reset instructions have been issued.',
    };
  }

  async resetPassword(rawToken: string, newPassword: string) {
    const tokenHash = this.hashToken(rawToken.trim());
    const now = new Date();

    const record = await this.prisma.authToken.findFirst({
      where: {
        tokenHash,
        type: AuthTokenType.PASSWORD_RESET,
        consumedAt: null,
        expiresAt: { gt: now },
      },
    });

    if (!record) {
      throw new BadRequestException(
        'Password reset token is invalid or has expired.',
      );
    }

    const newHash = await this.hashPassword(newPassword);

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { passwordHash: newHash },
      });

      await tx.authToken.update({
        where: { id: record.id },
        data: { consumedAt: now },
      });

      // Revoke all refresh tokens across all devices on password reset
      await tx.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: now },
      });
    });

    return { reset: true };
  }

  async requestEmailVerification(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, emailVerifiedAt: true },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    if (user.emailVerifiedAt) {
      return { alreadyVerified: true };
    }

    const code = crypto.randomInt(100000, 1000000).toString();
    const tokenHash = this.hashToken(code);
    const expiresAt = new Date(Date.now() + 15 * 60_000);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: {
          userId: user.id,
          type: AuthTokenType.EMAIL_VERIFICATION,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.authToken.create({
        data: {
          userId: user.id,
          type: AuthTokenType.EMAIL_VERIFICATION,
          tokenHash,
          target: user.email,
          expiresAt,
        },
      });
    });

    await this.notifications.sendEmailVerification({
      userId: user.id,
      target: user.email,
      token: code,
      expiresAt,
    });

    return { sent: true, expiresAt };
  }

  async confirmEmailVerification(userId: string, rawToken: string) {
    const tokenHash = this.hashToken(rawToken.trim());
    const now = new Date();

    const record = await this.prisma.authToken.findFirst({
      where: {
        userId,
        tokenHash,
        type: AuthTokenType.EMAIL_VERIFICATION,
        consumedAt: null,
        expiresAt: { gt: now },
      },
    });

    if (!record) {
      throw new BadRequestException(
        'Email verification code is invalid or expired.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.authToken.update({
        where: { id: record.id },
        data: { consumedAt: now },
      });
      await tx.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: now },
      });
    });

    return { emailVerified: true };
  }

  async requestPhoneVerification(userId: string, overridePhone?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, phone: true },
    });

    if (!user) {
      throw new UnauthorizedException('User not found.');
    }

    const targetPhone = this.normalizePhone(overridePhone) ?? user.phone;
    if (!targetPhone) {
      throw new BadRequestException(
        'Provide a phone number before requesting verification.',
      );
    }

    const otp = crypto.randomInt(100000, 1000000).toString();
    const tokenHash = this.hashToken(otp);
    const expiresAt = new Date(Date.now() + 10 * 60_000);
    const now = new Date();

    await this.prisma.$transaction(async (tx) => {
      await tx.authToken.updateMany({
        where: {
          userId: user.id,
          type: AuthTokenType.PHONE_VERIFICATION,
          consumedAt: null,
        },
        data: { consumedAt: now },
      });

      await tx.authToken.create({
        data: {
          userId: user.id,
          type: AuthTokenType.PHONE_VERIFICATION,
          tokenHash,
          target: targetPhone,
          expiresAt,
        },
      });
    });

    await this.notifications.sendPhoneVerification({
      userId: user.id,
      target: targetPhone,
      token: otp,
      expiresAt,
    });

    return { sent: true, expiresAt };
  }

  async confirmPhoneVerification(userId: string, rawToken: string) {
    const tokenHash = this.hashToken(rawToken.trim());
    const now = new Date();

    const record = await this.prisma.authToken.findFirst({
      where: {
        userId,
        tokenHash,
        type: AuthTokenType.PHONE_VERIFICATION,
        consumedAt: null,
        expiresAt: { gt: now },
      },
    });

    if (!record) {
      throw new BadRequestException(
        'Phone verification OTP is invalid or expired.',
      );
    }

    if (record.target) {
      const conflict = await this.prisma.user.findFirst({
        where: { phone: record.target, id: { not: userId } },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException(
          'This phone number is already associated with another account.',
        );
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.authToken.update({
        where: { id: record.id },
        data: { consumedAt: now },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          ...(record.target ? { phone: record.target } : {}),
          phoneVerifiedAt: now,
        },
      });
    });

    return { phoneVerified: true };
  }
}
