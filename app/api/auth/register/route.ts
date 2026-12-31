import { NextResponse } from "next/server";
import {
  createAccount,
  createEmailToken,
  createSession,
  destroySessionByToken,
  getAuthUserByUsername,
  getSessionToken,
  isEmailTaken,
  setSessionCookie,
  VERIFY_TOKEN_TTL_MS,
} from "@/lib/auth";
import {
  isMailConfigured,
  isValidEmail,
  normalizeEmail,
  sendVerificationEmail,
} from "@/lib/mail";
import { clientIp, rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";
import { bindPendingOAuthFromRequest } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const ipLimit = rateLimit(`register:ip:${clientIp(request)}`, 5, 60 * 60 * 1000);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "注册过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } },
    );
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  }
  const username = String(body.username ?? "").trim();
  const displayName = String(body.display_name ?? "").trim();
  const password = String(body.password ?? "");
  const email = normalizeEmail(body.email);

  if (!/^[A-Za-z0-9_]{3,24}$/.test(username)) {
    return NextResponse.json(
      { ok: false, error: "用户名需为 3–24 位字母、数字或下划线" },
      { status: 400 },
    );
  }
  if (/[\u0000-\u001f\u007f]/.test(displayName)) {
    return NextResponse.json({ ok: false, error: "显示名称包含不可用字符" }, { status: 400 });
  }
  if (displayName.length < 1 || displayName.length > 32) {
    return NextResponse.json({ ok: false, error: "显示名称需为 1–32 个字符" }, { status: 400 });
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json({ ok: false, error: "密码长度需为 8–128 个字符" }, { status: 400 });
  }
  if (getAuthUserByUsername(username)) {
    return NextResponse.json({ ok: false, error: "用户名已被占用" }, { status: 409 });
  }
  if (email) {
    if (!isValidEmail(email)) {
      return NextResponse.json({ ok: false, error: "邮箱格式不正确" }, { status: 400 });
    }
    if (isEmailTaken(email)) {
      return NextResponse.json({ ok: false, error: "邮箱已被使用" }, { status: 409 });
    }
  }

  try {
    const user = createAccount(username, displayName, password, email);
    let verificationSent = false;
    if (email && isMailConfigured()) {
      try {
        const token = createEmailToken(user.id, "verify", VERIFY_TOKEN_TTL_MS);
        await sendVerificationEmail(email, token);
        verificationSent = true;
      } catch {
        verificationSent = false;
      }
    }
    const previousToken = await getSessionToken();
    if (previousToken) destroySessionByToken(previousToken);
    const session = createSession(user.id);
    await setSessionCookie(session.token, session.expiresAt);
    const oauthBound = bindPendingOAuthFromRequest(request, user.id);
    return NextResponse.json(
      { ok: true, user, verification_sent: verificationSent, oauth_bound: oauthBound },
      { status: 201 },
    );
  } catch {
    return NextResponse.json({ ok: false, error: "注册失败，请稍后再试" }, { status: 500 });
  }
}
