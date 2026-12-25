import { NextResponse } from "next/server";
import { clearSessionCookie, destroySessionByToken, getSessionToken } from "@/lib/auth";
import { sameOrigin } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const token = await getSessionToken();
  if (token) destroySessionByToken(token);
  await clearSessionCookie();
  return NextResponse.json({ ok: true });
}
