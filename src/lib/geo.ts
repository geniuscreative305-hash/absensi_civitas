import { getDb } from "@/db";
import { settings } from "@/db/schema";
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

export async function getGeofenceSettings(): Promise<GeofenceSettings> {
  try {
    const db = getDb();
    const rows = await db.select().from(settings);
    const result: GeofenceSettings = { ...DEFAULT_GEOFENCE };

    for (const row of rows) {
      const key = row.key.trim().toUpperCase();
      const val = row.value.trim();
      if (key === "LAT") result.lat = parseCoordinate(val, DEFAULT_GEOFENCE.lat);
      if (key === "LNG") result.lng = parseCoordinate(val, DEFAULT_GEOFENCE.lng);
      if (key === "RADIUS") {
        const parsed = Number.parseInt(val, 10);
        if (Number.isFinite(parsed) && parsed > 0) result.radius = parsed;
      }
      if (key === "GEOFENCE_ACTIVE") {
        result.isActive = val.toUpperCase() === "TRUE";
      }
    }

    return result;
  } catch {
    return { ...DEFAULT_GEOFENCE };
  }
}

