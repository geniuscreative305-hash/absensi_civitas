# PRODUCT REQUIREMENT DOCUMENT (PRD) & MASTER CONTEXT
================================================================================
SISTEM PRESENSI & ABSENSI ONLINE (INN AL-FARABI)
Engine: ZettBOT Core v4.1 by Zettbos
================================================================================

## ZONA ATAS: SPESIFIKASI KEBUTUHAN PRODUK (BLUEPRINT AWAL)

### 1. NAMA PROJEK & PROBLEM STATEMENT
- Nama Aplikasi: Sistem Presensi Akademik & Civitas (INN Al-Farabi Pangandaran).
- Problem Statement: Mencatat kehadiran civitas akademika (Pimpinan, Dosen, Staff) secara real-time dengan validasi geofencing GPS, verifikasi kamera selfie tanpa membebani penyimpanan database, pengelolaan akun terpusat di panel Admin terpisah, serta rekapitulasi laporan PDF resmi dan CSV.

### 2. PERAN PENGGUNA (ROLES)
1. Admin (`/admin`): Masuk lewat halaman khusus `/admin`. Mengelola akun civitas (Tambah, Edit, Reset Password, Hapus), mengatur titik koordinat dan radius geofencing kampus, memantau kehadiran, serta mengunduh laporan PDF resmi dan CSV.
2. Pimpinan (`/`): Melakukan presensi masuk/pulang, memantau riwayat kehadiran pribadi, dan memperbarui profil.
3. Dosen (`/`): Melakukan presensi masuk/pulang, memantau riwayat kehadiran pribadi, dan memperbarui profil.
4. Staff (`/`): Melakukan presensi masuk/pulang, memantau riwayat kehadiran pribadi, dan memperbarui profil.

### 3. ARSITEKTUR & LINGKUNGAN KERJA
- Platform Hosting: Vercel (Next.js App Router, TypeScript, Tailwind CSS).
- Database: Neon PostgreSQL (`@neondatabase/serverless` + Drizzle ORM).
- Storage Foto Profil: Vercel Blob (`@vercel/blob`), khusus untuk foto profil user.
- Aset Statis: Logo institusi INN Al-Farabi disimpan lokal di `public/logo-alfarabi.png`.
- Arsip Lama: Seluruh berkas Google Apps Script sebelumnya disimpan di folder `legacy-gas/`.

### 4. ALUR KERJA APLIKASI (USER FLOW)
1. Halaman Login Civitas (`/`):
   - Tema gelap Slate Navy (`#0b1322`) dengan kartu autentikasi tunggal dan logo resmi institusi.
   - Pilihan peran hanya `Dosen`, `Pimpinan`, dan `Staff` (tanpa tombol Admin).
   - Login memakai `username` baku atau `email` terdaftar plus password.
2. Dashboard Civitas (`/`):
   - Responsif HP (Bottom Navigation dengan safe-area + Header gelap `#0f2442` + pill GPS melayang) dan Tablet/Desktop (Sidebar + Topbar + Grid multi-kolom).
   - Tombol Absen Masuk dan Absen Pulang terkunci otomatis (Absen Pulang hanya aktif setelah Absen Masuk tercatat) dengan modal kamera selfie live (`getUserMedia` + fallback kamera perangkat).
   - Foto selfie hanya tampil sebagai pratinjau sementara di memori browser untuk mengaktifkan tombol `Kirim Presensi`, langsung dibuang saat submit, dan tidak dikirim ke server maupun disimpan di database.
   - Tab Riwayat dengan paginasi backend murni dan cache memori per halaman yang otomatis dibersihkan saat presensi baru dicatat.
   - Tab Profil dengan Editor Frame 1:1 (lingkaran, drag/sentuh, tombol geser aksesibel, zoom slider + tombol `-`/`+`, reset) yang mengunggah foto 400x400 px ke Vercel Blob dan otomatis menghapus foto lama.
3. Portal Administrator (`/admin`):
   - Halaman login terpisah khusus peran `Admin`.
   - Tab Kelola Akun: 4 kartu ringkasan metrik (Total, Dosen, Staff, Pimpinan), pencarian dan filter peran di backend, serta modal Tambah Akun, Edit Akun, Reset Password, dan Hapus Akun.
   - Tab Laporan & Lokasi: peta Leaflet interaktif (geser pin, cari lokasi OpenStreetMap, atur radius dan toggle Wajib GPS), filter laporan kehadiran, Direct PDF 2 halaman (`jspdf` + `jspdf-autotable`), dan Unduh CSV.
   - Tab Profil Admin: pengaturan profil dan Editor Frame foto profil dengan penyimpanan Vercel Blob.

---
## ZONA BAWAH: MASTER CONTEXT & LOGIKA SISTEM TERKINI (LIVING CONTEXT)

### 1. STATUS ARSITEKTUR & LINGKUNGAN AKTIF
- Framework: Next.js 15 App Router, React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Leaflet Maps.
- Database: Neon PostgreSQL lewat `@neondatabase/serverless` dengan lazy `getDb()` (`src/db/index.ts`) dan skema Drizzle ORM (`src/db/schema.ts`).
- Autentikasi: Dual-scope HTTP-only signed session cookie (`alfarabi_civitas_session` untuk `/` dan `alfarabi_admin_session` untuk `/admin`) dengan HMAC-SHA256 dan password hash `bcryptjs`.
- Penyimpanan File: Vercel Blob (`@vercel/blob`) khusus avatar user di path `avatars/<user_id>-<timestamp>.webp`. Saat user mengganti foto, file baru diunggah, kolom `users.foto_profil` diperbarui, lalu URL blob lama dihapus memakai `del()`.

