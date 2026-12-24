import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  type MessageEvent,
} from '@nestjs/common';
import { filter, map, Subject, type Observable } from 'rxjs';
import type { AuthenticatedUser } from '../auth/types/auth-user.type.js';
import { UserRole } from '../generated/prisma/enums.js';
import { PrismaService } from '../prisma/prisma.service.js';

export interface OrderRealtimeEvent {
  type:
    | 'ORDER_CREATED'
    | 'ORDER_STATUS_UPDATED'
    | 'ORDER_CANCELLED'
    | 'FARMER_ORDER_UPDATED'
    | 'DELIVERY_ORDER_AVAILABLE'
    | 'DELIVERY_ASSIGNED'
    | 'DELIVERY_PICKUP_UPDATED'
    | 'DELIVERY_STATUS_UPDATED'
    | 'DELIVERY_LOCATION_UPDATED'
    | 'PAYMENT_STATUS_UPDATED';
  orderId: string;
  orderNumber: string;
  orderStatus?: string;
  farmerOrderId?: string;
  farmerOrderStatus?: string;
  deliveryId?: string;
  deliveryStatus?: string;
  customerId: string;
  farmerUserIds: string[];
  partnerUserId?: string | null;
  location?: { latitude: number; longitude: number; updatedAt: string };
  timestamp: string;
}

@Injectable()
export class RealtimeService {
  private readonly events$ = new Subject<OrderRealtimeEvent>();

  constructor(private readonly prisma: PrismaService) {}

  publishOrderEvent(event: OrderRealtimeEvent): void {
    this.events$.next(event);
  }

  private isAuthorizedForEvent(
    actor: AuthenticatedUser,
    event: OrderRealtimeEvent,
    partnerCanReceivePool = false,
  ): boolean {
    if (actor.role === UserRole.ADMIN) {
      return true;
    }
    if (actor.role === UserRole.CUSTOMER) {
      return event.customerId === actor.userId;
    }
    if (actor.role === UserRole.FARMER) {
      return event.farmerUserIds.includes(actor.userId);
    }
    if (actor.role === UserRole.DELIVERY_PARTNER) {
      return (
        event.partnerUserId === actor.userId ||
        (partnerCanReceivePool && event.type === 'DELIVERY_ORDER_AVAILABLE')
      );
    }
    return false;
  }

  subscribeForUser(actor: AuthenticatedUser): Observable<MessageEvent> {
    let partnerPoolAllowed = false;
    if (actor.role === UserRole.DELIVERY_PARTNER) {
      void this.prisma.deliveryPartnerProfile
        .findUnique({
          where: { userId: actor.userId },
          select: { isVerified: true, isAvailable: true },
        })
        .then((profile) => {
          partnerPoolAllowed = Boolean(profile?.isVerified && profile?.isAvailable);
        })
        .catch(() => {
          partnerPoolAllowed = false;
        });
    }
    return this.events$.pipe(
      filter((event) =>
        this.isAuthorizedForEvent(actor, event, partnerPoolAllowed),
      ),
      map(
        (event): MessageEvent => ({
          type: event.type,
          data: {
            type: event.type,
            orderId: event.orderId,
            orderNumber: event.orderNumber,
            orderStatus: event.orderStatus,
            farmerOrderId: event.farmerOrderId,
            farmerOrderStatus: event.farmerOrderStatus,
            deliveryId: event.deliveryId,
            deliveryStatus: event.deliveryStatus,
            location: event.location,
            timestamp: event.timestamp,
          },
        }),
      ),
    );
  }

  async assertCanSubscribeToOrder(
    orderId: string,
    actor: AuthenticatedUser,
  ): Promise<void> {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        customerId: true,
        farmerOrders: {
          select: { farmer: { select: { userId: true } } },
        },
        delivery: {
          select: { deliveryPartner: { select: { userId: true } } },
        },
      },
    });
    if (!order) {
      throw new NotFoundException(`Order ${orderId} not found.`);
    }

    if (actor.role === UserRole.ADMIN) return;
    if (actor.role === UserRole.CUSTOMER && order.customerId === actor.userId) {
      return;
    }
    if (
      actor.role === UserRole.FARMER &&
      order.farmerOrders.some((fo) => fo.farmer.userId === actor.userId)
    ) {
      return;
    }
    if (
      actor.role === UserRole.DELIVERY_PARTNER &&
      order.delivery?.deliveryPartner.userId === actor.userId
    ) {
      return;
    }

    throw new ForbiddenException(
      'You are not authorized to subscribe to real-time updates for this order.',
    );
  }

  async subscribeToOrder(
    orderId: string,
    actor: AuthenticatedUser,
  ): Promise<Observable<MessageEvent>> {
    await this.assertCanSubscribeToOrder(orderId, actor);

    return this.events$.pipe(
      filter(
        (event) =>
          event.orderId === orderId && this.isAuthorizedForEvent(actor, event),
      ),
      map(
        (event): MessageEvent => ({
          type: event.type,
          data: {
            type: event.type,
            orderId: event.orderId,
            orderNumber: event.orderNumber,
            orderStatus: event.orderStatus,
            farmerOrderId: event.farmerOrderId,
            farmerOrderStatus: event.farmerOrderStatus,
            deliveryId: event.deliveryId,
            deliveryStatus: event.deliveryStatus,
            location: event.location,
            timestamp: event.timestamp,
          },
        }),
      ),
    );
  }
}
