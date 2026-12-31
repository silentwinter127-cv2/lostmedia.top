import { randomBytes } from "crypto";
import { getDb, nowIso } from "@/lib/db";

export type OAuthProvider = "wechat" | "qq";

export type OAuthAccountRow = {
  provider: OAuthProvider;
  openid: string;
  unionid: string;
  user_id: number;
  nickname: string;
  avatar_url: string;
  created_at: string;
};

export type OAuthProfile = {
  provider: OAuthProvider;
  openid: string;
  unionid: string;
  nickname: string;
  avatarUrl: string;
};

export type OAuthStateRow = {
  state: string;
  provider: OAuthProvider;
  mode: string;
  user_id: number | null;
  next_url: string;
  expires_at: string;
};

export type OAuthPendingRow = {
  id: string;
  provider: OAuthProvider;
  openid: string;
  unionid: string;
  nickname: string;
  avatar_url: string;
  next_url: string;
  expires_at: string;
};

export const OAUTH_PROVIDERS: OAuthProvider[] = ["wechat", "qq"];

export const OAUTH_COOKIE_PENDING = "lm_oauth_pending";

const STATE_TTL_MS = 10 * 60 * 1000;
const PENDING_TTL_MS = 15 * 60 * 1000;

export function isOAuthProvider(value: string): value is OAuthProvider {
  return value === "wechat" || value === "qq";
}

export function providerLabel(provider: OAuthProvider): string {
  return provider === "wechat" ? "微信" : "QQ";
}

export function safeNextPath(raw: string | null | undefined, fallback = "/workspace"): string {
  if (!raw) return fallback;
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return fallback;
  return raw;
}

export type OAuthProviderConfig = {
  provider: OAuthProvider;
  label: string;
  enabled: boolean;
  appId: string;
  secret: string;
  authorizeBase: string;
  apiBase: string;
};

function envValue(name: string): string {
  return (process.env[name] ?? "").trim();
}

export function getProviderConfig(provider: OAuthProvider): OAuthProviderConfig {
  if (provider === "wechat") {
    const appId = envValue("LM_WECHAT_APP_ID");
    const secret = envValue("LM_WECHAT_APP_SECRET");
    return {
      provider,
      label: "微信",
      enabled: Boolean(appId && secret),
      appId,
      secret,
      authorizeBase: envValue("LM_WECHAT_AUTHORIZE_BASE") || "https://open.weixin.qq.com/connect/qrconnect",
      apiBase: (envValue("LM_WECHAT_API_BASE") || "https://api.weixin.qq.com").replace(/\/+$/, ""),
    };
  }
  const appId = envValue("LM_QQ_APP_ID");
  const secret = envValue("LM_QQ_APP_KEY") || envValue("LM_QQ_APP_SECRET");
  return {
    provider,
    label: "QQ",
    enabled: Boolean(appId && secret),
    appId,
    secret,
    authorizeBase: envValue("LM_QQ_AUTHORIZE_BASE") || "https://graph.qq.com/oauth2.0/authorize",
    apiBase: (envValue("LM_QQ_API_BASE") || "https://graph.qq.com").replace(/\/+$/, ""),
  };
}

export function oauthStatusList(): Array<{ provider: OAuthProvider; label: string; enabled: boolean }> {
  return OAUTH_PROVIDERS.map((provider) => {
    const cfg = getProviderConfig(provider);
    return { provider, label: cfg.label, enabled: cfg.enabled };
  });
}

export function publicBaseUrl(request: Request): string {
  const configured = envValue("LM_APP_URL").replace(/\/+$/, "");
  if (configured) return configured;
  const url = new URL(request.url);
  return url.origin;
}

export function getRedirectUri(request: Request, provider: OAuthProvider): string {
  return `${publicBaseUrl(request)}/api/auth/oauth/${provider}/callback`;
}

export function buildAuthorizeUrl(
  cfg: OAuthProviderConfig,
  state: string,
  redirectUri: string,
): string {
  const params = new URLSearchParams();
  if (cfg.provider === "wechat") {
    params.set("appid", cfg.appId);
    params.set("redirect_uri", redirectUri);
    params.set("response_type", "code");
    params.set("scope", "snsapi_login");
    params.set("state", state);
    return `${cfg.authorizeBase}?${params.toString()}#wechat_redirect`;
  }
  params.set("response_type", "code");
  params.set("client_id", cfg.appId);
  params.set("redirect_uri", redirectUri);
  params.set("state", state);
  params.set("scope", "get_user_info");
  return `${cfg.authorizeBase}?${params.toString()}`;
}

