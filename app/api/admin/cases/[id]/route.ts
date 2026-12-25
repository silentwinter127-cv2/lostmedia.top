import { NextResponse } from "next/server";
import { guardAdmin } from "@/lib/http";
import { deleteCaseDeep, getCaseById } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = Number(id);
  if (!Number.isInteger(caseId)) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  const guarded = await guardAdmin(request);
  if ("error" in guarded) return guarded.error;
  if (!getCaseById(caseId)) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  deleteCaseDeep(caseId);
  return NextResponse.json({ ok: true });
}
