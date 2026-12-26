import { NextResponse } from "next/server";
import { guardAdminWrite } from "@/lib/http";
import { resolveAppeal } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const appealId = parseId(id);
  if (!appealId) {
    return NextResponse.json({ ok: false, error: "申诉不存在" }, { status: 404 });
  }
  const guarded = await guardAdminWrite(request, 8 * 1024);
  if ("error" in guarded) return guarded.error;
  const { body } = guarded;
  const status = typeof body.status === "string" ? body.status : "";
  const note = typeof body.note === "string" ? body.note.slice(0, 500) : "";
  try {
    resolveAppeal(appealId, status, note);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "处理申诉失败") },
      { status: 400 },
    );
  }
}
