import {
  computeOptionPricePaise,
  formatSmartQuantity,
  getDefaultQuantityPresets,
} from '@farmora/shared';
import { Prisma } from '../generated/prisma/client.js';
import {
  CouponDiscountType,
  ProduceCategory,
} from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CouponsService, type PricedLineItem } from './coupons.service.js';

describe('Flexible Quantity Pricing & CouponsService', () => {
  const makeItems = (override?: Partial<PricedLineItem>[]): PricedLineItem[] =>
    (override ?? [
      {
        produceItemId: 'prod-tomato',
        category: ProduceCategory.VEGETABLES,
        quantity: 2,
        baseUnitPricePaise: 4000,
        effectiveUnitPricePaise: 4000,
        lineMrpPaise: 8000,
        lineEffectivePaise: 8000,
        productDiscountPaise: 0,
      },
      {
        produceItemId: 'prod-mango',
        category: ProduceCategory.FRUITS,
        quantity: 2,
        baseUnitPricePaise: 21000,
        effectiveUnitPricePaise: 20000,
        lineMrpPaise: 42000,
        lineEffectivePaise: 40000,
        productDiscountPaise: 2000,
      },
    ]) as PricedLineItem[];

  const createService = (prismaOverrides: Record<string, unknown> = {}) => {
    const prismaMock = {
      coupon: { findUnique: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() },
      order: { count: vi.fn().mockResolvedValue(0) },
      couponRedemption: { count: vi.fn().mockResolvedValue(0) },
      ...prismaOverrides,
    } as unknown as PrismaService;
    return new CouponsService(prismaMock);
  };

  it('computes exact integer-paise dynamic prices for Tomato ₹40/kg across flexible weights', () => {
    const cases: Array<[number, number]> = [
      [0.25, 1000], // 250 g = ₹10
      [0.5, 2000],  // 500 g = ₹20
      [0.75, 3000], // 750 g = ₹30
      [1, 4000],    // 1 kg = ₹40
      [1.5, 6000],  // 1.5 kg = ₹60
      [2, 8000],    // 2 kg = ₹80
      [3, 12000],   // 3 kg = ₹120
      [5, 20000],   // 5 kg = ₹200
    ];
    for (const [qty, expectedPaise] of cases) {
      const res = computeOptionPricePaise({
        basePriceInr: 40,
        quantityInBaseUnits: qty,
      });
      expect(res.effectivePaise).toBe(expectedPaise);
    }
    expect(getDefaultQuantityPresets('KG')).toHaveLength(8);
    expect(formatSmartQuantity(0.25, 'KG')).toBe('250 g');
    expect(formatSmartQuantity(0.5, 'LITER')).toBe('500 ml');
  });

  it('applies percentage coupon with maxDiscountAmount cap accurately', async () => {
    const service = createService({
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'c1',
          code: 'FRESH20',
          title: '20% Off',
          discountType: CouponDiscountType.PERCENTAGE,
          discountValue: new Prisma.Decimal('20.00'),
          maxDiscountAmountInr: new Prisma.Decimal('80.00'),
          minOrderAmountInr: new Prisma.Decimal('200.00'),
          startDate: new Date(Date.now() - 3600_000),
          expiryDate: new Date(Date.now() + 86400_000),
          usageLimit: 100,
          perCustomerLimit: 1,
          usedCount: 5,
          firstOrderOnly: false,
          isActive: true,
          campaignTag: 'FRESH',
          applicableProducts: [],
          applicableCategories: [],
        }),
      },
    });

    const res = await service.evaluateCoupon({
      code: 'fresh20',
      customerId: 'cust-1',
      items: makeItems(),
      deliveryFeePaise: 3000,
    });
    expect(res.eligible).toBe(true);
    expect(res.productSubtotalPaise).toBe(50000);   // ₹500
    expect(res.productDiscountPaise).toBe(2000);    // -₹20
    expect(res.couponDiscountPaise).toBe(8000);     // capped -₹80 (20% of ₹480 = ₹96)
    expect(res.finalTotalPaise).toBe(43000);        // ₹500 - ₹20 - ₹80 + ₹30 = ₹430
  });

  it('supports FREE_DELIVERY coupon and waives delivery charge', async () => {
    const service = createService({
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'c-free',
          code: 'FREEDEL',
          title: 'Free Delivery',
          discountType: CouponDiscountType.FREE_DELIVERY,
          discountValue: new Prisma.Decimal('0.00'),
          maxDiscountAmountInr: null,
          minOrderAmountInr: new Prisma.Decimal('0.00'),
          startDate: new Date(Date.now() - 3600_000),
          expiryDate: new Date(Date.now() + 86400_000),
          usageLimit: null,
          perCustomerLimit: 2,
          usedCount: 0,
          firstOrderOnly: false,
          isActive: true,
          campaignTag: null,
          applicableProducts: [],
          applicableCategories: [],
        }),
      },
    });

    const res = await service.evaluateCoupon({
      code: 'FREEDEL',
      customerId: 'cust-1',
      items: makeItems(),
      deliveryFeePaise: 3500,
    });
    expect(res.eligible).toBe(true);
    expect(res.freeDeliveryApplied).toBe(true);
    expect(res.deliveryFeePaise).toBe(0);
    expect(res.finalTotalPaise).toBe(48000);
  });

  it('rejects expired, min-order-not-met, first-order-only, and usage-limit-reached coupons', async () => {
    const base = {
      id: 'c2',
      code: 'TEST',
      title: 'Test',
      discountType: CouponDiscountType.FIXED,
      discountValue: new Prisma.Decimal('50.00'),
      maxDiscountAmountInr: null,
      minOrderAmountInr: new Prisma.Decimal('1000.00'),
      startDate: new Date(Date.now() - 86400_000),
      expiryDate: new Date(Date.now() - 1000),
      usageLimit: 10,
      perCustomerLimit: 1,
      usedCount: 10,
      firstOrderOnly: true,
      isActive: true,
      campaignTag: null,
      applicableProducts: [],
      applicableCategories: [],
    };

    const expiredSvc = createService({
      coupon: { findUnique: vi.fn().mockResolvedValue(base) },
    });
    expect(
      (await expiredSvc.evaluateCoupon({ code: 'TEST', customerId: 'c1', items: makeItems() })).reasonCode,
    ).toBe('EXPIRED');

    const limitSvc = createService({
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          ...base,
          expiryDate: new Date(Date.now() + 86400_000),
        }),
      },
    });
    expect(
      (await limitSvc.evaluateCoupon({ code: 'TEST', customerId: 'c1', items: makeItems() })).reasonCode,
    ).toBe('USAGE_LIMIT_REACHED');

    const firstOrderSvc = createService({
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          ...base,
          expiryDate: new Date(Date.now() + 86400_000),
          usedCount: 0,
        }),
      },
      order: { count: vi.fn().mockResolvedValue(2) },
    });
    expect(
      (await firstOrderSvc.evaluateCoupon({ code: 'TEST', customerId: 'c1', items: makeItems() })).reasonCode,
    ).toBe('FIRST_ORDER_ONLY');

    const minOrderSvc = createService({
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          ...base,
          expiryDate: new Date(Date.now() + 86400_000),
          usedCount: 0,
          firstOrderOnly: false,
        }),
      },
    });
    expect(
      (await minOrderSvc.evaluateCoupon({ code: 'TEST', customerId: 'c1', items: makeItems() })).reasonCode,
    ).toBe('MIN_ORDER_NOT_MET');
  });

  it('enforces category and product-specific coupon eligibility', async () => {
    const svc = createService({
      coupon: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'c-veg',
          code: 'VEG10',
          title: '10% Off Veggies',
          discountType: CouponDiscountType.PERCENTAGE,
          discountValue: new Prisma.Decimal('10.00'),
          maxDiscountAmountInr: null,
          minOrderAmountInr: new Prisma.Decimal('0.00'),
          startDate: new Date(Date.now() - 3600_000),
          expiryDate: new Date(Date.now() + 86400_000),
          usageLimit: null,
          perCustomerLimit: 5,
          usedCount: 0,
          firstOrderOnly: false,
          isActive: true,
          campaignTag: null,
          applicableProducts: [],
          applicableCategories: [{ category: ProduceCategory.VEGETABLES }],
        }),
      },
    });

    const vegRes = await svc.evaluateCoupon({
      code: 'VEG10',
      customerId: 'c1',
      items: makeItems(), // Tomato ₹80 (VEGETABLES) + Mango ₹400 (FRUITS)
    });
    expect(vegRes.eligible).toBe(true);
    expect(vegRes.couponDiscountPaise).toBe(800); // 10% of ₹80 ONLY, not Mango!

    const fruitOnlyRes = await svc.evaluateCoupon({
      code: 'VEG10',
      customerId: 'c1',
      items: [makeItems()[1]], // Only FRUITS
    });
    expect(fruitOnlyRes.eligible).toBe(false);
    expect(fruitOnlyRes.reasonCode).toBe('NOT_APPLICABLE_ITEMS');
  });
});
