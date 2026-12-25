import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { canManageCase } from "@/lib/permissions";
import {
  deleteCaseDeep,
  getCaseById,
  getResolution,
  listBranches,
  listCaseGroups,
  listEvidence,
  listRelations,
  listReports,
  listTimeline,
  updateCase,
} from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const guarded = await guardAgent(request, { write: false });
  if ("error" in guarded) return guarded.error;
  const { id } = await context.params;
  const caseId = Number(id);
  if (!Number.isInteger(caseId)) return agentError("项目不存在", 404);
  const item = getCaseById(caseId);
  if (!item) return agentError("项目不存在", 404);
  const user = guarded.principal.user;
  return NextResponse.json({
    ok: true,
    api_version: AGENT_API_VERSION,
    case: item,
    branches: listBranches(caseId),
    reports: listReports(caseId),
    evidence: listEvidence(caseId, user),
    resolution: getResolution(caseId) ?? null,
    relations: listRelations(caseId),
    groups: listCaseGroups(caseId),
    timeline: listTimeline(caseId, user),
  });
}

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = Number(id);
  if (!Number.isInteger(caseId)) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  const current = getCaseById(caseId);
  if (!current) return agentError("项目不存在", 404);
  if (!canManageCase(principal.user, caseId)) {
    return agentError("只有项目负责人或管理员可以编辑该项目", 403);
  }
  const pick = (key: string, fallback: string): string =>
    body[key] === undefined || body[key] === null ? fallback : String(body[key]);
  try {
    updateCase(
      caseId,
      {
        title: pick("title", current.title),
        original_title: pick("original_title", current.original_title),
        media_type: pick("media_type", current.media_type),
        release_info: pick("release_info", current.release_info),
        origin_region: pick("origin_region", current.origin_region),
        description: pick("description", current.description),
        loss_status: pick("loss_status", current.loss_status),
        existence_status: pick("existence_status", current.existence_status),
        investigation_status: pick("investigation_status", current.investigation_status),
      },
      principal.user.id,
    );
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION });
  } catch (error) {
    return agentError(error instanceof Error ? error.message : "更新失败", 400);
  }
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = Number(id);
  if (!Number.isInteger(caseId)) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal } = guarded;
  if (!getCaseById(caseId)) return agentError("项目不存在", 404);
  if (!canManageCase(principal.user, caseId)) {
    return agentError("只有项目负责人或管理员可以删除该项目", 403);
  }
  deleteCaseDeep(caseId);
  return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION });
}
