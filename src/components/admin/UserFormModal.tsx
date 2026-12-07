"use client";

import { useEffect, useState } from "react";
import { KeyRound, Loader2, Trash2, UserPlus, X } from "lucide-react";
import { VALID_ROLES, type PublicUser, type UserRole } from "@/lib/types";

export type UserModalMode = "create" | "edit" | "reset-password" | "delete";

interface UserFormModalProps {
  open: boolean;
  mode: UserModalMode;
  targetUser: PublicUser | null;
  submitting: boolean;
  onClose: () => void;
  onSubmitCreate: (payload: {
    username: string;
    nama: string;
    email: string | null;
    role: UserRole;
    password: string;
  }) => Promise<void>;
  onSubmitEdit: (
    id: string,
    payload: {
      username?: string;
      nama?: string;
      email?: string | null;
      role?: UserRole;
      newPassword?: string;
    },
  ) => Promise<void>;
  onConfirmDelete: (id: string) => Promise<void>;
}

export function UserFormModal({
  open,
  mode,
  targetUser,
  submitting,
  onClose,
  onSubmitCreate,
  onSubmitEdit,
  onConfirmDelete,
}: UserFormModalProps) {
  const [username, setUsername] = useState("");
  const [nama, setNama] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("Dosen");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (!open) return;
    if (mode === "create") {
      setUsername("");
      setNama("");
      setEmail("");
      setRole("Dosen");
      setPassword("");
    } else if (targetUser) {
      setUsername(targetUser.username);
      setNama(targetUser.nama);
      setEmail(targetUser.email ?? "");
      setRole(targetUser.role);
      setPassword("");
    }
  }, [open, mode, targetUser]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (mode === "create") {
      await onSubmitCreate({
        username: username.trim().toLowerCase().replace(/\s+/g, ""),
        nama: nama.trim(),
        email: email.trim() ? email.trim().toLowerCase() : null,
        role,
        password: password.trim(),
      });
      return;
    }

    if (!targetUser) return;

    if (mode === "edit") {
      await onSubmitEdit(targetUser.id, {
        username: username.trim().toLowerCase().replace(/\s+/g, ""),
        nama: nama.trim(),
        email: email.trim() ? email.trim().toLowerCase() : null,
        role,
        newPassword: password.trim() || undefined,
      });
      return;
    }

    if (mode === "reset-password") {
      await onSubmitEdit(targetUser.id, {
        newPassword: password.trim(),
      });
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-[60] flex flex-col justify-end sm:justify-center p-3 sm:p-4"
    >
      <div className="bg-white rounded-2xl p-5 w-full max-w-md mx-auto space-y-4 shadow-2xl border border-slate-200 max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center space-x-2.5">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                mode === "delete"
                  ? "bg-rose-50 text-rose-700 border-rose-100"
                  : mode === "reset-password"
                    ? "bg-amber-50 text-amber-700 border-amber-100"
                    : "bg-blue-50 text-blue-700 border-blue-100"
              }`}
            >
              {mode === "delete" ? (
                <Trash2 className="w-4 h-4" aria-hidden="true" />
              ) : mode === "reset-password" ? (
                <KeyRound className="w-4 h-4" aria-hidden="true" />
              ) : (
                <UserPlus className="w-4 h-4" aria-hidden="true" />
              )}
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">
                {mode === "create"
                  ? "Tambah Akun Civitas"
                  : mode === "edit"
                    ? "Edit Data Akun"
                    : mode === "reset-password"
                      ? "Reset Password Akun"
                      : "Hapus Akun Civitas"}
              </h3>
              {targetUser && mode !== "create" && (
                <p className="text-[11px] text-slate-500">
                  {targetUser.nama} (@{targetUser.username})
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Tutup dialog"
            className="text-slate-400 hover:text-slate-700 p-2 rounded-xl hover:bg-slate-100 transition min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {mode === "delete" && targetUser ? (
          <div className="space-y-4">
            <p className="text-xs text-slate-600 leading-relaxed">
              Anda yakin ingin menghapus akun{" "}
              <span className="font-bold text-slate-900">{targetUser.nama}</span>{" "}
              (<span className="font-mono">@{targetUser.username}</span>)?
              Seluruh riwayat presensi terkait akun ini dan foto profilnya di
              Vercel Blob juga akan dihapus permanen.
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 min-h-[42px] py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void onConfirmDelete(targetUser.id)}
                className="flex-1 min-h-[42px] py-2.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {submitting && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>Hapus Permanen</span>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode !== "reset-password" && (
              <>
                <div>
                  <label
                    htmlFor="admin-form-username"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Username Login (Wajib, huruf kecil tanpa spasi)
                  </label>
                  <input
                    id="admin-form-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) =>
                      setUsername(e.target.value.toLowerCase().replace(/\s+/g, ""))
                    }
                    placeholder="contoh: budisantoso"
                    className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs font-mono focus:outline-none focus:border-blue-600 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-form-nama"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Nama Lengkap &amp; Gelar
                  </label>
                  <input
                    id="admin-form-nama"
                    type="text"
                    required
                    value={nama}
                    onChange={(e) => setNama(e.target.value)}
                    placeholder="contoh: Dr. Budi Santoso, M.Pd"
                    className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-form-email"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Email (Opsional)
                  </label>
                  <input
                    id="admin-form-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nama@alfarabi.ac.id"
                    className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
                  />
                </div>

                <div>
                  <label
                    htmlFor="admin-form-role"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    Peran Hak Akses
                  </label>
                  <select
                    id="admin-form-role"
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
                  >
                    {VALID_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="admin-form-pass"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {mode === "create"
                  ? "Password Awal (Minimal 6 karakter)"
                  : mode === "reset-password"
                    ? "Password Baru (Minimal 6 karakter)"
                    : "Ganti Password (Opsional)"}
              </label>
              <input
                id="admin-form-pass"
                type="password"
                required={mode === "create" || mode === "reset-password"}
                minLength={
                  mode === "create" || mode === "reset-password" ? 6 : undefined
                }
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  mode === "edit"
                    ? "Kosongkan jika tidak ingin mengubah password"
                    : "Masukkan minimal 6 karakter"
                }
                className="w-full px-3.5 py-2.5 min-h-[42px] bg-slate-50 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-blue-600 focus:bg-white transition"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="flex-1 min-h-[42px] py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs rounded-xl transition"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 min-h-[42px] py-2.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold text-xs rounded-xl transition flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                {submitting && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>
                  {mode === "create"
                    ? "Tambah Akun"
                    : mode === "reset-password"
                      ? "Simpan Password"
                      : "Simpan Perubahan"}
                </span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

