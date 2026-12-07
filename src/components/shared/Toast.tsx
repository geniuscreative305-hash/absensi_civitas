"use client";

import { useEffect, useRef } from "react";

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
  const onDismissRef = useRef(onDismiss);

  useEffect(() => {
    onDismissRef.current = onDismiss;
  }, [onDismiss]);

  const toastId = toast?.id;

  useEffect(() => {
    if (toastId === undefined) return;
    const timer = setTimeout(() => {
      onDismissRef.current();
    }, 3500);
    return () => clearTimeout(timer);
  }, [toastId]);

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
