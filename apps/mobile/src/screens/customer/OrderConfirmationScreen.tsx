import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { StateView } from '@/components/ui/StateView';
import { useOrderDetail } from '@/hooks/useMarketplaceQueries';
import { FarmoraTheme } from '@/theme/farmora';
import { formatInr, getPaymentStatusMeta } from '@/utils/format';

export function OrderConfirmationScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const orderQuery = useOrderDetail(id ?? '');
  const { colors, spacing, typography } = FarmoraTheme;

  const order = orderQuery.data;
  const primaryPayment = order?.payments[order.payments.length - 1];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.lightBackground }}>
      <ScrollView
        contentContainerStyle={{
          padding: spacing.xl,
          gap: spacing.lg,
          flexGrow: 1,
          justifyContent: 'center',
        }}
      >
        {orderQuery.isLoading ? (
          <StateView mode="loading" title="Confirming Your Order..." />
        ) : orderQuery.isError || !order ? (
          <StateView
            mode="error"
            title="Could Not Load Order Confirmation"
            actionLabel="View Orders"
            onAction={() => router.replace('/(customer)/(tabs)/orders')}
          />
        ) : (
          <>
            <View style={styles.heroCenter}>
              <View
                style={[
                  styles.successCircle,
                  { backgroundColor: colors.sageGreen },
                ]}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={56}
                  color={colors.primaryGreen}
                />
              </View>

              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize['2xl'],
                  fontWeight: typography.fontWeight.bold,
                  textAlign: 'center',
                }}
              >
                {primaryPayment?.method === 'COD'
                  ? 'Cash on Delivery Confirmed!'
                  : primaryPayment?.status === 'PAID'
                    ? 'Payment Successful!'
                    : 'Harvest Order Placed!'}
              </Text>
              <Text
                style={{
                  color: colors.darkText,
                  fontSize: typography.fontSize.sm,
                  textAlign: 'center',
                }}
              >
                {primaryPayment?.method === 'COD'
                  ? `Order ${order.orderNumber} is placed with ${order.farmerOrders.length} ${order.farmerOrders.length === 1 ? 'farm' : 'farms'}. Please keep ${formatInr(order.totalInr)} ready at delivery.`
                  : primaryPayment?.status === 'PAID'
                    ? `UPI payment verified for Order ${order.orderNumber}. Sending to ${order.farmerOrders.length} ${order.farmerOrders.length === 1 ? 'farm' : 'farms'}.`
                    : `Order ${order.orderNumber} is awaiting UPI QR payment verification (${formatInr(order.totalInr)}).`}
              </Text>
            </View>

            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Text style={{ color: '#757575' }}>Order Number</Text>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {order.orderNumber}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={{ color: '#757575' }}>Total</Text>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {formatInr(order.totalInr)}
                </Text>
              </View>
              <View style={styles.rowBetween}>
                <Text style={{ color: '#757575' }}>Payment</Text>
                <FarmoraBadge
                  label={`${primaryPayment?.method ?? 'COD'} · ${
                    getPaymentStatusMeta(primaryPayment?.status ?? 'PENDING')
                      .label
                  }`}
                  tone={
                    getPaymentStatusMeta(primaryPayment?.status ?? 'PENDING')
                      .tone
                  }
                />
              </View>
              {primaryPayment?.gatewayTransactionId ||
              primaryPayment?.transactionRef ? (
                <View style={styles.rowBetween}>
                  <Text style={{ color: '#757575' }}>Transaction ID</Text>
                  <Text
                    style={{
                      color: colors.darkText,
                      fontWeight: typography.fontWeight.semibold,
                      fontSize: typography.fontSize.xs,
                    }}
                  >
                    {primaryPayment.gatewayTransactionId ??
                      primaryPayment.transactionRef}
                  </Text>
                </View>
              ) : null}
              {primaryPayment?.paidAt ? (
                <View style={styles.rowBetween}>
                  <Text style={{ color: '#757575' }}>Paid At</Text>
                  <Text
                    style={{
                      color: colors.darkText,
                      fontSize: typography.fontSize.xs,
                    }}
                  >
                    {new Date(primaryPayment.paidAt).toLocaleString('en-IN')}
                  </Text>
                </View>
              ) : null}
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.xs }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Delivering To ({order.shippingLabel})
              </Text>
              <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                {order.shippingStreet}, {order.shippingCity},{' '}
                {order.shippingState} - {order.shippingPostalCode}
              </Text>
            </FarmoraCard>

            <View style={{ gap: spacing.sm }}>
              {primaryPayment?.method === 'UPI' &&
              primaryPayment.status !== 'PAID' ? (
                <FarmoraButton
                  label="Complete UPI QR Payment"
                  onPress={() =>
                    router.replace({
                      pathname: '/(customer)/orders/pay/[id]',
                      params: { id: order.id },
                    })
                  }
                />
              ) : null}
              <FarmoraButton
                label="Track This Order"
                variant={
                  primaryPayment?.method === 'UPI' &&
                  primaryPayment.status !== 'PAID'
                    ? 'secondary'
                    : 'primary'
                }
                onPress={() =>
                  router.replace({
                    pathname: '/(customer)/orders/[id]',
                    params: { id: order.id },
                  })
                }
              />
              <FarmoraButton
                label="Continue Shopping"
                variant="secondary"
                onPress={() => router.replace('/(customer)/(tabs)')}
              />
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  heroCenter: {
    alignItems: 'center',
    gap: 10,
  },
  successCircle: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
