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
import { useFarmerAnalytics } from '@/hooks/useFarmerQueries';
import { FarmoraTheme } from '@/theme/farmora';
import type { FarmerOrderStatus } from '@/types/marketplace';
import {
  formatInr,
  formatUnit,
  getFarmerOrderStatusMeta,
} from '@/utils/format';

const PERIODS: Array<{ label: string; value: '7d' | '30d' | '90d' }> = [
  { label: '7 Days', value: '7d' },
  { label: '30 Days', value: '30d' },
  { label: '90 Days', value: '90d' },
];

export function FarmerAnalyticsScreen() {
  const [period, setPeriod] = useState<'7d' | '30d' | '90d'>('30d');
  const [salesGranularity, setSalesGranularity] = useState<
    'daily' | 'weekly' | 'monthly'
  >('daily');
  const analyticsQuery = useFarmerAnalytics(period);
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const data = analyticsQuery.data;

  const activeBuckets =
    !data
      ? []
      : salesGranularity === 'daily'
        ? data.dailySales.map((d) => ({
            label: d.date,
            orderCount: d.orderCount,
            salesInr: d.salesInr,
          }))
        : salesGranularity === 'weekly'
          ? data.weeklySales.map((w) => ({
              label: `Week of ${w.weekStart}`,
              orderCount: w.orderCount,
              salesInr: w.salesInr,
            }))
          : data.monthlySales.map((m) => ({
              label: m.month,
              orderCount: m.orderCount,
              salesInr: m.salesInr,
            }));

  const maxBucketSales = Math.max(
    1,
    ...activeBuckets.map((b) => Number(b.salesInr)),
  );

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
          Farm Sales &amp; Analytics
        </Text>
        <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
          Real-time revenue, top produce, orders, and inventory value
        </Text>
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={analyticsQuery.isRefetching}
            onRefresh={() => void analyticsQuery.refetch()}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        <View style={{ flexDirection: 'row', gap: spacing.sm }}>
          {PERIODS.map((p) => {
            const active = period === p.value;
            return (
              <Pressable
                key={p.value}
                onPress={() => setPeriod(p.value)}
                style={[
                  styles.periodChip,
                  {
                    backgroundColor: active ? colors.forestGreen : colors.white,
                    borderColor: active ? colors.forestGreen : colors.sageGreen,
                    borderRadius: radii.pill,
                  },
                ]}
              >
                <Text
                  style={{
                    color: active ? colors.white : colors.darkText,
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  {p.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {analyticsQuery.isLoading ? (
          <StateView mode="loading" title="Calculating Analytics..." />
        ) : analyticsQuery.isError || !data ? (
          <StateView
            mode="error"
            title="Could Not Load Analytics"
            actionLabel="Retry"
            onAction={() => void analyticsQuery.refetch()}
          />
        ) : (
          <>
            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                Sales ({data.periodDays}-Day Window)
              </Text>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize['2xl'],
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {formatInr(data.totals.periodSalesInr)}
              </Text>
              <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                {data.totals.periodOrderCount} active/completed orders in period ·{' '}
                {data.totals.allTimeOrderCount} total all-time
              </Text>
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.md }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Sales Breakdown
              </Text>

              <View style={{ flexDirection: 'row', gap: 6 }}>
                {(['daily', 'weekly', 'monthly'] as const).map((g) => {
                  const active = salesGranularity === g;
                  return (
                    <Pressable
                      key={g}
                      onPress={() => setSalesGranularity(g)}
                      style={[
                        styles.granChip,
                        {
                          backgroundColor: active
                            ? colors.primaryGreen
                            : colors.lightBackground,
                          borderRadius: radii.sm,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: active ? colors.white : colors.darkText,
                          fontSize: typography.fontSize.xs,
                          fontWeight: typography.fontWeight.semibold,
                          textTransform: 'capitalize',
                        }}
                      >
                        {g}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {activeBuckets.length === 0 ? (
                <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                  No confirmed/active sales recorded during this window yet.
                </Text>
              ) : (
                activeBuckets.map((bucket) => {
                  const widthPct = Math.max(
                    6,
                    Math.round((Number(bucket.salesInr) / maxBucketSales) * 100),
                  );
                  return (
                    <View key={bucket.label} style={{ gap: 4 }}>
                      <View style={styles.rowBetween}>
                        <Text
                          style={{
                            color: colors.darkText,
                            fontSize: typography.fontSize.xs,
                            fontWeight: typography.fontWeight.semibold,
                          }}
                        >
                          {bucket.label} ({bucket.orderCount})
                        </Text>
                        <Text
                          style={{
                            color: colors.forestGreen,
                            fontSize: typography.fontSize.xs,
                            fontWeight: typography.fontWeight.bold,
                          }}
                        >
                          {formatInr(bucket.salesInr)}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.barTrack,
                          {
                            backgroundColor: colors.sageGreen,
                            borderRadius: radii.pill,
                          },
                        ]}
                      >
                        <View
                          style={[
                            styles.barFill,
                            {
                              width: `${widthPct}%`,
                              backgroundColor: colors.primaryGreen,
                              borderRadius: radii.pill,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  );
                })
              )}
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Product Performance
              </Text>
              {data.productPerformance.length === 0 ? (
                <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                  No product sales data recorded in this period yet.
                </Text>
              ) : (
                data.productPerformance.map((prod) => (
                  <View key={prod.produceItemId} style={styles.rowBetween}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={{
                          color: colors.darkText,
                          fontWeight: typography.fontWeight.semibold,
                        }}
                      >
                        {prod.name}
                      </Text>
                      <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                        {prod.unitsSold} {formatUnit(prod.unit)} sold ·{' '}
                        {prod.orderCount} orders
                      </Text>
                    </View>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontWeight: typography.fontWeight.bold,
                      }}
                    >
                      {formatInr(prod.revenueInr)}
                    </Text>
                  </View>
                ))
              )}
            </FarmoraCard>

            <FarmoraCard style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Order Statistics (All Time)
              </Text>
              {(Object.keys(data.orderStats) as FarmerOrderStatus[]).map(
                (status) => {
                  const meta = getFarmerOrderStatusMeta(status);
                  return (
                    <View key={status} style={styles.rowBetween}>
                      <FarmoraBadge label={meta.label} tone={meta.tone} />
                      <Text
                        style={{
                          color: colors.forestGreen,
                          fontWeight: typography.fontWeight.bold,
                        }}
                      >
                        {data.orderStats[status]}
                      </Text>
                    </View>
                  );
                },
              )}
            </FarmoraCard>

            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Inventory Summary
              </Text>
              <SummaryRow label="Total SKUs" value={String(data.inventorySummary.totalSkus)} />
              <SummaryRow label="Active SKUs" value={String(data.inventorySummary.activeSkus)} />
              <SummaryRow label="Inactive SKUs" value={String(data.inventorySummary.inactiveSkus)} />
              <SummaryRow label="Low-Stock Alerts" value={String(data.inventorySummary.lowStockCount)} />
              <SummaryRow label="Out-of-Stock SKUs" value={String(data.inventorySummary.outOfStockCount)} />
              <SummaryRow label="Total Units Available" value={data.inventorySummary.totalStockUnits} />
              <SummaryRow
                label="Estimated Stock Value"
                value={formatInr(data.inventorySummary.estimatedInventoryValueInr)}
              />
            </FarmoraCard>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  const { colors, typography } = FarmoraTheme;
  return (
    <View style={styles.rowBetween}>
      <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
        {label}
      </Text>
      <Text
        style={{
          color: colors.forestGreen,
          fontWeight: typography.fontWeight.bold,
        }}
      >
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  periodChip: {
    flex: 1,
    borderWidth: 1,
    paddingVertical: 8,
    alignItems: 'center',
  },
  granChip: {
    flex: 1,
    paddingVertical: 7,
    alignItems: 'center',
  },
  barTrack: {
    height: 8,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
  },
});
