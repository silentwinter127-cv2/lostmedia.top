import { NextResponse } from "next/server";
import { createEmailToken, getAuthUserByEmail, RESET_TOKEN_TTL_MS } from "@/lib/auth";
import { isMailConfigured, normalizeEmail, sendResetEmail } from "@/lib/mail";
import { clientIp, rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  if (!isMailConfigured()) {
    return NextResponse.json(
      { ok: false, error: "邮件服务尚未配置，请联系管理员重置密码" },
      { status: 503 },
    );
  }
  const ipLimit = rateLimit(`forgot:ip:${clientIp(request)}`, 5, 10 * 60 * 1000);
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
  const email = normalizeEmail(body.email);
  if (!email) {
    return NextResponse.json({ ok: false, error: "请输入注册邮箱" }, { status: 400 });
  }
  const userLimit = rateLimit(`forgot:email:${email}`, 3, 10 * 60 * 1000);
  if (!userLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "请求过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(userLimit.retryAfterSec) } },
    );
  }
  const row = getAuthUserByEmail(email);
  if (row) {
    try {
      const token = createEmailToken(row.id, "reset", RESET_TOKEN_TTL_MS);
      await sendResetEmail(email, token);
    } catch {
      // 不向调用方泄露发送失败细节，避免邮箱枚举
    }
  }
  return NextResponse.json({ ok: true, message: "如果该邮箱已注册，我们已发送重置邮件" });
}
