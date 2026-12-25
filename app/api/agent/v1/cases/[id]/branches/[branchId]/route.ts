import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { canManageBranch, getBranchRow } from "@/lib/permissions";
import { getBranch, getCaseById, updateBranch } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string; branchId: string }> };

export async function GET(request: Request, context: Context) {
  const guarded = await guardAgent(request, { write: false });
  if ("error" in guarded) return guarded.error;
  const { id, branchId } = await context.params;
  const caseId = Number(id);
  const bid = Number(branchId);
  if (!Number.isInteger(caseId) || !Number.isInteger(bid)) return agentError("分支不存在", 404);
  const branch = getBranch(caseId, bid);
  if (!branch) return agentError("分支不存在", 404);
  return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, branch });
}

export async function PATCH(request: Request, context: Context) {
  const { id, branchId } = await context.params;
  const caseId = Number(id);
  const bid = Number(branchId);
  if (!Number.isInteger(caseId) || !Number.isInteger(bid)) return agentError("分支不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  const row = getBranchRow(bid);
  if (!row || Number(row.case_id) !== caseId) return agentError("分支不存在或不属于该项目", 404);
  if (!canManageBranch(principal.user, bid)) {
    return agentError("只有分支负责人、项目负责人或管理员可以管理该分支", 403);
  }
  try {
    updateBranch(
      bid,
      {
        name: body.name === undefined ? undefined : String(body.name),
        goal: body.goal === undefined ? undefined : String(body.goal),
        scope: body.scope === undefined ? undefined : String(body.scope),
        method: body.method === undefined ? undefined : String(body.method),
        expected_result: body.expected_result === undefined ? undefined : String(body.expected_result),
        status: body.status === undefined ? undefined : String(body.status),
      },
      principal.user.id,
    );
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION });
  } catch (error) {
    return agentError(error instanceof Error ? error.message : "更新分支失败", 400);
  }
}
