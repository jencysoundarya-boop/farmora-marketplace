import { ForbiddenException } from '@nestjs/common';
import { PaymentMethod, UserRole } from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CodPaymentProvider } from './cod-payment.provider.js';
import { PaymentsService } from './payments.service.js';

describe('PaymentsService (COD-only)', () => {
  const createService = (prismaOverrides: Record<string, unknown> = {}) => {
    const prismaMock = {
      order: { findUnique: vi.fn() },
      payment: { findMany: vi.fn(), findUniqueOrThrow: vi.fn(), update: vi.fn() },
      ...prismaOverrides,
    } as unknown as PrismaService;
    return {
      service: new PaymentsService(prismaMock, new CodPaymentProvider()),
      prismaMock,
    };
  };

  it('exposes Cash on Delivery as the only enabled payment method', () => {
    const { service } = createService();
    const methods = service.getSupportedMethods();
    expect(methods).toHaveLength(1);
    expect(methods[0].method).toBe(PaymentMethod.COD);
    expect(methods[0].enabled).toBe(true);

    expect(service.isMethodEnabled(PaymentMethod.COD)).toBe(true);
    expect(service.isMethodEnabled(PaymentMethod.UPI)).toBe(false);
    expect(service.isMethodEnabled(PaymentMethod.CARD)).toBe(false);
    expect(service.isMethodEnabled(PaymentMethod.NET_BANKING)).toBe(false);
  });

  it('prevents farmers and other customers from viewing order payment records', async () => {
    const orderFindUnique = vi.fn().mockResolvedValue({
      id: 'order-1',
      customerId: 'cust-owner',
    });
    const { service } = createService({
      order: { findUnique: orderFindUnique },
    });

    await expect(
      service.getOrderPayments('order-1', {
        userId: 'farmer-1',
        email: 'f@farmora.local',
        role: UserRole.FARMER,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    await expect(
      service.getOrderPayments('order-1', {
        userId: 'cust-other',
        email: 'other@farmora.local',
        role: UserRole.CUSTOMER,
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
