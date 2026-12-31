import { NextResponse } from "next/server";
import { getAuthUserByUsername } from "@/lib/auth";
import { guardAuth } from "@/lib/http";
import { isOAuthProvider, listOAuthAccounts, unbindOAuthAccount } from "@/lib/oauth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ provider: string }> };

export async function DELETE(request: Request, context: Context) {
  const guarded = await guardAuth(request);
  if ("error" in guarded) return guarded.error;
  const user = guarded.user;
  const { provider } = await context.params;
  if (!isOAuthProvider(provider)) {
    return NextResponse.json({ ok: false, error: "不支持的登录方式" }, { status: 400 });
  }
  const accounts = listOAuthAccounts(user.id);
  if (!accounts.some((item) => item.provider === provider)) {
    return NextResponse.json({ ok: false, error: "尚未绑定该登录方式" }, { status: 404 });
  }
  const remaining = accounts.filter((item) => item.provider !== provider);
  const authRow = getAuthUserByUsername(user.username);
  const hasPassword = Boolean(authRow?.password_hash);
  if (!hasPassword && remaining.length === 0) {
    return NextResponse.json(
      { ok: false, error: "请先设置密码或绑定其他登录方式后再解绑" },
      { status: 400 },
    );
  }
  unbindOAuthAccount(provider, user.id);
  return NextResponse.json({ ok: true });
}
