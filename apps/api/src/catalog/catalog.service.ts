import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { Prisma } from '../generated/prisma/client.js';
import { UserRole } from '../generated/prisma/enums.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AdjustProduceStockDto } from './dto/adjust-produce-stock.dto.js';
import type { CreateProduceDto } from './dto/create-produce.dto.js';
import type { QueryMyProduceDto, QueryProduceDto } from './dto/query-produce.dto.js';
import type { UpdateProduceAvailabilityDto } from './dto/update-produce-availability.dto.js';
import type { UpdateProduceDto } from './dto/update-produce.dto.js';

const ZERO_DECIMAL = new Prisma.Decimal('0.00');

function slugifyProduceName(name: string): string {
  const base = name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  const suffix = Math.random().toString(36).slice(2, 7);
  return `${base || 'harvest'}-${suffix}`;
}

function normalizeImageList(
  imageUrl?: string | null,
  imageUrls?: string[],
): { primary: string | null; list: string[] } {
  const cleanedList = (imageUrls ?? [])
    .map((u) => u.trim())
    .filter(Boolean)
    .slice(0, 6);
  const cleanedPrimary = imageUrl?.trim() || cleanedList[0] || null;
  if (cleanedPrimary && !cleanedList.includes(cleanedPrimary)) {
    cleanedList.unshift(cleanedPrimary);
  }
  return { primary: cleanedPrimary, list: cleanedList.slice(0, 6) };
}

@Injectable()
export class CatalogService {
  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  async listProduce(query: QueryProduceDto) {
    const safeLimit = Math.min(Math.max(query.limit ?? 50, 1), 100);
    const safePage = Math.max(query.page ?? 1, 1);

    return this.prisma.produceItem.findMany({
      where: {
        isAvailable: true,
        isDeleted: false,
        ...(query.category ? { category: query.category } : {}),
        ...(query.subcategory
          ? {
              subcategory: {
                contains: query.subcategory.trim(),
                mode: 'insensitive',
              },
            }
          : {}),
        ...(query.farmerId ? { farmerId: query.farmerId } : {}),
        ...(query.organic !== undefined ? { isOrganic: query.organic } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { description: { contains: query.search, mode: 'insensitive' } },
                { subcategory: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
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
            isVerified: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (safePage - 1) * safeLimit,
      take: safeLimit,
    });
  }

  async listMyProduce(actor: AuthenticatedUser, query: QueryMyProduceDto) {
    const ownProfile = await this.prisma.farmerProfile.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!ownProfile) {
      throw new ForbiddenException('Farmer profile not found for account.');
    }

    const items = await this.prisma.produceItem.findMany({
      where: {
        farmerId: ownProfile.id,
        isDeleted: false,
        ...(query.category ? { category: query.category } : {}),
        ...(query.filter === 'active' ? { isAvailable: true } : {}),
        ...(query.filter === 'inactive' ? { isAvailable: false } : {}),
        ...(query.search
          ? {
              OR: [
                { name: { contains: query.search, mode: 'insensitive' } },
                { description: { contains: query.search, mode: 'insensitive' } },
                { subcategory: { contains: query.search, mode: 'insensitive' } },
              ],
            }
          : {}),
      },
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
            isVerified: true,
          },
        },
      },
      orderBy: { updatedAt: 'desc' },
    });

    if (query.filter === 'out_of_stock') {
      return items.filter((item) => Number(item.availableQty) <= 0);
    }
    if (query.filter === 'low_stock') {
      return items.filter(
        (item) =>
          Number(item.availableQty) > 0 &&
          Number(item.availableQty) <= Number(item.lowStockThreshold),
      );
    }

