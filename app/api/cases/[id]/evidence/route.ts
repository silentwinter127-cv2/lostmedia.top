import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { createEvidence } from "@/lib/repo";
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
  const guarded = await guardWrite(request);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;

  try {
    const evidenceId = createEvidence(
      caseId,
      {
        name: String(body.name ?? ""),
        evidence_type: String(body.evidence_type ?? ""),
        source_url: String(body.source_url ?? ""),
        archive_url: String(body.archive_url ?? ""),
        attachment_url: String(body.attachment_url ?? ""),
        captured_at: String(body.captured_at ?? ""),
        description: String(body.description ?? ""),
        evidence_status: String(body.evidence_status ?? ""),
        visibility: String(body.visibility ?? ""),
        branch_id: body.branch_id ? Number(body.branch_id) : null,
        report_id: body.report_id ? Number(body.report_id) : null,
      },
      user.id
    );
    return NextResponse.json({ ok: true, id: evidenceId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "上传证据失败") },
      { status: 400 }
    );
  }
}
