import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: text("id").primaryKey(),
  username: text("username").notNull().unique(),
  nama: text("nama").notNull(),
  email: text("email").unique(),
  passwordHash: text("password_hash").notNull(),
  role: text("role").notNull(), // Admin | Pimpinan | Dosen | Staff
  fotoProfil: text("foto_profil"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const absensi = pgTable(
  "absensi",
  {
    idTransaksi: text("id_transaksi").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    namaCivitas: text("nama_civitas").notNull(),
    tanggal: text("tanggal").notNull(), // YYYY-MM-DD (Asia/Jakarta)
    jamMasuk: text("jam_masuk").notNull(), // HH:mm:ss
    jamPulang: text("jam_pulang"), // HH:mm:ss
    lokasiMasuk: text("lokasi_masuk"),
    lokasiPulang: text("lokasi_pulang"),
    keterangan: text("keterangan").notNull().default("Hadir Tepat Waktu"),
    status: text("status").notNull().default("Hadir"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    uniqueIndex("absensi_user_tanggal_uidx").on(table.userId, table.tanggal),
    index("absensi_tanggal_idx").on(table.tanggal),
  ],
);

export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  description: text("description"),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type AbsensiRow = typeof absensi.$inferSelect;
export type NewAbsensiRow = typeof absensi.$inferInsert;
export type SettingRow = typeof settings.$inferSelect;

