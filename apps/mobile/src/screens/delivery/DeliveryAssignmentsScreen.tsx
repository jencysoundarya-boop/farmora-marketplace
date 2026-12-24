import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  Pressable,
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
import { StateView } from '@/components/ui/StateView';
import {
  useAvailableDeliveries,
  useDeliveryDashboard,
  useDeliveryList,
  useDeliveryWorkflowMutations,
} from '@/hooks/useDeliveryQueries';
import { ApiError } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import type { DeliveryStatus } from '@/types/marketplace';
import {
  formatDateShort,
  formatInr,
  getDeliveryStatusMeta,
} from '@/utils/format';

const STATUS_FILTERS: Array<{ label: string; value?: DeliveryStatus }> = [
  { label: 'All' },
  { label: 'Assigned', value: 'ASSIGNED' },
  { label: 'Accepted', value: 'ACCEPTED' },
  { label: 'Collecting', value: 'PICKUP_IN_PROGRESS' },
  { label: 'Out for Delivery', value: 'OUT_FOR_DELIVERY' },
  { label: 'Delivered', value: 'DELIVERED' },
  { label: 'Failed', value: 'FAILED' },
];

export function DeliveryAssignmentsScreen() {
  const router = useRouter();
  const [filter, setFilter] = useState<DeliveryStatus | undefined>();
  const dashboardQuery = useDeliveryDashboard();
  const listQuery = useDeliveryList(filter);
  const availableQuery = useAvailableDeliveries();
  const isVerified = Boolean(dashboardQuery.data?.partner.isVerified);
  const { claimOrder } = useDeliveryWorkflowMutations();
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const handleClaim = async (orderId: string) => {
    try {
      const claimed = await claimOrder.mutateAsync(orderId);
      router.push({
        pathname: '/(delivery)/assignments/[id]',
        params: { id: claimed.id },
      });
    } catch (err) {
      Alert.alert(
        'Claim Failed',
        err instanceof ApiError ? err.message : 'Unable to claim delivery.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={{
          backgroundColor: colors.primaryGreen,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.lg,
          gap: 2,
          borderBottomLeftRadius: 20,
          borderBottomRightRadius: 20,
        }}
      >
        <Text
          style={{
            color: colors.white,
            fontSize: typography.fontSize.xl,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          Delivery Assignments
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Assigned pickups, customer drop-offs, and COD amounts
        </Text>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={listQuery.isRefetching}
            onRefresh={() => {
              void listQuery.refetch();
              void availableQuery.refetch();
            }}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.md,
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm }}
        >
          {STATUS_FILTERS.map((f) => {
            const active = filter === f.value;
            return (
              <Pressable
                key={f.label}
                onPress={() => setFilter(f.value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.primaryGreen : colors.white,
                    borderColor: active ? colors.primaryGreen : colors.border,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: 10,
                    minHeight: 38,
                    justifyContent: 'center',
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.white : colors.darkText,
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.semibold,
                  }}
                >
                  {f.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {isVerified && availableQuery.data && availableQuery.data.length > 0 && !filter ? (
          <View style={{ gap: spacing.sm }}>
            <Text
              style={{
                color: colors.forestGreen,
                fontWeight: typography.fontWeight.bold,
                fontSize: typography.fontSize.base,
              }}
            >
              Claimable Farm Orders ({availableQuery.data.length})
            </Text>
            {availableQuery.data.map((ord) => (
              <FarmoraCard key={ord.id} variant="cream" style={{ gap: spacing.sm }}>
                <View style={styles.rowBetween}>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {ord.orderNumber}
                  </Text>
                  <FarmoraBadge label={`COD ${formatInr(ord.totalInr)}`} tone="gold" />
                </View>
                <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                  {ord.farmerOrders.length} farm stop(s) → {ord.shippingCity},{' '}
                  {ord.shippingState} · Delivery Fee {formatInr(ord.deliveryFeeInr)}
                </Text>
                <FarmoraButton
                  label="Claim Assignment"
                  loading={claimOrder.isPending}
                  onPress={() => void handleClaim(ord.id)}
                />
              </FarmoraCard>
            ))}
          </View>
        ) : null}

        {listQuery.isLoading ? (
          <StateView mode="loading" title="Loading Deliveries..." />
        ) : listQuery.isError ? (
          <StateView
            mode="error"
            title="Could Not Load Assignments"
            actionLabel="Retry"
            onAction={() => void listQuery.refetch()}
          />
        ) : !listQuery.data || listQuery.data.length === 0 ? (
          <StateView
            mode="empty"
            title="No Assignments Found"
            message="When orders are assigned to you or claimed from the available pool, they appear here."
          />
        ) : (
          listQuery.data.map((del) => {
            const meta = getDeliveryStatusMeta(del.status);
            return (
              <Pressable
                key={del.id}
                onPress={() =>
                  router.push({
                    pathname: '/(delivery)/assignments/[id]',
                    params: { id: del.id },
                  })
                }
              >
                <FarmoraCard style={{ gap: spacing.xs }}>
                  <View style={styles.rowBetween}>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontSize: typography.fontSize.base,
                        fontWeight: typography.fontWeight.bold,
                      }}
                    >
                      {del.order.orderNumber}
                    </Text>
                    <FarmoraBadge label={meta.label} tone={meta.tone} />
                  </View>
                  <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                    Assigned {formatDateShort(del.assignedAt)} ·{' '}
                    {del.pickupStops.length} farm stop(s) · {del.order.items.length}{' '}
                    items
                  </Text>
                  <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                    Drop-off: {del.order.shippingStreet}, {del.order.shippingCity}
                  </Text>
                  <View style={styles.rowBetween}>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontWeight: typography.fontWeight.bold,
                      }}
                    >
                      COD Amount: {formatInr(del.order.totalInr)}
                    </Text>
                    <Text style={{ color: colors.primaryGreen, fontSize: typography.fontSize.xs, fontWeight: '700' }}>
                      Details →
                    </Text>
                  </View>
                </FarmoraCard>
              </Pressable>
            );
          })
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  filterChip: {
    borderWidth: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
});
