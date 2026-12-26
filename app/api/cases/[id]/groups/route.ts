import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { createCaseGroup, getCaseById, listCaseGroups } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId || !getCaseById(caseId)) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  return NextResponse.json({ ok: true, groups: listCaseGroups(caseId) });
}

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const caseId = parseId(id);
  if (!caseId || !getCaseById(caseId)) {
    return NextResponse.json({ ok: false, error: "项目不存在" }, { status: 404 });
  }
  const guarded = await guardWrite(request, 16 * 1024);
  if ("error" in guarded) return guarded.error;
  const { user, body } = guarded;
  try {
    const groupId = createCaseGroup(
      caseId,
      {
        platform: String(body.platform ?? ""),
        name: String(body.name ?? ""),
        identifier: String(body.identifier ?? ""),
        link: String(body.link ?? ""),
        description: String(body.description ?? ""),
      },
      user.id,
    );
    return NextResponse.json({ ok: true, id: groupId }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "添加失败") },
      { status: 400 },
    );
  }
}
