import { like } from "drizzle-orm";
import type { AppDb } from "@/db";
import { absensi, users } from "@/db/schema";

export async function generateNextUserId(db: AppDb): Promise<string> {
  const rows = await db.select({ id: users.id }).from(users);
  let maxNum = 0;

  for (const row of rows) {
    const match = row.id.match(/^USR-(\d+)$/i);
    if (match) {
      const n = Number.parseInt(match[1], 10);
      if (Number.isFinite(n) && n > maxNum) {
        maxNum = n;
      }
    }
  }

  return `USR-${String(maxNum + 1).padStart(4, "0")}`;
}

export async function generateNextAbsensiId(
  db: AppDb,
  dateCompact: string,
): Promise<string> {
  const prefix = `ABS-${dateCompact}-`;
  const rows = await db
    .select({ idTransaksi: absensi.idTransaksi })
    .from(absensi)
    .where(like(absensi.idTransaksi, `${prefix}%`));

  let maxNum = 0;
  for (const row of rows) {
    const seqPart = row.idTransaksi.slice(prefix.length);
    const n = Number.parseInt(seqPart, 10);
    if (Number.isFinite(n) && n > maxNum) {
      maxNum = n;
    }
  }

  return `${prefix}${String(maxNum + 1).padStart(4, "0")}`;
}

