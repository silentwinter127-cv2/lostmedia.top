import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { createReport } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request, 128 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;

  try {
    const reportId = createReport(
      caseId,
      {
        title: String(body.title ?? ""),
        body: String(body.body ?? ""),
        conclusion: String(body.conclusion ?? ""),
        branch_id: body.branch_id ? Number(body.branch_id) : null,
        evidence_ids: Array.isArray(body.evidence_ids)
          ? body.evidence_ids.map((v) => Number(v)).filter((n) => Number.isInteger(n))
          : [],
      },
      user.id
    );
    return NextResponse.json({ ok: true, id: reportId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "发布报告失败") },
      { status: 400 }
    );
  }
}
