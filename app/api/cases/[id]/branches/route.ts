import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { createBranch } from "@/lib/repo";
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
    const branchId = createBranch(
      caseId,
      {
        name: String(body.name ?? ""),
        goal: String(body.goal ?? ""),
        scope: String(body.scope ?? ""),
        method: String(body.method ?? ""),
        expected_result: String(body.expected_result ?? ""),
        status: String(body.status ?? "planned"),
      },
      user.id
    );
    return NextResponse.json({ ok: true, id: branchId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "创建分支失败") },
      { status: 400 }
    );
  }
}
