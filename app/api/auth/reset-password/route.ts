import { NextResponse } from "next/server";
import { consumeEmailToken, markEmailVerified, updateUserPassword } from "@/lib/auth";
import { clientIp, rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const ipLimit = rateLimit(`reset:ip:${clientIp(request)}`, 10, 60 * 60 * 1000);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "请求过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } },
    );
  }
  const body = await readJsonBody(request, 8 * 1024);
  if (!body) {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  }
  const token = String(body.token ?? "").trim();
  const password = String(body.password ?? "");
  if (!token) {
    return NextResponse.json({ ok: false, error: "缺少重置令牌" }, { status: 400 });
  }
  if (!/^[a-f0-9]{64}$/.test(token)) {
    return NextResponse.json({ ok: false, error: "链接无效或已被使用" }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ ok: false, error: "密码长度需为 8–128 个字符" }, { status: 400 });
  }
  const consumed = consumeEmailToken(token, "reset");
  if (!consumed.ok) {
    return NextResponse.json({ ok: false, error: consumed.error }, { status: 400 });
  }
  updateUserPassword(consumed.userId, password);
  markEmailVerified(consumed.userId);
  return NextResponse.json({ ok: true });
}
