import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  createSessionCookie,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";
import { CIVITAS_ROLES } from "@/lib/types";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      identifier?: string;
      password?: string;
      role?: string;
    };

    const rawId = String(body.identifier ?? "").trim().toLowerCase();
    const rawPass = String(body.password ?? "").trim();
    const selectedRole = String(body.role ?? "").trim();

    if (!rawId || !rawPass) {
      return NextResponse.json(
        { success: false, message: "Isi username atau email dan password." },
        { status: 400 },
      );
    }

    if (
      selectedRole &&
      !CIVITAS_ROLES.some(
        (r) => r.toLowerCase() === selectedRole.toLowerCase(),
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          message: "Halaman ini hanya untuk Pimpinan, Dosen, dan Staff.",
        },
        { status: 403 },
      );
    }

    const db = getDb();
    const found = await db
      .select()
      .from(users)
      .where(or(eq(users.username, rawId), eq(users.email, rawId)))
      .limit(1);

    const user = found[0];
    if (!user) {
      return NextResponse.json(
        { success: false, message: "Username/Email atau password salah." },
        { status: 401 },
      );
    }

    const validPass = await verifyPassword(rawPass, user.passwordHash);
    if (!validPass) {
      return NextResponse.json(
        { success: false, message: "Username/Email atau password salah." },
        { status: 401 },
      );
    }

    if (user.role.toLowerCase() === "admin") {
      return NextResponse.json(
        {
          success: false,
          message: "Akun Admin tidak masuk dari sini. Gunakan halaman /admin.",
        },
        { status: 403 },
      );
    }

    if (
      selectedRole &&
      user.role.toLowerCase() !== selectedRole.toLowerCase()
    ) {
      return NextResponse.json(
        {
          success: false,
          message: `Hak akses tidak cocok. Akun Anda terdaftar sebagai "${user.role}", bukan "${selectedRole}".`,
        },
        { status: 403 },
      );
    }

    await createSessionCookie(user, "civitas");

    return NextResponse.json({
      success: true,
      message: `Login berhasil sebagai ${user.role}.`,
      user: toPublicUser(user),
    });
  } catch (err) {
    console.error("POST /api/auth/login error:", err);
    return NextResponse.json(
      { success: false, message: "Terjadi gangguan pada server saat login." },
      { status: 500 },
    );
  }
}

