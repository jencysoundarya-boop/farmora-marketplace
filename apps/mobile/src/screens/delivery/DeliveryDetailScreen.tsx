import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DeliveryTrackingMap } from '@/components/marketplace/DeliveryTrackingMap';
import { FarmoraBadge } from '@/components/ui/FarmoraBadge';
import { FarmoraButton } from '@/components/ui/FarmoraButton';
import { FarmoraCard } from '@/components/ui/FarmoraCard';
import { FarmoraInput } from '@/components/ui/FarmoraInput';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { StateView } from '@/components/ui/StateView';
import {
  useDeliveryDetail,
  useDeliveryRoute,
  useDeliveryWorkflowMutations,
} from '@/hooks/useDeliveryQueries';
import { ApiError } from '@/services/api-client';
import { deliveryService } from '@/services/delivery.service';
import { FarmoraTheme } from '@/theme/farmora';
import type { PickupStopStatus } from '@/types/marketplace';
import {
  formatDateShort,
  formatInr,
  formatQuantity,
  getDeliveryStatusMeta,
  getPickupStopStatusMeta,
} from '@/utils/format';

export function DeliveryDetailScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const detailQuery = useDeliveryDetail(id ?? '');
  const routeQuery = useDeliveryRoute(id ?? '');
  const {
    acceptAssignment,
    rejectAssignment,
    updatePickupStop,
    startCustomerDelivery,
    completeDelivery,
    failDelivery,
    updateLocation,
  } = useDeliveryWorkflowMutations();

  const [showRejectBox, setShowRejectBox] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [showFailBox, setShowFailBox] = useState(false);
  const [failReason, setFailReason] = useState('');
  const [liveSharing, setLiveSharing] = useState(false);
  const [lastGpsSentAt, setLastGpsSentAt] = useState<string | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const locationSubRef = useRef<Location.LocationSubscription | null>(null);

  const { colors, spacing, typography } = FarmoraTheme;
  const del = detailQuery.data;

  const isTerminalDelivery = Boolean(
    del &&
      (del.status === 'DELIVERED' ||
        del.status === 'FAILED' ||
        del.status === 'CANCELLED'),
  );

  const stopLiveGpsSharing = useCallback(() => {
    if (locationSubRef.current) {
      locationSubRef.current.remove();
      locationSubRef.current = null;
    }
    setLiveSharing(false);
  }, []);

  // Automatically stop GPS updates when delivery ends or screen unmounts
  useEffect(() => {
    if (isTerminalDelivery) {
      stopLiveGpsSharing();
    }
  }, [isTerminalDelivery, stopLiveGpsSharing]);

  useEffect(() => {
    return () => {
      if (locationSubRef.current) {
        locationSubRef.current.remove();
        locationSubRef.current = null;
      }
    };
  }, []);

  const allStopsCollected = Boolean(
    del &&
      del.pickupStops.every(
        (s) => s.status === 'PICKED_UP' || s.status === 'SKIPPED',
      ),
  );

  const handleCallPhone = async (phone?: string | null) => {
    if (!phone) {
      Alert.alert('No Phone', 'Phone number is not available.');
      return;
    }
    const url = `tel:${phone}`;
    const supported = await Linking.canOpenURL(url).catch(() => false);
    if (!supported) {
      Alert.alert('Dialer Unavailable', `Please dial ${phone} manually.`);
      return;
    }
    await Linking.openURL(url);
  };

  const handleAccept = async () => {
    if (!del) return;
    try {
      await acceptAssignment.mutateAsync(del.id);
    } catch (err) {
      Alert.alert(
        'Accept Failed',
        err instanceof ApiError ? err.message : 'Unable to accept assignment.',
      );
    }
  };

  const handleReject = async () => {
    if (!del) return;
    if (!rejectReason.trim()) {
      Alert.alert('Reason Required', 'Please provide a rejection reason.');
      return;
    }
    try {
      await rejectAssignment.mutateAsync({
        id: del.id,
        reason: rejectReason.trim(),
      });
      Alert.alert('Assignment Rejected', 'Order returned to dispatch queue.');
      router.replace('/(delivery)/(tabs)/assignments');
    } catch (err) {
      Alert.alert(
        'Reject Failed',
        err instanceof ApiError ? err.message : 'Unable to reject assignment.',
      );
    }
  };

  const handleStopUpdate = async (
    stopId: string,
    status: PickupStopStatus,
    itemsSummary?: string,
  ) => {
    if (!del) return;
    try {
      await updatePickupStop.mutateAsync({
        assignmentId: del.id,
        stopId,
        status,
        pickedUpItemsSummary: itemsSummary,
      });
    } catch (err) {
      Alert.alert(
        'Pickup Update Failed',
        err instanceof ApiError ? err.message : 'Unable to update stop.',
      );
    }
  };

  const handleStartDelivery = async () => {
    if (!del) return;
    try {
      await startCustomerDelivery.mutateAsync(del.id);
      Alert.alert(
        'Out for Delivery',
        'Customer received the 6-digit delivery OTP.',
      );
    } catch (err) {
      Alert.alert(
        'Cannot Start Delivery',
        err instanceof ApiError
          ? err.message
          : 'Complete all farm pickup stops first.',
      );
    }
  };

  const handleUploadProof = async () => {
    try {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permission Needed',
          'Allow camera access to capture delivery proof.',
        );
        return;
      }
      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.75,
      });
      if (res.canceled || !res.assets?.[0]) return;
      setUploadingProof(true);
      const uploaded = await deliveryService.uploadImage(res.assets[0]);
      setProofUrl(uploaded.url);
    } catch (err) {
      Alert.alert(
        'Upload Failed',
        err instanceof ApiError ? err.message : 'Unable to upload proof.',
      );
    } finally {
      setUploadingProof(false);
    }
  };

  const handleCompleteDelivery = async () => {
    if (!del) return;
    if (!otpInput.trim()) {
      Alert.alert(
        'OTP Required',
        'Ask the customer for the 6-digit delivery confirmation OTP.',
      );
      return;
    }

    const latestPayment = del.order.payments[del.order.payments.length - 1];
    const isCodOrder = !latestPayment || latestPayment.method === 'COD';
    const expectedCod = isCodOrder ? Number(del.order.totalInr) : 0;
    try {
      await completeDelivery.mutateAsync({
        id: del.id,
        otp: otpInput.trim(),
        ...(isCodOrder ? { codCollectedAmountInr: expectedCod } : {}),
        ...(proofUrl ? { proofImageUrl: proofUrl } : {}),
      });
      stopLiveGpsSharing();
      Alert.alert(
        'Delivery Completed',
        isCodOrder
          ? `OTP verified & COD ${formatInr(expectedCod)} recorded. Live GPS stopped.`
          : 'OTP verified & prepaid UPI order completed. Live GPS stopped.',
      );
    } catch (err) {
      Alert.alert(
        'Completion Failed',
        err instanceof ApiError ? err.message : 'Unable to complete delivery.',
      );
    }
  };

  const handleFailDelivery = async () => {
    if (!del) return;
    if (!failReason.trim()) {
      Alert.alert('Reason Required', 'Please specify why delivery failed.');
      return;
    }
    try {
      await failDelivery.mutateAsync({
        id: del.id,
        reason: failReason.trim(),
      });
      setShowFailBox(false);
      setFailReason('');
      Alert.alert('Recorded', 'Delivery marked as failed.');
    } catch (err) {
      Alert.alert(
        'Update Failed',
        err instanceof ApiError ? err.message : 'Unable to mark failed.',
      );
    }
  };

  const handleToggleLiveLocation = async () => {
    if (!del) return;
    if (liveSharing) {
      stopLiveGpsSharing();
      return;
    }
    setGpsError(null);
    try {
      const servicesEnabled = await Location.hasServicesEnabledAsync();
      if (!servicesEnabled) {
        setGpsError('Device GPS is turned off. Please enable location services.');
        return;
      }
      const perm = await Location.requestForegroundPermissionsAsync();
      if (perm.status !== 'granted') {
        setGpsError(
          'Location permission denied. Enable it in Android Settings to share live ETA.',
        );
        return;
      }

      const sendCoords = async (latitude: number, longitude: number) => {
        try {
          await updateLocation.mutateAsync({
            id: del.id,
            latitude,
            longitude,
            consent: true,
          });
          setLastGpsSentAt(new Date().toLocaleTimeString('en-IN'));
          setGpsError(null);
        } catch (err) {
          setGpsError(
            err instanceof ApiError
              ? `Network sync error: ${err.message}`
              : 'Network disconnected while syncing live GPS.',
          );
        }
      };

      const initial = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });
      await sendCoords(initial.coords.latitude, initial.coords.longitude);

      const sub = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 6000,
          distanceInterval: 10,
        },
        (pos) => {
          void sendCoords(pos.coords.latitude, pos.coords.longitude);
        },
      );
      locationSubRef.current = sub;
      setLiveSharing(true);
    } catch (err) {
      setGpsError(
        err instanceof ApiError
          ? err.message
          : 'Unable to read device GPS coordinates.',
      );
      stopLiveGpsSharing();
    }
  };

  return (
    <SafeAreaView
      edges={['top', 'bottom']}
      style={{ flex: 1, backgroundColor: colors.lightBackground }}
    >
      <ScreenHeader
        title={del?.order.orderNumber ?? 'Delivery Route'}
        subtitle={
          del ? `Assigned ${formatDateShort(del.assignedAt)}` : undefined
        }
        showBack
      />

      {detailQuery.isLoading ? (
        <View style={{ padding: spacing.lg }}>
          <StateView mode="loading" title="Loading Assignment..." />
        </View>
      ) : detailQuery.isError || !del ? (
        <View style={{ padding: spacing.lg }}>
          <StateView
            mode="error"
            title="Could Not Load Assignment"
            actionLabel="Retry"
            onAction={() => void detailQuery.refetch()}
          />
        </View>
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={detailQuery.isRefetching}
              onRefresh={() => void detailQuery.refetch()}
            />
          }
          contentContainerStyle={{
            padding: spacing.lg,
            paddingBottom: spacing['4xl'],
            gap: spacing.lg,
          }}
        >
          <FarmoraCard variant="cream" style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Assignment Status
              </Text>
              <FarmoraBadge
                label={getDeliveryStatusMeta(del.status).label}
                tone={getDeliveryStatusMeta(del.status).tone}
              />
            </View>
            <View style={styles.rowBetween}>
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                Exact COD to Collect (Locked)
              </Text>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.lg,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {formatInr(del.order.totalInr)}
              </Text>
            </View>
            <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
              Delivery Fee Payout on Completion: {formatInr(del.order.deliveryFeeInr)}
            </Text>
            {del.failureReason ? (
              <Text style={{ color: colors.danger, fontSize: typography.fontSize.xs }}>
                Failure Reason: {del.failureReason}
              </Text>
            ) : null}
          </FarmoraCard>

          {routeQuery.data ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <View style={styles.rowBetween}>
                <Text
                  style={{
                    color: colors.forestGreen,
                    fontSize: typography.fontSize.base,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Multi-Stop Route &amp; ETA
                </Text>
                <FarmoraBadge
                  label={routeQuery.data.route.provider.toUpperCase()}
                  tone="sage"
                />
              </View>
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                {routeQuery.data.stops.length} farm pickup(s) → Customer drop-off
                {routeQuery.data.route.distanceKm !== null
                  ? ` · ${routeQuery.data.route.distanceKm} km`
                  : ''}
                {routeQuery.data.route.estimatedMinutes !== null
                  ? ` · ~${routeQuery.data.route.estimatedMinutes} mins`
                  : ''}
              </Text>
              <DeliveryTrackingMap
                stops={routeQuery.data.stops}
                destination={routeQuery.data.destination}
                partnerLocation={routeQuery.data.partnerLocation}
                routePolyline={routeQuery.data.route.routePolyline}
                distanceKm={routeQuery.data.route.distanceKm}
                estimatedMinutes={routeQuery.data.route.estimatedMinutes}
                directionsUrl={routeQuery.data.route.directionsUrl}
                isLiveTrackingActive={!isTerminalDelivery}
                isRefreshing={routeQuery.isFetching}
                onRefresh={() => void routeQuery.refetch()}
                height={220}
              />
              {routeQuery.data.route.directionsUrl ? (
                <FarmoraButton
                  label="Open Multi-Stop Navigation"
                  variant="outline"
                  onPress={() =>
                    void Linking.openURL(routeQuery.data.route.directionsUrl!)
                  }
                />
              ) : null}
              {!isTerminalDelivery ? (
                <View style={{ gap: 6 }}>
                  <FarmoraButton
                    label={
                      liveSharing
                        ? 'Stop Live GPS Sharing'
                        : 'Start Auto Live GPS Sharing (6s)'
                    }
                    variant={liveSharing ? 'outline' : 'secondary'}
                    loading={updateLocation.isPending && !liveSharing}
                    onPress={() => void handleToggleLiveLocation()}
                  />
                  {liveSharing && lastGpsSentAt ? (
                    <Text
                      style={{
                        color: colors.primaryGreen,
                        fontSize: typography.fontSize.xs,
                        textAlign: 'center',
                        fontWeight: '600',
                      }}
                    >
                      Live GPS active · Last synced at {lastGpsSentAt}
                    </Text>
                  ) : null}
                  {gpsError ? (
                    <Text
                      style={{
                        color: colors.danger,
                        fontSize: typography.fontSize.xs,
                        textAlign: 'center',
                      }}
                    >
                      {gpsError}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </FarmoraCard>
          ) : null}

          {del.status === 'ASSIGNED' ? (
            <FarmoraCard style={{ gap: spacing.sm }}>
              <FarmoraButton
                label="Accept Delivery Assignment"
                loading={acceptAssignment.isPending}
                onPress={() => void handleAccept()}
              />
              {showRejectBox ? (
                <>
                  <FarmoraInput
                    label="Rejection Reason (Mandatory)"
                    value={rejectReason}
                    onChangeText={setRejectReason}
                    placeholder="Vehicle breakdown or outside active route"
                  />
                  <FarmoraButton
                    label="Confirm Rejection"
                    variant="outline"
                    loading={rejectAssignment.isPending}
                    onPress={() => void handleReject()}
                  />
                  <FarmoraButton
                    label="Cancel"
                    variant="secondary"
                    onPress={() => setShowRejectBox(false)}
                  />
                </>
              ) : (
                <FarmoraButton
                  label="Reject Assignment"
                  variant="outline"
                  onPress={() => setShowRejectBox(true)}
                />
              )}
            </FarmoraCard>
          ) : null}

          <View style={{ gap: spacing.sm }}>
            <Text
              style={{
                color: colors.forestGreen,
                fontSize: typography.fontSize.lg,
                fontWeight: typography.fontWeight.bold,
              }}
            >
              Farm Pickup Stops ({del.pickupStops.length})
            </Text>

            {del.pickupStops.map((stop) => {
              const meta = getPickupStopStatusMeta(stop.status);
              const farmPhone =
                stop.farmPhoneSnapshot ?? stop.farmerOrder.farmer.user.phone;
              const itemsText =
                stop.pickedUpItemsSummary ||
                stop.farmerOrder.items
                  .map(
                    (i) =>
                      `${i.produceNameSnapshot} (${formatQuantity(i.quantity, i.unitSnapshot)})`,
                  )
                  .join(', ');

              return (
                <FarmoraCard key={stop.id} style={{ gap: spacing.sm }}>
                  <View style={styles.rowBetween}>
                    <Text
                      style={{
                        color: colors.forestGreen,
                        fontWeight: typography.fontWeight.bold,
                        flex: 1,
                      }}
                    >
                      Stop #{stop.stopSequence}: {stop.farmNameSnapshot}
                    </Text>
                    <FarmoraBadge label={meta.label} tone={meta.tone} />
                  </View>

                  <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                    {stop.farmAddressSnapshot ??
                      `${stop.farmerOrder.farmer.locationName}, ${stop.farmerOrder.farmer.city}`}
                  </Text>

                  <Text style={{ color: colors.darkText, fontSize: typography.fontSize.xs }}>
                    Items: {itemsText}
                  </Text>

                  <View style={styles.rowBetween}>
                    <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                      Farmer Order: {stop.farmerOrder.status}
                    </Text>
                    {farmPhone ? (
                      <Pressable onPress={() => handleCallPhone(farmPhone)}>
                        <Text
                          style={{
                            color: colors.primaryGreen,
                            fontSize: typography.fontSize.xs,
                            fontWeight: typography.fontWeight.bold,
                          }}
                        >
                          Call Farm ({farmPhone})
                        </Text>
                      </Pressable>
                    ) : null}
                  </View>

                  {(del.status === 'ACCEPTED' ||
                    del.status === 'PICKUP_IN_PROGRESS') &&
                  stop.status !== 'PICKED_UP' &&
                  stop.status !== 'SKIPPED' ? (
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {stop.status === 'PENDING' ? (
                        <View style={{ flex: 1 }}>
                          <FarmoraButton
                            label="Mark Arrived"
                            variant="secondary"
                            loading={updatePickupStop.isPending}
                            onPress={() =>
                              void handleStopUpdate(stop.id, 'ARRIVED')
                            }
                          />
                        </View>
                      ) : null}
                      <View style={{ flex: 1 }}>
                        <FarmoraButton
                          label="Confirm Pickup"
                          loading={updatePickupStop.isPending}
                          onPress={() =>
                            void handleStopUpdate(
                              stop.id,
                              'PICKED_UP',
                              itemsText,
                            )
                          }
                        />
                      </View>
                    </View>
                  ) : null}
                </FarmoraCard>
              );
            })}

            {(del.status === 'ACCEPTED' ||
              del.status === 'PICKUP_IN_PROGRESS' ||
              del.status === 'PICKED_UP') ? (
              <FarmoraButton
                label="Complete Pickups & Start Delivery (Generate OTP)"
                loading={startCustomerDelivery.isPending}
                disabled={!allStopsCollected}
                onPress={() => void handleStartDelivery()}
              />
            ) : null}
          </View>

          <FarmoraCard style={{ gap: spacing.sm }}>
            <View style={styles.rowBetween}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                Customer Drop-off Details
              </Text>
              <Pressable
                onPress={() =>
                  handleCallPhone(
                    del.order.shippingPhone ?? del.order.customer.phone,
                  )
                }
              >
                <Text
                  style={{
                    color: colors.primaryGreen,
                    fontSize: typography.fontSize.xs,
                    fontWeight: typography.fontWeight.bold,
                  }}
                >
                  Call Customer
                </Text>
              </Pressable>
            </View>
            <Text style={{ color: colors.darkText, fontWeight: '600' }}>
              {del.order.shippingRecipientName ?? del.order.customer.fullName} (
              {del.order.shippingLabel})
            </Text>
            <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
              {del.order.shippingStreet}, {del.order.shippingCity},{' '}
              {del.order.shippingState} - {del.order.shippingPostalCode}
            </Text>
            {del.order.notes ? (
              <Text style={{ color: '#757575', fontSize: typography.fontSize.xs }}>
                Instructions: {del.order.notes}
              </Text>
            ) : null}
          </FarmoraCard>

          {(del.status === 'OUT_FOR_DELIVERY' || del.status === 'IN_TRANSIT') ? (
            <FarmoraCard variant="cream" style={{ gap: spacing.md }}>
              <Text
                style={{
                  color: colors.forestGreen,
                  fontSize: typography.fontSize.base,
                  fontWeight: typography.fontWeight.bold,
                }}
              >
                {del.order.payments[del.order.payments.length - 1]?.method === 'UPI'
                  ? 'Confirm Prepaid UPI Delivery'
                  : 'Confirm Delivery & Collect COD'}
              </Text>
              <FarmoraInput
                label="Customer 6-Digit OTP"
                value={otpInput}
                onChangeText={(text) =>
                  setOtpInput(text.replace(/[^0-9]/g, '').slice(0, 6))
                }
                keyboardType="number-pad"
                maxLength={6}
                placeholder="Enter OTP shared by customer"
              />
              {del.order.payments[del.order.payments.length - 1]?.method === 'UPI' ? (
                <Text style={{ color: colors.primaryGreen, fontSize: typography.fontSize.sm, fontWeight: '600' }}>
                  Prepaid via UPI ({del.order.payments[del.order.payments.length - 1]?.status}) · No cash collection needed
                </Text>
              ) : (
                <Text style={{ color: colors.darkText, fontSize: typography.fontSize.sm }}>
                  Cash to Collect: {formatInr(del.order.totalInr)} (exact order total)
                </Text>
              )}
              <FarmoraButton
                label={proofUrl ? 'Proof Photo Uploaded ✓' : 'Capture Proof Photo (Optional)'}
                variant="secondary"
                loading={uploadingProof}
                onPress={() => void handleUploadProof()}
              />
              <FarmoraButton
                label={
                  del.order.payments[del.order.payments.length - 1]?.method === 'UPI'
                    ? 'Verify OTP & Complete Delivery'
                    : `Verify OTP & Collect ${formatInr(del.order.totalInr)}`
                }
                loading={completeDelivery.isPending}
                onPress={() => void handleCompleteDelivery()}
              />

              {showFailBox ? (
                <>
                  <FarmoraInput
                    label="Failure Reason (Mandatory)"
                    value={failReason}
                    onChangeText={setFailReason}
                    placeholder="Customer unreachable or door closed"
                  />
                  <FarmoraButton
                    label="Confirm Delivery Failed"
                    variant="outline"
                    loading={failDelivery.isPending}
                    onPress={() => void handleFailDelivery()}
                  />
                </>
              ) : (
                <FarmoraButton
                  label="Report Delivery Failed"
                  variant="outline"
                  onPress={() => setShowFailBox(true)}
                />
              )}
            </FarmoraCard>
          ) : null}
        </ScrollView>
      )}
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
