import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  paiseToRupees,
  paiseToRupeesString,
  rupeesToPaise,
} from '@farmora/shared';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  CouponDiscountType,
  CouponRedemptionStatus,
  OrderStatus,
  type ProduceCategory,
} from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateCouponDto, UpdateCouponDto } from './dto/coupon.dto.js';

export type CouponReasonCode =
  | 'INVALID_CODE'
  | 'INACTIVE'
  | 'NOT_STARTED'
  | 'EXPIRED'
  | 'USAGE_LIMIT_REACHED'
  | 'CUSTOMER_LIMIT_REACHED'
  | 'FIRST_ORDER_ONLY'
  | 'MIN_ORDER_NOT_MET'
  | 'NOT_APPLICABLE_ITEMS';

export interface PricedLineItem {
  produceItemId: string;
  category: ProduceCategory;
  quantity: number;
  baseUnitPricePaise: number;
  effectiveUnitPricePaise: number;
  lineMrpPaise: number;
  lineEffectivePaise: number;
  productDiscountPaise: number;
}

export interface CouponEvaluationResult {
  eligible: boolean;
  reasonCode?: CouponReasonCode;
  reason?: string;
  couponId?: string;
  code: string;
  title?: string;
  discountType?: CouponDiscountType;
  discountValue?: number;
  productSubtotalPaise: number;
  productDiscountPaise: number;
  couponDiscountPaise: number;
  deliveryFeePaise: number;
  freeDeliveryApplied: boolean;
  finalTotalPaise: number;
  snapshot?: Prisma.InputJsonValue;
}

const DEFAULT_DELIVERY_FEE_PAISE = 3500;

const COUPON_INCLUDE = {
  applicableProducts: {
    include: {
      produceItem: {
        select: { id: true, name: true, category: true },
      },
    },
  },
  applicableCategories: true,
  _count: {
    select: { redemptions: true },
  },
} satisfies Prisma.CouponInclude;

type DbClient = PrismaService | Prisma.TransactionClient;

@Injectable()
export class CouponsService {
  constructor(private readonly prisma: PrismaService) {}

  normalizeCode(code: string): string {
    return code.trim().toUpperCase().replace(/\s+/g, '');
  }

  /** Build integer-paise line pricing from caller's live cart. */
  async getPricedCartForCustomer(
    customerId: string,
    db: DbClient = this.prisma,
  ): Promise<PricedLineItem[]> {
    const cartItems = await db.cartItem.findMany({
      where: { customerId },
      include: {
        produceItem: {
          select: {
            id: true,
            category: true,
            priceInr: true,
            discountPercent: true,
            quantityOptions: {
              where: { isEnabled: true },
            },
          },
        },
      },
    });

    return cartItems.map((ci) => {
      const qty = Number(ci.quantity);
      const baseUnitPaise = rupeesToPaise(ci.produceItem.priceInr);
      const pct = Math.max(0, Math.min(100, Number(ci.produceItem.discountPercent ?? 0)));

      const matchedOpt = ci.produceItem.quantityOptions.find(
        (o) =>
          Math.abs(Number(o.quantityInBaseUnits) - qty) < 0.001 &&
          o.customPriceInr !== null &&
          Number(o.customPriceInr) > 0,
      );

      const lineMrpPaise = matchedOpt
        ? rupeesToPaise(matchedOpt.customPriceInr)
        : Math.round(baseUnitPaise * qty);
      const lineEffectivePaise = Math.round((lineMrpPaise * (100 - pct)) / 100);
      const effectiveUnitPaise =
        qty > 0 ? Math.round(lineEffectivePaise / qty) : baseUnitPaise;

      return {
        produceItemId: ci.produceItemId,
        category: ci.produceItem.category,
        quantity: qty,
        baseUnitPricePaise: baseUnitPaise,
        effectiveUnitPricePaise: effectiveUnitPaise,
        lineMrpPaise,
        lineEffectivePaise,
        productDiscountPaise: Math.max(0, lineMrpPaise - lineEffectivePaise),
      };
    });
  }

