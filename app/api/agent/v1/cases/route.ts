import { NextResponse } from "next/server";
import { AGENT_API_VERSION, agentError, guardAgent } from "@/lib/agentHttp";
import { createCase, findSimilarCases, listCasesPaged } from "@/lib/repo";
import { toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guarded = await guardAgent(request, { write: false });
  if ("error" in guarded) return guarded.error;
  const { searchParams } = new URL(request.url);
  const page = searchParams.get("page") ?? undefined;
  const pageSize = searchParams.get("pageSize") ?? undefined;
  const result = listCasesPaged({
    q: searchParams.get("q") ?? undefined,
    type: searchParams.get("type") ?? undefined,
    loss: searchParams.get("loss") ?? undefined,
    status: searchParams.get("status") ?? undefined,
    page: page ? Number(page) : undefined,
    pageSize: pageSize ? Number(pageSize) : undefined,
  });
  return NextResponse.json({
    ok: true,
    api_version: AGENT_API_VERSION,
    cases: result.items,
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: result.totalPages,
  });
}

export async function POST(request: Request) {
  const guarded = await guardAgent(request, { write: true });
  if ("error" in guarded) return guarded.error;
  const { principal, body } = guarded;
  const input = {
    title: String(body.title ?? ""),
    original_title: String(body.original_title ?? ""),
    media_type: String(body.media_type ?? ""),
    release_info: String(body.release_info ?? ""),
    origin_region: String(body.origin_region ?? ""),
    description: String(body.description ?? ""),
    loss_status: String(body.loss_status ?? ""),
    existence_status: String(body.existence_status ?? ""),
    investigation_status: String(body.investigation_status ?? ""),
  };
  try {
    if (!body.force) {
      const similar = findSimilarCases(input);
      if (similar.length) {
        return NextResponse.json(
          {
            ok: false,
            api_version: AGENT_API_VERSION,
            error: "发现可能重复的项目，请确认后带 force:true 重新提交",
            similar,
          },
          { status: 409 },
        );
      }
    }
    const id = createCase(input, principal.user.id);
    return NextResponse.json({ ok: true, api_version: AGENT_API_VERSION, id }, { status: 201 });
  } catch (error) {
    return agentError(toErrorMessage(error, "创建失败"), 400);
  }
}
