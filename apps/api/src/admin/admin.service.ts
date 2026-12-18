import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { CatalogService } from '../catalog/catalog.service.js';
import type { AdjustProduceStockDto } from '../catalog/dto/adjust-produce-stock.dto.js';
import type { UpdateProduceDto } from '../catalog/dto/update-produce.dto.js';
import type { Prisma } from '../generated/prisma/client.js';
import {
  FarmerOrderStatus,
  NotificationChannel,
  UserRole,
} from '../generated/prisma/enums.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { CancelOrderDto } from '../orders/dto/update-order-status.dto.js';
import { OrdersService } from '../orders/orders.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type {
  AdminCustomersQueryDto,
  AdminDeliveriesQueryDto,
  AdminDeliveryPartnersQueryDto,
  AdminFarmersQueryDto,
  AdminOrdersQueryDto,
  AdminProductsQueryDto,
} from './dto/admin.dto.js';

const SAFE_USER_SUMMARY_SELECT = {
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
} satisfies Prisma.UserSelect;

function getPagination(page = 1, limit = 20) {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(Math.max(1, limit), 100);
  return {
    page: safePage,
    limit: safeLimit,
    skip: (safePage - 1) * safeLimit,
  };
}

function buildPageMeta(total: number, page: number, limit: number) {
  return {
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  };
}

