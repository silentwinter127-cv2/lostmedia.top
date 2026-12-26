import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { createCaseGroup, getCaseById, listCaseGroups } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: false });
  if ("error" in guarded) return guarded.error;
  if (!getCaseById(caseId)) return agentError("项目不存在", 404);
  return NextResponse.json({
    ok: true,
    api_version: AGENT_API_VERSION,
    groups: listCaseGroups(caseId),
  });
}

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true, bodyLimit: 16 * 1024 });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  if (!getCaseById(caseId)) return agentError("项目不存在", 404);
  try {
    const groupId = createCaseGroup(
      caseId,
      {
        platform: String(body.platform ?? ""),
        name: String(body.name ?? ""),
        identifier: String(body.identifier ?? ""),
        link: String(body.link ?? ""),
        description: String(body.description ?? ""),
      },
      principal.user.id,
    );
    return NextResponse.json(
      { ok: true, api_version: AGENT_API_VERSION, id: groupId },
      { status: 201 },
    );
  } catch (error) {
    return agentError(toErrorMessage(error, "添加失败"), 400);
  }
}
