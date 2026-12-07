import { NextResponse } from "next/server";
import { and, asc, eq, ilike, or, sql } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  getSessionUser,
  hashPassword,
  isValidEmail,
  isValidUsername,
  normalizeEmail,
  normalizeUsername,
  toPublicUser,
} from "@/lib/auth";
import { generateNextUserId } from "@/lib/id";
import { VALID_ROLES, type AdminUserStats, type UserRole } from "@/lib/types";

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
    const q = String(searchParams.get("q") ?? "").trim();
    const roleFilter = String(searchParams.get("role") ?? "").trim();
    const page = Math.max(
      1,
      Number.parseInt(searchParams.get("page") ?? "1", 10) || 1,
    );
    const limit = Math.min(
      100,
      Math.max(1, Number.parseInt(searchParams.get("limit") ?? "20", 10) || 20),
    );
    const offset = (page - 1) * limit;

    const db = getDb();

    // Hitung statistik role dari seluruh pengguna
    const roleSummary = await db
      .select({
        role: users.role,
        cnt: sql<number>`count(*)::int`,
      })
      .from(users)
      .groupBy(users.role);

    const stats: AdminUserStats = {
      total: 0,
      dosen: 0,
      staff: 0,
      pimpinan: 0,
      admin: 0,
    };

    for (const row of roleSummary) {
      const c = Number(row.cnt || 0);
      stats.total += c;
      const rl = row.role.toLowerCase();
      if (rl === "dosen") stats.dosen += c;
      else if (rl === "staff") stats.staff += c;
      else if (rl === "pimpinan") stats.pimpinan += c;
      else if (rl === "admin") stats.admin += c;
    }

    const conditions = [];
    if (roleFilter && roleFilter.toLowerCase() !== "semua") {
      conditions.push(eq(users.role, roleFilter));
    }
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(users.nama, pattern),
          ilike(users.username, pattern),
          ilike(users.email, pattern),
          ilike(users.id, pattern),
          ilike(users.role, pattern),
        ),
      );
    }

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

    const [countRow] = await db
      .select({ cnt: sql<number>`count(*)::int` })
      .from(users)
      .where(whereClause);

    const filteredTotal = Number(countRow?.cnt ?? 0);
    const totalPages = Math.max(1, Math.ceil(filteredTotal / limit));

    const list = await db
      .select()
      .from(users)
      .where(whereClause)
      .orderBy(asc(users.id))
      .limit(limit)
      .offset(offset);

    return NextResponse.json({
      success: true,
      stats,
      users: list.map(toPublicUser),
      total: filteredTotal,
      page,
      totalPages,
    });
  } catch (err) {
    console.error("GET /api/admin/users error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal memuat daftar pengguna." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  try {
    const admin = await getSessionUser("admin");
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak. Khusus Administrator." },
        { status: 401 },
      );
    }

    const body = (await request.json()) as {
      username?: string;
      nama?: string;
      email?: string | null;
      password?: string;
      role?: string;
    };

    const username = normalizeUsername(String(body.username ?? ""));
    const nama = String(body.nama ?? "").trim();
    const email = normalizeEmail(body.email);
    const password = String(body.password ?? "").trim();
    const roleRaw = String(body.role ?? "Dosen").trim();
    const matchedRole = VALID_ROLES.find(
      (r) => r.toLowerCase() === roleRaw.toLowerCase(),
    ) as UserRole | undefined;

    if (!isValidUsername(username)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Username wajib 3-40 karakter huruf kecil, angka, titik, garis bawah, atau tanda hubung tanpa spasi.",
        },
        { status: 400 },
      );
    }

    if (!nama || nama.length < 2) {
      return NextResponse.json(
        { success: false, message: "Nama lengkap wajib diisi." },
        { status: 400 },
      );
    }

    if (email && !isValidEmail(email)) {
      return NextResponse.json(
        { success: false, message: "Format email tidak valid." },
        { status: 400 },
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { success: false, message: "Password minimal 6 karakter." },
        { status: 400 },
      );
    }

    if (!matchedRole) {
      return NextResponse.json(
        { success: false, message: "Peran pengguna tidak valid." },
        { status: 400 },
      );
    }

    const db = getDb();
    const dupUser = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);
    if (dupUser.length > 0) {
      return NextResponse.json(
        { success: false, message: `Username "${username}" sudah dipakai.` },
        { status: 409 },
      );
    }

    if (email) {
      const dupEmail = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (dupEmail.length > 0) {
        return NextResponse.json(
          { success: false, message: `Email "${email}" sudah dipakai.` },
          { status: 409 },
        );
      }
    }

    const nextId = await generateNextUserId(db);
    const passwordHash = await hashPassword(password);

    const [created] = await db
      .insert(users)
      .values({
        id: nextId,
        username,
        nama,
        email,
        passwordHash,
        role: matchedRole,
        fotoProfil: null,
      })
      .returning();

    return NextResponse.json(
      {
        success: true,
        message: `Akun ${created.nama} (${created.username}) berhasil ditambahkan.`,
        user: toPublicUser(created),
      },
      { status: 201 },
    );
  } catch (err) {
    console.error("POST /api/admin/users error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal menambahkan akun baru." },
      { status: 500 },
    );
  }
}

