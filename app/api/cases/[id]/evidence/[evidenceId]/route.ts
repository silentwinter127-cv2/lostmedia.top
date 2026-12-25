import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canDeleteEvidence } from "@/lib/permissions";
import { deleteEvidence } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; evidenceId: string }> };

export async function DELETE(request: Request, context: Context) {
  const { id, evidenceId } = await context.params;
  const caseId = Number(id);
  const evId = Number(evidenceId);
  if (!Number.isInteger(caseId) || !Number.isInteger(evId)) {
    return NextResponse.json({ ok: false, error: "证据不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request);
  if (guarded.error) return guarded.error;
  const { user } = guarded;
  if (!canDeleteEvidence(user, evId)) {
    return NextResponse.json({ ok: false, error: "只有证据上传者、项目负责人或管理员可以删除该证据" }, { status: 403 });
  }
  deleteEvidence(evId);
  return NextResponse.json({ ok: true });
}