@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    private readonly catalogService: CatalogService,
    private readonly ordersService: OrdersService,
  ) {}

  async listAuditLogs(limit = 50, action?: string, resourceType?: string) {
    return this.prisma.adminAuditLog.findMany({
      where: {
        ...(action ? { action } : {}),
        ...(resourceType ? { resourceType } : {}),
      },
      take: Math.min(Math.max(limit, 1), 200),
      orderBy: { createdAt: 'desc' },
      include: {
        adminUser: {
          select: {
            id: true,
            email: true,
            fullName: true,
            role: true,
          },
        },
      },
    });
  }

  // ==================== FARMERS ====================

  async listFarmers(query: AdminFarmersQueryDto) {
    const { page, limit, skip } = getPagination(query.page, query.limit);
    const search = query.search?.trim();

    const where: Prisma.FarmerProfileWhereInput = {
      ...(search
        ? {
            OR: [
              { farmName: { contains: search, mode: 'insensitive' } },
              { city: { contains: search, mode: 'insensitive' } },
              { user: { fullName: { contains: search, mode: 'insensitive' } } },
              { user: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
      ...(query.status === 'pending'
        ? { isVerified: false, verificationRejectedAt: null }
        : query.status === 'verified'
          ? { isVerified: true }
          : query.status === 'rejected'
            ? { isVerified: false, verificationRejectedAt: { not: null } }
            : query.status === 'suspended'
              ? { user: { isActive: false } }
              : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.farmerProfile.count({ where }),
      this.prisma.farmerProfile.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: SAFE_USER_SUMMARY_SELECT },
          _count: {
            select: {
              produceItems: { where: { isDeleted: false } },
              farmerOrders: true,
            },
          },
          farmerOrders: {
            where: {
              status: {
                notIn: [FarmerOrderStatus.REJECTED, FarmerOrderStatus.CANCELLED],
              },
            },
            select: { subtotalInr: true },
          },
        },
      }),
    ]);

    return {
      items: items.map((farmer) => ({
        ...farmer,
        farmerOrders: undefined,
        totalSalesInr: Number(
          farmer.farmerOrders
            .reduce((sum, fo) => sum + Number(fo.subtotalInr), 0)
            .toFixed(2),
        ),
      })),
      ...buildPageMeta(total, page, limit),
    };
  }

  async getFarmerDetail(farmerId: string) {
    const farmer = await this.prisma.farmerProfile.findUnique({
      where: { id: farmerId },
      include: {
        user: { select: SAFE_USER_SUMMARY_SELECT },
        produceItems: {
          where: { isDeleted: false },
          orderBy: { createdAt: 'desc' },
        },
        farmerOrders: {
          take: 25,
          orderBy: { createdAt: 'desc' },
          include: {
            order: {
              select: {
                id: true,
                orderNumber: true,
                status: true,
                createdAt: true,
                customer: { select: { id: true, fullName: true } },
              },
            },
            items: true,
          },
        },
      },
    });
    if (!farmer) {
      throw new NotFoundException(`Farmer ${farmerId} not found.`);
    }

    const validOrders = farmer.farmerOrders.filter(
      (fo) =>
        fo.status !== FarmerOrderStatus.REJECTED &&
        fo.status !== FarmerOrderStatus.CANCELLED,
    );
    const totalSalesInr = Number(
      validOrders
        .reduce((sum, fo) => sum + Number(fo.subtotalInr), 0)
        .toFixed(2),
    );

    return {
      ...farmer,
      metrics: {
        productCount: farmer.produceItems.length,
        activeProducts: farmer.produceItems.filter((p) => p.isAvailable).length,
        totalOrders: farmer.farmerOrders.length,
        totalSalesInr,
      },
    };
  }

  async verifyFarmer(
    adminUserId: string,
    farmerId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.farmerProfile.findUnique({
      where: { id: farmerId },
    });
    if (!existing) {
      throw new NotFoundException(`Farmer ${farmerId} not found.`);
    }

    const updatedFarmer = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.farmerProfile.update({
        where: { id: farmerId },
        data: {
          isVerified: true,
          verifiedAt: new Date(),
          verificationRejectedAt: null,
          verificationRejectionReason: null,
        },
        include: { user: { select: SAFE_USER_SUMMARY_SELECT } },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'FARMER_VERIFIED',
          resourceType: 'FarmerProfile',
          resourceId: farmerId,
          ipAddress,
        },
      });

      await this.notifications.emit(
        {
          recipientUserId: existing.userId,
          eventType: 'FARMER_VERIFICATION_APPROVED',
          title: 'Farm Approved on FARMORA',
          message: `${existing.farmName} has been verified by FARMORA admin and is ready to receive orders.`,
          referenceType: 'FarmerProfile',
          referenceId: farmerId,
        },
        tx,
      );

      return updated;
    });

    await this.notifications.dispatchExternalChannels?.({
      recipientUserId: existing.userId,
      eventType: 'FARMER_VERIFICATION_APPROVED',
      category: 'ACCOUNT',
      title: 'Farm Approved on FARMORA',
      message: `${existing.farmName} has been verified by FARMORA admin.`,
      channels: [NotificationChannel.PUSH, NotificationChannel.EMAIL],
      dedupeKey: `farmer-approved-${farmerId}-${updatedFarmer.verifiedAt?.toISOString() ?? ''}`,
      referenceType: 'FarmerProfile',
      referenceId: farmerId,
    });

    return updatedFarmer;
  }

  async rejectFarmer(
    adminUserId: string,
    farmerId: string,
    reason: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.farmerProfile.findUnique({
      where: { id: farmerId },
    });
    if (!existing) {
      throw new NotFoundException(`Farmer ${farmerId} not found.`);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.farmerProfile.update({
        where: { id: farmerId },
        data: {
          isVerified: false,
          verifiedAt: null,
          verificationRejectedAt: new Date(),
          verificationRejectionReason: reason.trim(),
        },
        include: { user: { select: SAFE_USER_SUMMARY_SELECT } },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'FARMER_REJECTED',
          resourceType: 'FarmerProfile',
          resourceId: farmerId,
          ipAddress,
          metadata: { reason: reason.trim() },
        },
      });

      await this.notifications.emit(
        {
          recipientUserId: existing.userId,
          eventType: 'FARMER_VERIFICATION_REJECTED',
          title: 'Farm Verification Requires Attention',
          message: `Verification for ${existing.farmName} was declined: ${reason.trim()}`,
          referenceType: 'FarmerProfile',
          referenceId: farmerId,
        },
        tx,
      );

      return updated;
    });
  }

  async updateFarmerAccountStatus(
    adminUserId: string,
    farmerId: string,
    isActive: boolean,
    reason?: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.farmerProfile.findUnique({
      where: { id: farmerId },
      select: { id: true, userId: true, farmName: true },
    });
    if (!existing) {
      throw new NotFoundException(`Farmer ${farmerId} not found.`);
    }

    await this.updateUserActiveStatus(
      adminUserId,
      existing.userId,
      isActive,
      isActive ? 'FARMER_REACTIVATED' : 'FARMER_SUSPENDED',
      'FarmerProfile',
      farmerId,
      reason,
      ipAddress,
    );

    return this.getFarmerDetail(farmerId);
  }

  // ==================== CUSTOMERS ====================

  async listCustomers(query: AdminCustomersQueryDto) {
    const { page, limit, skip } = getPagination(query.page, query.limit);
    const search = query.search?.trim();

    const where: Prisma.UserWhereInput = {
      role: UserRole.CUSTOMER,
      ...(search
        ? {
            OR: [
              { fullName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { phone: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
      ...(query.status === 'active'
        ? { isActive: true }
        : query.status === 'suspended'
          ? { isActive: false }
          : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          ...SAFE_USER_SUMMARY_SELECT,
          _count: {
            select: { orders: true, addresses: { where: { isArchived: false } } },
          },
          orders: {
            select: { status: true, totalInr: true },
          },
        },
      }),
    ]);

    return {
      items: items.map((c) => ({
        id: c.id,
        email: c.email,
        phone: c.phone,
        fullName: c.fullName,
        role: c.role,
        isActive: c.isActive,
        lastLoginAt: c.lastLoginAt,
        emailVerifiedAt: c.emailVerifiedAt,
        phoneVerifiedAt: c.phoneVerifiedAt,
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
        _count: c._count,
        totalSpentInr: Number(
          c.orders
            .filter((o) => o.status !== 'CANCELLED')
            .reduce((sum, o) => sum + Number(o.totalInr), 0)
            .toFixed(2),
        ),
      })),
      ...buildPageMeta(total, page, limit),
    };
  }

  async getCustomerDetail(customerId: string) {
    const customer = await this.prisma.user.findFirst({
      where: { id: customerId, role: UserRole.CUSTOMER },
      select: {
        ...SAFE_USER_SUMMARY_SELECT,
        addresses: { orderBy: [{ isDefault: 'desc' }, { createdAt: 'desc' }] },
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 40,
          include: {
            payments: {
              select: { id: true, method: true, status: true, amountInr: true },
            },
            _count: { select: { items: true, farmerOrders: true } },
          },
        },
      },
    });
    if (!customer) {
      throw new NotFoundException(`Customer ${customerId} not found.`);
    }

    const totalSpentInr = Number(
      customer.orders
        .filter((o) => o.status !== 'CANCELLED')
        .reduce((sum, o) => sum + Number(o.totalInr), 0)
        .toFixed(2),
    );

    return {
      ...customer,
      metrics: {
        totalOrders: customer.orders.length,
        cancelledOrders: customer.orders.filter((o) => o.status === 'CANCELLED')
          .length,
        totalSpentInr,
      },
    };
  }

  async updateCustomerAccountStatus(
    adminUserId: string,
    customerId: string,
    isActive: boolean,
    reason?: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.user.findFirst({
      where: { id: customerId, role: UserRole.CUSTOMER },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException(`Customer ${customerId} not found.`);
    }

    await this.updateUserActiveStatus(
      adminUserId,
      customerId,
      isActive,
      isActive ? 'CUSTOMER_REACTIVATED' : 'CUSTOMER_SUSPENDED',
      'User',
      customerId,
      reason,
      ipAddress,
    );

    return this.getCustomerDetail(customerId);
  }

  // ==================== DELIVERY PARTNERS ====================

  async listDeliveryPartners(query: AdminDeliveryPartnersQueryDto) {
    const { page, limit, skip } = getPagination(query.page, query.limit);
    const search = query.search?.trim();

    const where: Prisma.DeliveryPartnerProfileWhereInput = {
      ...(search
        ? {
            OR: [
              { serviceArea: { contains: search, mode: 'insensitive' } },
              { vehicleType: { contains: search, mode: 'insensitive' } },
              { vehicleNumber: { contains: search, mode: 'insensitive' } },
              { licenseReference: { contains: search, mode: 'insensitive' } },
              { user: { fullName: { contains: search, mode: 'insensitive' } } },
              { user: { email: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
      ...(query.status === 'pending'
        ? { isVerified: false, verificationRejectedAt: null }
        : query.status === 'verified'
          ? { isVerified: true }
          : query.status === 'rejected'
            ? { isVerified: false, verificationRejectedAt: { not: null } }
            : query.status === 'suspended'
              ? { user: { isActive: false } }
              : query.status === 'online'
                ? { isAvailable: true, isVerified: true, user: { isActive: true } }
                : query.status === 'offline'
                  ? { isAvailable: false }
                  : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.deliveryPartnerProfile.count({ where }),
      this.prisma.deliveryPartnerProfile.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          user: { select: SAFE_USER_SUMMARY_SELECT },
          deliveries: {
            select: {
              id: true,
              status: true,
              deliveryFeeEarnedInr: true,
              codCollectedAmountInr: true,
              codReconciledAt: true,
            },
          },
        },
      }),
    ]);

    return {
      items: items.map((p) => {
        const completedCount = p.deliveries.filter(
          (d) => d.status === 'DELIVERED',
        ).length;
        const failedCount = p.deliveries.filter(
          (d) => d.status === 'FAILED',
        ).length;
        const activeCount = p.deliveries.filter(
          (d) =>
            d.status !== 'DELIVERED' &&
            d.status !== 'FAILED' &&
            d.status !== 'CANCELLED',
        ).length;
        const totalEarningsInr = Number(
          p.deliveries
            .filter((d) => d.status === 'DELIVERED')
            .reduce((sum, d) => sum + Number(d.deliveryFeeEarnedInr), 0)
            .toFixed(2),
        );
        const pendingCodRemittanceInr = Number(
          p.deliveries
            .filter((d) => d.codCollectedAmountInr && !d.codReconciledAt)
            .reduce((sum, d) => sum + Number(d.codCollectedAmountInr), 0)
            .toFixed(2),
        );
        return {
          ...p,
          deliveries: undefined,
          stats: {
            totalAssigned: p.deliveries.length,
            activeCount,
            completedCount,
            failedCount,
            totalEarningsInr,
            pendingCodRemittanceInr,
          },
        };
      }),
      ...buildPageMeta(total, page, limit),
    };
  }

  async getDeliveryPartnerDetail(partnerId: string) {
    const partner = await this.prisma.deliveryPartnerProfile.findUnique({
      where: { id: partnerId },
      include: {
        user: { select: SAFE_USER_SUMMARY_SELECT },
        deliveries: {
          orderBy: { assignedAt: 'desc' },
          take: 40,
          select: {
            id: true,
            orderId: true,
            status: true,
            pickupNotes: true,
            failureReason: true,
            rejectionReason: true,
            deliveryFeeEarnedInr: true,
            codCollectedAmountInr: true,
            codCollectedAt: true,
            codReconciledAt: true,
            otpVerifiedAt: true,
            assignedAt: true,
            deliveredAt: true,
            failedAt: true,
            order: {
              select: {
                id: true,
                orderNumber: true,
                status: true,
                totalInr: true,
                shippingCity: true,
                customer: { select: { id: true, fullName: true, phone: true } },
              },
            },
            pickupStops: { orderBy: { stopSequence: 'asc' } },
          },
        },
      },
    });
    if (!partner) {
      throw new NotFoundException(`Delivery partner ${partnerId} not found.`);
    }

    return partner;
  }

  async verifyDeliveryPartner(
    adminUserId: string,
    partnerId: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.deliveryPartnerProfile.findUnique({
      where: { id: partnerId },
      include: { user: { select: { fullName: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Delivery partner ${partnerId} not found.`);
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.deliveryPartnerProfile.update({
        where: { id: partnerId },
        data: {
          isVerified: true,
          verifiedAt: new Date(),
          verificationRejectedAt: null,
          verificationRejectionReason: null,
        },
        include: { user: { select: SAFE_USER_SUMMARY_SELECT } },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'DELIVERY_PARTNER_VERIFIED',
          resourceType: 'DeliveryPartnerProfile',
          resourceId: partnerId,
          ipAddress,
        },
      });

      await this.notifications.emit(
        {
          recipientUserId: existing.userId,
          eventType: 'DELIVERY_PARTNER_APPROVED',
          title: 'Delivery Partner Approved',
          message: `Welcome ${existing.user.fullName}! Your delivery partner account is verified to claim and fulfill FARMORA orders.`,
          referenceType: 'DeliveryPartnerProfile',
          referenceId: partnerId,
        },
        tx,
      );

      return updated;
    });
  }

  async rejectDeliveryPartner(
    adminUserId: string,
    partnerId: string,
    reason: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.deliveryPartnerProfile.findUnique({
      where: { id: partnerId },
    });
    if (!existing) {
      throw new NotFoundException(`Delivery partner ${partnerId} not found.`);
    }

    const rejectedPartner = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.deliveryPartnerProfile.update({
        where: { id: partnerId },
        data: {
          isVerified: false,
          verifiedAt: null,
          isAvailable: false,
          verificationRejectedAt: new Date(),
          verificationRejectionReason: reason.trim(),
        },
        include: { user: { select: SAFE_USER_SUMMARY_SELECT } },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: 'DELIVERY_PARTNER_REJECTED',
          resourceType: 'DeliveryPartnerProfile',
          resourceId: partnerId,
          ipAddress,
          metadata: { reason: reason.trim() },
        },
      });

      await this.notifications.emit(
        {
          recipientUserId: existing.userId,
          eventType: 'DELIVERY_PARTNER_REJECTED',
          title: 'Delivery Verification Declined',
          message: `Your delivery verification requires updates: ${reason.trim()}`,
          referenceType: 'DeliveryPartnerProfile',
          referenceId: partnerId,
        },
        tx,
      );

      return updated;
    });

    await this.notifications.dispatchExternalChannels?.({
      recipientUserId: existing.userId,
      eventType: 'DELIVERY_PARTNER_REJECTED',
      category: 'ACCOUNT',
      title: 'Delivery Verification Declined',
      message: `Your delivery verification requires updates: ${reason.trim()}`,
      channels: [NotificationChannel.PUSH, NotificationChannel.EMAIL],
      referenceType: 'DeliveryPartnerProfile',
      referenceId: partnerId,
    });

    return rejectedPartner;
  }

  async updateDeliveryPartnerAccountStatus(
    adminUserId: string,
    partnerId: string,
    isActive: boolean,
    reason?: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.deliveryPartnerProfile.findUnique({
      where: { id: partnerId },
      select: { id: true, userId: true },
    });
    if (!existing) {
      throw new NotFoundException(`Delivery partner ${partnerId} not found.`);
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: { isActive },
      });

      if (!isActive) {
        await tx.deliveryPartnerProfile.update({
          where: { id: partnerId },
          data: { isAvailable: false },
        });
        await tx.refreshToken.updateMany({
          where: { userId: existing.userId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: isActive
            ? 'DELIVERY_PARTNER_REACTIVATED'
            : 'DELIVERY_PARTNER_SUSPENDED',
          resourceType: 'DeliveryPartnerProfile',
          resourceId: partnerId,
          ipAddress,
          ...(reason?.trim() ? { metadata: { reason: reason.trim() } } : {}),
        },
      });
    });

    return this.getDeliveryPartnerDetail(partnerId);
  }

  // ==================== PRODUCTS & INVENTORY ====================

  async listProducts(query: AdminProductsQueryDto) {
    const { page, limit } = getPagination(query.page, query.limit);
    const search = query.search?.trim();

    const allMatches = await this.prisma.produceItem.findMany({
      where: {
        isDeleted: false,
        ...(query.category ? { category: query.category } : {}),
        ...(query.farmerId ? { farmerId: query.farmerId } : {}),
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { subcategory: { contains: search, mode: 'insensitive' } },
                {
                  farmer: {
                    farmName: { contains: search, mode: 'insensitive' },
                  },
                },
              ],
            }
          : {}),
        ...(query.stockStatus === 'active'
          ? { isAvailable: true }
          : query.stockStatus === 'inactive'
            ? { isAvailable: false }
            : query.stockStatus === 'out'
              ? { availableQty: { lte: 0 } }
              : {}),
      },
      include: {
        farmer: {
          select: {
            id: true,
            farmName: true,
            city: true,
            state: true,
            isVerified: true,
          },
        },
      },
      orderBy: [{ availableQty: 'asc' }, { updatedAt: 'desc' }],
    });

    const filtered =
      query.stockStatus === 'low'
        ? allMatches.filter(
            (p) => Number(p.availableQty) <= Number(p.lowStockThreshold),
          )
        : allMatches;

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * limit, page * limit);

    return {
      items: paged,
      ...buildPageMeta(total, page, limit),
    };
  }

  async listRecentStockLogs(limit = 40) {
    const logs = await this.prisma.produceStockLog.findMany({
      take: Math.min(Math.max(limit, 1), 100),
      orderBy: { createdAt: 'desc' },
      include: {
        produceItem: {
          select: {
            id: true,
            name: true,
            unit: true,
            farmer: { select: { id: true, farmName: true } },
          },
        },
      },
    });
    return logs;
  }

  async updateProductAsAdmin(
    adminUserId: string,
    productId: string,
    dto: UpdateProduceDto,
    adminActor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const updated = await this.catalogService.updateProduce(
      productId,
      dto,
      adminActor,
    );
    await this.prisma.adminAuditLog.create({
      data: {
        adminUserId,
        action: 'PRODUCT_UPDATED_BY_ADMIN',
        resourceType: 'ProduceItem',
        resourceId: productId,
        ipAddress,
        metadata: {
          category: dto.category,
          priceInr: dto.priceInr,
          discountPercent: dto.discountPercent,
          isAvailable: dto.isAvailable,
        },
      },
    });
    return updated;
  }

  async adjustProductStockAsAdmin(
    adminUserId: string,
    productId: string,
    dto: AdjustProduceStockDto,
    adminActor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const updated = await this.catalogService.adjustStock(
      productId,
      dto,
      adminActor,
    );
    await this.prisma.adminAuditLog.create({
      data: {
        adminUserId,
        action: 'PRODUCT_STOCK_ADJUSTED_BY_ADMIN',
        resourceType: 'ProduceItem',
        resourceId: productId,
        ipAddress,
        metadata: {
          mode: dto.mode,
          quantity: dto.quantity,
          reason: dto.reason,
        },
      },
    });
    return updated;
  }

  // ==================== ORDERS ====================

  async listOrders(query: AdminOrdersQueryDto) {
    const { page, limit, skip } = getPagination(query.page, query.limit);
    const search = query.search?.trim();

    const createdAt: Prisma.DateTimeFilter = {};
    if (query.from) {
      const d = new Date(query.from);
      if (!Number.isNaN(d.getTime())) createdAt.gte = d;
    }
    if (query.to) {
      const d = new Date(query.to);
      if (!Number.isNaN(d.getTime())) {
        if (query.to.length <= 10) d.setUTCHours(23, 59, 59, 999);
        createdAt.lte = d;
      }
    }

    const where: Prisma.OrderWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(Object.keys(createdAt).length > 0 ? { createdAt } : {}),
      ...(search
        ? {
            OR: [
              { orderNumber: { contains: search, mode: 'insensitive' } },
              {
                customer: {
                  fullName: { contains: search, mode: 'insensitive' },
                },
              },
              {
                customer: { email: { contains: search, mode: 'insensitive' } },
              },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          customer: { select: { id: true, fullName: true, email: true, phone: true } },
          payments: {
            select: {
              id: true,
              method: true,
              status: true,
              amountInr: true,
              paidAt: true,
            },
            orderBy: { attemptNumber: 'desc' },
          },
          farmerOrders: {
            select: {
              id: true,
              farmerOrderNumber: true,
              status: true,
              subtotalInr: true,
              farmer: { select: { id: true, farmName: true } },
            },
          },
          delivery: {
            select: {
              id: true,
              status: true,
              codCollectedAmountInr: true,
              codReconciledAt: true,
              deliveryPartner: {
                select: {
                  id: true,
                  user: { select: { fullName: true } },
                },
              },
            },
          },
          _count: { select: { items: true } },
        },
      }),
    ]);

    return {
      items,
      ...buildPageMeta(total, page, limit),
    };
  }

  async cancelOrderAsAdmin(
    orderId: string,
    dto: CancelOrderDto,
    admin: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const cancelled = await this.ordersService.cancelOrder(
      orderId,
      dto,
      admin,
      ipAddress,
    );
    await this.prisma.adminAuditLog.create({
      data: {
        adminUserId: admin.userId,
        action: 'ORDER_CANCELLED_BY_ADMIN',
        resourceType: 'Order',
        resourceId: orderId,
        ipAddress,
        metadata: { reason: dto.reason },
      },
    });
    return cancelled;
  }

  // ==================== DELIVERIES ====================

  async listDeliveries(query: AdminDeliveriesQueryDto) {
    const { page, limit, skip } = getPagination(query.page, query.limit);
    const search = query.search?.trim();

    const where: Prisma.DeliveryAssignmentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              {
                order: {
                  orderNumber: { contains: search, mode: 'insensitive' },
                },
              },
              {
                deliveryPartner: {
                  user: {
                    fullName: { contains: search, mode: 'insensitive' },
                  },
                },
              },
              {
                order: {
                  shippingCity: { contains: search, mode: 'insensitive' },
                },
              },
            ],
          }
        : {}),
    };

    const [total, items] = await Promise.all([
      this.prisma.deliveryAssignment.count({ where }),
      this.prisma.deliveryAssignment.findMany({
        where,
        skip,
        take: limit,
        orderBy: { assignedAt: 'desc' },
        select: {
          id: true,
          orderId: true,
          deliveryPartnerId: true,
          status: true,
          pickupNotes: true,
          otpVerifiedAt: true,
          proofImageUrl: true,
          failureReason: true,
          rejectionReason: true,
          deliveryFeeEarnedInr: true,
          codCollectedAmountInr: true,
          codCollectedAt: true,
          codReconciledAt: true,
          codReconcileNotes: true,
          assignedAt: true,
          acceptedAt: true,
          pickupStartedAt: true,
          pickedUpAt: true,
          outForDeliveryAt: true,
          deliveredAt: true,
          failedAt: true,
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              totalInr: true,
              shippingLabel: true,
              shippingStreet: true,
              shippingCity: true,
              shippingState: true,
              shippingPostalCode: true,
              customer: { select: { id: true, fullName: true, phone: true } },
            },
          },
          deliveryPartner: {
            select: {
              id: true,
              vehicleType: true,
              vehicleNumber: true,
              serviceArea: true,
              isAvailable: true,
              isVerified: true,
              user: { select: { id: true, fullName: true, phone: true } },
            },
          },
          pickupStops: { orderBy: { stopSequence: 'asc' } },
        },
      }),
    ]);

    return {
      items,
      ...buildPageMeta(total, page, limit),
    };
  }

  async listAssignablePartners() {
    return this.prisma.deliveryPartnerProfile.findMany({
      where: {
        isVerified: true,
        isAvailable: true,
        user: { isActive: true },
      },
      select: {
        id: true,
        vehicleType: true,
        vehicleNumber: true,
        serviceArea: true,
        user: { select: { id: true, fullName: true, phone: true } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  // ==================== SHARED USER STATUS HELPER ====================

  private async updateUserActiveStatus(
    adminUserId: string,
    targetUserId: string,
    isActive: boolean,
    auditAction: string,
    resourceType: string,
    resourceId: string,
    reason?: string,
    ipAddress?: string,
  ) {
    if (adminUserId === targetUserId && !isActive) {
      throw new BadRequestException(
        'Administrators cannot suspend their own account.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: targetUserId },
        data: { isActive },
      });

      if (!isActive) {
        await tx.refreshToken.updateMany({
          where: { userId: targetUserId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId,
          action: auditAction,
          resourceType,
          resourceId,
          ipAddress,
          ...(reason?.trim() ? { metadata: { reason: reason.trim() } } : {}),
        },
      });
    });
  }
}
