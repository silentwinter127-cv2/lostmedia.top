import { NextResponse } from "next/server";
import { guardAdmin } from "@/lib/http";
import { resolveModeration } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const moderationId = Number(id);
  if (!Number.isInteger(moderationId)) {
    return NextResponse.json({ ok: false, error: "举报不存在" }, { status: 404 });
  }
  const guarded = await guardAdmin(request);
  if ("error" in guarded) return guarded.error;
  const body = (await request.json().catch(() => null)) as { status?: unknown; note?: unknown } | null;
  const status = body && typeof body.status === "string" ? body.status : "";
  if (status !== "resolved" && status !== "dismissed") {
    return NextResponse.json({ ok: false, error: "无效的处理结果" }, { status: 400 });
  }
  const note = body && typeof body.note === "string" ? body.note.slice(0, 500) : "";
  resolveModeration(moderationId, status, note);
  return NextResponse.json({ ok: true });
}
