import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canDeleteEvidence, getEvidenceVisibilityRow } from "@/lib/permissions";
import { deleteEvidence } from "@/lib/repo";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; evidenceId: string }> };

export async function DELETE(request: Request, context: Context) {
  const { id, evidenceId } = await context.params;
  const caseId = parseId(id);
  const evId = parseId(evidenceId);
  if (!caseId || !evId) {
    return NextResponse.json({ ok: false, error: "证据不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request);
  if ("error" in guarded) return guarded.error;
  const { user } = guarded;
  const evidence = getEvidenceVisibilityRow(evId);
  if (!evidence || Number(evidence.case_id) !== caseId) {
    return NextResponse.json({ ok: false, error: "证据不存在" }, { status: 404 });
  }
  if (!canDeleteEvidence(user, evId)) {
    return NextResponse.json({ ok: false, error: "只有证据上传者、项目负责人或管理员可以删除该证据" }, { status: 403 });
  }
  deleteEvidence(evId);
  return NextResponse.json({ ok: true });
}
