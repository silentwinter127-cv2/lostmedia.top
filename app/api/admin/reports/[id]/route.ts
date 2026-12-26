import { NextResponse } from "next/server";
import { guardAdminWrite } from "@/lib/http";
import { setReportStatus } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const reportId = parseId(id);
  if (!reportId) {
    return NextResponse.json({ ok: false, error: "报告不存在" }, { status: 404 });
  }
  const guarded = await guardAdminWrite(request, 4 * 1024);
  if ("error" in guarded) return guarded.error;
  const { body } = guarded;
  const status = typeof body.status === "string" ? body.status : "";
  if (status !== "published" && status !== "hidden") {
    return NextResponse.json({ ok: false, error: "无效的状态" }, { status: 400 });
  }
  try {
    setReportStatus(reportId, status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "操作失败") },
      { status: 400 },
    );
  }
}