async function fetchJson(url: string): Promise<Record<string, unknown>> {
  const res = await fetch(url, { signal: AbortSignal.timeout(8000), cache: "no-store" });
  const text = await res.text();
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    // QQ 部分接口在 fmt=json 可能返回 callback( ... ); 的 JSONP 形式
    const match = /^callback\s*\(\s*(\{[\s\S]*\})\s*\);?\s*$/.exec(text.trim());
    if (match) return JSON.parse(match[1]) as Record<string, unknown>;
    throw new Error(`OAuth 响应无法解析（HTTP ${res.status}）`);
  }
}

function str(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function fetchOAuthProfile(
  cfg: OAuthProviderConfig,
  code: string,
  redirectUri: string,
): Promise<OAuthProfile> {
  if (cfg.provider === "wechat") {
    const tokenParams = new URLSearchParams({
      appid: cfg.appId,
      secret: cfg.secret,
      code,
      grant_type: "authorization_code",
    });
    const token = await fetchJson(`${cfg.apiBase}/sns/oauth2/access_token?${tokenParams.toString()}`);
    const accessToken = str(token.access_token);
    const openid = str(token.openid);
    if (!accessToken || !openid) {
      throw new Error(str(token.errmsg) || "微信授权失败");
    }
    const infoParams = new URLSearchParams({ access_token: accessToken, openid, lang: "zh_CN" });
    const info = await fetchJson(`${cfg.apiBase}/sns/userinfo?${infoParams.toString()}`);
    if (!str(info.openid)) {
      throw new Error(str(info.errmsg) || "微信用户信息获取失败");
    }
    return {
      provider: "wechat",
      openid: str(info.openid) || openid,
      unionid: str(info.unionid) || str(token.unionid),
      nickname: str(info.nickname) || `微信用户${openid.slice(-4)}`,
      avatarUrl: str(info.headimgurl),
    };
  }

  const tokenParams = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: cfg.appId,
    client_secret: cfg.secret,
    code,
    redirect_uri: redirectUri,
    fmt: "json",
  });
  const token = await fetchJson(`${cfg.apiBase}/oauth2.0/token?${tokenParams.toString()}`);
  const accessToken = str(token.access_token);
  if (!accessToken) {
    throw new Error(str(token.error_description) || str(token.error) || "QQ 授权失败");
  }
  const me = await fetchJson(
    `${cfg.apiBase}/oauth2.0/me?access_token=${encodeURIComponent(accessToken)}&fmt=json`,
  );
  const openid = str(me.openid);
  if (!openid) throw new Error(str(me.error_description) || "QQ 账号标识获取失败");
  const infoParams = new URLSearchParams({
    access_token: accessToken,
    oauth_consumer_key: cfg.appId,
    openid,
  });
  const info = await fetchJson(`${cfg.apiBase}/user/get_user_info?${infoParams.toString()}`);
  if (Number(info.ret ?? 0) !== 0 && info.msg) {
    // 用户信息失败不致命，仍可凭 openid 完成登录
  }
  return {
    provider: "qq",
    openid,
    unionid: str(me.unionid),
    nickname: str(info.nickname) || `QQ用户${openid.slice(-4)}`,
    avatarUrl: str(info.figureurl_qq_2) || str(info.figureurl_qq_1),
  };
}

export function createOAuthState(
  provider: OAuthProvider,
  mode: "login" | "bind",
  userId: number | null,
  nextUrl: string,
): string {
  const db = getDb();
  const state = randomBytes(16).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + STATE_TTL_MS);
  db.prepare("DELETE FROM oauth_states WHERE expires_at < ?").run(now.toISOString());
  db.prepare(
    "INSERT INTO oauth_states (state, provider, mode, user_id, next_url, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(state, provider, mode, userId, safeNextPath(nextUrl), now.toISOString(), expires.toISOString());
  return state;
}

export function consumeOAuthState(state: string, provider: OAuthProvider): OAuthStateRow | undefined {
  if (!state || !/^[A-Za-z0-9]{16,64}$/.test(state)) return undefined;
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM oauth_states WHERE state = ? AND provider = ?")
    .get(state, provider) as unknown as OAuthStateRow | undefined;
  if (!row) return undefined;
  db.prepare("DELETE FROM oauth_states WHERE state = ?").run(state);
  if (row.expires_at <= nowIso()) return undefined;
  return { ...row };
}

