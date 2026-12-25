import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { canManageBranch, getBranchRow } from "@/lib/permissions";
import { mergeBranch } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; branchId: string }> };

export async function POST(request: Request, context: Context) {
  const { id, branchId } = await context.params;
  const caseId = Number(id);
  const sourceId = Number(branchId);
  if (!Number.isInteger(caseId) || !Number.isInteger(sourceId)) return agentError("分支不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  const source = getBranchRow(sourceId);
  if (!source || Number(source.case_id) !== caseId) return agentError("分支不存在或不属于该项目", 404);
  if (!canManageBranch(principal.user, sourceId)) {
    return agentError("只有分支负责人、项目负责人或管理员可以合并该分支", 403);
  }
  const targetRaw = body.targetBranchId ?? body.target_branch_id;
  const targetId = Number(targetRaw);
  if (!Number.isInteger(targetId)) return agentError("请提供有效的 targetBranchId", 400);
  try {
    mergeBranch(caseId, sourceId, targetId, principal.user.id, String(body.note ?? ""));
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION });
  } catch (error) {
    return agentError(error instanceof Error ? error.message : "合并分支失败", 400);
  }
}
