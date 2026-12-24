import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, {
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
  type LatLng,
} from 'react-native-maps';
import { FarmoraTheme } from '@/theme/farmora';
import type { PickupStopStatus } from '@/types/marketplace';

export interface TrackingMapStop {
  stopId: string;
  stopSequence: number;
  status: PickupStopStatus;
  label: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
}

export interface TrackingMapProps {
  stops: TrackingMapStop[];
  destination: {
    label: string;
    customerName?: string;
    addressLabel?: string;
    address: string;
    latitude: number | null;
    longitude: number | null;
    directionsUrl?: string | null;
  };
  partnerLocation: {
    latitude: number;
    longitude: number;
    updatedAt: string | null;
  } | null;
  partnerName?: string;
  routePolyline?: LatLng[];
  distanceKm: number | null;
  estimatedMinutes: number | null;
  directionsUrl: string | null;
  isLiveTrackingActive: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  height?: number;
}

function formatUpdatedAgo(iso?: string | null): string {
  if (!iso) return 'Waiting for GPS';
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 'Updated recently';
  const sec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (sec < 10) return 'Updated just now';
  if (sec < 60) return `Updated ${sec}s ago`;
  const min = Math.round(sec / 60);
  return `Updated ${min}m ago`;
}

export function DeliveryTrackingMap({
  stops,
  destination,
  partnerLocation,
  partnerName,
  routePolyline,
  distanceKm,
  estimatedMinutes,
  directionsUrl,
  isLiveTrackingActive,
  isRefreshing,
  onRefresh,
  height = 310,
}: TrackingMapProps) {
  const mapRef = useRef<MapView | null>(null);
  const { colors, radii } = FarmoraTheme;

  const stopCoords = useMemo(
    () =>
      stops.filter(
        (s): s is TrackingMapStop & { latitude: number; longitude: number } =>
          typeof s.latitude === 'number' && typeof s.longitude === 'number',
      ),
    [stops],
  );

  const destCoord = useMemo<LatLng | null>(
    () =>
      typeof destination.latitude === 'number' &&
      typeof destination.longitude === 'number'
        ? { latitude: destination.latitude, longitude: destination.longitude }
        : null,
    [destination.latitude, destination.longitude],
  );

  const allCoords = useMemo<LatLng[]>(() => {
    const pts: LatLng[] = [];
    if (partnerLocation) {
      pts.push({
        latitude: partnerLocation.latitude,
        longitude: partnerLocation.longitude,
      });
    }
    for (const s of stopCoords) {
      pts.push({ latitude: s.latitude, longitude: s.longitude });
    }
    if (destCoord) {
      pts.push(destCoord);
    }
    return pts;
  }, [partnerLocation, stopCoords, destCoord]);

  const effectivePolyline = useMemo<LatLng[]>(() => {
    if (routePolyline && routePolyline.length >= 2) {
      return routePolyline;
    }
    const pts: LatLng[] = [];
    if (partnerLocation) {
      pts.push({
        latitude: partnerLocation.latitude,
        longitude: partnerLocation.longitude,
      });
    }
    for (const s of stopCoords) {
      if (s.status !== 'PICKED_UP' && s.status !== 'SKIPPED') {
        pts.push({ latitude: s.latitude, longitude: s.longitude });
      }
    }
    if (destCoord) {
      pts.push(destCoord);
    }
    return pts;
  }, [routePolyline, partnerLocation, stopCoords, destCoord]);

  const fitAllBounds = useCallback(() => {
    if (!mapRef.current || allCoords.length === 0) return;
    if (allCoords.length === 1) {
      mapRef.current.animateToRegion(
        {
          latitude: allCoords[0].latitude,
          longitude: allCoords[0].longitude,
          latitudeDelta: 0.03,
          longitudeDelta: 0.03,
        },
        450,
      );
      return;
    }
    mapRef.current.fitToCoordinates(allCoords, {
      edgePadding: { top: 64, right: 52, bottom: 96, left: 52 },
      animated: true,
    });
  }, [allCoords]);

  const recenterOnRider = useCallback(() => {
    if (!mapRef.current) return;
    if (partnerLocation) {
      mapRef.current.animateToRegion(
        {
          latitude: partnerLocation.latitude,
          longitude: partnerLocation.longitude,
          latitudeDelta: 0.018,
          longitudeDelta: 0.018,
        },
        450,
      );
      return;
    }
    fitAllBounds();
  }, [partnerLocation, fitAllBounds]);

  useEffect(() => {
    const timer = setTimeout(() => fitAllBounds(), 260);
    return () => clearTimeout(timer);
  }, [fitAllBounds]);

  const customerNavUrl =
    destination.directionsUrl ??
    (destCoord
      ? `https://www.google.com/maps/dir/?api=1&destination=${destCoord.latitude},${destCoord.longitude}&travelmode=driving`
      : `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(destination.address)}&travelmode=driving`);

  const destCalloutTitle = destination.customerName
    ? `${destination.customerName}${destination.addressLabel ? ` (${destination.addressLabel})` : ''}`
    : 'Your Delivery Location';

  if (allCoords.length === 0) {
    return (
      <View
        style={[
          styles.fallbackCard,
          {
            backgroundColor: colors.white,
            borderColor: colors.border,
            borderRadius: radii.lg,
          },
        ]}
      >
        <Ionicons name="map-outline" size={30} color={colors.primaryGreen} />
        <Text style={[styles.fallbackTitle, { color: colors.darkText }]}>
          GPS Coordinates Unavailable
        </Text>
        <Text style={styles.fallbackSubtitle}>
          Live markers appear automatically once farm, rider, or saved delivery address coordinates are available.
        </Text>
        <Pressable
          onPress={() => void Linking.openURL(directionsUrl ?? customerNavUrl)}
          style={[styles.fallbackBtn, { backgroundColor: colors.primaryGreen }]}
        >
          <Ionicons name="navigate" size={14} color={colors.white} />
          <Text style={styles.fallbackBtnText}>Open Destination in Google Maps</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.outerWrap}>
      <View
        style={[
          styles.wrapper,
          {
            height,
            borderRadius: radii.lg,
            borderColor: colors.border,
          },
        ]}
      >
        <MapView
          ref={mapRef}
          provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
          style={StyleSheet.absoluteFill}
          initialRegion={{
            latitude: allCoords[0].latitude,
            longitude: allCoords[0].longitude,
            latitudeDelta: 0.08,
            longitudeDelta: 0.08,
          }}
          showsCompass={false}
          showsScale={false}
          toolbarEnabled={false}
          loadingEnabled
        >
          {effectivePolyline.length >= 2 ? (
            <Polyline
              coordinates={effectivePolyline}
              strokeColor="#0C831F"
              strokeWidth={4}
              lineCap="round"
              lineJoin="round"
            />
          ) : null}

          {/* 1. Farmer Pickup Markers – Green Checkmark */}
          {stopCoords.map((stop) => {
            const picked = stop.status === 'PICKED_UP';
            return (
              <Marker
                key={stop.stopId}
                coordinate={{
                  latitude: stop.latitude,
                  longitude: stop.longitude,
                }}
                title={`Stop ${stop.stopSequence}: ${stop.label}`}
                description={picked ? 'Picked up from farm' : stop.address}
                anchor={{ x: 0.5, y: 1 }}
              >
                <View style={styles.pinWrap}>
                  <View
                    style={[
                      styles.farmLabelPill,
                      {
                        backgroundColor: picked ? '#0C831F' : '#FFFFFF',
                        borderColor: '#0C831F',
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.farmLabelText,
                        { color: picked ? '#FFFFFF' : '#0C831F' },
                      ]}
                    >
                      {stop.label.split(' ').slice(0, 2).join(' ')}
                    </Text>
                  </View>
                  <View style={styles.farmPin}>
                    <Ionicons
                      name={picked ? 'checkmark' : 'leaf'}
                      size={13}
                      color="#FFFFFF"
                    />
                  </View>
                </View>
              </Marker>
            );
          })}

          {/* 2. Customer Destination Marker – Distinct Orange/Yellow Home */}
          {destCoord ? (
            <Marker
              coordinate={destCoord}
              title={destCalloutTitle}
              description={destination.address}
              anchor={{ x: 0.5, y: 1 }}
              zIndex={8}
            >
              <View style={styles.pinWrap}>
                <View style={styles.customerLabelPill}>
                  <Text numberOfLines={1} style={styles.customerLabelText}>
                    Your Delivery Location
                  </Text>
                </View>
                <View style={styles.customerHalo}>
                  <View style={styles.homeMarker}>
                    <Ionicons name="home" size={16} color="#212121" />
                  </View>
                </View>
              </View>
            </Marker>
          ) : null}

          {/* 3. Delivery Partner Marker – Green Scooter (Live GPS) */}
          {partnerLocation ? (
            <Marker
              coordinate={{
                latitude: partnerLocation.latitude,
                longitude: partnerLocation.longitude,
              }}
              title={partnerName ? `${partnerName} (Rider)` : 'Delivery Partner'}
              description={formatUpdatedAgo(partnerLocation.updatedAt)}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={12}
            >
              <View style={styles.riderHalo}>
                <View style={styles.riderMarker}>
                  <MaterialCommunityIcons
                    name="moped"
                    size={18}
                    color="#FFFFFF"
                  />
                </View>
              </View>
            </Marker>
          ) : null}
        </MapView>

        {/* Top-right floating map controls */}
        <View style={styles.controlsCol}>
          <Pressable
            onPress={recenterOnRider}
            style={styles.controlBtn}
            accessibilityLabel="Recenter on delivery partner"
          >
            <MaterialCommunityIcons
              name={partnerLocation ? 'crosshairs-gps' : 'crosshairs'}
              size={18}
              color="#0C831F"
            />
          </Pressable>
          <Pressable
            onPress={fitAllBounds}
            style={styles.controlBtn}
            accessibilityLabel="Show all three locations"
          >
            <Ionicons name="expand-outline" size={17} color="#212121" />
          </Pressable>
          {onRefresh ? (
            <Pressable
              onPress={onRefresh}
              style={styles.controlBtn}
              accessibilityLabel="Refresh live location"
            >
              <Ionicons
                name={isRefreshing ? 'sync-circle' : 'refresh'}
                size={18}
                color="#0C831F"
              />
            </Pressable>
          ) : null}
        </View>

        {/* Top-left live pill */}
        <View style={styles.liveBadge}>
          <View
            style={[
              styles.liveDot,
              {
                backgroundColor:
                  isLiveTrackingActive && partnerLocation
                    ? '#4ADE80'
                    : '#F8CB46',
              },
            ]}
          />
          <Text style={styles.liveBadgeText}>
            {!isLiveTrackingActive
              ? 'Tracking Ended'
              : partnerLocation
                ? 'LIVE GPS'
                : 'AWAITING GPS'}
          </Text>
        </View>

        {/* Bottom floating ETA & Distance card */}
        <View style={styles.etaCard}>
          <View style={styles.etaStatCol}>
            <Text style={styles.etaLabel}>ETA</Text>
            <Text style={styles.etaValue}>
              {estimatedMinutes !== null ? `~${estimatedMinutes} min` : 'Calculating'}
            </Text>
          </View>
          <View style={styles.etaDivider} />
          <View style={styles.etaStatCol}>
            <Text style={styles.etaLabel}>REMAINING</Text>
            <Text style={styles.etaValue}>
              {distanceKm !== null ? `${distanceKm.toFixed(1)} km` : '—'}
            </Text>
          </View>
          <View style={styles.etaDivider} />
          <View style={[styles.etaStatCol, { flex: 1.3 }]}>
            <Text style={styles.etaLabel}>UPDATED</Text>
            <Text numberOfLines={1} style={styles.etaUpdated}>
              {isLiveTrackingActive
                ? formatUpdatedAgo(partnerLocation?.updatedAt)
                : 'Trip complete'}
            </Text>
          </View>
        </View>
      </View>

      {/* Three-Location Legend */}
      <View style={styles.legendBar}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#0C831F' }]}>
            <Ionicons name="checkmark" size={9} color="#FFFFFF" />
          </View>
          <Text style={styles.legendText}>Farmer Pickup</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#0C831F' }]}>
            <MaterialCommunityIcons name="moped" size={9} color="#FFFFFF" />
          </View>
          <Text style={styles.legendText}>Rider (Live)</Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: '#F59E0B' }]}>
            <Ionicons name="home" size={9} color="#212121" />
          </View>
          <Text style={styles.legendText}>Your Location</Text>
        </View>
      </View>

      {/* Separate Navigate to Customer Destination Button */}
      <Pressable
        onPress={() => void Linking.openURL(customerNavUrl)}
        style={styles.navDestBtn}
        accessibilityLabel="Navigate to customer destination in Google Maps"
      >
        <Ionicons name="navigate" size={15} color="#FFFFFF" />
        <Text style={styles.navDestText}>
          Navigate to Delivery Destination (Google Maps)
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    gap: 8,
  },
  wrapper: {
    width: '100%',
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
    backgroundColor: '#E8F5E9',
  },
  controlsCol: {
    position: 'absolute',
    top: 12,
    right: 12,
    gap: 8,
  },
  controlBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E5E5',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
  },
  liveBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(12, 131, 31, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  liveBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  etaCard: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    paddingVertical: 8,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  etaStatCol: {
    flex: 1,
    alignItems: 'center',
  },
  etaDivider: {
    width: 1,
    height: 24,
    backgroundColor: '#E5E5E5',
    marginHorizontal: 6,
  },
  etaLabel: {
    color: '#757575',
    fontSize: 9.5,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  etaValue: {
    color: '#0C831F',
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 1,
  },
  etaUpdated: {
    color: '#212121',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  pinWrap: {
    alignItems: 'center',
    gap: 2,
  },
  farmLabelPill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    maxWidth: 105,
  },
  farmLabelText: {
    fontSize: 9.5,
    fontWeight: '700',
  },
  farmPin: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0C831F',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  customerLabelPill: {
    backgroundColor: '#F8CB46',
    borderColor: '#F59E0B',
    borderWidth: 1,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  customerLabelText: {
    color: '#212121',
    fontSize: 9.5,
    fontWeight: '800',
  },
  customerHalo: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(248, 203, 70, 0.38)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeMarker: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F59E0B',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  riderHalo: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(12, 131, 31, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  riderMarker: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#0C831F',
    borderWidth: 2.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 5,
  },
  legendBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E5E5E5',
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  legendText: {
    color: '#212121',
    fontSize: 11,
    fontWeight: '600',
  },
  navDestBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: '#0C831F',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    minHeight: 44,
  },
  navDestText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  fallbackCard: {
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  fallbackTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  fallbackSubtitle: {
    fontSize: 12,
    color: '#757575',
    textAlign: 'center',
  },
  fallbackBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
    marginTop: 4,
  },
  fallbackBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
