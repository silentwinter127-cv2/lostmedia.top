import { NextResponse } from "next/server";
import { createSession, getSessionUser, setSessionCookie } from "@/lib/auth";
import {
  OAUTH_COOKIE_PENDING,
  bindOAuthAccount,
  consumeOAuthState,
  createOAuthPending,
  fetchOAuthProfile,
  findOAuthAccount,
  getProviderConfig,
  getRedirectUri,
  isHttpsRequest,
  isOAuthProvider,
  publicBaseUrl,
  safeNextPath,
} from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ provider: string }> };

function go(request: Request, path: string): NextResponse {
  return NextResponse.redirect(new URL(path, publicBaseUrl(request)));
}

export async function GET(request: Request, context: Context) {
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) return go(request, "/login?oauth_error=provider");
  const cfg = getProviderConfig(provider);
  if (!cfg.enabled) {
    return go(request, `/login?oauth_error=not_configured&provider=${provider}`);
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code") ?? "";
  const stateParam = url.searchParams.get("state") ?? "";
  if (!stateParam) {
    return go(request, `/login?oauth_error=state&provider=${provider}`);
  }
  const stateRow = consumeOAuthState(stateParam, provider);
  if (!code) {
    return go(request, `/login?oauth_error=denied&provider=${provider}`);
  }
  if (!stateRow) {
    return go(request, `/login?oauth_error=state&provider=${provider}`);
  }
  const next = safeNextPath(stateRow.next_url, "/workspace");

  let profile;
  try {
    profile = await fetchOAuthProfile(cfg, code, getRedirectUri(request, provider));
  } catch {
    return go(request, `/login?oauth_error=exchange&provider=${provider}`);
  }

  const existing = findOAuthAccount(provider, profile.openid);
  const session = await getSessionUser();
  const bindUserId = stateRow.mode === "bind" ? stateRow.user_id : null;

  if (bindUserId) {
    if (!session || session.id !== bindUserId) {
      return go(request, `/login?oauth_error=session&provider=${provider}`);
    }
    if (existing && existing.user_id !== session.id) {
      return go(request, `/account?oauth_error=bound_other&provider=${provider}`);
    }
    if (!existing) bindOAuthAccount(profile, session.id);
    return go(request, `/account?oauth=bound&provider=${provider}`);
  }

  if (existing) {
    const created = createSession(existing.user_id);
    await setSessionCookie(created.token, created.expiresAt);
    return go(request, next);
  }

  if (session) {
    if (bindOAuthAccount(profile, session.id) === "bound_other") {
      return go(request, `/account?oauth_error=bound_other&provider=${provider}`);
    }
    return go(request, next);
  }

  // 该微信/QQ 尚未绑定站点账号：生成一次性票据，用户登录或注册后自动完成绑定。
  const pendingId = createOAuthPending(profile, next);
  const response = go(
    request,
    `/login?oauth=bind&provider=${provider}&next=${encodeURIComponent(next)}`,
  );
  response.cookies.set(OAUTH_COOKIE_PENDING, pendingId, {
    httpOnly: true,
    sameSite: "lax",
    secure: isHttpsRequest(request),
    path: "/",
    maxAge: 900,
  });
  return response;
}
