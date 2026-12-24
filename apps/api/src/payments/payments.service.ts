import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
  UnauthorizedException,
} from '@nestjs/common';
import crypto from 'node:crypto';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../generated/prisma/enums.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import { CodPaymentProvider } from './cod-payment.provider.js';
import type {
  UpiWebhookDto,
  VerifyUpiPaymentAdminDto,
} from './dto/payment.dto.js';
import type {
  PaymentMethodDescriptor,
  PaymentProvider,
} from './payment-provider.interface.js';
import { UpiPaymentProvider } from './upi-payment.provider.js';

const SAFE_PAYMENT_SELECT = {
  id: true,
  orderId: true,
  method: true,
  status: true,
  amountInr: true,
  currency: true,
  attemptNumber: true,
  idempotencyKey: true,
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
  refunds: {
    orderBy: { createdAt: 'desc' as const },
  },
} satisfies Prisma.PaymentSelect;

@Injectable()
export class PaymentsService {
  private readonly providers: Map<PaymentMethod, PaymentProvider>;

  constructor(
    private readonly prisma: PrismaService,
    private readonly codProvider: CodPaymentProvider,
    @Optional() private readonly upiProvider?: UpiPaymentProvider,
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly realtime?: RealtimeService,
  ) {
    this.providers = new Map<PaymentMethod, PaymentProvider>([
      [this.codProvider.method, this.codProvider],
      ...(this.upiProvider
        ? [[this.upiProvider.method, this.upiProvider] as const]
        : []),
    ]);
  }

  private getUpiProvider(): UpiPaymentProvider {
    if (!this.upiProvider || !this.upiProvider.isEnabled()) {
      throw new BadRequestException(
        'UPI QR payment is not currently enabled on this server.',
      );
    }
    return this.upiProvider;
  }

  getSupportedMethods(): PaymentMethodDescriptor[] {
    return Array.from(this.providers.values()).map((provider) =>
      provider.describe(),
    );
  }

  isMethodEnabled(method: PaymentMethod): boolean {
    const provider = this.providers.get(method);
    return Boolean(provider?.describe().enabled);
  }

