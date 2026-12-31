import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import {
  buildAuthorizeUrl,
  createOAuthState,
  getProviderConfig,
  getRedirectUri,
  isOAuthProvider,
  publicBaseUrl,
  safeNextPath,
} from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ provider: string }> };

function loginRedirect(request: Request, value: string): NextResponse {
  return NextResponse.redirect(new URL(`/login?${value}`, publicBaseUrl(request)));
}

export async function GET(request: Request, context: Context) {
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) return loginRedirect(request, "oauth_error=provider");
  const cfg = getProviderConfig(provider);
  if (!cfg.enabled) return loginRedirect(request, `oauth_error=not_configured&provider=${provider}`);

  const url = new URL(request.url);
  const requestedMode = url.searchParams.get("mode") === "bind" ? "bind" : "login";
  const next = safeNextPath(url.searchParams.get("next"));

  let mode: "login" | "bind" = requestedMode;
  let userId: number | null = null;
  if (mode === "bind") {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.redirect(
        new URL(`/login?next=${encodeURIComponent(`/account`)}`, publicBaseUrl(request)),
      );
    }
    userId = user.id;
  } else {
    const user = await getSessionUser();
    // 已登录用户直接点“微信/QQ 登录”时按绑定处理，避免误切换账号
    if (user) {
      mode = "bind";
      userId = user.id;
    }
  }

  const state = createOAuthState(provider, mode, userId, next);
  const authorizeUrl = buildAuthorizeUrl(cfg, state, getRedirectUri(request, provider));
  return NextResponse.redirect(authorizeUrl);
}
