import { NextResponse } from "next/server";
import { consumeEmailToken, markEmailVerified } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const token = (url.searchParams.get("token") ?? "").trim();
  if (!token) {
    return NextResponse.json({ ok: false, error: "缺少验证令牌" }, { status: 400 });
  }
  const result = consumeEmailToken(token, "verify");
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }
  markEmailVerified(result.userId);
  return NextResponse.json({ ok: true });
}
