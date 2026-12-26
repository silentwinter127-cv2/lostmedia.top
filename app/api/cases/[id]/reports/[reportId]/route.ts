import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { canEditReport, getReportRow } from "@/lib/permissions";
import { deleteReport, updateReport } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; reportId: string }> };

export async function PATCH(request: Request, context: Context) {
  const { id, reportId } = await context.params;
  const caseId = parseId(id);
  const rId = parseId(reportId);
  if (!caseId || !rId) {
    return NextResponse.json({ ok: false, error: "报告不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request, 128 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;
  const report = getReportRow(rId);
  if (!report || Number(report.case_id) !== caseId) {
    return NextResponse.json({ ok: false, error: "报告不存在" }, { status: 404 });
  }
  if (!canEditReport(user, rId)) {
    return NextResponse.json({ ok: false, error: "只有报告作者、项目负责人或管理员可以修订该报告" }, { status: 403 });
  }
  try {
    const versionNo = updateReport(
      rId,
      {
        title: String(body.title ?? ""),
        body: String(body.body ?? ""),
        conclusion: String(body.conclusion ?? ""),
        reason: String(body.reason ?? ""),
      },
      user.id,
    );
    return NextResponse.json({ ok: true, version_no: versionNo });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "修订报告失败") },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request, context: Context) {
  const { id, reportId } = await context.params;
  const caseId = parseId(id);
  const rId = parseId(reportId);
  if (!caseId || !rId) {
    return NextResponse.json({ ok: false, error: "报告不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request);
  if ("error" in guarded) return guarded.error;
  const { user } = guarded;
  const report = getReportRow(rId);
  if (!report || Number(report.case_id) !== caseId) {
    return NextResponse.json({ ok: false, error: "报告不存在" }, { status: 404 });
  }
  if (!canEditReport(user, rId)) {
    return NextResponse.json({ ok: false, error: "只有报告作者、项目负责人或管理员可以删除该报告" }, { status: 403 });
  }
  deleteReport(rId);
  return NextResponse.json({ ok: true });
}
