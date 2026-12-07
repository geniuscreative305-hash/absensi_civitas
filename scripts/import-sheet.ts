import fs from "fs";
import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { absensi, settings, users } from "../src/db/schema";
import { hashPassword, normalizeEmail, normalizeUsername } from "../src/lib/auth";
import { isVercelBlobUrl, uploadProfileAvatarToBlob } from "../src/lib/blob";

const SHEET_EXPORT_URL = process.env.GOOGLE_SHEET_EXPORT_URL?.trim() ?? "";

function cellToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === "object") {
    if ("text" in val && typeof val.text === "string") return val.text;
    if ("hyperlink" in val && typeof val.hyperlink === "string")
      return val.hyperlink;
    if ("result" in val) return cellToString(val.result as ExcelJS.CellValue);
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText.map((r) => r.text).join("");
    }
  }
  return String(val);
}

function parseExcelDateToIso(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, "0");
    const d = String(val.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    const ms = Math.round((val - 25569) * 86400 * 1000);
    const dt = new Date(ms);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const s = cellToString(val).trim();
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }
  const slash = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (slash) {
    const p1 = Number.parseInt(slash[1], 10);
    const p2 = Number.parseInt(slash[2], 10);
    const day = p2 > 12 ? p2 : p1;
    const month = p2 > 12 ? p1 : p2;
    return `${slash[3]}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  return s;
}

function parseExcelTime(val: ExcelJS.CellValue): string | null {
  if (val === null || val === undefined) return null;
  if (val instanceof Date) {
    const hh = String(val.getUTCHours()).padStart(2, "0");
    const mm = String(val.getUTCMinutes()).padStart(2, "0");
    const ss = String(val.getUTCSeconds()).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }
  if (typeof val === "number" && Number.isFinite(val)) {
    const frac = val % 1;
    const totalSec = Math.round(frac * 86400);
    const hh = String(Math.floor(totalSec / 3600) % 24).padStart(2, "0");
    const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, "0");
    const ss = String(totalSec % 60).padStart(2, "0");
    return `${hh}:${mm}:${ss}`;
  }

  const s = cellToString(val).trim();
  if (!s || s === "-") return null;
  const timeMatch = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  if (timeMatch) {
    return `${timeMatch[1].padStart(2, "0")}:${timeMatch[2]}:${timeMatch[3] ?? "00"}`;
  }
  return s;
}

function parseDataUrl(
  raw: string,
): { buffer: Buffer; contentType: string } | null {
  const match = raw.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  const contentType =
    match[1].toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : match[1].toLowerCase();
  return {
    buffer: Buffer.from(match[2], "base64"),
    contentType,
  };
}

async function loadWorkbook(fileArg?: string): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();

  if (fileArg && fs.existsSync(fileArg)) {
    console.log(`Membaca file lokal: ${fileArg}`);
    await wb.xlsx.readFile(fileArg);
    return wb;
  }

  if (!SHEET_EXPORT_URL) {
    throw new Error(
      "Berikan path file .xlsx sebagai argumen atau isi GOOGLE_SHEET_EXPORT_URL di .env.local.",
    );
  }

  console.log("Mengunduh data terbaru dari Google Sheet...");
  const res = await fetch(SHEET_EXPORT_URL, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(
      `Gagal mengunduh Google Sheet (HTTP ${res.status}). Pastikan sheet dapat diakses atau kirim path file .xlsx lokal.`,
    );
  }
  const arrayBuf = await res.arrayBuffer();
  await wb.xlsx.load(arrayBuf);
  return wb;
}

async function main() {
  const fileArg = process.argv[2];
  const workbook = await loadWorkbook(fileArg);
  const db = getDb();
  const hasBlobToken = Boolean(process.env.BLOB_READ_WRITE_TOKEN?.trim());
  const envAdminUser = process.env.ADMIN_USERNAME?.trim();
  const envAdminPass = process.env.ADMIN_PASSWORD?.trim();

  // 1. MIGRASI USERS
  const sheetUsers = workbook.getWorksheet("Users");
  if (!sheetUsers) {
    throw new Error('Tab "Users" tidak ditemukan di workbook.');
  }

  let usersInserted = 0;
  let avatarsMigrated = 0;
  let avatarsSkippedNoToken = 0;
  const usedUsernames = new Set<string>();

  for (let r = 2; r <= sheetUsers.rowCount; r++) {
    const row = sheetUsers.getRow(r);
    const id = cellToString(row.getCell(1).value).trim();
    const rawUsername = cellToString(row.getCell(2).value).trim();
    const nama = cellToString(row.getCell(3).value).trim();
    const rawEmail = cellToString(row.getCell(4).value).trim();
    const rawPassword = cellToString(row.getCell(5).value).trim();
    const rawRole = cellToString(row.getCell(6).value).trim() || "Dosen";
    const rawFoto = cellToString(row.getCell(7).value).trim();

    if (!id || !nama) continue;

    // Jika USR-0001 (Admin utama) dan ADMIN_USERNAME/ADMIN_PASSWORD diset di .env.local, gunakan kredensial tersebut
    const isPrimaryAdmin = id === "USR-0001";
    let username = normalizeUsername(
      isPrimaryAdmin && envAdminUser ? envAdminUser : rawUsername || id,
    );
    const effectivePassword =
      isPrimaryAdmin && envAdminPass ? envAdminPass : rawPassword || "alfarabi123";

    // Penanganan konflik duplikat ahmadfauzi: USR-0002 -> ahmadfauzi_pimpinan, USR-0039 tetap ahmadfauzi
    if (id === "USR-0002" && username === "ahmadfauzi") {
      username = "ahmadfauzi_pimpinan";
    }
    if (usedUsernames.has(username)) {
      username = `${username}_${id.toLowerCase().replace(/[^a-z0-9]/g, "")}`;
    }
    usedUsernames.add(username);

    const email = normalizeEmail(rawEmail);
    const roleLower = rawRole.toLowerCase();
    const role =
      roleLower === "admin"
        ? "Admin"
        : roleLower === "pimpinan"
          ? "Pimpinan"
          : roleLower === "staff" || roleLower === "staf"
            ? "Staff"
            : "Dosen";

    const existing = await db
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    let fotoProfil: string | null = existing[0]?.fotoProfil ?? null;
    if (!isVercelBlobUrl(fotoProfil)) {
      if (rawFoto.startsWith("data:image")) {
        if (hasBlobToken) {
          const parsedImg = parseDataUrl(rawFoto);
          if (parsedImg) {
            try {
              fotoProfil = await uploadProfileAvatarToBlob(
                id,
                parsedImg.buffer,
                parsedImg.contentType,
              );
              avatarsMigrated++;
            } catch (err) {
              console.warn(`Gagal unggah avatar ${id}:`, err);
            }
          }
        } else {
          avatarsSkippedNoToken++;
        }
      } else if (rawFoto.startsWith("http")) {
        fotoProfil = rawFoto;
      }
    }

    if (existing.length === 0) {
      const passwordHash = await hashPassword(effectivePassword);
      await db
        .insert(users)
        .values({
          id,
          username,
          nama,
          email,
          passwordHash,
          role,
          fotoProfil,
        })
        .onConflictDoNothing();
      usersInserted++;
    } else if (fotoProfil && fotoProfil !== existing[0].fotoProfil) {
      await db
        .update(users)
        .set({ fotoProfil, updatedAt: new Date() })
        .where(eq(users.id, id));
    }
  }

  // 2. MIGRASI ABSENSI (TANPA FOTO SELFIE)
  const sheetAbsensi = workbook.getWorksheet("Absensi");
  let absensiInserted = 0;

  if (sheetAbsensi) {
    for (let r = 2; r <= sheetAbsensi.rowCount; r++) {
      const row = sheetAbsensi.getRow(r);
      const idTransaksi = cellToString(row.getCell(1).value).trim();
      const userId = cellToString(row.getCell(2).value).trim();
      const namaCivitas = cellToString(row.getCell(3).value).trim();
      const tanggal = parseExcelDateToIso(row.getCell(4).value);
      const jamMasuk = parseExcelTime(row.getCell(5).value) ?? "00:00:00";
      // Kolom 6 (Foto_Masuk) dan Kolom 8 (Foto_Pulang) sengaja tidak diimpor
      const jamPulang = parseExcelTime(row.getCell(7).value);
      const lokasi = cellToString(row.getCell(9).value).trim() || null;
      const keterangan =
        cellToString(row.getCell(10).value).trim() || "Hadir Tepat Waktu";
      const status = cellToString(row.getCell(11).value).trim() || "Hadir";

      if (!idTransaksi || !userId || !tanggal) continue;

      const res = await db
        .insert(absensi)
        .values({
          idTransaksi,
          userId,
          namaCivitas: namaCivitas || userId,
          tanggal,
          jamMasuk,
          jamPulang,
          lokasiMasuk: lokasi,
          lokasiPulang: jamPulang ? lokasi : null,
          keterangan,
          status,
        })
        .onConflictDoNothing()
        .returning({ id: absensi.idTransaksi });

      if (res.length > 0) absensiInserted++;
    }
  }

  // 3. MIGRASI SETTINGS
  const sheetSettings = workbook.getWorksheet("Settings");
  let settingsUpserted = 0;

  if (sheetSettings) {
    for (let r = 2; r <= sheetSettings.rowCount; r++) {
      const row = sheetSettings.getRow(r);
      const key = cellToString(row.getCell(1).value).trim().toUpperCase();
      const value = cellToString(row.getCell(2).value).trim();
      const description = cellToString(row.getCell(3).value).trim() || null;
      if (!key || !value) continue;

      await db
        .insert(settings)
        .values({ key, value, description, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value, description, updatedAt: new Date() },
        });
      settingsUpserted++;
    }
  }

  console.log("\n=== RINGKASAN MIGRASI DATABASE ===");
  console.log(`Users baru ditambahkan   : ${usersInserted}`);
  console.log(`Avatar Base64 ke Blob    : ${avatarsMigrated}`);
  if (avatarsSkippedNoToken > 0) {
    console.log(
      `Avatar dilewati (tanpa BLOB_READ_WRITE_TOKEN): ${avatarsSkippedNoToken}`,
    );
  }
  console.log(`Riwayat Absensi masuk    : ${absensiInserted}`);
  console.log(`Pengaturan Geofencing    : ${settingsUpserted}`);
  console.log("Selesai.");
}

main().catch((err) => {
  console.error("Migrasi gagal:", err);
  process.exit(1);
});

