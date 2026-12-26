import crypto from "node:crypto";
import { cache } from "react";
import { cookies } from "next/headers";
import { getDb, nowIso, withTransaction } from "./db";
import type { User } from "./types";

export const SESSION_COOKIE = "lm_session";
const SESSION_DAYS = 30;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const hash = crypto.scryptSync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const parts = stored.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  try {
    const salt = Buffer.from(parts[1], "hex");
    const expected = Buffer.from(parts[2], "hex");
    const actual = crypto.scryptSync(password, salt, expected.length);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export type AuthUserRow = User & {
  password_hash: string;
  banned_until?: string;
  banned_reason?: string;
  email?: string;
  email_verified?: number;
};

export function isActiveBan(bannedUntil: string | null | undefined): boolean {
  return Boolean(bannedUntil && bannedUntil > nowIso());
}

const AUTH_COLUMNS =
  "id, username, display_name, role, created_at, password_hash, banned_until, banned_reason, email, email_verified";

export function getAuthUserByUsername(username: string): AuthUserRow | undefined {
  const db = getDb();
  const row = db
    .prepare(`SELECT ${AUTH_COLUMNS} FROM users WHERE username = ?`)
    .get(username) as unknown as AuthUserRow | undefined;
  return row ? { ...row } : undefined;
}

export function getAuthUserByEmail(email: string): AuthUserRow | undefined {
  const db = getDb();
  const normalized = email.trim().toLowerCase();
  if (!normalized) return undefined;
  const row = db
    .prepare(`SELECT ${AUTH_COLUMNS} FROM users WHERE lower(email) = ?`)
    .get(normalized) as unknown as AuthUserRow | undefined;
  return row ? { ...row } : undefined;
}

export function isEmailTaken(email: string, exceptUserId?: number): boolean {
  const row = getAuthUserByEmail(email);
  if (!row) return false;
  return row.id !== exceptUserId;
}

export function createAccount(
  username: string,
  displayName: string,
  password: string,
  email = "",
): User {
  const db = getDb();
  const now = nowIso();
  const hash = hashPassword(password);
  const cleanEmail = email.trim().toLowerCase();
  const result = db
    .prepare(
      "INSERT INTO users (username, display_name, role, password_hash, email, email_verified, created_at) VALUES (?, ?, 'registered', ?, ?, 0, ?)",
    )
    .run(username, displayName, hash, cleanEmail, now);
  const id = Number(result.lastInsertRowid);
  return { id, username, display_name: displayName, role: "registered", created_at: now, email: cleanEmail };
}

export function setUserEmail(userId: number, email: string): void {
  const db = getDb();
  withTransaction(db, () => {
    db.prepare("UPDATE users SET email = ?, email_verified = 0 WHERE id = ?").run(
      email.trim().toLowerCase(),
      userId,
    );
    db.prepare("DELETE FROM email_tokens WHERE user_id = ? AND type = 'verify'").run(userId);
  });
}

export function markEmailVerified(userId: number): void {
  const db = getDb();
  withTransaction(db, () => {
    db.prepare("UPDATE users SET email_verified = 1 WHERE id = ?").run(userId);
    db.prepare("DELETE FROM email_tokens WHERE user_id = ? AND type = 'verify'").run(userId);
  });
}

export function updateUserPassword(userId: number, password: string): void {
  const db = getDb();
  const hash = hashPassword(password);
  withTransaction(db, () => {
    db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(hash, userId);
    // 修改/重置密码后注销全部会话与长期有效的 Agent 令牌
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
    db.prepare("DELETE FROM email_tokens WHERE user_id = ? AND type = 'reset'").run(userId);
    db.prepare("UPDATE agent_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at = ''").run(
      nowIso(),
      userId,
    );
  });
}

export function deleteUserSessions(userId: number): void {
  getDb().prepare("DELETE FROM sessions WHERE user_id = ?").run(userId);
}

/* ---------- 邮箱验证 / 找回密码 token ---------- */

export const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

export type EmailTokenType = "verify" | "reset";

export function createEmailToken(userId: number, type: EmailTokenType, ttlMs: number): string {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const now = new Date();
  const expires = new Date(now.getTime() + ttlMs);
  withTransaction(db, () => {
    db.prepare("DELETE FROM email_tokens WHERE user_id = ? AND type = ?").run(userId, type);
    db.prepare(
      "INSERT INTO email_tokens (user_id, type, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
    ).run(userId, type, sha256(token), expires.toISOString(), now.toISOString());
    db.prepare("DELETE FROM email_tokens WHERE expires_at < ?").run(now.toISOString());
  });
  return token;
}

export type EmailTokenResult =
  | { ok: true; userId: number }
  | { ok: false; error: string };

export function consumeEmailToken(token: string, type: EmailTokenType): EmailTokenResult {
  const db = getDb();
  return withTransaction(db, () => {
    const row = db
      .prepare("SELECT id, user_id, expires_at FROM email_tokens WHERE token_hash = ? AND type = ?")
      .get(sha256(token), type) as unknown as
      | { id: number; user_id: number; expires_at: string }
      | undefined;
    if (!row) return { ok: false, error: "链接无效或已被使用" };
    db.prepare("DELETE FROM email_tokens WHERE id = ?").run(row.id);
    if (row.expires_at < nowIso()) return { ok: false, error: "链接已过期，请重新获取" };
    return { ok: true, userId: Number(row.user_id) };
  });
}

export function createSession(userId: number): { token: string; expiresAt: Date } {
  const db = getDb();
  const token = crypto.randomBytes(32).toString("hex");
  const id = sha256(token);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  withTransaction(db, () => {
    db.prepare("INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)").run(
      id,
      userId,
      now.toISOString(),
      expires.toISOString(),
    );
    // 顺手清理过期会话，避免表无限增长
    db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(now.toISOString());
  });
  return { token, expiresAt: expires };
}

export function destroySessionByToken(token: string): void {
  const db = getDb();
  db.prepare("DELETE FROM sessions WHERE id = ?").run(sha256(token));
}

function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

/**
 * 生产环境默认给 Cookie 加 Secure：反向代理明确给出 https 时一定开启；
 * 本机 localhost/127.0.0.1 开发访问保持可用；其余域名按 LM_APP_URL 是否 https 判断。
 */
async function isSecureRequest(): Promise<boolean> {
  const { headers } = await import("next/headers");
  const h = await headers();
  const proto = (h.get("x-forwarded-proto") ?? "").split(",")[0].trim().toLowerCase();
  if (proto === "https") return true;
  const host = (h.get("x-forwarded-host") ?? h.get("host") ?? "").split(",")[0].trim().toLowerCase();
  if (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false;
  return (process.env.LM_APP_URL ?? "").trim().toLowerCase().startsWith("https://");
}

export async function setSessionCookie(token: string, expiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureRequest(),
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: await isSecureRequest(),
    path: "/",
    expires: new Date(0),
  });
}

export async function getSessionToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
}

export const getSessionUser = cache(async (): Promise<User | null> => {
  const token = await getSessionToken();
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const db = getDb();
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.role, u.created_at, u.banned_until, u.banned_reason,
              u.email, u.email_verified, s.expires_at
       FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .get(sha256(token)) as unknown as
    | (User & {
        expires_at: string;
        banned_until: string;
        banned_reason: string;
        email: string;
        email_verified: number;
      })
    | undefined;
  if (!row) return null;
  if (row.expires_at < nowIso()) {
    db.prepare("DELETE FROM sessions WHERE id = ?").run(sha256(token));
    return null;
  }
  return {
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    role: row.role,
    created_at: row.created_at,
    banned_until: row.banned_until,
    banned_reason: row.banned_reason,
    email: row.email,
    email_verified: row.email_verified,
  };
});
