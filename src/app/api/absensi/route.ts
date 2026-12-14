import { NextResponse } from "next/server";
import { and, count, desc, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { absensi } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import {
  calculateDistanceMeters,
  getGeofenceSettings,
  parseCoordinate,
} from "@/lib/geo";
import { generateNextAbsensiId } from "@/lib/id";
import {
  getJakartaDateCompact,
  getJakartaDateStr,
  getJakartaTimeStr,
} from "@/lib/time";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser("civitas");
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Sesi login tidak ditemukan." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number.parseInt(searchParams.get("page") ?? "1", 10) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number.parseInt(searchParams.get("limit") ?? "6", 10) || 6),
    );
    const offset = (page - 1) * limit;

    const db = getDb();
    const [totalRow] = await db
      .select({ total: count() })
      .from(absensi)
      .where(eq(absensi.userId, user.id));

    const total = Number(totalRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const rows = await db
      .select()
      .from(absensi)
      .where(eq(absensi.userId, user.id))
      .orderBy(desc(absensi.tanggal), desc(absensi.createdAt))
      .limit(limit)
      .offset(offset);

    return NextResponse.json({
      success: true,
      list: rows.map((r) => ({
        idTransaksi: r.idTransaksi,
        userId: r.userId,
        namaCivitas: r.namaCivitas,
        tanggal: r.tanggal,
        jamMasuk: r.jamMasuk,
        jamPulang: r.jamPulang,
        lokasiMasuk: r.lokasiMasuk,
        lokasiPulang: r.lokasiPulang,
        keterangan: r.keterangan,
        status: r.status,
      })),
      total,
      page,
      totalPages,
    });
  } catch (err) {
    console.error("GET /api/absensi error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal memuat riwayat presensi." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const user = await getSessionUser("civitas");
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Sesi login habis. Silakan masuk ulang." },
        { status: 401 },
      );
    }

    const body = (await request.json()) as {
      type?: string;
      lokasi?: string;
      keterangan?: string;
      selfieConfirmed?: boolean;
    };

    const cleanType = String(body.type ?? "").trim().toUpperCase();
    const cleanLokasi = String(body.lokasi ?? "").trim();
    const rawKeterangan = String(body.keterangan ?? "").trim().slice(0, 200);

    if (cleanType !== "MASUK" && cleanType !== "PULANG") {
      return NextResponse.json(
        { success: false, message: "Jenis presensi tidak valid." },
        { status: 400 },
      );
    }

    if (body.selfieConfirmed !== true) {
      return NextResponse.json(
        {
          success: false,
          message: "Ambil foto selfie terlebih dahulu sebelum mengirim presensi.",
        },
        { status: 400 },
      );
    }

    const geofence = await getGeofenceSettings();
    let isOutsideRadius = false;

    if (geofence.isActive) {
      if (!cleanLokasi || !cleanLokasi.includes(",")) {
        return NextResponse.json(
          {
            success: false,
            message: "Gagal absen. Koordinat GPS belum terdeteksi.",
          },
          { status: 400 },
        );
      }
      const [rawLat, rawLng] = cleanLokasi.split(",");
      const userLat = parseCoordinate(rawLat, Number.NaN);
      const userLng = parseCoordinate(rawLng, Number.NaN);
      if (!Number.isFinite(userLat) || !Number.isFinite(userLng)) {
        return NextResponse.json(
          { success: false, message: "Format koordinat GPS tidak valid." },
          { status: 400 },
        );
      }

      const distance = calculateDistanceMeters(
        userLat,
        userLng,
        geofence.lat,
        geofence.lng,
      );
      if (distance > geofence.radius) {
        isOutsideRadius = true;
      }
    }

    if (cleanType === "MASUK" && isOutsideRadius && rawKeterangan.length < 3) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Anda berada di luar radius kampus. Isi keterangan WFH terlebih dahulu (minimal 3 karakter).",
        },
        { status: 400 },
      );
    }

    const resolvedStatus = isOutsideRadius ? "WFH" : "Hadir";
    const resolvedKeterangan = isOutsideRadius
      ? rawKeterangan
      : rawKeterangan || "Hadir Tepat Waktu";

    const now = new Date();
    const todayStr = getJakartaDateStr(now);
    const todayCompact = getJakartaDateCompact(now);
    const timeStr = getJakartaTimeStr(now);

    const db = getDb();
    const existingRows = await db
      .select()
      .from(absensi)
      .where(and(eq(absensi.userId, user.id), eq(absensi.tanggal, todayStr)))
      .limit(1);

    const existing = existingRows[0];

    if (cleanType === "MASUK") {
      if (existing) {
        return NextResponse.json(
          {
            success: false,
            message: `Anda sudah melakukan Absen Masuk hari ini (${existing.jamMasuk}).`,
          },
          { status: 409 },
        );
      }

      let createdRow = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        const txId = await generateNextAbsensiId(db, todayCompact);
        try {
          const [inserted] = await db
            .insert(absensi)
            .values({
              idTransaksi: txId,
              userId: user.id,
              namaCivitas: user.nama,
              tanggal: todayStr,
              jamMasuk: timeStr,
              jamPulang: null,
              lokasiMasuk: cleanLokasi || null,
              lokasiPulang: null,
              keterangan: resolvedKeterangan,
              status: resolvedStatus,
            })
            .returning();
          createdRow = inserted;
          break;
        } catch (insertErr: unknown) {
          const code =
            typeof insertErr === "object" &&
            insertErr !== null &&
            "code" in insertErr
              ? String((insertErr as { code?: string }).code)
              : "";
          const msg = String(insertErr);
          if (msg.includes("absensi_user_tanggal_uidx")) {
            return NextResponse.json(
              {
                success: false,
                message: "Anda sudah melakukan Absen Masuk hari ini.",
              },
              { status: 409 },
            );
          }
          if (code !== "23505" || attempt === 2) {
            throw insertErr;
          }
        }
      }

      return NextResponse.json({
        success: true,
        message:
          resolvedStatus === "WFH"
            ? "Absen Masuk (WFH) berhasil dicatat."
            : "Absen Masuk berhasil dicatat.",
        data: createdRow
          ? {
              idTransaksi: createdRow.idTransaksi,
              userId: createdRow.userId,
              namaCivitas: createdRow.namaCivitas,
              tanggal: createdRow.tanggal,
              jamMasuk: createdRow.jamMasuk,
              jamPulang: createdRow.jamPulang,
              lokasiMasuk: createdRow.lokasiMasuk,
              lokasiPulang: createdRow.lokasiPulang,
              keterangan: createdRow.keterangan,
              status: createdRow.status,
            }
          : null,
      });
    }

    // PULANG
    if (!existing) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda belum melakukan Absen Masuk hari ini.",
        },
        { status: 400 },
      );
    }

    if (existing.jamPulang) {
      return NextResponse.json(
        {
          success: false,
          message: `Anda sudah melakukan Absen Pulang hari ini (${existing.jamPulang}).`,
        },
        { status: 409 },
      );
    }

    const updatedKeterangan =
      isOutsideRadius && rawKeterangan
        ? `${existing.keterangan} | Pulang: ${rawKeterangan}`.slice(0, 350)
        : existing.keterangan;

    const [updated] = await db
      .update(absensi)
      .set({
        jamPulang: timeStr,
        lokasiPulang: cleanLokasi || existing.lokasiMasuk,
        keterangan: updatedKeterangan,
      })
      .where(eq(absensi.idTransaksi, existing.idTransaksi))
      .returning();

    return NextResponse.json({
      success: true,
      message: "Absen Pulang berhasil dicatat.",
      data: updated
        ? {
            idTransaksi: updated.idTransaksi,
            userId: updated.userId,
            namaCivitas: updated.namaCivitas,
            tanggal: updated.tanggal,
            jamMasuk: updated.jamMasuk,
            jamPulang: updated.jamPulang,
            lokasiMasuk: updated.lokasiMasuk,
            lokasiPulang: updated.lokasiPulang,
            keterangan: updated.keterangan,
            status: updated.status,
          }
        : null,
    });
  } catch (err) {
    console.error("POST /api/absensi error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal mencatat presensi ke server." },
      { status: 500 },
    );
  }
}

