import { BadRequestException, ForbiddenException } from '@nestjs/common';
import {
  DeliveryStatus,
  PaymentMethod,
  PickupStopStatus,
  UserRole,
} from '../generated/prisma/enums.js';
import type { NotificationsService } from '../notifications/notifications.service.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { DeliveriesService } from './deliveries.service.js';

describe('DeliveriesService (Ownership, Multi-Farm Pickup & COD Guards)', () => {
  const createService = (prismaOverrides: Record<string, unknown> = {}) => {
    const prismaMock = {
      deliveryPartnerProfile: { findUnique: vi.fn(), update: vi.fn() },
      deliveryAssignment: { findUnique: vi.fn(), update: vi.fn() },
      notificationEvent: { create: vi.fn() },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(prismaMock),
      ),
      ...prismaOverrides,
    } as unknown as PrismaService;
    const notificationsMock = {
      emit: vi.fn(),
    } as unknown as NotificationsService;

    return {
      service: new DeliveriesService(prismaMock, notificationsMock),
      prismaMock,
    };
  };

  it('blocks a delivery partner from accessing another partner assignment', async () => {
    const { service } = createService({
      deliveryAssignment: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'del-1',
          deliveryPartner: { id: 'dp-a', userId: 'user-dp-a' },
          pickupStops: [],
          order: { payments: [] },
        }),
      },
    });

    await expect(
      service.getDeliveryDetail('del-1', {
        userId: 'user-dp-b',
        email: 'b@farmora.local',
        role: UserRole.DELIVERY_PARTNER,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks unverified partner from claiming orders', async () => {
    const { service } = createService({
      deliveryPartnerProfile: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'dp-1',
          userId: 'user-dp-1',
          isVerified: false,
          isAvailable: true,
          user: { id: 'user-dp-1', fullName: 'Partner' },
        }),
      },
    });

    await expect(
      service.claimOrder('order-1', {
        userId: 'user-dp-1',
        email: 'dp@farmora.local',
        role: UserRole.DELIVERY_PARTNER,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('prevents starting customer delivery while farm pickup stops remain incomplete', async () => {
    const { service } = createService({
      deliveryAssignment: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'del-1',
          status: DeliveryStatus.PICKUP_IN_PROGRESS,
          deliveryPartner: { id: 'dp-a', userId: 'user-dp-a' },
          pickupStops: [
            { id: 'stop-1', status: PickupStopStatus.PICKED_UP },
            { id: 'stop-2', status: PickupStopStatus.PENDING },
          ],
          order: { id: 'ord-1', payments: [] },
        }),
      },
    });

    await expect(
      service.completePickupAndStartDelivery('del-1', {
        userId: 'user-dp-a',
        email: 'a@farmora.local',
        role: UserRole.DELIVERY_PARTNER,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents delivery partner from altering COD collection price on completion', async () => {
    const { service } = createService({
      deliveryAssignment: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'del-1',
          orderId: 'ord-1',
          status: DeliveryStatus.OUT_FOR_DELIVERY,
          deliveryOtpHash: null,
          deliveryPartner: { id: 'dp-a', userId: 'user-dp-a' },
          pickupStops: [],
          order: {
            id: 'ord-1',
            totalInr: '145.00',
            payments: [{ id: 'pay-1', method: PaymentMethod.COD }],
          },
        }),
      },
    });

    await expect(
      service.completeDelivery(
        'del-1',
        { otp: '123456', codCollectedAmountInr: 100 },
        {
          userId: 'user-dp-a',
          email: 'a@farmora.local',
          role: UserRole.DELIVERY_PARTNER,
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
