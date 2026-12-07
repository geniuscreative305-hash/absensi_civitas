"use client";

import { useState } from "react";

interface AvatarDisplayProps {
  src?: string | null;
  name: string;
  sizeClass?: string;
  borderClass?: string;
  textSizeClass?: string;
}

function getInitials(name: string): string {
  const clean = name
    .replace(/\b(dr|drs|dra|h|hj|ir|prof|kh|ust|m\.pd|s\.pd|s\.kom|m\.ag)\b\.?/gi, "")
    .replace(/[^a-zA-Z\s]/g, " ")
    .trim();
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AF";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function AvatarDisplay({
  src,
  name,
  sizeClass = "w-10 h-10",
  borderClass = "border border-slate-200",
  textSizeClass = "text-xs",
}: AvatarDisplayProps) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const validSrc = src && src.trim() !== "" && failedSrc !== src ? src : null;

  if (validSrc) {
    return (
      <img
        src={validSrc}
        alt={`Foto profil ${name}`}
        onError={() => setFailedSrc(src ?? null)}
        className={`${sizeClass} rounded-full object-cover ${borderClass} shrink-0 bg-slate-100`}
      />
    );
  }

  return (
    <div
      aria-label={`Avatar ${name}`}
      className={`${sizeClass} rounded-full ${borderClass} shrink-0 bg-[#1e3a8a] text-white font-bold ${textSizeClass} flex items-center justify-center select-none`}
    >
      {getInitials(name)}
    </div>
  );
}

