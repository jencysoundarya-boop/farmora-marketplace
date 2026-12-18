import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { FarmerOrderStatus, OrderStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpdateFarmerProfileDto } from './dto/update-farmer-profile.dto.js';

const ZERO_DECIMAL = new Prisma.Decimal('0.00');

function getIsoWeekStart(date: Date): string {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  copy.setUTCDate(copy.getUTCDate() + diff);
  return copy.toISOString().slice(0, 10);
}

@Injectable()
export class FarmersService {
  constructor(private readonly prisma: PrismaService) {}

  async listFarmers() {
    return this.prisma.farmerProfile.findMany({
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            isActive: true,
          },
        },
        _count: {
          select: {
            produceItems: {
              where: { isAvailable: true, isDeleted: false },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getFarmerById(id: string) {
    const farmer = await this.prisma.farmerProfile.findUnique({
      where: { id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            isActive: true,
          },
        },
        produceItems: {
          where: { isAvailable: true, isDeleted: false },
          orderBy: { createdAt: 'desc' },
        },
      },
    });
    if (!farmer) {
      throw new NotFoundException(`Farmer ${id} not found.`);
    }
    return farmer;
  }

  async getMyProfile(userId: string) {
    const farmer = await this.prisma.farmerProfile.findUnique({
      where: { userId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            phone: true,
            fullName: true,
            role: true,
            isActive: true,
            emailVerifiedAt: true,
            phoneVerifiedAt: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            produceItems: { where: { isDeleted: false } },
            farmerOrders: true,
          },
        },
      },
    });
    if (!farmer) {
      throw new ForbiddenException('Farmer profile not found for account.');
    }
    return farmer;
  }

  async updateMyProfile(userId: string, dto: UpdateFarmerProfileDto) {
    const existing = await this.prisma.farmerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!existing) {
      throw new ForbiddenException('Farmer profile not found for account.');
    }

    const normalizedPhone = dto.phone?.trim();
    if (normalizedPhone) {
      const conflict = await this.prisma.user.findFirst({
        where: { phone: normalizedPhone, id: { not: userId } },
        select: { id: true },
      });
      if (conflict) {
        throw new ConflictException('Phone number is already in use.');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      if (dto.fullName !== undefined || dto.phone !== undefined) {
        await tx.user.update({
          where: { id: userId },
          data: {
            ...(dto.fullName !== undefined
              ? { fullName: dto.fullName.trim() }
              : {}),
            ...(dto.phone !== undefined
              ? { phone: normalizedPhone || null }
              : {}),
          },
        });
      }

      await tx.farmerProfile.update({
        where: { id: existing.id },
        data: {
          ...(dto.farmName !== undefined
            ? { farmName: dto.farmName.trim() }
            : {}),
          ...(dto.addressLine !== undefined
            ? { addressLine: dto.addressLine.trim() || null }
            : {}),
          ...(dto.locationName !== undefined
            ? { locationName: dto.locationName.trim() }
            : {}),
          ...(dto.city !== undefined ? { city: dto.city.trim() } : {}),
          ...(dto.state !== undefined ? { state: dto.state.trim() } : {}),
          ...(dto.postalCode !== undefined
            ? { postalCode: dto.postalCode.trim() }
            : {}),
          ...(dto.bio !== undefined ? { bio: dto.bio.trim() || null } : {}),
          ...(dto.coverImageUrl !== undefined
            ? { coverImageUrl: dto.coverImageUrl.trim() || null }
            : {}),
          ...(dto.galleryImageUrls !== undefined
            ? {
                galleryImageUrls: dto.galleryImageUrls
                  .map((url) => url.trim())
                  .filter(Boolean)
                  .slice(0, 8),
              }
            : {}),
          ...(dto.latitude !== undefined ? { latitude: dto.latitude } : {}),
          ...(dto.longitude !== undefined ? { longitude: dto.longitude } : {}),
        },
      });
    });

