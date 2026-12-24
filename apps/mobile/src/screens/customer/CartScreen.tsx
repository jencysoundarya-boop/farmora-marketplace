import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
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
import { CouponApplyCard } from '@/components/marketplace/CouponApplyCard';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import { useCart, useCartMutations } from '@/hooks/useMarketplaceQueries';
import { ApiError, resolveMediaUrl } from '@/services/api-client';
import { useCouponStore } from '@/store/useCouponStore';
import { CATEGORY_VISUALS, FarmoraTheme } from '@/theme/farmora';
import type { CartItem } from '@/types/marketplace';
import { CATEGORY_IMAGES, FARMORA_BADGE_IMAGES } from '@/utils/brand-assets';
import { formatInr, formatUnit, getEffectiveUnitPrice } from '@/utils/format';

const TEXT_PRIMARY = '#212121';
const TEXT_SECONDARY = '#757575';

function CartItemThumbnail({ item }: { item: CartItem }) {
  const [failed, setFailed] = useState(false);
  const uri = resolveMediaUrl(item.produceItem.imageUrl);
  const fallback =
    item.produceItem.category === 'GRAINS_PULSES'
      ? FARMORA_BADGE_IMAGES.pulsesClean
      : CATEGORY_IMAGES[item.produceItem.category];
  const visual = CATEGORY_VISUALS[item.produceItem.category];

  return (
    <View style={styles.thumbBox}>
      {uri && !failed ? (
        <Image
          source={{ uri }}
          style={styles.thumbImage}
          contentFit="cover"
          onError={() => setFailed(true)}
        />
      ) : fallback ? (
        <Image source={fallback} style={styles.thumbImage} contentFit="cover" />
      ) : (
        <Ionicons
          name={(visual?.icon as keyof typeof Ionicons.glyphMap) ?? 'leaf-outline'}
          size={24}
          color={FarmoraTheme.colors.forestGreen}
        />
      )}
    </View>
  );
}

