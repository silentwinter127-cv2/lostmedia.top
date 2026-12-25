import { NextResponse } from "next/server";
import { guardAdmin } from "@/lib/http";
import { banUser, unbanUser } from "@/lib/repo";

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
  const body = (await request.json().catch(() => null)) as { days?: unknown; reason?: unknown } | null;
  const days = Number(body?.days ?? 0);
  const reason = typeof body?.reason === "string" ? body.reason : "";
  try {
    const until = banUser(userId, days, reason);
    return NextResponse.json({ ok: true, banned_until: until });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "封禁失败" },
      { status: 400 },
    );
  }
}

export async function DELETE(request: Request, context: Context) {
  const { id } = await context.params;
  const userId = Number(id);
  if (!Number.isInteger(userId)) {
    return NextResponse.json({ ok: false, error: "用户不存在" }, { status: 404 });
  }
  const guarded = await guardAdmin(request);
  if ("error" in guarded) return guarded.error;
  try {
    unbanUser(userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: error instanceof Error ? error.message : "解封失败" },
      { status: 400 },
    );
  }
}
