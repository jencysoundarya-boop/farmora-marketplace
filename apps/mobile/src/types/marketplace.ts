import type {
  ApiResponse,
  OrderStatus,
  ProduceCategory,
  RefundStatus,
  UserRole,
} from '@farmora/types';

export type ProduceUnit =
  | 'KG'
  | 'GRAM'
  | 'BUNCH'
  | 'LITER'
  | 'ML'
  | 'DOZEN'
  | 'PIECE'
  | 'PACK';

export interface ProduceQuantityOption {
  id: string;
  produceItemId?: string;
  label: string;
  quantityInBaseUnits: string | number;
  customPriceInr?: string | number | null;
  isEnabled: boolean;
  sortOrder: number;
}

export type CouponDiscountType = 'PERCENTAGE' | 'FIXED' | 'FREE_DELIVERY';

export interface AvailableCoupon {
  id: string;
  code: string;
  title: string;
  description: string | null;
  terms: string | null;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscountAmountInr: number | null;
  minOrderAmountInr: number;
  startDate: string;
  expiryDate: string;
  firstOrderOnly: boolean;
  campaignTag: string | null;
  allowStacking: boolean;
  applicableCategories: ProduceCategory[];
  applicableProducts: Array<{ id: string; name: string; category: ProduceCategory }>;
  eligible: boolean;
  ineligibleReason: string | null;
  ineligibleCode: string | null;
  estimatedSavingsInr: number;
}

export interface CouponValidationResult {
  eligible: boolean;
  reasonCode?: string;
  reason?: string;
  couponId?: string;
  code: string;
  title?: string;
  discountType?: CouponDiscountType;
  discountValue?: number;
  productSubtotalInr: string;
  productDiscountInr: string;
  couponDiscountInr: string;
  deliveryFeeInr: string;
  freeDeliveryApplied: boolean;
  finalTotalInr: string;
}

export type PaymentMethod = 'UPI' | 'CARD' | 'COD' | 'NET_BANKING';
export type PaymentStatus =
  | 'PENDING'
  | 'AUTHORIZED'
  | 'PAID'
  | 'FAILED'
  | 'EXPIRED'
  | 'REFUND_PENDING'
  | 'REFUNDED'
  | 'CANCELLED';

export type FarmerOrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PACKED'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'CANCELLED'
  | 'REJECTED';

