import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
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
  routePolyline?: Array<{ latitude: number; longitude: number }>;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  directionsUrl: string | null;
  isLiveTrackingActive: boolean;
  isRefreshing?: boolean;
  onRefresh?: () => void;
  height?: number;
}

export function DeliveryTrackingMap({
  stops,
  distanceKm,
  estimatedMinutes,
  directionsUrl,
  isLiveTrackingActive,
  partnerLocation,
}: TrackingMapProps) {
  const { colors, radii } = FarmoraTheme;

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.cream,
          borderColor: colors.sageGreen,
          borderRadius: radii.lg,
        },
      ]}
    >
      <Ionicons name="map-outline" size={30} color={colors.forestGreen} />
      <Text style={[styles.title, { color: colors.forestGreen }]}>
        {isLiveTrackingActive && partnerLocation
          ? 'Live Delivery Tracking Active'
          : 'Multi-Farm Delivery Route'}
      </Text>
      <Text style={styles.subtitle}>
        {stops.length} farm stop(s)
        {distanceKm !== null ? ` · ${distanceKm.toFixed(1)} km` : ''}
        {estimatedMinutes !== null ? ` · ~${estimatedMinutes} min ETA` : ''}
      </Text>
      <Text style={styles.hint}>
        Interactive map is available on Android/iOS mobile app.
      </Text>
      {directionsUrl ? (
        <Pressable
          onPress={() => void Linking.openURL(directionsUrl)}
          style={[styles.btn, { backgroundColor: colors.forestGreen }]}
        >
          <Ionicons name="navigate" size={14} color={colors.white} />
          <Text style={styles.btnText}>Open in Google Maps</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12.5,
    color: '#212121',
    fontWeight: '600',
  },
  hint: {
    fontSize: 11.5,
    color: '#757575',
    textAlign: 'center',
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    marginTop: 4,
  },
  btnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
});
