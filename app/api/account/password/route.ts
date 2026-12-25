import { NextResponse } from "next/server";
import {
  createSession,
  getAuthUserByUsername,
  setSessionCookie,
  updateUserPassword,
  verifyPassword,
} from "@/lib/auth";
import { guardWrite } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guarded = await guardWrite(request, 8 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;
  const current = String(body.current_password ?? "");
  const next = String(body.new_password ?? "");
  if (next.length < 8 || next.length > 128) {
    return NextResponse.json({ ok: false, error: "新密码长度需为 8–128 个字符" }, { status: 400 });
  }
  const row = getAuthUserByUsername(user.username);
  if (!row || !row.password_hash || !verifyPassword(current, row.password_hash)) {
    return NextResponse.json({ ok: false, error: "当前密码不正确" }, { status: 401 });
  }
  updateUserPassword(user.id, next);
  const session = createSession(user.id);
  await setSessionCookie(session.token, session.expiresAt);
  return NextResponse.json({ ok: true });
}
