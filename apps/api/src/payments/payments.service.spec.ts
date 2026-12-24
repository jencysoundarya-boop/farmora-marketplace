import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CodPaymentProvider } from './cod-payment.provider.js';
import { PaymentsService } from './payments.service.js';
import { UpiPaymentProvider } from './upi-payment.provider.js';

describe('PaymentsService (COD + UPI QR)', () => {
  const createService = (prismaOverrides: Record<string, unknown> = {}) => {
    const prismaMock = {
      order: { findUnique: vi.fn() },
      payment: {
        findMany: vi.fn(),
        findUnique: vi.fn(),
        findUniqueOrThrow: vi.fn(),
        findFirst: vi.fn(),
        update: vi.fn(),
        updateMany: vi.fn(),
        create: vi.fn(),
      },
      paymentWebhookEvent: {
        findUnique: vi.fn(),
        create: vi.fn(),
      },
      paymentStatusHistory: { create: vi.fn() },
      $transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) =>
        fn(prismaMock),
      ),
      ...prismaOverrides,
    } as unknown as PrismaService;
    const upiProvider = new UpiPaymentProvider();
    return {
      service: new PaymentsService(
        prismaMock,
        new CodPaymentProvider(),
        upiProvider,
      ),
      upiProvider,
      prismaMock,
    };
  };

  it('exposes Cash on Delivery and UPI QR as enabled payment methods while blocking CARD/NET_BANKING', () => {
    const { service } = createService();
    const methods = service.getSupportedMethods();
    expect(methods.map((m) => m.method)).toEqual([
      PaymentMethod.COD,
      PaymentMethod.UPI,
    ]);
    expect(service.isMethodEnabled(PaymentMethod.COD)).toBe(true);
    expect(service.isMethodEnabled(PaymentMethod.UPI)).toBe(true);
    expect(service.isMethodEnabled(PaymentMethod.CARD)).toBe(false);
    expect(service.isMethodEnabled(PaymentMethod.NET_BANKING)).toBe(false);
  });

  it('generates a standards-compliant dynamic UPI URI with exact locked amount and unique ref', () => {
    const upi = new UpiPaymentProvider();
    const req1 = upi.buildDynamicUpiRequest({
      orderNumber: 'FRM-ABC-1234',
      amountInr: '245.50',
      attemptNumber: 1,
    });
    const req2 = upi.buildDynamicUpiRequest({
      orderNumber: 'FRM-ABC-1234',
      amountInr: '245.50',
      attemptNumber: 1,
    });
    expect(req1.upiUri).toContain('upi://pay?');
    expect(req1.upiUri).toContain('am=245.50');
    expect(req1.upiUri).toContain('cu=INR');
    expect(req1.transactionRef).not.toBe(req2.transactionRef);
    expect(req1.expiresAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('prevents duplicate UPI payment initiation when an order is already PAID', async () => {
    const { service } = createService({
      order: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'order-paid',
          orderNumber: 'FRM-PAID-1',
          customerId: 'cust-1',
          status: OrderStatus.CONFIRMED,
          totalInr: new Prisma.Decimal('150.00'),
          payments: [
            {
              id: 'pay-1',
              method: PaymentMethod.UPI,
              status: PaymentStatus.PAID,
              attemptNumber: 1,
            },
          ],
        }),
      },
    });

    await expect(
      service.initiateUpiPayment('order-paid', {
        userId: 'cust-1',
        email: 'c@farmora.local',
        role: UserRole.CUSTOMER,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects unsigned or tampered UPI webhooks', async () => {
    const { service } = createService();
    const body = JSON.stringify({
      eventId: 'evt-bad-sig',
      eventType: 'PAYMENT_SUCCEEDED',
      transactionRef: 'FRM123',
      amountInr: 100,
    });

    await expect(
      service.handleUpiWebhook(body, 'deadbeef', JSON.parse(body)),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects UPI webhooks when amount does not match order total', async () => {
    const { service, upiProvider } = createService({
      paymentWebhookEvent: {
        findUnique: vi.fn().mockResolvedValue(null),
        create: vi.fn().mockResolvedValue({}),
      },
      payment: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'pay-1',
          transactionRef: 'FRM123',
          status: PaymentStatus.PENDING,
          amountInr: new Prisma.Decimal('250.00'),
          order: {
            id: 'order-1',
            orderNumber: 'FRM-1',
            customerId: 'cust-1',
            status: OrderStatus.PENDING,
            totalInr: new Prisma.Decimal('250.00'),
            farmerOrders: [],
          },
        }),
      },
    });

    const dto = {
      eventId: 'evt-mismatch',
      eventType: 'PAYMENT_SUCCEEDED' as const,
      transactionRef: 'FRM123',
      amountInr: 199.0,
    };
    const raw = JSON.stringify(dto);
    const sig = upiProvider.computeWebhookSignature(raw)!;

    await expect(
      service.handleUpiWebhook(raw, sig, dto),
    ).rejects.toBeInstanceOf(BadRequestException);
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
