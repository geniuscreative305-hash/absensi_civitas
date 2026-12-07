import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { users } from "../src/db/schema";
import { hashPassword, normalizeUsername } from "../src/lib/auth";

async function main() {
  const rawUsername = process.env.ADMIN_USERNAME?.trim();
  const rawPassword = process.env.ADMIN_PASSWORD?.trim();

  if (!rawUsername || !rawPassword) {
    throw new Error(
      "ADMIN_USERNAME dan ADMIN_PASSWORD wajib diisi di .env.local sebelum menjalankan db:seed-admin.",
    );
  }

  const username = normalizeUsername(rawUsername);
  const passwordHash = await hashPassword(rawPassword);
  const db = getDb();

  const existingById = await db
    .select()
    .from(users)
    .where(eq(users.id, "USR-0001"))
    .limit(1);

  if (existingById.length > 0) {
    await db
      .update(users)
      .set({
        username,
        passwordHash,
        role: "Admin",
        updatedAt: new Date(),
      })
      .where(eq(users.id, "USR-0001"));
    console.log(
      `Akun Administrator (USR-0001) diperbarui: username="${username}".`,
    );
    return;
  }

  await db
    .insert(users)
    .values({
      id: "USR-0001",
      username,
      nama: "Administrator",
      email: "admin@alfarabi.ac.id",
      passwordHash,
      role: "Admin",
      fotoProfil: null,
    })
    .onConflictDoUpdate({
      target: users.username,
      set: {
        passwordHash,
        role: "Admin",
        updatedAt: new Date(),
      },
    });

  console.log(
    `Akun Administrator berhasil dibuat: id="USR-0001", username="${username}".`,
  );
}

main().catch((err) => {
  console.error("Gagal menjalankan seed admin:", err);
  process.exit(1);
});

