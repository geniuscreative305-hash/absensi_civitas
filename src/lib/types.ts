export type UserRole = "Admin" | "Pimpinan" | "Dosen" | "Staff";
export type CivitasRole = "Pimpinan" | "Dosen" | "Staff";

export const VALID_ROLES: readonly UserRole[] = [
  "Admin",
  "Pimpinan",
  "Dosen",
  "Staff",
];

export const CIVITAS_ROLES: readonly CivitasRole[] = [
  "Pimpinan",
  "Dosen",
  "Staff",
];

export interface PublicUser {
  id: string;
  username: string;
  nama: string;
  email: string | null;
  role: UserRole;
  fotoProfil: string | null;
  createdAt?: string;
}

export interface GeofenceSettings {
  lat: number;
  lng: number;
  radius: number;
  isActive: boolean;
}

export interface AbsensiRecord {
  idTransaksi: string;
  userId: string;
  namaCivitas: string;
  tanggal: string;
  jamMasuk: string;
  jamPulang: string | null;
  lokasiMasuk: string | null;
  lokasiPulang: string | null;
  keterangan: string;
  status: string;
}

export interface AdminUserStats {
  total: number;
  dosen: number;
  staff: number;
  pimpinan: number;
  admin: number;
}

