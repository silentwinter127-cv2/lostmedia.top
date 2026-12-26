import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { getCaseById, joinCase } from "@/lib/repo";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) return agentError("项目不存在", 404);
  const guarded = await guardAgent(request, { write: true, bodyLimit: 4 * 1024 });
  if ("error" in guarded) return guarded.error;
  const { principal } = guarded;
  if (!getCaseById(caseId)) return agentError("项目不存在", 404);
  joinCase(caseId, principal.user.id);
  return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, joined: true });
}
