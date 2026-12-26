import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { getCaseById, subscribeCase, unsubscribeCase } from "@/lib/repo";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;
  if (!getCaseById(caseId)) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  const action = String(body.action ?? "");
  if (action === "subscribe") subscribeCase(caseId, user.id);
  else if (action === "unsubscribe") unsubscribeCase(caseId, user.id);
  else return NextResponse.json({ ok: false, error: "无效的操作" }, { status: 400 });
  return NextResponse.json({ ok: true, subscribed: action === "subscribe" });
}
