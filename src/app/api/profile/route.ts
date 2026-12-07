import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  getSessionUser,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  toPublicUser,
  type SessionScope,
} from "@/lib/auth";

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as {
      scope?: string;
      nama?: string;
      email?: string | null;
      password?: string;
    };

    const scope: SessionScope = body.scope === "admin" ? "admin" : "civitas";
    const sessionUser = await getSessionUser(scope);
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, message: "Sesi login tidak ditemukan." },
        { status: 401 },
      );
    }

    const cleanNama = String(body.nama ?? sessionUser.nama).trim();
    const cleanEmail =
      body.email !== undefined
        ? normalizeEmail(body.email)
        : sessionUser.email;
    const rawPass = String(body.password ?? "").trim();

    if (!cleanNama || cleanNama.length < 2) {
      return NextResponse.json(
        { success: false, message: "Nama lengkap minimal 2 karakter." },
        { status: 400 },
      );
    }

    if (cleanEmail && !isValidEmail(cleanEmail)) {
      return NextResponse.json(
        { success: false, message: "Format email tidak valid." },
        { status: 400 },
      );
    }

    if (rawPass && rawPass.length < 6) {
      return NextResponse.json(
        { success: false, message: "Password baru minimal 6 karakter." },
        { status: 400 },
      );
    }

    const db = getDb();
    if (cleanEmail) {
      const clash = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, cleanEmail), ne(users.id, sessionUser.id)))
        .limit(1);
      if (clash.length > 0) {
        return NextResponse.json(
          {
            success: false,
            message: "Email tersebut sudah digunakan oleh akun lain.",
          },
          { status: 409 },
        );
      }
    }

    const updatePayload: Partial<typeof users.$inferInsert> = {
      nama: cleanNama,
      email: cleanEmail,
      updatedAt: new Date(),
    };

    if (rawPass) {
      updatePayload.passwordHash = await hashPassword(rawPass);
    }

    const [updated] = await db
      .update(users)
      .set(updatePayload)
      .where(eq(users.id, sessionUser.id))
      .returning();

    return NextResponse.json({
      success: true,
      message: "Profil berhasil diperbarui.",
      user: toPublicUser(updated),
    });
  } catch (err) {
    console.error("PATCH /api/profile error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal memperbarui profil." },
      { status: 500 },
    );
  }
}

