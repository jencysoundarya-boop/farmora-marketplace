import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  DeliveryStatus,
  FarmerOrderStatus,
  NotificationChannel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  RefundStatus,
  UserRole,
  type ProduceUnit,
} from '../generated/prisma/enums.js';
import {
  paiseToRupeesString,
  rupeesToPaise,
} from '@farmora/shared';
import { CouponsService, type PricedLineItem } from '../coupons/coupons.service.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { CreateOrderDto } from './dto/create-order.dto.js';
import type {
  CancelOrderDto,
  UpdateFarmerOrderStatusDto,
} from './dto/update-order-status.dto.js';

const DEFAULT_DELIVERY_FEE_INR = new Prisma.Decimal('35.00');
const ZERO_DECIMAL = new Prisma.Decimal('0.00');

const SAFE_PAYMENT_SELECT = {
  id: true,
  orderId: true,
  method: true,
  status: true,
  amountInr: true,
  currency: true,
  attemptNumber: true,
  gatewayName: true,
  gatewayOrderId: true,
  gatewayTransactionId: true,
  transactionRef: true,
  upiUri: true,
  expiresAt: true,
  verifiedAt: true,
  refundAmountInr: true,
  gatewayRefundId: true,
  failureReason: true,
  paidAt: true,
  refundedAt: true,
  createdAt: true,
  updatedAt: true,
  statusHistory: {
    orderBy: { createdAt: 'asc' as const },
  },
} satisfies Prisma.PaymentSelect;

const ALLOWED_FARMER_TRANSITIONS: Record<
  FarmerOrderStatus,
  FarmerOrderStatus[]
> = {
  [FarmerOrderStatus.PENDING]: [
    FarmerOrderStatus.CONFIRMED,
    FarmerOrderStatus.REJECTED,
  ],
  [FarmerOrderStatus.CONFIRMED]: [
    FarmerOrderStatus.PACKED,
    FarmerOrderStatus.CANCELLED,
  ],
  [FarmerOrderStatus.PACKED]: [FarmerOrderStatus.READY_FOR_PICKUP],
  [FarmerOrderStatus.READY_FOR_PICKUP]: [FarmerOrderStatus.PICKED_UP],
  [FarmerOrderStatus.PICKED_UP]: [],
  [FarmerOrderStatus.CANCELLED]: [],
  [FarmerOrderStatus.REJECTED]: [],
};

