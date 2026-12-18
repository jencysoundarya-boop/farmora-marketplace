import { Injectable } from '@nestjs/common';

export interface RouteWaypoint {
  label: string;
  address: string;
  latitude?: number | null;
  longitude?: number | null;
}

export interface RouteEstimate {
  provider: string;
  distanceKm: number | null;
  estimatedMinutes: number | null;
  directionsUrl: string | null;
  waypoints: RouteWaypoint[];
}

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
}

function encodePoint(wp: RouteWaypoint): string {
  if (
    wp.latitude !== undefined &&
    wp.latitude !== null &&
    wp.longitude !== undefined &&
    wp.longitude !== null
  ) {
    return `${wp.latitude},${wp.longitude}`;
  }
  return encodeURIComponent(wp.address);
}

@Injectable()
export class MapsProvider {
  get providerName(): string {
    return (process.env.MAPS_PROVIDER ?? 'haversine').trim().toLowerCase();
  }

  async calculateRoute(
    stops: RouteWaypoint[],
    destination: RouteWaypoint,
  ): Promise<RouteEstimate> {
    const waypoints = [...stops, destination];
    const origin = waypoints[0];

    let directionsUrl: string | null = null;
    if (origin && destination) {
      const midStops = stops.slice(1).map(encodePoint);
      const wpQuery =
        midStops.length > 0 ? `&waypoints=${midStops.join('|')}` : '';
      directionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${encodePoint(origin)}&destination=${encodePoint(destination)}${wpQuery}&travelmode=driving`;
    }

    if (
      this.providerName === 'google' &&
      process.env.GOOGLE_MAPS_API_KEY?.trim() &&
      waypoints.length >= 2
    ) {
      try {
        const key = process.env.GOOGLE_MAPS_API_KEY.trim();
        const originParam = encodePoint(waypoints[0]);
        const destParam = encodePoint(waypoints[waypoints.length - 1]);
        const mids = waypoints.slice(1, -1).map(encodePoint);
        const wpParam =
          mids.length > 0 ? `&waypoints=${mids.join('|')}` : '';
        const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${originParam}&destination=${destParam}${wpParam}&key=${key}`;
        const res = await fetch(url);
        if (res.ok) {
          const json = (await res.json()) as {
            status: string;
            routes?: Array<{
              legs: Array<{
                distance?: { value: number };
                duration?: { value: number };
              }>;
            }>;
          };
          const legs = json.routes?.[0]?.legs ?? [];
          if (json.status === 'OK' && legs.length > 0) {
            const totalMeters = legs.reduce(
              (sum, l) => sum + (l.distance?.value ?? 0),
              0,
            );
            const totalSeconds = legs.reduce(
              (sum, l) => sum + (l.duration?.value ?? 0),
              0,
            );
            return {
              provider: 'google',
              distanceKm: Number((totalMeters / 1000).toFixed(2)),
              estimatedMinutes: Math.max(1, Math.round(totalSeconds / 60)),
              directionsUrl,
              waypoints,
            };
          }
        }
      } catch {
        // Fall through cleanly to local Haversine calculation
      }
    }

    const coordPoints = waypoints.filter(
      (w): w is RouteWaypoint & { latitude: number; longitude: number } =>
        typeof w.latitude === 'number' && typeof w.longitude === 'number',
    );

    if (coordPoints.length >= 2) {
      let totalKm = 0;
      for (let i = 1; i < coordPoints.length; i += 1) {
        totalKm += haversineKm(
          coordPoints[i - 1].latitude,
          coordPoints[i - 1].longitude,
          coordPoints[i].latitude,
          coordPoints[i].longitude,
        );
      }
      const roadAdjustedKm = Number((totalKm * 1.25).toFixed(2));
      const estimatedMinutes = Math.max(
        5,
        Math.round((roadAdjustedKm / 26) * 60) + Math.max(0, stops.length - 1) * 8,
      );
      return {
        provider: 'haversine',
        distanceKm: roadAdjustedKm,
        estimatedMinutes,
        directionsUrl,
        waypoints,
      };
    }

    return {
      provider: this.providerName,
      distanceKm: null,
      estimatedMinutes: Math.max(15, stops.length * 15),
      directionsUrl,
      waypoints,
    };
  }
}
