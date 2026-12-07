"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Loader2,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";

interface AvatarCropModalProps {
  file: File | null;
  onCancel: () => void;
  onConfirm: (croppedBlob: Blob) => Promise<void>;
}

const VIEWPORT_SIZE = 260;
const OUTPUT_SIZE = 400;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;

export function AvatarCropModal({
  file,
  onCancel,
  onConfirm,
}: AvatarCropModalProps) {
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number } | null>(
    null,
  );
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    if (!file) {
      setImgUrl(null);
      setNaturalSize(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setImgUrl(url);
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const getBaseScale = useCallback(
    (w: number, h: number) => {
      return Math.max(VIEWPORT_SIZE / w, VIEWPORT_SIZE / h);
    },
    [],
  );

  const clampOffset = useCallback(
    (x: number, y: number, targetZoom: number) => {
      if (!naturalSize) return { x: 0, y: 0 };
      const baseScale = getBaseScale(naturalSize.w, naturalSize.h);
      const renderedW = naturalSize.w * baseScale * targetZoom;
      const renderedH = naturalSize.h * baseScale * targetZoom;
      const maxX = Math.max(0, (renderedW - VIEWPORT_SIZE) / 2);
      const maxY = Math.max(0, (renderedH - VIEWPORT_SIZE) / 2);
      return {
        x: Math.max(-maxX, Math.min(maxX, x)),
        y: Math.max(-maxY, Math.min(maxY, y)),
      };
    },
    [naturalSize, getBaseScale],
  );

  const handleZoomChange = (nextZoom: number) => {
    const clamped = Math.max(
      MIN_ZOOM,
      Math.min(MAX_ZOOM, Math.round(nextZoom * 100) / 100),
    );
    setZoom(clamped);
    setOffset((prev) => clampOffset(prev.x, prev.y, clamped));
  };

  const nudge = (dx: number, dy: number) => {
    setOffset((prev) => clampOffset(prev.x + dx, prev.y + dy, zoom));
  };

  const handleReset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isUploading) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isDragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(
      clampOffset(
        dragStartRef.current.origX + dx,
        dragStartRef.current.origY + dy,
        zoom,
      ),
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setIsDragging(false);
    dragStartRef.current = null;
  };

  const handleSave = async () => {
    if (!imgRef.current || !naturalSize || isUploading) return;
    setIsUploading(true);
    try {
      const canvas = document.createElement("canvas");
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas tidak tersedia di browser.");

      const baseScale = getBaseScale(naturalSize.w, naturalSize.h);
      const totalScale = baseScale * zoom;
      const renderedW = naturalSize.w * totalScale;
      const renderedH = naturalSize.h * totalScale;
      const ratio = OUTPUT_SIZE / VIEWPORT_SIZE;

      const drawW = renderedW * ratio;
      const drawH = renderedH * ratio;
      const drawX = (OUTPUT_SIZE - drawW) / 2 + offset.x * ratio;
      const drawY = (OUTPUT_SIZE - drawH) / 2 + offset.y * ratio;

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(imgRef.current, drawX, drawY, drawW, drawH);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (result) => {
            if (result) resolve(result);
            else {
              canvas.toBlob(
                (fallback) => {
                  if (fallback) resolve(fallback);
                  else reject(new Error("Gagal memproses gambar profil."));
                },
                "image/jpeg",
                0.86,
              );
            }
          },
          "image/webp",
          0.86,
        );
      });

      await onConfirm(blob);
    } finally {
      setIsUploading(false);
    }
  };

  if (!file || !imgUrl) return null;

  const baseScale = naturalSize ? getBaseScale(naturalSize.w, naturalSize.h) : 1;
  const displayW = naturalSize ? naturalSize.w * baseScale * zoom : VIEWPORT_SIZE;
  const displayH = naturalSize ? naturalSize.h * baseScale * zoom : VIEWPORT_SIZE;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="avatar-crop-title"
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-[60] flex flex-col justify-end sm:justify-center p-3 sm:p-4"
    >
      <div className="bg-white rounded-2xl p-5 w-full max-w-md mx-auto space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3
              id="avatar-crop-title"
              className="font-bold text-slate-900 text-sm"
            >
              Sesuaikan Frame Foto Profil
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Geser posisi dan atur zoom agar wajah pas di dalam lingkaran.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isUploading}
            aria-label="Tutup editor foto"
            className="text-slate-400 hover:text-slate-700 p-2 rounded-xl hover:bg-slate-100 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Interactive Circular Crop Viewport */}
        <div className="flex flex-col items-center">
          <div
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{
              width: VIEWPORT_SIZE,
              height: VIEWPORT_SIZE,
              touchAction: "none",
            }}
            className={`relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 select-none ${
              isDragging ? "cursor-grabbing" : "cursor-grab"
            }`}
          >
            <img
              ref={imgRef}
              src={imgUrl}
              alt="Pratinjau potong foto profil"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                setNaturalSize({
                  w: target.naturalWidth || 400,
                  h: target.naturalHeight || 400,
                });
              }}
              style={{
                width: displayW,
                height: displayH,
                left: "50%",
                top: "50%",
                transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
              }}
              className="absolute max-w-none pointer-events-none select-none"
            />

            {/* Circular Mask Overlay */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                boxShadow: "0 0 0 9999px rgba(11, 19, 34, 0.58)",
                borderRadius: "9999px",
                border: "2px solid rgba(255, 255, 255, 0.9)",
              }}
            />
          </div>
        </div>

        {/* Zoom Controls */}
        <div className="space-y-2.5 bg-slate-50 border border-slate-200/80 rounded-xl p-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
            <span>Perbesaran (Zoom)</span>
            <span className="font-mono tabular-nums text-slate-800">
              {Math.round(zoom * 100)}%
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleZoomChange(zoom - 0.15)}
              disabled={zoom <= MIN_ZOOM || isUploading}
              aria-label="Perkecil foto"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700 transition"
            >
              <ZoomOut className="w-4 h-4" aria-hidden="true" />
            </button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={0.02}
              value={zoom}
              disabled={isUploading}
              aria-label="Atur skala zoom foto"
              onChange={(e) => handleZoomChange(Number.parseFloat(e.target.value))}
              className="flex-1 accent-blue-700 h-2 cursor-pointer"
            />
            <button
              type="button"
              onClick={() => handleZoomChange(zoom + 0.15)}
              disabled={zoom >= MAX_ZOOM || isUploading}
              aria-label="Perbesar foto"
              className="min-w-[44px] min-h-[44px] rounded-xl bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-40 flex items-center justify-center text-slate-700 transition"
            >
              <ZoomIn className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          {/* Accessible position buttons (non-drag alternative) */}
          <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/70">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => nudge(-12, 0)}
                disabled={isUploading}
                aria-label="Geser foto ke kiri"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => nudge(12, 0)}
                disabled={isUploading}
                aria-label="Geser foto ke kanan"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 transition"
              >
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => nudge(0, -12)}
                disabled={isUploading}
                aria-label="Geser foto ke atas"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 transition"
              >
                <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => nudge(0, 12)}
                disabled={isUploading}
                aria-label="Geser foto ke bawah"
                className="min-w-[38px] min-h-[38px] rounded-lg bg-white border border-slate-200 hover:bg-slate-100 flex items-center justify-center text-slate-700 transition"
              >
                <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleReset}
              disabled={isUploading}
              className="min-h-[38px] px-3 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>

        <div className="flex gap-2.5 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={isUploading}
            className="flex-1 min-h-[44px] py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={isUploading || !naturalSize}
            className="flex-1 min-h-[44px] py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-60"
          >
            {isUploading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Mengunggah...</span>
              </>
            ) : (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Simpan Foto</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

