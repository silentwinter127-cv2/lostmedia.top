import { NextResponse } from "next/server";
import {
  getAgentPrincipal,
  getBearerToken,
  type AgentPrincipal,
} from "./agentAuth";
import { isActiveBan } from "./auth";
import { rateLimit, readJsonBody } from "./rateLimit";

export type AgentGuardResult =
  | {
      principal: AgentPrincipal;
      body: Record<string, unknown>;
      error?: undefined;
    }
  | { principal?: undefined; body?: undefined; error: NextResponse };

export const AGENT_API_VERSION = "v1";
export const AGENT_WRITE_LIMIT = 60;
export const AGENT_WRITE_WINDOW_MS = 10 * 60 * 1000;
export const AGENT_READ_LIMIT = 300;
export const AGENT_READ_WINDOW_MS = 60 * 1000;

export function agentError(message: string, status: number, headers?: Record<string, string>): NextResponse {
  return NextResponse.json(
    { ok: false, error: message, api_version: AGENT_API_VERSION },
    { status, headers: { "Cache-Control": "private, no-store", ...headers } },
  );
}

export async function guardAgent(
  request: Request,
  options: { write?: boolean; bodyLimit?: number } = {},
): Promise<AgentGuardResult> {
  const write = Boolean(options.write);
  const token = getBearerToken(request);
  if (!token) {
    return {
      error: agentError("缺少 Agent 访问令牌：请使用请求头 Authorization: Bearer lmk_...", 401),
    };
  }
  const principal = getAgentPrincipal(token);
  if (!principal) {
    return { error: agentError("Agent 访问令牌无效或已吊销", 401) };
  }
  if (write) {
    if (isActiveBan(principal.user.banned_until)) {
      return {
        error: agentError(
          "账号已被封禁，暂时无法执行该操作；如需申诉请前往 https://lostmedia.top/appeal",
          403,
        ),
      };
    }
    const limit = rateLimit(`agent:write:token:${principal.tokenId}`, AGENT_WRITE_LIMIT, AGENT_WRITE_WINDOW_MS);
    if (!limit.ok) {
      return {
        error: agentError("操作过于频繁，请稍后再试", 429, { "Retry-After": String(limit.retryAfterSec) }),
      };
    }
    const body = await readJsonBody(request, options.bodyLimit ?? 128 * 1024);
    if (!body) return { error: agentError("请求格式错误或请求体过大（需要 JSON 对象）", 400) };
    return { principal, body };
  }
  const limit = rateLimit(`agent:read:token:${principal.tokenId}`, AGENT_READ_LIMIT, AGENT_READ_WINDOW_MS);
  if (!limit.ok) {
    return {
      error: agentError("读取过于频繁，请稍后再试", 429, { "Retry-After": String(limit.retryAfterSec) }),
    };
  }
  return { principal, body: {} };
}
