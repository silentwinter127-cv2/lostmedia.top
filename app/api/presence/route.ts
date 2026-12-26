import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { heartbeatPresence, getOnlineSummary } from "@/lib/repo";
import { clientIp, rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const limit = rateLimit(`presence:get:${clientIp(request)}`, 120, 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: "请求过于频繁" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }
  return NextResponse.json({ ok: true, ...getOnlineSummary() });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const ip = clientIp(request);
  const limit = rateLimit(`presence:${ip}`, 240, 10 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: "请求过于频繁" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }
  const body = await readJsonBody(request, 4 * 1024);
  if (!body) {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  }
  const visitorId = String(body.visitor_id ?? "");
  if (!/^[A-Za-z0-9_-]{8,64}$/.test(visitorId)) {
    return NextResponse.json({ ok: false, error: "无效的访客标识" }, { status: 400 });
  }
  const user = await getSessionUser();
  heartbeatPresence(visitorId, user?.id ?? null);
  return NextResponse.json({ ok: true, ...getOnlineSummary() });
}
