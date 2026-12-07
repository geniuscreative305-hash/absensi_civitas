import { NextResponse } from "next/server";
import { and, count, desc, gte, ilike, lte } from "drizzle-orm";
import { getDb } from "@/db";
import { absensi } from "@/db/schema";
import { getSessionUser } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const admin = await getSessionUser("admin");
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak. Khusus Administrator." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const startDate = String(searchParams.get("startDate") ?? "").trim();
    const endDate = String(searchParams.get("endDate") ?? "").trim();
    const searchName = String(searchParams.get("searchName") ?? "").trim();
    const exportAll = searchParams.get("exportAll") === "true";

    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") ?? "1", 10) || 1,
    );
    const limit = exportAll
      ? 5000
      : Math.min(
          200,
          Math.max(
            1,
            Number.parseInt(searchParams.get("limit") ?? "50", 10) || 50,
          ),
        );
    const offset = exportAll ? 0 : (page - 1) * limit;

    const conditions = [];
    if (startDate) conditions.push(gte(absensi.tanggal, startDate));
    if (endDate) conditions.push(lte(absensi.tanggal, endDate));
    if (searchName) {
      conditions.push(ilike(absensi.namaCivitas, `%${searchName}%`));
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const db = getDb();

    const [totalRow] = await db
      .select({ total: count() })
      .from(absensi)
      .where(whereClause);

    const total = Number(totalRow?.total ?? 0);
    const totalPages = Math.max(1, Math.ceil(total / limit));

    const rows = await db
      .select()
      .from(absensi)
      .where(whereClause)
      .orderBy(desc(absensi.tanggal), desc(absensi.createdAt))
      .limit(limit)
      .offset(offset);

    const list = rows.map((r) => ({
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
    }));

    // Ringkasan akumulasi per civitas untuk laporan PDF resmi
    const countMap = new Map<string, number>();
    for (const item of list) {
      const key = item.namaCivitas || "Tanpa Nama";
      countMap.set(key, (countMap.get(key) ?? 0) + 1);
    }

    const summary = Array.from(countMap.entries())
      .map(([namaCivitas, jumlahHadir]) => ({ namaCivitas, jumlahHadir }))
      .sort((a, b) => b.jumlahHadir - a.jumlahHadir || a.namaCivitas.localeCompare(b.namaCivitas));

    return NextResponse.json({
      success: true,
      list,
      summary,
      total,
      page,
      totalPages,
    });
  } catch (err) {
    console.error("GET /api/admin/reports error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal memuat rekapitulasi laporan." },
      { status: 500 },
    );
  }
}

