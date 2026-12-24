import { useRouter } from 'expo-router';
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
import { useDeliveryHistory } from '@/hooks/useDeliveryQueries';
import { FarmoraTheme } from '@/theme/farmora';
import { formatDateShort, formatInr } from '@/utils/format';

export function DeliveryHistoryScreen() {
  const router = useRouter();
  const historyQuery = useDeliveryHistory();
  const { colors, spacing, typography } = FarmoraTheme;

  const data = historyQuery.data;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={{
          backgroundColor: colors.forestGreen,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.md,
          gap: 2,
        }}
      >
        <Text
          style={{
            color: colors.white,
            fontSize: typography.fontSize.xl,
            fontWeight: typography.fontWeight.bold,
          }}
        >
          Delivery History &amp; Earnings
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Verified delivery fee payouts and COD reconciliation status
        </Text>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={historyQuery.isRefetching}
            onRefresh={() => void historyQuery.refetch()}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        {historyQuery.isLoading ? (
          <StateView mode="loading" title="Loading Delivery History..." />
        ) : historyQuery.isError || !data ? (
          <StateView
            mode="error"
            title="Could Not Load History"
            actionLabel="Retry"
            onAction={() => void historyQuery.refetch()}
          />
        ) : (
          <>
            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                Total Verified Delivery Fee Earnings
              </Text>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize['2xl'],
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {formatInr(data.totalEarnedInr)}
              </Text>
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#757575', fontSize: 11 }}>
                    Today ({data.dailyStats.todayCount} deliveries)
                  </Text>
                  <Text style={{ color: colors.forestGreen, fontWeight: '700' }}>
                    {formatInr(data.dailyStats.todayEarningsInr)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#757575', fontSize: 11 }}>
                    This Month ({data.monthlyStats.monthCount} deliveries)
                  </Text>
                  <Text style={{ color: colors.forestGreen, fontWeight: '700' }}>
                    {formatInr(data.monthlyStats.monthEarningsInr)}
                  </Text>
                </View>
              </View>
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                Completed: {data.completedCount} · Failed: {data.failedCount}
              </Text>
            </FarmoraCard>

            <View style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Completed Deliveries ({data.completedDeliveries.length})
              </Text>
              {data.completedDeliveries.length === 0 ? (
                <FarmoraCard>
                  <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                    Completed deliveries and COD reconciliation records appear here.
                  </Text>
                </FarmoraCard>
              ) : (
                data.completedDeliveries.map((del) => (
                  <Pressable
                    key={del.id}
                    onPress={() =>
                      router.push({
                        pathname: '/(delivery)/assignments/[id]',
                        params: { id: del.id },
                      })
                    }
                  >
                    <FarmoraCard style={{ gap: 6 }}>
                      <View style={styles.rowBetween}>
                        <Text
                          style={{
                            color: colors.forestGreen,
                            fontWeight: typography.fontWeight.bold,
                          }}
                        >
                          {del.order.orderNumber}
                        </Text>
                        <FarmoraBadge
                          label={
                            del.codReconciledAt
                              ? 'COD Reconciled'
                              : 'Pending Admin Reconcile'
                          }
                          tone={del.codReconciledAt ? 'forest' : 'gold'}
                        />
                      </View>
                      <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                        Delivered {formatDateShort(del.deliveredAt)} ·{' '}
                        {del.order.shippingCity}
                      </Text>
                      <View style={styles.rowBetween}>
                        <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                          COD Collected:{' '}
                          {formatInr(del.codCollectedAmountInr ?? 0)}
                        </Text>
                        <Text
                          style={{
                            color: colors.forestGreen,
                            fontWeight: typography.fontWeight.bold,
                          }}
                        >
                          Fee: {formatInr(del.deliveryFeeEarnedInr)}
                        </Text>
                      </View>
                    </FarmoraCard>
                  </Pressable>
                ))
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
                Failed Deliveries ({data.failedDeliveries.length})
              </Text>
              {data.failedDeliveries.length === 0 ? (
                <FarmoraCard>
                  <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                    No failed deliveries recorded.
                  </Text>
                </FarmoraCard>
              ) : (
                data.failedDeliveries.map((del) => (
                  <FarmoraCard key={del.id} style={{ gap: 4 }}>
                    <View style={styles.rowBetween}>
                      <Text
                        style={{
                          color: colors.forestGreen,
                          fontWeight: typography.fontWeight.bold,
                        }}
                      >
                        {del.order.orderNumber}
                      </Text>
                      <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                        {formatDateShort(del.failedAt)}
                      </Text>
                    </View>
                    <Text style={{ color: colors.danger, fontSize: typography.fontSize.xs }}>
                      Reason: {del.failureReason}
                    </Text>
                  </FarmoraCard>
                ))
              )}
            </View>
          </>
        )}
      </ScrollView>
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
