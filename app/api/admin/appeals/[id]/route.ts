import { NextResponse } from "next/server";
import { guardAdmin } from "@/lib/http";
import { resolveAppeal } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const appealId = Number(id);
  if (!Number.isInteger(appealId)) {
    return NextResponse.json({ ok: false, error: "申诉不存在" }, { status: 404 });
  }
  const guarded = await guardAdmin(request);
  if ("error" in guarded) return guarded.error;
  const body = (await request.json().catch(() => null)) as { status?: unknown; note?: unknown } | null;
  const status = typeof body?.status === "string" ? body.status : "";
  const note = typeof body?.note === "string" ? body.note : "";
  try {
    resolveAppeal(appealId, status, note);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "处理申诉失败" },
      { status: 400 },
    );
  }
}
