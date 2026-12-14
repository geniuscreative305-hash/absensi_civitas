"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  formatJakartaDateTime,
  formatJakartaLongDate,
  getJakartaDateCompact,
  getJakartaTimeStr,
} from "./time";
import type { AbsensiRecord } from "./types";

interface SummaryRow {
  namaCivitas: string;
  jumlahHadir: number;
}

interface ExportPdfParams {
  list: AbsensiRecord[];
  summary: SummaryRow[];
  startDate?: string;
  endDate?: string;
  searchName?: string;
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch("/logo-alfarabi.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error("Gagal membaca logo"));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function generateOfficialAttendancePdf({
  list,
  summary,
  startDate,
  endDate,
  searchName,
}: ExportPdfParams): Promise<string> {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const now = new Date();
  const printedAt = formatJakartaDateTime(now);
  const longDate = formatJakartaLongDate(now);
  const totalRows = list.length;

  const logoDataUrl = await loadLogoDataUrl();

  // HALAMAN 1: KOP RESMI + REKAPITULASI AKUMULASI + TANDA TANGAN REKTOR
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, "PNG", marginX, 11, 20, 20);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(29, 78, 216);
  doc.text("INSTITUT NASIONAL NUSANTARA AL FARABI", pageWidth / 2 + 5, 17, {
    align: "center",
  });

  doc.setFontSize(11);
  doc.setTextColor(15, 23, 42);
  doc.text("REKAPITULASI LAPORAN KEHADIRAN", pageWidth / 2 + 5, 23.5, {
    align: "center",
  });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(`Dicetak Pada: ${printedAt} WIB`, pageWidth / 2 + 5, 29, {
    align: "center",
  });

  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(0.8);
  doc.line(marginX, 34, pageWidth - marginX, 34);

  const periodStr = `Periode: ${startDate || "Semua Tanggal"} s/d ${endDate || "Semua Tanggal"}${
    searchName ? `  |  Nama: ${searchName}` : ""
  }  |  Total Hadir: ${totalRows} Kali`;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(periodStr, marginX, 41);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(
    "Rekapitulasi Akumulasi Kehadiran Per Dosen / Civitas",
    marginX,
    49,
  );

  const summaryBody =
    summary.length > 0
      ? summary.map((row, idx) => [
          String(idx + 1),
          row.namaCivitas,
          `${row.jumlahHadir} Kali`,
        ])
      : [
          [
            "-",
            "Tidak ada data akumulasi kehadiran untuk filter yang dipilih.",
            "0 Kali",
          ],
        ];

  autoTable(doc, {
    startY: 52,
    margin: { left: marginX, right: marginX },
    head: [["No", "Nama Dosen / Civitas", "Jumlah Hadir"]],
    body: summaryBody,
    foot:
      summary.length > 0
        ? [["", "Total Akumulasi:", `${totalRows} Kali`]]
        : undefined,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 9,
      cellPadding: 2.6,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: "bold",
      lineColor: [148, 163, 184],
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [29, 78, 216],
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 14, halign: "center" },
      1: { halign: "left", fontStyle: "bold" },
      2: {
        cellWidth: 34,
        halign: "center",
        textColor: [29, 78, 216],
        fontStyle: "bold",
      },
    },
  });

  const lastAutoTableY =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable
      ?.finalY ?? 100;

  let sigY = lastAutoTableY + 14;
  if (sigY > 245) {
    doc.addPage();
    sigY = 24;
  }

  const sigCenterX = pageWidth - marginX - 38;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(30, 41, 59);
  doc.text(`Pangandaran, ${longDate}`, sigCenterX, sigY, { align: "center" });
  doc.text("Mengetahui,", sigCenterX, sigY + 5, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.text("Rektor", sigCenterX, sigY + 10, { align: "center" });
  doc.text(
    "( Dr. Dasep Supriatna U, M.Pd.I.,M.Ag.,Ph.D )",
    sigCenterX,
    sigY + 30,
    { align: "center" },
  );

  // HALAMAN LAMPIRAN: RINCIAN KEHADIRAN HARIAN
  doc.addPage();
  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text("LAMPIRAN: RINCIAN KEHADIRAN HARIAN CIVITAS", marginX, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.setTextColor(71, 85, 105);
  doc.text(periodStr, marginX, 23.5);

  doc.setDrawColor(29, 78, 216);
  doc.setLineWidth(0.7);
  doc.line(marginX, 27, pageWidth - marginX, 27);

  const detailBody =
    list.length > 0
      ? list.map((item, idx) => [
          String(idx + 1),
          item.namaCivitas,
          item.tanggal,
          item.jamMasuk || "-",
          item.jamPulang || "-",
          item.status === "WFH" && item.keterangan
            ? `WFH (${item.keterangan})`
            : item.status || "Hadir",
        ])
      : [["-", "Tidak ada data kehadiran untuk filter yang dipilih.", "-", "-", "-", "-"]];

  autoTable(doc, {
    startY: 31,
    margin: { left: marginX, right: marginX },
    head: [["No", "Nama", "Tanggal", "Masuk", "Pulang", "Status"]],
    body: detailBody,
    foot:
      list.length > 0
        ? [
            [
              "",
              "",
              "",
              "",
              summary.length === 1
                ? `Total (${summary[0].namaCivitas}):`
                : "Total Keseluruhan:",
              `${totalRows} Kali`,
            ],
          ]
        : undefined,
    theme: "grid",
    styles: {
      font: "helvetica",
      fontSize: 8.5,
      cellPadding: 2.3,
      lineColor: [203, 213, 225],
      lineWidth: 0.25,
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [226, 232, 240],
      textColor: [15, 23, 42],
      fontStyle: "bold",
      lineColor: [148, 163, 184],
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [29, 78, 216],
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 11, halign: "center" },
      1: { halign: "left", fontStyle: "bold" },
      2: { cellWidth: 25, halign: "center" },
      3: { cellWidth: 21, halign: "center", textColor: [5, 150, 105], fontStyle: "bold" },
      4: { cellWidth: 21, halign: "center", textColor: [225, 29, 72], fontStyle: "bold" },
      5: { cellWidth: 22, halign: "center" },
    },
  });

  const stamp = `${getJakartaDateCompact(now)}_${getJakartaTimeStr(now).replace(/:/g, "")}`;
  const filename = `Laporan_Kehadiran_INN_AlFarabi_${stamp}.pdf`;
  doc.save(filename);
  return filename;
}

