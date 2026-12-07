const JAKARTA_TZ = "Asia/Jakarta";

const BULAN_ID = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

export function getJakartaDateStr(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: JAKARTA_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const y = parts.find((p) => p.type === "year")?.value ?? "2026";
  const m = parts.find((p) => p.type === "month")?.value ?? "01";
  const d = parts.find((p) => p.type === "day")?.value ?? "01";
  return `${y}-${m}-${d}`;
}

export function getJakartaDateCompact(date: Date = new Date()): string {
  return getJakartaDateStr(date).replace(/-/g, "");
}

export function getJakartaTimeStr(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: JAKARTA_TZ,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hh = parts.find((p) => p.type === "hour")?.value ?? "00";
  const mm = parts.find((p) => p.type === "minute")?.value ?? "00";
  const ss = parts.find((p) => p.type === "second")?.value ?? "00";
  return `${hh}:${mm}:${ss}`;
}

export function formatJakartaLongDate(date: Date = new Date()): string {
  const iso = getJakartaDateStr(date);
  const [y, m, d] = iso.split("-");
  const monthIdx = Math.max(0, Math.min(11, parseInt(m, 10) - 1));
  return `${d} ${BULAN_ID[monthIdx]} ${y}`;
}

export function formatJakartaDateTime(date: Date = new Date()): string {
  const longDate = formatJakartaLongDate(date);
  const time = getJakartaTimeStr(date).slice(0, 5);
  return `${longDate} ${time}`;
}

export function formatJakartaShortDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: JAKARTA_TZ,
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

