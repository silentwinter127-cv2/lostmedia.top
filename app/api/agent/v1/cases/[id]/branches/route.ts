import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { createBranch, getCaseById, listBranches } from "@/lib/repo";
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
    branches: listBranches(caseId),
  });
}

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  try {
    const branchId = createBranch(
      caseId,
      {
        name: String(body.name ?? ""),
        goal: body.goal === undefined ? undefined : String(body.goal),
        scope: body.scope === undefined ? undefined : String(body.scope),
        method: body.method === undefined ? undefined : String(body.method),
        expected_result: body.expected_result === undefined ? undefined : String(body.expected_result),
        status: body.status === undefined ? undefined : String(body.status),
      },
      principal.user.id,
    );
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, id: branchId }, { status: 201 });
  } catch (error) {
    return agentError(toErrorMessage(error, "创建分支失败"), 400);
  }
}