export function CartScreen() {
  const router = useRouter();
  const cartQuery = useCart();
  const { updateQuantity, removeItem, clearCart } = useCartMutations();
  const { appliedCoupon } = useCouponStore();
  const { colors, spacing } = FarmoraTheme;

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

  const handleAdjust = async (produceItemId: string, nextQty: number) => {
    try {
      await updateQuantity.mutateAsync({ produceItemId, quantity: nextQty });
    } catch (err) {
      Alert.alert(
        'Cart Error',
        err instanceof ApiError ? err.message : 'Unable to update quantity.',
      );
    }
  };

  const confirmRemove = (produceItemId: string, name: string) => {
    Alert.alert('Remove Item', `Remove ${name} from your cart?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          void removeItem.mutateAsync(produceItemId).catch((err) => {
            Alert.alert(
              'Cart Error',
              err instanceof ApiError ? err.message : 'Unable to remove item.',
            );
          });
        },
      },
    ]);
  };

  const confirmClear = () => {
    Alert.alert('Clear Cart', 'Remove all items from your basket?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Clear All',
        style: 'destructive',
        onPress: () => {
          void clearCart.mutateAsync().catch((err) => {
            Alert.alert(
              'Cart Error',
              err instanceof ApiError ? err.message : 'Unable to clear cart.',
            );
          });
        },
      },
    ]);
  };

  const items = cartQuery.data?.items ?? [];
  const summary = cartQuery.data?.summary;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        tone="light"
        title="My Cart"
        subtitle={
          items.length > 0
            ? `${groupedByFarmer.length} ${groupedByFarmer.length === 1 ? 'farm' : 'farms'} · ${items.length} ${items.length === 1 ? 'item' : 'items'}`
            : 'Farm-fresh basket'
        }
        rightAction={
          items.length > 0 ? (
            <Pressable onPress={confirmClear} hitSlop={8}>
              <Text style={styles.clearText}>Clear</Text>
            </Pressable>
          ) : undefined
        }
      />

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
        <View style={styles.emptyWrap}>
          <StateView
            mode="empty"
            title="Your Cart is Empty"
            message="Explore fresh vegetables, fruits, leafy greens, and farm dairy."
            actionLabel="Start Shopping"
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
                tintColor={colors.forestGreen}
              />
            }
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Blinkit-style Express Delivery Banner */}
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                backgroundColor: '#F8CB46',
                borderRadius: 14,
                paddingHorizontal: 14,
                paddingVertical: 11,
              }}
            >
              <Ionicons name="flash" size={18} color="#212121" />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    color: '#212121',
                    fontSize: 13.5,
                    fontWeight: '800',
                  }}
                >
                  Delivery in 15–20 minutes
                </Text>
                <Text
                  style={{
                    color: '#3D3D3D',
                    fontSize: 11.5,
                    fontWeight: '500',
                  }}
                >
                  Sourced fresh across {groupedByFarmer.length}{' '}
                  {groupedByFarmer.length === 1 ? 'farm' : 'farms'}
                </Text>
              </View>
            </View>

            {groupedByFarmer.map(([farmerId, group]) => (
              <FarmoraCard key={farmerId} style={styles.farmCard}>
                <View style={styles.farmHeader}>
                  <View style={styles.farmIcon}>
                    <Ionicons
                      name="storefront-outline"
                      size={16}
                      color={colors.forestGreen}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.farmName} numberOfLines={1}>
                      {group.farmName}
                    </Text>
                    <Text style={styles.farmLocation} numberOfLines={1}>
                      {group.locationName}
                    </Text>
                  </View>
                  <FarmoraBadge
                    label={`${group.items.length} item${group.items.length === 1 ? '' : 's'}`}
                    tone="sage"
                  />
                </View>

                {group.items.map((item) => {
                  const qty = Number(item.quantity);
                  const unitPrice = getEffectiveUnitPrice(
                    item.produceItem.priceInr,
                    item.produceItem.discountPercent,
                  );
                  const lineTotal = unitPrice * qty;
                  const hasDiscount =
                    Number(item.produceItem.discountPercent ?? 0) > 0;

                  return (
                    <View key={item.id} style={styles.itemRow}>
                      <Pressable
                        onPress={() =>
                          router.push({
                            pathname: '/(customer)/products/[id]',
                            params: { id: item.produceItemId },
                          })
                        }
                      >
                        <CartItemThumbnail item={item} />
                      </Pressable>

                      <View style={styles.itemInfo}>
                        <Text style={styles.itemName} numberOfLines={2}>
                          {item.produceItem.name}
                        </Text>
                        <Text style={styles.itemMeta}>
                          {formatInr(unitPrice)} /{' '}
                          {formatUnit(item.produceItem.unit)}
                          {hasDiscount
                            ? `  (was ${formatInr(item.produceItem.priceInr)})`
                            : ''}
                        </Text>

                        <View style={styles.itemBottomRow}>
                          <Text style={styles.itemTotal}>
                            {formatInr(lineTotal)}
                          </Text>

                          <View style={styles.controlsRow}>
                            <View style={styles.stepper}>
                              <Pressable
                                onPress={() =>
                                  qty <= 1
                                    ? confirmRemove(
                                        item.produceItemId,
                                        item.produceItem.name,
                                      )
                                    : void handleAdjust(
                                        item.produceItemId,
                                        qty - 1,
                                      )
                                }
                                style={styles.stepBtn}
                                hitSlop={6}
                              >
                                <Ionicons
                                  name={qty <= 1 ? 'trash-outline' : 'remove'}
                                  size={15}
                                  color={
                                    qty <= 1
                                      ? colors.danger
                                      : colors.forestGreen
                                  }
                                />
                              </Pressable>
                              <Text style={styles.qtyText}>{qty}</Text>
                              <Pressable
                                onPress={() =>
                                  void handleAdjust(item.produceItemId, qty + 1)
                                }
                                style={styles.stepBtn}
                                hitSlop={6}
                              >
                                <Ionicons
                                  name="add"
                                  size={15}
                                  color={colors.forestGreen}
                                />
                              </Pressable>
                            </View>
                          </View>
                        </View>
                      </View>
                    </View>
                  );
                })}
              </FarmoraCard>
            ))}

            {/* Apply Coupon Card */}
            <CouponApplyCard
              cartSignature={items
                .map((i) => `${i.produceItemId}:${i.quantity}`)
                .sort()
                .join('|')}
            />

            {/* Price Breakdown Card */}
            {summary ? (
              <FarmoraCard style={styles.summaryCard}>
                <Text style={styles.summaryHeading}>Bill Summary</Text>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>Product Subtotal</Text>
                  <Text style={styles.summaryValue}>
                    {formatInr(summary.productSubtotalInr ?? summary.subtotalInr)}
                  </Text>
                </View>
                {Number(summary.productDiscountInr ?? 0) > 0 ? (
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: '#0C831F' }]}>
                      Product Discount
                    </Text>
                    <Text style={[styles.summaryValue, { color: '#0C831F' }]}>
                      -{formatInr(summary.productDiscountInr!)}
                    </Text>
                  </View>
                ) : null}
                {appliedCoupon?.eligible &&
                Number(appliedCoupon.couponDiscountInr) > 0 ? (
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color: '#0C831F' }]}>
                      Coupon ({appliedCoupon.code})
                    </Text>
                    <Text style={[styles.summaryValue, { color: '#0C831F' }]}>
                      -{formatInr(appliedCoupon.couponDiscountInr)}
                    </Text>
                  </View>
                ) : null}
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>
                    Delivery Fee ({groupedByFarmer.length}{' '}
                    {groupedByFarmer.length === 1 ? 'farm' : 'farms'})
                  </Text>
                  <Text
                    style={[
                      styles.summaryValue,
                      appliedCoupon?.eligible &&
                      Number(appliedCoupon.deliveryFeeInr) === 0
                        ? { color: '#0C831F' }
                        : undefined,
                    ]}
                  >
                    {appliedCoupon?.eligible &&
                    Number(appliedCoupon.deliveryFeeInr) === 0
                      ? 'FREE'
                      : formatInr(
                          appliedCoupon?.eligible
                            ? appliedCoupon.deliveryFeeInr
                            : summary.deliveryFeeInr,
                        )}
                  </Text>
                </View>
                <View style={styles.summaryDivider} />
                <View style={styles.summaryRow}>
                  <Text style={styles.totalLabel}>Total Payable</Text>
                  <Text style={styles.totalValue}>
                    {formatInr(
                      appliedCoupon?.eligible
                        ? appliedCoupon.finalTotalInr
                        : summary.totalInr,
                    )}
                  </Text>
                </View>
                <View style={styles.codNote}>
                  <Ionicons
                    name="shield-checkmark-outline"
                    size={15}
                    color={colors.forestGreen}
                  />
                  <Text style={styles.codNoteText}>
                    COD &amp; Dynamic UPI QR available at checkout
                  </Text>
                </View>
              </FarmoraCard>
            ) : null}
          </ScrollView>

          <View style={styles.checkoutBar}>
            <View style={{ flex: 1 }}>
              <Text style={styles.checkoutCaption}>Total (COD)</Text>
              <Text style={styles.checkoutTotal}>
                {formatInr(summary?.totalInr ?? 0)}
              </Text>
            </View>
            <View style={{ flex: 1.5 }}>
              <FarmoraButton
                label="Checkout"
                onPress={() => router.push('/(customer)/checkout')}
              />
            </View>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  emptyWrap: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  clearText: {
    color: '#D93025',
    fontSize: 13,
    fontWeight: '600',
  },
  farmCard: {
    padding: 14,
    gap: 12,
  },
  farmHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  farmIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: '#F5F5F5',
    alignItems: 'center',
    justifyContent: 'center',
  },
  farmName: {
    color: TEXT_PRIMARY,
    fontSize: 14,
    fontWeight: '700',
  },
  farmLocation: {
    color: TEXT_SECONDARY,
    fontSize: 11.5,
  },
  itemRow: {
    flexDirection: 'row',
    gap: 12,
    borderTopWidth: 1,
    borderTopColor: '#EDF2EA',
    paddingTop: 12,
  },
  thumbBox: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#F5F5F5',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumbImage: {
    width: '100%',
    height: '100%',
  },
  itemInfo: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 4,
  },
  itemName: {
    color: TEXT_PRIMARY,
    fontSize: 13.5,
    fontWeight: '600',
    lineHeight: 18,
  },
  itemMeta: {
    color: TEXT_SECONDARY,
    fontSize: 11.5,
  },
  itemBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  itemTotal: {
    color: TEXT_PRIMARY,
    fontSize: 14.5,
    fontWeight: '700',
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    height: 32,
  },
  stepBtn: {
    width: 30,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  qtyText: {
    color: TEXT_PRIMARY,
    fontSize: 13,
    fontWeight: '700',
    minWidth: 22,
    textAlign: 'center',
  },
  summaryCard: {
    padding: 16,
    gap: 10,
  },
  summaryHeading: {
    color: TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 2,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  summaryLabel: {
    color: TEXT_SECONDARY,
    fontSize: 13.5,
  },
  summaryValue: {
    color: TEXT_PRIMARY,
    fontSize: 13.5,
    fontWeight: '600',
  },
  summaryDivider: {
    height: 1,
    backgroundColor: '#E5E5E5',
    marginVertical: 4,
  },
  totalLabel: {
    color: TEXT_PRIMARY,
    fontSize: 15,
    fontWeight: '700',
  },
  totalValue: {
    color: '#0C831F',
    fontSize: 17,
    fontWeight: '700',
  },
  codNote: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#F5F5F5',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
  },
  codNoteText: {
    color: '#0C831F',
    fontSize: 12,
    fontWeight: '600',
  },
  checkoutBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#E5E5E5',
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  checkoutCaption: {
    color: TEXT_SECONDARY,
    fontSize: 11,
    fontWeight: '500',
  },
  checkoutTotal: {
    color: TEXT_PRIMARY,
    fontSize: 18,
    fontWeight: '700',
  },
});
