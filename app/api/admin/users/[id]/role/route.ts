import { NextResponse } from "next/server";
import { guardAdmin } from "@/lib/http";
import { isValidUserRole, setUserRole } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const userId = Number(id);
  if (!Number.isInteger(userId)) {
    return NextResponse.json({ ok: false, error: "用户不存在" }, { status: 404 });
  }
  const guarded = await guardAdmin(request);
  if ("error" in guarded) return guarded.error;
  const body = (await request.json().catch(() => null)) as { role?: unknown } | null;
  const role = body && typeof body.role === "string" ? body.role : "";
  if (!isValidUserRole(role)) {
    return NextResponse.json({ ok: false, error: "无效的角色" }, { status: 400 });
  }
  try {
    setUserRole(userId, role);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "修改角色失败" },
      { status: 400 },
    );
  }
}
