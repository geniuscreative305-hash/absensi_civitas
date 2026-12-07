import type { Metadata } from "next";
import { AdminApp } from "@/components/admin/AdminApp";

export const metadata: Metadata = {
  title: "Panel Admin | Presensi Civitas INN Al-Farabi",
};

export default function AdminPage() {
  return <AdminApp />;
}

