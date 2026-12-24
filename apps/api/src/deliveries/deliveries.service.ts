import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import crypto from 'node:crypto';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { Prisma } from '../generated/prisma/client.js';
import {
  DeliveryStatus,
  FarmerOrderStatus,
  NotificationChannel,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  PickupStopStatus,
  UserRole,
} from '../generated/prisma/enums.js';
import { MapsProvider } from '../integrations/maps.provider.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { RealtimeService } from '../realtime/realtime.service.js';
import type { AssignDeliveryDto } from './dto/assign-delivery.dto.js';
import type {
  CompleteDeliveryDto,
  UpdateDeliveryLocationDto,
  UpdatePickupStopDto,
} from './dto/delivery-actions.dto.js';
import type { UpdateDeliveryPartnerProfileDto } from './dto/update-delivery-partner-profile.dto.js';

const ZERO_DECIMAL = new Prisma.Decimal('0.00');

const SAFE_DELIVERY_SELECT = {
  id: true,
  orderId: true,
  deliveryPartnerId: true,
  status: true,
  pickupNotes: true,
  otpVerifiedAt: true,
  proofImageUrl: true,
  failureReason: true,
  rejectionReason: true,
  deliveryFeeEarnedInr: true,
  codCollectedAmountInr: true,
  codCollectedAt: true,
  codCollectedByPartnerId: true,
  codReconciledAt: true,
  codReconciledById: true,
  codReconcileNotes: true,
  assignedAt: true,
  acceptedAt: true,
  rejectedAt: true,
  pickupStartedAt: true,
  pickedUpAt: true,
  outForDeliveryAt: true,
  deliveredAt: true,
  failedAt: true,
  updatedAt: true,
  order: {
    select: {
      id: true,
      orderNumber: true,
      customerId: true,
      status: true,
      shippingLabel: true,
      shippingRecipientName: true,
      shippingPhone: true,
      shippingStreet: true,
      shippingCity: true,
      shippingState: true,
      shippingPostalCode: true,
      subtotalInr: true,
      deliveryFeeInr: true,
      discountInr: true,
      totalInr: true,
      notes: true,
      createdAt: true,
      customer: {
        select: { id: true, fullName: true, phone: true },
      },
      items: true,
      payments: {
        select: {
          id: true,
          method: true,
          status: true,
          amountInr: true,
          paidAt: true,
        },
        orderBy: { attemptNumber: 'desc' as const },
        take: 1,
      },
    },
  },
  pickupStops: {
    orderBy: { stopSequence: 'asc' as const },
    include: {
      farmerOrder: {
        select: {
          id: true,
          farmerOrderNumber: true,
          status: true,
          subtotalInr: true,
          items: true,
          farmer: {
            select: {
              id: true,
              farmName: true,
              addressLine: true,
              locationName: true,
              city: true,
              state: true,
              postalCode: true,
              user: { select: { fullName: true, phone: true } },
            },
          },
        },
      },
    },
  },
  deliveryPartner: {
    select: {
      id: true,
      userId: true,
      vehicleType: true,
      vehicleNumber: true,
      serviceArea: true,
      isAvailable: true,
      isVerified: true,
      profilePhotoUrl: true,
      user: { select: { id: true, fullName: true, phone: true } },
    },
  },
} satisfies Prisma.DeliveryAssignmentSelect;

function getOtpPepper(): string {
  const configured = process.env.AUTH_TOKEN_PEPPER?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('AUTH_TOKEN_PEPPER is required in production mode.');
  }
  return configured || 'farmora-dev-otp-pepper';
}

function hashOtp(otp: string): string {
  return crypto
    .createHash('sha256')
    .update(`${getOtpPepper()}:${otp.trim()}`)
    .digest('hex');
}

