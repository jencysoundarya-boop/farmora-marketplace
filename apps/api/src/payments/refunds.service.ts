import { Injectable } from '@nestjs/common';
import { RefundStatus } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class RefundsService {
  constructor(private readonly prisma: PrismaService) {}

  async listRefunds(status?: RefundStatus) {
    return this.prisma.refund.findMany({
      where: status ? { status } : undefined,
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            totalInr: true,
            customerId: true,
          },
        },
        payment: {
          select: {
            id: true,
            method: true,
            status: true,
            amountInr: true,
            gatewayTransactionId: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }
}
