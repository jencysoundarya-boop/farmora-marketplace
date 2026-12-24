import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { StateView } from '@/components/ui/StateView';
import { useFarmerOrders } from '@/hooks/useFarmerQueries';
import { FarmoraTheme } from '@/theme/farmora';
import type { FarmerOrderStatus } from '@/types/marketplace';
import {
  formatDateShort,
  formatInr,
  getFarmerOrderStatusMeta,
  getPaymentStatusMeta,
} from '@/utils/format';

const ORDER_FILTERS: Array<{ label: string; value?: FarmerOrderStatus }> = [
  { label: 'All' },
  { label: 'New', value: 'PENDING' },
  { label: 'Confirmed', value: 'CONFIRMED' },
  { label: 'Packed', value: 'PACKED' },
  { label: 'Ready for Pickup', value: 'READY_FOR_PICKUP' },
  { label: 'Picked Up', value: 'PICKED_UP' },
  { label: 'Rejected', value: 'REJECTED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

export function FarmerOrdersScreen() {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<
    FarmerOrderStatus | undefined
  >();
  const ordersQuery = useFarmerOrders(statusFilter);
  const { colors, radii, spacing, typography } = FarmoraTheme;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={[
          styles.header,
          {
            backgroundColor: colors.primaryGreen,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.lg,
            borderBottomLeftRadius: 20,
            borderBottomRightRadius: 20,
          },
        ]}
      >
        <Text
          style={{
            color: colors.white,
            fontSize: typography.fontSize.xl,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          Farm Orders &amp; History
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Confirm, pack, and prepare farm harvests for pickup
        </Text>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={ordersQuery.isRefetching}
            onRefresh={() => void ordersQuery.refetch()}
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
          {ORDER_FILTERS.map((filter) => {
            const active = statusFilter === filter.value;
            return (
              <Pressable
                key={filter.label}
                onPress={() => setStatusFilter(filter.value)}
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
                  {filter.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        {ordersQuery.isLoading ? (
          <StateView mode="loading" title="Loading Farm Orders..." />
        ) : ordersQuery.isError ? (
          <StateView
            mode="error"
            title="Could Not Load Farm Orders"
            actionLabel="Retry"
            onAction={() => void ordersQuery.refetch()}
          />
        ) : !ordersQuery.data || ordersQuery.data.length === 0 ? (
          <StateView
            mode="empty"
            title="No Farm Orders"
            message="Orders containing your produce appear here immediately when customers check out."
          />
        ) : (
          ordersQuery.data.map((fo) => {
            const meta = getFarmerOrderStatusMeta(fo.status);
            const payment = fo.order.payments?.length
              ? fo.order.payments[fo.order.payments.length - 1]
              : undefined;
            return (
              <Pressable
                key={fo.id}
                onPress={() =>
                  router.push({
                    pathname: '/(farmer)/orders/[id]',
                    params: { id: fo.id },
                  })
                }
              >
                <FarmoraCard style={{ gap: spacing.sm }}>
                  <View style={styles.rowBetween}>
                    <View>
                      <Text
                        style={{
                          color: colors.forestGreen,
                          fontSize: typography.fontSize.base,
                          fontWeight: typography.fontWeight.bold,
                        }}
                      >
                        {fo.farmerOrderNumber}
                      </Text>
                      <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                        Order {fo.order.orderNumber} ·{' '}
                        {formatDateShort(fo.createdAt)}
                      </Text>
                    </View>
                    <FarmoraBadge label={meta.label} tone={meta.tone} />
                  </View>

                  <View style={styles.rowBetween}>
                    <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                      {fo.items.length} {fo.items.length === 1 ? 'item' : 'items'} ·{' '}
                      {fo.order.shippingCity}, {fo.order.shippingState}
                    </Text>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontSize: typography.fontSize.base,
                        fontWeight: typography.fontWeight.bold,
                      }}
                    >
                      {formatInr(fo.subtotalInr)}
                    </Text>
                  </View>

                  {payment ? (
                    <View style={styles.rowBetween}>
                      <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                        Payment (Read-only)
                      </Text>
                      <FarmoraBadge
                        label={`${payment.method} · ${getPaymentStatusMeta(payment.status).label}`}
                        tone={getPaymentStatusMeta(payment.status).tone}
                      />
                    </View>
                  ) : null}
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
  header: {
    gap: 2,
  },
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
