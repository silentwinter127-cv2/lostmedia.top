import { NextResponse } from "next/server";
import { guardAdmin } from "@/lib/http";
import { setReportStatus } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const reportId = Number(id);
  if (!Number.isInteger(reportId)) {
    return NextResponse.json({ ok: false, error: "报告不存在" }, { status: 404 });
  }
  const guarded = await guardAdmin(request);
  if ("error" in guarded) return guarded.error;
  const body = (await request.json().catch(() => null)) as { status?: unknown } | null;
  const status = body && typeof body.status === "string" ? body.status : "";
  if (status !== "published" && status !== "hidden") {
    return NextResponse.json({ ok: false, error: "无效的状态" }, { status: 400 });
  }
  try {
    setReportStatus(reportId, status);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "操作失败" },
      { status: 400 },
    );
  }
}
