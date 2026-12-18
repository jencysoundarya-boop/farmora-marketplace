import { OrderStatus } from '@farmora/types';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OrderStatusTimeline } from '@/components/marketplace/OrderStatusTimeline';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraInput } from '@/components/ui/FarmoraInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import { useDeliveryRoute } from '@/hooks/useDeliveryQueries';
import {
  useCancelOrder,
  useOrderDetail,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import {
  formatDateShort,
  formatInr,
  formatUnit,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from '@/utils/format';

export function OrderTrackingScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderQuery = useOrderDetail(id ?? '');
  const deliveryId = orderQuery.data?.delivery?.id ?? '';
  const routeQuery = useDeliveryRoute(deliveryId);
  const cancelOrder = useCancelOrder();
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const { colors, spacing, typography } = FarmoraTheme;

  const order = orderQuery.data;
  const latestPayment = order?.payments[order.payments.length - 1];
  const canCustomerCancel = Boolean(
    order &&
      (order.status === OrderStatus.PENDING ||
        order.status === OrderStatus.CONFIRMED ||
        order.status === OrderStatus.PACKED),
  );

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
        latestPayment?.status === 'PAID'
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
      <ScreenHeader
        title={order?.orderNumber ?? 'Order Tracking'}
        subtitle={
          order ? `Placed ${formatDateShort(order.createdAt)}` : undefined
        }
        showBack
      />

      {orderQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Loading Tracking Status..." />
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
              refreshing={orderQuery.isRefetching}
              onRefresh={() => void orderQuery.refetch()}
            />
          }
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing['4xl'],
            gap: spacing.lg,
          }}
        >
          <FarmoraCard variant="cream" style={{ gap: spacing.md }}>
            <View style={styles.rowBetween}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Delivery Progress
              </Text>
              <FarmoraBadge
                label={getOrderStatusMeta(order.status).label}
                tone={getOrderStatusMeta(order.status).tone}
              />
            </View>

            <OrderStatusTimeline status={order.status} />
          </FarmoraCard>

          {order.delivery ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Delivery Partner &amp; Farm Pickups
              </Text>
              {order.delivery.deliveryPartner ? (
                <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                  Partner: {order.delivery.deliveryPartner.user.fullName} (
                  {order.delivery.deliveryPartner.vehicleType})
                </Text>
              ) : null}
              {order.delivery.customerOtp ? (
                <FarmoraCard variant="cream" style={{ gap: 4 }}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontWeight: typography.fontWeight.bold,
                      fontSize: typography.fontSize.sm,
                    }}
                  >
                    Delivery Confirmation OTP: {order.delivery.customerOtp}
                  </Text>
                  <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                    Share this 6-digit OTP with the delivery partner when receiving your harvest order.
                  </Text>
                </FarmoraCard>
              ) : null}
              {order.delivery.pickupStops?.map((stop) => (
                <View key={stop.id} style={styles.rowBetween}>
                  <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                    Stop {stop.stopSequence}: {stop.farmNameSnapshot}
                  </Text>
                  <FarmoraBadge label={stop.status} tone="sage" />
                </View>
              ))}
              {routeQuery.data ? (
                <View style={{ gap: 6, marginTop: 4 }}>
                  <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                    ETA:{' '}
                    {routeQuery.data.route.estimatedMinutes !== null
                      ? `~${routeQuery.data.route.estimatedMinutes} mins`
                      : 'Calculating'}
                    {routeQuery.data.route.distanceKm !== null
                      ? ` (${routeQuery.data.route.distanceKm} km)`
                      : ''}
                    {routeQuery.data.partnerLocation
                      ? ' · Live rider location active'
                      : ''}
                  </Text>
                  {routeQuery.data.route.directionsUrl ? (
                    <FarmoraButton
                      label="View Delivery Route on Map"
                      variant="outline"
                      onPress={() =>
                        void Linking.openURL(
                          routeQuery.data.route.directionsUrl!,
                        )
                      }
                    />
                  ) : null}
                </View>
              ) : null}
            </FarmoraCard>
          ) : null}

          <View style={{ gap: spacing.sm }}>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Farm Breakdown ({order.farmerOrders.length})
            </Text>
            {order.farmerOrders.map((fo) => (
              <FarmoraCard key={fo.id} style={{ gap: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontWeight: typography.fontWeight.bold,
                      }}
                    >
                      {fo.farmer.farmName}
                    </Text>
                    <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                      {fo.farmerOrderNumber} · {fo.farmer.city}, {fo.farmer.state}
                    </Text>
                  </View>
                  <FarmoraBadge label={fo.status} tone="sage" />
                </View>

                {fo.rejectionReason ? (
                  <Text style={{ color: colors.danger, fontSize: typography.fontSize.xs }}>
                    Farm note: {fo.rejectionReason}
                  </Text>
                ) : null}
                {fo.cancellationReason ? (
                  <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                    Cancellation note: {fo.cancellationReason}
                  </Text>
                ) : null}

                {fo.items.map((item) => (
                  <View key={item.id} style={styles.rowBetween}>
                    <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                      {item.produceNameSnapshot} ({Number(item.quantity)}{' '}
                      {formatUnit(item.unitSnapshot)})
                    </Text>
                    <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                      {formatInr(item.lineTotalInr)}
                    </Text>
                  </View>
                ))}
              </FarmoraCard>
            ))}
          </View>

          <FarmoraCard variant="cream" style={{ gap: spacing.xs }}>
            <Text
              style={{
                color: colors.forestGreen,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Shipping Address Snapshot
            </Text>
            <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
              {order.shippingLabel}: {order.shippingStreet}, {order.shippingCity},{' '}
              {order.shippingState} - {order.shippingPostalCode}
            </Text>
            <View style={[styles.rowBetween, { marginTop: spacing.sm }]}>
              <Text style={{ color: '#5B6E61' }}>Total Paid / Payable</Text>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {formatInr(order.totalInr)}
              </Text>
            </View>
          </FarmoraCard>

          <FarmoraCard style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Payment &amp; Refunds
              </Text>
              {latestPayment ? (
                <FarmoraBadge
                  label={`${latestPayment.method} · ${getPaymentStatusMeta(latestPayment.status).label}`}
                  tone={getPaymentStatusMeta(latestPayment.status).tone}
                />
              ) : null}
            </View>

            {latestPayment?.gatewayTransactionId ? (
              <View style={styles.rowBetween}>
                <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                  Transaction Ref
                </Text>
                <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                  {latestPayment.gatewayTransactionId}
                </Text>
              </View>
            ) : null}

            {latestPayment?.failureReason ? (
              <Text style={{ color: colors.danger, fontSize: typography.fontSize.xs }}>
                Last attempt failed: {latestPayment.failureReason}
              </Text>
            ) : null}

            {order.refunds && order.refunds.length > 0 ? (
              <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.semibold,
                  }}
                >
                  Refund Updates
                </Text>
                {order.refunds.map((refund) => (
                  <View key={refund.id} style={styles.rowBetween}>
                    <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                      {refund.isPartial ? 'Partial Refund' : 'Full Refund'} (
                      {formatInr(refund.amountInr)})
                    </Text>
                    <FarmoraBadge label={refund.status} tone="gold" />
                  </View>
                ))}
              </View>
            ) : null}
          </FarmoraCard>

          {order.statusHistory && order.statusHistory.length > 0 ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Status History
              </Text>
              {order.statusHistory.map((entry) => (
                <View key={entry.id} style={{ gap: 2 }}>
                  <View style={styles.rowBetween}>
                    <Text
                      style={{
                        color: colors.darkText,
                        fontSize: typography.fontSize.xs,
                        fontWeight: typography.fontWeight.semibold,
                      }}
                    >
                      {entry.fromStatus
                        ? `${entry.fromStatus} -> ${entry.toStatus}`
                        : entry.toStatus}
                    </Text>
                    <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                      {formatDateShort(entry.createdAt)}
                    </Text>
                  </View>
                  {entry.reason ? (
                    <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                      {entry.reason}
                    </Text>
                  ) : null}
                </View>
              ))}
            </FarmoraCard>
          ) : null}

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
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
