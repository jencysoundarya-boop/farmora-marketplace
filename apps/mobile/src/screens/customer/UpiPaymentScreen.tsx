import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import { ApiError } from '@/services/api-client';
import {
  paymentsService,
  type UpiPaymentSession,
} from '@/services/payments.service';
import { FarmoraTheme } from '@/theme/farmora';
import { formatInr } from '@/utils/format';

function formatCountdown(remainingMs: number): string {
  if (remainingMs <= 0) return '00:00';
  const totalSec = Math.floor(remainingMs / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

const UPI_APPS = [
  { id: 'gpay', label: 'Google Pay', scheme: 'tez://upi/pay?' },
  { id: 'phonepe', label: 'PhonePe', scheme: 'phonepe://pay?' },
  { id: 'paytm', label: 'Paytm', scheme: 'paytmmp://pay?' },
  { id: 'upi', label: 'Any UPI App', scheme: 'upi://pay?' },
] as const;

export function UpiPaymentScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { id: orderId } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing, typography, radii } = FarmoraTheme;

  const [session, setSession] = useState<UpiPaymentSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowTs, setNowTs] = useState(() => Date.now());

  const initiateOrLoad = useCallback(async () => {
    if (!orderId) return;
    setLoading(true);
    setError(null);
    try {
      const next = await paymentsService.initiateUpiPayment(orderId);
      setSession(next);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to generate UPI QR payment request.',
      );
    } finally {
      setLoading(false);
    }
  }, [orderId]);

  useEffect(() => {
    void initiateOrLoad();
  }, [initiateOrLoad]);

  const payment = session?.payment;
  const paymentStatus = payment?.status;
  const expiresMs = payment?.expiresAt ? new Date(payment.expiresAt).getTime() : 0;
  const remainingMs = Math.max(0, expiresMs - nowTs);

  // Live 1-second countdown timer while payment is PENDING
  useEffect(() => {
    if (paymentStatus !== 'PENDING' || !expiresMs) return;
    const timer = setInterval(() => setNowTs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [paymentStatus, expiresMs]);

  const refreshStatus = useCallback(
    async (silent = false) => {
      if (!payment?.id) return;
      if (!silent) setChecking(true);
      try {
        const updated = await paymentsService.getUpiPaymentStatus(payment.id);
        setSession(updated);
        if (updated.payment.status === 'PAID') {
          await queryClient.invalidateQueries({ queryKey: ['orders'] });
        }
      } catch {
        // Keep current QR visible on transient network hiccups
      } finally {
        if (!silent) setChecking(false);
      }
    },
    [payment?.id, queryClient],
  );

  // Poll backend payment verification status every 4s while PENDING
  useEffect(() => {
    if (!payment?.id || paymentStatus !== 'PENDING') return;
    const poll = setInterval(() => {
      void refreshStatus(true);
    }, 4000);
    return () => clearInterval(poll);
  }, [payment?.id, paymentStatus, refreshStatus]);

  const handleOpenUpiApp = async (schemePrefix: string) => {
    if (!payment?.upiUri) return;
    const queryString = payment.upiUri.replace(/^upi:\/\/pay\?/, '');
    const appUri = `${schemePrefix}${queryString}`;
    try {
      const canOpen = await Linking.canOpenURL(appUri);
      if (canOpen) {
        await Linking.openURL(appUri);
        return;
      }
      // Fallback to generic upi:// intent
      const canOpenGeneric = await Linking.canOpenURL(payment.upiUri);
      if (canOpenGeneric) {
        await Linking.openURL(payment.upiUri);
        return;
      }
      Alert.alert(
        'UPI App Not Found',
        'Scan the QR code from another phone using Google Pay, PhonePe, Paytm, or any UPI app.',
      );
    } catch {
      Alert.alert(
        'Unable to Open UPI App',
        'Please scan this dynamic QR code using a UPI-enabled mobile device.',
      );
    }
  };

  // Payment Confirmation (only shown when backend status === PAID)
  if (session && payment?.status === 'PAID') {
    return (
      <SafeAreaView
        edges={['top', 'bottom']}
        style={{ flex: 1, backgroundColor: colors.lightBackground }}
      >
        <ScreenHeader title="Payment Successful" subtitle={session.orderNumber} />
        <ScrollView
          contentContainerStyle={{
            padding: spacing.xl,
            gap: spacing.lg,
            flexGrow: 1,
            justifyContent: 'center',
          }}
        >
          <View style={styles.successHeader}>
            <View style={styles.successCircle}>
              <Ionicons
                name="checkmark-circle"
                size={60}
                color={colors.primaryGreen}
              />
            </View>
            <Text style={styles.successTitle}>Payment Successful</Text>
            <Text style={styles.successSub}>
              Verified by FARMORA backend. Your harvest order is confirmed!
            </Text>
          </View>

          <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text style={styles.metaLabel}>Order ID</Text>
              <Text style={styles.metaValue}>{session.orderNumber}</Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.metaLabel}>Transaction ID</Text>
              <Text style={styles.metaValue}>
                {payment.gatewayTransactionId ?? payment.transactionRef ?? '—'}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.metaLabel}>Amount Paid</Text>
              <Text
                style={[
                  styles.metaValue,
                  { color: colors.forestGreen, fontSize: 16 },
                ]}
              >
                {formatInr(payment.amountInr)}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.metaLabel}>Date &amp; Time</Text>
              <Text style={styles.metaValue}>
                {formatDateTime(payment.paidAt ?? payment.verifiedAt)}
              </Text>
            </View>
            <View style={styles.rowBetween}>
              <Text style={styles.metaLabel}>Payment Method</Text>
              <FarmoraBadge label="UPI" tone="forest" />
            </View>
          </FarmoraCard>

          <View style={{ gap: spacing.sm }}>
            <FarmoraButton
              label="Track Order"
              onPress={() =>
                router.replace({
                  pathname: '/(customer)/orders/[id]',
                  params: { id: orderId },
                })
              }
            />
            <FarmoraButton
              label="View Order Summary"
              variant="secondary"
              onPress={() =>
                router.replace({
                  pathname: '/(customer)/orders/confirmation/[id]',
                  params: { id: orderId },
                })
              }
            />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title="UPI QR Payment"
        subtitle={session ? `Order ${session.orderNumber}` : 'Dynamic QR'}
        showBack
      />

      {loading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Generating Secure UPI QR..." />
        </View>
      ) : error || !session || !payment ? (
        <View style={{ padding: spacing.lg }}>
          <StateView
            mode="error"
            title={error ?? 'Could Not Load Payment'}
            actionLabel="Retry"
            onAction={() => void initiateOrLoad()}
          />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing['4xl'],
            gap: spacing.lg,
          }}
        >
          {/* Amount & Order Header Card */}
          <FarmoraCard variant="cream" style={{ gap: 6, alignItems: 'center' }}>
            <Text style={styles.payableLabel}>TOTAL PAYABLE AMOUNT</Text>
            <Text style={styles.payableAmount}>
              {formatInr(payment.amountInr)}
            </Text>
            <Text style={styles.orderRefText}>
              Order {session.orderNumber} · Ref {payment.transactionRef}
            </Text>
            <View style={{ marginTop: 4 }}>
              {payment.status === 'PENDING' && remainingMs > 0 ? (
                <FarmoraBadge
                  label={`Expires in ${formatCountdown(remainingMs)}`}
                  tone="gold"
                />
              ) : payment.status === 'EXPIRED' || remainingMs <= 0 ? (
                <FarmoraBadge label="QR Expired" tone="sage" />
              ) : (
                <FarmoraBadge label={payment.status} tone="sage" />
              )}
            </View>
          </FarmoraCard>

          {/* Dynamic Order UPI QR (server-generated upiUri) */}
          {payment.status === 'PENDING' && remainingMs > 0 && payment.upiUri ? (
            <FarmoraCard
              style={{
                alignItems: 'center',
                gap: spacing.md,
                paddingVertical: spacing.lg,
              }}
            >
              <View
                style={[
                  styles.qrFrame,
                  { borderColor: colors.sageGreen, borderRadius: radii.lg },
                ]}
              >
                <QRCode
                  value={payment.upiUri}
                  size={210}
                  color="#0C831F"
                  backgroundColor="#FFFFFF"
                />
              </View>
              <Text style={styles.scanHint}>
                Scan with Google Pay, PhonePe, Paytm, or any UPI app. Amount is automatically locked at {formatInr(payment.amountInr)}.
              </Text>

              <Text style={styles.vpaText}>
                Paying to: {session.merchantName}
                {session.merchantVpa ? ` (${session.merchantVpa})` : ''}
              </Text>

              {/* Supported UPI App Launchers */}
              <View style={styles.appsGrid}>
                {UPI_APPS.map((app) => (
                  <Pressable
                    key={app.id}
                    onPress={() => void handleOpenUpiApp(app.scheme)}
                    style={({ pressed }) => [
                      styles.appChip,
                      { opacity: pressed ? 0.85 : 1 },
                    ]}
                  >
                    <Ionicons
                      name="phone-portrait-outline"
                      size={14}
                      color={colors.forestGreen}
                    />
                    <Text style={styles.appChipText}>{app.label}</Text>
                  </Pressable>
                ))}
              </View>
            </FarmoraCard>
          ) : (
            <FarmoraCard style={{ alignItems: 'center', gap: spacing.sm }}>
              <Ionicons
                name={
                  payment.status === 'FAILED'
                    ? 'alert-circle-outline'
                    : 'time-outline'
                }
                size={40}
                color={colors.danger}
              />
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {payment.status === 'FAILED'
                  ? 'Payment Attempt Failed'
                  : 'QR Code Expired'}
              </Text>
              <Text style={styles.scanHint}>
                {payment.failureReason ||
                  'Generate a fresh dynamic UPI QR code with a new transaction reference to continue.'}
              </Text>
              <FarmoraButton
                label="Generate New QR Code"
                onPress={() => void initiateOrLoad()}
              />
            </FarmoraCard>
          )}

          {/* Verification Notice (Server-Side Only) */}
          <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons
                name="shield-checkmark-outline"
                size={18}
                color={colors.forestGreen}
              />
              <Text
                style={{
                  color: colors.forestGreen,
                  fontWeight: typography.fontWeight.bold,
                  fontSize: typography.fontSize.sm,
                }}
              >
                Automatic Backend Verification
              </Text>
            </View>
            <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
              This page checks payment status automatically every 4 seconds. Orders are marked paid only after signed provider webhook confirmation or admin UTR verification.
            </Text>
            <FarmoraButton
              label="Check Payment Status"
              variant="outline"
              loading={checking}
              onPress={() => void refreshStatus(false)}
            />
          </FarmoraCard>

          <FarmoraButton
            label="View Order Tracking"
            variant="secondary"
            onPress={() =>
              router.replace({
                pathname: '/(customer)/orders/[id]',
                params: { id: orderId },
              })
            }
          />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  successHeader: {
    alignItems: 'center',
    gap: 10,
  },
  successCircle: {
    width: 92,
    height: 92,
    borderRadius: 46,
    backgroundColor: '#E8F5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  successTitle: {
    fontSize: 24,
    fontWeight: '700',
    color: '#0C831F',
  },
  successSub: {
    fontSize: 13,
    color: '#757575',
    textAlign: 'center',
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  metaLabel: {
    color: '#757575',
    fontSize: 13,
  },
  metaValue: {
    color: '#212121',
    fontSize: 13,
    fontWeight: '700',
  },
  payableLabel: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#757575',
    letterSpacing: 0.7,
  },
  payableAmount: {
    fontSize: 28,
    fontWeight: '800',
    color: '#0C831F',
  },
  orderRefText: {
    fontSize: 11.5,
    color: '#757575',
    fontWeight: '600',
  },
  qrFrame: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderWidth: 2,
  },
  scanHint: {
    fontSize: 12,
    color: '#757575',
    textAlign: 'center',
    paddingHorizontal: 8,
  },
  vpaText: {
    fontSize: 11.5,
    color: '#0C831F',
    fontWeight: '600',
  },
  appsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  appChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: '#E8F5E9',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
  },
  appChipText: {
    color: '#0C831F',
    fontSize: 12,
    fontWeight: '600',
  },
});
