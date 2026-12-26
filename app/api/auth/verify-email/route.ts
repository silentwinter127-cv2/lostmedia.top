import { NextResponse } from "next/server";
import { consumeEmailToken, markEmailVerified } from "@/lib/auth";
import { clientIp, rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function limited(request: Request): NextResponse | null {
  const limit = rateLimit(`verify-email:ip:${clientIp(request)}`, 30, 10 * 60 * 1000);
  if (limit.ok) return null;
  return NextResponse.json(
    { ok: false, error: "请求过于频繁，请稍后再试" },
    { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
  );
}

function verify(token: string): NextResponse {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return NextResponse.json({ ok: false, error: "链接无效或已被使用" }, { status: 400 });
  }
  const result = consumeEmailToken(token, "verify");
  if (!result.ok) {
    return NextResponse.json({ ok: false, error: result.error }, { status: 400 });
  }
  markEmailVerified(result.userId);
  return NextResponse.json({ ok: true });
}

export async function GET(request: Request) {
  const throttled = limited(request);
  if (throttled) return throttled;
  const url = new URL(request.url);
  const token = (url.searchParams.get("token") ?? "").trim();
  if (!token) {
    return NextResponse.json({ ok: false, error: "缺少验证令牌" }, { status: 400 });
  }
  return verify(token);
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const throttled = limited(request);
  if (throttled) return throttled;
  const body = await readJsonBody(request, 4 * 1024);
  if (!body) return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  const token = String(body.token ?? "").trim();
  if (!token) {
    return NextResponse.json({ ok: false, error: "缺少验证令牌" }, { status: 400 });
  }
  return verify(token);
}
