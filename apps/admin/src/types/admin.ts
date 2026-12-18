import type {
  DeliveryStatus,
  OrderStatus,
  PickupStopStatus,
  ProduceCategory,
  UserRole,
} from '@farmora/types';

export type ProduceUnit = 'KG' | 'GRAM' | 'BUNCH' | 'LITER' | 'DOZEN' | 'PIECE';

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface SafeAdminUser {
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

export interface AdminAuthSession {
  user: SafeAdminUser;
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface DashboardOverview {
  metrics: {
    totalCustomers: number;
    totalFarmers: number;
    pendingFarmerApprovals: number;
    verifiedFarmers: number;
    totalDeliveryPartners: number;
    pendingDeliveryApprovals: number;
    totalProducts: number;
    activeProducts: number;
    lowStockProductsCount: number;
    totalOrders: number;
    pendingOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    totalOrderValueInr: number;
    codCollectedInr: number;
    codReconciledInr: number;
    codPendingRemittanceInr: number;
    codOutstandingInr: number;
    deliveryPerformance: {
      totalAssignments: number;
      deliveredCount: number;
      failedCount: number;
      activeCount: number;
      completionRatePct: number;
    };
  };
  charts: {
    dailySales: Array<{ label: string; salesInr: number; orders: number; cancelled: number }>;
    weeklySales: Array<{ label: string; salesInr: number; orders: number }>;
    monthlySales: Array<{ label: string; salesInr: number; orders: number }>;
    orderTrends: Array<{ label: string; orders: number; cancelled: number }>;
    farmerPerformance: Array<{
      farmerId: string;
      farmName: string;
      revenueInr: number;
      orders: number;
      rejected: number;
    }>;
    deliveryPerformance: Array<{
      partnerId: string;
      name: string;
      delivered: number;
      failed: number;
      active: number;
    }>;
  };
}

export interface AdminFarmerListItem {
  id: string;
  userId: string;
  farmName: string;
  addressLine: string | null;
  locationName: string;
  city: string;
  state: string;
  postalCode: string;
  bio: string | null;
  coverImageUrl: string | null;
  galleryImageUrls: string[];
  documentUrls: string[];
  isVerified: boolean;
  verifiedAt: string | null;
  verificationRejectedAt: string | null;
  verificationRejectionReason: string | null;
  createdAt: string;
  user: SafeAdminUser;
  _count: {
    produceItems: number;
    farmerOrders: number;
  };
  totalSalesInr: number;
}

export interface AdminProduceItem {
  id: string;
  farmerId: string;
  name: string;
  slug: string;
  description: string | null;
  category: ProduceCategory;
  subcategory: string | null;
  unit: ProduceUnit;
  priceInr: string | number;
  discountPercent: string | number;
  availableQty: string | number;
  lowStockThreshold: string | number;
  minOrderQty: string | number | null;
  isOrganic: boolean;
  isAvailable: boolean;
  harvestedAt: string | null;
  imageUrl: string | null;
  imageUrls: string[];
  createdAt: string;
  updatedAt: string;
  farmer?: {
    id: string;
    farmName: string;
    city: string;
    state: string;
    isVerified: boolean;
  };
}

export interface AdminFarmerDetail extends AdminFarmerListItem {
  produceItems: AdminProduceItem[];
  farmerOrders: Array<{
    id: string;
    farmerOrderNumber: string;
    status: string;
    subtotalInr: string | number;
    rejectionReason: string | null;
    createdAt: string;
    order: {
      id: string;
      orderNumber: string;
      status: OrderStatus;
      createdAt: string;
      customer: { id: string; fullName: string };
    };
    items: Array<{
      id: string;
      produceNameSnapshot: string;
      quantity: string | number;
      unitSnapshot: ProduceUnit;
      lineTotalInr: string | number;
    }>;
  }>;
  metrics: {
    productCount: number;
    activeProducts: number;
    totalOrders: number;
    totalSalesInr: number;
  };
}

export interface AdminCustomerListItem extends SafeAdminUser {
  _count: { orders: number; addresses: number };
  totalSpentInr: number;
}

export interface AdminCustomerDetail extends SafeAdminUser {
  addresses: Array<{
    id: string;
    label: string;
    recipientName: string | null;
    phone: string | null;
    street: string;
    city: string;
    state: string;
    postalCode: string;
    isDefault: boolean;
    isArchived: boolean;
  }>;
  orders: Array<{
    id: string;
    orderNumber: string;
    status: OrderStatus;
    totalInr: string | number;
    createdAt: string;
    payments: Array<{ id: string; method: string; status: string; amountInr: string | number }>;
    _count: { items: number; farmerOrders: number };
  }>;
  metrics: {
    totalOrders: number;
    cancelledOrders: number;
    totalSpentInr: number;
  };
}

export interface AdminDeliveryPartnerListItem {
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
  verifiedAt: string | null;
  verificationRejectedAt: string | null;
  verificationRejectionReason: string | null;
  createdAt: string;
  user: SafeAdminUser;
  stats: {
    totalAssigned: number;
    activeCount: number;
    completedCount: number;
    failedCount: number;
    totalEarningsInr: number;
    pendingCodRemittanceInr: number;
  };
}

export interface AdminDeliveryAssignmentItem {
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
    status: OrderStatus;
    totalInr: string | number;
    shippingLabel?: string;
    shippingStreet?: string;
    shippingCity: string;
    shippingState?: string;
    shippingPostalCode?: string;
    customer: { id: string; fullName: string; phone: string | null };
  };
  deliveryPartner?: {
    id: string;
    vehicleType: string;
    vehicleNumber: string | null;
    serviceArea: string;
    isAvailable: boolean;
    isVerified: boolean;
    user: { id: string; fullName: string; phone: string | null };
  };
  pickupStops: Array<{
    id: string;
    farmerOrderId: string;
    stopSequence: number;
    status: PickupStopStatus;
    farmNameSnapshot: string;
    farmAddressSnapshot: string | null;
    farmPhoneSnapshot: string | null;
    pickedUpItemsSummary: string | null;
    pickedUpAt: string | null;
  }>;
}

export interface AdminDeliveryPartnerDetail extends Omit<AdminDeliveryPartnerListItem, 'stats'> {
  deliveries: AdminDeliveryAssignmentItem[];
}

export interface AdminOrderListItem {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  subtotalInr: string | number;
  deliveryFeeInr: string | number;
  discountInr: string | number;
  totalInr: string | number;
  shippingCity: string;
  shippingState: string;
  createdAt: string;
  customer: { id: string; fullName: string; email: string; phone: string | null };
  payments: Array<{
    id: string;
    method: string;
    status: string;
    amountInr: string | number;
    paidAt: string | null;
  }>;
  farmerOrders: Array<{
    id: string;
    farmerOrderNumber: string;
    status: string;
    subtotalInr: string | number;
    farmer: { id: string; farmName: string };
  }>;
  delivery: {
    id: string;
    status: DeliveryStatus;
    codCollectedAmountInr: string | number | null;
    codReconciledAt: string | null;
    deliveryPartner: { id: string; user: { fullName: string } };
  } | null;
  _count: { items: number };
}

export interface AdminOrderDetail {
  id: string;
  orderNumber: string;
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
  discountInr: string | number;
  totalInr: string | number;
  notes: string | null;
  confirmedAt: string | null;
  packedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  customer: { id: string; fullName: string; email: string; phone: string | null };
  farmerOrders: Array<{
    id: string;
    farmerOrderNumber: string;
    status: string;
    subtotalInr: string | number;
    confirmedAt: string | null;
    packedAt: string | null;
    readyForPickupAt: string | null;
    rejectedAt: string | null;
    rejectionReason: string | null;
    farmer: { id: string; farmName: string; city: string; state: string };
    items: Array<{
      id: string;
      produceNameSnapshot: string;
      unitSnapshot: ProduceUnit;
      unitPriceInr: string | number;
      quantity: string | number;
      lineTotalInr: string | number;
    }>;
  }>;
  payments: Array<{
    id: string;
    method: string;
    status: string;
    amountInr: string | number;
    paidAt: string | null;
    statusHistory: Array<{
      id: string;
      fromStatus: string | null;
      toStatus: string;
      source: string;
      reason: string | null;
      createdAt: string;
    }>;
  }>;
  statusHistory: Array<{
    id: string;
    fromStatus: string | null;
    toStatus: string;
    actorRole: string;
    reason: string | null;
    createdAt: string;
  }>;
  refunds: Array<{
    id: string;
    amountInr: string | number;
    status: string;
    reason: string | null;
    createdAt: string;
  }>;
  delivery: {
    id: string;
    status: DeliveryStatus;
    failureReason: string | null;
    otpVerifiedAt: string | null;
    codCollectedAmountInr: string | number | null;
    codReconciledAt: string | null;
    assignedAt: string;
    pickedUpAt: string | null;
    deliveredAt: string | null;
    deliveryPartner: {
      id: string;
      vehicleType: string;
      serviceArea: string;
      isVerified: boolean;
      user: { id: string; fullName: string; phone: string | null };
    };
    pickupStops: Array<{
      id: string;
      stopSequence: number;
      status: PickupStopStatus;
      farmNameSnapshot: string;
      farmAddressSnapshot: string | null;
      pickedUpItemsSummary: string | null;
    }>;
  } | null;
}

export interface StockLogEntry {
  id: string;
  produceItemId: string;
  previousQty: string | number;
  deltaQty: string | number;
  newQty: string | number;
  reason: string;
  createdAt: string;
  produceItem: {
    id: string;
    name: string;
    unit: ProduceUnit;
    farmer: { id: string; farmName: string };
  };
}

export interface CodOverviewResponse {
  summary: {
    activePaymentMethod: 'COD';
    collectedPendingReconciliationInr: number;
    reconciledInr: number;
    outstandingCustomerCodInr: number;
    pendingReconciliationCount: number;
    reconciledCount: number;
    refundCount: number;
  };
  pendingReconciliations: Array<{
    id: string;
    orderId: string;
    status: DeliveryStatus;
    codCollectedAmountInr: string | number;
    codCollectedAt: string | null;
    deliveredAt: string | null;
    order: {
      orderNumber: string;
      totalInr: string | number;
      customer: { fullName: string };
    };
    deliveryPartner: {
      id: string;
      vehicleType: string;
      user: { id: string; fullName: string; phone: string | null };
    };
  }>;
  awaitingCollections: Array<{
    id: string;
    orderId: string;
    status: string;
    amountInr: string | number;
    createdAt: string;
    order: {
      id: string;
      orderNumber: string;
      status: OrderStatus;
      customer: { id: string; fullName: string; phone: string | null };
    };
  }>;
  settlementHistory: Array<{
    id: string;
    orderId: string;
    codCollectedAmountInr: string | number;
    codReconciledAt: string;
    codReconcileNotes: string | null;
    order: { orderNumber: string; totalInr: string | number };
    deliveryPartner: { user: { fullName: string } };
  }>;
  partnerBalances: Array<{
    partnerId: string;
    partnerName: string;
    phone: string | null;
    pendingCount: number;
    pendingAmountInr: number;
    reconciledCount: number;
    reconciledAmountInr: number;
  }>;
  refunds: Array<{
    id: string;
    orderId: string;
    amountInr: string | number;
    status: string;
    reason: string | null;
    createdAt: string;
    order: { id: string; orderNumber: string; totalInr: string | number };
    payment: { id: string; method: string; status: string };
  }>;
  auditLogs: AuditLogEntry[];
}

export interface AuditLogEntry {
  id: string;
  action: string;
  resourceType: string;
  resourceId: string;
  metadata: Record<string, unknown> | null;
  ipAddress: string | null;
  createdAt: string;
  adminUser: {
    id: string;
    email: string;
    fullName: string;
    role: UserRole;
  };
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

export interface AdminNotificationsOverview {
  summary: {
    pendingFarmers: number;
    pendingDeliveryPartners: number;
    failedDeliveries: number;
    lowStockProducts: number;
    pendingCodReconciliations: number;
    pendingNewOrders: number;
  };
  unreadCount: number;
  items: NotificationItem[];
}

export type ReportType =
  | 'sales'
  | 'orders'
  | 'farmers'
  | 'customers'
  | 'inventory'
  | 'deliveries'
  | 'cod';

export interface AdminReportResponse {
  type: ReportType;
  rows: Array<Record<string, string | number | boolean>>;
}
