import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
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
import { useCart, useCartMutations } from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import type { CartItem } from '@/types/marketplace';
import { formatInr, formatUnit, getEffectiveUnitPrice } from '@/utils/format';

export function CartScreen() {
  const router = useRouter();
  const cartQuery = useCart();
  const { updateQuantity, removeItem } = useCartMutations();
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const groupedByFarmer = useMemo(() => {
    const groups = new Map<
      string,
      { farmName: string; locationName: string; items: CartItem[] }
    >();
    for (const item of cartQuery.data?.items ?? []) {
      const farmer = item.produceItem.farmer;
      const existing = groups.get(farmer.id) ?? {
        farmName: farmer.farmName,
        locationName: farmer.locationName,
        items: [],
      };
      existing.items.push(item);
      groups.set(farmer.id, existing);
    }
    return Array.from(groups.entries());
  }, [cartQuery.data?.items]);

  const handleAdjust = async (
    produceItemId: string,
    nextQty: number,
  ) => {
    try {
      await updateQuantity.mutateAsync({ produceItemId, quantity: nextQty });
    } catch (err) {
      Alert.alert(
        'Cart Error',
        err instanceof ApiError ? err.message : 'Unable to update quantity.',
      );
    }
  };

  const handleRemove = async (produceItemId: string) => {
    try {
      await removeItem.mutateAsync(produceItemId);
    } catch (err) {
      Alert.alert(
        'Cart Error',
        err instanceof ApiError ? err.message : 'Unable to remove item.',
      );
    }
  };

  const items = cartQuery.data?.items ?? [];
  const summary = cartQuery.data?.summary;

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
          Your Basket
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          {groupedByFarmer.length} {groupedByFarmer.length === 1 ? 'farm' : 'farms'} ·{' '}
          {items.length} {items.length === 1 ? 'item' : 'items'}
        </Text>
      </View>

      {cartQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Loading Your Basket..." />
        </View>
      ) : cartQuery.isError ? (
        <View style={{ padding: spacing.lg }}>
          <StateView
            mode="error"
            title="Could Not Load Basket"
            actionLabel="Retry"
            onAction={() => void cartQuery.refetch()}
          />
        </View>
      ) : items.length === 0 ? (
        <View style={{ padding: spacing.lg }}>
          <StateView
            mode="empty"
            title="Your Basket is Empty"
            message="Explore fresh vegetables, fruits, leafy greens, and farm dairy."
            actionLabel="Browse Produce"
            onAction={() => router.push('/(customer)/(tabs)')}
          />
        </View>
      ) : (
        <>
          <ScrollView
            refreshControl={
              <RefreshControl
                refreshing={cartQuery.isRefetching}
                onRefresh={() => void cartQuery.refetch()}
              />
            }
            contentContainerStyle={{
              padding: spacing.lg,
              paddingBottom: spacing['4xl'],
              gap: spacing.lg,
            }}
          >
            {groupedByFarmer.map(([farmerId, group]) => (
              <FarmoraCard key={farmerId} style={{ gap: spacing.md }}>
                <View style={styles.farmHeader}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontSize: typography.fontSize.base,
                        fontWeight: typography.fontWeight.bold,
                      }}
                    >
                      {group.farmName}
                    </Text>
                    <Text
                      style={{
                        color: colors.primaryGreen,
                        fontSize: typography.fontSize.xs,
                      }}
                    >
                      {group.locationName}
                    </Text>
                  </View>
                  <FarmoraBadge label={`${group.items.length} items`} tone="sage" />
                </View>

                {group.items.map((item) => {
                  const qty = Number(item.quantity);
                  const lineTotal =
                    getEffectiveUnitPrice(
                      item.produceItem.priceInr,
                      item.produceItem.discountPercent,
                    ) * qty;
                  return (
                    <View
                      key={item.id}
                      style={[
                        styles.itemRow,
                        { borderTopColor: colors.sageGreen, paddingTop: spacing.md },
                      ]}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <Text
                          style={{
                            color: colors.darkText,
                            fontSize: typography.fontSize.base,
                            fontWeight: typography.fontWeight.semibold,
                          }}
                        >
                          {item.produceItem.name}
                        </Text>
                        <Text
                          style={{
                            color: '#5B6E61',
                            fontSize: typography.fontSize.xs,
                          }}
                        >
                          {formatInr(item.produceItem.priceInr)} /{' '}
                          {formatUnit(item.produceItem.unit)}
                        </Text>
                        <Text
                          style={{
                            color: colors.forestGreen,
                            fontSize: typography.fontSize.sm,
                            fontWeight: typography.fontWeight.bold,
                            marginTop: 2,
                          }}
                        >
                          {formatInr(lineTotal)}
                        </Text>
                      </View>

                      <View style={styles.actionsCol}>
                        <View
                          style={[
                            styles.stepper,
                            {
                              borderColor: colors.sageGreen,
                              borderRadius: radii.md,
                              backgroundColor: colors.cream,
                            },
                          ]}
                        >
                          <Pressable
                            onPress={() =>
                              void handleAdjust(item.produceItemId, qty - 1)
                            }
                            style={styles.stepBtn}
                          >
                            <Ionicons
                              name="remove"
                              size={16}
                              color={colors.forestGreen}
                            />
                          </Pressable>
                          <Text
                            style={{
                              color: colors.forestGreen,
                              fontWeight: typography.fontWeight.bold,
                              minWidth: 24,
                              textAlign: 'center',
                            }}
                          >
                            {qty}
                          </Text>
                          <Pressable
                            onPress={() =>
                              void handleAdjust(item.produceItemId, qty + 1)
                            }
                            style={styles.stepBtn}
                          >
                            <Ionicons
                              name="add"
                              size={16}
                              color={colors.forestGreen}
                            />
                          </Pressable>
                        </View>

                        <Pressable
                          onPress={() => void handleRemove(item.produceItemId)}
                        >
                          <Text
                            style={{
                              color: colors.danger,
                              fontSize: typography.fontSize.xs,
                              fontWeight: typography.fontWeight.semibold,
                            }}
                          >
                            Remove
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </FarmoraCard>
            ))}

            {summary ? (
              <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
                <View style={styles.summaryRow}>
                  <Text style={{ color: colors.darkText }}>Subtotal</Text>
                  <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                    {formatInr(summary.subtotalInr)}
                  </Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={{ color: colors.darkText }}>Delivery Fee</Text>
                  <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                    {formatInr(summary.deliveryFeeInr)}
                  </Text>
                </View>
                <View
                  style={[
                    styles.summaryRow,
                    {
                      borderTopWidth: 1,
                      borderTopColor: colors.sageGreen,
                      paddingTop: spacing.sm,
                    },
                  ]}
                >
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.base,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    Total
                  </Text>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.lg,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {formatInr(summary.totalInr)}
                  </Text>
                </View>
              </FarmoraCard>
            ) : null}
          </ScrollView>

          <View
            style={[
              styles.checkoutBar,
              {
                backgroundColor: colors.white,
                borderTopColor: colors.sageGreen,
                padding: spacing.lg,
              },
            ]}
          >
            <FarmoraButton
              label={`Proceed to Checkout · ${formatInr(summary?.totalInr ?? 0)}`}
              onPress={() => router.push('/(customer)/checkout')}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  header: {
    gap: 2,
  },
  farmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderTopWidth: 1,
    gap: 12,
  },
  actionsCol: {
    alignItems: 'flex-end',
    gap: 6,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  stepBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  checkoutBar: {
    borderTopWidth: 1,
  },
});
