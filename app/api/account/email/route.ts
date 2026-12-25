import { NextResponse } from "next/server";
import { createEmailToken, isEmailTaken, setUserEmail, VERIFY_TOKEN_TTL_MS } from "@/lib/auth";
import { guardWrite } from "@/lib/http";
import { isMailConfigured, isValidEmail, normalizeEmail, sendVerificationEmail } from "@/lib/mail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guarded = await guardWrite(request, 8 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;
  const email = normalizeEmail(body.email);
  if (email) {
    if (!isValidEmail(email)) {
      return NextResponse.json({ ok: false, error: "邮箱格式不正确" }, { status: 400 });
    }
    if (isEmailTaken(email, user.id)) {
      return NextResponse.json({ ok: false, error: "邮箱已被使用" }, { status: 409 });
    }
  }
  setUserEmail(user.id, email);
  let sent = false;
  if (email && isMailConfigured()) {
    try {
      const token = createEmailToken(user.id, "verify", VERIFY_TOKEN_TTL_MS);
      await sendVerificationEmail(email, token);
      sent = true;
    } catch {
      sent = false;
    }
  }
  return NextResponse.json({
    ok: true,
    email,
    sent,
    note: email && !sent ? (isMailConfigured() ? "邮件发送失败，请稍后重试" : "邮件服务尚未配置，暂时无法发送验证邮件") : "",
  });
}
