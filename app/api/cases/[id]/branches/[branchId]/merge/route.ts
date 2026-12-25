import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canManageBranch, getBranchRow } from "@/lib/permissions";
import { mergeBranch } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; branchId: string }> };

export async function POST(request: Request, context: Context) {
  const { id, branchId } = await context.params;
  const caseId = Number(id);
  const sourceId = Number(branchId);
  if (!Number.isInteger(caseId) || !Number.isInteger(sourceId)) {
    return NextResponse.json({ ok: false, error: "分支不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request);
  if (guarded.error) return guarded.error;
  const { user, body } = guarded;
  const source = getBranchRow(sourceId);
  if (!source || Number(source.case_id) !== caseId) {
    return NextResponse.json({ ok: false, error: "分支不存在" }, { status: 404 });
  }
  if (!canManageBranch(user, sourceId)) {
    return NextResponse.json({ ok: false, error: "只有分支负责人、项目负责人或管理员可以合并分支" }, { status: 403 });
  }
  const targetId = Number(body.targetBranchId);
  if (!Number.isInteger(targetId)) {
    return NextResponse.json({ ok: false, error: "请选择要合并到的目标分支" }, { status: 400 });
  }
  try {
    mergeBranch(caseId, sourceId, targetId, user.id, String(body.note ?? ""));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "合并分支失败" },
      { status: 400 },
    );
  }
}
