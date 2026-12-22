import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraInput } from '@/components/ui/FarmoraInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import {
  useFarmerOrderDetail,
  useUpdateFarmerOrderStatus,
} from '@/hooks/useFarmerQueries';
import { ApiError } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import type { FarmerOrderStatus } from '@/types/marketplace';
import {
  formatDateShort,
  formatInr,
  formatQuantity,
  getFarmerOrderStatusMeta,
  getPaymentStatusMeta,
} from '@/utils/format';

export function FarmerOrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderQuery = useFarmerOrderDetail(id ?? '');
  const updateStatus = useUpdateFarmerOrderStatus();
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const { colors, spacing, typography } = FarmoraTheme;
  const fo = orderQuery.data;
  const codPayment = fo?.order.payments?.length
    ? fo.order.payments[fo.order.payments.length - 1]
    : undefined;

  const handleTransition = async (
    nextStatus: FarmerOrderStatus,
    reason?: string,
  ) => {
    if (!fo) return;
    if (nextStatus === 'REJECTED' && !reason?.trim()) {
      Alert.alert(
        'Reason Required',
        'Please enter a reason before rejecting this farm order.',
      );
      return;
    }

    try {
      await updateStatus.mutateAsync({
        farmerOrderId: fo.id,
        status: nextStatus,
        reason,
      });
      setShowRejectBox(false);
      setRejectReason('');
      Alert.alert(
        'Order Updated',
        `Order ${fo.farmerOrderNumber} is now ${getFarmerOrderStatusMeta(nextStatus).label}.`,
      );
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof ApiError ? err.message : 'Unable to update order status.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title={fo?.farmerOrderNumber ?? 'Farm Order'}
        subtitle={
          fo ? `Parent ${fo.order.orderNumber} · ${formatDateShort(fo.createdAt)}` : undefined
        }
        showBack
      />

      {orderQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Loading Farm Order Details..." />
        </View>
      ) : orderQuery.isError || !fo ? (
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
          <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Fulfilment Status
              </Text>
              <FarmoraBadge
                label={getFarmerOrderStatusMeta(fo.status).label}
                tone={getFarmerOrderStatusMeta(fo.status).tone}
              />
            </View>
            <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
              Destination: {fo.order.shippingLabel} · {fo.order.shippingCity},{' '}
              {fo.order.shippingState} - {fo.order.shippingPostalCode}
            </Text>
            {fo.order.notes ? (
              <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                Customer Note: {fo.order.notes}
              </Text>
            ) : null}
            {fo.rejectionReason ? (
              <Text style={{ color: colors.danger, fontSize: typography.fontSize.xs }}>
                Rejection Reason: {fo.rejectionReason}
              </Text>
            ) : null}
            {fo.cancellationReason ? (
              <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                Cancellation Reason: {fo.cancellationReason}
              </Text>
            ) : null}
          </FarmoraCard>

          <FarmoraCard style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                COD Payment Status (Read-Only)
              </Text>
              {codPayment ? (
                <FarmoraBadge
                  label={`${codPayment.method} · ${getPaymentStatusMeta(codPayment.status).label}`}
                  tone={getPaymentStatusMeta(codPayment.status).tone}
                />
              ) : null}
            </View>
            <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
              Cash on Delivery collection is completed at doorstep delivery and settled by FARMORA Operations Admin. Farmers do not mark payments as collected.
            </Text>
          </FarmoraCard>

          <FarmoraCard style={{ gap: spacing.sm }}>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.base,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Harvest Items ({fo.items.length})
            </Text>
            {fo.items.map((item) => (
              <View key={item.id} style={styles.rowBetween}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                    {item.produceNameSnapshot}
                  </Text>
                  <Text style={{ color: '#5B6E61', fontSize: typography.fontSize.xs }}>
                    {formatQuantity(item.quantity, item.unitSnapshot)} ×{' '}
                    {formatInr(item.unitPriceInr)}
                  </Text>
                </View>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {formatInr(item.lineTotalInr)}
                </Text>
              </View>
            ))}

            <View
              style={[
                styles.rowBetween,
                {
                  borderTopWidth: 1,
                  borderTopColor: colors.sageGreen,
                  paddingTop: spacing.sm,
                },
              ]}
            >
              <Text style={{ color: colors.forestGreen, fontWeight: '700' }}>
                Your Farm Subtotal
              </Text>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {formatInr(fo.subtotalInr)}
              </Text>
            </View>
          </FarmoraCard>

          {fo.status === 'PENDING' ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Order Decision
              </Text>
              <FarmoraButton
                label="Accept & Confirm Order"
                loading={updateStatus.isPending}
                onPress={() => void handleTransition('CONFIRMED')}
              />
              {showRejectBox ? (
                <>
                  <FarmoraInput
                    label="Rejection Reason (Mandatory)"
                    value={rejectReason}
                    onChangeText={setRejectReason}
                    placeholder="Lot sold out or weather delayed harvest"
                  />
                  <FarmoraButton
                    label="Confirm Rejection & Restore Stock"
                    variant="outline"
                    loading={updateStatus.isPending}
                    onPress={() => void handleTransition('REJECTED', rejectReason)}
                  />
                  <FarmoraButton
                    label="Cancel Rejection"
                    variant="secondary"
                    onPress={() => setShowRejectBox(false)}
                  />
                </>
              ) : (
                <FarmoraButton
                  label="Reject Order"
                  variant="outline"
                  onPress={() => setShowRejectBox(true)}
                />
              )}
            </FarmoraCard>
          ) : null}

          {fo.status === 'CONFIRMED' ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <FarmoraButton
                label="Mark as Packed"
                loading={updateStatus.isPending}
                onPress={() => void handleTransition('PACKED')}
              />
            </FarmoraCard>
          ) : null}

          {fo.status === 'PACKED' ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <FarmoraButton
                label="Mark Ready for Pickup"
                loading={updateStatus.isPending}
                onPress={() => void handleTransition('READY_FOR_PICKUP')}
              />
            </FarmoraCard>
          ) : null}

          {fo.statusHistory && fo.statusHistory.length > 0 ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Order Status History
              </Text>
              {fo.statusHistory.map((entry) => (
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
                        ? `${entry.fromStatus} → ${entry.toStatus}`
                        : entry.toStatus}
                    </Text>
                    <Text style={{ color: '#5B6E61', fontSize: 11 }}>
                      {formatDateShort(entry.createdAt)}
                    </Text>
                  </View>
                  {entry.reason ? (
                    <Text style={{ color: '#5B6E61', fontSize: 11 }}>
                      {entry.reason}
                    </Text>
                  ) : null}
                </View>
              ))}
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
