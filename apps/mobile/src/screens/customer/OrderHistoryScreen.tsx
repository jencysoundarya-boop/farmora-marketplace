import { OrderStatus } from '@farmora/types';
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
import { useOrders } from '@/hooks/useMarketplaceQueries';
import { FarmoraTheme } from '@/theme/farmora';
import {
  formatDateShort,
  formatInr,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from '@/utils/format';

const STATUS_FILTERS: Array<{ label: string; value?: OrderStatus }> = [
  { label: 'All' },
  { label: 'Pending', value: OrderStatus.PENDING },
  { label: 'Confirmed', value: OrderStatus.CONFIRMED },
  { label: 'Out for Delivery', value: OrderStatus.OUT_FOR_DELIVERY },
  { label: 'Delivered', value: OrderStatus.DELIVERED },
  { label: 'Cancelled', value: OrderStatus.CANCELLED },
];

export function OrderHistoryScreen() {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState<OrderStatus | undefined>();
  const ordersQuery = useOrders(statusFilter);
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
            backgroundColor: colors.forestGreen,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.md,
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
          Your Orders
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Track farm preparation and home deliveries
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
          gap: spacing.lg,
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: spacing.sm }}
        >
          {STATUS_FILTERS.map((filter) => {
            const active = statusFilter === filter.value;
            return (
              <Pressable
                key={filter.label}
                onPress={() => setStatusFilter(filter.value)}
                style={[
                  styles.filterChip,
                  {
                    backgroundColor: active ? colors.forestGreen : colors.white,
                    borderColor: active
                      ? colors.forestGreen
                      : colors.sageGreen,
                    borderRadius: radii.pill,
                    paddingHorizontal: spacing.md,
                    paddingVertical: spacing.sm,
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
          <StateView mode="loading" title="Loading Your Orders..." />
        ) : ordersQuery.isError ? (
          <StateView
            mode="error"
            title="Could Not Load Orders"
            actionLabel="Retry"
            onAction={() => void ordersQuery.refetch()}
          />
        ) : !ordersQuery.data || ordersQuery.data.length === 0 ? (
          <StateView
            mode="empty"
            title="No Orders Found"
            message="When you order fresh produce, your orders and tracking details appear here."
            actionLabel="Explore Harvest"
            onAction={() => router.push('/(customer)/(tabs)')}
          />
        ) : (
          <View style={{ gap: spacing.md }}>
            {ordersQuery.data.map((order) => {
              const statusMeta = getOrderStatusMeta(order.status);
              const latestPayment = order.payments[order.payments.length - 1];
              return (
                <Pressable
                  key={order.id}
                  onPress={() =>
                    router.push({
                      pathname: '/(customer)/orders/[id]',
                      params: { id: order.id },
                    })
                  }
                >
                  <FarmoraCard style={{ gap: spacing.sm }}>
                    <View style={styles.rowBetween}>
                      <Text
                        style={{
                          color: colors.forestGreen,
                          fontSize: typography.fontSize.base,
                          fontWeight: typography.fontWeight.bold,
                        }}
                      >
                        {order.orderNumber}
                      </Text>
                      <FarmoraBadge
                        label={statusMeta.label}
                        tone={statusMeta.tone}
                      />
                    </View>

                    <Text
                      style={{
                        color: '#5B6E61',
                        fontSize: typography.fontSize.xs,
                      }}
                    >
                      Placed {formatDateShort(order.createdAt)} ·{' '}
                      {order.farmerOrders.length}{' '}
                      {order.farmerOrders.length === 1 ? 'farm' : 'farms'} ·{' '}
                      {order.items.length}{' '}
                      {order.items.length === 1 ? 'item' : 'items'}
                      {latestPayment
                        ? ` · ${latestPayment.method} (${getPaymentStatusMeta(latestPayment.status).label})`
                        : ''}
                    </Text>

                    <View style={styles.rowBetween}>
                      <Text
                        style={{
                          color: colors.darkText,
                          fontSize: typography.fontSize.sm,
                        }}
                      >
                        {order.shippingLabel}: {order.shippingCity}
                      </Text>
                      <Text
                        style={{
                          color: colors.forestGreen,
                          fontSize: typography.fontSize.base,
                          fontWeight: typography.fontWeight.bold,
                        }}
                      >
                        {formatInr(order.totalInr)}
                      </Text>
                    </View>
                  </FarmoraCard>
                </Pressable>
              );
            })}
          </View>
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
