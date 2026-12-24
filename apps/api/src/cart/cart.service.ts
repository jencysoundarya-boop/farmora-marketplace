import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { paiseToRupeesString, rupeesToPaise } from '@farmora/shared';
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
            quantityOptions: {
              where: { isEnabled: true },
              orderBy: { sortOrder: 'asc' },
            },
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

    let productSubtotalPaise = 0;
    let productDiscountPaise = 0;

    for (const item of items) {
      const qty = Number(item.quantity);
      const baseUnitPaise = rupeesToPaise(item.produceItem.priceInr);
      const pct = Math.max(
        0,
        Math.min(100, Number(item.produceItem.discountPercent ?? 0)),
      );
      const matchedOpt = item.produceItem.quantityOptions.find(
        (o) =>
          Math.abs(Number(o.quantityInBaseUnits) - qty) < 0.001 &&
          o.customPriceInr !== null &&
          Number(o.customPriceInr) > 0,
      );
      const lineMrpPaise = matchedOpt
        ? rupeesToPaise(matchedOpt.customPriceInr)
        : Math.round(baseUnitPaise * qty);
      const lineEffectivePaise = Math.round(
        (lineMrpPaise * (100 - pct)) / 100,
      );
      productSubtotalPaise += lineMrpPaise;
      productDiscountPaise += Math.max(0, lineMrpPaise - lineEffectivePaise);
    }

    const subtotalPaise = Math.max(
      0,
      productSubtotalPaise - productDiscountPaise,
    );
    const deliveryFeePaise = items.length > 0 ? 3500 : 0;
    const totalPaise = subtotalPaise + deliveryFeePaise;

    return {
      items,
      summary: {
        itemCount: items.length,
        productSubtotalInr: paiseToRupeesString(productSubtotalPaise),
        productDiscountInr: paiseToRupeesString(productDiscountPaise),
        subtotalInr: paiseToRupeesString(subtotalPaise),
        deliveryFeeInr: paiseToRupeesString(deliveryFeePaise),
        totalInr: paiseToRupeesString(totalPaise),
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

    if (produce.maxOrderQty && nextQty.gt(produce.maxOrderQty)) {
      throw new BadRequestException(
        `Maximum order quantity for ${produce.name} is ${produce.maxOrderQty.toString()} ${produce.unit}.`,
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
      update: {
        quantity: nextQty,
        ...(dto.selectedLabel ? { selectedLabel: dto.selectedLabel.trim() } : {}),
      },
      create: {
        customerId,
        produceItemId: dto.produceItemId,
        quantity: nextQty,
        ...(dto.selectedLabel ? { selectedLabel: dto.selectedLabel.trim() } : {}),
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
    if (produce.maxOrderQty && nextQty.gt(produce.maxOrderQty)) {
      throw new BadRequestException(
        `Maximum order quantity for ${produce.name} is ${produce.maxOrderQty.toString()} ${produce.unit}.`,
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
