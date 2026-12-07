import { NextResponse } from "next/server";
import { getSessionUser, toPublicUser, type SessionScope } from "@/lib/auth";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope: SessionScope =
      searchParams.get("scope") === "admin" ? "admin" : "civitas";

    const user = await getSessionUser(scope);
    if (!user) {
      return NextResponse.json({ authenticated: false, user: null });
    }

    return NextResponse.json({
      authenticated: true,
      user: toPublicUser(user),
    });
  } catch (err) {
    console.error("GET /api/auth/me error:", err);
    return NextResponse.json(
      { authenticated: false, user: null },
      { status: 200 },
    );
  }
}