### 2. SKEMA DATABASE POSTGRESQL TERKINI (`src/db/schema.ts`)
- Tabel `users`: `id` (PK, `USR-XXXX`), `username` (NOT NULL, UNIQUE, lowercase tanpa spasi), `nama` (NOT NULL), `email` (UNIQUE, nullable, lowercase), `password_hash` (NOT NULL), `role` (`Admin` | `Pimpinan` | `Dosen` | `Staff`), `foto_profil` (nullable, URL Vercel Blob), `created_at`, `updated_at`.
- Tabel `absensi`: `id_transaksi` (PK, `ABS-YYYYMMDD-XXXX`), `user_id` (FK -> `users.id` cascade), `nama_civitas`, `tanggal` (`YYYY-MM-DD` WIB), `jam_masuk` (`HH:mm:ss`), `jam_pulang` (`HH:mm:ss`, nullable), `lokasi_masuk`, `lokasi_pulang`, `keterangan`, `status`, `created_at`. Dilengkapi unique index `(user_id, tanggal)` dan tanpa kolom foto selfie.
- Tabel `settings`: `key` (PK: `LAT`, `LNG`, `RADIUS`, `GEOFENCE_ACTIVE`), `value`, `description`, `updated_at`. Default koordinat INN Al-Farabi Pangandaran: `-7.6795781, 108.4892786`, radius `200` meter, aktif `TRUE`.

### 3. LOGIKA BISNIS & ATURAN AKTIF
- Login Civitas (`POST /api/auth/login`): mencocokkan input secara eksak (lowercase) ke `users.username` atau `users.email`, memverifikasi hash password, menolak peran `Admin`, dan mencocokkan peran terpilih (`Pimpinan`, `Dosen`, `Staff`).
- Login Admin (`POST /api/auth/admin-login`): hanya menerima akun dengan peran `Admin`.
- Presensi (`POST /api/absensi`): menerima `{ type, lokasi, keterangan, selfieConfirmed: true }` tanpa payload gambar; menghitung jarak Haversine di server jika `GEOFENCE_ACTIVE = TRUE` (di dalam radius tercatat `status = "Hadir"`, sedangkan di luar radius tetap diterima dengan status otomatis `status = "WFH"` dan `keterangan` custom wajib minimal 3 karakter saat Absen Masuk); mencegah duplikat harian secara atomik lewat unique index `(user_id, tanggal)`.
- Ekspor PDF Resmi (`src/lib/pdf.ts`): Halaman 1 menampilkan kop surat + `/logo-alfarabi.png`, meta periode, tabel Rekapitulasi Akumulasi Kehadiran per civitas, dan blok tanda tangan Rektor (`Dr. Dasep Supriatna U, M.Pd.I.,M.Ag.,Ph.D`). Halaman 2 menampilkan Lampiran Rincian Kehadiran Harian (`No | Nama | Tanggal | Masuk | Pulang | Status`) beserta baris total; untuk presensi `WFH`, kolom Status ikut mencetak `WFH (<keterangan>)`.
- Migrasi Data Awal (`scripts/import-sheet.ts`) & Seed Admin (`scripts/seed-admin.ts`): skrip idempoten untuk mengimpor 48 akun `Users`, 224 riwayat `Absensi` (tanpa selfie, menormalkan serial tanggal/jam Excel dan string ISO), dan `Settings` dari Google Sheet resmi, menangani konflik duplikat `ahmadfauzi` (`USR-0002` menjadi `ahmadfauzi_pimpinan`, `USR-0039` tetap `ahmadfauzi`), menerapkan kredensial Admin utama (`USR-0001`) dari `ADMIN_USERNAME` dan `ADMIN_PASSWORD` di `.env.local`, serta memigrasikan 21 foto profil Base64 lama ke Vercel Blob saat `BLOB_READ_WRITE_TOKEN` tersedia.

### 4. LOG PEMBARUAN RESMI
- **[2026-12-07] Rombak Penuh ke Next.js + Neon PostgreSQL + Vercel Blob:**
  - Migrasi total dari Google Apps Script + Google Sheets + Google Drive ke Next.js App Router, Neon PostgreSQL (Drizzle ORM), dan Vercel Blob; berkas lama dipindahkan ke `legacy-gas/`.
  - Pemisahan penuh panel Admin ke `/admin` dengan cookie sesi terpisah dan CRUD akun civitas (Tambah, Edit, Reset Password, Hapus).
  - Pembakuan login konsisten lewat `username` atau `email` (memperbaiki bug lama `Username` vs `username` di sheet dan menghilangkan pencocokan ke kolom `nama` bergelar).
  - Penghapusan penyimpanan foto selfie di database/storage; selfie hanya menjadi syarat verifikasi di memori browser sebelum tombol kirim presensi aktif.
  - Penambahan Editor Frame Foto Profil 1:1 (lingkaran, drag/tombol arah, zoom, reset) yang menyimpan foto 400x400 px ke Vercel Blob dan otomatis menghapus foto lama.
  - Penyiapan skrip migrasi `scripts/import-sheet.ts` dan penyimpanan logo lokal `public/logo-alfarabi.png`.
