"use client";

import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Loader2 } from "lucide-react";
import type { PublicUser } from "@/lib/types";
import type { ToastType } from "./Toast";
import { AvatarDisplay } from "./AvatarDisplay";
import { AvatarCropModal } from "./AvatarCropModal";

interface ProfileSectionProps {
  user: PublicUser;
  scope: "civitas" | "admin";
  onUserUpdated: (user: PublicUser) => void;
  onNotify: (message: string, type: ToastType) => void;
}

export function ProfileSection({
  user,
  scope,
  onUserUpdated,
  onNotify,
}: ProfileSectionProps) {
  const [nama, setNama] = useState(user.nama);
  const [email, setEmail] = useState(user.email ?? "");
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNama(user.nama);
    setEmail(user.email ?? "");
  }, [user]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    if (!picked.type.startsWith("image/")) {
      onNotify("File yang dipilih harus berupa gambar.", "error");
      e.target.value = "";
      return;
    }
    setPendingFile(picked);
    e.target.value = "";
  };

  const handleConfirmCrop = async (blob: Blob) => {
    const formData = new FormData();
    const ext = blob.type === "image/webp" ? "webp" : "jpg";
    formData.append("file", blob, `avatar.${ext}`);
    formData.append("scope", scope);

    const res = await fetch("/api/profile/avatar", {
      method: "POST",
      body: formData,
    });
    const data = (await res.json()) as {
      success?: boolean;
      message?: string;
      user?: PublicUser;
    };

    if (!res.ok || !data.success || !data.user) {
      onNotify(data.message ?? "Gagal mengunggah foto profil.", "error");
      return;
    }

    onUserUpdated(data.user);
    setPendingFile(null);
    onNotify("Foto profil berhasil diganti.", "success");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          scope,
          nama: nama.trim(),
          email: email.trim() || null,
          password: password.trim() || undefined,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
        user?: PublicUser;
      };

      if (!res.ok || !data.success || !data.user) {
        onNotify(data.message ?? "Gagal memperbarui profil.", "error");
        return;
      }

      onUserUpdated(data.user);
      setPassword("");
      onNotify(data.message ?? "Profil berhasil diperbarui.", "success");
    } catch {
      onNotify("Gagal terhubung ke server.", "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
        <div className="md:col-span-4 surface-card p-5 flex flex-col items-center text-center space-y-3.5">
          <AvatarDisplay
            src={user.fotoProfil}
            name={user.nama}
            sizeClass="w-24 h-24"
            borderClass="border-4 border-slate-100 shadow-sm"
            textSizeClass="text-xl"
          />

          <div>
            <p className="text-sm font-bold text-slate-900">{user.nama}</p>
            <p className="text-xs font-mono text-slate-500 mt-0.5">
              @{user.username}
            </p>
          </div>

          <div className="w-full space-y-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer w-full min-h-[44px] py-2 px-4 bg-slate-50 border border-slate-200 text-slate-700 font-semibold text-xs rounded-xl hover:bg-slate-100 text-center flex items-center justify-center space-x-2 transition"
            >
              <ImageIcon className="w-4 h-4 text-blue-700" aria-hidden="true" />
              <span>Pilih &amp; Edit Foto Profil</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <p className="text-[11px] text-slate-500">
              Sesuaikan posisi frame 1:1. Foto baru otomatis menggantikan foto
              lama.
            </p>
          </div>
        </div>

        <div className="md:col-span-8 surface-card p-5 space-y-4">
          <h3 className="font-bold text-base text-slate-900 border-b border-slate-100 pb-2.5">
            Pengaturan Profil
          </h3>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor={`profile-username-${scope}`}
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Username Login
              </label>
              <input
                id={`profile-username-${scope}`}
                type="text"
                value={user.username}
                disabled
                className="w-full px-3.5 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-xs font-mono text-slate-500 cursor-not-allowed"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                Username ditetapkan oleh Admin agar login selalu konsisten.
              </p>
            </div>

            <div>
              <label
                htmlFor={`profile-nama-${scope}`}
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Nama Lengkap
              </label>
              <input
                id={`profile-nama-${scope}`}
                type="text"
                required
                value={nama}
                onChange={(e) => setNama(e.target.value)}
                className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
              />
            </div>

            <div>
              <label
                htmlFor={`profile-email-${scope}`}
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Email (Opsional, dapat dipakai untuk login)
              </label>
              <input
                id={`profile-email-${scope}`}
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@alfarabi.ac.id"
                className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
              />
            </div>

            <div>
              <label
                htmlFor={`profile-pass-${scope}`}
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                Password Baru (Opsional)
              </label>
              <input
                id={`profile-pass-${scope}`}
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kosongkan jika tidak ingin mengubah password"
                className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="w-full sm:w-auto px-6 py-2.5 min-h-[44px] bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-xl active:scale-[0.99] transition inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {saving && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>{saving ? "Menyimpan..." : "Simpan Perubahan"}</span>
            </button>
          </form>
        </div>
      </div>

      <AvatarCropModal
        file={pendingFile}
        onCancel={() => setPendingFile(null)}
        onConfirm={handleConfirmCrop}
      />
    </>
  );
}

