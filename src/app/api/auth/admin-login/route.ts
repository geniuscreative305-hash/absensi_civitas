import { NextResponse } from "next/server";
import { eq, or } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  createSessionCookie,
  toPublicUser,
  verifyPassword,
} from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      identifier?: string;
      password?: string;
    };

    const rawId = String(body.identifier ?? "").trim().toLowerCase();
    const rawPass = String(body.password ?? "").trim();

    if (!rawId || !rawPass) {
      return NextResponse.json(
        { success: false, message: "Isi username atau email dan password." },
        { status: 400 },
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
        { success: false, message: "Kredensial Admin tidak valid." },
        { status: 401 },
      );
    }

    const validPass = await verifyPassword(rawPass, user.passwordHash);
    if (!validPass) {
      return NextResponse.json(
        { success: false, message: "Kredensial Admin tidak valid." },
        { status: 401 },
      );
    }

    if (user.role.toLowerCase() !== "admin") {
      return NextResponse.json(
        {
          success: false,
          message: "Akses ditolak. Halaman ini khusus untuk Administrator.",
        },
        { status: 403 },
      );
    }

    await createSessionCookie(user, "admin");

    return NextResponse.json({
      success: true,
      message: "Login Administrator berhasil.",
      user: toPublicUser(user),
    });
  } catch (err) {
    console.error("POST /api/auth/admin-login error:", err);
    return NextResponse.json(
      { success: false, message: "Terjadi gangguan pada server saat login." },
      { status: 500 },
    );
  }
}

