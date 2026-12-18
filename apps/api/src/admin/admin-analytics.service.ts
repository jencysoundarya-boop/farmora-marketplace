import { Injectable } from '@nestjs/common';
import type { Prisma } from '../generated/prisma/client.js';
import {
  DeliveryStatus,
  FarmerOrderStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdminReportsQueryDto } from './dto/admin.dto.js';

function toNum(val: Prisma.Decimal | number | string | null | undefined): number {
  if (val === null || val === undefined) return 0;
  const n = Number(val);
  return Number.isFinite(n) ? Number(n.toFixed(2)) : 0;
}

function isoDateKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function isoWeekKey(d: Date): string {
  const copy = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((copy.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function isoMonthKey(d: Date): string {
  return d.toISOString().slice(0, 7);
}

function parseDateRange(from?: string, to?: string): { gte?: Date; lte?: Date } {
  const range: { gte?: Date; lte?: Date } = {};
  if (from) {
    const start = new Date(from);
    if (!Number.isNaN(start.getTime())) {
      range.gte = start;
    }
  }
  if (to) {
    const end = new Date(to);
    if (!Number.isNaN(end.getTime())) {
      if (to.length <= 10) {
        end.setUTCHours(23, 59, 59, 999);
      }
      range.lte = end;
    }
  }
  return range;
}

@Injectable()
export class AdminAnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardOverview() {
    const now = new Date();
    const thirtyDaysAgo = new Date(now);
    thirtyDaysAgo.setUTCDate(thirtyDaysAgo.getUTCDate() - 29);
    thirtyDaysAgo.setUTCHours(0, 0, 0, 0);

    const [
      totalCustomers,
      totalFarmers,
      verifiedFarmers,
      pendingFarmerApprovals,
      totalDeliveryPartners,
      pendingDeliveryApprovals,
      totalProducts,
      activeProducts,
      allProductsStock,
      orders,
      assignments,
      payments,
      farmerOrders,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: UserRole.CUSTOMER } }),
      this.prisma.farmerProfile.count(),
      this.prisma.farmerProfile.count({ where: { isVerified: true } }),
      this.prisma.farmerProfile.count({
        where: { isVerified: false, verificationRejectedAt: null },
      }),
      this.prisma.deliveryPartnerProfile.count(),
      this.prisma.deliveryPartnerProfile.count({
        where: { isVerified: false, verificationRejectedAt: null },
      }),
      this.prisma.produceItem.count({ where: { isDeleted: false } }),
      this.prisma.produceItem.count({
        where: { isDeleted: false, isAvailable: true },
      }),
      this.prisma.produceItem.findMany({
        where: { isDeleted: false },
        select: { availableQty: true, lowStockThreshold: true },
      }),
      this.prisma.order.findMany({
        select: {
          id: true,
          status: true,
          totalInr: true,
          createdAt: true,
        },
        orderBy: { createdAt: 'asc' },
      }),
      this.prisma.deliveryAssignment.findMany({
        select: {
          id: true,
          deliveryPartnerId: true,
          status: true,
          codCollectedAmountInr: true,
          codReconciledAt: true,
          deliveryFeeEarnedInr: true,
          deliveryPartner: {
            select: {
              id: true,
              user: { select: { fullName: true } },
            },
          },
        },
      }),
      this.prisma.payment.findMany({
        where: { method: PaymentMethod.COD },
        select: {
          status: true,
          amountInr: true,
          order: { select: { status: true } },
        },
      }),
      this.prisma.farmerOrder.findMany({
        select: {
          farmerId: true,
          status: true,
          subtotalInr: true,
          farmer: { select: { farmName: true } },
        },
      }),
    ]);

    const lowStockProductsCount = allProductsStock.filter((p) =>
      Number(p.availableQty) <= Number(p.lowStockThreshold),
    ).length;

    let pendingOrders = 0;
    let completedOrders = 0;
    let cancelledOrders = 0;
    let totalOrderValueInr = 0;

    const dailyMap = new Map<string, { label: string; salesInr: number; orders: number; cancelled: number }>();
    const weeklyMap = new Map<string, { label: string; salesInr: number; orders: number }>();
    const monthlyMap = new Map<string, { label: string; salesInr: number; orders: number }>();

    for (let i = 0; i < 14; i += 1) {
      const d = new Date(now);
      d.setUTCDate(d.getUTCDate() - (13 - i));
      const key = isoDateKey(d);
      dailyMap.set(key, { label: key.slice(5), salesInr: 0, orders: 0, cancelled: 0 });
    }

    for (const order of orders) {
      const amount = toNum(order.totalInr);
      totalOrderValueInr += order.status !== OrderStatus.CANCELLED ? amount : 0;

      if (
        order.status === OrderStatus.PENDING ||
        order.status === OrderStatus.CONFIRMED ||
        order.status === OrderStatus.PACKED ||
        order.status === OrderStatus.OUT_FOR_DELIVERY
      ) {
        pendingOrders += 1;
      } else if (order.status === OrderStatus.DELIVERED) {
        completedOrders += 1;
      } else if (order.status === OrderStatus.CANCELLED) {
        cancelledOrders += 1;
      }

      const dKey = isoDateKey(order.createdAt);
      const dayBucket = dailyMap.get(dKey);
      if (dayBucket) {
        dayBucket.orders += 1;
        if (order.status === OrderStatus.CANCELLED) {
          dayBucket.cancelled += 1;
        } else {
          dayBucket.salesInr = Number((dayBucket.salesInr + amount).toFixed(2));
        }
      }

      const wKey = isoWeekKey(order.createdAt);
      const weekBucket = weeklyMap.get(wKey) ?? {
        label: wKey,
        salesInr: 0,
        orders: 0,
      };
      weekBucket.orders += 1;
      if (order.status !== OrderStatus.CANCELLED) {
        weekBucket.salesInr = Number((weekBucket.salesInr + amount).toFixed(2));
      }
      weeklyMap.set(wKey, weekBucket);

      const mKey = isoMonthKey(order.createdAt);
      const monthBucket = monthlyMap.get(mKey) ?? {
        label: mKey,
        salesInr: 0,
        orders: 0,
      };
      monthBucket.orders += 1;
      if (order.status !== OrderStatus.CANCELLED) {
        monthBucket.salesInr = Number((monthBucket.salesInr + amount).toFixed(2));
      }
      monthlyMap.set(mKey, monthBucket);
    }

    let codReconciledInr = 0;
    let codCollectedPendingRemittanceInr = 0;
    let codOutstandingInr = 0;

    for (const assignment of assignments) {
      if (assignment.codCollectedAmountInr) {
        const cash = toNum(assignment.codCollectedAmountInr);
        if (assignment.codReconciledAt) {
          codReconciledInr += cash;
        } else {
          codCollectedPendingRemittanceInr += cash;
        }
      }
    }

    for (const p of payments) {
      if (
        p.status === PaymentStatus.PENDING &&
        p.order.status !== OrderStatus.CANCELLED
      ) {
        codOutstandingInr += toNum(p.amountInr);
      }
    }

    const deliveredCount = assignments.filter(
      (a) => a.status === DeliveryStatus.DELIVERED,
    ).length;
    const failedCount = assignments.filter(
      (a) => a.status === DeliveryStatus.FAILED,
    ).length;
    const activeCount = assignments.filter(
      (a) =>
        a.status !== DeliveryStatus.DELIVERED &&
        a.status !== DeliveryStatus.FAILED &&
        a.status !== DeliveryStatus.CANCELLED,
    ).length;
    const finishedCount = deliveredCount + failedCount;
    const completionRatePct =
      finishedCount > 0
        ? Number(((deliveredCount / finishedCount) * 100).toFixed(1))
        : 100;

    const farmerPerfMap = new Map<
      string,
      { farmerId: string; farmName: string; revenueInr: number; orders: number; rejected: number }
    >();
    for (const fo of farmerOrders) {
      const entry = farmerPerfMap.get(fo.farmerId) ?? {
        farmerId: fo.farmerId,
        farmName: fo.farmer.farmName,
        revenueInr: 0,
        orders: 0,
        rejected: 0,
      };
      entry.orders += 1;
      if (fo.status === FarmerOrderStatus.REJECTED) {
        entry.rejected += 1;
      } else if (fo.status !== FarmerOrderStatus.CANCELLED) {
        entry.revenueInr = Number(
          (entry.revenueInr + toNum(fo.subtotalInr)).toFixed(2),
        );
      }
      farmerPerfMap.set(fo.farmerId, entry);
    }

    const partnerPerfMap = new Map<
      string,
      { partnerId: string; name: string; delivered: number; failed: number; active: number }
    >();
    for (const a of assignments) {
      const entry = partnerPerfMap.get(a.deliveryPartnerId) ?? {
        partnerId: a.deliveryPartnerId,
        name: a.deliveryPartner.user.fullName,
        delivered: 0,
        failed: 0,
        active: 0,
      };
      if (a.status === DeliveryStatus.DELIVERED) entry.delivered += 1;
      else if (a.status === DeliveryStatus.FAILED) entry.failed += 1;
      else if (a.status !== DeliveryStatus.CANCELLED) entry.active += 1;
      partnerPerfMap.set(a.deliveryPartnerId, entry);
    }

    return {
      metrics: {
        totalCustomers,
        totalFarmers,
        pendingFarmerApprovals,
        verifiedFarmers,
        totalDeliveryPartners,
        pendingDeliveryApprovals,
        totalProducts,
        activeProducts,
        lowStockProductsCount,
        totalOrders: orders.length,
        pendingOrders,
        completedOrders,
        cancelledOrders,
        totalOrderValueInr: Number(totalOrderValueInr.toFixed(2)),
        codCollectedInr: Number(
          (codReconciledInr + codCollectedPendingRemittanceInr).toFixed(2),
        ),
        codReconciledInr: Number(codReconciledInr.toFixed(2)),
        codPendingRemittanceInr: Number(
          codCollectedPendingRemittanceInr.toFixed(2),
        ),
        codOutstandingInr: Number(codOutstandingInr.toFixed(2)),
        deliveryPerformance: {
          totalAssignments: assignments.length,
          deliveredCount,
          failedCount,
          activeCount,
          completionRatePct,
        },
      },
      charts: {
        dailySales: Array.from(dailyMap.values()),
        weeklySales: Array.from(weeklyMap.values()).slice(-8),
        monthlySales: Array.from(monthlyMap.values()).slice(-6),
        orderTrends: Array.from(dailyMap.values()).map((d) => ({
          label: d.label,
          orders: d.orders,
          cancelled: d.cancelled,
        })),
        farmerPerformance: Array.from(farmerPerfMap.values())
          .sort((a, b) => b.revenueInr - a.revenueInr)
          .slice(0, 6),
        deliveryPerformance: Array.from(partnerPerfMap.values())
          .sort((a, b) => b.delivered - a.delivered)
          .slice(0, 6),
      },
    };
  }

  async getCodOverview() {
    const [payments, assignments, refunds, auditLogs] = await Promise.all([
      this.prisma.payment.findMany({
        where: { method: PaymentMethod.COD },
        include: {
          order: {
            select: {
              id: true,
              orderNumber: true,
              status: true,
              totalInr: true,
              createdAt: true,
              customer: { select: { id: true, fullName: true, phone: true } },
            },
          },
          statusHistory: { orderBy: { createdAt: 'desc' }, take: 5 },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.deliveryAssignment.findMany({
        where: {
          OR: [
            { codCollectedAmountInr: { not: null } },
            { status: DeliveryStatus.DELIVERED },
          ],
        },
        select: {
          id: true,
          orderId: true,
          status: true,
          codCollectedAmountInr: true,
          codCollectedAt: true,
          codReconciledAt: true,
          codReconcileNotes: true,
          deliveredAt: true,
          order: {
            select: {
              orderNumber: true,
              totalInr: true,
              customer: { select: { fullName: true } },
            },
          },
          deliveryPartner: {
            select: {
              id: true,
              vehicleType: true,
              user: { select: { id: true, fullName: true, phone: true } },
            },
          },
        },
        orderBy: { deliveredAt: 'desc' },
      }),
      this.prisma.refund.findMany({
        include: {
          order: { select: { id: true, orderNumber: true, totalInr: true } },
          payment: { select: { id: true, method: true, status: true } },
        },
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.adminAuditLog.findMany({
        where: {
          action: { in: ['COD_COLLECTED_RECORDED', 'COD_RECONCILED'] },
        },
        include: {
          adminUser: { select: { id: true, fullName: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
    ]);

    const pendingRemittance = assignments.filter(
      (a) => a.codCollectedAmountInr && !a.codReconciledAt,
    );
    const reconciled = assignments.filter((a) => Boolean(a.codReconciledAt));
    const awaitingCustomerCash = payments.filter(
      (p) =>
        p.status === PaymentStatus.PENDING &&
        p.order.status !== OrderStatus.CANCELLED &&
        !assignments.some(
          (a) => a.orderId === p.orderId && a.codCollectedAmountInr,
        ),
    );

    const partnerBalances = new Map<
      string,
      {
        partnerId: string;
        partnerName: string;
        phone: string | null;
        pendingCount: number;
        pendingAmountInr: number;
        reconciledCount: number;
        reconciledAmountInr: number;
      }
    >();

    for (const a of assignments) {
      const cash = toNum(a.codCollectedAmountInr);
      if (cash <= 0) continue;
      const entry = partnerBalances.get(a.deliveryPartner.id) ?? {
        partnerId: a.deliveryPartner.id,
        partnerName: a.deliveryPartner.user.fullName,
        phone: a.deliveryPartner.user.phone,
        pendingCount: 0,
        pendingAmountInr: 0,
        reconciledCount: 0,
        reconciledAmountInr: 0,
      };
      if (a.codReconciledAt) {
        entry.reconciledCount += 1;
        entry.reconciledAmountInr = Number(
          (entry.reconciledAmountInr + cash).toFixed(2),
        );
      } else {
        entry.pendingCount += 1;
        entry.pendingAmountInr = Number(
          (entry.pendingAmountInr + cash).toFixed(2),
        );
      }
      partnerBalances.set(a.deliveryPartner.id, entry);
    }

    const totalCollectedPendingInr = pendingRemittance.reduce(
      (sum, a) => sum + toNum(a.codCollectedAmountInr),
      0,
    );
    const totalReconciledInr = reconciled.reduce(
      (sum, a) => sum + toNum(a.codCollectedAmountInr),
      0,
    );
    const totalOutstandingInr = awaitingCustomerCash.reduce(
      (sum, p) => sum + toNum(p.amountInr),
      0,
    );

    return {
      summary: {
        activePaymentMethod: 'COD',
        collectedPendingReconciliationInr: Number(
          totalCollectedPendingInr.toFixed(2),
        ),
        reconciledInr: Number(totalReconciledInr.toFixed(2)),
        outstandingCustomerCodInr: Number(totalOutstandingInr.toFixed(2)),
        pendingReconciliationCount: pendingRemittance.length,
        reconciledCount: reconciled.length,
        refundCount: refunds.length,
      },
      pendingReconciliations: pendingRemittance,
      awaitingCollections: awaitingCustomerCash,
      settlementHistory: reconciled,
      partnerBalances: Array.from(partnerBalances.values()),
      refunds,
      auditLogs,
    };
  }

  async getNotificationsOverview(adminUserId: string) {
    const [
      pendingFarmers,
      pendingDeliveryPartners,
      failedDeliveries,
      allStock,
      pendingCodReconciliations,
      recentOrdersCount,
      items,
      unreadCount,
    ] = await Promise.all([
      this.prisma.farmerProfile.count({
        where: { isVerified: false, verificationRejectedAt: null },
      }),
      this.prisma.deliveryPartnerProfile.count({
        where: { isVerified: false, verificationRejectedAt: null },
      }),
      this.prisma.deliveryAssignment.count({
        where: { status: DeliveryStatus.FAILED },
      }),
      this.prisma.produceItem.findMany({
        where: { isDeleted: false },
        select: { availableQty: true, lowStockThreshold: true },
      }),
      this.prisma.deliveryAssignment.count({
        where: {
          codCollectedAmountInr: { not: null },
          codReconciledAt: null,
        },
      }),
      this.prisma.order.count({
        where: { status: OrderStatus.PENDING },
      }),
      this.prisma.notificationEvent.findMany({
        where: { recipientUserId: adminUserId },
        orderBy: { createdAt: 'desc' },
        take: 40,
      }),
      this.prisma.notificationEvent.count({
        where: { recipientUserId: adminUserId, readAt: null },
      }),
    ]);

    const lowStockProducts = allStock.filter(
      (p) => Number(p.availableQty) <= Number(p.lowStockThreshold),
    ).length;

    return {
      summary: {
        pendingFarmers,
        pendingDeliveryPartners,
        failedDeliveries,
        lowStockProducts,
        pendingCodReconciliations,
        pendingNewOrders: recentOrdersCount,
      },
      unreadCount,
      items,
    };
  }

  async getReport(query: AdminReportsQueryDto) {
    const createdAtFilter = parseDateRange(query.from, query.to);
    const hasCreatedAt = Object.keys(createdAtFilter).length > 0;

    switch (query.type) {
      case 'sales': {
        const orders = await this.prisma.order.findMany({
          where: hasCreatedAt ? { createdAt: createdAtFilter } : undefined,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            subtotalInr: true,
            deliveryFeeInr: true,
            totalInr: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        });
        const byDay = new Map<
          string,
          { date: string; orderCount: number; cancelledCount: number; revenueInr: number }
        >();
        for (const o of orders) {
          const date = isoDateKey(o.createdAt);
          const row = byDay.get(date) ?? {
            date,
            orderCount: 0,
            cancelledCount: 0,
            revenueInr: 0,
          };
          row.orderCount += 1;
          if (o.status === OrderStatus.CANCELLED) row.cancelledCount += 1;
          else row.revenueInr = Number((row.revenueInr + toNum(o.totalInr)).toFixed(2));
          byDay.set(date, row);
        }
        return {
          type: 'sales',
          rows: Array.from(byDay.values()),
        };
      }
      case 'orders': {
        const orders = await this.prisma.order.findMany({
          where: hasCreatedAt ? { createdAt: createdAtFilter } : undefined,
          select: {
            id: true,
            orderNumber: true,
            status: true,
            subtotalInr: true,
            deliveryFeeInr: true,
            totalInr: true,
            createdAt: true,
            customer: { select: { fullName: true, email: true } },
            payments: { select: { method: true, status: true }, take: 1 },
          },
          orderBy: { createdAt: 'desc' },
        });
        return {
          type: 'orders',
          rows: orders.map((o) => ({
            orderId: o.id,
            orderNumber: o.orderNumber,
            customerName: o.customer.fullName,
            customerEmail: o.customer.email,
            status: o.status,
            paymentMethod: o.payments[0]?.method ?? 'COD',
            paymentStatus: o.payments[0]?.status ?? 'PENDING',
            subtotalInr: toNum(o.subtotalInr),
            deliveryFeeInr: toNum(o.deliveryFeeInr),
            totalInr: toNum(o.totalInr),
            createdAt: o.createdAt.toISOString(),
          })),
        };
      }
      case 'farmers': {
        const farmers = await this.prisma.farmerProfile.findMany({
          include: {
            user: { select: { fullName: true, email: true, isActive: true } },
            produceItems: {
              where: { isDeleted: false },
              select: { id: true, isAvailable: true },
            },
            farmerOrders: {
              where: hasCreatedAt ? { createdAt: createdAtFilter } : undefined,
              select: { status: true, subtotalInr: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        return {
          type: 'farmers',
          rows: farmers.map((f) => ({
            farmerId: f.id,
            farmName: f.farmName,
            ownerName: f.user.fullName,
            city: f.city,
            verified: f.isVerified,
            activeAccount: f.user.isActive,
            productCount: f.produceItems.length,
            totalSubOrders: f.farmerOrders.length,
            rejectedSubOrders: f.farmerOrders.filter(
              (fo) => fo.status === FarmerOrderStatus.REJECTED,
            ).length,
            grossSalesInr: Number(
              f.farmerOrders
                .filter(
                  (fo) =>
                    fo.status !== FarmerOrderStatus.REJECTED &&
                    fo.status !== FarmerOrderStatus.CANCELLED,
                )
                .reduce((s, fo) => s + toNum(fo.subtotalInr), 0)
                .toFixed(2),
            ),
          })),
        };
      }
      case 'customers': {
        const customers = await this.prisma.user.findMany({
          where: { role: UserRole.CUSTOMER },
          select: {
            id: true,
            fullName: true,
            email: true,
            phone: true,
            isActive: true,
            createdAt: true,
            orders: {
              where: hasCreatedAt ? { createdAt: createdAtFilter } : undefined,
              select: { status: true, totalInr: true },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        return {
          type: 'customers',
          rows: customers.map((c) => ({
            customerId: c.id,
            fullName: c.fullName,
            email: c.email,
            phone: c.phone ?? '',
            isActive: c.isActive,
            orderCount: c.orders.length,
            totalSpentInr: Number(
              c.orders
                .filter((o) => o.status !== OrderStatus.CANCELLED)
                .reduce((s, o) => s + toNum(o.totalInr), 0)
                .toFixed(2),
            ),
            joinedAt: c.createdAt.toISOString(),
          })),
        };
      }
      case 'inventory': {
        const products = await this.prisma.produceItem.findMany({
          where: { isDeleted: false },
          include: {
            farmer: { select: { farmName: true } },
          },
          orderBy: { availableQty: 'asc' },
        });
        return {
          type: 'inventory',
          rows: products.map((p) => ({
            productId: p.id,
            name: p.name,
            farmName: p.farmer.farmName,
            category: p.category,
            subcategory: p.subcategory ?? '',
            priceInr: toNum(p.priceInr),
            discountPercent: toNum(p.discountPercent),
            availableQty: toNum(p.availableQty),
            lowStockThreshold: toNum(p.lowStockThreshold),
            unit: p.unit,
            isAvailable: p.isAvailable,
            isLowStock: Number(p.availableQty) <= Number(p.lowStockThreshold),
          })),
        };
      }
      case 'deliveries': {
        const deliveries = await this.prisma.deliveryAssignment.findMany({
          where: hasCreatedAt ? { assignedAt: createdAtFilter } : undefined,
          select: {
            id: true,
            status: true,
            assignedAt: true,
            deliveredAt: true,
            failedAt: true,
            failureReason: true,
            deliveryFeeEarnedInr: true,
            codCollectedAmountInr: true,
            codReconciledAt: true,
            order: { select: { orderNumber: true, shippingCity: true } },
            deliveryPartner: {
              select: {
                vehicleType: true,
                user: { select: { fullName: true } },
              },
            },
          },
          orderBy: { assignedAt: 'desc' },
        });
        return {
          type: 'deliveries',
          rows: deliveries.map((d) => ({
            assignmentId: d.id,
            orderNumber: d.order.orderNumber,
            partnerName: d.deliveryPartner.user.fullName,
            vehicleType: d.deliveryPartner.vehicleType,
            city: d.order.shippingCity,
            status: d.status,
            feeEarnedInr: toNum(d.deliveryFeeEarnedInr),
            codCollectedInr: toNum(d.codCollectedAmountInr),
            reconciled: Boolean(d.codReconciledAt),
            failureReason: d.failureReason ?? '',
            assignedAt: d.assignedAt.toISOString(),
          })),
        };
      }
      case 'cod': {
        const payments = await this.prisma.payment.findMany({
          where: {
            method: PaymentMethod.COD,
            ...(hasCreatedAt ? { createdAt: createdAtFilter } : {}),
          },
          include: {
            order: {
              select: {
                orderNumber: true,
                status: true,
                customer: { select: { fullName: true } },
                delivery: {
                  select: {
                    codCollectedAmountInr: true,
                    codReconciledAt: true,
                    deliveryPartner: {
                      select: { user: { select: { fullName: true } } },
                    },
                  },
                },
              },
            },
          },
          orderBy: { createdAt: 'desc' },
        });
        return {
          type: 'cod',
          rows: payments.map((p) => ({
            paymentId: p.id,
            orderNumber: p.order.orderNumber,
            orderStatus: p.order.status,
            customerName: p.order.customer.fullName,
            partnerName:
              p.order.delivery?.deliveryPartner.user.fullName ?? 'Unassigned',
            amountInr: toNum(p.amountInr),
            paymentStatus: p.status,
            codCollectedInr: toNum(p.order.delivery?.codCollectedAmountInr),
            reconciledAt: p.order.delivery?.codReconciledAt?.toISOString() ?? '',
            createdAt: p.createdAt.toISOString(),
          })),
        };
      }
    }
  }
}
