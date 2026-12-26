import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canManageBranch, getBranchRow } from "@/lib/permissions";
import { updateBranch } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; branchId: string }> };

export async function PATCH(request: Request, context: Context) {
  const { id, branchId } = await context.params;
  const caseId = parseId(id);
  const bId = parseId(branchId);
  if (!caseId || !bId) {
    return NextResponse.json({ ok: false, error: "分支不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;
  const branch = getBranchRow(bId);
  if (!branch || Number(branch.case_id) !== caseId) {
    return NextResponse.json({ ok: false, error: "分支不存在" }, { status: 404 });
  }
  if (!canManageBranch(user, bId)) {
    return NextResponse.json({ ok: false, error: "只有分支负责人、项目负责人或管理员可以管理该分支" }, { status: 403 });
  }
  try {
    updateBranch(
      bId,
      {
        name: body.name !== undefined ? String(body.name) : undefined,
        goal: body.goal !== undefined ? String(body.goal) : undefined,
        scope: body.scope !== undefined ? String(body.scope) : undefined,
        method: body.method !== undefined ? String(body.method) : undefined,
        expected_result: body.expected_result !== undefined ? String(body.expected_result) : undefined,
        status: body.status !== undefined ? String(body.status) : undefined,
      },
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "更新分支失败") },
      { status: 400 },
    );
  }
}
