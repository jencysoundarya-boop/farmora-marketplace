import { FARMORA_BRAND } from '@farmora/shared';
import { OrderStatus, ProduceCategory } from '@farmora/types';
import { CATEGORY_VISUALS } from '@/theme/farmora';
import type {
  DeliveryStatus,
  FarmerOrderStatus,
  PaymentStatus,
  PickupStopStatus,
  ProduceUnit,
} from '@/types/marketplace';

export function formatInr(value: string | number): string {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return `${FARMORA_BRAND.defaultCurrencySymbol}0.00`;
  }
  return `${FARMORA_BRAND.defaultCurrencySymbol}${num.toFixed(2)}`;
}

export function getEffectiveUnitPrice(
  priceInr: string | number,
  discountPercent?: string | number | null,
): number {
  const base = Number(priceInr);
  const pct = Number(discountPercent ?? 0);
  if (!Number.isFinite(base)) return 0;
  if (!Number.isFinite(pct) || pct <= 0) return base;
  return Number((base * (1 - Math.min(100, pct) / 100)).toFixed(2));
}

export function formatUnit(unit: ProduceUnit): string {
  const labels: Record<ProduceUnit, string> = {
    KG: 'kg',
    GRAM: 'g',
    BUNCH: 'bunch',
    LITER: 'L',
    ML: 'ml',
    DOZEN: 'dozen',
    PIECE: 'pc',
    PACK: 'pack',
  };
  return labels[unit] ?? unit.toLowerCase();
}

export function formatQuantity(qty: string | number, unit: ProduceUnit): string {
  const num = Number(qty);
  const formatted = Number.isInteger(num) ? String(num) : num.toFixed(2);
  return `${formatted} ${formatUnit(unit)}`;
}

export function getCategoryLabel(category: ProduceCategory): string {
  return CATEGORY_VISUALS[category]?.label ?? category;
}

export function formatDateShort(iso: string | null | undefined): string {
  if (!iso) {
    return 'Harvested fresh';
  }
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return 'Harvested fresh';
  }
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getOrderStatusMeta(status: OrderStatus): {
  label: string;
  tone: 'sage' | 'gold' | 'forest';
} {
  switch (status) {
    case OrderStatus.PENDING:
      return { label: 'Order Placed', tone: 'gold' };
    case OrderStatus.CONFIRMED:
      return { label: 'Confirmed', tone: 'sage' };
    case OrderStatus.PACKED:
      return { label: 'Packed at Farm', tone: 'sage' };
    case OrderStatus.OUT_FOR_DELIVERY:
      return { label: 'Out for Delivery', tone: 'gold' };
    case OrderStatus.DELIVERED:
      return { label: 'Delivered', tone: 'forest' };
    case OrderStatus.CANCELLED:
      return { label: 'Cancelled', tone: 'sage' };
    default:
      return { label: status, tone: 'sage' };
  }
}

export function getDeliveryStatusMeta(status: DeliveryStatus): {
  label: string;
  tone: 'sage' | 'gold' | 'forest';
} {
  switch (status) {
    case 'ASSIGNED':
      return { label: 'Assigned', tone: 'gold' };
    case 'ACCEPTED':
      return { label: 'Accepted', tone: 'sage' };
    case 'PICKUP_IN_PROGRESS':
      return { label: 'Collecting Farms', tone: 'gold' };
    case 'PICKED_UP':
      return { label: 'Picked Up', tone: 'sage' };
    case 'IN_TRANSIT':
    case 'OUT_FOR_DELIVERY':
      return { label: 'Out for Delivery', tone: 'gold' };
    case 'DELIVERED':
      return { label: 'Delivered', tone: 'forest' };
    case 'FAILED':
      return { label: 'Failed', tone: 'sage' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'sage' };
    default:
      return { label: status, tone: 'sage' };
  }
}

export function getPickupStopStatusMeta(status: PickupStopStatus): {
  label: string;
  tone: 'sage' | 'gold' | 'forest';
} {
  switch (status) {
    case 'PENDING':
      return { label: 'Pending', tone: 'gold' };
    case 'ARRIVED':
      return { label: 'At Farm', tone: 'sage' };
    case 'PICKED_UP':
      return { label: 'Picked Up', tone: 'forest' };
    case 'SKIPPED':
      return { label: 'Skipped', tone: 'sage' };
    default:
      return { label: status, tone: 'sage' };
  }
}

export function getPaymentStatusMeta(status: PaymentStatus): {
  label: string;
  tone: 'sage' | 'gold' | 'forest';
} {
  switch (status) {
    case 'PAID':
      return { label: 'Paid', tone: 'forest' };
    case 'AUTHORIZED':
      return { label: 'Authorized', tone: 'gold' };
    case 'PENDING':
      return { label: 'Pending', tone: 'gold' };
    case 'FAILED':
      return { label: 'Failed', tone: 'sage' };
    case 'EXPIRED':
      return { label: 'Expired', tone: 'sage' };
    case 'REFUND_PENDING':
      return { label: 'Refund Pending', tone: 'gold' };
    case 'REFUNDED':
      return { label: 'Refunded', tone: 'forest' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'sage' };
    default:
      return { label: status, tone: 'sage' };
  }
}

export function getFarmerOrderStatusMeta(status: FarmerOrderStatus): {
  label: string;
  tone: 'sage' | 'gold' | 'forest';
} {
  switch (status) {
    case 'PENDING':
      return { label: 'New Order', tone: 'gold' };
    case 'CONFIRMED':
      return { label: 'Confirmed', tone: 'sage' };
    case 'PACKED':
      return { label: 'Packed', tone: 'sage' };
    case 'READY_FOR_PICKUP':
      return { label: 'Ready for Pickup', tone: 'gold' };
    case 'PICKED_UP':
      return { label: 'Picked Up', tone: 'forest' };
    case 'REJECTED':
      return { label: 'Rejected', tone: 'sage' };
    case 'CANCELLED':
      return { label: 'Cancelled', tone: 'sage' };
    default:
      return { label: status, tone: 'sage' };
  }
}