function generateOrderNumber(prefix = 'FRM'): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${prefix}-${timestamp}-${suffix}`;
}

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly paymentsService: PaymentsService,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly realtime?: RealtimeService,
    @Optional() private readonly couponsService?: CouponsService,
  ) {}

  async listOrders(
    actor: AuthenticatedUser,
    customerId?: string,
    status?: OrderStatus,
  ) {
    let whereCustomerId = customerId;
    let farmerUserIdFilter: string | undefined;

    if (actor.role === UserRole.CUSTOMER) {
      if (customerId && customerId !== actor.userId) {
        throw new ForbiddenException(
          'Customers can only view their own orders.',
        );
      }
      whereCustomerId = actor.userId;
    } else if (actor.role === UserRole.FARMER) {
      farmerUserIdFilter = actor.userId;
      whereCustomerId = undefined;
    }

    const orders = await this.prisma.order.findMany({
      where: {
        ...(whereCustomerId ? { customerId: whereCustomerId } : {}),
        ...(status ? { status } : {}),
        ...(farmerUserIdFilter
          ? {
              farmerOrders: {
                some: { farmer: { userId: farmerUserIdFilter } },
              },
            }
          : {}),
      },
      include: {
        farmerOrders: {
          where: farmerUserIdFilter
            ? { farmer: { userId: farmerUserIdFilter } }
            : undefined,
          include: {
            farmer: {
              select: { id: true, farmName: true, city: true, state: true },
            },
            items: true,
          },
        },
        items: true,
        payments: {
          select: SAFE_PAYMENT_SELECT,
          orderBy: { attemptNumber: 'asc' },
        },
        refunds: {
          orderBy: { createdAt: 'desc' },
        },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
        },
        delivery: {
          include: { pickupStops: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    if (actor.role === UserRole.FARMER) {
      return orders.map((order) => ({
        ...order,
        items: order.farmerOrders.flatMap((fo) => fo.items),
        payments: [],
        refunds: [],
      }));
    }

    return orders;
  }

  async getOrderById(id: string, actor?: AuthenticatedUser) {
    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        farmerOrders: {
          include: {
            farmer: {
              select: {
                id: true,
                userId: true,
                farmName: true,
                city: true,
                state: true,
              },
            },
            items: true,
            pickupStop: true,
          },
        },
        items: true,
        payments: {
          select: SAFE_PAYMENT_SELECT,
          orderBy: { attemptNumber: 'asc' },
        },
        refunds: {
          orderBy: { createdAt: 'desc' },
        },
        statusHistory: {
          orderBy: { createdAt: 'asc' },
        },
        delivery: {
          include: {
            pickupStops: { orderBy: { stopSequence: 'asc' } },
            deliveryPartner: {
              select: {
                id: true,
                vehicleType: true,
                serviceArea: true,
                isVerified: true,
                user: { select: { id: true, fullName: true, phone: true } },
              },
            },
          },
        },
      },
    });
    if (!order) {
      throw new NotFoundException(`Order ${id} not found.`);
    }

    if (actor) {
      if (
        actor.role === UserRole.CUSTOMER &&
        order.customerId !== actor.userId
      ) {
        throw new ForbiddenException('Access denied to this order.');
      }
      if (actor.role === UserRole.FARMER) {
        const ownFarmerOrders = order.farmerOrders.filter(
          (fo) => fo.farmer.userId === actor.userId,
        );
        if (ownFarmerOrders.length === 0) {
          throw new ForbiddenException('Access denied to this order.');
        }
        return {
          ...order,
          farmerOrders: ownFarmerOrders,
          items: ownFarmerOrders.flatMap((fo) => fo.items),
          payments: [],
          refunds: [],
          delivery: order.delivery
            ? { ...order.delivery, deliveryOtpHash: undefined }
            : null,
        };
      }
    }

    let customerOtp: string | undefined;
    if (
      actor?.role === UserRole.CUSTOMER &&
      order.delivery?.status === 'OUT_FOR_DELIVERY'
    ) {
      const otpNotif = await this.prisma.notificationEvent.findFirst({
        where: {
          recipientUserId: actor.userId,
          referenceId: order.id,
          eventType: 'CUSTOMER_DELIVERY_OTP',
        },
        orderBy: { createdAt: 'desc' },
      });
      const meta = otpNotif?.metadata as Record<string, unknown> | null;
      if (meta && typeof meta.otp === 'string') {
        customerOtp = meta.otp;
      }
    }

    return {
      ...order,
      delivery: order.delivery
        ? {
            ...order.delivery,
            deliveryOtpHash: undefined,
            ...(customerOtp ? { customerOtp } : {}),
          }
        : null,
    };
  }

  async listFarmerOrders(
    actor: AuthenticatedUser,
    status?: FarmerOrderStatus,
  ) {
    const farmer = await this.prisma.farmerProfile.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!farmer && actor.role === UserRole.FARMER) {
      throw new ForbiddenException('Farmer profile not found.');
    }

    return this.prisma.farmerOrder.findMany({
      where: {
        ...(farmer ? { farmerId: farmer.id } : {}),
        ...(status ? { status } : {}),
      },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            shippingLabel: true,
            shippingCity: true,
            shippingState: true,
            shippingPostalCode: true,
            notes: true,
            createdAt: true,
            payments: {
              select: {
                method: true,
                status: true,
                amountInr: true,
                paidAt: true,
              },
              orderBy: { attemptNumber: 'desc' },
              take: 1,
            },
          },
        },
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        pickupStop: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getFarmerOrderById(farmerOrderId: string, actor: AuthenticatedUser) {
    const farmerOrder = await this.prisma.farmerOrder.findUnique({
      where: { id: farmerOrderId },
      include: {
        farmer: {
          select: { id: true, userId: true, farmName: true, city: true, state: true },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            shippingLabel: true,
            shippingRecipientName: true,
            shippingCity: true,
            shippingState: true,
            shippingPostalCode: true,
            notes: true,
            createdAt: true,
            payments: {
              select: {
                method: true,
                status: true,
                amountInr: true,
                paidAt: true,
              },
              orderBy: { attemptNumber: 'desc' },
              take: 1,
            },
          },
        },
        items: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
        pickupStop: true,
      },
    });
    if (!farmerOrder) {
      throw new NotFoundException(`Farmer order ${farmerOrderId} not found.`);
    }

    if (
      actor.role === UserRole.FARMER &&
      farmerOrder.farmer.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Farmers can only view their own farmer orders.',
      );
    }

    return farmerOrder;
  }

  async createOrder(
    dto: CreateOrderDto,
    actor: AuthenticatedUser,
    headerIdempotencyKey?: string,
  ) {
    if (dto.customerId && dto.customerId !== actor.userId) {
      throw new ForbiddenException(
        'Cannot create an order for another customer.',
      );
    }

    const paymentMethod = dto.paymentMethod ?? PaymentMethod.COD;
    if (!this.paymentsService.isMethodEnabled(paymentMethod)) {
      throw new BadRequestException(
        `Payment method ${paymentMethod} is not currently enabled.`,
      );
    }

    const customerId = actor.userId;
    const effectiveKey =
      dto.idempotencyKey?.trim() || headerIdempotencyKey?.trim() || undefined;

    if (effectiveKey) {
      const existingOrder = await this.prisma.order.findUnique({
        where: { idempotencyKey: effectiveKey },
        include: {
          farmerOrders: {
            include: {
              farmer: {
                select: { id: true, farmName: true, city: true, state: true },
              },
              items: true,
            },
          },
          items: true,
          payments: {
            select: SAFE_PAYMENT_SELECT,
            orderBy: { attemptNumber: 'asc' },
          },
          statusHistory: { orderBy: { createdAt: 'asc' } },
          refunds: true,
        },
      });
      if (existingOrder) {
        if (existingOrder.customerId !== customerId) {
          throw new ForbiddenException(
            'Idempotency key belongs to another customer.',
          );
        }
        return existingOrder;
      }
    }

    // Deduplicate identical produceItemId lines before atomic stock reservation
    const mergedQuantities = new Map<string, Prisma.Decimal>();
    for (const item of dto.items) {
      const qty = new Prisma.Decimal(item.quantity).toDecimalPlaces(2);
      const prev = mergedQuantities.get(item.produceItemId) ?? ZERO_DECIMAL;
      mergedQuantities.set(item.produceItemId, prev.add(qty).toDecimalPlaces(2));
    }

    const createdResult = await this.prisma.$transaction(async (tx) => {
      const address = await tx.address.findFirst({
        where: {
          id: dto.addressId,
          userId: customerId,
          isArchived: false,
        },
      });
      if (!address) {
        throw new BadRequestException(
          'Active delivery address does not belong to the specified customer.',
        );
      }

      const produceIds = Array.from(mergedQuantities.keys());
      const produceRows = await tx.produceItem.findMany({
        where: { id: { in: produceIds } },
        include: {
          quantityOptions: { where: { isEnabled: true } },
        },
      });
      const produceMap = new Map(produceRows.map((row) => [row.id, row]));

      let subtotal = ZERO_DECIMAL;
      let productDiscountTotalPaise = 0;
      const pricedCouponItems: PricedLineItem[] = [];
      const stockReservations: Array<{
        produceItemId: string;
        farmerId: string;
        previousQty: Prisma.Decimal;
        deltaQty: Prisma.Decimal;
        newQty: Prisma.Decimal;
      }> = [];
      const farmerGroups = new Map<
        string,
        {
          subtotal: Prisma.Decimal;
          items: Array<{
            produceItemId: string;
            farmerId: string;
            produceNameSnapshot: string;
            unitSnapshot: ProduceUnit;
            unitPriceInr: Prisma.Decimal;
            quantity: Prisma.Decimal;
            lineTotalInr: Prisma.Decimal;
          }>;
        }
      >();

      for (const [produceItemId, requestedQty] of mergedQuantities.entries()) {
        const produce = produceMap.get(produceItemId);
        if (!produce || !produce.isAvailable || produce.isDeleted) {
          throw new BadRequestException(
            `Produce item ${produceItemId} is unavailable.`,
          );
        }

        if (produce.minOrderQty && requestedQty.lt(produce.minOrderQty)) {
          throw new BadRequestException(
            `Minimum order quantity for ${produce.name} is ${produce.minOrderQty.toString()} ${produce.unit}.`,
          );
        }

        if (produce.maxOrderQty && requestedQty.gt(produce.maxOrderQty)) {
          throw new BadRequestException(
            `Maximum order quantity for ${produce.name} is ${produce.maxOrderQty.toString()} ${produce.unit}.`,
          );
        }

        const updated = await tx.produceItem.updateMany({
          where: {
            id: produce.id,
            isAvailable: true,
            isDeleted: false,
            availableQty: { gte: requestedQty },
          },
          data: {
            availableQty: { decrement: requestedQty },
          },
        });

        if (updated.count !== 1) {
          throw new BadRequestException(
            `Insufficient stock for ${produce.name}.`,
          );
        }

        const discountPct = Number(produce.discountPercent ?? 0);
        const qtyNum = Number(requestedQty);
        const matchedOpt = produce.quantityOptions.find(
          (o) =>
            Math.abs(Number(o.quantityInBaseUnits) - qtyNum) < 0.001 &&
            o.customPriceInr !== null &&
            Number(o.customPriceInr) > 0,
        );
        const baseUnitPaise = rupeesToPaise(produce.priceInr);
        const lineMrpPaise = matchedOpt
          ? rupeesToPaise(matchedOpt.customPriceInr)
          : Math.round(baseUnitPaise * qtyNum);
        const lineEffectivePaise = Math.round(
          (lineMrpPaise * (100 - Math.max(0, Math.min(100, discountPct)))) / 100,
        );
        const lineProductDiscountPaise = Math.max(
          0,
          lineMrpPaise - lineEffectivePaise,
        );
        productDiscountTotalPaise += lineProductDiscountPaise;

        const lineTotal = new Prisma.Decimal(
          paiseToRupeesString(lineEffectivePaise),
        );
        const unitPrice = lineTotal.div(requestedQty).toDecimalPlaces(2);
        subtotal = subtotal.add(lineTotal).toDecimalPlaces(2);

        pricedCouponItems.push({
          produceItemId: produce.id,
          category: produce.category,
          quantity: qtyNum,
          baseUnitPricePaise: baseUnitPaise,
          effectiveUnitPricePaise:
            qtyNum > 0 ? Math.round(lineEffectivePaise / qtyNum) : baseUnitPaise,
          lineMrpPaise,
          lineEffectivePaise,
          productDiscountPaise: lineProductDiscountPaise,
        });

        const refreshed = await tx.produceItem.findUniqueOrThrow({
          where: { id: produce.id },
          select: { availableQty: true },
        });
        const nextQty = new Prisma.Decimal(refreshed.availableQty).toDecimalPlaces(2);
        stockReservations.push({
          produceItemId: produce.id,
          farmerId: produce.farmerId,
          previousQty: nextQty.add(requestedQty).toDecimalPlaces(2),
          deltaQty: requestedQty.neg(),
          newQty: nextQty,
        });

        const group = farmerGroups.get(produce.farmerId) ?? {
          subtotal: ZERO_DECIMAL,
          items: [],
        };

        group.subtotal = group.subtotal.add(lineTotal).toDecimalPlaces(2);
        group.items.push({
          produceItemId: produce.id,
          farmerId: produce.farmerId,
          produceNameSnapshot: produce.name,
          unitSnapshot: produce.unit,
          unitPriceInr: unitPrice,
          quantity: requestedQty,
          lineTotalInr: lineTotal,
        });
        farmerGroups.set(produce.farmerId, group);
      }

      // Multi-farm subtotal reconciliation check
      let reconciledFarmerSum = ZERO_DECIMAL;
      for (const group of farmerGroups.values()) {
        reconciledFarmerSum = reconciledFarmerSum
          .add(group.subtotal)
          .toDecimalPlaces(2);
      }
      if (!reconciledFarmerSum.eq(subtotal)) {
        throw new BadRequestException(
          'Multi-farm subtotal reconciliation mismatch.',
        );
      }

      const orderNumber = generateOrderNumber('FRM');
      let deliveryFeePaise = rupeesToPaise(DEFAULT_DELIVERY_FEE_INR);
      let couponDiscountPaise = 0;
      let freeDeliveryApplied = false;
      let appliedCouponId: string | null = null;
      let appliedCouponCode: string | null = null;
      let appliedCouponSnapshot: Prisma.InputJsonValue | undefined;

      if (dto.couponCode?.trim()) {
        if (!this.couponsService) {
          throw new BadRequestException('Coupon system is currently unavailable.');
        }
        const evalRes = await this.couponsService.evaluateCoupon({
          code: dto.couponCode,
          customerId,
          items: pricedCouponItems,
          deliveryFeePaise,
          db: tx,
        });
        if (!evalRes.eligible || !evalRes.couponId) {
          throw new BadRequestException(
            evalRes.reason || 'Coupon is not valid for this order.',
          );
        }
        couponDiscountPaise = evalRes.couponDiscountPaise;
        deliveryFeePaise = evalRes.deliveryFeePaise;
        freeDeliveryApplied = evalRes.freeDeliveryApplied;
        appliedCouponId = evalRes.couponId;
        appliedCouponCode = evalRes.code;
        appliedCouponSnapshot = evalRes.snapshot;
      }

      const finalDeliveryFee = new Prisma.Decimal(
        paiseToRupeesString(deliveryFeePaise),
      );
      const couponDiscountInr = new Prisma.Decimal(
        paiseToRupeesString(couponDiscountPaise),
      );
      const productDiscountInr = new Prisma.Decimal(
        paiseToRupeesString(productDiscountTotalPaise),
      );
      const discountInr = couponDiscountInr;
      const total = subtotal
        .add(finalDeliveryFee)
        .sub(discountInr)
        .toDecimalPlaces(2);

      const createdOrder = await tx.order.create({
        data: {
          orderNumber,
          customerId,
          addressId: address.id,
          shippingLabel: address.label,
          shippingRecipientName: address.recipientName,
          shippingPhone: address.phone,
          shippingStreet: address.street,
          shippingCity: address.city,
          shippingState: address.state,
          shippingPostalCode: address.postalCode,
          ...(address.latitude !== null
            ? { shippingLatitude: address.latitude }
            : {}),
          ...(address.longitude !== null
            ? { shippingLongitude: address.longitude }
            : {}),
          subtotalInr: subtotal,
          deliveryFeeInr: finalDeliveryFee,
          discountInr,
          productDiscountInr,
          couponDiscountInr,
          freeDeliveryApplied,
          ...(appliedCouponId ? { couponId: appliedCouponId } : {}),
          ...(appliedCouponCode ? { couponCode: appliedCouponCode } : {}),
          ...(appliedCouponSnapshot ? { couponSnapshot: appliedCouponSnapshot } : {}),
          totalInr: total,
          ...(effectiveKey ? { idempotencyKey: effectiveKey } : {}),
          notes: dto.notes?.trim(),
        },
      });

      if (appliedCouponId && this.couponsService) {
        await this.couponsService.consumeCouponInTransaction({
          tx,
          couponId: appliedCouponId,
          orderId: createdOrder.id,
          customerId,
          discountAmountPaise: couponDiscountPaise,
          orderSubtotalPaise: rupeesToPaise(subtotal),
        });
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: createdOrder.id,
          fromStatus: null,
          toStatus: OrderStatus.PENDING,
          actorId: customerId,
          actorRole: UserRole.CUSTOMER,
          reason: 'Order created at checkout',
        },
      });

      if (stockReservations.length > 0) {
        await tx.produceStockLog.createMany({
          data: stockReservations.map((entry) => ({
            produceItemId: entry.produceItemId,
            farmerId: entry.farmerId,
            previousQty: entry.previousQty,
            deltaQty: entry.deltaQty,
            newQty: entry.newQty,
            reason: `Reserved for order ${orderNumber}`,
            actorId: customerId,
            orderId: createdOrder.id,
          })),
        });
      }

      let farmerIdx = 1;
      for (const [farmerId, group] of farmerGroups.entries()) {
        const farmerOrder = await tx.farmerOrder.create({
          data: {
            orderId: createdOrder.id,
            farmerId,
            farmerOrderNumber: `${orderNumber}-F${farmerIdx}`,
            subtotalInr: group.subtotal,
          },
        });
        farmerIdx += 1;

        await tx.orderItem.createMany({
          data: group.items.map((item) => ({
            ...item,
            orderId: createdOrder.id,
            farmerOrderId: farmerOrder.id,
          })),
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: createdOrder.id,
            farmerOrderId: farmerOrder.id,
            fromStatus: null,
            toStatus: FarmerOrderStatus.PENDING,
            actorId: customerId,
            actorRole: UserRole.CUSTOMER,
            reason: 'Farmer sub-order created',
          },
        });
      }

      const initialPayment = await tx.payment.create({
        data: {
          orderId: createdOrder.id,
          method: paymentMethod,
          status: PaymentStatus.PENDING,
          amountInr: total,
          gatewayName:
            paymentMethod === PaymentMethod.UPI ? 'UPI_QR' : 'CASH_ON_DELIVERY',
        },
      });

      await tx.paymentStatusHistory.create({
        data: {
          paymentId: initialPayment.id,
          fromStatus: null,
          toStatus: PaymentStatus.PENDING,
          source: 'ORDER_CREATE',
          actorId: customerId,
          reason:
            paymentMethod === PaymentMethod.UPI
              ? 'UPI QR Code payment selected'
              : 'Cash on Delivery selected',
        },
      });

      if (dto.clearCart !== false) {
        await tx.cartItem.deleteMany({
          where: { customerId },
        });
      }

      if (this.notifications) {
        await this.notifications.emitToAdmins(
          {
            eventType: 'ADMIN_NEW_ORDER',
            title: `New ${paymentMethod} Order ${orderNumber}`,
            message: `Customer order ${orderNumber} placed for ₹${total.toFixed(2)} across ${farmerGroups.size} farm(s).`,
            referenceType: 'Order',
            referenceId: createdOrder.id,
          },
          tx,
        );

        for (const reservation of stockReservations) {
          const itemMeta = produceMap.get(reservation.produceItemId);
          if (
            itemMeta &&
            reservation.newQty.lte(itemMeta.lowStockThreshold)
          ) {
            await this.notifications.emitToAdmins(
              {
                eventType: 'ADMIN_LOW_INVENTORY',
                title: `Low Stock Alert: ${itemMeta.name}`,
                message: `${itemMeta.name} stock dropped to ${reservation.newQty.toFixed(2)} ${itemMeta.unit} (threshold ${itemMeta.lowStockThreshold.toFixed(2)}).`,
                referenceType: 'ProduceItem',
                referenceId: itemMeta.id,
              },
              tx,
            );
          }
        }
      }

      return tx.order.findUniqueOrThrow({
        where: { id: createdOrder.id },
        include: {
          farmerOrders: {
            include: {
              farmer: {
                select: {
                  id: true,
                  userId: true,
                  farmName: true,
                  city: true,
                  state: true,
                },
              },
              items: true,
            },
          },
          items: true,
          payments: { select: SAFE_PAYMENT_SELECT },
          statusHistory: { orderBy: { createdAt: 'asc' } },
          refunds: true,
        },
      });
    });

    const farmerUserIds = Array.from(
      new Set(createdResult.farmerOrders.map((fo) => fo.farmer.userId)),
    );

    if (this.notifications) {
      await this.notifications.emitAndDispatch({
        recipientUserId: customerId,
        eventType: 'CUSTOMER_ORDER_CONFIRMED',
        category: 'ORDER',
        dedupeKey: `order-confirmed-${createdResult.id}`,
        title: `Order ${createdResult.orderNumber} Placed`,
        message: `Your COD order ${createdResult.orderNumber} (${createdResult.farmerOrders.length} farm(s)) for ₹${Number(createdResult.totalInr).toFixed(2)} has been received.`,
        referenceType: 'Order',
        referenceId: createdResult.id,
        channels: [
          NotificationChannel.PUSH,
          NotificationChannel.EMAIL,
          NotificationChannel.SMS,
        ],
      });

      for (const fo of createdResult.farmerOrders) {
        await this.notifications.emitAndDispatch({
          recipientUserId: fo.farmer.userId,
          eventType: 'FARMER_NEW_ORDER',
          category: 'ORDER',
          dedupeKey: `farmer-new-order-${fo.id}`,
          title: `New Farm Order ${fo.farmerOrderNumber}`,
          message: `You received a new COD sub-order (${fo.items.length} item(s), ₹${Number(fo.subtotalInr).toFixed(2)}) for ${fo.farmer.farmName}.`,
          referenceType: 'FarmerOrder',
          referenceId: fo.id,
          channels: [NotificationChannel.PUSH, NotificationChannel.EMAIL],
        });
      }
    }

    if (this.realtime) {
      this.realtime.publishOrderEvent({
        type: 'ORDER_CREATED',
        orderId: createdResult.id,
        orderNumber: createdResult.orderNumber,
        orderStatus: createdResult.status,
        customerId: createdResult.customerId,
        farmerUserIds,
        timestamp: new Date().toISOString(),
      });
    }

    return createdResult;
  }

  async cancelOrder(
    id: string,
    dto: CancelOrderDto,
    actor: AuthenticatedUser,
    ipAddress?: string,
  ) {
    if (
      actor.role !== UserRole.CUSTOMER &&
      actor.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException(
        'Only customers or administrators can cancel an order.',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id },
      include: {
        farmerOrders: { include: { items: true } },
        payments: {
          include: { refunds: true },
          orderBy: { attemptNumber: 'desc' },
        },
        delivery: true,
      },
    });
    if (!order) {
      throw new NotFoundException(`Order ${id} not found.`);
    }

    if (
      actor.role === UserRole.CUSTOMER &&
      order.customerId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Customers can only cancel their own orders.',
      );
    }

    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException('Order is already cancelled.');
    }

    if (order.status === OrderStatus.DELIVERED) {
      throw new BadRequestException('Delivered orders cannot be cancelled.');
    }

    if (
      actor.role === UserRole.CUSTOMER &&
      order.status === OrderStatus.OUT_FOR_DELIVERY
    ) {
      throw new BadRequestException(
        'Orders already out for delivery cannot be cancelled directly.',
      );
    }

    const reason =
      dto.reason?.trim() ||
      (actor.role === UserRole.ADMIN
        ? 'Cancelled by administrator'
        : 'Cancelled by customer');

      const cancelledResult = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const freshOrder = await tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          farmerOrders: { include: { items: true } },
          payments: {
            include: { refunds: true },
            orderBy: { attemptNumber: 'desc' },
          },
          delivery: true,
        },
      });

      const claimed = await tx.order.updateMany({
        where: {
          id: order.id,
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.DELIVERED] },
          ...(actor.role === UserRole.CUSTOMER
            ? { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.DELIVERED, OrderStatus.OUT_FOR_DELIVERY] } }
            : {}),
        },
        data: {
          status: OrderStatus.CANCELLED,
          cancelledAt: now,
          cancellationReason: reason,
          ...(freshOrder.inventoryReleasedAt === null
            ? { inventoryReleasedAt: now }
            : {}),
        },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException(
          'Order can no longer be cancelled in its current state.',
        );
      }

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: freshOrder.status,
          toStatus: OrderStatus.CANCELLED,
          actorId: actor.userId,
          actorRole: actor.role,
          reason,
        },
      });

      for (const fo of freshOrder.farmerOrders) {
        if (
          fo.status !== FarmerOrderStatus.CANCELLED &&
          fo.status !== FarmerOrderStatus.REJECTED
        ) {
          await tx.farmerOrder.update({
            where: { id: fo.id },
            data: {
              status: FarmerOrderStatus.CANCELLED,
              cancelledAt: now,
              cancellationReason: reason,
            },
          });

          await tx.orderStatusHistory.create({
            data: {
              orderId: order.id,
              farmerOrderId: fo.id,
              fromStatus: fo.status,
              toStatus: FarmerOrderStatus.CANCELLED,
              actorId: actor.userId,
              actorRole: actor.role,
              reason,
            },
          });

          if (freshOrder.inventoryReleasedAt === null) {
            for (const item of fo.items) {
              const restored = await tx.produceItem.update({
                where: { id: item.produceItemId },
                data: {
                  availableQty: { increment: item.quantity },
                },
              });
              const restoredNewQty = new Prisma.Decimal(restored.availableQty);
              const restoredPrevQty = restoredNewQty
                .sub(item.quantity)
                .toDecimalPlaces(2);
              await tx.produceStockLog.create({
                data: {
                  produceItemId: item.produceItemId,
                  farmerId: item.farmerId,
                  previousQty: restoredPrevQty,
                  deltaQty: item.quantity,
                  newQty: restoredNewQty,
                  reason: `Restored on order ${order.orderNumber} cancellation`,
                  actorId: actor.userId,
                  orderId: order.id,
                },
              });
            }
          }
        }
      }

      if (this.couponsService) {
        await this.couponsService.restoreCouponForCancelledOrder(
          tx,
          order.id,
          reason,
        );
      }

      if (
        freshOrder.delivery &&
        freshOrder.delivery.status !== DeliveryStatus.DELIVERED &&
        freshOrder.delivery.status !== DeliveryStatus.CANCELLED
      ) {
        await tx.deliveryAssignment.update({
          where: { id: freshOrder.delivery.id },
          data: { status: DeliveryStatus.CANCELLED },
        });
      }

      for (const payment of order.payments) {
        if (
          payment.status === PaymentStatus.PAID ||
          payment.status === PaymentStatus.AUTHORIZED
        ) {
          const alreadyRefunded = payment.refunds
            .filter(
              (r) =>
                r.status === RefundStatus.PROCESSED ||
                r.status === RefundStatus.PROCESSING ||
                r.status === RefundStatus.REQUESTED,
            )
            .reduce(
              (sum, r) => sum.add(r.amountInr).toDecimalPlaces(2),
              ZERO_DECIMAL,
            );

          const refundable = new Prisma.Decimal(payment.amountInr)
            .sub(alreadyRefunded)
            .toDecimalPlaces(2);

          if (refundable.gt(0)) {
            const isPartial = alreadyRefunded.gt(0);
            await tx.refund.create({
              data: {
                paymentId: payment.id,
                orderId: order.id,
                amountInr: refundable,
                currency: payment.currency,
                isPartial,
                status: RefundStatus.REQUESTED,
                reason,
                requestedById: actor.userId,
              },
            });

            await tx.payment.update({
              where: { id: payment.id },
              data: { status: PaymentStatus.REFUND_PENDING },
            });

            await tx.paymentStatusHistory.create({
              data: {
                paymentId: payment.id,
                fromStatus: payment.status,
                toStatus: PaymentStatus.REFUND_PENDING,
                source: 'ORDER_CANCELLED',
                actorId: actor.userId,
                reason: `Refund of ${refundable.toFixed(2)} INR requested upon order cancellation`,
              },
            });
          }
        } else if (
          payment.status === PaymentStatus.PENDING ||
          payment.status === PaymentStatus.FAILED
        ) {
          await tx.payment.update({
            where: { id: payment.id },
            data: { status: PaymentStatus.CANCELLED },
          });

          await tx.paymentStatusHistory.create({
            data: {
              paymentId: payment.id,
              fromStatus: payment.status,
              toStatus: PaymentStatus.CANCELLED,
              source: 'ORDER_CANCELLED',
              actorId: actor.userId,
              reason:
                payment.method === PaymentMethod.COD
                  ? 'COD payment cancelled with order'
                  : 'Unpaid online payment cancelled with order',
            },
          });
        }
      }

      if (actor.role === UserRole.ADMIN) {
        await tx.adminAuditLog.create({
          data: {
            adminUserId: actor.userId,
            action: 'ORDER_CANCELLED',
            resourceType: 'Order',
            resourceId: order.id,
            ipAddress,
            metadata: { reason },
          },
        });
      }

      return tx.order.findUniqueOrThrow({
        where: { id: order.id },
        include: {
          farmerOrders: {
            include: {
              farmer: {
                select: {
                  id: true,
                  userId: true,
                  farmName: true,
                  city: true,
                  state: true,
                },
              },
              items: true,
            },
          },
          items: true,
          payments: { select: SAFE_PAYMENT_SELECT },
          refunds: { orderBy: { createdAt: 'desc' } },
          statusHistory: { orderBy: { createdAt: 'asc' } },
        },
      });
    });

    if (this.realtime) {
      this.realtime.publishOrderEvent({
        type: 'ORDER_CANCELLED',
        orderId: cancelledResult.id,
        orderNumber: cancelledResult.orderNumber,
        orderStatus: cancelledResult.status,
        customerId: cancelledResult.customerId,
        farmerUserIds: cancelledResult.farmerOrders.map(
          (fo) => fo.farmer.userId,
        ),
        timestamp: new Date().toISOString(),
      });
    }

    return cancelledResult;
  }

  async updateFarmerOrderStatus(
    farmerOrderId: string,
    dto: UpdateFarmerOrderStatusDto,
    actor: AuthenticatedUser,
  ) {
    const farmerOrder = await this.prisma.farmerOrder.findUnique({
      where: { id: farmerOrderId },
      include: {
        farmer: { select: { id: true, userId: true, farmName: true } },
        items: true,
        order: {
          include: {
            farmerOrders: true,
            payments: { include: { refunds: true } },
          },
        },
      },
    });
    if (!farmerOrder) {
      throw new NotFoundException(`Farmer order ${farmerOrderId} not found.`);
    }

    if (
      actor.role === UserRole.FARMER &&
      farmerOrder.farmer.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Farmers can only manage their own farmer orders.',
      );
    }

    if (farmerOrder.order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException(
        'Cannot update sub-order of a cancelled parent order.',
      );
    }

    const allowedNext = ALLOWED_FARMER_TRANSITIONS[farmerOrder.status] ?? [];
    if (!allowedNext.includes(dto.status)) {
      throw new BadRequestException(
        `Invalid farmer order transition from ${farmerOrder.status} to ${dto.status}.`,
      );
    }

    if (dto.status === FarmerOrderStatus.REJECTED && !dto.reason?.trim()) {
      throw new BadRequestException(
        'A rejection reason is required when rejecting a farmer order.',
      );
    }

    // Online-paid orders require verified payment before a farmer can confirm preparation
    const hasCod = farmerOrder.order.payments.some(
      (p) => p.method === PaymentMethod.COD,
    );
    const hasPaidOnline = farmerOrder.order.payments.some(
      (p) => p.status === PaymentStatus.PAID,
    );
    if (
      dto.status === FarmerOrderStatus.CONFIRMED &&
      !hasCod &&
      !hasPaidOnline
    ) {
      throw new BadRequestException(
        'Cannot confirm online-payment order before customer payment is verified.',
      );
    }

    const txOutcome = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const freshFo = await tx.farmerOrder.findUniqueOrThrow({
        where: { id: farmerOrder.id },
        include: {
          items: true,
          order: {
            include: {
              farmerOrders: true,
              payments: { include: { refunds: true } },
              delivery: true,
            },
          },
        },
      });

      if (freshFo.order.status === OrderStatus.CANCELLED) {
        throw new BadRequestException(
          'Cannot update sub-order of a cancelled parent order.',
        );
      }

      const freshAllowed = ALLOWED_FARMER_TRANSITIONS[freshFo.status] ?? [];
      if (!freshAllowed.includes(dto.status)) {
        throw new BadRequestException(
          `Invalid farmer order transition from ${freshFo.status} to ${dto.status}.`,
        );
      }

      const claimedSub = await tx.farmerOrder.updateMany({
        where: { id: farmerOrder.id, status: freshFo.status },
        data: {
          status: dto.status,
          ...(dto.status === FarmerOrderStatus.CONFIRMED
            ? { confirmedAt: now }
            : {}),
          ...(dto.status === FarmerOrderStatus.PACKED ? { packedAt: now } : {}),
          ...(dto.status === FarmerOrderStatus.READY_FOR_PICKUP
            ? { readyForPickupAt: now }
            : {}),
          ...(dto.status === FarmerOrderStatus.REJECTED
            ? {
                rejectedAt: now,
                rejectionReason: dto.reason?.trim(),
              }
            : {}),
          ...(dto.status === FarmerOrderStatus.CANCELLED
            ? {
                cancelledAt: now,
                cancellationReason: dto.reason?.trim() ?? 'Sub-order cancelled',
              }
            : {}),
        },
      });
      if (claimedSub.count !== 1) {
        throw new BadRequestException(
          'Sub-order was concurrently modified. Please refresh and try again.',
        );
      }

      const updatedSub = await tx.farmerOrder.findUniqueOrThrow({
        where: { id: farmerOrder.id },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: freshFo.orderId,
          farmerOrderId: freshFo.id,
          fromStatus: freshFo.status,
          toStatus: dto.status,
          actorId: actor.userId,
          actorRole: actor.role,
          reason:
            dto.reason?.trim() ??
            `${farmerOrder.farmer.farmName} updated sub-order to ${dto.status}`,
        },
      });

      // Restore inventory for rejected/cancelled sub-order if parent inventory wasn't already released
      if (
        (dto.status === FarmerOrderStatus.REJECTED ||
          dto.status === FarmerOrderStatus.CANCELLED) &&
        freshFo.order.inventoryReleasedAt === null
      ) {
        for (const item of freshFo.items) {
          const restored = await tx.produceItem.update({
            where: { id: item.produceItemId },
            data: { availableQty: { increment: item.quantity } },
          });
          const restoredNewQty = new Prisma.Decimal(restored.availableQty);
          const restoredPrevQty = restoredNewQty
            .sub(item.quantity)
            .toDecimalPlaces(2);
          await tx.produceStockLog.create({
            data: {
              produceItemId: item.produceItemId,
              farmerId: item.farmerId,
              previousQty: restoredPrevQty,
              deltaQty: item.quantity,
              newQty: restoredNewQty,
              reason: `Restored after farmer ${dto.status.toLowerCase()} (${freshFo.farmerOrderNumber})`,
              actorId: actor.userId,
              orderId: freshFo.orderId,
            },
          });
        }
      }

      // Recompute parent order status based on all farmer sub-orders
      const siblings = freshFo.order.farmerOrders.map((fo) =>
        fo.id === freshFo.id ? { ...fo, status: dto.status } : fo,
      );
      const activeSiblings = siblings.filter(
        (fo) =>
          fo.status !== FarmerOrderStatus.CANCELLED &&
          fo.status !== FarmerOrderStatus.REJECTED,
      );

      let nextParentStatus: OrderStatus | null = null;
      if (activeSiblings.length === 0) {
        nextParentStatus = OrderStatus.CANCELLED;
      } else if (
        activeSiblings.every(
          (fo) =>
            fo.status === FarmerOrderStatus.PACKED ||
            fo.status === FarmerOrderStatus.READY_FOR_PICKUP ||
            fo.status === FarmerOrderStatus.PICKED_UP,
        ) &&
        (freshFo.order.status === OrderStatus.PENDING ||
          freshFo.order.status === OrderStatus.CONFIRMED)
      ) {
        nextParentStatus = OrderStatus.PACKED;
      } else if (
        activeSiblings.some(
          (fo) => fo.status === FarmerOrderStatus.CONFIRMED,
        ) &&
        freshFo.order.status === OrderStatus.PENDING
      ) {
        nextParentStatus = OrderStatus.CONFIRMED;
      }

      // Recalculate COD parent order totals on partial rejection/cancellation
      if (
        (dto.status === FarmerOrderStatus.REJECTED ||
          dto.status === FarmerOrderStatus.CANCELLED) &&
        activeSiblings.length > 0
      ) {
        const recalculatedSubtotal = activeSiblings
          .reduce(
            (sum, fo) => sum.add(fo.subtotalInr).toDecimalPlaces(2),
            ZERO_DECIMAL,
          )
          .toDecimalPlaces(2);
        const deliveryFee = new Prisma.Decimal(freshFo.order.deliveryFeeInr);
        const discount = new Prisma.Decimal(freshFo.order.discountInr ?? 0);
        const recalculatedTotal = Prisma.Decimal.max(
          ZERO_DECIMAL,
          recalculatedSubtotal.add(deliveryFee).sub(discount),
        ).toDecimalPlaces(2);

        await tx.order.update({
          where: { id: freshFo.orderId },
          data: {
            subtotalInr: recalculatedSubtotal,
            totalInr: recalculatedTotal,
          },
        });

        for (const p of freshFo.order.payments) {
          if (
            p.method === PaymentMethod.COD &&
            p.status === PaymentStatus.PENDING
          ) {
            await tx.payment.update({
              where: { id: p.id },
              data: { amountInr: recalculatedTotal },
            });
          }
        }
      }

      // Cancel delivery assignment & pending COD payments when all sub-orders are cancelled/rejected
      if (activeSiblings.length === 0) {
        if (
          freshFo.order.delivery &&
          freshFo.order.delivery.status !== DeliveryStatus.DELIVERED &&
          freshFo.order.delivery.status !== DeliveryStatus.CANCELLED
        ) {
          await tx.deliveryAssignment.update({
            where: { id: freshFo.order.delivery.id },
            data: { status: DeliveryStatus.CANCELLED },
          });
        }
        for (const p of freshFo.order.payments) {
          if (p.status === PaymentStatus.PENDING) {
            await tx.payment.update({
              where: { id: p.id },
              data: { status: PaymentStatus.CANCELLED },
            });
            await tx.paymentStatusHistory.create({
              data: {
                paymentId: p.id,
                fromStatus: p.status,
                toStatus: PaymentStatus.CANCELLED,
                source: 'ALL_SUBORDERS_CANCELLED',
                actorId: actor.userId,
                reason: 'All farmer sub-orders rejected or cancelled',
              },
            });
          }
        }
      }

      // If rejected & parent was PAID, queue refund request (full if all cancelled, else partial for this farm's subtotal)
      if (dto.status === FarmerOrderStatus.REJECTED && hasPaidOnline) {
        const paidPayment = freshFo.order.payments.find(
          (p) => p.status === PaymentStatus.PAID,
        );
        if (paidPayment) {
          const isFullCancel = activeSiblings.length === 0;
          const alreadyReserved = paidPayment.refunds
            .filter(
              (r) =>
                r.status !== RefundStatus.FAILED &&
                r.status !== RefundStatus.REJECTED,
            )
            .reduce(
              (sum, r) => sum.add(r.amountInr).toDecimalPlaces(2),
              ZERO_DECIMAL,
            );
          const remaining = new Prisma.Decimal(paidPayment.amountInr)
            .sub(alreadyReserved)
            .toDecimalPlaces(2);
          const refundAmt = isFullCancel
            ? remaining
            : Prisma.Decimal.min(
                new Prisma.Decimal(freshFo.subtotalInr),
                remaining,
              );

          if (refundAmt.gt(0)) {
            await tx.refund.create({
              data: {
                paymentId: paidPayment.id,
                orderId: freshFo.orderId,
                amountInr: refundAmt,
                currency: paidPayment.currency,
                isPartial: !isFullCancel,
                status: RefundStatus.REQUESTED,
                reason: `Farmer rejection (${farmerOrder.farmer.farmName}): ${dto.reason?.trim()}`,
                requestedById: actor.userId,
              },
            });

            if (isFullCancel) {
              await tx.payment.update({
                where: { id: paidPayment.id },
                data: { status: PaymentStatus.REFUND_PENDING },
              });
            }
          }
        }
      }

      if (nextParentStatus && nextParentStatus !== freshFo.order.status) {
        await tx.order.update({
          where: { id: freshFo.orderId },
          data: {
            status: nextParentStatus,
            ...(nextParentStatus === OrderStatus.CONFIRMED
              ? { confirmedAt: now }
              : {}),
            ...(nextParentStatus === OrderStatus.PACKED
              ? { packedAt: now }
              : {}),
            ...(nextParentStatus === OrderStatus.CANCELLED
              ? {
                  cancelledAt: now,
                  cancellationReason:
                    dto.reason?.trim() ??
                    'All farmer sub-orders rejected or cancelled',
                  inventoryReleasedAt: now,
                }
              : {}),
          },
        });

        await tx.orderStatusHistory.create({
          data: {
            orderId: freshFo.orderId,
            fromStatus: freshFo.order.status,
            toStatus: nextParentStatus,
            actorId: actor.userId,
            actorRole: actor.role,
            reason:
              nextParentStatus === OrderStatus.CANCELLED
                ? 'All farmer sub-orders rejected or cancelled'
                : `Reconciled from farmer sub-order (${dto.status})`,
          },
        });
      }

      return {
        updatedSub,
        effectiveParentStatus: nextParentStatus ?? freshFo.order.status,
      };
    });
    const updatedFarmerOrder = txOutcome.updatedSub;

    if (this.notifications) {
      const label =
        dto.status === FarmerOrderStatus.CONFIRMED
          ? 'accepted by the farm'
          : dto.status === FarmerOrderStatus.PACKED
            ? 'packed fresh'
            : dto.status === FarmerOrderStatus.READY_FOR_PICKUP
              ? 'ready for pickup'
              : dto.status === FarmerOrderStatus.REJECTED
                ? `declined (${dto.reason?.trim() ?? 'unavailable'})`
                : `updated to ${dto.status}`;

      await this.notifications.emitAndDispatch({
        recipientUserId: farmerOrder.order.customerId,
        eventType: 'FARMER_ORDER_STATUS_UPDATED',
        category: 'ORDER',
        dedupeKey: `fo-status-${farmerOrder.id}-${dto.status}`,
        title: `Farm Update: ${farmerOrder.farmer.farmName}`,
        message: `Items for ${farmerOrder.order.orderNumber} from ${farmerOrder.farmer.farmName} are ${label}.`,
        referenceType: 'Order',
        referenceId: farmerOrder.orderId,
        channels: [
          NotificationChannel.PUSH,
          NotificationChannel.EMAIL,
          ...(dto.status === FarmerOrderStatus.REJECTED ||
          dto.status === FarmerOrderStatus.READY_FOR_PICKUP
            ? [NotificationChannel.SMS]
            : []),
        ],
      });
    }

    if (this.realtime) {
      this.realtime.publishOrderEvent({
        type:
          dto.status === FarmerOrderStatus.READY_FOR_PICKUP
            ? 'DELIVERY_ORDER_AVAILABLE'
            : 'FARMER_ORDER_UPDATED',
        orderId: farmerOrder.orderId,
        orderNumber: farmerOrder.order.orderNumber,
        orderStatus: txOutcome.effectiveParentStatus,
        farmerOrderId: farmerOrder.id,
        farmerOrderStatus: dto.status,
        customerId: farmerOrder.order.customerId,
        farmerUserIds: [farmerOrder.farmer.userId],
        timestamp: new Date().toISOString(),
      });
    }

    return updatedFarmerOrder;
  }

  async updateOrderStatus(
    id: string,
    status: OrderStatus,
    actor: AuthenticatedUser,
    reason?: string,
  ) {
    if (actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Only administrators may update parent order status directly.',
      );
    }

    if (status === OrderStatus.CANCELLED) {
      return this.cancelOrder(id, { reason }, actor);
    }

    const order = await this.getOrderById(id, actor);

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.order.update({
        where: { id },
        data: {
          status,
          ...(status === OrderStatus.CONFIRMED
            ? { confirmedAt: new Date() }
            : {}),
          ...(status === OrderStatus.PACKED ? { packedAt: new Date() } : {}),
        },
      });

      if (order.status !== status) {
        await tx.orderStatusHistory.create({
          data: {
            orderId: id,
            fromStatus: order.status,
            toStatus: status,
            actorId: actor.userId,
            actorRole: actor.role,
            reason: reason?.trim() ?? `Order status changed to ${status}`,
          },
        });
      }

      return updated;
    });
  }
}