export interface CustomerUser {
  id: string;
  email: string;
  phone: string | null;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  lastLoginAt: string | null;
  emailVerifiedAt: string | null;
  phoneVerifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AuthSessionPayload {
  user: CustomerUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface FarmerSummary {
  id: string;
  farmName: string;
  locationName: string;
  city?: string;
  state?: string;
  postalCode?: string;
  bio?: string | null;
  coverImageUrl?: string | null;
  isVerified: boolean;
  user?: {
    id: string;
    fullName: string;
    isActive: boolean;
  };
  _count?: {
    produceItems: number;
  };
}

export interface ProduceItem {
  id: string;
  farmerId: string;
  name: string;
  slug: string;
  description: string | null;
  category: ProduceCategory;
  subcategory?: string | null;
  unit: ProduceUnit;
  priceInr: string | number;
  discountPercent?: string | number;
  availableQty: string | number;
  lowStockThreshold?: string | number;
  minOrderQty?: string | number | null;
  maxOrderQty?: string | number | null;
  quantityOptions?: ProduceQuantityOption[];
  isOrganic: boolean;
  isAvailable: boolean;
  harvestedAt: string | null;
  imageUrl: string | null;
  imageUrls?: string[];
  createdAt: string;
  updatedAt: string;
  farmer: FarmerSummary;
}

export interface FarmerDetail extends FarmerSummary {
  produceItems: ProduceItem[];
}

export interface CartItem {
  id: string;
  customerId: string;
  produceItemId: string;
  quantity: string | number;
  produceItem: ProduceItem;
}

export interface CartResponse {
  items: CartItem[];
  summary: {
    itemCount: number;
    productSubtotalInr?: string;
    productDiscountInr?: string;
    subtotalInr: string;
    deliveryFeeInr: string;
    totalInr: string;
  };
}

export interface CustomerAddress {
  id: string;
  userId: string;
  label: string;
  recipientName: string | null;
  phone: string | null;
  street: string;
  city: string;
  state: string;
  postalCode: string;
  isDefault: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItem {
  id: string;
  orderId: string;
  farmerOrderId: string;
  produceItemId: string;
  farmerId: string;
  produceNameSnapshot: string;
  unitSnapshot: ProduceUnit;
  unitPriceInr: string | number;
  quantity: string | number;
  lineTotalInr: string | number;
}

export interface FarmerOrder {
  id: string;
  orderId: string;
  farmerId: string;
  farmerOrderNumber: string;
  status: FarmerOrderStatus;
  subtotalInr: string | number;
  rejectionReason?: string | null;
  cancellationReason?: string | null;
  farmer: {
    id: string;
    farmName: string;
    city: string;
    state: string;
  };
  items: OrderItem[];
}

export interface PaymentStatusHistoryEntry {
  id: string;
  paymentId: string;
  fromStatus: PaymentStatus | null;
  toStatus: PaymentStatus;
  source: string;
  reason: string | null;
  createdAt: string;
}

export interface RefundRecord {
  id: string;
  paymentId: string;
  orderId: string;
  amountInr: string | number;
  currency: string;
  isPartial: boolean;
  status: RefundStatus;
  reason: string | null;
  gatewayRefundId: string | null;
  failureReason: string | null;
  processedAt: string | null;
  createdAt: string;
}

export interface PaymentRecord {
  id: string;
  orderId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  amountInr: string | number;
  currency: string;
  attemptNumber: number;
  gatewayName?: string | null;
  gatewayOrderId?: string | null;
  gatewayTransactionId?: string | null;
  transactionRef?: string | null;
  upiUri?: string | null;
  expiresAt?: string | null;
  verifiedAt?: string | null;
  refundAmountInr?: string | number | null;
  failureReason?: string | null;
  paidAt: string | null;
  refundedAt?: string | null;
  createdAt?: string;
  statusHistory?: PaymentStatusHistoryEntry[];
  refunds?: RefundRecord[];
}

export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  farmerOrderId: string | null;
  fromStatus: string | null;
  toStatus: string;
  actorRole: string;
  reason: string | null;
  createdAt: string;
}

export type DeliveryStatus =
  | 'ASSIGNED'
  | 'ACCEPTED'
  | 'PICKUP_IN_PROGRESS'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'FAILED'
  | 'CANCELLED';

export type PickupStopStatus = 'PENDING' | 'ARRIVED' | 'PICKED_UP' | 'SKIPPED';

export interface DeliveryPickupStop {
  id: string;
  farmerOrderId: string;
  stopSequence: number;
  status: PickupStopStatus;
  farmNameSnapshot: string;
  farmAddressSnapshot?: string | null;
  farmPhoneSnapshot?: string | null;
  pickedUpItemsSummary?: string | null;
  pickupNotes?: string | null;
  arrivedAt?: string | null;
  pickedUpAt: string | null;
}

export interface DeliveryAssignment {
  id: string;
  status: DeliveryStatus;
  assignedAt: string;
  pickedUpAt: string | null;
  deliveredAt: string | null;
  customerOtp?: string;
  pickupStops?: DeliveryPickupStop[];
  deliveryPartner?: {
    id: string;
    vehicleType: string;
    serviceArea: string;
    isVerified: boolean;
    user: { id: string; fullName: string; phone: string | null };
  };
}

export interface CustomerOrder {
  id: string;
  orderNumber: string;
  customerId: string;
  addressId: string | null;
  shippingLabel: string;
  shippingRecipientName: string | null;
  shippingPhone: string | null;
  shippingStreet: string;
  shippingCity: string;
  shippingState: string;
  shippingPostalCode: string;
  status: OrderStatus;
  subtotalInr: string | number;
  deliveryFeeInr: string | number;
  discountInr?: string | number;
  productDiscountInr?: string | number;
  couponDiscountInr?: string | number;
  freeDeliveryApplied?: boolean;
  couponCode?: string | null;
  totalInr: string | number;
  notes: string | null;
  confirmedAt: string | null;
  packedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  farmerOrders: FarmerOrder[];
  items: OrderItem[];
  payments: PaymentRecord[];
  refunds?: RefundRecord[];
  statusHistory?: OrderStatusHistoryEntry[];
  delivery: DeliveryAssignment | null;
}

export interface FarmerProfileDetail {
  id: string;
  userId: string;
  farmName: string;
  addressLine: string | null;
  locationName: string;
  city: string;
  state: string;
  postalCode: string;
  latitude: string | number | null;
  longitude: string | number | null;
  bio: string | null;
  coverImageUrl: string | null;
  galleryImageUrls: string[];
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    email: string;
    phone: string | null;
    fullName: string;
    role: UserRole;
    isActive: boolean;
    emailVerifiedAt: string | null;
    phoneVerifiedAt: string | null;
  };
  _count: {
    produceItems: number;
    farmerOrders: number;
  };
}

export interface ProduceStockLog {
  id: string;
  produceItemId: string;
  farmerId: string;
  previousQty: string | number;
  deltaQty: string | number;
  newQty: string | number;
  reason: string;
  actorId: string | null;
  orderId: string | null;
  createdAt: string;
}

export interface FarmerCodPaymentSummary {
  method: PaymentMethod;
  status: PaymentStatus;
  amountInr: string | number;
  paidAt?: string | null;
}

export interface FarmerManagedOrder {
  id: string;
  orderId: string;
  farmerId: string;
  farmerOrderNumber: string;
  status: FarmerOrderStatus;
  subtotalInr: string | number;
  confirmedAt: string | null;
  packedAt: string | null;
  readyForPickupAt: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
  order: {
    id: string;
    orderNumber: string;
    status: OrderStatus;
    shippingLabel: string;
    shippingRecipientName?: string | null;
    shippingCity: string;
    shippingState: string;
    shippingPostalCode: string;
    notes: string | null;
    createdAt: string;
    payments?: FarmerCodPaymentSummary[];
  };
  items: OrderItem[];
  statusHistory: OrderStatusHistoryEntry[];
  pickupStop?: DeliveryPickupStop | null;
}

export interface FarmerDashboardResponse {
  farm: {
    id: string;
    farmName: string;
    locationName: string;
    city: string;
    state: string;
    isVerified: boolean;
    coverImageUrl: string | null;
  };
  summary: {
    totalProducts: number;
    activeProducts: number;
    outOfStockProducts: number;
    lowStockCount: number;
    newOrders: number;
    pendingOrders: number;
    completedOrders: number;
    totalOrders: number;
    totalSalesInr: string;
  };
  lowStockAlerts: ProduceItem[];
  recentOrders: Array<{
    id: string;
    orderId: string;
    farmerOrderNumber: string;
    status: FarmerOrderStatus;
    subtotalInr: string;
    itemCount: number;
    createdAt: string;
    orderNumber: string;
    parentStatus: OrderStatus;
    shippingCity: string;
    shippingState: string;
    codPayment: FarmerCodPaymentSummary | null;
  }>;
}

export interface FarmerAnalyticsResponse {
  periodDays: number;
  totals: {
    periodSalesInr: string;
    periodOrderCount: number;
    allTimeOrderCount: number;
  };
  dailySales: Array<{ date: string; orderCount: number; salesInr: string }>;
  weeklySales: Array<{ weekStart: string; orderCount: number; salesInr: string }>;
  monthlySales: Array<{ month: string; orderCount: number; salesInr: string }>;
  productPerformance: Array<{
    produceItemId: string;
    name: string;
    unit: ProduceUnit;
    unitsSold: string;
    revenueInr: string;
    orderCount: number;
  }>;
  orderStats: Record<FarmerOrderStatus, number>;
  inventorySummary: {
    totalSkus: number;
    activeSkus: number;
    inactiveSkus: number;
    outOfStockCount: number;
    lowStockCount: number;
    totalStockUnits: string;
    estimatedInventoryValueInr: string;
  };
}

export interface DeliveryPartnerProfileDetail {
  id: string;
  userId: string;
  vehicleType: string;
  vehicleNumber: string | null;
  licenseReference: string | null;
  serviceArea: string;
  addressLine: string | null;
  city: string | null;
  state: string | null;
  postalCode: string | null;
  profilePhotoUrl: string | null;
  licenseImageUrl: string | null;
  documentUrls: string[];
  isAvailable: boolean;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    email: string;
    phone: string | null;
    fullName: string;
    role: UserRole;
    isActive: boolean;
    emailVerifiedAt: string | null;
    phoneVerifiedAt: string | null;
  };
  _count: {
    deliveries: number;
  };
}

