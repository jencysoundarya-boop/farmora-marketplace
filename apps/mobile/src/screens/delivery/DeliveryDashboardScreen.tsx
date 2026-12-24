import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { StateView } from '@/components/ui/StateView';
import {
  useAvailableDeliveries,
  useDeliveryDashboard,
  useDeliveryProfileMutations,
  useDeliveryWorkflowMutations,
} from '@/hooks/useDeliveryQueries';
import { ApiError } from '@/services/api-client';
import { FarmoraTheme } from '@/theme/farmora';
import { formatInr, getDeliveryStatusMeta } from '@/utils/format';

export function DeliveryDashboardScreen() {
  const router = useRouter();
  const dashboardQuery = useDeliveryDashboard();
  const availableQuery = useAvailableDeliveries();
  const { setAvailability } = useDeliveryProfileMutations();
  const { claimOrder } = useDeliveryWorkflowMutations();
  const { colors, radii, spacing, typography } = FarmoraTheme;

  const data = dashboardQuery.data;

  const handleToggleOnline = async (next: boolean) => {
    try {
      await setAvailability.mutateAsync(next);
    } catch (err) {
      Alert.alert(
        'Availability Update Failed',
        err instanceof ApiError ? err.message : 'Unable to update status.',
      );
    }
  };

  const handleClaim = async (orderId: string) => {
    try {
      const assignment = await claimOrder.mutateAsync(orderId);
      router.push({
        pathname: '/(delivery)/assignments/[id]',
        params: { id: assignment.id },
      });
    } catch (err) {
      Alert.alert(
        'Claim Failed',
        err instanceof ApiError ? err.message : 'Unable to claim order.',
      );
    }
  };

  return (
    <SafeAreaView
      edges={['top']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <View
        style={{
          backgroundColor: colors.forestGreen,
          paddingHorizontal: spacing.lg,
          paddingVertical: spacing.lg,
          gap: spacing.sm,
        }}
      >
        <View style={styles.rowBetween}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            {data?.partner.profilePhotoUrl ? (
              <Image
                source={{ uri: data.partner.profilePhotoUrl }}
                style={styles.avatar}
                contentFit="cover"
              />
            ) : (
              <View
                style={[
                  styles.avatarFallback,
                  { backgroundColor: colors.primaryGreen },
                ]}
              >
                <Ionicons name="bicycle" size={22} color={colors.white} />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text
                style={{
                  color: colors.sageGreen,
                  fontSize: typography.fontSize.xs,
                  fontWeight: typography.fontWeight.semibold,
                }}
              >
                FARMORA DELIVERY PARTNER
              </Text>
              <Text
                numberOfLines={1}
                style={{
                  color: colors.white,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {data?.partner.fullName ?? 'Partner Dashboard'}
              </Text>
            </View>
          </View>

          {data ? (
            <FarmoraBadge
              label={data.partner.isVerified ? 'Approved' : 'Pending Approval'}
              tone={data.partner.isVerified ? 'gold' : 'sage'}
            />
          ) : null}
        </View>

        {data ? (
          <View
            style={[
              styles.availabilityBar,
              {
                backgroundColor: 'rgba(255,255,255,0.12)',
                borderRadius: radii.md,
                paddingHorizontal: spacing.md,
                paddingVertical: spacing.sm,
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.white, fontWeight: '700', fontSize: 13 }}>
                {data.partner.isAvailable ? 'Online · Ready for Orders' : 'Offline · Unavailable'}
              </Text>
              <Text style={{ color: colors.sageGreen, fontSize: 11 }}>
                {data.partner.vehicleType} · {data.partner.serviceArea}
              </Text>
            </View>
            <Switch
              value={data.partner.isAvailable}
              disabled={setAvailability.isPending}
              onValueChange={(val) => void handleToggleOnline(val)}
              trackColor={{ false: '#BDBDBD', true: colors.accentGold }}
              thumbColor={colors.white}
            />
          </View>
        ) : null}
      </View>

      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={dashboardQuery.isRefetching}
            onRefresh={() => {
              void dashboardQuery.refetch();
              void availableQuery.refetch();
            }}
          />
        }
        contentContainerStyle={{
          padding: spacing.lg,
          paddingBottom: spacing['4xl'],
          gap: spacing.lg,
        }}
      >
        {dashboardQuery.isLoading ? (
          <StateView mode="loading" title="Loading Delivery Metrics..." />
        ) : dashboardQuery.isError || !data ? (
          <StateView
            mode="error"
            title="Could Not Load Dashboard"
            actionLabel="Retry"
            onAction={() => void dashboardQuery.refetch()}
          />
        ) : (
          <>
            {!data.partner.isVerified ? (
              <FarmoraCard variant="cream" style={{ gap: 4 }}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontWeight: typography.fontWeight.bold,
                    fontSize: typography.fontSize.sm,
                  }}
                >
                  Admin Verification Required
                </Text>
                <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                  Upload your driving licence and address in the Partner tab. An administrator must approve your account before you receive assignments.
                </Text>
              </FarmoraCard>
            ) : null}

            <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                  Delivery Fee Earnings (Daily / Monthly)
                </Text>
                {data.unreadNotificationsCount > 0 ? (
                  <Pressable onPress={() => router.push('/(delivery)/(tabs)/profile')}>
                    <FarmoraBadge
                      label={`${data.unreadNotificationsCount} Alerts`}
                      tone="gold"
                    />
                  </Pressable>
                ) : null}
              </View>
              <View style={{ flexDirection: 'row', gap: 16 }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#757575', fontSize: 11 }}>Today</Text>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.xl,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {formatInr(data.summary.dailyEarningsInr)}
                  </Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#757575', fontSize: 11 }}>This Month</Text>
                  <Text
                    style={{
                      color: colors.forestGreen,
                      fontSize: typography.fontSize.xl,
                      fontWeight: typography.fontWeight.bold,
                    }}
                  >
                    {formatInr(data.summary.monthlyEarningsInr)}
                  </Text>
                </View>
              </View>
              <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                Pending COD Cash to Remit: {formatInr(data.summary.pendingCodToRemitInr)}
              </Text>
            </FarmoraCard>

            <View style={styles.kpiGrid}>
              <KpiTile label="Available Pool" value={String(data.summary.availablePoolCount)} />
              <KpiTile label="New Assigned" value={String(data.summary.newAssignmentsCount)} />
              <KpiTile label="Accepted" value={String(data.summary.acceptedCount)} />
              <KpiTile label="Pickups Pending" value={String(data.summary.pickupsPendingCount)} />
              <KpiTile label="In Progress" value={String(data.summary.inProgressCount)} />
              <KpiTile label="Completed" value={String(data.summary.completedCount)} />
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
                  Active Assignments ({data.activeDeliveries.length})
                </Text>
                <Pressable onPress={() => router.push('/(delivery)/(tabs)/assignments')}>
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

              {data.activeDeliveries.length === 0 ? (
                <FarmoraCard>
                  <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                    No active delivery assignments right now.
                  </Text>
                </FarmoraCard>
              ) : (
                data.activeDeliveries.map((del) => {
                  const meta = getDeliveryStatusMeta(del.status);
                  return (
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
                          <FarmoraBadge label={meta.label} tone={meta.tone} />
                        </View>
                        <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                          {del.pickupStops.length} farm stop(s) → {del.order.shippingCity},{' '}
                          {del.order.shippingState}
                        </Text>
                        <View style={styles.rowBetween}>
                          <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                            COD to Collect: {formatInr(del.order.totalInr)}
                          </Text>
                          <Text style={{ color: colors.primaryGreen, fontSize: typography.fontSize.xs, fontWeight: '700' }}>
                            Open Route →
                          </Text>
                        </View>
                      </FarmoraCard>
                    </Pressable>
                  );
                })
              )}
            </View>

            {data.partner.isVerified && data.partner.isAvailable ? (
              <View style={{ gap: spacing.sm }}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.lg,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Ready Farm Pickups ({availableQuery.data?.length ?? 0})
                </Text>

                {!availableQuery.data || availableQuery.data.length === 0 ? (
                  <FarmoraCard>
                    <Text style={{ color: '#757575', fontSize: typography.fontSize.sm }}>
                      No unclaimed packed farm orders in queue right now.
                    </Text>
                  </FarmoraCard>
                ) : (
                  availableQuery.data.map((ord) => (
                    <FarmoraCard key={ord.id} style={{ gap: spacing.sm }}>
                      <View style={styles.rowBetween}>
                        <Text
                          style={{
                            color: colors.forestGreen,
                            fontWeight: typography.fontWeight.bold,
                          }}
                        >
                          {ord.orderNumber}
                        </Text>
                        <FarmoraBadge
                          label={`Earn ${formatInr(ord.deliveryFeeInr)}`}
                          tone="gold"
                        />
                      </View>
                      <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                        {ord.farmerOrders.length} farm pickup(s) → {ord.shippingCity},{' '}
                        {ord.shippingState} · COD {formatInr(ord.totalInr)}
                      </Text>
                      <FarmoraButton
                        label="Accept & Claim Delivery"
                        loading={claimOrder.isPending}
                        onPress={() => void handleClaim(ord.id)}
                      />
                    </FarmoraCard>
                  ))
                )}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function KpiTile({ label, value }: { label: string; value: string }) {
  const { colors, typography } = FarmoraTheme;
  return (
    <FarmoraCard style={styles.kpiTile}>
      <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
        {label}
      </Text>
      <Text
        style={{
          color: colors.forestGreen,
          fontSize: typography.fontSize.xl,
          fontWeight: typography.fontWeight.bold,
          marginTop: 4,
        }}
      >
        {value}
      </Text>
    </FarmoraCard>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  avatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  availabilityBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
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
