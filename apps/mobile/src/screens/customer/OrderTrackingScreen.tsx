import { Ionicons } from '@expo/vector-icons';
import { OrderStatus } from '@farmora/types';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DeliveryTrackingMap } from '@/components/marketplace/DeliveryTrackingMap';
import { OrderStatusTimeline } from '@/components/marketplace/OrderStatusTimeline';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraInput } from '@/components/ui/FarmoraInput';
import { StateView } from '@/components/ui/StateView';
import { useDeliveryRoute } from '@/hooks/useDeliveryQueries';
import {
  useCancelOrder,
  useOrderDetail,
  useProduceList,
} from '@/hooks/useMarketplaceQueries';
import { ApiError, resolveMediaUrl } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import type { OrderStatusHistoryEntry } from '@/types/marketplace';
import {
  formatDateShort,
  formatInr,
  formatUnit,
  getDeliveryStatusMeta,
  getOrderStatusMeta,
  getPaymentStatusMeta,
  getPickupStopStatusMeta,
} from '@/utils/format';

function formatTime(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getInitials(name?: string | null): string {
  if (!name) return 'DP';
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

interface FriendlyTimelineEvent {
  id: string;
  title: string;
  subtitle: string;
  time: string;
  icon: keyof typeof Ionicons.glyphMap;
}

const FRIENDLY_EVENT_MAP: Record<
  string,
  { title: string; subtitle: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  PENDING: {
    title: 'Order placed successfully',
    subtitle: 'We received your order and shared it with our partner farms.',
    icon: 'receipt-outline',
  },
  CONFIRMED: {
    title: 'Confirmed by farm',
    subtitle: 'Fresh produce has been reserved for you.',
    icon: 'checkmark-done-outline',
  },
  PACKED: {
    title: 'Freshly packed at the farm',
    subtitle: 'Quality checked and packed for dispatch.',
    icon: 'bag-check-outline',
  },
  READY_FOR_PICKUP: {
    title: 'Ready for pickup',
    subtitle: 'Waiting for delivery partner pickup at farm gate.',
    icon: 'cube-outline',
  },
  PICKED_UP: {
    title: 'Picked up by delivery partner',
    subtitle: 'Your order is collected and heading toward you.',
    icon: 'bicycle-outline',
  },
  OUT_FOR_DELIVERY: {
    title: 'Out for delivery',
    subtitle: 'Your delivery partner is on the way to your doorstep.',
    icon: 'navigate-outline',
  },
  DELIVERED: {
    title: 'Delivered fresh',
    subtitle: 'Enjoy your farm-fresh harvest!',
    icon: 'home-outline',
  },
  CANCELLED: {
    title: 'Order cancelled',
    subtitle: 'Your order has been cancelled.',
    icon: 'close-circle-outline',
  },
};

function buildCustomerFriendlyHistory(
  entries: OrderStatusHistoryEntry[] = [],
): FriendlyTimelineEvent[] {
  const seen = new Set<string>();
  const result: FriendlyTimelineEvent[] = [];

  for (const entry of entries) {
    // Skip internal farmer sub-order micro-transitions & no-op/technical transitions
    if (entry.farmerOrderId) continue;
    if (entry.fromStatus && entry.fromStatus === entry.toStatus) continue;
    const mapped = FRIENDLY_EVENT_MAP[entry.toStatus];
    if (!mapped) continue;

    // Deduplicate repeated status updates so customers never see duplicate records
    const key = entry.toStatus;
    if (seen.has(key)) continue;
    seen.add(key);

    result.push({
      id: entry.id,
      title: mapped.title,
      subtitle: mapped.subtitle,
      time: formatTime(entry.createdAt),
      icon: mapped.icon,
    });
  }

  return result;
}

export function OrderTrackingScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderQuery = useOrderDetail(id ?? '');
  const produceQuery = useProduceList();
  const order = orderQuery.data;
  const deliveryId = order?.delivery?.id ?? '';

  const isTerminal =
    order?.status === OrderStatus.DELIVERED ||
    order?.status === OrderStatus.CANCELLED ||
    order?.delivery?.status === 'DELIVERED' ||
    order?.delivery?.status === 'FAILED' ||
    order?.delivery?.status === 'CANCELLED';

  const routeQuery = useDeliveryRoute(deliveryId, {
    refetchInterval: deliveryId && !isTerminal ? 6000 : false,
  });

  const cancelOrder = useCancelOrder();
  const [summaryExpanded, setSummaryExpanded] = useState(false);
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const { colors, spacing, typography } = FarmoraTheme;

  const latestPayment = order?.payments[order.payments.length - 1];
  const canCustomerCancel = Boolean(
    order &&
      (order.status === OrderStatus.PENDING ||
        order.status === OrderStatus.CONFIRMED ||
        order.status === OrderStatus.PACKED),
  );
  const isCod = latestPayment?.method === 'COD';
  const isUpi = latestPayment?.method === 'UPI';
  const isPaid = latestPayment?.status === 'PAID';
  const needsUpiPayment = Boolean(
    order &&
      order.status !== OrderStatus.CANCELLED &&
      isUpi &&
      !isPaid &&
      latestPayment?.status !== 'REFUNDED' &&
      latestPayment?.status !== 'CANCELLED',
  );

  const productImageMap = useMemo(() => {
    const map = new Map<string, string | null>();
    for (const p of produceQuery.data ?? []) {
      map.set(p.id, resolveMediaUrl(p.imageUrl));
    }
    return map;
  }, [produceQuery.data]);

  const friendlyHistory = useMemo(
    () => buildCustomerFriendlyHistory(order?.statusHistory),
    [order?.statusHistory],
  );

  const partnerInfo =
    routeQuery.data?.partner ??
    (order?.delivery?.deliveryPartner
      ? {
          name: order.delivery.deliveryPartner.user.fullName,
          phone: order.delivery.deliveryPartner.user.phone,
          vehicleType: order.delivery.deliveryPartner.vehicleType,
          vehicleNumber: null,
        }
      : null);

  const etaHeadline = useMemo(() => {
    if (!order) return 'Order Tracking';
    if (order.status === OrderStatus.CANCELLED) return 'Order Cancelled';
    if (order.status === OrderStatus.DELIVERED) return 'Delivered Fresh';
    const mins = routeQuery.data?.route.estimatedMinutes;
    if (order.status === OrderStatus.OUT_FOR_DELIVERY) {
      return mins !== null && mins !== undefined
        ? `Arriving in ~${mins} mins`
        : 'Out for Delivery';
    }
    if (order.status === OrderStatus.PACKED) return 'Freshly Packed · Dispatching Soon';
    if (order.status === OrderStatus.CONFIRMED) return 'Farm Confirmed · Preparing';
    return 'Estimated 15–25 mins';
  }, [order, routeQuery.data?.route.estimatedMinutes]);

  const handleCallPartner = async (phone?: string | null) => {
    if (!phone) {
      Alert.alert('Phone Unavailable', 'Delivery partner phone is not listed.');
      return;
    }
    const url = `tel:${phone}`;
    const supported = await Linking.canOpenURL(url).catch(() => false);
    if (!supported) {
      Alert.alert('Dialer Unavailable', `Please call ${phone} manually.`);
      return;
    }
    await Linking.openURL(url);
  };

  const handleMessagePartner = async (phone?: string | null) => {
    if (!phone) {
      Alert.alert('Phone Unavailable', 'Delivery partner phone is not listed.');
      return;
    }
    const url = `sms:${phone}`;
    const supported = await Linking.canOpenURL(url).catch(() => false);
    if (!supported) {
      Alert.alert('Messaging Unavailable', `Please message ${phone} manually.`);
      return;
    }
    await Linking.openURL(url);
  };

  const handleConfirmCancel = async () => {
    if (!order) return;
    try {
      await cancelOrder.mutateAsync({
        orderId: order.id,
        reason: cancelReason.trim() || 'Cancelled by customer from app',
      });
      setShowCancelForm(false);
      setCancelReason('');
      Alert.alert(
        'Order Cancelled',
        isPaid
          ? 'Your order is cancelled and a refund request has been created.'
          : 'Your order has been cancelled.',
      );
    } catch (err) {
      Alert.alert(
        'Cancellation Failed',
        err instanceof ApiError ? err.message : 'Unable to cancel order.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      {/* Prominent Quick-Commerce Top ETA Header */}
      <View style={styles.heroHeader}>
        <View style={styles.heroTopBar}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            style={styles.backBtn}
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color="#212121" />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={styles.heroOrderId} numberOfLines={1}>
              {order?.orderNumber ?? 'Order Tracking'}
            </Text>
            <Text style={styles.heroDate} numberOfLines={1}>
              {order ? `Placed ${formatTime(order.createdAt) || formatDateShort(order.createdAt)}` : 'Loading...'}
            </Text>
          </View>
          {order ? (
            <Pressable
              onPress={() => {
                void orderQuery.refetch();
                if (deliveryId) void routeQuery.refetch();
              }}
              hitSlop={8}
              style={styles.backBtn}
              accessibilityLabel="Refresh tracking"
            >
              <Ionicons name="refresh" size={18} color="#212121" />
            </Pressable>
          ) : null}
        </View>

        {order ? (
          <View style={styles.etaBannerRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.etaHeadline}>{etaHeadline}</Text>
              <Text style={styles.etaSubline}>
                {order.status === OrderStatus.DELIVERED
                  ? 'Thank you for shopping fresh with FARMORA'
                  : order.delivery && !isTerminal
                    ? `${order.delivery.pickupStops?.length ?? order.farmerOrders.length} farm pickup(s) · ${
                        routeQuery.data?.route.distanceKm !== null &&
                        routeQuery.data?.route.distanceKm !== undefined
                          ? `${routeQuery.data.route.distanceKm.toFixed(1)} km away`
                          : 'Tracking live'
                      }`
                    : 'We’ll update you as soon as your rider starts'}
              </Text>
            </View>
            <View style={styles.etaStatusPill}>
              <Text style={styles.etaStatusPillText}>
                {getOrderStatusMeta(order.status).label}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {orderQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Loading Live Order Tracking..." />
        </View>
      ) : orderQuery.isError || !order ? (
        <View style={{ padding: spacing.lg }}>
          <StateView
            mode="error"
            title="Could Not Load Order"
            actionLabel="Retry"
            onAction={() => void orderQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={orderQuery.isRefetching || routeQuery.isRefetching}
              onRefresh={() => {
                void orderQuery.refetch();
                if (deliveryId) void routeQuery.refetch();
              }}
              tintColor={colors.forestGreen}
            />
          }
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing['4xl'],
            gap: spacing.md,
          }}
        >
          {/* 1. Prominent Live Google Map */}
          {order.delivery && routeQuery.data ? (
            <View style={{ gap: spacing.xs }}>
              <DeliveryTrackingMap
                stops={routeQuery.data.stops}
                destination={routeQuery.data.destination}
                partnerLocation={routeQuery.data.partnerLocation}
                partnerName={partnerInfo?.name}
                routePolyline={routeQuery.data.route.routePolyline}
                distanceKm={routeQuery.data.route.distanceKm}
                estimatedMinutes={routeQuery.data.route.estimatedMinutes}
                directionsUrl={routeQuery.data.route.directionsUrl}
                isLiveTrackingActive={Boolean(
                  routeQuery.data.isLiveTrackingActive && !isTerminal,
                )}
                isRefreshing={routeQuery.isFetching}
                onRefresh={() => void routeQuery.refetch()}
                height={310}
              />
              {routeQuery.data.route.directionsUrl ? (
                <Pressable
                  onPress={() =>
                    void Linking.openURL(routeQuery.data.route.directionsUrl!)
                  }
                  style={styles.openMapsLink}
                >
                  <Ionicons name="navigate" size={14} color={colors.forestGreen} />
                  <Text style={styles.openMapsLinkText}>
                    Open live route in Google Maps
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* 2. Distinct 6-Digit Delivery OTP Card */}
          {order.delivery?.customerOtp ? (
            <View style={styles.otpCard}>
              <View style={styles.otpHeaderRow}>
                <View style={styles.otpIconWrap}>
                  <Ionicons name="shield-checkmark" size={18} color="#0C831F" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.otpTitle}>Delivery Confirmation OTP</Text>
                  <Text style={styles.otpSub}>
                    Share this OTP only when you receive your order.
                  </Text>
                </View>
              </View>
              <View style={styles.otpBoxesRow}>
                {order.delivery.customerOtp.split('').map((digit, idx) => (
                  <View key={idx} style={styles.otpBox}>
                    <Text style={styles.otpDigit}>{digit}</Text>
                  </View>
                ))}
              </View>
            </View>
          ) : null}

          {/* 3. Rich Delivery Partner Card */}
          {order.delivery && partnerInfo ? (
            <FarmoraCard style={styles.partnerCard}>
              <View style={styles.partnerRow}>
                <View style={styles.partnerAvatar}>
                  <Text style={styles.partnerInitials}>
                    {getInitials(partnerInfo.name)}
                  </Text>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.partnerName}>{partnerInfo.name}</Text>
                  <Text style={styles.partnerMeta}>
                    {partnerInfo.vehicleType}
                    {partnerInfo.vehicleNumber
                      ? ` · ${partnerInfo.vehicleNumber}`
                      : ''}
                  </Text>
                  <FarmoraBadge
                    label={getDeliveryStatusMeta(order.delivery.status).label}
                    tone={getDeliveryStatusMeta(order.delivery.status).tone}
                  />
                </View>
                {partnerInfo.phone ? (
                  <View style={styles.partnerActions}>
                    <Pressable
                      onPress={() => void handleCallPartner(partnerInfo.phone)}
                      style={styles.partnerActionBtn}
                      accessibilityLabel="Call delivery partner"
                    >
                      <Ionicons name="call" size={18} color="#FFFFFF" />
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void handleMessagePartner(partnerInfo.phone)
                      }
                      style={[
                        styles.partnerActionBtn,
                        { backgroundColor: '#E8F5E9' },
                      ]}
                      accessibilityLabel="Message delivery partner"
                    >
                      <Ionicons
                        name="chatbubble-ellipses"
                        size={17}
                        color="#0C831F"
                      />
                    </Pressable>
                  </View>
                ) : null}
              </View>

              {order.delivery.pickupStops &&
              order.delivery.pickupStops.length > 0 ? (
                <View style={styles.stopsSection}>
                  <Text style={styles.stopsHeading}>Farm Pickup Stops</Text>
                  {order.delivery.pickupStops.map((stop) => {
                    const meta = getPickupStopStatusMeta(stop.status);
                    return (
                      <View key={stop.id} style={styles.stopRow}>
                        <Ionicons
                          name={
                            stop.status === 'PICKED_UP'
                              ? 'checkmark-circle'
                              : stop.status === 'ARRIVED'
                                ? 'location'
                                : 'ellipse-outline'
                          }
                          size={15}
                          color={
                            stop.status === 'PICKED_UP'
                              ? colors.forestGreen
                              : colors.primaryGreen
                          }
                        />
                        <Text style={styles.stopText} numberOfLines={1}>
                          {stop.farmNameSnapshot}
                        </Text>
                        <FarmoraBadge label={meta.label} tone={meta.tone} />
                      </View>
                    );
                  })}
                </View>
              ) : null}
            </FarmoraCard>
          ) : null}

          {/* 4. Visual 6-Step Delivery Progress Tracker */}
          <FarmoraCard variant="cream" style={{ gap: spacing.md }}>
            <Text style={styles.cardHeading}>Delivery Progress</Text>
            <OrderStatusTimeline
              status={order.status}
              deliveryStatus={order.delivery?.status}
            />
          </FarmoraCard>

          {/* 5. Trustworthy Payment Experience Card */}
          <FarmoraCard style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text style={styles.cardHeading}>Payment Details</Text>
              {latestPayment ? (
                <FarmoraBadge
                  label={
                    isCod && !isPaid
                      ? 'COD · Payment Pending'
                      : isCod && isPaid
                        ? 'COD · Collected'
                        : `${latestPayment.method} · ${getPaymentStatusMeta(latestPayment.status).label}`
                  }
                  tone={
                    isPaid
                      ? 'forest'
                      : latestPayment.status === 'FAILED' ||
                          latestPayment.status === 'EXPIRED'
                        ? 'sage'
                        : 'gold'
                  }
                />
              ) : null}
            </View>

            <View style={styles.rowBetween}>
              <Text style={styles.mutedLabel}>
                {isPaid ? 'Amount Paid' : 'Total Payable'}
              </Text>
              <Text style={styles.amountStrong}>
                {formatInr(order.totalInr)}
              </Text>
            </View>

            {isCod && !isPaid && order.status !== OrderStatus.CANCELLED ? (
              <>
                <Text style={styles.paymentNote}>
                  Pay cash upon delivery — or switch to instant digital payment via dynamic UPI QR.
                </Text>
                <FarmoraButton
                  label="Pay Now via Dynamic UPI QR"
                  variant="outline"
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/orders/pay/[id]',
                      params: { id: order.id },
                    })
                  }
                />
              </>
            ) : null}

            {needsUpiPayment ? (
              <>
                <Text style={styles.paymentNote}>
                  Scan a dynamic UPI QR code to verify payment securely through our backend.
                </Text>
                <FarmoraButton
                  label="Complete UPI QR Payment"
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/orders/pay/[id]',
                      params: { id: order.id },
                    })
                  }
                />
              </>
            ) : null}

            {isPaid ? (
              <View style={styles.paidRow}>
                <Ionicons name="checkmark-circle" size={16} color="#0C831F" />
                <Text style={styles.paidText}>
                  Payment confirmed
                  {latestPayment?.gatewayTransactionId
                    ? ` · Ref ${latestPayment.gatewayTransactionId}`
                    : ''}
                </Text>
              </View>
            ) : null}
          </FarmoraCard>

          {/* 6. Collapsible Order Summary with Product Thumbnails */}
          <FarmoraCard style={{ padding: 0, overflow: 'hidden' }}>
            <Pressable
              onPress={() => setSummaryExpanded((v) => !v)}
              style={styles.collapseHeader}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.cardHeading}>
                  Order Summary ({order.items.length}{' '}
                  {order.items.length === 1 ? 'item' : 'items'})
                </Text>
                <Text style={styles.mutedLabel}>
                  {order.farmerOrders.length}{' '}
                  {order.farmerOrders.length === 1 ? 'farm' : 'farms'} ·{' '}
                  {formatInr(order.totalInr)}
                </Text>
              </View>
              <Ionicons
                name={summaryExpanded ? 'chevron-up' : 'chevron-down'}
                size={20}
                color="#0C831F"
              />
            </Pressable>

            {summaryExpanded ? (
              <View style={styles.collapseBody}>
                {order.items.map((item) => {
                  const uri = productImageMap.get(item.produceItemId);
                  return (
                    <View key={item.id} style={styles.summaryItemRow}>
                      <View style={styles.itemThumb}>
                        {uri ? (
                          <Image
                            source={{ uri }}
                            style={{ width: '100%', height: '100%' }}
                            contentFit="cover"
                          />
                        ) : (
                          <Ionicons name="leaf" size={18} color="#0C831F" />
                        )}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.itemName} numberOfLines={1}>
                          {item.produceNameSnapshot}
                        </Text>
                        <Text style={styles.mutedLabel}>
                          {Number(item.quantity)}{' '}
                          {formatUnit(item.unitSnapshot)}
                        </Text>
                      </View>
                      <Text style={styles.itemPrice}>
                        {formatInr(item.lineTotalInr)}
                      </Text>
                    </View>
                  );
                })}

                <View style={styles.summaryDivider} />
                <View style={styles.rowBetween}>
                  <Text style={styles.mutedLabel}>Delivering To</Text>
                  <Text style={styles.addressSnap} numberOfLines={2}>
                    {order.shippingLabel}: {order.shippingStreet},{' '}
                    {order.shippingCity}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.mutedLabel}>Subtotal</Text>
                  <Text style={styles.itemPrice}>
                    {formatInr(order.subtotalInr)}
                  </Text>
                </View>
                {Number(order.productDiscountInr ?? 0) > 0 ? (
                  <View style={styles.rowBetween}>
                    <Text style={[styles.mutedLabel, { color: '#0C831F' }]}>
                      Product Discount
                    </Text>
                    <Text style={[styles.itemPrice, { color: '#0C831F' }]}>
                      -{formatInr(order.productDiscountInr!)}
                    </Text>
                  </View>
                ) : null}
                {order.couponCode && Number(order.couponDiscountInr ?? 0) > 0 ? (
                  <View style={styles.rowBetween}>
                    <Text style={[styles.mutedLabel, { color: '#0C831F' }]}>
                      Coupon ({order.couponCode})
                    </Text>
                    <Text style={[styles.itemPrice, { color: '#0C831F' }]}>
                      -{formatInr(order.couponDiscountInr!)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.rowBetween}>
                  <Text style={styles.mutedLabel}>Delivery Fee</Text>
                  <Text
                    style={[
                      styles.itemPrice,
                      order.freeDeliveryApplied ? { color: '#0C831F' } : undefined,
                    ]}
                  >
                    {order.freeDeliveryApplied
                      ? 'FREE'
                      : formatInr(order.deliveryFeeInr)}
                  </Text>
                </View>
                <View style={styles.rowBetween}>
                  <Text style={styles.cardHeading}>Total</Text>
                  <Text style={styles.amountStrong}>
                    {formatInr(order.totalInr)}
                  </Text>
                </View>
              </View>
            ) : null}
          </FarmoraCard>

          {/* 7. Customer-Friendly Updates Timeline */}
          {friendlyHistory.length > 0 ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <Text style={styles.cardHeading}>Order Updates</Text>
              {friendlyHistory.map((ev) => (
                <View key={ev.id} style={styles.friendlyRow}>
                  <View style={styles.friendlyIcon}>
                    <Ionicons name={ev.icon} size={15} color="#0C831F" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.friendlyTitle}>{ev.title}</Text>
                      <Text style={styles.friendlyTime}>{ev.time}</Text>
                    </View>
                    <Text style={styles.mutedLabel}>{ev.subtitle}</Text>
                  </View>
                </View>
              ))}
            </FarmoraCard>
          ) : null}

          {/* Cancel Order Option */}
          {canCustomerCancel ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              {showCancelForm ? (
                <>
                  <FarmoraInput
                    label="Cancellation Reason (Optional)"
                    value={cancelReason}
                    onChangeText={setCancelReason}
                    placeholder="Changed plans or delivery timing"
                  />
                  <FarmoraButton
                    label="Confirm Order Cancellation"
                    loading={cancelOrder.isPending}
                    onPress={() => void handleConfirmCancel()}
                  />
                  <FarmoraButton
                    label="Keep Order"
                    variant="secondary"
                    onPress={() => setShowCancelForm(false)}
                  />
                </>
              ) : (
                <FarmoraButton
                  label="Cancel Order"
                  variant="outline"
                  onPress={() => setShowCancelForm(true)}
                />
              )}
            </FarmoraCard>
          ) : null}
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroHeader: {
    backgroundColor: '#F8CB46',
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    gap: 12,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  heroTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroOrderId: {
    color: '#212121',
    fontSize: 15,
    fontWeight: '800',
  },
  heroDate: {
    color: '#424242',
    fontSize: 11.5,
    fontWeight: '600',
  },
  etaBannerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  etaHeadline: {
    color: '#212121',
    fontSize: 22,
    fontWeight: '800',
  },
  etaSubline: {
    color: '#3A3A3A',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  etaStatusPill: {
    backgroundColor: '#0C831F',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
  },
  etaStatusPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  openMapsLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E8F5E9',
  },
  openMapsLinkText: {
    color: '#0C831F',
    fontSize: 12.5,
    fontWeight: '700',
  },
  otpCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0C831F',
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  otpHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  otpIconWrap: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E8F5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpTitle: {
    color: '#0C831F',
    fontSize: 14,
    fontWeight: '800',
  },
  otpSub: {
    color: '#757575',
    fontSize: 11.5,
  },
  otpBoxesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  otpBox: {
    flex: 1,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#0C831F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  otpDigit: {
    color: '#0C831F',
    fontSize: 20,
    fontWeight: '800',
  },
  partnerCard: {
    gap: 12,
  },
  partnerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  partnerAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#0C831F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  partnerInitials: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  partnerName: {
    color: '#212121',
    fontSize: 15,
    fontWeight: '700',
  },
  partnerMeta: {
    color: '#757575',
    fontSize: 12,
    marginBottom: 2,
  },
  partnerActions: {
    flexDirection: 'row',
    gap: 8,
  },
  partnerActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0C831F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopsSection: {
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
    paddingTop: 10,
    gap: 6,
  },
  stopsHeading: {
    color: '#757575',
    fontSize: 11.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  stopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stopText: {
    flex: 1,
    color: '#212121',
    fontSize: 12.5,
    fontWeight: '600',
  },
  cardHeading: {
    color: '#0C831F',
    fontSize: 15,
    fontWeight: '800',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  mutedLabel: {
    color: '#757575',
    fontSize: 12,
  },
  amountStrong: {
    color: '#0C831F',
    fontSize: 16,
    fontWeight: '800',
  },
  paymentNote: {
    color: '#757575',
    fontSize: 12,
    lineHeight: 17,
  },
  paidRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#E8F5E9',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  paidText: {
    color: '#0C831F',
    fontSize: 12,
    fontWeight: '600',
    flex: 1,
  },
  collapseHeader: {
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  collapseBody: {
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
    padding: 16,
    gap: 10,
    backgroundColor: '#F5F5F5',
  },
  summaryItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  itemThumb: {
    width: 44,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F5F5F5',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemName: {
    color: '#212121',
    fontSize: 13,
    fontWeight: '600',
  },
  itemPrice: {
    color: '#212121',
    fontSize: 13,
    fontWeight: '700',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#E5E5E5',
    marginVertical: 2,
  },
  addressSnap: {
    color: '#212121',
    fontSize: 12,
    textAlign: 'right',
    flex: 1,
  },
  friendlyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  friendlyIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#E8F5E9',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  friendlyTitle: {
    color: '#212121',
    fontSize: 13,
    fontWeight: '700',
    flex: 1,
  },
  friendlyTime: {
    color: '#757575',
    fontSize: 11,
  },
});