  /**
   * Authoritative server-side coupon evaluation using integer paise.
   * Never trusts any client-sent discount amount.
   */
  async evaluateCoupon(params: {
    code: string;
    customerId?: string;
    items: PricedLineItem[];
    deliveryFeePaise?: number;
    db?: DbClient;
  }): Promise<CouponEvaluationResult> {
    const db = params.db ?? this.prisma;
    const normalizedCode = this.normalizeCode(params.code);
    const deliveryFeePaise =
      params.items.length > 0
        ? (params.deliveryFeePaise ?? DEFAULT_DELIVERY_FEE_PAISE)
        : 0;
    const productSubtotalPaise = params.items.reduce(
      (sum, i) => sum + i.lineMrpPaise,
      0,
    );
    const productDiscountPaise = params.items.reduce(
      (sum, i) => sum + i.productDiscountPaise,
      0,
    );
    const afterProductDiscountPaise = Math.max(
      0,
      productSubtotalPaise - productDiscountPaise,
    );

    const fail = (
      reasonCode: CouponReasonCode,
      reason: string,
      coupon?: { id: string; title: string; discountType: CouponDiscountType; discountValue: Prisma.Decimal },
    ): CouponEvaluationResult => ({
      eligible: false,
      reasonCode,
      reason,
      code: normalizedCode,
      couponId: coupon?.id,
      title: coupon?.title,
      discountType: coupon?.discountType,
      discountValue: coupon ? Number(coupon.discountValue) : undefined,
      productSubtotalPaise,
      productDiscountPaise,
      couponDiscountPaise: 0,
      deliveryFeePaise,
      freeDeliveryApplied: false,
      finalTotalPaise: afterProductDiscountPaise + deliveryFeePaise,
    });

    if (!normalizedCode) {
      return fail('INVALID_CODE', 'Please enter a valid coupon code.');
    }

    const coupon = await db.coupon.findUnique({
      where: { code: normalizedCode },
      include: {
        applicableProducts: { select: { produceItemId: true } },
        applicableCategories: { select: { category: true } },
      },
    });
    if (!coupon) {
      return fail('INVALID_CODE', `Coupon "${normalizedCode}" is invalid.`);
    }

    const now = new Date();
    if (!coupon.isActive) {
      return fail('INACTIVE', 'This coupon is currently inactive.', coupon);
    }
    if (coupon.startDate > now) {
      return fail(
        'NOT_STARTED',
        `This coupon starts on ${coupon.startDate.toLocaleDateString('en-IN')}.`,
        coupon,
      );
    }
    if (coupon.expiryDate < now) {
      return fail('EXPIRED', 'This coupon has expired.', coupon);
    }
    if (coupon.usageLimit !== null && coupon.usedCount >= coupon.usageLimit) {
      return fail(
        'USAGE_LIMIT_REACHED',
        'This coupon has reached its total usage limit.',
        coupon,
      );
    }

    if (params.customerId) {
      if (coupon.firstOrderOnly) {
        const priorOrderCount = await db.order.count({
          where: {
            customerId: params.customerId,
            status: { not: OrderStatus.CANCELLED },
          },
        });
        if (priorOrderCount > 0) {
          return fail(
            'FIRST_ORDER_ONLY',
            'This coupon is valid only on your first order.',
            coupon,
          );
        }
      }

      const customerUsed = await db.couponRedemption.count({
        where: {
          couponId: coupon.id,
          customerId: params.customerId,
          status: CouponRedemptionStatus.APPLIED,
        },
      });
      if (customerUsed >= coupon.perCustomerLimit) {
        return fail(
          'CUSTOMER_LIMIT_REACHED',
          'You have already used this coupon the maximum number of times.',
          coupon,
        );
      }
    }

    // Eligibility check against product & category restrictions
    const restrictedProductIds = new Set(
      coupon.applicableProducts.map((p) => p.produceItemId),
    );
    const restrictedCategories = new Set(
      coupon.applicableCategories.map((c) => c.category),
    );
    const hasScope =
      restrictedProductIds.size > 0 || restrictedCategories.size > 0;

    const eligibleItems = hasScope
      ? params.items.filter(
          (item) =>
            restrictedProductIds.has(item.produceItemId) ||
            restrictedCategories.has(item.category),
        )
      : params.items;

    if (params.items.length > 0 && eligibleItems.length === 0) {
      return fail(
        'NOT_APPLICABLE_ITEMS',
        'This coupon is not applicable to the items in your cart.',
        coupon,
      );
    }

    const eligibleSubtotalPaise = eligibleItems.reduce(
      (sum, i) => sum + i.lineEffectivePaise,
      0,
    );
    const minOrderPaise = rupeesToPaise(coupon.minOrderAmountInr);
    if (afterProductDiscountPaise < minOrderPaise) {
      const shortPaise = minOrderPaise - afterProductDiscountPaise;
      return fail(
        'MIN_ORDER_NOT_MET',
        `Add ₹${paiseToRupeesString(shortPaise)} more to unlock ${coupon.code} (min ₹${paiseToRupeesString(minOrderPaise)}).`,
        coupon,
      );
    }

    let couponDiscountPaise = 0;
    let freeDeliveryApplied = false;
    let finalDeliveryFeePaise = deliveryFeePaise;

    if (coupon.discountType === CouponDiscountType.PERCENTAGE) {
      const pct = Math.max(0, Math.min(100, Number(coupon.discountValue)));
      couponDiscountPaise = Math.round((eligibleSubtotalPaise * pct) / 100);
      if (coupon.maxDiscountAmountInr !== null) {
        const capPaise = rupeesToPaise(coupon.maxDiscountAmountInr);
        couponDiscountPaise = Math.min(couponDiscountPaise, capPaise);
      }
      couponDiscountPaise = Math.min(
        couponDiscountPaise,
        afterProductDiscountPaise,
      );
    } else if (coupon.discountType === CouponDiscountType.FIXED) {
      couponDiscountPaise = rupeesToPaise(coupon.discountValue);
      if (coupon.maxDiscountAmountInr !== null) {
        couponDiscountPaise = Math.min(
          couponDiscountPaise,
          rupeesToPaise(coupon.maxDiscountAmountInr),
        );
      }
      couponDiscountPaise = Math.min(
        couponDiscountPaise,
        eligibleSubtotalPaise,
        afterProductDiscountPaise,
      );
    } else if (coupon.discountType === CouponDiscountType.FREE_DELIVERY) {
      if (deliveryFeePaise > 0) {
        freeDeliveryApplied = true;
        finalDeliveryFeePaise = 0;
      }
    }

    const finalTotalPaise = Math.max(
      0,
      afterProductDiscountPaise - couponDiscountPaise + finalDeliveryFeePaise,
    );

    const snapshot: Prisma.InputJsonValue = {
      code: coupon.code,
      title: coupon.title,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      maxDiscountAmountInr:
        coupon.maxDiscountAmountInr !== null
          ? Number(coupon.maxDiscountAmountInr)
          : null,
      minOrderAmountInr: Number(coupon.minOrderAmountInr),
      couponDiscountInr: paiseToRupees(couponDiscountPaise),
      freeDeliveryApplied,
      campaignTag: coupon.campaignTag,
      appliedAt: now.toISOString(),
    };

    return {
      eligible: true,
      couponId: coupon.id,
      code: coupon.code,
      title: coupon.title,
      discountType: coupon.discountType,
      discountValue: Number(coupon.discountValue),
      productSubtotalPaise,
      productDiscountPaise,
      couponDiscountPaise,
      deliveryFeePaise: finalDeliveryFeePaise,
      freeDeliveryApplied,
      finalTotalPaise,
      snapshot,
    };
  }

