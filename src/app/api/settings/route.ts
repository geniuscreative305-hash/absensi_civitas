import { NextResponse } from "next/server";
import { getGeofenceSettings } from "@/lib/geo";

export async function GET() {
  const settings = await getGeofenceSettings();
  return NextResponse.json({ success: true, settings });
}

