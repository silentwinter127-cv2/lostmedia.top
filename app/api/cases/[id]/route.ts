import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canManageCase } from "@/lib/permissions";
import { deleteCaseDeep, getCaseById, updateCase } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: Context) {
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
  if (!canManageCase(user, caseId)) {
    return NextResponse.json({ ok: false, error: "只有项目负责人或管理员可以编辑该项目" }, { status: 403 });
  }
  try {
    updateCase(
      caseId,
      {
        title: String(body.title ?? ""),
        original_title: String(body.original_title ?? ""),
        media_type: String(body.media_type ?? ""),
        release_info: String(body.release_info ?? ""),
        origin_region: String(body.origin_region ?? ""),
        description: String(body.description ?? ""),
        loss_status: String(body.loss_status ?? ""),
        existence_status: String(body.existence_status ?? ""),
        investigation_status: String(body.investigation_status ?? ""),
      },
      user.id,
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "更新失败") },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request);
  if ("error" in guarded) return guarded.error;
  const { user } = guarded;
  if (!getCaseById(caseId)) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  if (!canManageCase(user, caseId)) {
    return NextResponse.json({ ok: false, error: "只有项目负责人或管理员可以删除该项目" }, { status: 403 });
  }
  deleteCaseDeep(caseId);
  return NextResponse.json({ ok: true });
}
