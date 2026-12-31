import { NextResponse } from "next/server";
import {
  createSession,
  destroySessionByToken,
  getAuthUserByUsername,
  getSessionToken,
  hashPassword,
  setSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { clientIp, rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";
import { bindPendingOAuthFromRequest } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 账号不存在时也执行一次同等成本的 scrypt 校验，降低用户名枚举的时序差异
const DUMMY_HASH = hashPassword("lostmedia-timing-equalizer");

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
  // 按用户名单独限流（不绑定 IP），防止分布式 IP 轮换绕过密码爆破防护
  const userLimit = rateLimit(`login:user:${username.toLowerCase()}`, 8, 10 * 60 * 1000);
  if (!userLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "尝试次数过多，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(userLimit.retryAfterSec) } },
    );
  }

  const row = getAuthUserByUsername(username);
  let valid = false;
  if (row && row.password_hash) {
    valid = verifyPassword(password, row.password_hash);
  } else {
    verifyPassword(password, DUMMY_HASH);
  }
  if (!row || !valid) {
    return NextResponse.json({ ok: false, error: "用户名或密码错误" }, { status: 401 });
  }
  // 登录时轮换会话：注销当前浏览器可能携带的旧会话，再下发新令牌
  const previousToken = await getSessionToken();
  if (previousToken) destroySessionByToken(previousToken);
  const session = createSession(row.id);
  await setSessionCookie(session.token, session.expiresAt);
  const oauthBound = bindPendingOAuthFromRequest(request, row.id);
  return NextResponse.json({
    ok: true,
    oauth_bound: oauthBound,
    user: {
      id: row.id,
      username: row.username,
      display_name: row.display_name,
      role: row.role,
      created_at: row.created_at,
    },
  });
}
