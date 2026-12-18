import { BadRequestException } from '@nestjs/common';
import {
  NotificationChannel,
  NotificationDeliveryStatus,
} from '../generated/prisma/enums.js';
import { NotificationsService } from './notifications.service.js';

describe('NotificationsService (Phase 9 Unit)', () => {
  const createHarness = () => {
    const prisma = {
      notificationEvent: {
        findUnique: vi.fn(),
        create: vi.fn(),
        findUniqueOrThrow: vi.fn(),
      },
      notificationDeliveryLog: {
        findFirst: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({ id: 'log-1' }),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({ id: 'log-1' }),
      },
      pushToken: {
        upsert: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      notificationPreference: {
        upsert: vi.fn(),
      },
      user: {
        findUnique: vi.fn(),
      },
    };

    const pushProvider = {
      providerName: 'mock',
      sendPushNotifications: vi.fn(),
    };
    const emailProvider = {
      providerName: 'mock',
      sendEmail: vi.fn(),
    };
    const smsProvider = {
      providerName: 'mock',
      sendSms: vi.fn(),
    };

    const service = new NotificationsService(
      prisma as never,
      pushProvider as never,
      emailProvider as never,
      smsProvider as never,
    );

    return { service, prisma, pushProvider, emailProvider, smsProvider };
  };

  it('rejects malformed Expo push tokens', async () => {
    const { service } = createHarness();
    await expect(
      service.registerPushToken('user-1', { token: 'invalid-token-123' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deduplicates notifications sharing identical dedupeKey', async () => {
    const { service, prisma } = createHarness();
    const existing = { id: 'notif-existing', dedupeKey: 'order-1:confirmed' };
    prisma.notificationEvent.findUnique.mockResolvedValue(existing);

    const res = await service.emit({
      recipientUserId: 'user-1',
      eventType: 'CUSTOMER_ORDER_CONFIRMED',
      dedupeKey: 'order-1:confirmed',
      title: 'Confirmed',
      message: 'Already sent',
    });

    expect(res).toBe(existing);
    expect(prisma.notificationEvent.create).not.toHaveBeenCalled();
  });

  it('deactivates DeviceNotRegistered tokens reported by Expo push provider', async () => {
    const { service, prisma, pushProvider } = createHarness();
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'cust@test.local',
      phone: '+91-9000000000',
      fullName: 'Customer',
      isActive: true,
      notificationPreference: null,
      pushTokens: [{ id: 'pt-1', token: 'ExponentPushToken[abc123]' }],
    });
    pushProvider.sendPushNotifications.mockResolvedValue({
      deliveredCount: 0,
      failedCount: 1,
      provider: 'expo',
      invalidTokens: ['ExponentPushToken[abc123]'],
      ticketIds: [],
      error: 'DeviceNotRegistered',
    });

    await service.dispatchExternalChannels({
      recipientUserId: 'user-1',
      eventType: 'CUSTOMER_ORDER_CONFIRMED',
      category: 'ORDER',
      title: 'Order Placed',
      message: 'Test push',
      channels: [NotificationChannel.PUSH],
    });

    expect(prisma.pushToken.updateMany).toHaveBeenCalledWith({
      where: { token: { in: ['ExponentPushToken[abc123]'] } },
      data: { isActive: false, invalidReason: 'DeviceNotRegistered' },
    });
    expect(prisma.notificationDeliveryLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: NotificationDeliveryStatus.FAILED,
          channel: NotificationChannel.PUSH,
        }),
      }),
    );
  });

  it('respects user disabled channel preferences and logs SKIPPED', async () => {
    const { service, prisma, emailProvider } = createHarness();
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      email: 'cust2@test.local',
      phone: null,
      fullName: 'Opted Out',
      isActive: true,
      notificationPreference: {
        pushEnabled: true,
        emailEnabled: false,
        smsEnabled: false,
        orderUpdatesEnabled: true,
        deliveryUpdatesEnabled: true,
        inventoryAlertsEnabled: true,
        marketingEnabled: false,
      },
      pushTokens: [],
    });

    await service.dispatchExternalChannels({
      recipientUserId: 'user-2',
      eventType: 'CUSTOMER_ORDER_CONFIRMED',
      category: 'ORDER',
      title: 'Order',
      message: 'Test',
      channels: [NotificationChannel.EMAIL],
    });

    expect(emailProvider.sendEmail).not.toHaveBeenCalled();
    expect(prisma.notificationDeliveryLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: NotificationDeliveryStatus.SKIPPED,
          channel: NotificationChannel.EMAIL,
        }),
      }),
    );
  });
});
