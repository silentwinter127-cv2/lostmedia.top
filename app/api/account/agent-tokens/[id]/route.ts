import { NextResponse } from "next/server";
import { revokeAgentToken } from "@/lib/agentAuth";
import { guardWrite } from "@/lib/http";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: Context) {
  const guarded = await guardWrite(request, 4 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user } = guarded;
  const { id } = await context.params;
  const tokenId = parseId(id);
  if (!tokenId) {
    return NextResponse.json({ ok: false, error: "令牌不存在" }, { status: 404 });
  }
  const revoked = revokeAgentToken(user.id, tokenId);
  if (!revoked) {
    return NextResponse.json({ ok: false, error: "令牌不存在或已吊销" }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