export function findOAuthAccount(provider: OAuthProvider, openid: string): OAuthAccountRow | undefined {
  const db = getDb();
  const row = db
    .prepare("SELECT * FROM oauth_accounts WHERE provider = ? AND openid = ?")
    .get(provider, openid) as unknown as OAuthAccountRow | undefined;
  return row ? { ...row } : undefined;
}

export function bindOAuthAccount(profile: OAuthProfile, userId: number): "bound" | "bound_other" {
  const db = getDb();
  const existing = findOAuthAccount(profile.provider, profile.openid);
  if (existing && existing.user_id !== userId) return "bound_other";
  if (existing) {
    db.prepare("UPDATE oauth_accounts SET nickname = ?, avatar_url = ?, unionid = ? WHERE provider = ? AND openid = ?").run(
      profile.nickname,
      profile.avatarUrl,
      profile.unionid,
      profile.provider,
      profile.openid,
    );
    return "bound";
  }
  db.prepare(
    "INSERT INTO oauth_accounts (provider, openid, unionid, user_id, nickname, avatar_url, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(profile.provider, profile.openid, profile.unionid, userId, profile.nickname, profile.avatarUrl, nowIso());
  return "bound";
}

export function listOAuthAccounts(userId: number): OAuthAccountRow[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM oauth_accounts WHERE user_id = ? ORDER BY id ASC")
    .all(userId) as unknown as OAuthAccountRow[];
  return rows.map((row) => ({ ...row }));
}

export function unbindOAuthAccount(provider: OAuthProvider, userId: number): boolean {
  const db = getDb();
  const result = db
    .prepare("DELETE FROM oauth_accounts WHERE provider = ? AND user_id = ?")
    .run(provider, userId);
  return Number(result.changes) > 0;
}

export function createOAuthPending(profile: OAuthProfile, nextUrl: string): string {
  const db = getDb();
  const id = randomBytes(24).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + PENDING_TTL_MS);
  db.prepare("DELETE FROM oauth_pending WHERE expires_at < ?").run(now.toISOString());
  db.prepare(
    "INSERT INTO oauth_pending (id, provider, openid, unionid, nickname, avatar_url, next_url, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    id,
    profile.provider,
    profile.openid,
    profile.unionid,
    profile.nickname,
    profile.avatarUrl,
    safeNextPath(nextUrl),
    now.toISOString(),
    expires.toISOString(),
  );
  return id;
}

export function consumeOAuthPending(id: string): OAuthPendingRow | undefined {
  if (!id || !/^[a-f0-9]{32,64}$/.test(id)) return undefined;
  const db = getDb();
  const row = db.prepare("SELECT * FROM oauth_pending WHERE id = ?").get(id) as unknown as
    | OAuthPendingRow
    | undefined;
  if (!row) return undefined;
  db.prepare("DELETE FROM oauth_pending WHERE id = ?").run(id);
  if (row.expires_at <= nowIso()) return undefined;
  return { ...row };
}

export function getCookieValue(request: Request, name: string): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) {
      try {
        return decodeURIComponent(part.slice(idx + 1).trim());
      } catch {
        return part.slice(idx + 1).trim();
      }
    }
  }
  return "";
}

/**
 * 未绑定的第三方账号在用户通过密码登录/注册后自动绑定到该账号。
 * 返回绑定后的来源（例如 "wechat"），没有待绑定票据或绑定时已被其他账号占用则返回 null。
 */
export function bindPendingOAuthFromRequest(request: Request, userId: number): OAuthProvider | null {
  const pendingId = getCookieValue(request, OAUTH_COOKIE_PENDING);
  if (!pendingId) return null;
  const pending = consumeOAuthPending(pendingId);
  if (!pending) return null;
  const result = bindOAuthAccount(
    {
      provider: pending.provider,
      openid: pending.openid,
      unionid: pending.unionid,
      nickname: pending.nickname,
      avatarUrl: pending.avatar_url,
    },
    userId,
  );
  return result === "bound" ? pending.provider : null;
}

export function isHttpsRequest(request: Request): boolean {
  return request.headers.get("x-forwarded-proto") === "https";
}