  /** Atomically consume 1 coupon slot inside checkout transaction (prevents over-redemption). */
  async consumeCouponInTransaction(params: {
    tx: Prisma.TransactionClient;
    couponId: string;
    orderId: string;
    customerId: string;
    discountAmountPaise: number;
    orderSubtotalPaise: number;
  }) {
    const coupon = await params.tx.coupon.findUniqueOrThrow({
      where: { id: params.couponId },
      select: { id: true, code: true, usageLimit: true, perCustomerLimit: true },
    });

    const incremented = await params.tx.coupon.updateMany({
      where: {
        id: coupon.id,
        isActive: true,
        ...(coupon.usageLimit !== null
          ? { usedCount: { lt: coupon.usageLimit } }
          : {}),
      },
      data: { usedCount: { increment: 1 } },
    });

    if (incremented.count !== 1) {
      throw new BadRequestException(
        `Coupon "${coupon.code}" has reached its usage limit or is no longer active.`,
      );
    }

    const usedByCustomer = await params.tx.couponRedemption.count({
      where: {
        couponId: coupon.id,
        customerId: params.customerId,
        status: CouponRedemptionStatus.APPLIED,
      },
    });
    if (usedByCustomer >= coupon.perCustomerLimit) {
      throw new BadRequestException(
        `You have already reached the per-customer limit for coupon "${coupon.code}".`,
      );
    }

    await params.tx.couponRedemption.create({
      data: {
        couponId: coupon.id,
        orderId: params.orderId,
        customerId: params.customerId,
        discountAmountInr: new Prisma.Decimal(
          paiseToRupeesString(params.discountAmountPaise),
        ),
        orderSubtotalInr: new Prisma.Decimal(
          paiseToRupeesString(params.orderSubtotalPaise),
        ),
        status: CouponRedemptionStatus.APPLIED,
      },
    });
  }

