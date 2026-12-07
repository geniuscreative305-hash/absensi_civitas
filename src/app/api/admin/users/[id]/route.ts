import { NextResponse } from "next/server";
import { and, eq, ne, sql } from "drizzle-orm";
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
import { deleteBlobIfOwned } from "@/lib/blob";
import { VALID_ROLES, type UserRole } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getSessionUser("admin");
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak. Khusus Administrator." },
        { status: 401 },
      );
    }

    const { id } = await context.params;
    const targetId = decodeURIComponent(id).trim();
    const db = getDb();

    const found = await db
      .select()
      .from(users)
      .where(eq(users.id, targetId))
      .limit(1);
    const target = found[0];
    if (!target) {
      return NextResponse.json(
        { success: false, message: "Akun tidak ditemukan." },
        { status: 404 },
      );
    }

    const body = (await request.json()) as {
      username?: string;
      nama?: string;
      email?: string | null;
      role?: string;
      newPassword?: string;
    };

    const nextUsername =
      body.username !== undefined
        ? normalizeUsername(body.username)
        : target.username;
    const nextNama =
      body.nama !== undefined ? String(body.nama).trim() : target.nama;
    const nextEmail =
      body.email !== undefined ? normalizeEmail(body.email) : target.email;
    const nextPassword = String(body.newPassword ?? "").trim();

    let nextRole = target.role as UserRole;
    if (body.role !== undefined) {
      const matched = VALID_ROLES.find(
        (r) => r.toLowerCase() === String(body.role).trim().toLowerCase(),
      );
      if (!matched) {
        return NextResponse.json(
          { success: false, message: "Peran pengguna tidak valid." },
          { status: 400 },
        );
      }
      nextRole = matched;
    }

    if (!isValidUsername(nextUsername)) {
      return NextResponse.json(
        {
          success: false,
          message:
            "Username wajib 3-40 karakter huruf kecil, angka, titik, garis bawah, atau tanda hubung tanpa spasi.",
        },
        { status: 400 },
      );
    }

    if (!nextNama || nextNama.length < 2) {
      return NextResponse.json(
        { success: false, message: "Nama lengkap minimal 2 karakter." },
        { status: 400 },
      );
    }

    if (nextEmail && !isValidEmail(nextEmail)) {
      return NextResponse.json(
        { success: false, message: "Format email tidak valid." },
        { status: 400 },
      );
    }

    if (nextPassword && nextPassword.length < 6) {
      return NextResponse.json(
        { success: false, message: "Password baru minimal 6 karakter." },
        { status: 400 },
      );
    }

    // Lindungi agar tidak menghapus peran Admin terakhir
    if (target.role === "Admin" && nextRole !== "Admin") {
      const [adminCount] = await db
        .select({ cnt: sql<number>`count(*)::int` })
        .from(users)
        .where(eq(users.role, "Admin"));
      if (Number(adminCount?.cnt ?? 0) <= 1) {
        return NextResponse.json(
          {
            success: false,
            message: "Minimal harus ada satu akun Admin aktif di sistem.",
          },
          { status: 400 },
        );
      }
    }

    const dupUser = await db
      .select({ id: users.id })
      .from(users)
      .where(and(eq(users.username, nextUsername), ne(users.id, targetId)))
      .limit(1);
    if (dupUser.length > 0) {
      return NextResponse.json(
        { success: false, message: `Username "${nextUsername}" sudah dipakai.` },
        { status: 409 },
      );
    }

    if (nextEmail) {
      const dupEmail = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, nextEmail), ne(users.id, targetId)))
        .limit(1);
      if (dupEmail.length > 0) {
        return NextResponse.json(
          { success: false, message: `Email "${nextEmail}" sudah dipakai.` },
          { status: 409 },
        );
      }
    }

    const updateFields: Partial<typeof users.$inferInsert> = {
      username: nextUsername,
      nama: nextNama,
      email: nextEmail,
      role: nextRole,
      updatedAt: new Date(),
    };

    if (nextPassword) {
      updateFields.passwordHash = await hashPassword(nextPassword);
    }

    const [updated] = await db
      .update(users)
      .set(updateFields)
      .where(eq(users.id, targetId))
      .returning();

    return NextResponse.json({
      success: true,
      message: nextPassword
        ? `Data dan password ${updated.nama} berhasil diperbarui.`
        : `Data ${updated.nama} berhasil diperbarui.`,
      user: toPublicUser(updated),
    });
  } catch (err) {
    console.error("PATCH /api/admin/users/[id] error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal memperbarui data akun." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await getSessionUser("admin");
    if (!admin) {
      return NextResponse.json(
        { success: false, message: "Akses ditolak. Khusus Administrator." },
        { status: 401 },
      );
    }

    const { id } = await context.params;
    const targetId = decodeURIComponent(id).trim();

    if (targetId === admin.id) {
      return NextResponse.json(
        {
          success: false,
          message: "Anda tidak dapat menghapus akun Admin yang sedang dipakai login.",
        },
        { status: 400 },
      );
    }

    const db = getDb();
    const found = await db
      .select()
      .from(users)
      .where(eq(users.id, targetId))
      .limit(1);
    const target = found[0];
    if (!target) {
      return NextResponse.json(
        { success: false, message: "Akun tidak ditemukan." },
        { status: 404 },
      );
    }

    await db.delete(users).where(eq(users.id, targetId));
    await deleteBlobIfOwned(target.fotoProfil);

    return NextResponse.json({
      success: true,
      message: `Akun ${target.nama} (${target.username}) berhasil dihapus.`,
    });
  } catch (err) {
    console.error("DELETE /api/admin/users/[id] error:", err);
    return NextResponse.json(
      { success: false, message: "Gagal menghapus akun." },
      { status: 500 },
    );
  }
}

