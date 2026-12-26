import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { canEditReport, getReportRow, isAdmin } from "@/lib/permissions";
import { getReport, listReportRevisions, updateReport } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; reportId: string }> };

export async function GET(request: Request, context: Context) {
  const guarded = await guardAgent(request, { write: false });
  if ("error" in guarded) return guarded.error;
  const { id, reportId } = await context.params;
  const caseId = parseId(id);
  const rid = parseId(reportId);
  if (!caseId || !rid) return agentError("报告不存在", 404);
  const report = getReport(rid);
  if (!report || Number(report.case_id) !== caseId) return agentError("报告不存在", 404);
  const user = guarded.principal.user;
  // 被管理员隐藏的报告仅作者与管理员可读取，普通令牌按不存在处理
  if (report.status !== "published" && !isAdmin(user) && Number(report.author_id) !== user.id) {
    return agentError("报告不存在", 404);
  }
  return NextResponse.json({
    ok: true,
    api_version: AGENT_API_VERSION,
    report,
    revisions: listReportRevisions(rid),
  });
}

export async function PATCH(request: Request, context: Context) {
  const { id, reportId } = await context.params;
  const caseId = parseId(id);
  const rid = parseId(reportId);
  if (!caseId || !rid) return agentError("报告不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  const row = getReportRow(rid);
  if (!row || Number(row.case_id) !== caseId) return agentError("报告不存在", 404);
  if (!canEditReport(principal.user, rid)) {
    return agentError("只有报告作者、项目负责人或管理员可以修订该报告", 403);
  }
  const current = getReport(rid);
  if (!current) return agentError("报告不存在", 404);
  try {
    const version = updateReport(
      rid,
      {
        title: body.title === undefined ? current.title : String(body.title),
        body: body.body === undefined ? current.body : String(body.body),
        conclusion: body.conclusion === undefined ? current.conclusion : String(body.conclusion),
        reason: body.reason === undefined ? undefined : String(body.reason),
      },
      principal.user.id,
    );
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, version_no: version });
  } catch (error) {
    return agentError(toErrorMessage(error, "修订报告失败"), 400);
  }
}
