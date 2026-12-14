"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileText,
  Filter,
  KeyRound,
  Loader2,
  Lock,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  User,
  UserCog,
  UserPlus,
  Users,
} from "lucide-react";
import { DEFAULT_GEOFENCE, parseCoordinate } from "@/lib/geo-client";
import { generateOfficialAttendancePdf } from "@/lib/pdf";
import { getJakartaDateStr, getJakartaTimeStr } from "@/lib/time";
import type {
  AbsensiRecord,
  AdminUserStats,
  GeofenceSettings,
  PublicUser,
  UserRole,
} from "@/lib/types";
import { AppLoadingScreen } from "@/components/shared/AppLoadingScreen";
import { AvatarDisplay } from "@/components/shared/AvatarDisplay";
import { ProfileSection } from "@/components/shared/ProfileSection";
import { Toast, type ToastState, type ToastType } from "@/components/shared/Toast";
import { UserFormModal, type UserModalMode } from "./UserFormModal";

const GeofenceMap = dynamic(
  () => import("./GeofenceMap").then((mod) => mod.GeofenceMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-56 rounded-xl border border-slate-200 bg-slate-100 flex items-center justify-center text-xs text-slate-400">
        Memuat peta lokasi...
      </div>
    ),
  },
);

type AdminTab = "users" | "laporan" | "profile";

interface SummaryRow {
  namaCivitas: string;
  jumlahHadir: number;
}