export interface DeliveryAssignmentStopDetail extends DeliveryPickupStop {
  farmerOrder: {
    id: string;
    farmerOrderNumber: string;
    status: FarmerOrderStatus;
    subtotalInr: string | number;
    items: OrderItem[];
    farmer: {
      id: string;
      farmName: string;
      addressLine: string | null;
      locationName: string;
      city: string;
      state: string;
      postalCode: string;
      user: { fullName: string; phone: string | null };
    };
  };
}

export interface DeliveryAssignmentDetail {
  id: string;
  orderId: string;
  deliveryPartnerId: string;
  status: DeliveryStatus;
  pickupNotes: string | null;
  otpVerifiedAt: string | null;
  proofImageUrl: string | null;
  failureReason: string | null;
  rejectionReason: string | null;
  deliveryFeeEarnedInr: string | number;
  codCollectedAmountInr: string | number | null;
  codCollectedAt: string | null;
  codReconciledAt: string | null;
  codReconcileNotes: string | null;
  assignedAt: string;
  acceptedAt: string | null;
  pickupStartedAt: string | null;
  pickedUpAt: string | null;
  outForDeliveryAt: string | null;
  deliveredAt: string | null;
  failedAt: string | null;
  order: {
    id: string;
    orderNumber: string;
    customerId: string;
    status: OrderStatus;
    shippingLabel: string;
    shippingRecipientName: string | null;
    shippingPhone: string | null;
    shippingStreet: string;
    shippingCity: string;
    shippingState: string;
    shippingPostalCode: string;
    subtotalInr: string | number;
    deliveryFeeInr: string | number;
    totalInr: string | number;
    notes: string | null;
    createdAt: string;
    customer: { id: string; fullName: string; phone: string | null };
    items: OrderItem[];
    payments: FarmerCodPaymentSummary[];
  };
  pickupStops: DeliveryAssignmentStopDetail[];
}

