import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { createEvidence, getCaseById, listEvidence } from "@/lib/repo";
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
  return NextResponse.json({
    ok: true,
    api_version: AGENT_API_VERSION,
    evidence: listEvidence(caseId, guarded.principal.user),
  });
}

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  const branchRaw = body.branch_id ?? body.branchId;
  const reportRaw = body.report_id ?? body.reportId;
  try {
    const evidenceId = createEvidence(
      caseId,
      {
        name: String(body.name ?? ""),
        evidence_type: String(body.evidence_type ?? body.evidenceType ?? ""),
        source_url: body.source_url === undefined ? undefined : String(body.source_url),
        archive_url: body.archive_url === undefined ? undefined : String(body.archive_url),
        attachment_url: body.attachment_url === undefined ? undefined : String(body.attachment_url),
        captured_at: body.captured_at === undefined ? undefined : String(body.captured_at),
        description: body.description === undefined ? undefined : String(body.description),
        evidence_status: body.evidence_status === undefined ? undefined : String(body.evidence_status),
        visibility: body.visibility === undefined ? undefined : String(body.visibility),
        branch_id: branchRaw === undefined || branchRaw === null ? undefined : Number(branchRaw),
        report_id: reportRaw === undefined || reportRaw === null ? undefined : Number(reportRaw),
      },
      principal.user.id,
    );
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, id: evidenceId }, { status: 201 });
  } catch (error) {
    return agentError(toErrorMessage(error, "上传证据失败"), 400);
  }
}
