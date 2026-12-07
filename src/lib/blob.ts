import { del, put } from "@vercel/blob";

const ALLOWED_TYPES: Record<string, string> = {
  "image/webp": "webp",
  "image/jpeg": "jpg",
  "image/png": "png",
};

const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB

export function isVercelBlobUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
}

export async function uploadProfileAvatarToBlob(
  userId: string,
  data: Buffer,
  contentType: string,
): Promise<string> {
  const ext = ALLOWED_TYPES[contentType];
  if (!ext) {
    throw new Error("Format foto harus WebP, JPG, atau PNG.");
  }
  if (data.byteLength === 0 || data.byteLength > MAX_AVATAR_BYTES) {
    throw new Error("Ukuran foto profil maksimal 2 MB.");
  }

  const safeId = userId.replace(/[^a-zA-Z0-9_-]/g, "");
  const pathname = `avatars/${safeId}-${Date.now()}.${ext}`;

  const blob = await put(pathname, data, {
    access: "public",
    contentType,
    addRandomSuffix: false,
  });

  return blob.url;
}

export async function deleteBlobIfOwned(
  oldUrl: string | null | undefined,
): Promise<void> {
  if (!isVercelBlobUrl(oldUrl)) return;
  try {
    await del(oldUrl as string);
  } catch (err) {
    console.warn("Gagal menghapus foto lama di Vercel Blob:", err);
  }
}

