"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Aperture, Camera, Check, Loader2, X } from "lucide-react";

interface CameraSelfieModalProps {
  open: boolean;
  absenType: "MASUK" | "PULANG";
  submitting: boolean;
  isOutsideRadius: boolean;
  distanceMeters: number | null;
  maxRadius: number;
  onClose: () => void;
  onConfirmSubmit: (customNote: string) => Promise<void>;
}

export function CameraSelfieModal({
  open,
  absenType,
  submitting,
  isOutsideRadius,
  distanceMeters,
  maxRadius,
  onClose,
  onConfirmSubmit,
}: CameraSelfieModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nativeInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<
    "loading" | "live" | "fallback" | "captured"
  >("loading");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [customNote, setCustomNote] = useState("");

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const clearPreview = useCallback(() => {
    setPreviewUrl((prev) => {
      if (prev && prev.startsWith("blob:")) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraState("loading");

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState("fallback");
      return;
    }

    const constraintsList: MediaStreamConstraints[] = [
      {
        video: {
          facingMode: "user",
          width: { ideal: 640 },
          height: { ideal: 480 },
        },
        audio: false,
      },
      { video: { facingMode: "user" }, audio: false },
      { video: true, audio: false },
    ];

    for (const constraints of constraintsList) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        setCameraState("live");
        return;
      } catch {
        // Coba constraint berikutnya
      }
    }

    setCameraState("fallback");
  }, [stopStream]);

  useEffect(() => {
    if (open) {
      clearPreview();
      setCustomNote("");
      void startCamera();
    } else {
      stopStream();
      clearPreview();
      setCustomNote("");
    }
    return () => {
      stopStream();
    };
  }, [open, startCamera, stopStream, clearPreview]);

  const handleTakeSnapshot = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const vw = video.videoWidth || 480;
    const vh = video.videoHeight || 360;
    const maxDim = 480;
    let targetW = vw;
    let targetH = vh;

    if (vw > vh && vw > maxDim) {
      targetH = Math.round((vh * maxDim) / vw);
      targetW = maxDim;
    } else if (vh >= vw && vh > maxDim) {
      targetW = Math.round((vw * maxDim) / vh);
      targetH = maxDim;
    }

    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.translate(targetW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, targetW, targetH);
    ctx.restore();

    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        clearPreview();
        const objectUrl = URL.createObjectURL(blob);
        setPreviewUrl(objectUrl);
        setCameraState("captured");
      },
      "image/jpeg",
      0.6,
    );
  };

  const handleNativeCapture = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    clearPreview();
    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);
    setCameraState("captured");
  };

  const handleRetake = () => {
    clearPreview();
    if (streamRef.current) {
      setCameraState("live");
    } else {
      setCameraState("fallback");
    }
  };

  const requiresNote = isOutsideRadius && absenType === "MASUK";
  const isNoteValid = !requiresNote || customNote.trim().length >= 3;

  const handleSubmit = async () => {
    if (cameraState !== "captured" || !previewUrl || submitting || !isNoteValid) {
      return;
    }
    await onConfirmSubmit(customNote);
    clearPreview();
    stopStream();
  };

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-camera-title"
      className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm z-50 flex flex-col justify-end sm:justify-center p-3 sm:p-4"
    >
      <div className="bg-white rounded-2xl p-5 w-full max-w-md mx-auto space-y-4 shadow-2xl border border-slate-200 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div>
            <h3
              id="modal-camera-title"
              className="font-bold text-slate-900 text-sm"
            >
              Foto Selfie Absen {absenType === "MASUK" ? "Masuk" : "Pulang"}
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Selfie hanya syarat kirim presensi dan tidak disimpan ke database
              maupun galeri HP.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Tutup modal kamera"
            className="text-slate-400 hover:text-slate-700 p-2 rounded-xl hover:bg-slate-100 transition min-w-[44px] min-h-[44px] flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <input
          ref={nativeInputRef}
          type="file"
          accept="image/*"
          capture="user"
          className="hidden"
          onChange={handleNativeCapture}
        />

        <div className="relative bg-slate-900 rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center border border-slate-800">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className={`w-full h-full object-cover selfie-mirror ${
              cameraState === "live" ? "block" : "hidden"
            }`}
          />
          <canvas ref={canvasRef} className="hidden" />

          {cameraState === "captured" && previewUrl && (
            <img
              src={previewUrl}
              alt="Pratinjau selfie sementara"
              className="w-full h-full object-cover"
            />
          )}

          {cameraState === "loading" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-xs bg-slate-900/90 p-4 text-center space-y-2">
              <Loader2
                className="w-6 h-6 animate-spin text-blue-400"
                aria-hidden="true"
              />
              <span>Menyiapkan kamera...</span>
            </div>
          )}

          {cameraState === "fallback" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white text-xs bg-slate-900/95 p-5 text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-slate-800 flex items-center justify-center">
                <Camera className="w-6 h-6 text-blue-400" aria-hidden="true" />
              </div>
              <div>
                <p className="font-bold text-sm text-slate-100 mb-1">
                  Kamera Langsung Tidak Tersedia
                </p>
                <p className="text-slate-400 text-[11px] leading-relaxed">
                  Izin kamera browser dibatasi atau kamera tidak terdeteksi.
                  Ketuk tombol di bawah untuk mengambil selfie lewat kamera
                  perangkat.
                </p>
              </div>
              <button
                type="button"
                onClick={() => nativeInputRef.current?.click()}
                className="mt-1 py-2.5 px-4 min-h-[44px] bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl transition flex items-center space-x-2"
              >
                <Aperture className="w-4 h-4" aria-hidden="true" />
                <span>Buka Kamera Perangkat</span>
              </button>
            </div>
          )}
        </div>

        {isOutsideRadius && (
          <div className="space-y-2.5 rounded-xl bg-amber-50 border border-amber-200 p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-amber-800">
                Di Luar Radius Kampus ({Math.round(distanceMeters ?? 0)} m / maks{" "}
                {maxRadius} m)
              </span>
              <span className="px-2 py-0.5 rounded-md bg-amber-200/80 text-amber-900 text-[10px] font-bold uppercase shrink-0">
                WFH
              </span>
            </div>
            <div>
              <label
                htmlFor="wfh-custom-note"
                className="block text-[11px] font-semibold text-amber-900 mb-1"
              >
                Keterangan WFH / Tugas Luar{" "}
                {requiresNote ? "(Wajib)" : "(Opsional)"}
              </label>
              <textarea
                id="wfh-custom-note"
                rows={2}
                maxLength={200}
                value={customNote}
                disabled={submitting}
                onChange={(e) => setCustomNote(e.target.value)}
                placeholder="Contoh: Dinas luar, mengajar daring, atau bekerja dari rumah..."
                className="w-full px-3 py-2 bg-white border border-amber-300 rounded-xl text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-blue-600 focus:ring-1 focus:ring-blue-600 resize-none"
              />
              {requiresNote && customNote.trim().length < 3 && (
                <p className="text-[10px] text-amber-800 mt-1">
                  Isi minimal 3 karakter agar tombol Kirim Presensi aktif.
                </p>
              )}
            </div>
          </div>
        )}

        <div className="flex space-x-2 pt-1">
          {cameraState === "live" && (
            <button
              type="button"
              onClick={handleTakeSnapshot}
              className="flex-1 min-h-[44px] py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-xl active:scale-[0.99] transition flex items-center justify-center space-x-2"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Ambil Foto</span>
            </button>
          )}

          {cameraState === "fallback" && (
            <button
              type="button"
              onClick={() => nativeInputRef.current?.click()}
              className="flex-1 min-h-[44px] py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-xl active:scale-[0.99] transition flex items-center justify-center space-x-1.5"
            >
              <Camera className="w-4 h-4" aria-hidden="true" />
              <span>Buka Kamera Perangkat</span>
            </button>
          )}

          {cameraState === "captured" && (
            <>
              <button
                type="button"
                onClick={handleRetake}
                disabled={submitting}
                className="flex-1 min-h-[44px] py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl active:scale-[0.99] transition disabled:opacity-50"
              >
                Ulangi Foto
              </button>
              <button
                type="button"
                onClick={handleSubmit}
                disabled={submitting || !isNoteValid}
                className="flex-1 min-h-[44px] py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl active:scale-[0.99] transition flex items-center justify-center space-x-1.5 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <Loader2
                      className="w-4 h-4 animate-spin"
                      aria-hidden="true"
                    />
                    <span>Mengirim...</span>
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>Kirim Presensi</span>
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

