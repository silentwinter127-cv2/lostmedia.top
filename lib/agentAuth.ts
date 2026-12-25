import crypto from "node:crypto";
import { getDb, nowIso } from "./db";
import type { User } from "./types";

export const AGENT_TOKEN_PREFIX = "lmk_";
export const AGENT_TOKEN_DAYS = 365;

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export type AgentTokenInfo = {
  id: number;
  user_id: number;
  name: string;
  created_at: string;
  last_used_at: string;
  revoked_at: string;
};

export type AgentPrincipal = {
  user: User;
  tokenId: number;
  tokenName: string;
};

export function createAgentToken(userId: number, name: string): { id: number; token: string } {
  const db = getDb();
  const cleanName = name.trim().slice(0, 60) || "agent";
  const token = AGENT_TOKEN_PREFIX + crypto.randomBytes(24).toString("hex");
  const now = nowIso();
  const result = db
    .prepare("INSERT INTO agent_tokens (user_id, name, token_hash, created_at) VALUES (?, ?, ?, ?)")
    .run(userId, cleanName, sha256(token), now);
  return { id: Number(result.lastInsertRowid), token };
}

export function listAgentTokens(userId: number): AgentTokenInfo[] {
  const db = getDb();
  const rows = db
    .prepare(
      "SELECT id, user_id, name, created_at, last_used_at, revoked_at FROM agent_tokens WHERE user_id = ? ORDER BY id DESC",
    )
    .all(userId) as unknown as AgentTokenInfo[];
  return rows.map((row) => ({ ...row }));
}

export function revokeAgentToken(userId: number, id: number): boolean {
  const db = getDb();
  const result = db
    .prepare("UPDATE agent_tokens SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at = ''")
    .run(nowIso(), id, userId);
  return Number(result.changes) > 0;
}

export function getBearerToken(request: Request): string | null {
  const auth = request.headers.get("authorization");
  if (auth) {
    const match = /^Bearer\s+(.+)$/i.exec(auth.trim());
    if (match) return match[1].trim();
  }
  const apiKey = request.headers.get("x-api-key");
  if (apiKey) return apiKey.trim();
  return null;
}

export function getAgentPrincipal(token: string): AgentPrincipal | null {
  if (!token || !token.startsWith(AGENT_TOKEN_PREFIX)) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT t.id AS token_id, t.name AS token_name, t.revoked_at AS token_revoked_at,
              u.id, u.username, u.display_name, u.role, u.created_at,
              u.banned_until, u.banned_reason, u.email, u.email_verified
       FROM agent_tokens t JOIN users u ON u.id = t.user_id
       WHERE t.token_hash = ?`,
    )
    .get(sha256(token)) as unknown as
    | {
        token_id: number;
        token_name: string;
        token_revoked_at: string;
        id: number;
        username: string;
        display_name: string;
        role: string;
        created_at: string;
        banned_until: string;
        banned_reason: string;
        email: string;
        email_verified: number;
      }
    | undefined;
  if (!row || row.token_revoked_at) return null;
  db.prepare("UPDATE agent_tokens SET last_used_at = ? WHERE id = ?").run(nowIso(), row.token_id);
  return {
    tokenId: Number(row.token_id),
    tokenName: row.token_name,
    user: {
      id: row.id,
      username: row.username,
      display_name: row.display_name,
      role: row.role,
      created_at: row.created_at,
      banned_until: row.banned_until,
      banned_reason: row.banned_reason,
      email: row.email,
      email_verified: row.email_verified,
    },
  };
}
