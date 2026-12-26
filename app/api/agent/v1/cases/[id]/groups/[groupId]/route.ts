import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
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
  if (!caseId || !gid) return agentError("群组不存在", 404);
  const guarded = await guardAgent(request, { write: true, bodyLimit: 8 * 1024 });
  if ("error" in guarded) return guarded.error;
  const { principal } = guarded;
  const group = getCaseGroup(gid);
  if (!group || group.case_id !== caseId) return agentError("群组不存在", 404);
  if (!canDeleteCaseGroup(principal.user, gid)) {
    return agentError("只有登记人、项目负责人或管理员可以删除该群组信息", 403);
  }
  deleteCaseGroup(gid);
  return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION });
}
