"use client";

import { useEffect } from "react";

export type ToastType = "info" | "success" | "error";

export interface ToastState {
  message: string;
  type: ToastType;
  id: number;
}

interface ToastProps {
  toast: ToastState | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onDismiss, 3600);
    return () => clearTimeout(timer);
  }, [toast, onDismiss]);

  if (!toast) return null;

  const colorClass =
    toast.type === "error"
      ? "bg-rose-600"
      : toast.type === "success"
        ? "bg-emerald-600"
        : "bg-slate-900";

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed top-5 left-1/2 -translate-x-1/2 z-[70] px-4 py-2.5 rounded-xl text-xs font-semibold shadow-xl text-white transition-all duration-200 max-w-[90vw] text-center ${colorClass}`}
    >
      {toast.message}
    </div>
  );
}

