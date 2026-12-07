"use client";

interface AppLoadingScreenProps {
  text?: string;
}

export function AppLoadingScreen({
  text = "Menyiapkan aplikasi...",
}: AppLoadingScreenProps) {
  return (
    <div className="fixed inset-0 z-50 bg-[#0b1322] text-slate-100 flex flex-col items-center justify-center px-5 py-8 min-h-[100dvh]">
      <div className="w-full max-w-xs sm:max-w-sm mx-auto flex flex-col items-center text-center space-y-5">
        <div className="w-16 h-16 sm:w-20 sm:h-20 bg-white rounded-full p-2 shadow-lg flex items-center justify-center border-2 border-slate-700/60 overflow-hidden">
          <img
            src="/logo-alfarabi.png"
            alt="Logo INN Al-Farabi"
            className="w-full h-full object-contain"
          />
        </div>
        <div className="space-y-1">
          <p className="text-sm sm:text-base font-bold text-white tracking-tight">
            Sistem Presensi Akademik
          </p>
          <p className="text-xs text-slate-400">INN Al-Farabi Pangandaran</p>
        </div>
        <div className="flex items-center space-x-2.5 px-4 py-2 rounded-full bg-[#111c30] border border-[#1f2f4d]">
          <span className="w-4 h-4 border-2 border-slate-600 border-t-blue-500 rounded-full animate-spin shrink-0" />
          <span className="text-xs text-slate-300 font-medium">{text}</span>
        </div>
      </div>
    </div>
  );
}

