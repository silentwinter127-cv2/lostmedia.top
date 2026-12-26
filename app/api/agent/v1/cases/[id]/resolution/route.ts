import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { canManageCase } from "@/lib/permissions";
import { createResolution, getCaseById } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  if (!getCaseById(caseId)) return agentError("项目不存在", 404);
  if (!canManageCase(principal.user, caseId)) {
    return agentError("只有项目负责人或管理员可以登记寻回结果", 403);
  }
  try {
    const resolutionId = createResolution(
      caseId,
      {
        found_at: body.found_at === undefined ? undefined : String(body.found_at),
        finder: body.finder === undefined ? undefined : String(body.finder),
        channel: body.channel === undefined ? undefined : String(body.channel),
        completeness: body.completeness === undefined ? undefined : String(body.completeness),
        format_info: body.format_info === undefined ? undefined : String(body.format_info),
        versions_note: body.versions_note === undefined ? undefined : String(body.versions_note),
        digitized: body.digitized === undefined ? undefined : Boolean(body.digitized),
        public_access: body.public_access === undefined ? undefined : String(body.public_access),
        notes: body.notes === undefined ? undefined : String(body.notes),
      },
      principal.user.id,
    );
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, id: resolutionId }, { status: 201 });
  } catch (error) {
    return agentError(toErrorMessage(error, "登记寻回结果失败"), 400);
  }
}