function safeTimingEqualHex(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function formatFarmAddress(farmer: {
  addressLine?: string | null;
  locationName: string;
  city: string;
  state: string;
  postalCode: string;
}): string {
  return [
    farmer.addressLine,
    farmer.locationName,
    `${farmer.city}, ${farmer.state} - ${farmer.postalCode}`,
  ]
    .filter(Boolean)
    .join(', ');
}

@Injectable()
export class DeliveriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
    @Optional() private readonly realtime?: RealtimeService,
    @Optional() private readonly maps?: MapsProvider,
  ) {}

  private async publishDeliveryRealtime(params: {
    type:
      | 'DELIVERY_ASSIGNED'
      | 'DELIVERY_PICKUP_UPDATED'
      | 'DELIVERY_STATUS_UPDATED'
      | 'DELIVERY_LOCATION_UPDATED';
    orderId: string;
    deliveryId: string;
    deliveryStatus: DeliveryStatus;
    partnerUserId?: string | null;
    location?: { latitude: number; longitude: number; updatedAt: string };
  }): Promise<void> {
    if (!this.realtime) return;
    const order = await this.prisma.order.findUnique({
      where: { id: params.orderId },
      select: {
        orderNumber: true,
        status: true,
        customerId: true,
        farmerOrders: { select: { farmer: { select: { userId: true } } } },
      },
    });
    if (!order) return;

    this.realtime.publishOrderEvent({
      type: params.type,
      orderId: params.orderId,
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      deliveryId: params.deliveryId,
      deliveryStatus: params.deliveryStatus,
      customerId: order.customerId,
      farmerUserIds: order.farmerOrders.map((fo) => fo.farmer.userId),
      partnerUserId: params.partnerUserId,
      location: params.location,
      timestamp: new Date().toISOString(),
    });
  }

  private async requirePartnerProfile(userId: string) {
    const profile = await this.prisma.deliveryPartnerProfile.findUnique({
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
        _count: { select: { deliveries: true } },
      },
    });
    if (!profile) {
      throw new ForbiddenException('Delivery partner profile not found.');
    }
    return profile;
  }

  private async requireAssignmentWithOwnership(
    id: string,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.prisma.deliveryAssignment.findUnique({
      where: { id },
      include: {
        deliveryPartner: { select: { id: true, userId: true } },
        pickupStops: { orderBy: { stopSequence: 'asc' } },
        order: {
          include: {
            payments: { orderBy: { attemptNumber: 'desc' } },
          },
        },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Delivery assignment ${id} not found.`);
    }

    if (
      actor.role === UserRole.DELIVERY_PARTNER &&
      existing.deliveryPartner.userId !== actor.userId
    ) {
      throw new ForbiddenException(
        'Delivery partners can only access or modify their own assignments.',
      );
    }

    return existing;
  }

  async updatePartnerLocation(
    assignmentId: string,
    dto: UpdateDeliveryLocationDto,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.requireAssignmentWithOwnership(
      assignmentId,
      actor,
    );

    if (!dto.consent) {
      throw new BadRequestException(
        'Explicit delivery partner location sharing consent is required.',
      );
    }

    if (
      existing.status === DeliveryStatus.DELIVERED ||
      existing.status === DeliveryStatus.FAILED ||
      existing.status === DeliveryStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot share live location once delivery is ${existing.status}.`,
      );
    }

    const now = new Date();
    const updated = await this.prisma.deliveryAssignment.update({
      where: { id: assignmentId },
      data: {
        partnerLat: new Prisma.Decimal(dto.latitude.toFixed(6)),
        partnerLng: new Prisma.Decimal(dto.longitude.toFixed(6)),
        partnerLocationConsent: true,
        partnerLocationUpdatedAt: now,
      },
      select: {
        id: true,
        orderId: true,
        status: true,
        partnerLocationConsent: true,
        partnerLocationUpdatedAt: true,
      },
    });

    await this.publishDeliveryRealtime({
      type: 'DELIVERY_LOCATION_UPDATED',
      orderId: existing.orderId,
      deliveryId: assignmentId,
      deliveryStatus: existing.status,
      partnerUserId: existing.deliveryPartner.userId,
      location: {
        latitude: dto.latitude,
        longitude: dto.longitude,
        updatedAt: now.toISOString(),
      },
    });

    return updated;
  }

  async getDeliveryRoute(assignmentId: string, actor: AuthenticatedUser) {
    const assignment = await this.prisma.deliveryAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        deliveryPartner: {
          select: {
            id: true,
            userId: true,
            vehicleType: true,
            vehicleNumber: true,
            user: { select: { fullName: true, phone: true } },
          },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            status: true,
            customerId: true,
            shippingLabel: true,
            shippingRecipientName: true,
            shippingStreet: true,
            shippingCity: true,
            shippingState: true,
            shippingPostalCode: true,
            shippingLatitude: true,
            shippingLongitude: true,
            customer: { select: { fullName: true } },
            address: { select: { latitude: true, longitude: true } },
          },
        },
        pickupStops: {
          orderBy: { stopSequence: 'asc' },
          include: {
            farmerOrder: {
              select: {
                farmer: {
                  select: {
                    farmName: true,
                    addressLine: true,
                    locationName: true,
                    city: true,
                    state: true,
                    postalCode: true,
                    latitude: true,
                    longitude: true,
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!assignment) {
      throw new NotFoundException(`Delivery assignment ${assignmentId} not found.`);
    }

    if (
      actor.role === UserRole.CUSTOMER &&
      assignment.order.customerId !== actor.userId
    ) {
      throw new ForbiddenException('Access denied to this delivery route.');
    }
    if (
      actor.role === UserRole.DELIVERY_PARTNER &&
      assignment.deliveryPartner.userId !== actor.userId
    ) {
      throw new ForbiddenException('Access denied to this delivery route.');
    }

    const stops = assignment.pickupStops.map((stop) => {
      const f = stop.farmerOrder.farmer;
      return {
        stopId: stop.id,
        stopSequence: stop.stopSequence,
        status: stop.status,
        label: stop.farmNameSnapshot,
        address: stop.farmAddressSnapshot ?? formatFarmAddress(f),
        latitude: f.latitude !== null ? Number(f.latitude) : null,
        longitude: f.longitude !== null ? Number(f.longitude) : null,
      };
    });

    const destLat =
      assignment.order.shippingLatitude !== null
        ? Number(assignment.order.shippingLatitude)
        : assignment.order.address?.latitude !== null &&
            assignment.order.address?.latitude !== undefined
          ? Number(assignment.order.address.latitude)
          : null;
    const destLng =
      assignment.order.shippingLongitude !== null
        ? Number(assignment.order.shippingLongitude)
        : assignment.order.address?.longitude !== null &&
            assignment.order.address?.longitude !== undefined
          ? Number(assignment.order.address.longitude)
          : null;
    const customerName =
      assignment.order.shippingRecipientName ??
      assignment.order.customer?.fullName ??
      'Customer';
    const destAddress = `${assignment.order.shippingStreet}, ${assignment.order.shippingCity}, ${assignment.order.shippingState} - ${assignment.order.shippingPostalCode}`;
    const destinationDirectionsUrl =
      destLat !== null && destLng !== null
        ? `https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=driving`
        : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destAddress)}&travelmode=driving`;

    const destination = {
      label: 'Your Delivery Location',
      customerName,
      addressLabel: assignment.order.shippingLabel,
      address: destAddress,
      latitude: destLat,
      longitude: destLng,
      directionsUrl: destinationDirectionsUrl,
    };

    // Privacy invariant: NEVER expose partner live coordinates after delivery completion/failure/cancellation
    const isTerminal =
      assignment.status === DeliveryStatus.DELIVERED ||
      assignment.status === DeliveryStatus.FAILED ||
      assignment.status === DeliveryStatus.CANCELLED ||
      assignment.order.status === OrderStatus.DELIVERED ||
      assignment.order.status === OrderStatus.CANCELLED;

    const isLiveActive =
      !isTerminal &&
      assignment.partnerLocationConsent &&
      assignment.partnerLat !== null &&
      assignment.partnerLng !== null;

    // Route dynamically starts from live partner GPS when active, then remaining unpicked farms, then customer
    const remainingStops = isLiveActive
      ? [
          {
            label: assignment.deliveryPartner.user.fullName,
            address: `${Number(assignment.partnerLat)},${Number(assignment.partnerLng)}`,
            latitude: Number(assignment.partnerLat),
            longitude: Number(assignment.partnerLng),
          },
          ...stops.filter(
            (s) =>
              s.status !== PickupStopStatus.PICKED_UP &&
              s.status !== PickupStopStatus.SKIPPED,
          ),
        ]
      : stops;

    const routeEstimate = this.maps
      ? await this.maps.calculateRoute(remainingStops, destination)
      : {
          provider: 'haversine',
          distanceKm: null,
          estimatedMinutes: Math.max(15, remainingStops.length * 15),
          directionsUrl: null,
          waypoints: [...remainingStops, destination],
          routePolyline: [],
        };

    return {
      assignmentId: assignment.id,
      orderId: assignment.order.id,
      orderNumber: assignment.order.orderNumber,
      orderStatus: assignment.order.status,
      deliveryStatus: assignment.status,
      isLiveTrackingActive: !isTerminal,
      partner: {
        name: assignment.deliveryPartner.user.fullName,
        phone: assignment.deliveryPartner.user.phone,
        vehicleType: assignment.deliveryPartner.vehicleType,
        vehicleNumber: assignment.deliveryPartner.vehicleNumber,
      },
      stops,
      destination,
      route: routeEstimate,
      partnerLocation: isLiveActive
        ? {
            latitude: Number(assignment.partnerLat),
            longitude: Number(assignment.partnerLng),
            updatedAt: assignment.partnerLocationUpdatedAt,
          }
        : null,
    };
  }

  async getMyProfile(userId: string) {
    return this.requirePartnerProfile(userId);
  }

  async updateMyProfile(
    userId: string,
    dto: UpdateDeliveryPartnerProfileDto,
  ) {
    const existing = await this.requirePartnerProfile(userId);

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

      await tx.deliveryPartnerProfile.update({
        where: { id: existing.id },
        data: {
          ...(dto.vehicleType !== undefined
            ? { vehicleType: dto.vehicleType.trim() }
            : {}),
          ...(dto.vehicleNumber !== undefined
            ? { vehicleNumber: dto.vehicleNumber.trim() || null }
            : {}),
          ...(dto.licenseReference !== undefined
            ? { licenseReference: dto.licenseReference.trim() || null }
            : {}),
          ...(dto.serviceArea !== undefined
            ? { serviceArea: dto.serviceArea.trim() }
            : {}),
          ...(dto.addressLine !== undefined
            ? { addressLine: dto.addressLine.trim() || null }
            : {}),
          ...(dto.city !== undefined ? { city: dto.city.trim() || null } : {}),
          ...(dto.state !== undefined
            ? { state: dto.state.trim() || null }
            : {}),
          ...(dto.postalCode !== undefined
            ? { postalCode: dto.postalCode.trim() || null }
            : {}),
          ...(dto.profilePhotoUrl !== undefined
            ? { profilePhotoUrl: dto.profilePhotoUrl.trim() || null }
            : {}),
          ...(dto.licenseImageUrl !== undefined
            ? { licenseImageUrl: dto.licenseImageUrl.trim() || null }
            : {}),
          ...(dto.documentUrls !== undefined
            ? {
                documentUrls: dto.documentUrls
                  .map((u) => u.trim())
                  .filter(Boolean)
                  .slice(0, 6),
              }
            : {}),
        },
      });
    });

    return this.getMyProfile(userId);
  }

  async setAvailability(userId: string, isAvailable: boolean) {
    const existing = await this.requirePartnerProfile(userId);
    await this.prisma.deliveryPartnerProfile.update({
      where: { id: existing.id },
      data: { isAvailable },
    });
    return this.getMyProfile(userId);
  }

  async getDashboard(userId: string) {
    const partner = await this.requirePartnerProfile(userId);

    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );

    const [deliveries, availablePoolCount, unreadNotificationsCount] =
      await Promise.all([
        this.prisma.deliveryAssignment.findMany({
          where: { deliveryPartnerId: partner.id },
          select: SAFE_DELIVERY_SELECT,
          orderBy: { assignedAt: 'desc' },
        }),
        partner.isVerified && partner.isAvailable
          ? this.prisma.order.count({
              where: {
                delivery: null,
                status: {
                  notIn: [OrderStatus.CANCELLED, OrderStatus.DELIVERED],
                },
                farmerOrders: {
                  some: {
                    status: {
                      in: [
                        FarmerOrderStatus.PACKED,
                        FarmerOrderStatus.READY_FOR_PICKUP,
                      ],
                    },
                  },
                },
              },
            })
          : Promise.resolve(0),
        this.prisma.notificationEvent.count({
          where: { recipientUserId: userId, readAt: null },
        }),
      ]);

    const newAssignmentsCount = deliveries.filter(
      (d) => d.status === DeliveryStatus.ASSIGNED,
    ).length;
    const acceptedCount = deliveries.filter(
      (d) => d.status === DeliveryStatus.ACCEPTED,
    ).length;
    const pickupsPendingCount = deliveries.filter(
      (d) =>
        d.status === DeliveryStatus.ASSIGNED ||
        d.status === DeliveryStatus.ACCEPTED ||
        d.status === DeliveryStatus.PICKUP_IN_PROGRESS,
    ).length;
    const inProgressCount = deliveries.filter(
      (d) =>
        d.status === DeliveryStatus.PICKUP_IN_PROGRESS ||
        d.status === DeliveryStatus.PICKED_UP ||
        d.status === DeliveryStatus.IN_TRANSIT ||
        d.status === DeliveryStatus.OUT_FOR_DELIVERY,
    ).length;
    const completedDeliveries = deliveries.filter(
      (d) => d.status === DeliveryStatus.DELIVERED,
    );
    const failedCount = deliveries.filter(
      (d) => d.status === DeliveryStatus.FAILED,
    ).length;

    const dailyEarnings = completedDeliveries
      .filter((d) => d.deliveredAt && d.deliveredAt >= startOfToday)
      .reduce(
        (sum, d) => sum.add(d.deliveryFeeEarnedInr).toDecimalPlaces(2),
        ZERO_DECIMAL,
      );
    const monthlyEarnings = completedDeliveries
      .filter((d) => d.deliveredAt && d.deliveredAt >= startOfMonth)
      .reduce(
        (sum, d) => sum.add(d.deliveryFeeEarnedInr).toDecimalPlaces(2),
        ZERO_DECIMAL,
      );
    const pendingCodToRemit = deliveries
      .filter((d) => d.codCollectedAmountInr && !d.codReconciledAt)
      .reduce(
        (sum, d) =>
          sum.add(d.codCollectedAmountInr ?? ZERO_DECIMAL).toDecimalPlaces(2),
        ZERO_DECIMAL,
      );

    const activeDeliveries = deliveries
      .filter(
        (d) =>
          d.status !== DeliveryStatus.DELIVERED &&
          d.status !== DeliveryStatus.FAILED &&
          d.status !== DeliveryStatus.CANCELLED,
      )
      .slice(0, 6);

    return {
      partner: {
        id: partner.id,
        fullName: partner.user.fullName,
        vehicleType: partner.vehicleType,
        serviceArea: partner.serviceArea,
        isAvailable: partner.isAvailable,
        isVerified: partner.isVerified,
        profilePhotoUrl: partner.profilePhotoUrl,
      },
      summary: {
        availablePoolCount,
        newAssignmentsCount,
        acceptedCount,
        pickupsPendingCount,
        inProgressCount,
        completedCount: completedDeliveries.length,
        failedCount,
        dailyEarningsInr: dailyEarnings.toFixed(2),
        monthlyEarningsInr: monthlyEarnings.toFixed(2),
        pendingCodToRemitInr: pendingCodToRemit.toFixed(2),
      },
      activeDeliveries,
      unreadNotificationsCount,
    };
  }

  async getHistoryAndEarnings(userId: string) {
    const partner = await this.requirePartnerProfile(userId);
    const now = new Date();
    const startOfToday = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
    );
    const startOfMonth = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
    );

    const deliveries = await this.prisma.deliveryAssignment.findMany({
      where: {
        deliveryPartnerId: partner.id,
        status: { in: [DeliveryStatus.DELIVERED, DeliveryStatus.FAILED] },
      },
      select: SAFE_DELIVERY_SELECT,
      orderBy: { updatedAt: 'desc' },
    });

    const completedDeliveries = deliveries.filter(
      (d) => d.status === DeliveryStatus.DELIVERED,
    );
    const failedDeliveries = deliveries.filter(
      (d) => d.status === DeliveryStatus.FAILED,
    );

    const dailyMap = new Map<
      string,
      { date: string; count: number; earnings: Prisma.Decimal }
    >();
    const monthlyMap = new Map<
      string,
      { month: string; count: number; earnings: Prisma.Decimal }
    >();

    for (const del of completedDeliveries) {
      const refDate = del.deliveredAt ?? del.updatedAt;
      const dayKey = refDate.toISOString().slice(0, 10);
      const monthKey = refDate.toISOString().slice(0, 7);

      const dEntry = dailyMap.get(dayKey) ?? {
        date: dayKey,
        count: 0,
        earnings: ZERO_DECIMAL,
      };
      dEntry.count += 1;
      dEntry.earnings = dEntry.earnings
        .add(del.deliveryFeeEarnedInr)
        .toDecimalPlaces(2);
      dailyMap.set(dayKey, dEntry);

      const mEntry = monthlyMap.get(monthKey) ?? {
        month: monthKey,
        count: 0,
        earnings: ZERO_DECIMAL,
      };
      mEntry.count += 1;
      mEntry.earnings = mEntry.earnings
        .add(del.deliveryFeeEarnedInr)
        .toDecimalPlaces(2);
      monthlyMap.set(monthKey, mEntry);
    }

    const todayDelivered = completedDeliveries.filter(
      (d) => d.deliveredAt && d.deliveredAt >= startOfToday,
    );
    const monthDelivered = completedDeliveries.filter(
      (d) => d.deliveredAt && d.deliveredAt >= startOfMonth,
    );

    const totalEarned = completedDeliveries.reduce(
      (sum, d) => sum.add(d.deliveryFeeEarnedInr).toDecimalPlaces(2),
      ZERO_DECIMAL,
    );

    return {
      completedDeliveries,
      failedDeliveries,
      dailyStats: {
        todayCount: todayDelivered.length,
        todayEarningsInr: todayDelivered
          .reduce(
            (s, d) => s.add(d.deliveryFeeEarnedInr).toDecimalPlaces(2),
            ZERO_DECIMAL,
          )
          .toFixed(2),
        breakdown: Array.from(dailyMap.values()).map((d) => ({
          date: d.date,
          count: d.count,
          earningsInr: d.earnings.toFixed(2),
        })),
      },
      monthlyStats: {
        monthCount: monthDelivered.length,
        monthEarningsInr: monthDelivered
          .reduce(
            (s, d) => s.add(d.deliveryFeeEarnedInr).toDecimalPlaces(2),
            ZERO_DECIMAL,
          )
          .toFixed(2),
        breakdown: Array.from(monthlyMap.values()).map((m) => ({
          month: m.month,
          count: m.count,
          earningsInr: m.earnings.toFixed(2),
        })),
      },
      totalEarnedInr: totalEarned.toFixed(2),
      completedCount: completedDeliveries.length,
      failedCount: failedDeliveries.length,
    };
  }

  async listAvailableOrders(userId: string) {
    const partner = await this.requirePartnerProfile(userId);
    if (!partner.isVerified || !partner.isAvailable) {
      return [];
    }

    return this.prisma.order.findMany({
      where: {
        delivery: null,
        status: { notIn: [OrderStatus.CANCELLED, OrderStatus.DELIVERED] },
        farmerOrders: {
          some: {
            status: {
              in: [
                FarmerOrderStatus.PACKED,
                FarmerOrderStatus.READY_FOR_PICKUP,
              ],
            },
          },
          none: {
            status: {
              in: [FarmerOrderStatus.PENDING, FarmerOrderStatus.CONFIRMED],
            },
          },
        },
      },
      select: {
        id: true,
        orderNumber: true,
        status: true,
        shippingLabel: true,
        shippingCity: true,
        shippingState: true,
        shippingPostalCode: true,
        deliveryFeeInr: true,
        totalInr: true,
        createdAt: true,
        farmerOrders: {
          where: {
            status: {
              notIn: [FarmerOrderStatus.CANCELLED, FarmerOrderStatus.REJECTED],
            },
          },
          select: {
            id: true,
            farmerOrderNumber: true,
            status: true,
            farmer: {
              select: { id: true, farmName: true, city: true, state: true },
            },
          },
        },
        payments: {
          select: { method: true, status: true, amountInr: true },
          take: 1,
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async claimOrder(orderId: string, actor: AuthenticatedUser) {
    const partner = await this.requirePartnerProfile(actor.userId);
    if (!partner.isVerified) {
      throw new ForbiddenException(
        'Your delivery partner account must be approved by an admin before claiming deliveries.',
      );
    }
    if (!partner.isAvailable) {
      throw new BadRequestException(
        'Switch your availability Online before claiming deliveries.',
      );
    }

    return this.createAssignmentInternal({
      orderId,
      deliveryPartnerId: partner.id,
      initialStatus: DeliveryStatus.ACCEPTED,
      actorId: actor.userId,
      actorRole: actor.role,
    });
  }

  async listDeliveries(
    actor: AuthenticatedUser,
    deliveryPartnerId?: string,
    status?: DeliveryStatus,
  ) {
    let targetPartnerId = deliveryPartnerId;

    if (actor.role === UserRole.DELIVERY_PARTNER) {
      const ownPartner = await this.requirePartnerProfile(actor.userId);
      if (deliveryPartnerId && deliveryPartnerId !== ownPartner.id) {
        throw new ForbiddenException(
          'Delivery partners can only view their own assignments.',
        );
      }
      targetPartnerId = ownPartner.id;
    }

    return this.prisma.deliveryAssignment.findMany({
      where: {
        ...(targetPartnerId ? { deliveryPartnerId: targetPartnerId } : {}),
        ...(status ? { status } : {}),
      },
      select: SAFE_DELIVERY_SELECT,
      orderBy: { assignedAt: 'desc' },
    });
  }

  async getDeliveryDetail(id: string, actor: AuthenticatedUser) {
    await this.requireAssignmentWithOwnership(id, actor);
    return this.prisma.deliveryAssignment.findUniqueOrThrow({
      where: { id },
      select: SAFE_DELIVERY_SELECT,
    });
  }

  async assignDelivery(dto: AssignDeliveryDto) {
    return this.createAssignmentInternal({
      orderId: dto.orderId,
      deliveryPartnerId: dto.deliveryPartnerId,
      pickupNotes: dto.pickupNotes,
      initialStatus: DeliveryStatus.ASSIGNED,
      actorRole: UserRole.ADMIN,
    });
  }

  private async createAssignmentInternal(input: {
    orderId: string;
    deliveryPartnerId: string;
    pickupNotes?: string;
    initialStatus: DeliveryStatus;
    actorId?: string;
    actorRole: UserRole;
  }) {
    const outcome = await this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: input.orderId },
        include: {
          farmerOrders: {
            include: {
              items: true,
              farmer: {
                select: {
                  farmName: true,
                  addressLine: true,
                  locationName: true,
                  city: true,
                  state: true,
                  postalCode: true,
                  user: { select: { phone: true } },
                },
              },
            },
          },
        },
      });
      if (!order) {
        throw new NotFoundException(`Order ${input.orderId} not found.`);
      }
      if (
        order.status === OrderStatus.CANCELLED ||
        order.status === OrderStatus.DELIVERED
      ) {
        throw new BadRequestException(
          `Cannot assign delivery to an order with status ${order.status}.`,
        );
      }

      const activeFarmerOrders = order.farmerOrders.filter(
        (fo) =>
          fo.status !== FarmerOrderStatus.CANCELLED &&
          fo.status !== FarmerOrderStatus.REJECTED,
      );
      if (activeFarmerOrders.length === 0) {
        throw new BadRequestException(
          'Order has no active farmer sub-orders for pickup.',
        );
      }

      const partner = await tx.deliveryPartnerProfile.findUnique({
        where: { id: input.deliveryPartnerId },
      });
      if (!partner) {
        throw new NotFoundException(
          `Delivery partner ${input.deliveryPartnerId} not found.`,
        );
      }
      if (!partner.isVerified) {
        throw new BadRequestException(
          'Delivery partner is not approved/verified by an admin yet.',
        );
      }
      if (!partner.isAvailable) {
        throw new BadRequestException(
          'Delivery partner is currently offline/unavailable.',
        );
      }

      const existing = await tx.deliveryAssignment.findUnique({
        where: { orderId: input.orderId },
      });
      if (existing) {
        throw new BadRequestException(
          'Order already has a delivery assignment.',
        );
      }

      const now = new Date();
      const assignment = await tx.deliveryAssignment.create({
        data: {
          orderId: input.orderId,
          deliveryPartnerId: input.deliveryPartnerId,
          status: input.initialStatus,
          ...(input.initialStatus === DeliveryStatus.ACCEPTED
            ? { acceptedAt: now }
            : {}),
          pickupNotes: input.pickupNotes?.trim(),
        },
      });

      await tx.deliveryPickupStop.createMany({
        data: activeFarmerOrders.map((farmerOrder, index) => ({
          deliveryAssignmentId: assignment.id,
          farmerOrderId: farmerOrder.id,
          stopSequence: index + 1,
          farmNameSnapshot: farmerOrder.farmer.farmName,
          farmAddressSnapshot: formatFarmAddress(farmerOrder.farmer),
          farmPhoneSnapshot: farmerOrder.farmer.user.phone,
          pickedUpItemsSummary: farmerOrder.items
            .map((i) => `${i.produceNameSnapshot} (${i.quantity.toString()})`)
            .join(', ')
            .slice(0, 480),
          pickupNotes: input.pickupNotes?.trim(),
        })),
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: order.id,
          fromStatus: order.status,
          toStatus: order.status,
          actorId: input.actorId,
          actorRole: input.actorRole,
          reason:
            input.initialStatus === DeliveryStatus.ACCEPTED
              ? `Delivery partner claimed order with ${activeFarmerOrders.length} farm stop(s)`
              : `Delivery partner assigned with ${activeFarmerOrders.length} farm pickup stop(s)`,
        },
      });

      await this.notifications.emit(
        {
          recipientUserId: partner.userId,
          eventType: 'NEW_DELIVERY_ASSIGNMENT',
          title: 'New Delivery Assignment',
          message: `Order ${order.orderNumber} (${activeFarmerOrders.length} farm pickup stop(s)) is ready.`,
          referenceType: 'DeliveryAssignment',
          referenceId: assignment.id,
          metadata: {
            orderId: order.id,
            orderNumber: order.orderNumber,
          },
        },
        tx,
      );

      if (input.initialStatus === DeliveryStatus.ACCEPTED) {
        await this.notifications.emit(
          {
            recipientUserId: order.customerId,
            eventType: 'DELIVERY_ASSIGNMENT_ACCEPTED',
            title: 'Delivery Partner Assigned',
            message: `A FARMORA delivery partner accepted your order ${order.orderNumber}.`,
            referenceType: 'Order',
            referenceId: order.id,
          },
          tx,
        );
      }

      const result = await tx.deliveryAssignment.findUniqueOrThrow({
        where: { id: assignment.id },
        select: SAFE_DELIVERY_SELECT,
      });

      return {
        result,
        orderNumber: order.orderNumber,
        orderId: order.id,
        customerId: order.customerId,
        partnerUserId: partner.userId,
        stopsCount: activeFarmerOrders.length,
      };
    });

    await this.notifications.dispatchExternalChannels({
      recipientUserId: outcome.partnerUserId,
      eventType: 'NEW_DELIVERY_ASSIGNMENT',
      category: 'DELIVERY',
      title: 'New Delivery Assignment',
      message: `Order ${outcome.orderNumber} (${outcome.stopsCount} farm stop(s)) is assigned for pickup.`,
      channels: [NotificationChannel.PUSH, NotificationChannel.EMAIL],
      dedupeKey: `delivery-assigned-${outcome.result.id}-${outcome.partnerUserId}`,
      referenceType: 'DeliveryAssignment',
      referenceId: outcome.result.id,
    });

    if (input.initialStatus === DeliveryStatus.ACCEPTED) {
      await this.notifications.dispatchExternalChannels({
        recipientUserId: outcome.customerId,
        eventType: 'DELIVERY_ASSIGNMENT_ACCEPTED',
        category: 'DELIVERY',
        title: 'Delivery Partner Assigned',
        message: `A FARMORA delivery partner accepted your order ${outcome.orderNumber}.`,
        channels: [NotificationChannel.PUSH, NotificationChannel.EMAIL],
        dedupeKey: `delivery-accepted-${outcome.result.id}`,
        referenceType: 'Order',
        referenceId: outcome.orderId,
      });
    }

    await this.publishDeliveryRealtime({
      type: 'DELIVERY_ASSIGNED',
      orderId: outcome.orderId,
      deliveryId: outcome.result.id,
      deliveryStatus: outcome.result.status,
      partnerUserId: outcome.partnerUserId,
    });

    return outcome.result;
  }

  async acceptAssignment(id: string, actor: AuthenticatedUser) {
    const existing = await this.requireAssignmentWithOwnership(id, actor);
    if (existing.status !== DeliveryStatus.ASSIGNED) {
      throw new BadRequestException(
        `Only ASSIGNED deliveries can be accepted (current: ${existing.status}).`,
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.deliveryAssignment.update({
        where: { id },
        data: {
          status: DeliveryStatus.ACCEPTED,
          acceptedAt: new Date(),
        },
        select: SAFE_DELIVERY_SELECT,
      });

      await this.notifications.emit(
        {
          recipientUserId: existing.order.customerId,
          eventType: 'DELIVERY_ASSIGNMENT_ACCEPTED',
          title: 'Delivery Accepted',
          message: `Your delivery partner is heading to collect harvest for ${existing.order.orderNumber}.`,
          referenceType: 'Order',
          referenceId: existing.orderId,
        },
        tx,
      );

      await this.notifications.emit(
        {
          recipientUserId: existing.deliveryPartner.userId,
          eventType: 'DELIVERY_PICKUP_REMINDER',
          title: 'Pickup Stops Ready',
          message: `Please collect ${existing.pickupStops.length} farm stop(s) for ${existing.order.orderNumber}.`,
          referenceType: 'DeliveryAssignment',
          referenceId: id,
        },
        tx,
      );

      return updated;
    });
  }

  async rejectAssignment(id: string, reason: string, actor: AuthenticatedUser) {
    const existing = await this.requireAssignmentWithOwnership(id, actor);
    if (existing.status !== DeliveryStatus.ASSIGNED) {
      throw new BadRequestException(
        `Assignments can only be rejected before acceptance (current: ${existing.status}).`,
      );
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.orderId,
          fromStatus: existing.order.status,
          toStatus: existing.order.status,
          actorId: actor.userId,
          actorRole: actor.role,
          reason: `Delivery partner rejected assignment: ${reason.trim()}`,
        },
      });

      await tx.deliveryAssignment.delete({
        where: { id: existing.id },
      });
    });

    return {
      rejected: true,
      orderId: existing.orderId,
      reason: reason.trim(),
    };
  }

  async updatePickupStop(
    assignmentId: string,
    stopId: string,
    dto: UpdatePickupStopDto,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.requireAssignmentWithOwnership(
      assignmentId,
      actor,
    );

    if (
      existing.status !== DeliveryStatus.ACCEPTED &&
      existing.status !== DeliveryStatus.PICKUP_IN_PROGRESS
    ) {
      throw new BadRequestException(
        `Cannot update farm pickup stops from delivery status ${existing.status}.`,
      );
    }

    const stop = existing.pickupStops.find((s) => s.id === stopId);
    if (!stop) {
      throw new NotFoundException(`Pickup stop ${stopId} not found.`);
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      if (existing.status === DeliveryStatus.ACCEPTED) {
        await tx.deliveryAssignment.update({
          where: { id: assignmentId },
          data: {
            status: DeliveryStatus.PICKUP_IN_PROGRESS,
            pickupStartedAt: now,
          },
        });
      }

      const updatedStop = await tx.deliveryPickupStop.update({
        where: { id: stopId },
        data: {
          status: dto.status,
          ...(dto.status === PickupStopStatus.ARRIVED ? { arrivedAt: now } : {}),
          ...(dto.status === PickupStopStatus.PICKED_UP
            ? { pickedUpAt: now }
            : {}),
          ...(dto.notes !== undefined
            ? { pickupNotes: dto.notes.trim() || null }
            : {}),
          ...(dto.pickedUpItemsSummary !== undefined
            ? { pickedUpItemsSummary: dto.pickedUpItemsSummary.trim() || null }
            : {}),
        },
      });

      if (dto.status === PickupStopStatus.PICKED_UP) {
        const fo = await tx.farmerOrder.findUniqueOrThrow({
          where: { id: stop.farmerOrderId },
        });
        if (
          fo.status === FarmerOrderStatus.CANCELLED ||
          fo.status === FarmerOrderStatus.REJECTED
        ) {
          throw new BadRequestException(
            `Cannot pick up ${fo.farmerOrderNumber} because it is ${fo.status}.`,
          );
        }
        if (fo.status !== FarmerOrderStatus.PICKED_UP) {
          await tx.farmerOrder.update({
            where: { id: fo.id },
            data: { status: FarmerOrderStatus.PICKED_UP },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: existing.orderId,
              farmerOrderId: fo.id,
              fromStatus: fo.status,
              toStatus: FarmerOrderStatus.PICKED_UP,
              actorId: actor.userId,
              actorRole: actor.role,
              reason: `Collected from ${stop.farmNameSnapshot}`,
            },
          });
        }
      }

      return updatedStop;
    });
  }

  async completePickupAndStartDelivery(
    assignmentId: string,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.requireAssignmentWithOwnership(
      assignmentId,
      actor,
    );

    if (
      existing.status !== DeliveryStatus.ACCEPTED &&
      existing.status !== DeliveryStatus.PICKUP_IN_PROGRESS &&
      existing.status !== DeliveryStatus.PICKED_UP
    ) {
      throw new BadRequestException(
        `Cannot start customer delivery from status ${existing.status}.`,
      );
    }

    const incompleteStops = existing.pickupStops.filter(
      (s) =>
        s.status !== PickupStopStatus.PICKED_UP &&
        s.status !== PickupStopStatus.SKIPPED,
    );
    if (incompleteStops.length > 0) {
      throw new BadRequestException(
        `Complete all farm pickup stops before starting delivery (${incompleteStops.length} remaining).`,
      );
    }
    const pickedUpCount = existing.pickupStops.filter(
      (s) => s.status === PickupStopStatus.PICKED_UP,
    ).length;
    if (existing.pickupStops.length > 0 && pickedUpCount === 0) {
      throw new BadRequestException(
        'At least one farm pickup stop must be picked up before starting delivery.',
      );
    }

    const otp = crypto.randomInt(100000, 999999).toString();
    const otpHash = hashOtp(otp);
    const otpExpiresAt = new Date(Date.now() + 12 * 60 * 60 * 1000);

    const updated = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const row = await tx.deliveryAssignment.update({
        where: { id: assignmentId },
        data: {
          status: DeliveryStatus.OUT_FOR_DELIVERY,
          pickedUpAt: existing.pickedUpAt ?? now,
          outForDeliveryAt: now,
          deliveryOtpHash: otpHash,
          deliveryOtpExpiresAt: otpExpiresAt,
          deliveryOtpAttempts: 0,
          deliveryOtpLockedUntil: null,
        },
        select: SAFE_DELIVERY_SELECT,
      });

      if (existing.order.status !== OrderStatus.OUT_FOR_DELIVERY) {
        await tx.order.update({
          where: { id: existing.orderId },
          data: { status: OrderStatus.OUT_FOR_DELIVERY },
        });
        await tx.orderStatusHistory.create({
          data: {
            orderId: existing.orderId,
            fromStatus: existing.order.status,
            toStatus: OrderStatus.OUT_FOR_DELIVERY,
            actorId: actor.userId,
            actorRole: actor.role,
            reason: 'All farm stops collected; out for customer delivery',
          },
        });
      }

      await this.notifications.emit(
        {
          recipientUserId: existing.order.customerId,
          eventType: 'CUSTOMER_DELIVERY_OTP',
          title: 'Order Out for Delivery',
          message: `Your order ${existing.order.orderNumber} is out for delivery. Share OTP ${otp} with the delivery partner on arrival.`,
          referenceType: 'Order',
          referenceId: existing.orderId,
          metadata: {
            orderId: existing.orderId,
            orderNumber: existing.order.orderNumber,
            otp,
            expiresAt: otpExpiresAt.toISOString(),
          },
        },
        tx,
      );

      return row;
    });

    await this.notifications.dispatchExternalChannels({
      recipientUserId: existing.order.customerId,
      eventType: 'CUSTOMER_DELIVERY_OTP',
      category: 'DELIVERY',
      title: `Out for Delivery: ${existing.order.orderNumber}`,
      message: `Your FARMORA order ${existing.order.orderNumber} is out for delivery.`,
      smsMessage: `FARMORA Delivery OTP for ${existing.order.orderNumber} is ${otp}. Valid for 12 hours.`,
      channels: [NotificationChannel.PUSH, NotificationChannel.SMS],
      containsSensitiveOtp: true,
      dedupeKey: `out-for-delivery-${assignmentId}-${otpHash.slice(0, 8)}`,
      referenceType: 'Order',
      referenceId: existing.orderId,
    });

    await this.publishDeliveryRealtime({
      type: 'DELIVERY_STATUS_UPDATED',
      orderId: existing.orderId,
      deliveryId: assignmentId,
      deliveryStatus: DeliveryStatus.OUT_FOR_DELIVERY,
      partnerUserId: existing.deliveryPartner.userId,
    });

    return updated;
  }

  async completeDelivery(
    assignmentId: string,
    dto: CompleteDeliveryDto,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.requireAssignmentWithOwnership(
      assignmentId,
      actor,
    );

    if (
      existing.status !== DeliveryStatus.OUT_FOR_DELIVERY &&
      existing.status !== DeliveryStatus.IN_TRANSIT
    ) {
      throw new BadRequestException(
        `Order must be OUT_FOR_DELIVERY before completion (current: ${existing.status}).`,
      );
    }

    const codPayment = existing.order.payments.find(
      (p) => p.method === PaymentMethod.COD,
    );
    const expectedTotal = new Prisma.Decimal(existing.order.totalInr).toDecimalPlaces(2);

    let collectedAmountDecimal: Prisma.Decimal | null = null;
    if (codPayment) {
      if (dto.codCollectedAmountInr === undefined) {
        throw new BadRequestException(
          `COD collection amount (${expectedTotal.toFixed(2)} INR) is required to confirm delivery.`,
        );
      }
      collectedAmountDecimal = new Prisma.Decimal(
        dto.codCollectedAmountInr,
      ).toDecimalPlaces(2);
      if (!collectedAmountDecimal.eq(expectedTotal)) {
        throw new BadRequestException(
          `COD collected amount (${collectedAmountDecimal.toFixed(2)}) must match exact order total (${expectedTotal.toFixed(2)}). Delivery partners cannot alter order prices.`,
        );
      }
    }

    const candidateHash = hashOtp(dto.otp);
    const txOutcome = await this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const fresh = await tx.deliveryAssignment.findUniqueOrThrow({
        where: { id: assignmentId },
      });

      if (
        fresh.status !== DeliveryStatus.OUT_FOR_DELIVERY &&
        fresh.status !== DeliveryStatus.IN_TRANSIT
      ) {
        return { kind: 'bad_status' as const, status: fresh.status };
      }
      if (!fresh.deliveryOtpHash) {
        return { kind: 'no_otp' as const };
      }
      if (fresh.deliveryOtpLockedUntil && fresh.deliveryOtpLockedUntil > now) {
        return { kind: 'locked' as const };
      }
      if (fresh.deliveryOtpExpiresAt && fresh.deliveryOtpExpiresAt < now) {
        return { kind: 'expired' as const };
      }

      if (!safeTimingEqualHex(fresh.deliveryOtpHash, candidateHash)) {
        const nextAttempts = fresh.deliveryOtpAttempts + 1;
        const shouldLock = nextAttempts >= fresh.deliveryOtpMaxAttempts;
        await tx.deliveryAssignment.update({
          where: { id: assignmentId },
          data: {
            deliveryOtpAttempts: { increment: 1 },
            ...(shouldLock
              ? { deliveryOtpLockedUntil: new Date(Date.now() + 15 * 60_000) }
              : {}),
          },
        });
        return { kind: 'invalid_otp' as const, shouldLock };
      }

      const claimed = await tx.deliveryAssignment.updateMany({
        where: {
          id: assignmentId,
          status: {
            in: [DeliveryStatus.OUT_FOR_DELIVERY, DeliveryStatus.IN_TRANSIT],
          },
        },
        data: {
          status: DeliveryStatus.DELIVERED,
          otpVerifiedAt: now,
          deliveredAt: now,
          deliveryOtpAttempts: 0,
          deliveryOtpLockedUntil: null,
          ...(dto.proofImageUrl?.trim()
            ? { proofImageUrl: dto.proofImageUrl.trim() }
            : {}),
          deliveryFeeEarnedInr: existing.order.deliveryFeeInr,
          ...(collectedAmountDecimal
            ? {
                codCollectedAmountInr: collectedAmountDecimal,
                codCollectedAt: now,
                codCollectedByPartnerId: existing.deliveryPartnerId,
              }
            : {}),
        },
      });
      if (claimed.count !== 1) {
        return { kind: 'bad_status' as const, status: fresh.status };
      }

      const updated = await tx.deliveryAssignment.findUniqueOrThrow({
        where: { id: assignmentId },
        select: SAFE_DELIVERY_SELECT,
      });

      await tx.order.update({
        where: { id: existing.orderId },
        data: { status: OrderStatus.DELIVERED },
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.orderId,
          fromStatus: existing.order.status,
          toStatus: OrderStatus.DELIVERED,
          actorId: actor.userId,
          actorRole: actor.role,
          reason: collectedAmountDecimal
            ? `Delivered with OTP verification and COD ₹${collectedAmountDecimal.toFixed(2)} collected`
            : 'Delivered with OTP verification',
        },
      });

      if (codPayment && collectedAmountDecimal) {
        await tx.paymentStatusHistory.create({
          data: {
            paymentId: codPayment.id,
            fromStatus: codPayment.status,
            toStatus: codPayment.status,
            source: 'DELIVERY_COD_COLLECTED',
            actorId: actor.userId,
            reason: `COD cash ₹${collectedAmountDecimal.toFixed(2)} collected by partner; awaiting admin reconciliation`,
          },
        });
      }

      await this.notifications.emit(
        {
          recipientUserId: existing.order.customerId,
          eventType: 'CUSTOMER_DELIVERY_UPDATE',
          title: 'Order Delivered',
          message: `Your order ${existing.order.orderNumber} has been delivered fresh from farm to home.`,
          referenceType: 'Order',
          referenceId: existing.orderId,
        },
        tx,
      );

      if (collectedAmountDecimal) {
        await this.notifications.emitToAdmins(
          {
            eventType: 'ADMIN_COD_RECONCILIATION_PENDING',
            title: `COD Collection Pending Reconciliation (${existing.order.orderNumber})`,
            message: `Partner collected ₹${collectedAmountDecimal.toFixed(2)} COD on ${existing.order.orderNumber}; awaiting admin reconciliation.`,
            referenceType: 'DeliveryAssignment',
            referenceId: assignmentId,
          },
          tx,
        );
      }

      return { kind: 'ok' as const, updated };
    });

    if (txOutcome.kind === 'bad_status') {
      throw new BadRequestException(
        `Order must be OUT_FOR_DELIVERY before completion (current: ${txOutcome.status}).`,
      );
    }
    if (txOutcome.kind === 'no_otp') {
      throw new BadRequestException(
        'Delivery OTP has not been initialized for this assignment.',
      );
    }
    if (txOutcome.kind === 'locked') {
      throw new BadRequestException(
        'Delivery OTP verification temporarily locked due to too many failed attempts.',
      );
    }
    if (txOutcome.kind === 'expired') {
      throw new BadRequestException(
        'Delivery OTP has expired. Request fresh dispatch confirmation.',
      );
    }
    if (txOutcome.kind === 'invalid_otp') {
      throw new BadRequestException(
        txOutcome.shouldLock
          ? 'Invalid customer delivery OTP. Maximum verification attempts exceeded.'
          : 'Invalid customer delivery OTP.',
      );
    }

    const completed = txOutcome.updated;

    await this.notifications.dispatchExternalChannels({
      recipientUserId: existing.order.customerId,
      eventType: 'CUSTOMER_DELIVERY_UPDATE',
      category: 'DELIVERY',
      title: `Order Delivered (${existing.order.orderNumber})`,
      message: `Your FARMORA order ${existing.order.orderNumber} has been delivered fresh from farm to home.`,
      channels: [NotificationChannel.PUSH, NotificationChannel.EMAIL],
      dedupeKey: `delivery-completed-${assignmentId}`,
      referenceType: 'Order',
      referenceId: existing.orderId,
    });

    await this.publishDeliveryRealtime({
      type: 'DELIVERY_STATUS_UPDATED',
      orderId: existing.orderId,
      deliveryId: assignmentId,
      deliveryStatus: DeliveryStatus.DELIVERED,
      partnerUserId: existing.deliveryPartner.userId,
    });

    return completed;
  }

  async failDelivery(
    assignmentId: string,
    reason: string,
    actor: AuthenticatedUser,
  ) {
    const existing = await this.requireAssignmentWithOwnership(
      assignmentId,
      actor,
    );
    if (
      existing.status === DeliveryStatus.DELIVERED ||
      existing.status === DeliveryStatus.CANCELLED
    ) {
      throw new BadRequestException(
        `Cannot mark ${existing.status} delivery as failed.`,
      );
    }

    const failed = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.deliveryAssignment.update({
        where: { id: assignmentId },
        data: {
          status: DeliveryStatus.FAILED,
          failedAt: new Date(),
          failureReason: reason.trim(),
        },
        select: SAFE_DELIVERY_SELECT,
      });

      await tx.orderStatusHistory.create({
        data: {
          orderId: existing.orderId,
          fromStatus: existing.order.status,
          toStatus: existing.order.status,
          actorId: actor.userId,
          actorRole: actor.role,
          reason: `Delivery attempt failed: ${reason.trim()}`,
        },
      });

      await this.notifications.emit(
        {
          recipientUserId: existing.order.customerId,
          eventType: 'DELIVERY_FAILED_ALERT',
          title: 'Delivery Attempt Unsuccessful',
          message: `Delivery for ${existing.order.orderNumber} failed: ${reason.trim()}`,
          referenceType: 'Order',
          referenceId: existing.orderId,
        },
        tx,
      );

      await this.notifications.emitToAdmins(
        {
          eventType: 'ADMIN_DELIVERY_FAILED',
          title: `Delivery Failed: ${existing.order.orderNumber}`,
          message: `Delivery assignment ${assignmentId} failed: ${reason.trim()}`,
          referenceType: 'DeliveryAssignment',
          referenceId: assignmentId,
        },
        tx,
      );

      return updated;
    });

    await this.notifications.dispatchExternalChannels({
      recipientUserId: existing.order.customerId,
      eventType: 'DELIVERY_FAILED_ALERT',
      category: 'DELIVERY',
      title: `Delivery Attempt Failed (${existing.order.orderNumber})`,
      message: `Delivery for ${existing.order.orderNumber} could not be completed: ${reason.trim()}`,
      channels: [
        NotificationChannel.PUSH,
        NotificationChannel.EMAIL,
        NotificationChannel.SMS,
      ],
      dedupeKey: `delivery-failed-${assignmentId}-${failed.failedAt?.toISOString() ?? ''}`,
      referenceType: 'Order',
      referenceId: existing.orderId,
    });

    await this.publishDeliveryRealtime({
      type: 'DELIVERY_STATUS_UPDATED',
      orderId: existing.orderId,
      deliveryId: assignmentId,
      deliveryStatus: DeliveryStatus.FAILED,
      partnerUserId: existing.deliveryPartner.userId,
    });

    return failed;
  }

  async reconcileCod(
    assignmentId: string,
    admin: AuthenticatedUser,
    notes?: string,
    ipAddress?: string,
  ) {
    const existing = await this.prisma.deliveryAssignment.findUnique({
      where: { id: assignmentId },
      include: {
        order: { include: { payments: { orderBy: { attemptNumber: 'desc' } } } },
      },
    });
    if (!existing) {
      throw new NotFoundException(`Delivery assignment ${assignmentId} not found.`);
    }
    if (existing.status !== DeliveryStatus.DELIVERED) {
      throw new BadRequestException(
        'Can only reconcile COD after delivery is completed.',
      );
    }
    if (!existing.codCollectedAmountInr) {
      throw new BadRequestException(
        'Delivery partner has not recorded COD collection for this assignment.',
      );
    }
    if (existing.codReconciledAt) {
      return this.prisma.deliveryAssignment.findUniqueOrThrow({
        where: { id: assignmentId },
        select: SAFE_DELIVERY_SELECT,
      });
    }

    const codPayment = existing.order.payments.find(
      (p) => p.method === PaymentMethod.COD,
    );
    if (!codPayment) {
      throw new BadRequestException('Order does not have a COD payment record.');
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();

      const updated = await tx.deliveryAssignment.update({
        where: { id: assignmentId },
        data: {
          codReconciledAt: now,
          codReconciledById: admin.userId,
          codReconcileNotes: notes?.trim() || 'COD cash remitted & reconciled',
        },
        select: SAFE_DELIVERY_SELECT,
      });

      if (codPayment.status !== PaymentStatus.PAID) {
        await tx.payment.update({
          where: { id: codPayment.id },
          data: {
            status: PaymentStatus.PAID,
            paidAt: now,
          },
        });

        await tx.paymentStatusHistory.create({
          data: {
            paymentId: codPayment.id,
            fromStatus: codPayment.status,
            toStatus: PaymentStatus.PAID,
            source: 'ADMIN_COD_RECONCILE',
            actorId: admin.userId,
            reason:
              notes?.trim() ||
              `Reconciled COD collection of ₹${existing.codCollectedAmountInr?.toFixed(2)}`,
          },
        });
      }

      await tx.adminAuditLog.create({
        data: {
          adminUserId: admin.userId,
          action: 'COD_RECONCILED',
          resourceType: 'DeliveryAssignment',
          resourceId: assignmentId,
          ipAddress,
          metadata: {
            orderId: existing.orderId,
            paymentId: codPayment.id,
            amountInr: existing.codCollectedAmountInr?.toFixed(2),
          },
        },
      });

      return updated;
    });
  }

  async updateDeliveryStatus(
    id: string,
    status: DeliveryStatus,
    actor: AuthenticatedUser,
    extras?: {
      reason?: string;
      otp?: string;
      codCollectedAmountInr?: number;
      proofImageUrl?: string;
    },
  ) {
    if (status === DeliveryStatus.ACCEPTED) {
      return this.acceptAssignment(id, actor);
    }
    if (status === DeliveryStatus.OUT_FOR_DELIVERY) {
      return this.completePickupAndStartDelivery(id, actor);
    }
    if (status === DeliveryStatus.DELIVERED) {
      return this.completeDelivery(
        id,
        {
          otp: extras?.otp ?? '',
          codCollectedAmountInr: extras?.codCollectedAmountInr,
          proofImageUrl: extras?.proofImageUrl,
        },
        actor,
      );
    }
    if (status === DeliveryStatus.FAILED) {
      if (!extras?.reason?.trim()) {
        throw new BadRequestException(
          'Failure reason is required when marking delivery as FAILED.',
        );
      }
      return this.failDelivery(id, extras.reason, actor);
    }

    const existing = await this.requireAssignmentWithOwnership(id, actor);

    const terminalStatuses: DeliveryStatus[] = [
      DeliveryStatus.DELIVERED,
      DeliveryStatus.FAILED,
      DeliveryStatus.CANCELLED,
    ];
    if (terminalStatuses.includes(existing.status)) {
      throw new BadRequestException(
        `Cannot transition delivery from terminal status ${existing.status}.`,
      );
    }

    const allowedDirectTransitions: Partial<
      Record<DeliveryStatus, DeliveryStatus[]>
    > = {
      [DeliveryStatus.ASSIGNED]: [DeliveryStatus.CANCELLED],
      [DeliveryStatus.ACCEPTED]: [
        DeliveryStatus.PICKUP_IN_PROGRESS,
        DeliveryStatus.CANCELLED,
      ],
      [DeliveryStatus.PICKUP_IN_PROGRESS]: [
        DeliveryStatus.PICKED_UP,
        DeliveryStatus.CANCELLED,
      ],
      [DeliveryStatus.PICKED_UP]: [DeliveryStatus.CANCELLED],
      [DeliveryStatus.OUT_FOR_DELIVERY]: [DeliveryStatus.IN_TRANSIT],
      [DeliveryStatus.IN_TRANSIT]: [],
    };
    const allowedNext = allowedDirectTransitions[existing.status] ?? [];
    if (!allowedNext.includes(status)) {
      throw new BadRequestException(
        `Invalid delivery status transition from ${existing.status} to ${status}.`,
      );
    }
    if (status === DeliveryStatus.CANCELLED && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException(
        'Only administrators may cancel a delivery assignment directly.',
      );
    }

    if (status === DeliveryStatus.PICKED_UP) {
      const incompleteStops = existing.pickupStops.filter(
        (s) =>
          s.status !== PickupStopStatus.PICKED_UP &&
          s.status !== PickupStopStatus.SKIPPED,
      );
      if (incompleteStops.length > 0) {
        throw new BadRequestException(
          'Cannot mark pickup complete until all farm stops are picked up.',
        );
      }
      const pickedUpCount = existing.pickupStops.filter(
        (s) => s.status === PickupStopStatus.PICKED_UP,
      ).length;
      if (existing.pickupStops.length > 0 && pickedUpCount === 0) {
        throw new BadRequestException(
          'At least one farm stop must be picked up before completing pickup.',
        );
      }
    }

    return this.prisma.$transaction(async (tx) => {
      const now = new Date();
      const updated = await tx.deliveryAssignment.update({
        where: { id },
        data: {
          status,
          ...(status === DeliveryStatus.PICKUP_IN_PROGRESS
            ? { pickupStartedAt: now }
            : {}),
          ...(status === DeliveryStatus.PICKED_UP ? { pickedUpAt: now } : {}),
        },
        select: SAFE_DELIVERY_SELECT,
      });

      if (
        status === DeliveryStatus.PICKED_UP ||
        status === DeliveryStatus.IN_TRANSIT
      ) {
        if (status === DeliveryStatus.PICKED_UP) {
          await tx.farmerOrder.updateMany({
            where: {
              orderId: existing.orderId,
              status: {
                in: [
                  FarmerOrderStatus.CONFIRMED,
                  FarmerOrderStatus.PACKED,
                  FarmerOrderStatus.READY_FOR_PICKUP,
                ],
              },
            },
            data: { status: FarmerOrderStatus.PICKED_UP },
          });
        }

        if (existing.order.status !== OrderStatus.OUT_FOR_DELIVERY) {
          await tx.order.update({
            where: { id: existing.orderId },
            data: { status: OrderStatus.OUT_FOR_DELIVERY },
          });
          await tx.orderStatusHistory.create({
            data: {
              orderId: existing.orderId,
              fromStatus: existing.order.status,
              toStatus: OrderStatus.OUT_FOR_DELIVERY,
              actorId: actor.userId,
              actorRole: actor.role,
              reason: `Delivery status updated to ${status}`,
            },
          });
        }
      }

      return updated;
    });
  }
}
