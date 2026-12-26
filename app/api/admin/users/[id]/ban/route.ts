import { NextResponse } from "next/server";
import { guardAdminWrite } from "@/lib/http";
import { banUser, unbanUser } from "@/lib/repo";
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
  const guarded = await guardAdminWrite(request, 8 * 1024);
  if ("error" in guarded) return guarded.error;
  const { body } = guarded;
  const days = Number(body.days ?? 0);
  const reason = typeof body.reason === "string" ? body.reason : "";
  try {
    const until = banUser(userId, days, reason);
    return NextResponse.json({ ok: true, banned_until: until });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "封禁失败") },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  const userId = parseId(id);
  if (!userId) {
    return NextResponse.json({ ok: false, error: "用户不存在" }, { status: 404 });
  }
  const guarded = await guardAdminWrite(request, 4 * 1024);
  if ("error" in guarded) return guarded.error;
  try {
    unbanUser(userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "解封失败") },
      { status: 400 },
    );
  }
}
