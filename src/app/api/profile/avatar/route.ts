import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users } from "@/db/schema";
import {
  getSessionUser,
  toPublicUser,
  type SessionScope,
} from "@/lib/auth";
import { deleteBlobIfOwned, uploadProfileAvatarToBlob } from "@/lib/blob";

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const scopeRaw = String(formData.get("scope") ?? "civitas");
    const scope: SessionScope = scopeRaw === "admin" ? "admin" : "civitas";

    const sessionUser = await getSessionUser(scope);
    if (!sessionUser) {
      return NextResponse.json(
        { success: false, message: "Sesi login tidak ditemukan." },
        { status: 401 },
      );
    }

    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, message: "File foto profil tidak ditemukan." },
        { status: 400 },
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const oldAvatarUrl = sessionUser.fotoProfil;

    const newUrl = await uploadProfileAvatarToBlob(
      sessionUser.id,
      buffer,
      file.type || "image/webp",
    );

    const db = getDb();
    let updated;
    try {
      const [row] = await db
        .update(users)
        .set({
          fotoProfil: newUrl,
          updatedAt: new Date(),
        })
        .where(eq(users.id, sessionUser.id))
        .returning();
      updated = row;
    } catch (dbErr) {
      await deleteBlobIfOwned(newUrl);
      throw dbErr;
    }

    if (oldAvatarUrl && oldAvatarUrl !== newUrl) {
      await deleteBlobIfOwned(oldAvatarUrl);
    }

    return NextResponse.json({
      success: true,
      message: "Foto profil berhasil diperbarui.",
      fotoProfil: newUrl,
      user: toPublicUser(updated),
    });
  } catch (err) {
    console.error("POST /api/profile/avatar error:", err);
    const message =
      err instanceof Error
        ? err.message
        : "Gagal mengunggah foto profil ke Vercel Blob.";
    return NextResponse.json({ success: false, message }, { status: 500 });
  }
}

