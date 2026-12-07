import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/db";
import { absensi } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";
import { getJakartaDateStr } from "@/lib/time";

export async function GET() {
  try {
    const user = await getSessionUser("civitas");
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Sesi login tidak ditemukan." },
        { status: 401 },
      );
    }

    const db = getDb();
    const today = getJakartaDateStr();
    const rows = await db
      .select()
      .from(absensi)
      .where(and(eq(absensi.userId, user.id), eq(absensi.tanggal, today)))
      .limit(1);

    const record = rows[0] ?? null;

    return NextResponse.json({
      success: true,
      today,
      data: record
        ? {
            idTransaksi: record.idTransaksi,
            userId: record.userId,
            namaCivitas: record.namaCivitas,
            tanggal: record.tanggal,
            jamMasuk: record.jamMasuk,
            jamPulang: record.jamPulang,
            lokasiMasuk: record.lokasiMasuk,
            lokasiPulang: record.lokasiPulang,
            keterangan: record.keterangan,
            status: record.status,
          }
        : null,
    });
  } catch (err) {
    console.error("GET /api/absensi/today error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal memuat presensi hari ini." },
      { status: 500 },
    );
  }
}

