"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Briefcase,
  CalendarDays,
  Eye,
  EyeOff,
  GraduationCap,
  Home,
  Info,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  MapPin,
  RefreshCw,
  ShieldCheck,
  User,
  UserCheck,
  UserCog,
} from "lucide-react";
import {
  DEFAULT_GEOFENCE,
  calculateDistanceMeters,
  parseCoordinate,
} from "@/lib/geo-client";
import { formatJakartaShortDate, getJakartaTimeStr } from "@/lib/time";
import type {
  AbsensiRecord,
  CivitasRole,
  GeofenceSettings,
  PublicUser,
} from "@/lib/types";
import { AppLoadingScreen } from "@/components/shared/AppLoadingScreen";
import { AvatarDisplay } from "@/components/shared/AvatarDisplay";
import { ProfileSection } from "@/components/shared/ProfileSection";
import { Toast, type ToastState, type ToastType } from "@/components/shared/Toast";
import { CameraSelfieModal } from "./CameraSelfieModal";

type CivitasTab = "beranda" | "absensi" | "profile";

interface HistoryCacheEntry {
  list: AbsensiRecord[];
  page: number;
  totalPages: number;
  total: number;
}

const ROLE_OPTIONS: { value: CivitasRole; label: string }[] = [
  { value: "Dosen", label: "Dosen" },
  { value: "Pimpinan", label: "Pimpinan" },
  { value: "Staff", label: "Staff" },
];

