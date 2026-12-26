import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canManageCase } from "@/lib/permissions";
import { createResolution, getCaseById } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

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
  if (!canManageCase(user, caseId)) {
    return NextResponse.json({ ok: false, error: "只有项目负责人或管理员可以登记寻回结果" }, { status: 403 });
  }
  try {
    const resolutionId = createResolution(
      caseId,
      {
        found_at: String(body.found_at ?? ""),
        finder: String(body.finder ?? ""),
        channel: String(body.channel ?? ""),
        completeness: String(body.completeness ?? ""),
        format_info: String(body.format_info ?? ""),
        versions_note: String(body.versions_note ?? ""),
        digitized: Boolean(body.digitized),
        public_access: String(body.public_access ?? ""),
        notes: String(body.notes ?? ""),
      },
      user.id,
    );
    return NextResponse.json({ ok: true, id: resolutionId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "登记失败") },
      { status: 400 },
    );
  }
}
