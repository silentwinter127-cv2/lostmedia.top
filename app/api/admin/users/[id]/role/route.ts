import { NextResponse } from "next/server";
import { guardAdminWrite } from "@/lib/http";
import { isValidUserRole, setUserRole } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const userId = parseId(id);
  if (!userId) {
    return NextResponse.json({ ok: false, error: "用户不存在" }, { status: 404 });
  }
  const guarded = await guardAdminWrite(request, 4 * 1024);
  if ("error" in guarded) return guarded.error;
  const { body } = guarded;
  const role = typeof body.role === "string" ? body.role : "";
  if (!isValidUserRole(role)) {
    return NextResponse.json({ ok: false, error: "无效的角色" }, { status: 400 });
  }
  try {
    setUserRole(userId, role);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "修改角色失败") },
      { status: 400 },
    );
  }
}
