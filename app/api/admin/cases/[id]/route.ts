import { NextResponse } from "next/server";
import { guardAdminWrite } from "@/lib/http";
import { deleteCaseDeep, getCaseById } from "@/lib/repo";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  const guarded = await guardAdminWrite(request, 4 * 1024);
  if ("error" in guarded) return guarded.error;
  if (!getCaseById(caseId)) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  deleteCaseDeep(caseId);
  return NextResponse.json({ ok: true });
}