export interface AvailableDeliveryOrder {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  shippingLabel: string;
  shippingCity: string;
  shippingState: string;
  shippingPostalCode: string;
  deliveryFeeInr: string | number;
  totalInr: string | number;
  createdAt: string;
  farmerOrders: Array<{
    id: string;
    farmerOrderNumber: string;
    status: FarmerOrderStatus;
    farmer: { id: string; farmName: string; city: string; state: string };
  }>;
  payments: FarmerCodPaymentSummary[];
}

export interface DeliveryDashboardResponse {
  partner: {
    id: string;
    fullName: string;
    vehicleType: string;
    serviceArea: string;
    isAvailable: boolean;
    isVerified: boolean;
    profilePhotoUrl: string | null;
  };
  summary: {
    availablePoolCount: number;
    newAssignmentsCount: number;
    acceptedCount: number;
    pickupsPendingCount: number;
    inProgressCount: number;
    completedCount: number;
    failedCount: number;
    dailyEarningsInr: string;
    monthlyEarningsInr: string;
    pendingCodToRemitInr: string;
  };
  activeDeliveries: DeliveryAssignmentDetail[];
  unreadNotificationsCount: number;
}

export interface DeliveryHistoryResponse {
  completedDeliveries: DeliveryAssignmentDetail[];
  failedDeliveries: DeliveryAssignmentDetail[];
  dailyStats: {
    todayCount: number;
    todayEarningsInr: string;
    breakdown: Array<{ date: string; count: number; earningsInr: string }>;
  };
  monthlyStats: {
    monthCount: number;
    monthEarningsInr: string;
    breakdown: Array<{ month: string; count: number; earningsInr: string }>;
  };
  totalEarnedInr: string;
  completedCount: number;
  failedCount: number;
}

export interface NotificationItem {
  id: string;
  eventType: string;
  title: string;
  message: string;
  referenceType: string | null;
  referenceId: string | null;
  readAt: string | null;
  createdAt: string;
}

export type ApiEnvelope<T> = ApiResponse<T>;
