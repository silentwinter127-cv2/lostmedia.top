import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canDeleteCaseGroup } from "@/lib/permissions";
import { deleteCaseGroup, getCaseGroup } from "@/lib/repo";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; groupId: string }> };

export async function DELETE(request: Request, context: Context) {
  const { id, groupId } = await context.params;
  const caseId = parseId(id);
  const gid = parseId(groupId);
  if (!caseId || !gid) {
    return NextResponse.json({ ok: false, error: "群组不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request, 8 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user } = guarded;
  const group = getCaseGroup(gid);
  if (!group || group.case_id !== caseId) {
    return NextResponse.json({ ok: false, error: "群组不存在" }, { status: 404 });
  }
  if (!canDeleteCaseGroup(user, gid)) {
    return NextResponse.json(
      { ok: false, error: "只有登记人、项目负责人或管理员可以删除该群组信息" },
      { status: 403 },
    );
  }
  deleteCaseGroup(gid);
  return NextResponse.json({ ok: true });
}
