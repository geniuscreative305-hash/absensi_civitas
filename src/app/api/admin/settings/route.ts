import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { settings } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { getGeofenceSettings, parseCoordinate } from "@/lib/geo";

export async function GET() {
  const admin = await getSessionUser("admin");
  if (!admin) {
    return NextResponse.json(
      { success: false, message: "Akses ditolak. Khusus Administrator." },
      { status: 401 },
    );
  }

  const current = await getGeofenceSettings();
  return NextResponse.json({ success: true, settings: current });
}

export async function PUT(request: Request) {
  try {
    const admin = await getSessionUser("admin");
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak. Khusus Administrator." },
        { status: 401 },
      );
    }

    const body = (await request.json()) as {
      lat?: number | string;
      lng?: number | string;
      radius?: number | string;
      isActive?: boolean;
    };

    const lat = parseCoordinate(body.lat, Number.NaN);
    const lng = parseCoordinate(body.lng, Number.NaN);
    const radius = Number.parseInt(String(body.radius ?? ""), 10);
    const isActive = Boolean(body.isActive);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      !Number.isFinite(radius) ||
      radius < 10
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Isi koordinat dan radius (minimal 10 meter) dengan angka valid.",
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const now = new Date();
    const items = [
      { key: "LAT", value: String(lat), description: "Latitude Kampus" },
      { key: "LNG", value: String(lng), description: "Longitude Kampus" },
      {
        key: "RADIUS",
        value: String(radius),
        description: "Radius Maksimal (Meter)",
      },
      {
        key: "GEOFENCE_ACTIVE",
        value: isActive ? "TRUE" : "FALSE",
        description: "Status Geofencing (TRUE/FALSE)",
      },
    ];

    for (const item of items) {
      await db
        .insert(settings)
        .values({
          key: item.key,
          value: item.value,
          description: item.description,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: settings.key,
          set: {
            value: item.value,
            updatedAt: now,
          },
        });
    }

    return NextResponse.json({
      success: true,
      message: "Pengaturan lokasi dan geofencing berhasil disimpan.",
      settings: { lat, lng, radius, isActive },
    });
  } catch (err) {
    console.error("PUT /api/admin/settings error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal menyimpan pengaturan lokasi." },
      { status: 500 },
    );
  }
}

