import { Ionicons } from '@expo/vector-icons';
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
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraLogo } from '@/components/ui/FarmoraLogo';
import { StateView } from '@/components/ui/StateView';
import { useFarmerDashboard } from '@/hooks/useFarmerQueries';
import { FarmoraTheme } from '@/theme/farmora';
import {
  formatDateShort,
  formatInr,
  formatQuantity,
  getFarmerOrderStatusMeta,
  getPaymentStatusMeta,
} from '@/utils/format';

export function FarmerDashboardScreen() {
  const router = useRouter();
  const dashboardQuery = useFarmerDashboard();
  const { colors, spacing, typography } = FarmoraTheme;

  const data = dashboardQuery.data;

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={[
          styles.heroHeader,
          {
            backgroundColor: colors.primaryGreen,
            paddingHorizontal: spacing.lg,
            paddingVertical: spacing.lg,
            gap: spacing.xs,
            borderBottomLeftRadius: 20,
            borderBottomRightRadius: 20,
          },
        ]}
      >
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
            <FarmoraLogo variant="mark" size={32} badge />
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: colors.sageGreen,
                  fontSize: typography.fontSize.xs,
                  fontWeight: typography.fontWeight.semibold,
                }}
              >
                FARMORA FARMER STUDIO
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  color: colors.white,
                  fontSize: typography.fontSize.xl,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {data?.farm.farmName ?? 'Your Farm Dashboard'}
              </Text>
            </View>
          </View>

          {data ? (
            <FarmoraBadge
              label={data.farm.isVerified ? 'Verified Farm' : 'Pending Approval'}
              tone={data.farm.isVerified ? 'gold' : 'sage'}
            />
          ) : null}
        </View>

        {data ? (
          <Text style={{ color: colors.sageGreen, fontSize: typography.fontSize.xs }}>
            {data.farm.locationName} · Cash on Delivery Active
          </Text>
        ) : null}
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => void dashboardQuery.refetch()}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        {dashboardQuery.isLoading ? (
          <StateView mode="loading" title="Loading Farm Metrics..." />
        ) : dashboardQuery.isError || !data ? (
          <StateView
            mode="error"
            title="Could Not Load Dashboard"
            actionLabel="Retry"
            onAction={() => void dashboardQuery.refetch()}
          />
        ) : (
          <>
            {!data.farm.isVerified ? (
              <FarmoraCard variant="cream" style={{ gap: 4 }}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontWeight: typography.fontWeight.bold,
                    fontSize: typography.fontSize.sm,
                  }}
                >
                  Admin Verification Pending
                </Text>
                <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                  Complete your farm profile details and product listings. An administrator will verify your farm badge.
                </Text>
              </FarmoraCard>
            ) : null}

            <FarmoraCard
              variant="cream"
              style={{
                borderColor: colors.primaryGreen,
                gap: spacing.sm,
              }}
            >
              <View style={styles.rowBetween}>
                <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                  Total Farm Sales (Active &amp; Completed Orders)
                </Text>
                <Ionicons name="cash-outline" size={20} color={colors.primaryGreen} />
              </View>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize['2xl'],
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {formatInr(data.summary.totalSalesInr)}
              </Text>
              <View style={styles.rowBetween}>
                <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                  Total Orders: {data.summary.totalOrders}
                </Text>
                <Pressable onPress={() => router.push('/(farmer)/(tabs)/analytics')}>
                  <Text
                    style={{
                      color: colors.primaryGreen,
                      fontSize: typography.fontSize.xs,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    View Analytics →
                  </Text>
                </Pressable>
              </View>
            </FarmoraCard>

            <View style={styles.kpiGrid}>
              <KpiTile
                label="New Orders"
                value={String(data.summary.newOrders)}
                icon="notifications-outline"
                accent={colors.accentGold}
              />
              <KpiTile
                label="In Fulfilment"
                value={String(data.summary.pendingOrders)}
                icon="cube-outline"
                accent={colors.primaryGreen}
              />
              <KpiTile
                label="Completed"
                value={String(data.summary.completedOrders)}
                icon="checkmark-done-outline"
                accent={colors.forestGreen}
              />
              <KpiTile
                label="Total Products"
                value={String(data.summary.totalProducts)}
                icon="leaf-outline"
                accent={colors.primaryGreen}
              />
              <KpiTile
                label="Active Products"
                value={String(data.summary.activeProducts)}
                icon="pricetag-outline"
                accent={colors.forestGreen}
              />
              <KpiTile
                label="Out of Stock"
                value={String(data.summary.outOfStockProducts)}
                icon="alert-circle-outline"
                accent={
                  data.summary.outOfStockProducts > 0
                    ? colors.danger
                    : colors.primaryGreen
                }
              />
            </View>

            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <FarmoraButton
                  label="Add Product"
                  onPress={() => router.push('/(farmer)/products/new')}
                />
              </View>
              <View style={{ flex: 1 }}>
                <FarmoraButton
                  label="Incoming Orders"
                  variant="secondary"
                  onPress={() => router.push('/(farmer)/(tabs)/orders')}
                />
              </View>
            </View>

            <View style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.lg,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Low-Stock Alerts ({data.summary.lowStockCount})
                </Text>
                <Pressable onPress={() => router.push('/(farmer)/(tabs)/products')}>
                  <Text
                    style={{
                      color: colors.primaryGreen,
                      fontSize: typography.fontSize.xs,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    Manage Stock
                  </Text>
                </Pressable>
              </View>

              {data.lowStockAlerts.length === 0 ? (
                <FarmoraCard>
                  <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                    All farm produce items have healthy stock levels.
                  </Text>
                </FarmoraCard>
              ) : (
                data.lowStockAlerts.map((item) => {
                  const isOut = Number(item.availableQty) <= 0;
                  return (
                    <Pressable
                      key={item.id}
                      onPress={() =>
                        router.push({
                          pathname: '/(farmer)/products/[id]',
                          params: { id: item.id },
                        })
                      }
                    >
                      <FarmoraCard style={styles.rowBetween}>
                        <View style={{ flex: 1, gap: 2 }}>
                          <Text
                            style={{
                              color: colors.forestGreen,
                              fontWeight: typography.fontWeight.bold,
                            }}
                          >
                            {item.name}
                          </Text>
                          <Text
                            style={{
                              color: isOut ? colors.danger : '#757575',
                              fontSize: typography.fontSize.xs,
                            }}
                          >
                            Remaining: {formatQuantity(item.availableQty, item.unit)}{' '}
                            (Alert ≤ {Number(item.lowStockThreshold ?? 5)})
                          </Text>
                        </View>
                        <FarmoraBadge
                          label={isOut ? 'Out of Stock' : 'Low Stock'}
                          tone={isOut ? 'gold' : 'sage'}
                        />
                      </FarmoraCard>
                    </Pressable>
                  );
                })
              )}
            </View>

            <View style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.lg,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Recent Farm Orders
                </Text>
                <Pressable onPress={() => router.push('/(farmer)/(tabs)/orders')}>
                  <Text
                    style={{
                      color: colors.primaryGreen,
                      fontSize: typography.fontSize.xs,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    See All
                  </Text>
                </Pressable>
              </View>

              {data.recentOrders.length === 0 ? (
                <FarmoraCard>
                  <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                    No customer orders yet. Your published produce will appear in orders here.
                  </Text>
                </FarmoraCard>
              ) : (
                data.recentOrders.map((order) => {
                  const meta = getFarmerOrderStatusMeta(order.status);
                  return (
                    <Pressable
                      key={order.id}
                      onPress={() =>
                        router.push({
                          pathname: '/(farmer)/orders/[id]',
                          params: { id: order.id },
                        })
                      }
                    >
                      <FarmoraCard style={{ gap: spacing.xs }}>
                        <View style={styles.rowBetween}>
                          <Text
                            style={{
                              color: colors.forestGreen,
                              fontWeight: typography.fontWeight.bold,
                            }}
                          >
                            {order.farmerOrderNumber}
                          </Text>
                          <FarmoraBadge label={meta.label} tone={meta.tone} />
                        </View>
                        <Text
                          style={{
                            color: '#757575',
                            fontSize: typography.fontSize.xs,
                          }}
                        >
                          {formatDateShort(order.createdAt)} · {order.itemCount}{' '}
                          {order.itemCount === 1 ? 'item' : 'items'} ·{' '}
                          {order.shippingCity}, {order.shippingState}
                        </Text>
                        <View style={styles.rowBetween}>
                          {order.codPayment ? (
                            <Text
                              style={{
                                color: colors.darkText,
                                fontSize: typography.fontSize.xs,
                              }}
                            >
                              {order.codPayment.method} ·{' '}
                              {getPaymentStatusMeta(order.codPayment.status).label}
                            </Text>
                          ) : (
                            <View />
                          )}
                          <Text
                            style={{
                              color: colors.forestGreen,
                              fontWeight: typography.fontWeight.bold,
                            }}
                          >
                            {formatInr(order.subtotalInr)}
                          </Text>
                        </View>
                      </FarmoraCard>
                    </Pressable>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function KpiTile({
  label,
  value,
  icon,
  accent,
}: {
  label: string;
  value: string;
  icon: keyof typeof Ionicons.glyphMap;
  accent: string;
}) {
  const { colors, typography } = FarmoraTheme;
  return (
    <FarmoraCard style={styles.kpiTile}>
      <View style={styles.rowBetween}>
        <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
          {label}
        </Text>
        <Ionicons name={icon} size={18} color={accent} />
      </View>
      <Text
        style={{
          color: colors.forestGreen,
          fontSize: typography.fontSize.xl,
          fontWeight: typography.fontWeight.bold,
          marginTop: 6,
        }}
      >
        {value}
      </Text>
    </FarmoraCard>
  );
}

const styles = StyleSheet.create({
  heroHeader: {},
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiTile: {
    width: '48%',
    minWidth: 145,
    flexGrow: 1,
  },
});
