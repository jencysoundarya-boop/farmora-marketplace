import { Ionicons } from '@expo/vector-icons';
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
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import { useOrders } from '@/hooks/useMarketplaceQueries';
import { FarmoraTheme } from '@/theme/farmora';
import {
  formatDateShort,
  formatInr,
  getOrderStatusMeta,
  getPaymentStatusMeta,
} from '@/utils/format';

const TEXT_PRIMARY = '#212121';
const TEXT_SECONDARY = '#757575';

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
  const { colors } = FarmoraTheme;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        tone="light"
        title="My Orders"
        subtitle="Track farm preparation and home deliveries"
      />

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={ordersQuery.isRefetching}
            onRefresh={() => void ordersQuery.refetch()}
            tintColor={colors.forestGreen}
          />
        }
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Status Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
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
                    borderColor: active ? colors.forestGreen : '#E5E5E5',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.filterText,
                    { color: active ? colors.white : TEXT_PRIMARY },
                  ]}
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
            message="When you order fresh produce, your orders and live tracking appear here."
            actionLabel="Browse Fresh Produce"
            onAction={() => router.push('/(customer)/(tabs)')}
          />
        ) : (
          <View style={{ gap: 12 }}>
            {ordersQuery.data.map((order) => {
              const statusMeta = getOrderStatusMeta(order.status);
              const latestPayment = order.payments[order.payments.length - 1];
              const payMeta = latestPayment
                ? getPaymentStatusMeta(latestPayment.status)
                : null;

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
                  <FarmoraCard style={styles.orderCard}>
                    <View style={styles.rowBetween}>
                      <View style={{ gap: 2 }}>
                        <Text style={styles.orderNumber}>
                          {order.orderNumber}
                        </Text>
                        <Text style={styles.orderDate}>
                          {formatDateShort(order.createdAt)}
                        </Text>
                      </View>
                      <FarmoraBadge
                        label={statusMeta.label}
                        tone={statusMeta.tone}
                      />
                    </View>

                    <View style={styles.metaStrip}>
                      <View style={styles.metaItem}>
                        <Ionicons
                          name="storefront-outline"
                          size={14}
                          color={TEXT_SECONDARY}
                        />
                        <Text style={styles.metaText}>
                          {order.farmerOrders.length}{' '}
                          {order.farmerOrders.length === 1 ? 'farm' : 'farms'}
                        </Text>
                      </View>
                      <View style={styles.metaItem}>
                        <Ionicons
                          name="basket-outline"
                          size={14}
                          color={TEXT_SECONDARY}
                        />
                        <Text style={styles.metaText}>
                          {order.items.length}{' '}
                          {order.items.length === 1 ? 'item' : 'items'}
                        </Text>
                      </View>
                      {latestPayment && payMeta ? (
                        <View style={styles.metaItem}>
                          <Ionicons
                            name="cash-outline"
                            size={14}
                            color={colors.forestGreen}
                          />
                          <Text style={[styles.metaText, { color: colors.forestGreen, fontWeight: '600' }]}>
                            {latestPayment.method} · {payMeta.label}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <View style={styles.divider} />

                    <View style={styles.rowBetween}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.addressLabel} numberOfLines={1}>
                          {order.shippingLabel}: {order.shippingCity}
                        </Text>
                        <Text style={styles.totalAmount}>
                          {formatInr(order.totalInr)}
                        </Text>
                      </View>

                      <View
                        style={[
                          styles.trackBtn,
                          order.status === OrderStatus.OUT_FOR_DELIVERY
                            ? {
                                backgroundColor: '#F8CB46',
                                paddingHorizontal: 12,
                                paddingVertical: 7,
                                borderRadius: 999,
                              }
                            : order.status !== OrderStatus.DELIVERED &&
                                order.status !== OrderStatus.CANCELLED
                              ? {
                                  backgroundColor: '#0C831F',
                                  paddingHorizontal: 12,
                                  paddingVertical: 7,
                                  borderRadius: 999,
                                }
                              : {
                                  backgroundColor: '#E8F5E9',
                                  paddingHorizontal: 12,
                                  paddingVertical: 7,
                                  borderRadius: 999,
                                },
                        ]}
                      >
                        <Text
                          style={[
                            styles.trackText,
                            {
                              color:
                                order.status === OrderStatus.OUT_FOR_DELIVERY
                                  ? '#212121'
                                  : order.status !== OrderStatus.DELIVERED &&
                                      order.status !== OrderStatus.CANCELLED
                                    ? '#FFFFFF'
                                    : '#0C831F',
                            },
                          ]}
                        >
                          {order.status === OrderStatus.DELIVERED ||
                          order.status === OrderStatus.CANCELLED
                            ? 'View Details'
                            : 'Track Live'}
                        </Text>
                        <Ionicons
                          name="arrow-forward"
                          size={13}
                          color={
                            order.status === OrderStatus.OUT_FOR_DELIVERY
                              ? '#212121'
                              : order.status !== OrderStatus.DELIVERED &&
                                  order.status !== OrderStatus.CANCELLED
                                ? '#FFFFFF'
                                : '#0C831F'
                          }
                        />
                      </View>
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
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 14,
  },
  filterChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  filterText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  orderCard: {
    padding: 14,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  orderNumber: {
    color: TEXT_PRIMARY,
    fontSize: 14.5,
    fontWeight: '700',
  },
  orderDate: {
    color: TEXT_SECONDARY,
    fontSize: 11.5,
  },
  metaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    backgroundColor: '#F5F5F5',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaText: {
    color: TEXT_SECONDARY,
    fontSize: 11.5,
  },
  divider: {
    height: 1,
    backgroundColor: '#EDF2EA',
  },
  addressLabel: {
    color: TEXT_SECONDARY,
    fontSize: 11.5,
  },
  totalAmount: {
    color: TEXT_PRIMARY,
    fontSize: 16,
    fontWeight: '700',
    marginTop: 1,
  },
  trackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  trackText: {
    color: '#0C831F',
    fontSize: 12,
    fontWeight: '600',
  },
});
