import { NextResponse } from "next/server";
import { createEmailToken, getSessionUser, VERIFY_TOKEN_TTL_MS } from "@/lib/auth";
import { isMailConfigured, sendVerificationEmail } from "@/lib/mail";
import { clientIp, rateLimit, sameOrigin } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 });
  }
  if (!user.email) {
    return NextResponse.json({ ok: false, error: "请先在账号页填写邮箱" }, { status: 400 });
  }
  if (user.email_verified) {
    return NextResponse.json({ ok: false, error: "邮箱已验证" }, { status: 400 });
  }
  if (!isMailConfigured()) {
    return NextResponse.json({ ok: false, error: "邮件服务尚未配置，请联系管理员" }, { status: 503 });
  }
  const limit = rateLimit(`verify-send:user:${user.id}`, 3, 60 * 60 * 1000);
  const ipLimit = rateLimit(`verify-send:ip:${clientIp(request)}`, 10, 60 * 60 * 1000);
  if (!limit.ok || !ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "发送过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(Math.max(limit.retryAfterSec, ipLimit.retryAfterSec)) } },
    );
  }
  try {
    const token = createEmailToken(user.id, "verify", VERIFY_TOKEN_TTL_MS);
    await sendVerificationEmail(user.email, token);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false, error: "邮件发送失败，请稍后重试" }, { status: 502 });
  }
}