  async getOrderPayments(orderId: string, actor: AuthenticatedUser) {
    if (actor.role !== UserRole.CUSTOMER && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Only the owning customer or an administrator can access payment details.',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: { id: true, customerId: true },
    });
    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found.`);
    }

    if (
      actor.role === UserRole.CUSTOMER &&
      order.customerId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Customers cannot access payments belonging to another customer.',
      );
    }

    return this.prisma.payment.findMany({
      where: { orderId },
      select: SAFE_PAYMENT_SELECT,
      orderBy: { attemptNumber: 'asc' },
    });
  }

  async initiateUpiPayment(orderId: string, actor: AuthenticatedUser) {
    const upiProvider = this.getUpiProvider();

    if (actor.role !== UserRole.CUSTOMER && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Only the owning customer or an administrator can initiate UPI payment.',
      );
    }

    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payments: { orderBy: { attemptNumber: 'desc' } },
      },
    });
    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found.`);
    }
    if (
      actor.role === UserRole.CUSTOMER &&
      order.customerId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Customers cannot initiate payments for another customer order.',
      );
    }
    if (order.status === OrderStatus.CANCELLED) {
      throw new BadRequestException(
        'Cannot initiate payment for a cancelled order.',
      );
    }

    // Prevent duplicate payments once an order is already paid
    const paidPayment = order.payments.find(
      (p) => p.status === PaymentStatus.PAID,
    );
    if (paidPayment) {
      throw new ConflictException(
        'This order has already been paid. Duplicate payments are not allowed.',
      );
    }

    const now = new Date();
    const merchantVpa = upiProvider.getMerchantVpa()!;
    const merchantName = upiProvider.getMerchantName();

    // Reuse an active unexpired UPI QR request idempotently
    const activePendingUpi = order.payments.find(
      (p) =>
        p.method === PaymentMethod.UPI &&
        p.status === PaymentStatus.PENDING &&
        p.upiUri &&
        p.transactionRef &&
        p.expiresAt &&
        p.expiresAt > now,
    );
    if (activePendingUpi) {
      return {
        payment: await this.prisma.payment.findUniqueOrThrow({
          where: { id: activePendingUpi.id },
          select: SAFE_PAYMENT_SELECT,
        }),
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        merchantVpa,
        merchantName,
      };
    }

    const amountStr = order.totalInr.toFixed(2);
    const maxAttempt = order.payments.reduce(
      (max, p) => Math.max(max, p.attemptNumber),
      0,
    );

    // If order already has a blank PENDING UPI payment created during checkout, populate it
    const blankCheckoutUpi = order.payments.find(
      (p) =>
        p.method === PaymentMethod.UPI &&
        p.status === PaymentStatus.PENDING &&
        !p.upiUri &&
        !p.transactionRef,
    );

    const nextAttempt = blankCheckoutUpi
      ? blankCheckoutUpi.attemptNumber
      : maxAttempt + 1;
    const qrPayload = upiProvider.buildDynamicUpiRequest({
      orderNumber: order.orderNumber,
      amountInr: amountStr,
      attemptNumber: nextAttempt,
    });

    const resultPayment = await this.prisma.$transaction(async (tx) => {
      // Mark any stale expired PENDING UPI attempts cleanly as EXPIRED
      const stalePending = order.payments.filter(
        (p) =>
          p.method === PaymentMethod.UPI &&
          p.status === PaymentStatus.PENDING &&
          p.id !== blankCheckoutUpi?.id &&
          (!p.expiresAt || p.expiresAt <= now),
      );
      for (const stale of stalePending) {
        await tx.payment.update({
          where: { id: stale.id },
          data: {
            status: PaymentStatus.EXPIRED,
            failureReason: stale.failureReason || 'UPI QR payment request expired',
          },
        });
        await tx.paymentStatusHistory.create({
          data: {
            paymentId: stale.id,
            fromStatus: PaymentStatus.PENDING,
            toStatus: PaymentStatus.EXPIRED,
            source: 'UPI_EXPIRY',
            actorId: actor.userId,
            reason: 'Superseded by a new UPI QR payment attempt',
          },
        });
      }

      if (blankCheckoutUpi) {
        const updated = await tx.payment.update({
          where: { id: blankCheckoutUpi.id },
          data: {
            gatewayName: 'UPI_QR',
            transactionRef: qrPayload.transactionRef,
            upiUri: qrPayload.upiUri,
            expiresAt: qrPayload.expiresAt,
            amountInr: order.totalInr,
          },
          select: SAFE_PAYMENT_SELECT,
        });
        await tx.paymentStatusHistory.create({
          data: {
            paymentId: updated.id,
            fromStatus: PaymentStatus.PENDING,
            toStatus: PaymentStatus.PENDING,
            source: 'UPI_QR_INITIATED',
            actorId: actor.userId,
            reason: `Dynamic UPI QR generated (ref ${qrPayload.transactionRef})`,
          },
        });
        return updated;
      }

      const created = await tx.payment.create({
        data: {
          orderId: order.id,
          method: PaymentMethod.UPI,
          status: PaymentStatus.PENDING,
          amountInr: order.totalInr,
          attemptNumber: nextAttempt,
          gatewayName: 'UPI_QR',
          transactionRef: qrPayload.transactionRef,
          upiUri: qrPayload.upiUri,
          expiresAt: qrPayload.expiresAt,
        },
        select: SAFE_PAYMENT_SELECT,
      });

      await tx.paymentStatusHistory.create({
        data: {
          paymentId: created.id,
          fromStatus: null,
          toStatus: PaymentStatus.PENDING,
          source: 'UPI_QR_INITIATED',
          actorId: actor.userId,
          reason: `Dynamic UPI QR attempt #${nextAttempt} generated (ref ${qrPayload.transactionRef})`,
        },
      });

      return created;
    });

    return {
      payment: resultPayment,
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      merchantVpa,
      merchantName,
    };
  }

  async getUpiPaymentStatus(paymentId: string, actor: AuthenticatedUser) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            customerId: true,
            status: true,
            totalInr: true,
          },
        },
      },
    });
    if (!payment) {
      throw new NotFoundException(`Payment ${paymentId} not found.`);
    }

    if (
      actor.role !== UserRole.CUSTOMER &&
      actor.role !== UserRole.ADMIN
    ) {
      throw new ForbiddenException('Access denied to this payment.');
    }
    if (
      actor.role === UserRole.CUSTOMER &&
      payment.order.customerId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Customers cannot view payments belonging to another customer.',
      );
    }

    const now = new Date();
    if (
      payment.status === PaymentStatus.PENDING &&
      payment.expiresAt &&
      payment.expiresAt <= now
    ) {
      await this.prisma.$transaction(async (tx) => {
        const res = await tx.payment.updateMany({
          where: {
            id: payment.id,
            status: PaymentStatus.PENDING,
          },
          data: {
            status: PaymentStatus.EXPIRED,
            failureReason: 'UPI QR code expired before payment confirmation.',
          },
        });
        if (res.count === 1) {
          await tx.paymentStatusHistory.create({
            data: {
              paymentId: payment.id,
              fromStatus: PaymentStatus.PENDING,
              toStatus: PaymentStatus.EXPIRED,
              source: 'UPI_EXPIRY',
              reason: 'QR validity window elapsed',
            },
          });
        }
      });
    }

    const refreshed = await this.prisma.payment.findUniqueOrThrow({
      where: { id: payment.id },
      select: SAFE_PAYMENT_SELECT,
    });

    return {
      payment: refreshed,
      orderNumber: payment.order.orderNumber,
      orderStatus: payment.order.status,
      merchantVpa: this.upiProvider?.getMerchantVpa() ?? null,
      merchantName: this.upiProvider?.getMerchantName() ?? 'FARMORA',
    };
  }

  async handleUpiWebhook(
    rawBody: string,
    signature: string | undefined,
    dto: UpiWebhookDto,
  ) {
    const upiProvider = this.upiProvider;
    if (!upiProvider || !upiProvider.verifyWebhookSignature(rawBody, signature)) {
      throw new UnauthorizedException(
        'Invalid or missing UPI payment webhook signature.',
      );
    }

    const payloadHash = crypto
      .createHash('sha256')
      .update(rawBody)
      .digest('hex');

    // Replay protection via unique eventId
    const existingEvent = await this.prisma.paymentWebhookEvent.findUnique({
      where: { eventId: dto.eventId },
    });
    if (existingEvent) {
      return {
        received: true,
        deduplicated: true,
        eventId: dto.eventId,
      };
    }

    const payment = await this.prisma.payment.findUnique({
      where: { transactionRef: dto.transactionRef },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            customerId: true,
            status: true,
            totalInr: true,
            farmerOrders: {
              select: { farmer: { select: { userId: true } } },
            },
          },
        },
      },
    });
    if (!payment) {
      await this.prisma.paymentWebhookEvent.create({
        data: {
          eventId: dto.eventId,
          eventType: dto.eventType,
          gatewayPaymentId: dto.gatewayTransactionId,
          payloadHash,
          processed: false,
          processingError: `No payment found for transactionRef ${dto.transactionRef}`,
        },
      });
      throw new NotFoundException(
        `Payment for transactionRef ${dto.transactionRef} not found.`,
      );
    }

    const webhookAmount = new Prisma.Decimal(dto.amountInr).toDecimalPlaces(2);
    if (!webhookAmount.eq(payment.amountInr)) {
      await this.prisma.paymentWebhookEvent.create({
        data: {
          eventId: dto.eventId,
          eventType: dto.eventType,
          gatewayOrderId: payment.transactionRef,
          gatewayPaymentId: dto.gatewayTransactionId,
          payloadHash,
          processed: false,
          processingError: `Amount mismatch: expected ${payment.amountInr.toFixed(2)}, got ${webhookAmount.toFixed(2)}`,
        },
      });
      throw new BadRequestException(
        'Webhook payment amount does not match order total.',
      );
    }

    const nextStatus =
      dto.eventType === 'PAYMENT_SUCCEEDED'
        ? PaymentStatus.PAID
        : dto.eventType === 'PAYMENT_FAILED'
          ? PaymentStatus.FAILED
          : PaymentStatus.EXPIRED;

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.paymentWebhookEvent.create({
        data: {
          eventId: dto.eventId,
          eventType: dto.eventType,
          gatewayOrderId: payment.transactionRef,
          gatewayPaymentId: dto.gatewayTransactionId,
          payloadHash,
          processed: true,
          processedAt: now,
        },
      });

      // Never downgrade an already PAID payment on late/out-of-order callbacks
      if (payment.status === PaymentStatus.PAID) {
        return tx.payment.findUniqueOrThrow({
          where: { id: payment.id },
          select: SAFE_PAYMENT_SELECT,
        });
      }

      if (
        nextStatus === PaymentStatus.PAID &&
        dto.gatewayTransactionId
      ) {
        const duplicateTx = await tx.payment.findFirst({
          where: {
            gatewayTransactionId: dto.gatewayTransactionId,
            id: { not: payment.id },
          },
          select: { id: true },
        });
        if (duplicateTx) {
          throw new ConflictException(
            'Gateway transaction ID has already been used for another payment.',
          );
        }
      }

      const nextPayment = await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: nextStatus,
          ...(dto.gatewayTransactionId
            ? { gatewayTransactionId: dto.gatewayTransactionId }
            : {}),
          gatewaySignature: signature?.trim(),
          ...(nextStatus === PaymentStatus.PAID
            ? { paidAt: now, verifiedAt: now, failureReason: null }
            : {}),
          ...(nextStatus === PaymentStatus.FAILED
            ? { failureReason: dto.failureReason || 'UPI payment declined or failed.' }
            : {}),
          ...(nextStatus === PaymentStatus.EXPIRED
            ? { failureReason: dto.failureReason || 'UPI QR payment request expired.' }
            : {}),
          providerPayload: {
            eventId: dto.eventId,
            eventType: dto.eventType,
            occurredAt: dto.occurredAt ?? now.toISOString(),
          },
        },
        select: SAFE_PAYMENT_SELECT,
      });

      await tx.paymentStatusHistory.create({
        data: {
          paymentId: payment.id,
          fromStatus: payment.status,
          toStatus: nextStatus,
          source: 'UPI_WEBHOOK',
          reason:
            nextStatus === PaymentStatus.PAID
              ? `Verified UPI payment (ref ${dto.gatewayTransactionId ?? dto.transactionRef})`
              : dto.failureReason || `Webhook event ${dto.eventType}`,
        },
      });

      if (this.notifications && nextStatus === PaymentStatus.PAID) {
        await this.notifications.emit(
          {
            recipientUserId: payment.order.customerId,
            eventType: 'PAYMENT_VERIFIED_UPI',
            title: `Payment Received · ${payment.order.orderNumber}`,
            message: `Your UPI payment of ₹${payment.amountInr.toFixed(2)} has been verified successfully.`,
            referenceType: 'Order',
            referenceId: payment.order.id,
            dedupeKey: `upi-paid-${payment.id}`,
          },
          tx,
        );
        await this.notifications.emitToAdmins(
          {
            eventType: 'ADMIN_UPI_PAYMENT_VERIFIED',
            title: `UPI Paid · ${payment.order.orderNumber}`,
            message: `Verified UPI payment of ₹${payment.amountInr.toFixed(2)} (ref ${dto.gatewayTransactionId ?? dto.transactionRef}).`,
            referenceType: 'Order',
            referenceId: payment.order.id,
          },
          tx,
        );
      }

      return nextPayment;
    });

    if (this.realtime) {
      this.realtime.publishOrderEvent({
        type: 'PAYMENT_STATUS_UPDATED',
        orderId: payment.order.id,
        orderNumber: payment.order.orderNumber,
        orderStatus: payment.order.status,
        customerId: payment.order.customerId,
        farmerUserIds: payment.order.farmerOrders.map((fo) => fo.farmer.userId),
        timestamp: now.toISOString(),
      });
    }

    return {
      received: true,
      deduplicated: false,
      eventId: dto.eventId,
      payment: updated,
    };
  }

  async verifyUpiPaymentAsAdmin(
    orderId: string,
    dto: VerifyUpiPaymentAdminDto,
    admin: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payments: { orderBy: { attemptNumber: 'desc' } },
        farmerOrders: { select: { farmer: { select: { userId: true } } } },
      },
    });
    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found.`);
    }

    const upiPayment = order.payments.find(
      (p) => p.method === PaymentMethod.UPI,
    );
    if (!upiPayment) {
      throw new BadRequestException(
        'Order does not have a UPI payment record.',
      );
    }

    if (upiPayment.status === PaymentStatus.PAID) {
      return this.prisma.payment.findUniqueOrThrow({
        where: { id: upiPayment.id },
        select: SAFE_PAYMENT_SELECT,
      });
    }

    const duplicate = await this.prisma.payment.findFirst({
      where: {
        gatewayTransactionId: dto.gatewayTransactionId.trim(),
        id: { not: upiPayment.id },
      },
      select: { id: true },
    });
    if (duplicate) {
      throw new ConflictException(
        'This UPI/UTR transaction ID is already linked to another payment.',
      );
    }

    const now = new Date();
    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.payment.update({
        where: { id: upiPayment.id },
        data: {
          status: PaymentStatus.PAID,
          gatewayTransactionId: dto.gatewayTransactionId.trim(),
          verifiedAt: now,
          paidAt: now,
          failureReason: null,
        },
        select: SAFE_PAYMENT_SELECT,
      });

      await tx.paymentStatusHistory.create({
        data: {
          paymentId: upiPayment.id,
          fromStatus: upiPayment.status,
          toStatus: PaymentStatus.PAID,
          source: 'ADMIN_UPI_VERIFICATION',
          actorId: admin.userId,
          reason:
            dto.notes?.trim() ||
            `Admin verified UPI UTR ${dto.gatewayTransactionId.trim()}`,
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.userId,
          action: 'UPI_PAYMENT_VERIFIED',
          resourceType: 'Payment',
          resourceId: upiPayment.id,
          ipAddress,
          metadata: {
            orderId: order.id,
            gatewayTransactionId: dto.gatewayTransactionId.trim(),
            amountInr: upiPayment.amountInr.toFixed(2),
          },
        },
      });

      return next;
    });

    if (this.realtime) {
      this.realtime.publishOrderEvent({
        type: 'PAYMENT_STATUS_UPDATED',
        orderId: order.id,
        orderNumber: order.orderNumber,
        orderStatus: order.status,
        customerId: order.customerId,
        farmerUserIds: order.farmerOrders.map((fo) => fo.farmer.userId),
        timestamp: now.toISOString(),
      });
    }

    return updated;
  }

  async markCodCollected(
    orderId: string,
    admin: AuthenticatedUser,
    notes?: string,
    ipAddress?: string,
  ) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        payments: { orderBy: { attemptNumber: 'desc' } },
        delivery: true,
      },
    });
    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found.`);
    }

    const codPayment = order.payments.find(
      (p) => p.method === PaymentMethod.COD,
    );
    if (!codPayment) {
      throw new BadRequestException('Order does not have a COD payment record.');
    }

    if (codPayment.status === PaymentStatus.PAID) {
      return this.prisma.payment.findUniqueOrThrow({
        where: { id: codPayment.id },
        select: SAFE_PAYMENT_SELECT,
      });
    }

    if (codPayment.status !== PaymentStatus.PENDING) {
      throw new BadRequestException(
        `Cannot mark COD payment collected from status ${codPayment.status}.`,
      );
    }

    if (order.delivery && order.delivery.status !== 'DELIVERED') {
      throw new BadRequestException(
        'Cannot mark COD collected before the delivery is completed.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.payment.update({
        where: { id: codPayment.id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: now,
        },
        select: SAFE_PAYMENT_SELECT,
      });

      if (order.delivery && !order.delivery.codReconciledAt) {
        await tx.deliveryAssignment.update({
          where: { id: order.delivery.id },
          data: {
            codReconciledAt: now,
            codReconciledById: admin.userId,
            codReconcileNotes:
              notes?.trim() || 'COD cash remitted & reconciled via payments API',
          },
        });
      }

      await tx.paymentStatusHistory.create({
        data: {
          paymentId: codPayment.id,
          fromStatus: codPayment.status,
          toStatus: PaymentStatus.PAID,
          source: 'COD_SETTLEMENT',
          actorId: admin.userId,
          reason: notes?.trim() || 'Cash on Delivery payment collected',
        },
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.userId,
          action: 'COD_PAYMENT_COLLECTED',
          resourceType: 'Payment',
          resourceId: codPayment.id,
          ipAddress,
          metadata: {
            orderId: order.id,
            amountInr: codPayment.amountInr.toFixed(2),
          },
        },
      });

      return updated;
    });
  }
}