function csvEscapeCell(val: unknown): string {
  const s = String(val ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

function getRoleBadgeClass(role: string): string {
  const r = role.toLowerCase();
  if (r === "admin") return "bg-slate-900 text-white border-slate-900";
  if (r === "pimpinan")
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (r === "dosen") return "bg-blue-50 text-blue-700 border-blue-200";
  if (r === "staff") return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export function AdminApp() {
  const [booting, setBooting] = useState(true);
  const [adminUser, setAdminUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("users");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [clockText, setClockText] = useState("--:--");

  // Admin login state
  const [loginId, setLoginId] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Users management state
  const [stats, setStats] = useState<AdminUserStats>({
    total: 0,
    dosen: 0,
    staff: 0,
    pimpinan: 0,
    admin: 0,
  });
  const [usersList, setUsersList] = useState<PublicUser[]>([]);
  const [usersTotal, setUsersTotal] = useState(0);
  const [usersPage, setUsersPage] = useState(1);
  const [usersTotalPages, setUsersTotalPages] = useState(1);
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("Semua");
  const [loadingUsers, setLoadingUsers] = useState(false);

  // User modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<UserModalMode>("create");
  const [selectedUser, setSelectedUser] = useState<PublicUser | null>(null);
  const [modalSubmitting, setModalSubmitting] = useState(false);

  // Geofence settings state
  const [geofence, setGeofence] = useState<GeofenceSettings>(DEFAULT_GEOFENCE);
  const [latInput, setLatInput] = useState(String(DEFAULT_GEOFENCE.lat));
  const [lngInput, setLngInput] = useState(String(DEFAULT_GEOFENCE.lng));
  const [radiusInput, setRadiusInput] = useState(String(DEFAULT_GEOFENCE.radius));
  const [mapQuery, setMapQuery] = useState("");
  const [savingSettings, setSavingSettings] = useState(false);

  // Reports state
  const [filterStart, setFilterStart] = useState("");
  const [filterEnd, setFilterEnd] = useState("");
  const [filterName, setFilterName] = useState("");
  const [reportList, setReportList] = useState<AbsensiRecord[]>([]);
  const [reportTotal, setReportTotal] = useState(0);
  const [loadingReport, setLoadingReport] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);

  const notify = useCallback((message: string, type: ToastType = "info") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  useEffect(() => {
    const tick = () => setClockText(getJakartaTimeStr().slice(0, 5));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Check admin session on mount
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/me?scope=admin");
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: PublicUser | null;
        };
        if (active && data.authenticated && data.user) {
          setAdminUser(data.user);
        }
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const fetchUsers = useCallback(
    async (page: number, q: string, role: string) => {
      setLoadingUsers(true);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "20",
        });
        if (q.trim()) params.set("q", q.trim());
        if (role && role !== "Semua") params.set("role", role);

        const res = await fetch(`/api/admin/users?${params.toString()}`);
        const data = (await res.json()) as {
          success?: boolean;
          stats?: AdminUserStats;
          users?: PublicUser[];
          total?: number;
          page?: number;
          totalPages?: number;
          message?: string;
        };
        if (res.ok && data.success) {
          if (data.stats) setStats(data.stats);
          setUsersList(data.users ?? []);
          setUsersTotal(data.total ?? 0);
          setUsersPage(data.page ?? page);
          setUsersTotalPages(data.totalPages ?? 1);
        } else {
          notify(data.message ?? "Gagal memuat daftar akun.", "error");
        }
      } catch {
        notify("Gagal terhubung ke server.", "error");
      } finally {
        setLoadingUsers(false);
      }
    },
    [notify],
  );

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings");
      const data = (await res.json()) as {
        success?: boolean;
        settings?: GeofenceSettings;
      };
      if (res.ok && data.success && data.settings) {
        setGeofence(data.settings);
        setLatInput(String(data.settings.lat));
        setLngInput(String(data.settings.lng));
        setRadiusInput(String(data.settings.radius));
      }
    } catch {
      // Gunakan default
    }
  }, []);

  const fetchReports = useCallback(
    async (start: string, end: string, name: string) => {
      setLoadingReport(true);
      try {
        const params = new URLSearchParams({ page: "1", limit: "200" });
        if (start) params.set("startDate", start);
        if (end) params.set("endDate", end);
        if (name.trim()) params.set("searchName", name.trim());

        const res = await fetch(`/api/admin/reports?${params.toString()}`);
        const data = (await res.json()) as {
          success?: boolean;
          list?: AbsensiRecord[];
          total?: number;
          message?: string;
        };
        if (res.ok && data.success) {
          setReportList(data.list ?? []);
          setReportTotal(data.total ?? 0);
        } else {
          notify(data.message ?? "Gagal memuat laporan.", "error");
        }
      } catch {
        notify("Gagal terhubung ke server.", "error");
      } finally {
        setLoadingReport(false);
      }
    },
    [notify],
  );

  useEffect(() => {
    if (!adminUser) return;
    void fetchSettings();
  }, [adminUser, fetchSettings]);

  // Debounced backend search & filter for users
  useEffect(() => {
    if (!adminUser) return;
    const timer = setTimeout(() => {
      void fetchUsers(usersPage, userSearch, userRoleFilter);
    }, 220);
    return () => clearTimeout(timer);
  }, [adminUser, usersPage, userSearch, userRoleFilter, fetchUsers]);

  useEffect(() => {
    if (adminUser && activeTab === "laporan") {
      void fetchReports(filterStart, filterEnd, filterName);
    }
  }, [adminUser, activeTab, fetchReports, filterStart, filterEnd, filterName]);

  const handleAdminLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginSubmitting) return;

    setLoginSubmitting(true);
    try {
      const res = await fetch("/api/auth/admin-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: loginId.trim(),
          password: loginPass.trim(),
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        user?: PublicUser;
      };

      if (!res.ok || !data.success || !data.user) {
        notify(data.message ?? "Login Admin gagal.", "error");
        return;
      }

      setAdminUser(data.user);
      setLoginPass("");
      setActiveTab("users");
      notify("Login Administrator berhasil.", "success");
    } catch {
      notify("Gagal terhubung ke server.", "error");
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ scope: "admin" }),
    }).catch(() => { });

    setAdminUser(null);
    setUsersList([]);
    setReportList([]);
    notify("Anda telah keluar dari panel Admin.", "info");
  };

  const openModal = (mode: UserModalMode, userItem: PublicUser | null = null) => {
    setModalMode(mode);
    setSelectedUser(userItem);
    setModalOpen(true);
  };

  const handleCreateUser = async (payload: {
    username: string;
    nama: string;
    email: string | null;
    role: UserRole;
    password: string;
  }) => {
    setModalSubmitting(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        notify(data.message ?? "Gagal menambahkan akun.", "error");
        return;
      }
      setModalOpen(false);
      notify(data.message ?? "Akun berhasil ditambahkan.", "success");
      await fetchUsers(1, userSearch, userRoleFilter);
    } catch {
      notify("Gagal terhubung ke server.", "error");
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleEditUser = async (
    id: string,
    payload: {
      username?: string;
      nama?: string;
      email?: string | null;
      role?: UserRole;
      newPassword?: string;
    },
  ) => {
    setModalSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        notify(data.message ?? "Gagal memperbarui akun.", "error");
        return;
      }
      setModalOpen(false);
      notify(data.message ?? "Akun berhasil diperbarui.", "success");
      await fetchUsers(usersPage, userSearch, userRoleFilter);
    } catch {
      notify("Gagal terhubung ke server.", "error");
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleDeleteUser = async (id: string) => {
    setModalSubmitting(true);
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { success?: boolean; message?: string };
      if (!res.ok || !data.success) {
        notify(data.message ?? "Gagal menghapus akun.", "error");
        return;
      }
      setModalOpen(false);
      notify(data.message ?? "Akun berhasil dihapus.", "success");
      await fetchUsers(usersPage, userSearch, userRoleFilter);
    } catch {
      notify("Gagal terhubung ke server.", "error");
    } finally {
      setModalSubmitting(false);
    }
  };

  const handleSearchMap = async () => {
    const q = mapQuery.trim();
    if (!q) {
      notify("Masukkan nama lokasi atau alamat.", "error");
      return;
    }
    notify("Mencari lokasi...", "info");
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}`,
      );
      const data = (await res.json()) as Array<{
        lat: string;
        lon: string;
        display_name: string;
      }>;
      if (data && data.length > 0) {
        const nextLat = Number(Number.parseFloat(data[0].lat).toFixed(7));
        const nextLng = Number(Number.parseFloat(data[0].lon).toFixed(7));
        setGeofence((prev) => ({ ...prev, lat: nextLat, lng: nextLng }));
        setLatInput(String(nextLat));
        setLngInput(String(nextLng));
        notify(
          `Lokasi ditemukan: ${data[0].display_name.split(",")[0]}`,
          "success",
        );
      } else {
        notify("Lokasi tidak ditemukan.", "error");
      }
    } catch {
      notify("Gagal mencari lokasi.", "error");
    }
  };

  const handleSaveSettings = async () => {
    const lat = parseCoordinate(latInput, Number.NaN);
    const lng = parseCoordinate(lngInput, Number.NaN);
    const radius = Number.parseInt(radiusInput, 10);

    if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(radius)) {
      notify("Isi koordinat dan radius dengan angka valid.", "error");
      return;
    }

    setSavingSettings(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          lat,
          lng,
          radius,
          isActive: geofence.isActive,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        settings?: GeofenceSettings;
      };
      if (!res.ok || !data.success) {
        notify(data.message ?? "Gagal menyimpan pengaturan lokasi.", "error");
        return;
      }
      if (data.settings) setGeofence(data.settings);
      notify(data.message ?? "Pengaturan lokasi disimpan.", "success");
    } catch {
      notify("Gagal terhubung ke server.", "error");
    } finally {
      setSavingSettings(false);
    }
  };

  const fetchAllFilteredReport = async (): Promise<{
    list: AbsensiRecord[];
    summary: SummaryRow[];
  } | null> => {
    const params = new URLSearchParams({ exportAll: "true" });
    if (filterStart) params.set("startDate", filterStart);
    if (filterEnd) params.set("endDate", filterEnd);
    if (filterName.trim()) params.set("searchName", filterName.trim());

    const res = await fetch(`/api/admin/reports?${params.toString()}`);
    const data = (await res.json()) as {
      success?: boolean;
      list?: AbsensiRecord[];
      summary?: SummaryRow[];
      message?: string;
    };
    if (!res.ok || !data.success) {
      notify(data.message ?? "Gagal mengambil data laporan.", "error");
      return null;
    }
    return { list: data.list ?? [], summary: data.summary ?? [] };
  };

  const handleDownloadPdf = async () => {
    if (exportingPdf) return;
    setExportingPdf(true);
    try {
      const payload = await fetchAllFilteredReport();
      if (!payload) return;
      await generateOfficialAttendancePdf({
        list: payload.list,
        summary: payload.summary,
        startDate: filterStart,
        endDate: filterEnd,
        searchName: filterName.trim(),
      });
      notify("File PDF resmi berhasil diunduh.", "success");
    } catch {
      notify("Gagal membuat file PDF.", "error");
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadCsv = async () => {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      const payload = await fetchAllFilteredReport();
      if (!payload) return;
      if (payload.list.length === 0) {
        notify("Tidak ada data untuk diekspor ke CSV.", "error");
        return;
      }

      const lines = [
        [
          "ID Transaksi",
          "Nama",
          "Tanggal",
          "Jam Masuk",
          "Jam Pulang",
          "Lokasi Masuk",
          "Keterangan",
          "Status",
        ]
          .map(csvEscapeCell)
          .join(","),
      ];

      for (const item of payload.list) {
        lines.push(
          [
            item.idTransaksi,
            item.namaCivitas,
            item.tanggal,
            item.jamMasuk,
            item.jamPulang ?? "-",
            item.lokasiMasuk ?? "-",
            item.keterangan,
            item.status,
          ]
            .map(csvEscapeCell)
            .join(","),
        );
      }

      const blob = new Blob([`\uFEFF${lines.join("\r\n")}`], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Laporan_Presensi_INN_AlFarabi_${getJakartaDateStr()}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      notify(
        `Laporan CSV berhasil diunduh (${payload.list.length} baris).`,
        "success",
      );
    } catch {
      notify("Gagal membuat file CSV.", "error");
    } finally {
      setExportingCsv(false);
    }
  };

  const pageTitleMap: Record<AdminTab, string> = {
    users: "Kelola Akun Civitas",
    laporan: "Laporan & Lokasi Geofencing",
    profile: "Profil Administrator",
  };

  if (booting) {
    return <AppLoadingScreen text="Memeriksa sesi Administrator..." />;
  }

  // DEDICATED ADMIN LOGIN VIEW (/admin)
  if (!adminUser) {
    return (
      <div className="min-h-[100dvh] flex flex-col justify-center px-4 py-6 sm:py-8 bg-[#0b1322] text-slate-100">
        <Toast toast={toast} onDismiss={() => setToast(null)} />
        <div className="w-full max-w-sm mx-auto">
          <div className="bg-[#111c30] border border-[#1f2f4d] rounded-2xl p-6 sm:p-7 shadow-xl">
            <div className="text-center mb-6">
              <div className="w-20 h-20 bg-white rounded-full mx-auto p-2 shadow-md flex items-center justify-center border-2 border-slate-700/60 overflow-hidden">
                <img
                  src="/logo-alfarabi.png"
                  alt="Logo INN Al-Farabi"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="inline-flex items-center gap-1.5 mt-4 px-2.5 py-1 rounded-full bg-blue-500/15 border border-blue-400/30 text-blue-300 text-[11px] font-semibold">
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Portal Administrator</span>
              </div>
              <h1 className="text-xl font-bold text-white mt-2.5 tracking-tight">
                Panel Admin Presensi
              </h1>
              <p className="text-xs text-slate-400 mt-1">
                INN Al-Farabi Pangandaran
              </p>
            </div>

            <form onSubmit={handleAdminLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="admin-login-id"
                  className="block text-[11px] font-semibold text-slate-300 tracking-wide uppercase mb-1.5"
                >
                  Username atau Email Admin
                </label>
                <div className="relative flex items-center">
                  <User
                    className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-login-id"
                    type="text"
                    required
                    autoComplete="username"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    placeholder="administrator atau admin@alfarabi.ac.id"
                    className="w-full pl-10 pr-4 py-2.5 min-h-[44px] bg-[#0d1626] border border-[#243352] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="admin-login-pass"
                  className="block text-[11px] font-semibold text-slate-300 tracking-wide uppercase mb-1.5"
                >
                  Password Admin
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="admin-login-pass"
                    type={showPass ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full pl-10 pr-11 py-2.5 min-h-[44px] bg-[#0d1626] border border-[#243352] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={
                      showPass ? "Sembunyikan password" : "Tampilkan password"
                    }
                    className="absolute right-1.5 p-2 text-slate-400 hover:text-slate-200 rounded-lg transition"
                  >
                    {showPass ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginSubmitting}
                className="w-full min-h-[46px] py-3 bg-[#2563eb] hover:bg-[#1d4ed8] text-white font-semibold text-sm rounded-xl active:scale-[0.99] transition flex items-center justify-center space-x-2 mt-2 disabled:opacity-60"
              >
                {loginSubmitting ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Memeriksa...</span>
                  </>
                ) : (
                  <>
                    <span>Masuk Panel Admin</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <div className="mt-6 pt-4 border-t border-[#1f2f4d] text-center">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Kembali ke Halaman Login Civitas</span>
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ADMIN DASHBOARD
  return (
    <div className="flex-1 flex flex-col md:flex-row w-full min-h-screen overflow-x-hidden">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* DESKTOP SIDEBAR */}
      <aside className="hidden md:flex md:w-64 lg:w-72 md:flex-col md:fixed md:inset-y-0 bg-white border-r border-slate-200 z-30">
        <div className="p-5 border-b border-slate-100 flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-slate-50 border border-slate-200 p-1.5 shrink-0 flex items-center justify-center">
            <img
              src="/logo-alfarabi.png"
              alt="Logo INN Al-Farabi"
              className="w-full h-full object-contain"
            />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-sm text-slate-900 truncate">
              Admin Al-Farabi
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Kontrol Presensi Civitas
            </p>
          </div>
        </div>

        <div className="p-4 mx-3 mt-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center space-x-3">
          <AvatarDisplay src={adminUser.fotoProfil} name={adminUser.nama} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 truncate">
              {adminUser.nama}
            </p>
            <span className="inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold rounded-md bg-slate-900 text-white uppercase">
              Admin
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          <button
            type="button"
            onClick={() => setActiveTab("users")}
            className={`sidebar-item w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 ${activeTab === "users" ? "active" : ""
              }`}
          >
            <Users className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Kelola Akun</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("laporan")}
            className={`sidebar-item w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 ${activeTab === "laporan" ? "active" : ""
              }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Laporan &amp; Lokasi</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`sidebar-item w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 ${activeTab === "profile" ? "active" : ""
              }`}
          >
            <UserCog className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Profil Admin</span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between px-2 text-xs text-slate-500">
            <div className="flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Admin Aktif</span>
            </div>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {clockText} WIB
            </span>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full min-h-[42px] flex items-center justify-center space-x-2 px-3 py-2 rounded-xl text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200/70 transition"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>Keluar</span>
          </button>
        </div>
      </aside>

      {/* CONTENT SHELL */}
      <div className="flex-1 md:pl-64 lg:pl-72 min-w-0 flex flex-col pb-24 md:pb-10">
        {/* MOBILE HEADER */}
        <header className="md:hidden bg-[#0f2442] text-white pt-5 pb-6 px-4 rounded-b-[24px] shadow-md">
          <div className="flex items-center justify-between mb-3">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/10 text-xs font-semibold">
              <Shield className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              <span>Panel Admin</span>
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 min-h-[36px] rounded-lg text-white transition flex items-center space-x-1.5"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>
          <div className="flex items-center space-x-3">
            <AvatarDisplay
              src={adminUser.fotoProfil}
              name={adminUser.nama}
              sizeClass="w-12 h-12"
              borderClass="border-2 border-white/40"
            />
            <div className="min-w-0">
              <h1 className="text-sm font-bold text-white truncate">
                {adminUser.nama}
              </h1>
              <p className="text-xs text-slate-300 truncate">
                @{adminUser.username}
                {adminUser.email ? ` | ${adminUser.email}` : ""}
              </p>
            </div>
          </div>
        </header>

        {/* DESKTOP TOPBAR */}
        <header className="hidden md:flex items-center justify-between bg-white border-b border-slate-200 px-6 lg:px-8 py-3.5 sticky top-0 z-20">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {pageTitleMap[activeTab]}
            </h2>
            <p className="text-xs text-slate-500">
              {adminUser.nama} (Administrator)
            </p>
          </div>
          <Link
            href="/"
            className="px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-700 transition"
          >
            Buka Halaman Civitas
          </Link>
        </header>

        <main className="w-full max-w-6xl mx-auto px-4 md:px-6 lg:px-8 pt-6 flex-1">
          {/* TAB 1: KELOLA AKUN CIVITAS */}
          {activeTab === "users" && (
            <div className="space-y-5">
              {/* Metric Grid: 2 cols HP, 4 cols Tablet/Desktop */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="surface-card p-4">
                  <p className="text-[11px] font-medium text-slate-500">
                    Total Akun
                  </p>
                  <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {stats.total}
                  </div>
                </div>
                <div className="surface-card p-4 border-blue-100 bg-blue-50/30">
                  <p className="text-[11px] font-medium text-blue-700">Dosen</p>
                  <div className="text-2xl font-extrabold text-blue-800 mt-1 tabular-nums">
                    {stats.dosen}
                  </div>
                </div>
                <div className="surface-card p-4 border-amber-100 bg-amber-50/30">
                  <p className="text-[11px] font-medium text-amber-700">
                    Staff
                  </p>
                  <div className="text-2xl font-extrabold text-amber-800 mt-1 tabular-nums">
                    {stats.staff}
                  </div>
                </div>
                <div className="surface-card p-4 border-emerald-100 bg-emerald-50/30">
                  <p className="text-[11px] font-medium text-emerald-700">
                    Pimpinan
                  </p>
                  <div className="text-2xl font-extrabold text-emerald-800 mt-1 tabular-nums">
                    {stats.pimpinan}
                  </div>
                </div>
              </div>

              {/* Controls + Table Card */}
              <div className="surface-card p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Daftar Akun Civitas &amp; Admin
                    </h3>
                    <p className="text-xs text-slate-500">
                      Menampilkan {usersList.length} dari {usersTotal} akun
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void fetchUsers(usersPage, userSearch, userRoleFilter)
                      }
                      className="min-h-[40px] px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Muat Ulang</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal("create")}
                      className="min-h-[40px] px-3.5 py-2 bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition"
                    >
                      <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tambah Akun</span>
                    </button>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-3"
                      aria-hidden="true"
                    />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => {
                        setUsersPage(1);
                        setUserSearch(e.target.value);
                      }}
                      placeholder="Cari nama, username, email, atau ID..."
                      className="w-full pl-10 pr-3 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-600 focus:bg-white transition"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                    {["Semua", "Dosen", "Staff", "Pimpinan", "Admin"].map(
                      (r) => (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setUsersPage(1);
                            setUserRoleFilter(r);
                          }}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition shrink-0 ${userRoleFilter === r
                              ? "bg-slate-900 text-white border-slate-900"
                              : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                            }`}
                        >
                          {r}
                        </button>
                      ),
                    )}
                  </div>
                </div>

                {/* Responsive User List */}
                {loadingUsers && usersList.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Memuat data akun...
                  </div>
                ) : usersList.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    Tidak ada akun yang cocok dengan filter pencarian.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {usersList.map((u) => (
                      <div
                        key={u.id}
                        className="p-3.5 bg-white hover:bg-slate-50/80 transition flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                      >
                        <div className="flex items-start space-x-3 min-w-0">
                          <AvatarDisplay src={u.fotoProfil} name={u.nama} />
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-bold text-xs text-slate-900 break-words">
                                {u.nama}
                              </p>
                              <span
                                className={`px-2 py-0.5 text-[10px] font-bold rounded-md border ${getRoleBadgeClass(
                                  u.role,
                                )}`}
                              >
                                {u.role}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 mt-1 text-[11px] text-slate-500">
                              <span className="font-mono text-slate-700">
                                @{u.username}
                              </span>
                              <span>{u.email ?? "Belum ada email"}</span>
                              <span className="font-mono text-slate-400">
                                {u.id}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => openModal("edit", u)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openModal("reset-password", u)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200/70 text-[11px] font-semibold inline-flex items-center gap-1 transition"
                          >
                            <KeyRound
                              className="w-3.5 h-3.5"
                              aria-hidden="true"
                            />
                            <span>Reset</span>
                          </button>
                          <button
                            type="button"
                            disabled={u.id === adminUser.id}
                            onClick={() => openModal("delete", u)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200/70 text-[11px] font-semibold inline-flex items-center gap-1 transition disabled:opacity-40 disabled:cursor-not-allowed"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Hapus</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <button
                    type="button"
                    disabled={usersPage <= 1}
                    onClick={() => setUsersPage((p) => Math.max(1, p - 1))}
                    className="px-3.5 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 rounded-xl font-semibold transition disabled:opacity-40"
                  >
                    Sebelumnya
                  </button>
                  <span className="font-medium tabular-nums">
                    Halaman {usersPage} / {usersTotalPages}
                  </span>
                  <button
                    type="button"
                    disabled={usersPage >= usersTotalPages}
                    onClick={() =>
                      setUsersPage((p) => Math.min(usersTotalPages, p + 1))
                    }
                    className="px-3.5 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 rounded-xl font-semibold transition disabled:opacity-40"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: LAPORAN & LOKASI GEOFENCING */}
          {activeTab === "laporan" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Geofencing Settings */}
              <div className="lg:col-span-5 surface-card p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Lokasi Geofencing
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Titik koordinat dan radius kampus
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border ${geofence.isActive
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
                      }`}
                  >
                    {geofence.isActive ? "AKTIF" : "NON-AKTIF"}
                  </span>
                </div>

                <div className="flex items-center space-x-2">
                  <input
                    type="text"
                    value={mapQuery}
                    onChange={(e) => setMapQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        void handleSearchMap();
                      }
                    }}
                    placeholder="Cari nama lokasi atau alamat..."
                    className="w-full px-3 py-2 min-h-[40px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSearchMap()}
                    className="px-3.5 py-2 min-h-[40px] bg-blue-700 hover:bg-blue-800 text-white rounded-xl text-xs font-semibold flex items-center space-x-1.5 shrink-0 transition"
                  >
                    <Search className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Cari</span>
                  </button>
                </div>

                <GeofenceMap
                  lat={geofence.lat}
                  lng={geofence.lng}
                  radius={geofence.radius}
                  onPositionChange={(nextLat, nextLng) => {
                    setGeofence((prev) => ({
                      ...prev,
                      lat: nextLat,
                      lng: nextLng,
                    }));
                    setLatInput(String(nextLat));
                    setLngInput(String(nextLng));
                  }}
                />
                <p className="text-[11px] text-slate-500 text-center">
                  Geser pin atau ketuk peta untuk menentukan titik kampus.
                </p>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="setting-lat"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Latitude
                    </label>
                    <input
                      id="setting-lat"
                      type="text"
                      value={latInput}
                      onChange={(e) => {
                        setLatInput(e.target.value);
                        const parsed = parseCoordinate(e.target.value, Number.NaN);
                        if (Number.isFinite(parsed)) {
                          setGeofence((prev) => ({ ...prev, lat: parsed }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono tabular-nums focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="setting-lng"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Longitude
                    </label>
                    <input
                      id="setting-lng"
                      type="text"
                      value={lngInput}
                      onChange={(e) => {
                        setLngInput(e.target.value);
                        const parsed = parseCoordinate(e.target.value, Number.NaN);
                        if (Number.isFinite(parsed)) {
                          setGeofence((prev) => ({ ...prev, lng: parsed }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono tabular-nums focus:outline-none focus:border-blue-600"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 items-end">
                  <div>
                    <label
                      htmlFor="setting-radius"
                      className="block text-[11px] font-semibold text-slate-600 mb-1"
                    >
                      Radius Maks (Meter)
                    </label>
                    <input
                      id="setting-radius"
                      type="number"
                      min={10}
                      value={radiusInput}
                      onChange={(e) => {
                        setRadiusInput(e.target.value);
                        const parsed = Number.parseInt(e.target.value, 10);
                        if (Number.isFinite(parsed) && parsed >= 10) {
                          setGeofence((prev) => ({ ...prev, radius: parsed }));
                        }
                      }}
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono tabular-nums focus:outline-none focus:border-blue-600"
                    />
                  </div>
                  <div className="pb-2">
                    <label className="inline-flex items-center cursor-pointer space-x-2">
                      <input
                        type="checkbox"
                        checked={geofence.isActive}
                        onChange={(e) =>
                          setGeofence((prev) => ({
                            ...prev,
                            isActive: e.target.checked,
                          }))
                        }
                        className="sr-only peer"
                      />
                      <div className="w-9 h-5 bg-slate-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-700 relative" />
                      <span className="text-xs font-semibold text-slate-700">
                        Wajib GPS
                      </span>
                    </label>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={savingSettings}
                  onClick={() => void handleSaveSettings()}
                  className="w-full min-h-[42px] py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs rounded-xl active:scale-[0.99] transition disabled:opacity-60"
                >
                  {savingSettings
                    ? "Menyimpan..."
                    : "Simpan Pengaturan Lokasi"}
                </button>
              </div>

              {/* Report Filters & List */}
              <div className="lg:col-span-7 space-y-5">
                <div className="surface-card p-5 space-y-3.5">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900">
                      Rekapitulasi Laporan
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Saring data kehadiran lalu unduh PDF resmi atau CSV
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label
                        htmlFor="filter-start-date"
                        className="block text-[11px] font-semibold text-slate-600 mb-1"
                      >
                        Dari Tanggal
                      </label>
                      <input
                        id="filter-start-date"
                        type="date"
                        value={filterStart}
                        onChange={(e) => setFilterStart(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="filter-end-date"
                        className="block text-[11px] font-semibold text-slate-600 mb-1"
                      >
                        Sampai Tanggal
                      </label>
                      <input
                        id="filter-end-date"
                        type="date"
                        value={filterEnd}
                        onChange={(e) => setFilterEnd(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <input
                    type="text"
                    value={filterName}
                    onChange={(e) => setFilterName(e.target.value)}
                    placeholder="Cari nama dosen atau staff..."
                    className="w-full px-3 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600"
                  />

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void fetchReports(filterStart, filterEnd, filterName)
                      }
                      className="py-2.5 min-h-[40px] bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center space-x-1.5"
                    >
                      <Filter className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Tampilkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingPdf}
                      onClick={() => void handleDownloadPdf()}
                      className="py-2.5 min-h-[40px] bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center space-x-1.5 active:scale-[0.99] transition disabled:opacity-60"
                    >
                      {exportingPdf ? (
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{exportingPdf ? "Proses..." : "Cetak PDF"}</span>
                    </button>
                    <button
                      type="button"
                      disabled={exportingCsv}
                      onClick={() => void handleDownloadCsv()}
                      className="py-2.5 min-h-[40px] bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center space-x-1.5 active:scale-[0.99] transition disabled:opacity-60"
                    >
                      {exportingCsv ? (
                        <Loader2
                          className="w-3.5 h-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{exportingCsv ? "Proses..." : "Unduh CSV"}</span>
                    </button>
                  </div>
                </div>

                <div className="surface-card p-5 space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <h4 className="font-bold text-xs text-slate-800">
                      Daftar Kehadiran
                    </h4>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      {reportTotal} data
                    </span>
                  </div>

                  <div className="space-y-2 text-xs divide-y divide-slate-100 max-h-[460px] overflow-y-auto pr-1">
                    {loadingReport ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Memuat rekapitulasi...
                      </p>
                    ) : reportList.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Data tidak ditemukan untuk filter yang dipilih.
                      </p>
                    ) : (
                      reportList.map((item) => (
                        <div
                          key={item.idTransaksi}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="font-bold text-xs text-slate-900 break-words">
                                {item.namaCivitas}
                              </p>
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-bold rounded border ${
                                  item.status === "WFH"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                }`}
                              >
                                {item.status}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 tabular-nums mt-0.5">
                              {item.tanggal}{" "}
                              <span className="text-slate-300">|</span>{" "}
                              {item.lokasiMasuk || "-"}
                            </p>
                            {(item.status === "WFH" ||
                              (item.keterangan &&
                                item.keterangan !== "Hadir Tepat Waktu")) && (
                              <p className="text-[11px] text-slate-600 mt-0.5 break-words">
                                Ket: {item.keterangan}
                              </p>
                            )}
                          </div>
                          <div className="text-right text-[11px] shrink-0 tabular-nums">
                            <p className="text-emerald-700 font-bold">
                              M: {item.jamMasuk}
                            </p>
                            <p className="text-rose-600 font-bold">
                              P: {item.jamPulang ?? "-"}
                            </p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: PROFIL ADMIN */}
          {activeTab === "profile" && (
            <ProfileSection
              user={adminUser}
              scope="admin"
              onUserUpdated={setAdminUser}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 pt-1.5 px-4 bottom-nav-safe flex justify-around items-center z-40">
        <button
          type="button"
          onClick={() => setActiveTab("users")}
          className={`nav-item flex-1 flex flex-col items-center justify-center text-slate-400 ${activeTab === "users" ? "active" : ""
            }`}
        >
          <Users className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span className="text-[10px]">Akun</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("laporan")}
          className={`nav-item flex-1 flex flex-col items-center justify-center text-slate-400 ${activeTab === "laporan" ? "active" : ""
            }`}
        >
          <FileSpreadsheet className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span className="text-[10px]">Laporan</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`nav-item flex-1 flex flex-col items-center justify-center text-slate-400 ${activeTab === "profile" ? "active" : ""
            }`}
        >
          <UserCog className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span className="text-[10px]">Profil</span>
        </button>
      </nav>

      <UserFormModal
        open={modalOpen}
        mode={modalMode}
        targetUser={selectedUser}
        submitting={modalSubmitting}
        onClose={() => setModalOpen(false)}
        onSubmitCreate={handleCreateUser}
        onSubmitEdit={handleEditUser}
        onConfirmDelete={handleDeleteUser}
      />
    </div>
  );
}

