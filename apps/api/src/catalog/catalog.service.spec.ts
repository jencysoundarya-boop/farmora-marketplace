import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '../generated/prisma/enums.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import { CatalogService } from './catalog.service.js';

describe('CatalogService (Farmer Inventory & Ownership)', () => {
  const createService = (prismaOverrides: Record<string, unknown> = {}) => {
    const prismaMock = {
      produceItem: {
        findFirst: vi.fn(),
        updateMany: vi.fn(),
        update: vi.fn(),
      },
      produceStockLog: {
        create: vi.fn(),
        findMany: vi.fn(),
      },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
        fn(prismaMock),
      ),
      ...prismaOverrides,
    } as unknown as PrismaService;

    return { service: new CatalogService(prismaMock), prismaMock };
  };

  it('prevents a farmer from modifying another farmer product or stock', async () => {
    const { service } = createService({
      produceItem: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'prod-1',
          farmerId: 'farm-a',
          availableQty: 10,
          farmer: { userId: 'user-farmer-a' },
        }),
      },
    });

    await expect(
      service.adjustStock(
        'prod-1',
        { mode: 'DELTA', quantity: 5, reason: 'Restock' },
        {
          userId: 'user-farmer-b',
          email: 'b@farmora.local',
          role: UserRole.FARMER,
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects negative SET stock and atomic DELTA underflow below zero', async () => {
    const findFirstMock = vi.fn().mockResolvedValue({
      id: 'prod-1',
      farmerId: 'farm-a',
      availableQty: 3,
      isDeleted: false,
      farmer: { userId: 'user-farmer-a' },
    });
    const findUniqueOrThrowMock = vi.fn().mockResolvedValue({
      id: 'prod-1',
      farmerId: 'farm-a',
      availableQty: 3,
      isDeleted: false,
    });
    const updateManyMock = vi.fn().mockResolvedValue({ count: 0 });

    const { service } = createService({
      produceItem: {
        findFirst: findFirstMock,
        findUniqueOrThrow: findUniqueOrThrowMock,
        updateMany: updateManyMock,
      },
    });

    const farmerActor = {
      userId: 'user-farmer-a',
      email: 'a@farmora.local',
      role: UserRole.FARMER,
    };

    await expect(
      service.adjustStock(
        'prod-1',
        { mode: 'SET', quantity: -1, reason: 'Invalid' },
        farmerActor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.adjustStock(
        'prod-1',
        { mode: 'DELTA', quantity: -5, reason: 'Spoilage' },
        farmerActor,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
