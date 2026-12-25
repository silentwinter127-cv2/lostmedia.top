import { NextResponse } from "next/server";
import { createAgentToken, listAgentTokens } from "@/lib/agentAuth";
import { guardWrite } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const { getSessionUser } = await import("@/lib/auth");
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 });
  return NextResponse.json({ ok: true, tokens: listAgentTokens(user.id) });
}

export async function POST(request: Request) {
  const guarded = await guardWrite(request, 4 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;
  const name = String(body.name ?? "").trim();
  if (name.length > 60) {
    return NextResponse.json({ ok: false, error: "令牌名称不能超过 60 个字符" }, { status: 400 });
  }
  const created = createAgentToken(user.id, name);
  return NextResponse.json({ ok: true, id: created.id, token: created.token }, { status: 201 });
}