    return this.getMyProfile(userId);
  }

  async getDashboard(userId: string) {
    const profile = await this.prisma.farmerProfile.findUnique({
      where: { userId },
      select: {
        id: true,
        farmName: true,
        locationName: true,
        city: true,
        state: true,
        isVerified: true,
        coverImageUrl: true,
      },
    });
    if (!profile) {
      throw new ForbiddenException('Farmer profile not found for account.');
    }

    const [products, farmerOrders] = await Promise.all([
      this.prisma.produceItem.findMany({
        where: { farmerId: profile.id, isDeleted: false },
        orderBy: [{ availableQty: 'asc' }, { updatedAt: 'desc' }],
      }),
      this.prisma.farmerOrder.findMany({
        where: { farmerId: profile.id },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              shippingCity: true,
              shippingState: true,
              payments: {
                select: { method: true, status: true, amountInr: true },
                orderBy: { attemptNumber: 'desc' },
                take: 1,
              },
            },
          },
          items: true,
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const totalProducts = products.length;
    const activeProducts = products.filter((p) => p.isAvailable).length;
    const outOfStockProducts = products.filter(
      (p) => Number(p.availableQty) <= 0,
    ).length;
    const lowStockAlerts = products
      .filter((p) => Number(p.availableQty) <= Number(p.lowStockThreshold))
      .slice(0, 8);

    const newOrders = farmerOrders.filter(
      (fo) => fo.status === FarmerOrderStatus.PENDING,
    ).length;
    const pendingOrders = farmerOrders.filter(
      (fo) =>
        fo.status === FarmerOrderStatus.CONFIRMED ||
        fo.status === FarmerOrderStatus.PACKED ||
        fo.status === FarmerOrderStatus.READY_FOR_PICKUP,
    ).length;
    const completedOrders = farmerOrders.filter(
      (fo) =>
        fo.status === FarmerOrderStatus.PICKED_UP ||
        fo.order.status === OrderStatus.DELIVERED,
    ).length;

    const totalSalesDecimal = farmerOrders
      .filter(
        (fo) =>
          fo.status !== FarmerOrderStatus.CANCELLED &&
          fo.status !== FarmerOrderStatus.REJECTED,
      )
      .reduce(
        (sum, fo) => sum.add(fo.subtotalInr).toDecimalPlaces(2),
        ZERO_DECIMAL,
      );

    const recentOrders = farmerOrders.slice(0, 6).map((fo) => ({
      id: fo.id,
      orderId: fo.orderId,
      farmerOrderNumber: fo.farmerOrderNumber,
      status: fo.status,
      subtotalInr: fo.subtotalInr.toFixed(2),
      itemCount: fo.items.length,
      createdAt: fo.createdAt,
      orderNumber: fo.order.orderNumber,
      parentStatus: fo.order.status,
      shippingCity: fo.order.shippingCity,
      shippingState: fo.order.shippingState,
      codPayment: fo.order.payments[0]
        ? {
            method: fo.order.payments[0].method,
            status: fo.order.payments[0].status,
            amountInr: fo.order.payments[0].amountInr.toFixed(2),
          }
        : null,
    }));

    return {
      farm: profile,
      summary: {
        totalProducts,
        activeProducts,
        outOfStockProducts,
        lowStockCount: lowStockAlerts.length,
        newOrders,
        pendingOrders,
        completedOrders,
        totalOrders: farmerOrders.length,
        totalSalesInr: totalSalesDecimal.toFixed(2),
      },
      lowStockAlerts,
      recentOrders,
    };
  }

  async getAnalytics(userId: string, periodDays = 30) {
    const profile = await this.prisma.farmerProfile.findUnique({
      where: { userId },
      select: { id: true, farmName: true },
    });
    if (!profile) {
      throw new ForbiddenException('Farmer profile not found for account.');
    }

    const safeDays = [7, 30, 90].includes(periodDays) ? periodDays : 30;
    const sinceDate = new Date(Date.now() - safeDays * 24 * 60 * 60 * 1000);

    const [products, allOrders] = await Promise.all([
      this.prisma.produceItem.findMany({
        where: { farmerId: profile.id, isDeleted: false },
      }),
      this.prisma.farmerOrder.findMany({
        where: { farmerId: profile.id },
        include: { items: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    const orderStats: Record<FarmerOrderStatus, number> = {
      [FarmerOrderStatus.PENDING]: 0,
      [FarmerOrderStatus.CONFIRMED]: 0,
      [FarmerOrderStatus.PACKED]: 0,
      [FarmerOrderStatus.READY_FOR_PICKUP]: 0,
      [FarmerOrderStatus.PICKED_UP]: 0,
      [FarmerOrderStatus.CANCELLED]: 0,
      [FarmerOrderStatus.REJECTED]: 0,
    };

    for (const fo of allOrders) {
      orderStats[fo.status] = (orderStats[fo.status] ?? 0) + 1;
    }

    const periodValidOrders = allOrders.filter(
      (fo) =>
        fo.createdAt >= sinceDate &&
        fo.status !== FarmerOrderStatus.CANCELLED &&
        fo.status !== FarmerOrderStatus.REJECTED,
    );

    const dailyMap = new Map<
      string,
      { label: string; orderCount: number; sales: Prisma.Decimal }
    >();
    const weeklyMap = new Map<
      string,
      { label: string; orderCount: number; sales: Prisma.Decimal }
    >();
    const monthlyMap = new Map<
      string,
      { label: string; orderCount: number; sales: Prisma.Decimal }
    >();
    const productPerfMap = new Map<
      string,
      {
        produceItemId: string;
        name: string;
        unit: string;
        unitsSold: Prisma.Decimal;
        revenue: Prisma.Decimal;
        orderCount: number;
      }
    >();

    for (const fo of periodValidOrders) {
      const dayKey = fo.createdAt.toISOString().slice(0, 10);
      const weekKey = getIsoWeekStart(fo.createdAt);
      const monthKey = fo.createdAt.toISOString().slice(0, 7);

      const dBucket = dailyMap.get(dayKey) ?? {
        label: dayKey,
        orderCount: 0,
        sales: ZERO_DECIMAL,
      };
      dBucket.orderCount += 1;
      dBucket.sales = dBucket.sales.add(fo.subtotalInr).toDecimalPlaces(2);
      dailyMap.set(dayKey, dBucket);

      const wBucket = weeklyMap.get(weekKey) ?? {
        label: weekKey,
        orderCount: 0,
        sales: ZERO_DECIMAL,
      };
      wBucket.orderCount += 1;
      wBucket.sales = wBucket.sales.add(fo.subtotalInr).toDecimalPlaces(2);
      weeklyMap.set(weekKey, wBucket);

      const mBucket = monthlyMap.get(monthKey) ?? {
        label: monthKey,
        orderCount: 0,
        sales: ZERO_DECIMAL,
      };
      mBucket.orderCount += 1;
      mBucket.sales = mBucket.sales.add(fo.subtotalInr).toDecimalPlaces(2);
      monthlyMap.set(monthKey, mBucket);

      for (const item of fo.items) {
        const entry = productPerfMap.get(item.produceItemId) ?? {
          produceItemId: item.produceItemId,
          name: item.produceNameSnapshot,
          unit: item.unitSnapshot,
          unitsSold: ZERO_DECIMAL,
          revenue: ZERO_DECIMAL,
          orderCount: 0,
        };
        entry.unitsSold = entry.unitsSold.add(item.quantity).toDecimalPlaces(2);
        entry.revenue = entry.revenue.add(item.lineTotalInr).toDecimalPlaces(2);
        entry.orderCount += 1;
        productPerfMap.set(item.produceItemId, entry);
      }
    }

    let totalStockUnits = ZERO_DECIMAL;
    let estimatedInventoryValue = ZERO_DECIMAL;
    let activeSkus = 0;
    let outOfStockCount = 0;
    let lowStockCount = 0;

    for (const prod of products) {
      if (prod.isAvailable) activeSkus += 1;
      if (Number(prod.availableQty) <= 0) outOfStockCount += 1;
      if (Number(prod.availableQty) <= Number(prod.lowStockThreshold)) {
        lowStockCount += 1;
      }
      totalStockUnits = totalStockUnits
        .add(prod.availableQty)
        .toDecimalPlaces(2);
      estimatedInventoryValue = estimatedInventoryValue
        .add(new Prisma.Decimal(prod.priceInr).mul(prod.availableQty))
        .toDecimalPlaces(2);
    }

    const totalPeriodSales = periodValidOrders.reduce(
      (sum, fo) => sum.add(fo.subtotalInr).toDecimalPlaces(2),
      ZERO_DECIMAL,
    );

    return {
      periodDays: safeDays,
      totals: {
        periodSalesInr: totalPeriodSales.toFixed(2),
        periodOrderCount: periodValidOrders.length,
        allTimeOrderCount: allOrders.length,
      },
      dailySales: Array.from(dailyMap.values()).map((b) => ({
        date: b.label,
        orderCount: b.orderCount,
        salesInr: b.sales.toFixed(2),
      })),
      weeklySales: Array.from(weeklyMap.values()).map((b) => ({
        weekStart: b.label,
        orderCount: b.orderCount,
        salesInr: b.sales.toFixed(2),
      })),
      monthlySales: Array.from(monthlyMap.values()).map((b) => ({
        month: b.label,
        orderCount: b.orderCount,
        salesInr: b.sales.toFixed(2),
      })),
      productPerformance: Array.from(productPerfMap.values())
        .sort((a, b) => Number(b.revenue) - Number(a.revenue))
        .map((p) => ({
          produceItemId: p.produceItemId,
          name: p.name,
          unit: p.unit,
          unitsSold: p.unitsSold.toFixed(2),
          revenueInr: p.revenue.toFixed(2),
          orderCount: p.orderCount,
        })),
      orderStats,
      inventorySummary: {
        totalSkus: products.length,
        activeSkus,
        inactiveSkus: products.length - activeSkus,
        outOfStockCount,
        lowStockCount,
        totalStockUnits: totalStockUnits.toFixed(2),
        estimatedInventoryValueInr: estimatedInventoryValue.toFixed(2),
      },
    };
  }
}