  /** Restore coupon usage eligibility when an order is cancelled. */
  async restoreCouponForCancelledOrder(
    tx: Prisma.TransactionClient,
    orderId: string,
    reason: string,
  ) {
    const redemption = await tx.couponRedemption.findUnique({
      where: { orderId },
    });
    if (!redemption || redemption.status === CouponRedemptionStatus.RESTORED) {
      return;
    }

    const updated = await tx.couponRedemption.updateMany({
      where: {
        id: redemption.id,
        status: CouponRedemptionStatus.APPLIED,
      },
      data: {
        status: CouponRedemptionStatus.RESTORED,
        restoredAt: new Date(),
        restoreReason: reason,
      },
    });
    if (updated.count === 1) {
      await tx.coupon.updateMany({
        where: { id: redemption.couponId, usedCount: { gt: 0 } },
        data: { usedCount: { decrement: 1 } },
      });
    }
  }

  async listAvailableForCustomer(actor?: AuthenticatedUser) {
    const now = new Date();
    const coupons = await this.prisma.coupon.findMany({
      where: {
        isActive: true,
        startDate: { lte: now },
        expiryDate: { gte: now },
      },
      include: COUPON_INCLUDE,
      orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
    });

    const items = actor
      ? await this.getPricedCartForCustomer(actor.userId)
      : [];

    const results = await Promise.all(
      coupons.map(async (c) => {
        const evalRes = actor
          ? await this.evaluateCoupon({
              code: c.code,
              customerId: actor.userId,
              items,
            })
          : null;

        return {
          id: c.id,
          code: c.code,
          title: c.title,
          description: c.description,
          terms: c.terms,
          discountType: c.discountType,
          discountValue: Number(c.discountValue),
          maxDiscountAmountInr:
            c.maxDiscountAmountInr !== null
              ? Number(c.maxDiscountAmountInr)
              : null,
          minOrderAmountInr: Number(c.minOrderAmountInr),
          startDate: c.startDate,
          expiryDate: c.expiryDate,
          firstOrderOnly: c.firstOrderOnly,
          campaignTag: c.campaignTag,
          allowStacking: c.allowStacking,
          applicableCategories: c.applicableCategories.map((x) => x.category),
          applicableProducts: c.applicableProducts.map((x) => x.produceItem),
          ...(evalRes
            ? {
                eligible: evalRes.eligible,
                ineligibleReason: evalRes.reason ?? null,
                ineligibleCode: evalRes.reasonCode ?? null,
                estimatedSavingsInr: evalRes.freeDeliveryApplied
                  ? paiseToRupees(DEFAULT_DELIVERY_FEE_PAISE)
                  : paiseToRupees(evalRes.couponDiscountPaise),
              }
            : {
                eligible: true,
                ineligibleReason: null,
                ineligibleCode: null,
                estimatedSavingsInr: 0,
              }),
        };
      }),
    );

    return results;
  }

