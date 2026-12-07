import { NextResponse } from "next/server";
import { clearSessionCookie, type SessionScope } from "@/lib/auth";

export async function POST(request: Request) {
  let scope: SessionScope = "civitas";
  try {
    const body = (await request.json()) as { scope?: string };
    if (body?.scope === "admin") scope = "admin";
  } catch {
    // body opsional
  }

  await clearSessionCookie(scope);
  return NextResponse.json({ success: true });
}

