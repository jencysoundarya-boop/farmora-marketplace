import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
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
  useAddresses,
  useCart,
  useCreateOrder,
} from '@/hooks/useMarketplaceQueries';
import { ApiError } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import type { PaymentMethod } from '@/types/marketplace';
import { formatInr, formatUnit, getEffectiveUnitPrice } from '@/utils/format';

const COD_OPTION: {
  method: PaymentMethod;
  label: string;
  subtitle: string;
} = {
  method: 'COD',
  label: 'Cash on Delivery (COD)',
  subtitle: 'Pay cash upon doorstep delivery of your fresh farm harvest',
};

export function CheckoutScreen() {
  const router = useRouter();
  const cartQuery = useCart();
  const addressesQuery = useAddresses();
  const createOrder = useCreateOrder();

  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    null,
  );
  const paymentMethod: PaymentMethod = COD_OPTION.method;
  const [notes, setNotes] = useState('');

  useEffect(() => {
    const list = addressesQuery.data ?? [];
    if (!selectedAddressId && list.length > 0) {
      const preferred = list.find((a) => a.isDefault) ?? list[0];
      setSelectedAddressId(preferred.id);
    }
  }, [addressesQuery.data, selectedAddressId]);

  const { colors, spacing, typography } = FarmoraTheme;
  const items = cartQuery.data?.items ?? [];
  const summary = cartQuery.data?.summary;

  const [checkoutNonce] = useState(
    () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
  );

  const checkoutIdempotencyKey = useMemo(() => {
    const cartSig = items
      .map((i) => `${i.produceItemId}:${i.quantity}`)
      .sort()
      .join('|');
    return `chk-${checkoutNonce}-${selectedAddressId ?? 'none'}-${paymentMethod}-${cartSig}`.slice(
      0,
      120,
    );
  }, [checkoutNonce, items, paymentMethod, selectedAddressId]);

  const handlePlaceOrder = async () => {
    if (!selectedAddressId) {
      Alert.alert('Select Address', 'Please add or select a delivery address.');
      return;
    }
    if (items.length === 0) {
      Alert.alert('Empty Basket', 'Add produce items before placing an order.');
      return;
    }

    try {
      const order = await createOrder.mutateAsync({
        addressId: selectedAddressId,
        items: items.map((item) => ({
          produceItemId: item.produceItemId,
          quantity: Number(item.quantity),
        })),
        paymentMethod,
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        clearCart: true,
        idempotencyKey: checkoutIdempotencyKey,
      });

      router.replace({
        pathname: '/(customer)/orders/confirmation/[id]',
        params: { id: order.id },
      });
    } catch (err) {
      Alert.alert(
        'Checkout Failed',
        err instanceof ApiError ? err.message : 'Unable to place order.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title="Checkout & Summary"
        subtitle="Review address, farms & payment"
        showBack
      />

      {cartQuery.isLoading || addressesQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Preparing Checkout..." />
        </View>
      ) : items.length === 0 ? (
        <View style={{ padding: spacing.lg }}>
          <StateView
            mode="empty"
            title="No Items to Checkout"
            actionLabel="Browse Produce"
            onAction={() => router.replace('/(customer)/(tabs)')}
          />
        </View>
      ) : (
        <>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              padding: spacing.lg,
              paddingBottom: spacing['4xl'],
              gap: spacing.lg,
            }}
          >
            <View style={{ gap: spacing.sm }}>
              <View style={styles.sectionHeader}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.lg,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Delivery Address
                </Text>
                <Pressable onPress={() => router.push('/(customer)/addresses')}>
                  <Text
                    style={{
                      color: colors.primaryGreen,
                      fontSize: typography.fontSize.xs,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    Manage
                  </Text>
                </Pressable>
              </View>

              {(addressesQuery.data?.length ?? 0) === 0 ? (
                <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
                  <Text style={{ color: colors.darkText }}>
                    No delivery addresses saved yet.
                  </Text>
                  <FarmoraButton
                    label="Add Delivery Address"
                    variant="secondary"
                    onPress={() => router.push('/(customer)/addresses')}
                  />
                </FarmoraCard>
              ) : (
                <View style={{ gap: spacing.sm }}>
                  {addressesQuery.data?.map((addr) => {
                    const active = addr.id === selectedAddressId;
                    return (
                      <Pressable
                        key={addr.id}
                        onPress={() => setSelectedAddressId(addr.id)}
                      >
                        <FarmoraCard
                          variant={active ? 'cream' : 'default'}
                          style={{
                            borderColor: active
                              ? colors.primaryGreen
                              : colors.sageGreen,
                            borderWidth: active ? 2 : 1,
                            gap: 4,
                          }}
                        >
                          <View style={styles.rowBetween}>
                            <Text
                              style={{
                                color: colors.forestGreen,
                                fontWeight: typography.fontWeight.bold,
                              }}
                            >
                              {addr.label}
                            </Text>
                            {addr.isDefault ? (
                              <FarmoraBadge label="Default" tone="gold" />
                            ) : null}
                          </View>
                          <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                            {addr.street}, {addr.city}, {addr.state} -{' '}
                            {addr.postalCode}
                          </Text>
                        </FarmoraCard>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </View>

            <View style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Payment Method
              </Text>
              <View style={{ gap: spacing.sm }}>
                <FarmoraCard
                  variant="cream"
                  style={{
                    borderColor: colors.primaryGreen,
                    borderWidth: 2,
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                  }}
                >
                  <Ionicons
                    name="radio-button-on"
                    size={20}
                    color={colors.primaryGreen}
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontWeight: typography.fontWeight.bold,
                      }}
                    >
                      {COD_OPTION.label}
                    </Text>
                    <Text
                      style={{
                        color: '#5B6E61',
                        fontSize: typography.fontSize.xs,
                      }}
                    >
                      {COD_OPTION.subtitle}
                    </Text>
                  </View>
                  <FarmoraBadge label="Active" tone="forest" />
                </FarmoraCard>
              </View>
            </View>

            <FarmoraInput
              label="Delivery Instructions (Optional)"
              value={notes}
              onChangeText={setNotes}
              placeholder="Leave at gate or call on arrival"
            />

            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Order Items ({items.length})
              </Text>
              {items.map((item) => (
                <View key={item.id} style={styles.rowBetween}>
                  <Text
                    style={{
                      color: colors.darkText,
                      fontSize: typography.fontSize.sm,
                      flex: 1,
                    }}
                  >
                    {item.produceItem.name} ({Number(item.quantity)}{' '}
                    {formatUnit(item.produceItem.unit)})
                  </Text>
                  <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                    {formatInr(
                      getEffectiveUnitPrice(
                        item.produceItem.priceInr,
                        item.produceItem.discountPercent,
                      ) * Number(item.quantity),
                    )}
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
                <Text style={{ color: colors.darkText }}>Delivery Fee</Text>
                <Text style={{ color: colors.darkText, fontWeight: '600' }}>
                  {formatInr(summary?.deliveryFeeInr ?? 35)}
                </Text>
              </View>

              <View style={styles.rowBetween}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.base,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Total Payable
                </Text>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.lg,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {formatInr(summary?.totalInr ?? 0)}
                </Text>
              </View>
            </FarmoraCard>
          </ScrollView>

          <View
            style={[
              styles.bottomBar,
              {
                backgroundColor: colors.white,
                borderTopColor: colors.sageGreen,
                padding: spacing.lg,
              },
            ]}
          >
            <FarmoraButton
              label={
                paymentMethod === 'COD'
                  ? `Confirm COD Order · ${formatInr(summary?.totalInr ?? 0)}`
                  : `Continue to Pay · ${formatInr(summary?.totalInr ?? 0)}`
              }
              onPress={() => void handlePlaceOrder()}
              loading={createOrder.isPending}
              disabled={!selectedAddressId}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  bottomBar: {
    borderTopWidth: 1,
  },
});
