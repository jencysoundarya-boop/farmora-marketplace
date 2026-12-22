import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import {
  Prisma,
  type NotificationDeliveryLog,
} from '../generated/prisma/client.js';
import {
  NotificationChannel,
  NotificationDeliveryStatus,
  UserRole,
} from '../generated/prisma/enums.js';
import { EmailProvider } from '../integrations/email.provider.js';
import {
  ExpoPushProvider,
  isValidExpoPushToken,
} from '../integrations/push.provider.js';
import { SmsProvider } from '../integrations/sms.provider.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  RegisterPushTokenDto,
  UpdateNotificationPreferencesDto,
} from './dto/notifications.dto.js';

export type NotificationCategory =
  | 'ORDER'
  | 'DELIVERY'
  | 'INVENTORY'
  | 'ACCOUNT'
  | 'MARKETING';

export interface EmitNotificationInput {
  recipientUserId: string;
  eventType: string;
  category?: NotificationCategory;
  dedupeKey?: string;
  title: string;
  message: string;
  referenceType?: string;
  referenceId?: string;
  metadata?: Prisma.InputJsonValue;
  channels?: NotificationChannel[];
  smsMessage?: string;
  containsSensitiveOtp?: boolean;
}

@Injectable()
export class NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationsService.name);
  private retryTimer: NodeJS.Timeout | null = null;

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly pushProvider?: ExpoPushProvider,
    @Optional() private readonly emailProvider?: EmailProvider,
    @Optional() private readonly smsProvider?: SmsProvider,
  ) {}

  onModuleInit(): void {
    if (process.env.NODE_ENV === 'test') {
      return;
    }
    this.retryTimer = setInterval(() => {
      void this.retryFailedDeliveries(25).catch((err: unknown) => {
        this.logger.warn(
          `Retry worker tick failed: ${err instanceof Error ? err.message : 'unknown error'}`,
        );
      });
    }, 60_000);
    this.retryTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.retryTimer) {
      clearInterval(this.retryTimer);
      this.retryTimer = null;
    }
  }

  private resolveCategory(eventType: string, explicit?: NotificationCategory): NotificationCategory {
    if (explicit) return explicit;
    if (eventType.includes('INVENTORY') || eventType.includes('STOCK')) {
      return 'INVENTORY';
    }
    if (eventType.includes('DELIVERY') || eventType.includes('PICKUP')) {
      return 'DELIVERY';
    }
    if (eventType.includes('ORDER') || eventType.includes('COD')) {
      return 'ORDER';
    }
    return 'ACCOUNT';
  }

  private isCategoryAllowed(
    category: NotificationCategory,
    prefs: {
      orderUpdatesEnabled: boolean;
      deliveryUpdatesEnabled: boolean;
      inventoryAlertsEnabled: boolean;
      marketingEnabled: boolean;
    },
  ): boolean {
    switch (category) {
      case 'ORDER':
        return prefs.orderUpdatesEnabled;
      case 'DELIVERY':
        return prefs.deliveryUpdatesEnabled;
      case 'INVENTORY':
        return prefs.inventoryAlertsEnabled;
      case 'MARKETING':
        return prefs.marketingEnabled;
      case 'ACCOUNT':
      default:
        return true;
    }
  }

  async emit(
    input: EmitNotificationInput,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    const category = this.resolveCategory(input.eventType, input.category);

    if (input.dedupeKey) {
      const existing = await client.notificationEvent.findUnique({
        where: { dedupeKey: input.dedupeKey },
      });
      if (existing) {
        return existing;
      }
    }

    let created;
    try {
      created = await client.notificationEvent.create({
        data: {
          recipientUserId: input.recipientUserId,
          eventType: input.eventType,
          category,
          ...(input.dedupeKey ? { dedupeKey: input.dedupeKey } : {}),
          title: input.title,
          message: input.message,
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
        },
      });
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002' &&
        input.dedupeKey
      ) {
        return client.notificationEvent.findUniqueOrThrow({
          where: { dedupeKey: input.dedupeKey },
        });
      }
      throw err;
    }

    if (!tx && input.channels && input.channels.length > 0) {
      await this.dispatchExternalChannels({
        eventId: created.id,
        recipientUserId: input.recipientUserId,
        eventType: input.eventType,
        category,
        title: input.title,
        message: input.message,
        smsMessage: input.smsMessage,
        dedupeKey: input.dedupeKey,
        channels: input.channels,
        containsSensitiveOtp: input.containsSensitiveOtp,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
      });
    }

    return created;
  }

  async emitAndDispatch(input: EmitNotificationInput) {
    const channels = input.channels ?? [NotificationChannel.PUSH];
    const created = await this.emit({ ...input, channels: undefined });
    const category = this.resolveCategory(input.eventType, input.category);
    await this.dispatchExternalChannels({
      eventId: created.id,
      recipientUserId: input.recipientUserId,
      eventType: input.eventType,
      category,
      title: input.title,
      message: input.message,
      smsMessage: input.smsMessage,
      dedupeKey: input.dedupeKey,
      channels,
      containsSensitiveOtp: input.containsSensitiveOtp,
      referenceType: input.referenceType,
      referenceId: input.referenceId,
    });
    return created;
  }

  async dispatchExternalChannels(params: {
    eventId?: string;
    recipientUserId: string;
    eventType: string;
    category: NotificationCategory;
    title: string;
    message: string;
    smsMessage?: string;
    dedupeKey?: string;
    channels: NotificationChannel[];
    containsSensitiveOtp?: boolean;
    referenceType?: string;
    referenceId?: string;
  }) {
    const user = await this.prisma.user.findUnique({
      where: { id: params.recipientUserId },
      select: {
        id: true,
        email: true,
        phone: true,
        fullName: true,
        isActive: true,
        notificationPreference: true,
        pushTokens: {
          where: { isActive: true },
          select: { id: true, token: true },
        },
      },
    });
    if (!user || !user.isActive) return;

    const prefs = user.notificationPreference ?? {
      pushEnabled: true,
      emailEnabled: true,
      smsEnabled: true,
      orderUpdatesEnabled: true,
      deliveryUpdatesEnabled: true,
      inventoryAlertsEnabled: true,
      marketingEnabled: false,
    };

    const categoryAllowed = this.isCategoryAllowed(params.category, prefs);

    for (const channel of params.channels) {
      if (channel === NotificationChannel.IN_APP) continue;

      if (params.dedupeKey) {
        const alreadyLogged = await this.prisma.notificationDeliveryLog.findFirst({
          where: {
            dedupeKey: `${params.dedupeKey}:${channel}`,
            recipientUserId: user.id,
          },
          select: { id: true },
        });
        if (alreadyLogged) continue;
      }

      const channelEnabled =
        categoryAllowed &&
        ((channel === NotificationChannel.PUSH && prefs.pushEnabled) ||
          (channel === NotificationChannel.EMAIL && prefs.emailEnabled) ||
          (channel === NotificationChannel.SMS && prefs.smsEnabled));

      if (!channelEnabled) {
        await this.prisma.notificationDeliveryLog.create({
          data: {
            notificationEventId: params.eventId,
            recipientUserId: user.id,
            channel,
            provider: 'preference_filter',
            status: NotificationDeliveryStatus.SKIPPED,
            attemptCount: 0,
            ...(params.dedupeKey
              ? { dedupeKey: `${params.dedupeKey}:${channel}` }
              : {}),
            lastError: 'Suppressed by user notification preference',
          },
        });
        continue;
      }

      const safePayload = params.containsSensitiveOtp
        ? { title: params.title, template: params.eventType, otpRedacted: true }
        : {
            title: params.title,
            body: params.message,
            eventType: params.eventType,
            ...(params.referenceId ? { referenceId: params.referenceId } : {}),
            ...(params.referenceType
              ? { referenceType: params.referenceType }
              : {}),
          };

      if (channel === NotificationChannel.PUSH) {
        const tokens = user.pushTokens.map((t) => t.token);
        if (tokens.length === 0) {
          await this.prisma.notificationDeliveryLog.create({
            data: {
              notificationEventId: params.eventId,
              recipientUserId: user.id,
              channel,
              provider: this.pushProvider?.providerName ?? 'mock',
              status: NotificationDeliveryStatus.SKIPPED,
              attemptCount: 0,
              ...(params.dedupeKey
                ? { dedupeKey: `${params.dedupeKey}:${channel}` }
                : {}),
              lastError: 'No active Expo push tokens registered for user',
            },
          });
          continue;
        }

        const res = this.pushProvider
          ? await this.pushProvider.sendPushNotifications({
              tokens,
              title: params.title,
              body: params.message,
              data: {
                eventType: params.eventType,
                ...(params.referenceId
                  ? { referenceId: params.referenceId }
                  : {}),
                ...(params.referenceType
                  ? { referenceType: params.referenceType }
                  : {}),
              },
            })
          : {
              deliveredCount: tokens.length,
              failedCount: 0,
              provider: 'mock',
              invalidTokens: [] as string[],
              ticketIds: [] as string[],
              error: undefined,
            };

        if (res.invalidTokens.length > 0) {
          await this.prisma.pushToken.updateMany({
            where: { token: { in: res.invalidTokens } },
            data: { isActive: false, invalidReason: 'DeviceNotRegistered' },
          });
        }

        const succeeded = res.deliveredCount > 0;
        await this.prisma.notificationDeliveryLog.create({
          data: {
            notificationEventId: params.eventId,
            recipientUserId: user.id,
            channel,
            provider: res.provider,
            status: succeeded
              ? NotificationDeliveryStatus.SENT
              : NotificationDeliveryStatus.FAILED,
            attemptCount: 1,
            nextRetryAt: succeeded ? null : new Date(Date.now() + 30_000),
            lastError: res.error ?? null,
            externalMessageId: res.ticketIds[0] ?? null,
            ...(params.dedupeKey
              ? { dedupeKey: `${params.dedupeKey}:${channel}` }
              : {}),
            payload: safePayload,
            sentAt: succeeded ? new Date() : null,
          },
        });
      } else if (channel === NotificationChannel.EMAIL) {
        const res = this.emailProvider
          ? await this.emailProvider.sendEmail({
              to: user.email,
              subject: params.title,
              template: params.eventType.toLowerCase(),
              text: params.message,
              html: `<p>Hello ${user.fullName},</p><p>${params.message}</p>`,
            })
          : { delivered: true, provider: 'mock', externalMessageId: undefined, error: undefined };

        await this.prisma.notificationDeliveryLog.create({
          data: {
            notificationEventId: params.eventId,
            recipientUserId: user.id,
            channel,
            provider: res.provider,
            status: res.delivered
              ? NotificationDeliveryStatus.SENT
              : NotificationDeliveryStatus.FAILED,
            attemptCount: 1,
            nextRetryAt: res.delivered ? null : new Date(Date.now() + 30_000),
            lastError: res.error ?? null,
            externalMessageId: res.externalMessageId ?? null,
            ...(params.dedupeKey
              ? { dedupeKey: `${params.dedupeKey}:${channel}` }
              : {}),
            payload: safePayload,
            sentAt: res.delivered ? new Date() : null,
          },
        });
      } else if (channel === NotificationChannel.SMS) {
        if (!user.phone) {
          await this.prisma.notificationDeliveryLog.create({
            data: {
              notificationEventId: params.eventId,
              recipientUserId: user.id,
              channel,
              provider: this.smsProvider?.providerName ?? 'mock',
              status: NotificationDeliveryStatus.SKIPPED,
              attemptCount: 0,
              ...(params.dedupeKey
                ? { dedupeKey: `${params.dedupeKey}:${channel}` }
                : {}),
              lastError: 'User has no phone number on profile',
            },
          });
          continue;
        }

        const smsBody = params.smsMessage ?? `${params.title}: ${params.message}`;
        const res = this.smsProvider
          ? await this.smsProvider.sendSms({
              toPhone: user.phone,
              template: params.eventType.toLowerCase(),
              body: smsBody,
              containsSensitiveOtp: params.containsSensitiveOtp,
            })
          : { delivered: true, provider: 'mock', externalMessageId: undefined, error: undefined };

        await this.prisma.notificationDeliveryLog.create({
          data: {
            notificationEventId: params.eventId,
            recipientUserId: user.id,
            channel,
            provider: res.provider,
            status: res.delivered
              ? NotificationDeliveryStatus.SENT
              : NotificationDeliveryStatus.FAILED,
            attemptCount: 1,
            nextRetryAt: res.delivered ? null : new Date(Date.now() + 30_000),
            lastError: res.error ?? null,
            externalMessageId: res.externalMessageId ?? null,
            ...(params.dedupeKey
              ? { dedupeKey: `${params.dedupeKey}:${channel}` }
              : {}),
            payload: safePayload,
            sentAt: res.delivered ? new Date() : null,
          },
        });
      }
    }
  }

  async retryFailedDeliveries(limit = 25): Promise<{
    retried: number;
    succeeded: number;
    failed: number;
  }> {
    const now = new Date();
    const candidates = await this.prisma.notificationDeliveryLog.findMany({
      where: {
        status: NotificationDeliveryStatus.FAILED,
        nextRetryAt: { lte: now },
      },
      take: limit,
      orderBy: { nextRetryAt: 'asc' },
    });

    const eligible = candidates.filter((c) => c.attemptCount < c.maxAttempts);
    let succeeded = 0;
    let failed = 0;

    for (const log of eligible) {
      const outcome = await this.retrySingleLog(log);
      if (outcome) succeeded += 1;
      else failed += 1;
    }

    return { retried: eligible.length, succeeded, failed };
  }

  private async retrySingleLog(log: NotificationDeliveryLog): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { id: log.recipientUserId },
      select: {
        email: true,
        phone: true,
        fullName: true,
        pushTokens: { where: { isActive: true }, select: { token: true } },
      },
    });
    const nextAttempt = log.attemptCount + 1;
    const payload = (log.payload ?? {}) as Record<string, unknown>;
    const title =
      typeof payload.title === 'string' ? payload.title : 'FARMORA Update';
    const body =
      typeof payload.body === 'string'
        ? payload.body
        : 'You have an update from FARMORA.';

    let ok = false;
    let error: string | undefined;
    let extId: string | undefined;

    if (log.channel === NotificationChannel.EMAIL && user && this.emailProvider) {
      const res = await this.emailProvider.sendEmail({
        to: user.email,
        subject: title,
        template: 'retry',
        text: body,
        html: `<p>${body}</p>`,
      });
      ok = res.delivered;
      error = res.error;
      extId = res.externalMessageId;
    } else if (
      log.channel === NotificationChannel.SMS &&
      user?.phone &&
      this.smsProvider
    ) {
      const res = await this.smsProvider.sendSms({
        toPhone: user.phone,
        template: 'retry',
        body: `${title}: ${body}`,
      });
      ok = res.delivered;
      error = res.error;
      extId = res.externalMessageId;
    } else if (log.channel === NotificationChannel.PUSH && user && this.pushProvider) {
      const res = await this.pushProvider.sendPushNotifications({
        tokens: user.pushTokens.map((t) => t.token),
        title,
        body,
      });
      ok = res.deliveredCount > 0;
      error = res.error;
      extId = res.ticketIds[0];
    }

    const backoffMs = 30_000 * Math.pow(2, nextAttempt - 1);
    await this.prisma.notificationDeliveryLog.update({
      where: { id: log.id },
      data: {
        attemptCount: nextAttempt,
        status: ok
          ? NotificationDeliveryStatus.SENT
          : NotificationDeliveryStatus.FAILED,
        lastError: error ?? null,
        externalMessageId: extId ?? log.externalMessageId,
        sentAt: ok ? new Date() : null,
        nextRetryAt:
          !ok && nextAttempt < log.maxAttempts
            ? new Date(Date.now() + backoffMs)
            : null,
      },
    });
    return ok;
  }

  async emitToAdmins(
    input: Omit<EmitNotificationInput, 'recipientUserId'>,
    tx?: Prisma.TransactionClient,
  ) {
    const client = tx ?? this.prisma;
    const admins = await client.user.findMany({
      where: { role: UserRole.ADMIN, isActive: true },
      select: { id: true },
    });
    if (admins.length === 0) {
      return { count: 0 };
    }
    const category = this.resolveCategory(input.eventType, input.category);

    return client.notificationEvent.createMany({
      skipDuplicates: true,
      data: admins.map((admin) => ({
        recipientUserId: admin.id,
        eventType: input.eventType,
        category,
        ...(input.dedupeKey
          ? { dedupeKey: `${input.dedupeKey}:admin:${admin.id}` }
          : {}),
        title: input.title,
        message: input.message,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        ...(input.metadata !== undefined ? { metadata: input.metadata } : {}),
      })),
    });
  }

  async registerPushToken(userId: string, dto: RegisterPushTokenDto) {
    const token = dto.token.trim();
    if (!isValidExpoPushToken(token)) {
      throw new BadRequestException(
        'Invalid Expo push token format. Expected ExponentPushToken[...] or ExpoPushToken[...].',
      );
    }

    return this.prisma.pushToken.upsert({
      where: { token },
      update: {
        userId,
        platform: dto.platform ?? 'android',
        deviceName: dto.deviceName?.trim(),
        appVersion: dto.appVersion?.trim(),
        isActive: true,
        invalidReason: null,
        lastUsedAt: new Date(),
      },
      create: {
        userId,
        token,
        platform: dto.platform ?? 'android',
        deviceName: dto.deviceName?.trim(),
        appVersion: dto.appVersion?.trim(),
        isActive: true,
      },
    });
  }

  async listPushTokens(userId: string) {
    return this.prisma.pushToken.findMany({
      where: { userId, isActive: true },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async deactivatePushToken(userId: string, token: string) {
    const result = await this.prisma.pushToken.updateMany({
      where: { userId, token: token.trim() },
      data: { isActive: false, invalidReason: 'User removed device' },
    });
    return { deactivatedCount: result.count };
  }

  async getPreferences(userId: string) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      update: {},
      create: { userId },
    });
  }

  async updatePreferences(
    userId: string,
    dto: UpdateNotificationPreferencesDto,
  ) {
    return this.prisma.notificationPreference.upsert({
      where: { userId },
      update: {
        ...(dto.pushEnabled !== undefined
          ? { pushEnabled: dto.pushEnabled }
          : {}),
        ...(dto.emailEnabled !== undefined
          ? { emailEnabled: dto.emailEnabled }
          : {}),
        ...(dto.smsEnabled !== undefined ? { smsEnabled: dto.smsEnabled } : {}),
        ...(dto.orderUpdatesEnabled !== undefined
          ? { orderUpdatesEnabled: dto.orderUpdatesEnabled }
          : {}),
        ...(dto.deliveryUpdatesEnabled !== undefined
          ? { deliveryUpdatesEnabled: dto.deliveryUpdatesEnabled }
          : {}),
        ...(dto.inventoryAlertsEnabled !== undefined
          ? { inventoryAlertsEnabled: dto.inventoryAlertsEnabled }
          : {}),
        ...(dto.marketingEnabled !== undefined
          ? { marketingEnabled: dto.marketingEnabled }
          : {}),
      },
      create: {
        userId,
        ...(dto.pushEnabled !== undefined
          ? { pushEnabled: dto.pushEnabled }
          : {}),
        ...(dto.emailEnabled !== undefined
          ? { emailEnabled: dto.emailEnabled }
          : {}),
        ...(dto.smsEnabled !== undefined ? { smsEnabled: dto.smsEnabled } : {}),
        ...(dto.orderUpdatesEnabled !== undefined
          ? { orderUpdatesEnabled: dto.orderUpdatesEnabled }
          : {}),
        ...(dto.deliveryUpdatesEnabled !== undefined
          ? { deliveryUpdatesEnabled: dto.deliveryUpdatesEnabled }
          : {}),
        ...(dto.inventoryAlertsEnabled !== undefined
          ? { inventoryAlertsEnabled: dto.inventoryAlertsEnabled }
          : {}),
        ...(dto.marketingEnabled !== undefined
          ? { marketingEnabled: dto.marketingEnabled }
          : {}),
      },
    });
  }

  async listForUser(
    userId: string,
    unreadOnly = false,
    page = 1,
    limit = 25,
  ) {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(Math.max(1, limit), 100);
    const skip = (safePage - 1) * safeLimit;
    const where: Prisma.NotificationEventWhereInput = {
      recipientUserId: userId,
      ...(unreadOnly ? { readAt: null } : {}),
    };

    const [items, total, unreadCount] = await Promise.all([
      this.prisma.notificationEvent.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip,
        take: safeLimit,
        include: {
          deliveries: {
            select: {
              id: true,
              channel: true,
              provider: true,
              status: true,
              attemptCount: true,
              sentAt: true,
            },
          },
        },
      }),
      this.prisma.notificationEvent.count({ where }),
      this.prisma.notificationEvent.count({
        where: { recipientUserId: userId, readAt: null },
      }),
    ]);

    return {
      items,
      unreadCount,
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    };
  }

  async markRead(id: string, userId: string) {
    const existing = await this.prisma.notificationEvent.findUnique({
      where: { id },
    });
    if (!existing) {
      throw new NotFoundException(`Notification ${id} not found.`);
    }
    if (existing.recipientUserId !== userId) {
      throw new ForbiddenException(
        'Cannot modify notifications belonging to another user.',
      );
    }

    return this.prisma.notificationEvent.update({
      where: { id },
      data: { readAt: existing.readAt ?? new Date() },
    });
  }

  async markAllRead(userId: string) {
    const result = await this.prisma.notificationEvent.updateMany({
      where: { recipientUserId: userId, readAt: null },
      data: { readAt: new Date() },
    });
    return { updatedCount: result.count };
  }

  async getDeliveryLogsForAdmin(limit = 50) {
    const [logs, stats] = await Promise.all([
      this.prisma.notificationDeliveryLog.findMany({
        take: Math.min(Math.max(limit, 1), 200),
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notificationDeliveryLog.groupBy({
        by: ['channel', 'status'],
        _count: { _all: true },
      }),
    ]);
    return { logs, stats };
  }
}
