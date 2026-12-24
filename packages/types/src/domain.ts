import { UserRole } from './roles';

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface HealthStatus {
  service: string;
  status: 'ok' | 'degraded';
  database?: 'connected' | 'disconnected';
  version: string;
  environment: string;
  timestamp: string;
}

export interface AuthUserSummary {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  role: UserRole;
}

export enum OrderStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  PACKED = 'PACKED',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  DELIVERED = 'DELIVERED',
  CANCELLED = 'CANCELLED',
}

export enum FarmerOrderStatus {
  PENDING = 'PENDING',
  CONFIRMED = 'CONFIRMED',
  PACKED = 'PACKED',
  READY_FOR_PICKUP = 'READY_FOR_PICKUP',
  PICKED_UP = 'PICKED_UP',
  CANCELLED = 'CANCELLED',
  REJECTED = 'REJECTED',
}

export enum PaymentMethod {
  UPI = 'UPI',
  CARD = 'CARD',
  COD = 'COD',
  NET_BANKING = 'NET_BANKING',
}

export enum PaymentStatus {
  PENDING = 'PENDING',
  AUTHORIZED = 'AUTHORIZED',
  PAID = 'PAID',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED',
  REFUND_PENDING = 'REFUND_PENDING',
  REFUNDED = 'REFUNDED',
  CANCELLED = 'CANCELLED',
}

export enum RefundStatus {
  REQUESTED = 'REQUESTED',
  PROCESSING = 'PROCESSING',
  PROCESSED = 'PROCESSED',
  FAILED = 'FAILED',
  REJECTED = 'REJECTED',
}

export enum DeliveryStatus {
  ASSIGNED = 'ASSIGNED',
  ACCEPTED = 'ACCEPTED',
  PICKUP_IN_PROGRESS = 'PICKUP_IN_PROGRESS',
  PICKED_UP = 'PICKED_UP',
  IN_TRANSIT = 'IN_TRANSIT',
  OUT_FOR_DELIVERY = 'OUT_FOR_DELIVERY',
  DELIVERED = 'DELIVERED',
  FAILED = 'FAILED',
  CANCELLED = 'CANCELLED',
}

export enum PickupStopStatus {
  PENDING = 'PENDING',
  ARRIVED = 'ARRIVED',
  PICKED_UP = 'PICKED_UP',
  SKIPPED = 'SKIPPED',
}

export enum ProduceCategory {
  VEGETABLES = 'VEGETABLES',
  FRUITS = 'FRUITS',
  LEAFY_GREENS = 'LEAFY_GREENS',
  GRAINS_PULSES = 'GRAINS_PULSES',
  DAIRY_EGGS = 'DAIRY_EGGS',
  HERBS_SPICES = 'HERBS_SPICES',
}

export enum CouponDiscountType {
  PERCENTAGE = 'PERCENTAGE',
  FIXED = 'FIXED',
  FREE_DELIVERY = 'FREE_DELIVERY',
}

export enum CouponRedemptionStatus {
  APPLIED = 'APPLIED',
  RESTORED = 'RESTORED',
}
