import { NextResponse } from "next/server";
import { guardAdminWrite } from "@/lib/http";
import { resolveModeration } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const moderationId = parseId(id);
  if (!moderationId) {
    return NextResponse.json({ ok: false, error: "举报不存在" }, { status: 404 });
  }
  const guarded = await guardAdminWrite(request, 8 * 1024);
  if ("error" in guarded) return guarded.error;
  const { body } = guarded;
  const status = typeof body.status === "string" ? body.status : "";
  if (status !== "resolved" && status !== "dismissed") {
    return NextResponse.json({ ok: false, error: "无效的处理结果" }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.slice(0, 500) : "";
  try {
    resolveModeration(moderationId, status, note);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "处理举报失败") },
      { status: 400 },
    );
  }
}
