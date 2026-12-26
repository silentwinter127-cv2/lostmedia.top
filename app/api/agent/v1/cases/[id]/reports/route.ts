import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { createReport, getCaseById, listReports } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const guarded = await guardAgent(request, { write: false });
  if ("error" in guarded) return guarded.error;
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId || !getCaseById(caseId)) return agentError("项目不存在", 404);
  return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, reports: listReports(caseId) });
}

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  const branchRaw = body.branch_id ?? body.branchId;
  const evidenceRaw = body.evidence_ids ?? body.evidenceIds;
  try {
    const reportId = createReport(
      caseId,
      {
        title: String(body.title ?? ""),
        body: String(body.body ?? ""),
        conclusion: String(body.conclusion ?? ""),
        branch_id: branchRaw === undefined || branchRaw === null ? undefined : Number(branchRaw),
        evidence_ids: Array.isArray(evidenceRaw) ? evidenceRaw.map((v) => Number(v)) : undefined,
      },
      principal.user.id,
    );
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, id: reportId }, { status: 201 });
  } catch (error) {
    return agentError(toErrorMessage(error, "发布报告失败"), 400);
  }
}
