import { BadRequestException, NotFoundException } from '@nestjs/common';
import { AdminService } from './admin.service.js';

describe('AdminService (Unit)', () => {
  const createMocks = () => {
    const prisma = {
      adminAuditLog: {
        findMany: vi.fn().mockResolvedValue([]),
        create: vi.fn().mockResolvedValue({ id: 'log-1' }),
      },
      farmerProfile: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      deliveryPartnerProfile: {
        findUnique: vi.fn(),
        update: vi.fn(),
      },
      user: {
        findFirst: vi.fn(),
        update: vi.fn(),
      },
      refreshToken: {
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      },
      $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => fn(prisma)),
    };

    const notifications = {
      emit: vi.fn().mockResolvedValue({ id: 'notif-1' }),
      emitToAdmins: vi.fn().mockResolvedValue({ count: 1 }),
    };

    const catalogService = {
      updateProduce: vi.fn(),
      adjustStock: vi.fn(),
    };

    const ordersService = {
      cancelOrder: vi.fn(),
    };

    const service = new AdminService(
      prisma as never,
      notifications as never,
      catalogService as never,
      ordersService as never,
    );

    return { service, prisma, notifications };
  };

  it('throws NotFoundException when verifying missing farmer', async () => {
    const { service, prisma } = createMocks();
    prisma.farmerProfile.findUnique.mockResolvedValue(null);

    await expect(service.verifyFarmer('admin-1', 'farmer-404')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rejects farmer verification with reason, audit log, and farmer notification', async () => {
    const { service, prisma, notifications } = createMocks();
    prisma.farmerProfile.findUnique.mockResolvedValue({
      id: 'farmer-1',
      userId: 'u-farmer-1',
      farmName: 'Cauvery Organic Farm',
    });
    prisma.farmerProfile.update.mockResolvedValue({
      id: 'farmer-1',
      isVerified: false,
      verificationRejectionReason: 'Clear farm boundary photo required',
    });

    const result = await service.rejectFarmer(
      'admin-1',
      'farmer-1',
      'Clear farm boundary photo required',
      '127.0.0.1',
    );

    expect(result.isVerified).toBe(false);
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          adminUserId: 'admin-1',
          action: 'FARMER_REJECTED',
          resourceType: 'FarmerProfile',
          resourceId: 'farmer-1',
        }),
      }),
    );
    expect(notifications.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientUserId: 'u-farmer-1',
        eventType: 'FARMER_VERIFICATION_REJECTED',
      }),
      expect.anything(),
    );
  });

  it('blocks administrators from suspending their own account', async () => {
    const { service, prisma } = createMocks();
    prisma.user.findFirst.mockResolvedValue({ id: 'admin-self' });

    await expect(
      service.updateCustomerAccountStatus('admin-self', 'admin-self', false),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('verifies delivery partner, records audit log, and notifies partner', async () => {
    const { service, prisma, notifications } = createMocks();
    prisma.deliveryPartnerProfile.findUnique.mockResolvedValue({
      id: 'dp-1',
      userId: 'u-dp-1',
      user: { fullName: 'Vikram Rider' },
    });
    prisma.deliveryPartnerProfile.update.mockResolvedValue({
      id: 'dp-1',
      isVerified: true,
    });

    const updated = await service.verifyDeliveryPartner(
      'admin-1',
      'dp-1',
      '127.0.0.1',
    );

    expect(updated.isVerified).toBe(true);
    expect(prisma.adminAuditLog.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          action: 'DELIVERY_PARTNER_VERIFIED',
          resourceId: 'dp-1',
        }),
      }),
    );
    expect(notifications.emit).toHaveBeenCalledWith(
      expect.objectContaining({
        recipientUserId: 'u-dp-1',
        eventType: 'DELIVERY_PARTNER_APPROVED',
      }),
      expect.anything(),
    );
  });
});
