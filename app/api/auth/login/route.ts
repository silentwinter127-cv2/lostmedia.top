import { NextResponse } from "next/server";
import {
  createSession,
  getAuthUserByUsername,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { clientIp, rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const ip = clientIp(request);
  const ipLimit = rateLimit(`login:ip:${ip}`, 20, 10 * 60 * 1000);
  if (!ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "尝试次数过多，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(ipLimit.retryAfterSec) } },
    );
  }
  const body = await readJsonBody(request);
  if (!body) {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  }
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
  if (!username || !password) {
    return NextResponse.json({ ok: false, error: "请输入用户名和密码" }, { status: 400 });
  }
  const key = `login:user:${ip}:${username.toLowerCase()}`;
  const userLimit = rateLimit(key, 8, 10 * 60 * 1000);
  if (!userLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "尝试次数过多，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(userLimit.retryAfterSec) } },
    );
  }

  const row = getAuthUserByUsername(username);
  const valid = row && row.password_hash ? verifyPassword(password, row.password_hash) : false;
  if (!row || !valid) {
    return NextResponse.json({ ok: false, error: "用户名或密码错误" }, { status: 401 });
  }
  const session = createSession(row.id);
  await setSessionCookie(session.token, session.expiresAt);
  return NextResponse.json({
    ok: true,
    user: {
      id: row.id,
      username: row.username,
      display_name: row.display_name,
      role: row.role,
      created_at: row.created_at,
    },
  });
}
