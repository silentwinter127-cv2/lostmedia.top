import { NextResponse } from "next/server";
import { getSessionUser, isActiveBan } from "./auth";
import { rateLimit, readJsonBody, sameOrigin } from "./rateLimit";
import type { User } from "./types";

export type GuardResult =
  | { user: User; body: Record<string, unknown>; error?: undefined }
  | { user?: undefined; body?: undefined; error: NextResponse };

function bannedError(user: User): NextResponse | null {
  if (!isActiveBan(user.banned_until)) return null;
  return NextResponse.json(
    { ok: false, error: "账号已被封禁，暂时无法执行该操作；如需申诉请前往 /appeal。" },
    { status: 403 },
  );
}

/**
 * 写接口通用守卫：同源校验、登录校验、写限流、JSON 体积限制。
 */
export async function guardWrite(request: Request, bodyLimit = 64 * 1024): Promise<GuardResult> {
  if (!sameOrigin(request)) {
    return { error: NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 }) };
  }
  const user = await getSessionUser();
  if (!user) {
    return { error: NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 }) };
  }
  const banned = bannedError(user);
  if (banned) return { error: banned };
  const limit = rateLimit(`write:user:${user.id}`, 30, 10 * 60 * 1000);
  if (!limit.ok) {
    return {
      error: NextResponse.json(
        { ok: false, error: "操作过于频繁，请稍后再试" },
        { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
      ),
    };
  }
  const body = await readJsonBody(request, bodyLimit);
  if (!body) {
    return { error: NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 }) };
  }
  return { user, body };
}

export async function guardAuth(request: Request): Promise<{ user: User } | { error: NextResponse }> {
  if (!sameOrigin(request)) {
    return { error: NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 }) };
  }
  const user = await getSessionUser();
  if (!user) {
    return { error: NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 }) };
  }
  const banned = bannedError(user);
  if (banned) return { error: banned };
  return { user };
}

export async function guardAdmin(request: Request): Promise<{ user: User } | { error: NextResponse }> {
  const guarded = await guardAuth(request);
  if ("error" in guarded) return guarded;
  if (guarded.user.role !== "admin") {
    return { error: NextResponse.json({ ok: false, error: "需要平台管理员权限" }, { status: 403 }) };
  }
  return guarded;
}
