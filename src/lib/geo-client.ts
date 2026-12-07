import type { GeofenceSettings } from "./types";

export const DEFAULT_GEOFENCE: GeofenceSettings = {
  lat: -7.6795781,
  lng: 108.4892786,
  radius: 200,
  isActive: true,
};

export function parseCoordinate(val: unknown, fallback: number): number {
  if (val === null || val === undefined || val === "") return fallback;
  const cleaned = String(val).trim().replace(",", ".");
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