export function CivitasApp() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [activeTab, setActiveTab] = useState<CivitasTab>("beranda");
  const [toast, setToast] = useState<ToastState | null>(null);

  // Login form state
  const [loginId, setLoginId] = useState("");
  const [loginPass, setLoginPass] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [loginRole, setLoginRole] = useState<CivitasRole>("Dosen");
  const [loginSubmitting, setLoginSubmitting] = useState(false);

  // Live clock & date
  const [clockText, setClockText] = useState("--:--:--");
  const [todayDateLabel, setTodayDateLabel] = useState("-");

  // Geofence & GPS
  const [geofence, setGeofence] = useState<GeofenceSettings>(DEFAULT_GEOFENCE);
  const [gpsCoords, setGpsCoords] = useState<string>("");
  const [gpsStatusText, setGpsStatusText] = useState("Mencari sinyal GPS...");
  const [distanceMeters, setDistanceMeters] = useState<number | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const gpsAcquiredRef = useRef(false);

  // Attendance state
  const [todayRecord, setTodayRecord] = useState<AbsensiRecord | null>(null);
  const [loadingToday, setLoadingToday] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraType, setCameraType] = useState<"MASUK" | "PULANG">("MASUK");
  const [submittingAbsen, setSubmittingAbsen] = useState(false);

  // History state + in-memory page cache
  const [historyPage, setHistoryPage] = useState(1);
  const [historyData, setHistoryData] = useState<HistoryCacheEntry | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const historyCacheRef = useRef<Record<number, HistoryCacheEntry>>({});

  const notify = useCallback((message: string, type: ToastType = "info") => {
    setToast({ message, type, id: Date.now() });
  }, []);

  // Clock ticker
  useEffect(() => {
    const tick = () => {
      setClockText(getJakartaTimeStr());
      setTodayDateLabel(formatJakartaShortDate());
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  // Recompute distance whenever GPS or geofence updates
  useEffect(() => {
    if (!gpsCoords || !gpsCoords.includes(",")) {
      setDistanceMeters(null);
      return;
    }
    const [latStr, lngStr] = gpsCoords.split(",");
    const uLat = parseCoordinate(latStr, Number.NaN);
    const uLng = parseCoordinate(lngStr, Number.NaN);
    if (Number.isFinite(uLat) && Number.isFinite(uLng)) {
      setDistanceMeters(
        calculateDistanceMeters(uLat, uLng, geofence.lat, geofence.lng),
      );
    }
  }, [gpsCoords, geofence]);

  const initLocation = useCallback(
    (forceReset = false) => {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        setGpsStatusText("GPS Tidak Didukung Browser");
        return;
      }

      if (forceReset) {
        gpsAcquiredRef.current = false;
      }
      if (!gpsAcquiredRef.current) {
        setGpsStatusText("Mencari sinyal GPS...");
      }

      const applyPos = (pos: GeolocationPosition) => {
        gpsAcquiredRef.current = true;
        const coord = `${pos.coords.latitude.toFixed(7)},${pos.coords.longitude.toFixed(7)}`;
        setGpsCoords(coord);
        setGpsStatusText(coord);
      };

      const startWatch = () => {
        if (watchIdRef.current !== null) {
          navigator.geolocation.clearWatch(watchIdRef.current);
        }
        watchIdRef.current = navigator.geolocation.watchPosition(
          applyPos,
          (err) => {
            if (gpsAcquiredRef.current) return;
            if (err.code === 1) {
              setGpsStatusText("Izin Lokasi Ditolak");
              notify("Aktifkan izin lokasi di pengaturan browser Anda.", "error");
            } else if (err.code === 2) {
              setGpsStatusText("Sinyal GPS Lemah");
            } else {
              setGpsStatusText("Menunggu sinyal GPS...");
            }
          },
          { enableHighAccuracy: true, timeout: 25000, maximumAge: 5000 },
        );
      };

      navigator.geolocation.getCurrentPosition(
        (pos) => {
          applyPos(pos);
          startWatch();
        },
        () => {
          startWatch();
        },
        { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 },
      );
    },
    [notify],
  );

  useEffect(() => {
    return () => {
      if (
        typeof navigator !== "undefined" &&
        navigator.geolocation &&
        watchIdRef.current !== null
      ) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const res = await fetch("/api/settings");
      const data = (await res.json()) as {
        success?: boolean;
        settings?: GeofenceSettings;
      };
      if (data.success && data.settings) {
        setGeofence(data.settings);
      }
    } catch {
      // Gunakan fallback default
    }
  }, []);

  const fetchToday = useCallback(async () => {
    setLoadingToday(true);
    try {
      const res = await fetch("/api/absensi/today");
      const data = (await res.json()) as {
        success?: boolean;
        data?: AbsensiRecord | null;
      };
      if (res.ok && data.success) {
        setTodayRecord(data.data ?? null);
      }
    } catch {
      // Abaikan gangguan sementara
    } finally {
      setLoadingToday(false);
    }
  }, []);

  const fetchHistory = useCallback(
    async (page: number, force = false) => {
      if (!force && historyCacheRef.current[page]) {
        setHistoryData(historyCacheRef.current[page]);
        return;
      }

      setLoadingHistory(true);
      try {
        const res = await fetch(`/api/absensi?page=${page}&limit=6`);
        const data = (await res.json()) as {
          success?: boolean;
          list?: AbsensiRecord[];
          page?: number;
          totalPages?: number;
          total?: number;
        };
        if (res.ok && data.success) {
          const entry: HistoryCacheEntry = {
            list: data.list ?? [],
            page: data.page ?? page,
            totalPages: data.totalPages ?? 1,
            total: data.total ?? 0,
          };
          historyCacheRef.current[page] = entry;
          setHistoryData(entry);
        }
      } catch {
        notify("Gagal memuat riwayat presensi.", "error");
      } finally {
        setLoadingHistory(false);
      }
    },
    [notify],
  );

  // Initial session check
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch("/api/auth/me?scope=civitas");
        const data = (await res.json()) as {
          authenticated?: boolean;
          user?: PublicUser | null;
        };
        if (active && data.authenticated && data.user) {
          setUser(data.user);
        }
      } finally {
        if (active) setBooting(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // Load dashboard data once authenticated
  useEffect(() => {
    if (!user) return;
    historyCacheRef.current = {};
    void fetchSettings();
    void fetchToday();
    initLocation(false);
  }, [user, fetchSettings, fetchToday, initLocation]);

  useEffect(() => {
    if (user && activeTab === "absensi") {
      void fetchHistory(historyPage, false);
    }
  }, [user, activeTab, historyPage, fetchHistory]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loginSubmitting) return;

    const cleanId = loginId.trim();
    const cleanPass = loginPass.trim();
    if (!cleanId || !cleanPass) {
      notify("Isi username atau email dan password.", "error");
      return;
    }

    setLoginSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: cleanId,
          password: cleanPass,
          role: loginRole,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        user?: PublicUser;
      };

      if (!res.ok || !data.success || !data.user) {
        notify(data.message ?? "Login gagal.", "error");
        return;
      }

      setUser(data.user);
      setLoginPass("");
      setActiveTab("beranda");
      notify(data.message ?? "Login berhasil.", "success");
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
      body: JSON.stringify({ scope: "civitas" }),
    }).catch(() => {});

    setUser(null);
    setTodayRecord(null);
    setHistoryData(null);
    historyCacheRef.current = {};
    setActiveTab("beranda");
    notify("Anda telah keluar dari sistem.", "info");
  };

  const hasMasuk = Boolean(todayRecord?.jamMasuk);
  const hasPulang = Boolean(todayRecord?.jamPulang);

  const openAbsenModal = (type: "MASUK" | "PULANG") => {
    if (type === "MASUK" && hasMasuk) {
      notify(
        `Anda sudah mencatat Absen Masuk hari ini (${todayRecord?.jamMasuk}).`,
        "info",
      );
      return;
    }
    if (type === "PULANG" && !hasMasuk) {
      notify(
        "Lakukan Absen Masuk terlebih dahulu sebelum Absen Pulang.",
        "error",
      );
      return;
    }
    if (type === "PULANG" && hasPulang) {
      notify(
        `Anda sudah mencatat Absen Pulang hari ini (${todayRecord?.jamPulang}).`,
        "info",
      );
      return;
    }
    setCameraType(type);
    setCameraOpen(true);
  };

  const isOutsideRadius =
    geofence.isActive &&
    distanceMeters !== null &&
    distanceMeters > geofence.radius;

  const handleConfirmAbsen = async (customNote: string) => {
    if (submittingAbsen) return;

    if (geofence.isActive && !gpsCoords) {
      notify(
        "Koordinat GPS belum terdeteksi. Ketuk bar GPS untuk muat ulang.",
        "error",
      );
      return;
    }

    const trimmedNote = customNote.trim();
    if (isOutsideRadius && cameraType === "MASUK" && trimmedNote.length < 3) {
      notify(
        "Anda di luar radius kampus. Isi keterangan WFH terlebih dahulu (minimal 3 karakter).",
        "error",
      );
      return;
    }

    setSubmittingAbsen(true);
    try {
      const res = await fetch("/api/absensi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: cameraType,
          lokasi: gpsCoords,
          keterangan: isOutsideRadius ? trimmedNote : "Hadir Tepat Waktu",
          selfieConfirmed: true,
        }),
      });
      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        data?: AbsensiRecord | null;
      };

      if (!res.ok || !data.success) {
        notify(data.message ?? "Gagal mencatat presensi.", "error");
        return;
      }

      if (data.data) {
        setTodayRecord(data.data);
      } else {
        await fetchToday();
      }
      historyCacheRef.current = {};
      setCameraOpen(false);
      notify(data.message ?? "Presensi berhasil dicatat.", "success");
    } catch {
      notify("Gagal mengirim presensi ke server.", "error");
    } finally {
      setSubmittingAbsen(false);
    }
  };

  const gpsBadge = !geofence.isActive
    ? {
        label: "GPS OFF",
        cls: "bg-slate-100 text-slate-600",
      }
    : distanceMeters === null
      ? {
          label: "- m",
          cls: "bg-blue-50 text-blue-700",
        }
      : distanceMeters <= geofence.radius
        ? {
            label: `${Math.round(distanceMeters)} m`,
            cls: "bg-emerald-100 text-emerald-700",
          }
        : {
            label: `${Math.round(distanceMeters)} m`,
            cls: "bg-rose-100 text-rose-700",
          };

  const pageTitleMap: Record<CivitasTab, string> = {
    beranda: "Beranda",
    absensi: "Riwayat Absensi",
    profile: "Profil Akun",
  };

  if (booting) {
    return <AppLoadingScreen text="Memeriksa sesi login..." />;
  }

  // LOGIN SCREEN (KHUSUS CIVITAS: PIMPINAN, DOSEN, STAFF)
  if (!user) {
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
              <h1 className="text-xl font-bold text-white mt-4 tracking-tight">
                Sistem Presensi Akademik
              </h1>
              <p className="text-xs text-slate-400 mt-1 leading-relaxed">
                INN Al-Farabi Pangandaran
              </p>
            </div>

            <div className="bg-[#16243d] text-slate-300 px-3.5 py-2.5 rounded-xl flex items-center space-x-2.5 text-xs mb-5 border border-[#243658]">
              <ShieldCheck
                className="w-4 h-4 text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>Masuk dengan username atau email terdaftar.</span>
            </div>

            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-id"
                  className="block text-[11px] font-semibold text-slate-300 tracking-wide uppercase mb-1.5"
                >
                  Username atau Email
                </label>
                <div className="relative flex items-center">
                  <User
                    className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    id="login-id"
                    required
                    autoComplete="username"
                    value={loginId}
                    onChange={(e) => setLoginId(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 min-h-[44px] bg-[#0d1626] border border-[#243352] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
                    placeholder="username atau email@alfarabi.ac.id"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="login-pass"
                  className="block text-[11px] font-semibold text-slate-300 tracking-wide uppercase mb-1.5"
                >
                  Password
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="w-4 h-4 text-slate-400 absolute left-3.5 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type={showPass ? "text" : "password"}
                    id="login-pass"
                    required
                    autoComplete="current-password"
                    value={loginPass}
                    onChange={(e) => setLoginPass(e.target.value)}
                    className="w-full pl-10 pr-11 py-2.5 min-h-[44px] bg-[#0d1626] border border-[#243352] rounded-xl text-sm text-white placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition"
                    placeholder="Masukkan password"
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

              <div>
                <span className="block text-[11px] font-semibold text-slate-300 tracking-wide uppercase mb-1.5">
                  Peran Civitas
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {ROLE_OPTIONS.map((opt) => {
                    const active = loginRole === opt.value;
                    const IconComp =
                      opt.value === "Pimpinan"
                        ? UserCheck
                        : opt.value === "Staff"
                          ? Briefcase
                          : GraduationCap;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setLoginRole(opt.value)}
                        aria-pressed={active}
                        className={`role-option-btn flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border ${
                          active ? "active-role" : ""
                        }`}
                      >
                        <IconComp
                          className={`w-4 h-4 ${
                            active ? "text-blue-700" : "text-slate-400"
                          }`}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-xs">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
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
                    <span>Masuk</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </>
                )}
              </button>
            </form>

            <p className="text-center text-[11px] text-slate-500 mt-6">
              INN Al-Farabi Pangandaran
            </p>
          </div>
        </div>
      </div>
    );
  }

  // MAIN CIVITAS DASHBOARD
  return (
    <div className="flex-1 flex flex-col md:flex-row w-full min-h-screen overflow-x-hidden">
      <Toast toast={toast} onDismiss={() => setToast(null)} />

      {/* DESKTOP / TABLET SIDEBAR */}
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
              INN Al-Farabi
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              Sistem Presensi Civitas
            </p>
          </div>
        </div>

        <div className="p-4 mx-3 mt-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center space-x-3">
          <AvatarDisplay src={user.fotoProfil} name={user.nama} />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-900 truncate">
              {user.nama}
            </p>
            <span className="inline-block mt-0.5 px-2 py-0.5 text-[10px] font-semibold rounded-md bg-blue-50 text-blue-700 border border-blue-200 uppercase">
              {user.role}
            </span>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          <button
            type="button"
            onClick={() => setActiveTab("beranda")}
            className={`sidebar-item w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 ${
              activeTab === "beranda" ? "active" : ""
            }`}
          >
            <Home className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Beranda</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("absensi")}
            className={`sidebar-item w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 ${
              activeTab === "absensi" ? "active" : ""
            }`}
          >
            <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Riwayat Absensi</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("profile")}
            className={`sidebar-item w-full flex items-center space-x-3 px-3.5 py-2.5 rounded-xl text-sm text-slate-600 hover:bg-slate-50 ${
              activeTab === "profile" ? "active" : ""
            }`}
          >
            <UserCog className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Profil Akun</span>
          </button>
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between px-2 text-xs text-slate-500">
            <div className="flex items-center space-x-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>Terhubung</span>
            </div>
            <span className="font-mono font-semibold text-slate-700 tabular-nums">
              {clockText.slice(0, 5)} WIB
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
        {/* MOBILE TOP HEADER */}
        <header className="md:hidden bg-[#0f2442] text-white pt-5 pb-12 px-4 rounded-b-[28px] shadow-md relative">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="text-xs font-medium text-slate-200">Online</span>
              <span className="text-slate-400 text-xs">|</span>
              <span className="text-xs font-mono font-semibold text-slate-100 tabular-nums">
                {clockText}
              </span>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs bg-white/10 hover:bg-white/20 px-3 py-1.5 min-h-[36px] rounded-lg text-white transition flex items-center space-x-1.5"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Keluar</span>
            </button>
          </div>

          <div className="flex items-center space-x-3.5 px-1">
            <AvatarDisplay
              src={user.fotoProfil}
              name={user.nama}
              sizeClass="w-14 h-14"
              borderClass="border-2 border-white/40 shadow"
              textSizeClass="text-base"
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base font-bold tracking-tight text-white truncate">
                  {user.nama}
                </h1>
                <span className="bg-emerald-500/90 text-white text-[10px] font-bold px-2 py-0.5 rounded-md uppercase">
                  {user.role}
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5 truncate">
                @{user.username}
                {user.email ? ` | ${user.email}` : ""}
              </p>
            </div>
          </div>

          <div className="absolute -bottom-6 left-4 right-4">
            <button
              type="button"
              onClick={() => {
                initLocation(true);
                notify("Memperbarui sinyal GPS...", "info");
              }}
              className="w-full bg-white px-4 py-3 rounded-2xl shadow-md border border-slate-200 flex items-center justify-between text-xs text-slate-700 active:scale-[0.99] transition text-left"
              title="Ketuk untuk perbarui sinyal GPS"
            >
              <div className="flex items-center space-x-2 overflow-hidden mr-2">
                <MapPin
                  className="w-4 h-4 text-blue-700 shrink-0"
                  aria-hidden="true"
                />
                <span className="font-mono text-slate-700 font-semibold text-[11px] truncate tabular-nums">
                  {gpsStatusText}
                </span>
              </div>
              <span
                className={`px-2.5 py-1 text-[10px] font-bold rounded-full shrink-0 tabular-nums ${gpsBadge.cls}`}
              >
                {gpsBadge.label}
              </span>
            </button>
          </div>
        </header>

        {/* DESKTOP TOP BAR */}
        <header className="hidden md:flex items-center justify-between bg-white border-b border-slate-200 px-6 lg:px-8 py-3.5 sticky top-0 z-20">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {pageTitleMap[activeTab]}
            </h2>
            <p className="text-xs text-slate-500">
              {user.nama} ({user.role})
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              initLocation(true);
              notify("Memperbarui sinyal GPS...", "info");
            }}
            className="flex items-center space-x-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 text-xs transition"
            title="Ketuk untuk perbarui sinyal GPS"
          >
            <MapPin
              className="w-3.5 h-3.5 text-blue-700 shrink-0"
              aria-hidden="true"
            />
            <span className="font-mono text-slate-700 text-[11px] max-w-[180px] truncate tabular-nums">
              {gpsStatusText}
            </span>
            <span
              className={`px-2 py-0.5 text-[10px] font-bold rounded-full tabular-nums ${gpsBadge.cls}`}
            >
              {gpsBadge.label}
            </span>
          </button>
        </header>

        {/* MAIN PAGE CONTENT */}
        <main className="w-full max-w-5xl mx-auto px-4 md:px-6 lg:px-8 pt-10 md:pt-7 flex-1">
          {activeTab === "beranda" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Action & Clock Card */}
              <div className="lg:col-span-7 surface-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-500">
                      Presensi Harian
                    </p>
                    <h3 className="text-base font-bold text-slate-900 mt-0.5">
                      Catat Kehadiran Anda
                    </h3>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-extrabold text-slate-900 font-mono tabular-nums leading-none">
                      {clockText}
                    </div>
                    <span className="text-[11px] text-slate-500">WIB</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={hasMasuk || loadingToday}
                    onClick={() => openAbsenModal("MASUK")}
                    className="btn-action-masuk text-white p-4 rounded-xl flex flex-col items-center justify-center text-center min-h-[104px]"
                  >
                    <LogIn className="w-6 h-6 mb-2" aria-hidden="true" />
                    <span className="font-bold text-sm">Absen Masuk</span>
                    <span className="text-[11px] opacity-85 mt-0.5">
                      {hasMasuk
                        ? `Tercatat ${todayRecord?.jamMasuk}`
                        : "Mulai kerja / mengajar"}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={!hasMasuk || hasPulang || loadingToday}
                    onClick={() => openAbsenModal("PULANG")}
                    className="btn-action-pulang text-white p-4 rounded-xl flex flex-col items-center justify-center text-center min-h-[104px]"
                  >
                    <LogOut className="w-6 h-6 mb-2" aria-hidden="true" />
                    <span className="font-bold text-sm">Absen Pulang</span>
                    <span className="text-[11px] opacity-85 mt-0.5">
                      {!hasMasuk
                        ? "Absen masuk dahulu"
                        : hasPulang
                          ? `Tercatat ${todayRecord?.jamPulang}`
                          : "Selesai tugas hari ini"}
                    </span>
                  </button>
                </div>

                <div className="bg-slate-50 border border-slate-200/80 rounded-xl px-3.5 py-2.5 flex items-center space-x-2 text-xs text-slate-600">
                  <Info
                    className="w-4 h-4 text-slate-500 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {!hasMasuk
                      ? "Lakukan Absen Masuk terlebih dahulu sebelum mengaktifkan Absen Pulang."
                      : !hasPulang
                        ? `Absen Masuk tercatat pukul ${todayRecord?.jamMasuk}. Anda dapat melakukan Absen Pulang setelah selesai bertugas.`
                        : `Presensi masuk (${todayRecord?.jamMasuk}) dan pulang (${todayRecord?.jamPulang}) hari ini sudah lengkap.`}
                  </span>
                </div>
              </div>

              {/* Today Summary Card */}
              <div className="lg:col-span-5 surface-card p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-bold text-sm text-slate-900">
                    Absen Hari Ini
                  </h3>
                  <span className="text-xs font-semibold px-2.5 py-1 bg-slate-100 text-slate-700 rounded-lg tabular-nums">
                    {todayDateLabel}
                  </span>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-200">
                  <table className="w-full fluid-table text-left">
                    <thead className="bg-slate-900 text-white font-semibold">
                      <tr>
                        <th className="py-2.5 px-2.5">Tanggal</th>
                        <th className="py-2.5 px-2">Masuk</th>
                        <th className="py-2.5 px-2">Pulang</th>
                        <th className="py-2.5 px-2.5">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 bg-white text-slate-700 tabular-nums">
                      {loadingToday ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-5 text-center text-slate-400 text-xs"
                          >
                            Memuat data hari ini...
                          </td>
                        </tr>
                      ) : !todayRecord ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-5 text-center text-slate-400 text-xs"
                          >
                            Belum ada catatan hari ini
                          </td>
                        </tr>
                      ) : (
                        <tr>
                          <td className="py-3 px-2.5 font-mono text-slate-700">
                            {todayRecord.tanggal}
                          </td>
                          <td className="py-3 px-2 font-bold text-emerald-700">
                            {todayRecord.jamMasuk}
                          </td>
                          <td className="py-3 px-2 font-bold text-rose-600">
                            {todayRecord.jamPulang ?? "-"}
                          </td>
                          <td className="py-3 px-2.5">
                            <div className="space-y-1">
                              <span
                                className={`inline-block px-2 py-0.5 border rounded-md text-[10px] font-bold ${
                                  todayRecord.status === "WFH"
                                    ? "bg-amber-50 text-amber-700 border-amber-200"
                                    : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                }`}
                              >
                                {todayRecord.status}
                              </span>
                              {todayRecord.keterangan && (
                                <p className="text-[11px] text-slate-600 leading-snug break-words">
                                  {todayRecord.keterangan}
                                </p>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {activeTab === "absensi" && (
            <div className="surface-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="font-bold text-base text-slate-900">
                    Riwayat Presensi
                  </h3>
                  <p className="text-xs text-slate-500">
                    Daftar catatan masuk dan pulang pribadi
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void fetchHistory(historyPage, true)}
                  className="px-3 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold flex items-center space-x-1.5 transition"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Muat Ulang</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {loadingHistory && !historyData ? (
                  <p className="text-xs text-slate-400 text-center py-6 col-span-full">
                    Memuat riwayat...
                  </p>
                ) : !historyData || historyData.list.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6 col-span-full">
                    Belum ada riwayat presensi.
                  </p>
                ) : (
                  historyData.list.map((item) => (
                    <div
                      key={item.idTransaksi}
                      className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-xs text-slate-900 tabular-nums">
                          {item.tanggal}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5 break-words">
                          {item.namaCivitas}
                        </p>
                        <p className="text-[11px] text-slate-400 font-mono">
                          {item.idTransaksi}
                        </p>
                        <p className="text-[11px] mt-1.5 tabular-nums">
                          <span className="text-emerald-700 font-semibold">
                            Masuk: {item.jamMasuk}
                          </span>
                          <span className="text-slate-300 mx-1.5">|</span>
                          <span className="text-rose-600 font-semibold">
                            Pulang: {item.jamPulang ?? "-"}
                          </span>
                        </p>
                        {(item.status === "WFH" ||
                          (item.keterangan &&
                            item.keterangan !== "Hadir Tepat Waktu")) && (
                          <p className="text-[11px] text-slate-600 mt-1 break-words">
                            Ket: {item.keterangan}
                          </p>
                        )}
                      </div>
                      <span
                        className={`px-2.5 py-1 border text-[10px] font-bold rounded-lg shrink-0 ${
                          item.status === "WFH"
                            ? "bg-amber-50 text-amber-700 border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                  ))
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs text-slate-600">
                <button
                  type="button"
                  disabled={historyPage <= 1}
                  onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                  className="px-3.5 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 rounded-xl font-semibold transition disabled:opacity-40"
                >
                  Sebelumnya
                </button>
                <span className="font-medium tabular-nums">
                  Halaman {historyData?.page ?? historyPage} /{" "}
                  {historyData?.totalPages ?? 1}
                </span>
                <button
                  type="button"
                  disabled={historyPage >= (historyData?.totalPages ?? 1)}
                  onClick={() =>
                    setHistoryPage((p) =>
                      Math.min(historyData?.totalPages ?? 1, p + 1),
                    )
                  }
                  className="px-3.5 py-2 min-h-[38px] bg-slate-100 hover:bg-slate-200 rounded-xl font-semibold transition disabled:opacity-40"
                >
                  Berikutnya
                </button>
              </div>
            </div>
          )}

          {activeTab === "profile" && (
            <ProfileSection
              user={user}
              scope="civitas"
              onUserUpdated={setUser}
              onNotify={notify}
            />
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM NAVIGATION */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white/95 backdrop-blur-md border-t border-slate-200 pt-1.5 px-4 bottom-nav-safe flex justify-around items-center z-40">
        <button
          type="button"
          onClick={() => setActiveTab("beranda")}
          className={`nav-item flex-1 flex flex-col items-center justify-center text-slate-400 ${
            activeTab === "beranda" ? "active" : ""
          }`}
        >
          <Home className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span className="text-[10px]">Beranda</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("absensi")}
          className={`nav-item flex-1 flex flex-col items-center justify-center text-slate-400 ${
            activeTab === "absensi" ? "active" : ""
          }`}
        >
          <CalendarDays className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span className="text-[10px]">Absensi</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("profile")}
          className={`nav-item flex-1 flex flex-col items-center justify-center text-slate-400 ${
            activeTab === "profile" ? "active" : ""
          }`}
        >
          <UserCog className="w-5 h-5 mb-0.5" aria-hidden="true" />
          <span className="text-[10px]">Profil</span>
        </button>
      </nav>

      <CameraSelfieModal
        open={cameraOpen}
        absenType={cameraType}
        submitting={submittingAbsen}
        isOutsideRadius={isOutsideRadius}
        distanceMeters={distanceMeters}
        maxRadius={geofence.radius}
        onClose={() => setCameraOpen(false)}
        onConfirmSubmit={handleConfirmAbsen}
      />
    </div>
  );
}

