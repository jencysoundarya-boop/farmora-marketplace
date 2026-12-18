import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { UpsertCartItemDto } from './dto/cart.dto.js';

@Injectable()
export class CartService {
  constructor(private readonly prisma: PrismaService) {}

  async getCart(customerId: string) {
    const items = await this.prisma.cartItem.findMany({
      where: { customerId },
      include: {
        produceItem: {
          include: {
            farmer: {
              select: {
                id: true,
                farmName: true,
                locationName: true,
                city: true,
                state: true,
                isVerified: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    let subtotal = new Prisma.Decimal(0);
    for (const item of items) {
      const discountPct = new Prisma.Decimal(item.produceItem.discountPercent ?? 0);
      const effectivePrice = new Prisma.Decimal(item.produceItem.priceInr)
        .mul(new Prisma.Decimal(100).sub(discountPct))
        .div(100)
        .toDecimalPlaces(2);
      const lineTotal = effectivePrice
        .mul(item.quantity)
        .toDecimalPlaces(2);
      subtotal = subtotal.add(lineTotal).toDecimalPlaces(2);
    }

    const deliveryFee =
      items.length > 0 ? new Prisma.Decimal('35.00') : new Prisma.Decimal('0.00');
    const total = subtotal.add(deliveryFee).toDecimalPlaces(2);

    return {
      items,
      summary: {
        itemCount: items.length,
        subtotalInr: subtotal.toFixed(2),
        deliveryFeeInr: deliveryFee.toFixed(2),
        totalInr: total.toFixed(2),
      },
    };
  }

  async addOrIncrementItem(customerId: string, dto: UpsertCartItemDto) {
    const produce = await this.prisma.produceItem.findUnique({
      where: { id: dto.produceItemId },
    });
    if (!produce || !produce.isAvailable || produce.isDeleted) {
      throw new BadRequestException('Produce item is currently unavailable.');
    }

    const existing = await this.prisma.cartItem.findUnique({
      where: {
        customerId_produceItemId: {
          customerId,
          produceItemId: dto.produceItemId,
        },
      },
    });

    const nextQty = existing
      ? new Prisma.Decimal(existing.quantity).add(dto.quantity).toDecimalPlaces(2)
      : new Prisma.Decimal(dto.quantity).toDecimalPlaces(2);

    if (produce.minOrderQty && nextQty.lt(produce.minOrderQty)) {
      throw new BadRequestException(
        `Minimum order quantity for ${produce.name} is ${produce.minOrderQty.toString()} ${produce.unit}.`,
      );
    }

    if (nextQty.gt(produce.availableQty)) {
      throw new BadRequestException(
        `Only ${produce.availableQty.toString()} ${produce.unit} available for ${produce.name}.`,
      );
    }

    await this.prisma.cartItem.upsert({
      where: {
        customerId_produceItemId: {
          customerId,
          produceItemId: dto.produceItemId,
        },
      },
      update: { quantity: nextQty },
      create: {
        customerId,
        produceItemId: dto.produceItemId,
        quantity: nextQty,
      },
    });

    return this.getCart(customerId);
  }

  async updateItemQuantity(
    customerId: string,
    produceItemId: string,
    quantity: number,
  ) {
    const existing = await this.prisma.cartItem.findUnique({
      where: {
        customerId_produceItemId: { customerId, produceItemId },
      },
    });
    if (!existing) {
      throw new NotFoundException('Cart item not found.');
    }

    if (quantity <= 0) {
      await this.prisma.cartItem.delete({ where: { id: existing.id } });
      return this.getCart(customerId);
    }

    const produce = await this.prisma.produceItem.findUnique({
      where: { id: produceItemId },
    });
    if (!produce || !produce.isAvailable || produce.isDeleted) {
      throw new BadRequestException('Produce item is unavailable.');
    }

    const nextQty = new Prisma.Decimal(quantity).toDecimalPlaces(2);
    if (produce.minOrderQty && nextQty.lt(produce.minOrderQty)) {
      throw new BadRequestException(
        `Minimum order quantity for ${produce.name} is ${produce.minOrderQty.toString()} ${produce.unit}.`,
      );
    }
    if (nextQty.gt(produce.availableQty)) {
      throw new BadRequestException(
        `Only ${produce.availableQty.toString()} ${produce.unit} available for ${produce.name}.`,
      );
    }

    await this.prisma.cartItem.update({
      where: { id: existing.id },
      data: { quantity: nextQty },
    });

    return this.getCart(customerId);
  }

  async removeItem(customerId: string, produceItemId: string) {
    await this.prisma.cartItem.deleteMany({
      where: { customerId, produceItemId },
    });
    return this.getCart(customerId);
  }

  async clearCart(customerId: string) {
    await this.prisma.cartItem.deleteMany({
      where: { customerId },
    });
    return this.getCart(customerId);
  }
}