    return items;
  }

  async getProduceById(id: string) {
    const item = await this.prisma.produceItem.findFirst({
      where: { id, isDeleted: false },
      include: {
        quantityOptions: {
          orderBy: { sortOrder: 'asc' },
        },
        farmer: {
          select: {
            id: true,
            userId: true,
            farmName: true,
            locationName: true,
            bio: true,
            isVerified: true,
          },
        },
      },
    });
    if (!item) {
      throw new NotFoundException(`Produce item ${id} not found.`);
    }
    return item;
  }

  async createProduce(dto: CreateProduceDto, actor: AuthenticatedUser) {
    let targetFarmerId = dto.farmerId;

    if (actor.role === UserRole.FARMER) {
      const ownProfile = await this.prisma.farmerProfile.findUnique({
        where: { userId: actor.userId },
        select: { id: true },
      });
      if (!ownProfile) {
        throw new ForbiddenException('Farmer profile not found for account.');
      }
      if (targetFarmerId && targetFarmerId !== ownProfile.id) {
        throw new ForbiddenException(
          'Farmers can only create produce listings for their own farm.',
        );
      }
      targetFarmerId = ownProfile.id;
    } else if (!targetFarmerId) {
      throw new BadRequestException('farmerId is required for admin listings.');
    }

    const farmer = await this.prisma.farmerProfile.findUnique({
      where: { id: targetFarmerId },
      select: { id: true },
    });
    if (!farmer) {
      throw new NotFoundException(`Farmer profile ${targetFarmerId} not found.`);
    }

    const images = normalizeImageList(dto.imageUrl, dto.imageUrls);
    const initialQty = new Prisma.Decimal(dto.availableQty).toDecimalPlaces(2);

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.produceItem.create({
        data: {
          farmerId: targetFarmerId,
          name: dto.name.trim(),
          slug: slugifyProduceName(dto.name),
          description: dto.description?.trim() || null,
          category: dto.category,
          subcategory: dto.subcategory?.trim() || null,
          unit: dto.unit,
          priceInr: dto.priceInr,
          discountPercent: dto.discountPercent ?? 0,
          availableQty: initialQty,
          lowStockThreshold: dto.lowStockThreshold ?? 5,
          minOrderQty: dto.minOrderQty ?? null,
          maxOrderQty: dto.maxOrderQty ?? null,
          isOrganic: dto.isOrganic ?? false,
          isAvailable: dto.isAvailable ?? true,
          harvestedAt: dto.harvestedAt ? new Date(dto.harvestedAt) : null,
          imageUrl: images.primary,
          imageUrls: images.list,
          ...(dto.quantityOptions && dto.quantityOptions.length > 0
            ? {
                quantityOptions: {
                  createMany: {
                    data: dto.quantityOptions.map((opt, idx) => ({
                      label: opt.label.trim(),
                      quantityInBaseUnits: new Prisma.Decimal(
                        opt.quantityInBaseUnits,
                      ).toDecimalPlaces(3),
                      customPriceInr:
                        opt.customPriceInr !== undefined &&
                        opt.customPriceInr !== null
                          ? new Prisma.Decimal(
                              opt.customPriceInr,
                            ).toDecimalPlaces(2)
                          : null,
                      isEnabled: opt.isEnabled ?? true,
                      sortOrder: opt.sortOrder ?? idx + 1,
                    })),
                  },
                },
              }
            : {}),
        },
        include: {
          quantityOptions: { orderBy: { sortOrder: 'asc' } },
          farmer: {
            select: {
              id: true,
              farmName: true,
              locationName: true,
              isVerified: true,
            },
          },
        },
      });

      if (initialQty.gt(ZERO_DECIMAL)) {
        await tx.produceStockLog.create({
          data: {
            produceItemId: created.id,
            farmerId: targetFarmerId,
            previousQty: ZERO_DECIMAL,
            deltaQty: initialQty,
            newQty: initialQty,
            reason: 'Initial harvest stock added',
            actorId: actor.userId,
          },
        });
      }

      return created;
    });
  }

  async updateProduce(
    id: string,
    dto: UpdateProduceDto,
    actor: AuthenticatedUser,
  ) {
    const item = await this.getProduceById(id);
    if (
      actor.role === UserRole.FARMER &&
      item.farmer.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Farmers can only edit their own produce listings.',
      );
    }

    const images =
      dto.imageUrl !== undefined || dto.imageUrls !== undefined
        ? normalizeImageList(
            dto.imageUrl === undefined ? item.imageUrl : dto.imageUrl,
            dto.imageUrls === undefined ? item.imageUrls : dto.imageUrls,
          )
        : undefined;

    if (dto.quantityOptions !== undefined) {
      return this.prisma.$transaction(async (tx) => {
        await tx.produceQuantityOption.deleteMany({
          where: { produceItemId: id },
        });
        if (dto.quantityOptions!.length > 0) {
          await tx.produceQuantityOption.createMany({
            data: dto.quantityOptions!.map((opt, idx) => ({
              produceItemId: id,
              label: opt.label.trim(),
              quantityInBaseUnits: new Prisma.Decimal(
                opt.quantityInBaseUnits,
              ).toDecimalPlaces(3),
              customPriceInr:
                opt.customPriceInr !== undefined && opt.customPriceInr !== null
                  ? new Prisma.Decimal(opt.customPriceInr).toDecimalPlaces(2)
                  : null,
              isEnabled: opt.isEnabled ?? true,
              sortOrder: opt.sortOrder ?? idx + 1,
            })),
          });
        }
        return tx.produceItem.update({
          where: { id },
          data: {
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.description !== undefined
              ? { description: dto.description?.trim() || null }
              : {}),
            ...(dto.category !== undefined ? { category: dto.category } : {}),
            ...(dto.subcategory !== undefined
              ? { subcategory: dto.subcategory?.trim() || null }
              : {}),
            ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
            ...(dto.priceInr !== undefined ? { priceInr: dto.priceInr } : {}),
            ...(dto.discountPercent !== undefined
              ? { discountPercent: dto.discountPercent }
              : {}),
            ...(dto.lowStockThreshold !== undefined
              ? { lowStockThreshold: dto.lowStockThreshold }
              : {}),
            ...(dto.minOrderQty !== undefined
              ? { minOrderQty: dto.minOrderQty }
              : {}),
            ...(dto.maxOrderQty !== undefined
              ? { maxOrderQty: dto.maxOrderQty }
              : {}),
            ...(dto.isOrganic !== undefined ? { isOrganic: dto.isOrganic } : {}),
            ...(dto.isAvailable !== undefined
              ? { isAvailable: dto.isAvailable }
              : {}),
            ...(dto.harvestedAt !== undefined
              ? {
                  harvestedAt: dto.harvestedAt ? new Date(dto.harvestedAt) : null,
                }
              : {}),
            ...(images
              ? { imageUrl: images.primary, imageUrls: images.list }
              : {}),
          },
          include: {
            quantityOptions: { orderBy: { sortOrder: 'asc' } },
            farmer: {
              select: {
                id: true,
                farmName: true,
                locationName: true,
                isVerified: true,
              },
            },
          },
        });
      });
    }

    return this.prisma.produceItem.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
        ...(dto.description !== undefined
          ? { description: dto.description?.trim() || null }
          : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.subcategory !== undefined
          ? { subcategory: dto.subcategory?.trim() || null }
          : {}),
        ...(dto.unit !== undefined ? { unit: dto.unit } : {}),
        ...(dto.priceInr !== undefined ? { priceInr: dto.priceInr } : {}),
        ...(dto.discountPercent !== undefined
          ? { discountPercent: dto.discountPercent }
          : {}),
        ...(dto.lowStockThreshold !== undefined
          ? { lowStockThreshold: dto.lowStockThreshold }
          : {}),
        ...(dto.minOrderQty !== undefined
          ? { minOrderQty: dto.minOrderQty }
          : {}),
        ...(dto.maxOrderQty !== undefined
          ? { maxOrderQty: dto.maxOrderQty }
          : {}),
        ...(dto.isOrganic !== undefined ? { isOrganic: dto.isOrganic } : {}),
        ...(dto.isAvailable !== undefined
          ? { isAvailable: dto.isAvailable }
          : {}),
        ...(dto.harvestedAt !== undefined
          ? {
              harvestedAt: dto.harvestedAt ? new Date(dto.harvestedAt) : null,
            }
          : {}),
        ...(images
          ? { imageUrl: images.primary, imageUrls: images.list }
          : {}),
      },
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
            isVerified: true,
          },
        },
      },
    });
  }

  async adjustStock(
    id: string,
    dto: AdjustProduceStockDto,
    actor: AuthenticatedUser,
  ) {
    const item = await this.getProduceById(id);
    if (
      actor.role === UserRole.FARMER &&
      item.farmer.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Farmers can only adjust stock for their own produce.',
      );
    }

    const inputQty = new Prisma.Decimal(dto.quantity).toDecimalPlaces(2);

    return this.prisma.$transaction(async (tx) => {
      const current = await tx.produceItem.findUniqueOrThrow({
        where: { id },
        select: {
          id: true,
          name: true,
          unit: true,
          farmerId: true,
          availableQty: true,
          lowStockThreshold: true,
          isDeleted: true,
        },
      });
      if (current.isDeleted) {
        throw new NotFoundException(`Produce item ${id} not found.`);
      }

      const previousQty = new Prisma.Decimal(current.availableQty);
      let newQty: Prisma.Decimal;
      let deltaQty: Prisma.Decimal;

      if (dto.mode === 'SET') {
        if (inputQty.lt(ZERO_DECIMAL)) {
          throw new BadRequestException('Stock quantity cannot be negative.');
        }
        newQty = inputQty;
        deltaQty = newQty.sub(previousQty).toDecimalPlaces(2);

        await tx.produceItem.update({
          where: { id },
          data: { availableQty: newQty },
        });
      } else {
        deltaQty = inputQty;
        if (deltaQty.lt(ZERO_DECIMAL)) {
          const decrementAmount = deltaQty.abs();
          const updated = await tx.produceItem.updateMany({
            where: {
              id,
              isDeleted: false,
              availableQty: { gte: decrementAmount },
            },
            data: { availableQty: { decrement: decrementAmount } },
          });
          if (updated.count !== 1) {
            throw new BadRequestException(
              'Insufficient stock: inventory cannot become negative.',
            );
          }
          newQty = previousQty.sub(decrementAmount).toDecimalPlaces(2);
        } else {
          await tx.produceItem.updateMany({
            where: { id, isDeleted: false },
            data: { availableQty: { increment: deltaQty } },
          });
          newQty = previousQty.add(deltaQty).toDecimalPlaces(2);
        }
      }

      await tx.produceStockLog.create({
        data: {
          produceItemId: id,
          farmerId: current.farmerId,
          previousQty,
          deltaQty,
          newQty,
          reason: dto.reason.trim(),
          actorId: actor.userId,
        },
      });

      if (
        this.notifications &&
        newQty.lte(new Prisma.Decimal(current.lowStockThreshold))
      ) {
        await this.notifications.emitToAdmins(
          {
            eventType: 'ADMIN_LOW_INVENTORY',
            title: `Low Stock Alert: ${current.name}`,
            message: `${current.name} stock is ${newQty.toFixed(2)} ${current.unit} (threshold ${new Prisma.Decimal(current.lowStockThreshold).toFixed(2)}).`,
            referenceType: 'ProduceItem',
            referenceId: current.id,
          },
          tx,
        );
      }

      const updated = await tx.produceItem.findUniqueOrThrow({
        where: { id },
        include: {
          farmer: {
            select: {
              id: true,
              userId: true,
              farmName: true,
              locationName: true,
              isVerified: true,
            },
          },
        },
      });

      if (
        this.notifications &&
        newQty.lte(new Prisma.Decimal(current.lowStockThreshold))
      ) {
        await this.notifications.emit(
          {
            recipientUserId: updated.farmer.userId,
            eventType: 'FARMER_LOW_INVENTORY',
            category: 'INVENTORY',
            title: `Low Stock: ${current.name}`,
            message: `${current.name} stock is down to ${newQty.toFixed(2)} ${current.unit}.`,
            referenceType: 'ProduceItem',
            referenceId: current.id,
          },
          tx,
        );
      }

      return updated;
    });
  }

  async getStockLogs(id: string, actor: AuthenticatedUser) {
    const item = await this.getProduceById(id);
    if (
      actor.role === UserRole.FARMER &&
      item.farmer.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Farmers can only view stock logs for their own produce.',
      );
    }

    return this.prisma.produceStockLog.findMany({
      where: { produceItemId: id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  async updateAvailability(
    id: string,
    dto: UpdateProduceAvailabilityDto,
    actor: AuthenticatedUser,
  ) {
    const item = await this.getProduceById(id);
    if (
      actor.role === UserRole.FARMER &&
      item.farmer.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Farmers can only update availability for their own produce.',
      );
    }

    if (dto.availableQty !== undefined && dto.availableQty < 0) {
      throw new BadRequestException('Stock quantity cannot be negative.');
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.produceItem.update({
        where: { id },
        data: {
          ...(dto.availableQty !== undefined
            ? { availableQty: dto.availableQty }
            : {}),
          ...(dto.isAvailable !== undefined
            ? { isAvailable: dto.isAvailable }
            : {}),
        },
      });

      if (dto.availableQty !== undefined) {
        const previousQty = new Prisma.Decimal(item.availableQty);
        const newQty = new Prisma.Decimal(dto.availableQty).toDecimalPlaces(2);
        const deltaQty = newQty.sub(previousQty).toDecimalPlaces(2);
        if (!deltaQty.eq(ZERO_DECIMAL)) {
          await tx.produceStockLog.create({
            data: {
              produceItemId: id,
              farmerId: item.farmerId,
              previousQty,
              deltaQty,
              newQty,
              reason: 'Stock updated via availability controls',
              actorId: actor.userId,
            },
          });
        }
      }

      return updated;
    });
  }

  async deleteProduce(id: string, actor: AuthenticatedUser) {
    const item = await this.getProduceById(id);
    if (
      actor.role === UserRole.FARMER &&
      item.farmer.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Farmers can only delete their own produce listings.',
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.produceItem.update({
        where: { id },
        data: {
          isDeleted: true,
          isAvailable: false,
          deletedAt: new Date(),
        },
      });

      await tx.cartItem.deleteMany({
        where: { produceItemId: id },
      });
    });

    return { deleted: true, id };
  }
}
