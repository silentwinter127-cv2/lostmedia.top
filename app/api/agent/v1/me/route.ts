import { NextResponse } from "next/server";
import { AGENT_API_VERSION, guardAgent } from "@/lib/agentHttp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const guarded = await guardAgent(request, { write: false });
  if ("error" in guarded) return guarded.error;
  const { principal } = guarded;
  return NextResponse.json(
    {
      ok: true,
      api_version: AGENT_API_VERSION,
      token: { id: principal.tokenId, name: principal.tokenName },
      user: {
        id: principal.user.id,
        username: principal.user.username,
        display_name: principal.user.display_name,
        role: principal.user.role,
        created_at: principal.user.created_at,
      },
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
