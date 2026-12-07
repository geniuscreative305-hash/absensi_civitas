import crypto from "crypto";
import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { users, type UserRow } from "@/db/schema";
import type { PublicUser, UserRole } from "./types";

export type SessionScope = "civitas" | "admin";

export const CIVITAS_COOKIE_NAME = "alfarabi_civitas_session";
export const ADMIN_COOKIE_NAME = "alfarabi_admin_session";
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 14; // 14 hari

interface SessionPayload {
  sub: string;
  role: UserRole;
  scope: SessionScope;
  exp: number;
}

function getSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  const dbFallback = process.env.DATABASE_URL?.trim();
  if (dbFallback) {
    return crypto
      .createHash("sha256")
      .update(`alfarabi-session:${dbFallback}`)
      .digest("hex");
  }
  return "dev-only-alfarabi-presensi-secret-change-in-production";
}

function signPayload(payload: SessionPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url",
  );
  const sig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifyToken(token: string, expectedScope: SessionScope): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, signature] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSecret())
    .update(encoded)
    .digest("base64url");

  const sigBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expectedSig, "utf8");
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8"),
    ) as SessionPayload;

    if (
      !parsed ||
      typeof parsed.sub !== "string" ||
      parsed.scope !== expectedScope ||
      typeof parsed.exp !== "number" ||
      parsed.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function getCookieName(scope: SessionScope): string {
  return scope === "admin" ? ADMIN_COOKIE_NAME : CIVITAS_COOKIE_NAME;
}

export async function createSessionCookie(
  user: Pick<UserRow, "id" | "role">,
  scope: SessionScope,
) {
  const payload: SessionPayload = {
    sub: user.id,
    role: user.role as UserRole,
    scope,
    exp: Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS,
  };

  const token = signPayload(payload);
  const cookieStore = await cookies();

  cookieStore.set(getCookieName(scope), token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE_SECONDS,
  });
}

export async function clearSessionCookie(scope: SessionScope) {
  const cookieStore = await cookies();
  cookieStore.set(getCookieName(scope), "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    username: row.username,
    nama: row.nama,
    email: row.email ?? null,
    role: row.role as UserRole,
    fotoProfil: row.fotoProfil ?? null,
    createdAt: row.createdAt ? row.createdAt.toISOString() : undefined,
  };
}

export async function getSessionUser(scope: SessionScope): Promise<UserRow | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(getCookieName(scope))?.value;
  if (!token) return null;

  const payload = verifyToken(token, scope);
  if (!payload) return null;

  const db = getDb();
  const rows = await db
    .select()
    .from(users)
    .where(eq(users.id, payload.sub))
    .limit(1);

  const user = rows[0];
  if (!user) return null;

  const isAdmin = user.role.toLowerCase() === "admin";
  if (scope === "admin" && !isAdmin) return null;
  if (scope === "civitas" && isAdmin) return null;

  return user;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase().replace(/\s+/g, "");
}

export function normalizeEmail(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toLowerCase();
  return cleaned === "" ? null : cleaned;
}

export function isValidUsername(username: string): boolean {
  return /^[a-z0-9._-]{3,40}$/.test(username);
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