  async validateCouponForCustomer(code: string, customerId: string) {
    const items = await this.getPricedCartForCustomer(customerId);
    if (items.length === 0) {
      throw new BadRequestException(
        'Add items to your cart before applying a coupon.',
      );
    }

    const res = await this.evaluateCoupon({
      code,
      customerId,
      items,
    });

    return {
      ...res,
      productSubtotalInr: paiseToRupeesString(res.productSubtotalPaise),
      productDiscountInr: paiseToRupeesString(res.productDiscountPaise),
      couponDiscountInr: paiseToRupeesString(res.couponDiscountPaise),
      deliveryFeeInr: paiseToRupeesString(res.deliveryFeePaise),
      finalTotalInr: paiseToRupeesString(res.finalTotalPaise),
    };
  }

  // ===== ADMIN MANAGEMENT =====

  async listAllCouponsAdmin() {
    return this.prisma.coupon.findMany({
      include: COUPON_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
  }

  async createCouponAdmin(
    dto: CreateCouponDto,
    admin: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const code = this.normalizeCode(dto.code);
    const existing = await this.prisma.coupon.findUnique({
      where: { code },
      select: { id: true },
    });
    if (existing) {
      throw new ConflictException(`Coupon code "${code}" already exists.`);
    }

    if (
      dto.discountType === CouponDiscountType.PERCENTAGE &&
      (dto.discountValue <= 0 || dto.discountValue > 100)
    ) {
      throw new BadRequestException(
        'Percentage discount value must be between 1 and 100.',
      );
    }
    if (
      dto.discountType === CouponDiscountType.FIXED &&
      dto.discountValue <= 0
    ) {
      throw new BadRequestException(
        'Fixed discount value must be greater than 0.',
      );
    }

    const startDate = dto.startDate ? new Date(dto.startDate) : new Date();
    const expiryDate = new Date(dto.expiryDate);
    if (expiryDate <= startDate) {
      throw new BadRequestException(
        'Expiry date must be later than start date.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const created = await tx.coupon.create({
        data: {
          code,
          title: dto.title.trim(),
          description: dto.description?.trim() || null,
          terms: dto.terms?.trim() || null,
          discountType: dto.discountType,
          discountValue: new Prisma.Decimal(dto.discountValue).toDecimalPlaces(2),
          maxDiscountAmountInr:
            dto.maxDiscountAmountInr !== undefined &&
            dto.maxDiscountAmountInr !== null
              ? new Prisma.Decimal(dto.maxDiscountAmountInr).toDecimalPlaces(2)
              : null,
          minOrderAmountInr: new Prisma.Decimal(
            dto.minOrderAmountInr ?? 0,
          ).toDecimalPlaces(2),
          startDate,
          expiryDate,
          usageLimit: dto.usageLimit ?? null,
          perCustomerLimit: dto.perCustomerLimit ?? 1,
          firstOrderOnly: dto.firstOrderOnly ?? false,
          isActive: dto.isActive ?? true,
          allowStacking: dto.allowStacking ?? false,
          campaignTag: dto.campaignTag?.trim().toUpperCase() || null,
          ...(dto.productIds?.length
            ? {
                applicableProducts: {
                  createMany: {
                    data: Array.from(new Set(dto.productIds)).map((id) => ({
                      produceItemId: id,
                    })),
                  },
                },
              }
            : {}),
          ...(dto.categories?.length
            ? {
                applicableCategories: {
                  createMany: {
                    data: Array.from(new Set(dto.categories)).map((cat) => ({
                      category: cat,
                    })),
                  },
                },
              }
            : {}),
        },
        include: COUPON_INCLUDE,
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.userId,
          action: 'COUPON_CREATED',
          resourceType: 'Coupon',
          resourceId: created.id,
          ipAddress,
          metadata: { code: created.code, discountType: created.discountType },
        },
      });

      return created;
    });
  }

  async updateCouponAdmin(
    id: string,
    dto: UpdateCouponDto,
    admin: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.coupon.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException(`Coupon ${id} not found.`);
    }

    return this.prisma.$transaction(async (tx) => {
      if (dto.productIds !== undefined) {
        await tx.couponProduct.deleteMany({ where: { couponId: id } });
        if (dto.productIds.length > 0) {
          await tx.couponProduct.createMany({
            data: Array.from(new Set(dto.productIds)).map((pid) => ({
              couponId: id,
              produceItemId: pid,
            })),
          });
        }
      }

      if (dto.categories !== undefined) {
        await tx.couponCategory.deleteMany({ where: { couponId: id } });
        if (dto.categories.length > 0) {
          await tx.couponCategory.createMany({
            data: Array.from(new Set(dto.categories)).map((cat) => ({
              couponId: id,
              category: cat,
            })),
          });
        }
      }

      const updated = await tx.coupon.update({
        where: { id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.description !== undefined
            ? { description: dto.description?.trim() || null }
            : {}),
          ...(dto.terms !== undefined
            ? { terms: dto.terms?.trim() || null }
            : {}),
          ...(dto.discountType !== undefined
            ? { discountType: dto.discountType }
            : {}),
          ...(dto.discountValue !== undefined
            ? {
                discountValue: new Prisma.Decimal(
                  dto.discountValue,
                ).toDecimalPlaces(2),
              }
            : {}),
          ...(dto.maxDiscountAmountInr !== undefined
            ? {
                maxDiscountAmountInr:
                  dto.maxDiscountAmountInr !== null
                    ? new Prisma.Decimal(
                        dto.maxDiscountAmountInr,
                      ).toDecimalPlaces(2)
                    : null,
              }
            : {}),
          ...(dto.minOrderAmountInr !== undefined
            ? {
                minOrderAmountInr: new Prisma.Decimal(
                  dto.minOrderAmountInr,
                ).toDecimalPlaces(2),
              }
            : {}),
          ...(dto.startDate !== undefined
            ? { startDate: new Date(dto.startDate) }
            : {}),
          ...(dto.expiryDate !== undefined
            ? { expiryDate: new Date(dto.expiryDate) }
            : {}),
          ...(dto.usageLimit !== undefined
            ? { usageLimit: dto.usageLimit }
            : {}),
          ...(dto.perCustomerLimit !== undefined
            ? { perCustomerLimit: dto.perCustomerLimit }
            : {}),
          ...(dto.firstOrderOnly !== undefined
            ? { firstOrderOnly: dto.firstOrderOnly }
            : {}),
          ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
          ...(dto.allowStacking !== undefined
            ? { allowStacking: dto.allowStacking }
            : {}),
          ...(dto.campaignTag !== undefined
            ? { campaignTag: dto.campaignTag?.trim().toUpperCase() || null }
            : {}),
        },
        include: COUPON_INCLUDE,
      });

      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.userId,
          action: 'COUPON_UPDATED',
          resourceType: 'Coupon',
          resourceId: id,
          ipAddress,
          metadata: { code: updated.code },
        },
      });

      return updated;
    });
  }

  async setCouponStatusAdmin(
    id: string,
    isActive: boolean,
    admin: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const updated = await this.prisma.coupon.update({
      where: { id },
      data: { isActive },
      include: COUPON_INCLUDE,
    });
    await this.prisma.adminAuditLog.create({
      data: {
        adminUserId: admin.userId,
        action: isActive ? 'COUPON_ACTIVATED' : 'COUPON_DEACTIVATED',
        resourceType: 'Coupon',
        resourceId: id,
        ipAddress,
        metadata: { code: updated.code },
      },
    });
    return updated;
  }

  async deleteCouponAdmin(
    id: string,
    admin: AuthenticatedUser,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.coupon.findUnique({
      where: { id },
      include: { _count: { select: { redemptions: true } } },
    });
    if (!existing) {
      throw new NotFoundException(`Coupon ${id} not found.`);
    }

    if (existing._count.redemptions > 0) {
      await this.prisma.coupon.update({
        where: { id },
        data: { isActive: false },
      });
      await this.prisma.adminAuditLog.create({
        data: {
          adminUserId: admin.userId,
          action: 'COUPON_DEACTIVATED',
          resourceType: 'Coupon',
          resourceId: id,
          ipAddress,
          metadata: { code: existing.code, reason: 'Has redemption history' },
        },
      });
      return { deleted: false, deactivated: true };
    }

    await this.prisma.coupon.delete({ where: { id } });
    await this.prisma.adminAuditLog.create({
      data: {
        adminUserId: admin.userId,
        action: 'COUPON_DELETED',
        resourceType: 'Coupon',
        resourceId: id,
        ipAddress,
        metadata: { code: existing.code },
      },
    });
    return { deleted: true, deactivated: false };
  }

  async getCouponRedemptionsAdmin(couponId: string) {
    return this.prisma.couponRedemption.findMany({
      where: { couponId },
      include: {
        order: {
          select: {
            id: true,
            orderNumber: true,
            totalInr: true,
            status: true,
            createdAt: true,
            customer: { select: { id: true, fullName: true, email: true } },
          },
        },
      },
      orderBy: { redeemedAt: 'desc' },
    });
  }

  async getCouponAnalyticsAdmin(from?: string, to?: string) {
    const now = new Date();
    const dateFilter =
      from || to
        ? {
            redeemedAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(`${to}T23:59:59.999Z`) } : {}),
            },
          }
        : undefined;

    const [coupons, redemptions] = await Promise.all([
      this.prisma.coupon.findMany({ include: COUPON_INCLUDE }),
      this.prisma.couponRedemption.findMany({
        where: dateFilter,
        include: {
          coupon: { select: { id: true, code: true, title: true } },
          order: {
            select: {
              totalInr: true,
              status: true,
              customer: { select: { id: true, fullName: true, email: true } },
            },
          },
        },
        orderBy: { redeemedAt: 'desc' },
      }),
    ]);

    const activeCoupons = coupons.filter(
      (c) => c.isActive && c.startDate <= now && c.expiryDate >= now,
    ).length;
    const expiredCoupons = coupons.filter((c) => c.expiryDate < now).length;

    const appliedRedemptions = redemptions.filter(
      (r) => r.status === CouponRedemptionStatus.APPLIED,
    );
    const totalDiscountPaise = appliedRedemptions.reduce(
      (sum, r) => sum + rupeesToPaise(r.discountAmountInr),
      0,
    );
    const totalRevenuePaise = appliedRedemptions.reduce(
      (sum, r) => sum + rupeesToPaise(r.order.totalInr),
      0,
    );

    const byCoupon = new Map<
      string,
      { couponId: string; code: string; title: string; count: number; discountPaise: number; revenuePaise: number }
    >();
    const byCustomer = new Map<
      string,
      { customerId: string; name: string; email: string; count: number; discountPaise: number }
    >();

    for (const r of appliedRedemptions) {
      const ce = byCoupon.get(r.couponId) ?? {
        couponId: r.couponId,
        code: r.coupon.code,
        title: r.coupon.title,
        count: 0,
        discountPaise: 0,
        revenuePaise: 0,
      };
      ce.count += 1;
      ce.discountPaise += rupeesToPaise(r.discountAmountInr);
      ce.revenuePaise += rupeesToPaise(r.order.totalInr);
      byCoupon.set(r.couponId, ce);

      const cu = byCustomer.get(r.order.customer.id) ?? {
        customerId: r.order.customer.id,
        name: r.order.customer.fullName,
        email: r.order.customer.email,
        count: 0,
        discountPaise: 0,
      };
      cu.count += 1;
      cu.discountPaise += rupeesToPaise(r.discountAmountInr);
      byCustomer.set(r.order.customer.id, cu);
    }

    return {
      summary: {
        totalCoupons: coupons.length,
        activeCoupons,
        expiredCoupons,
        totalRedemptions: appliedRedemptions.length,
        restoredRedemptions: redemptions.length - appliedRedemptions.length,
        totalDiscountGivenInr: paiseToRupees(totalDiscountPaise),
        couponRevenueInr: paiseToRupees(totalRevenuePaise),
      },
      topCoupons: Array.from(byCoupon.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 10)
        .map((c) => ({
          couponId: c.couponId,
          code: c.code,
          title: c.title,
          redemptions: c.count,
          discountGivenInr: paiseToRupees(c.discountPaise),
          revenueGeneratedInr: paiseToRupees(c.revenuePaise),
        })),
      customerUsage: Array.from(byCustomer.values())
        .sort((a, b) => b.count - a.count)
        .slice(0, 15)
        .map((cu) => ({
          customerId: cu.customerId,
          name: cu.name,
          email: cu.email,
          redemptions: cu.count,
          totalSavedInr: paiseToRupees(cu.discountPaise),
        })),
    };
  }
}
