import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  PaymentMethod,
  PaymentStatus,
  UserRole,
} from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CodPaymentProvider } from './cod-payment.provider.js';
import type {
  PaymentMethodDescriptor,
  PaymentProvider,
} from './payment-provider.interface.js';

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
  ) {
    this.providers = new Map<PaymentMethod, PaymentProvider>([
      [this.codProvider.method, this.codProvider],
    ]);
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
