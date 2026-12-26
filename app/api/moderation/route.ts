import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { guardWrite } from "@/lib/http";
import { clientIp, rateLimit } from "@/lib/rateLimit";
import { createModerationReport, listModeration } from "@/lib/repo";
import { parseId, toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 });
  if (user.role !== "admin") {
    return NextResponse.json({ ok: false, error: "需要平台管理员权限" }, { status: 403 });
  }
  return NextResponse.json({ ok: true, items: listModeration() });
}

export async function POST(request: Request) {
  const guarded = await guardWrite(request, 16 * 1024);
  if (guarded.error) return guarded.error;
  const { user, body } = guarded;
  const ipLimit = rateLimit(`moderation:ip:${clientIp(request)}`, 20, 10 * 60_000);
  const limit = rateLimit(`moderation:user:${user.id}`, 10, 10 * 60_000);
  if (!limit.ok || !ipLimit.ok) {
    return NextResponse.json(
      { ok: false, error: "举报过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(Math.max(limit.retryAfterSec, ipLimit.retryAfterSec)) } },
    );
  }
  const targetId = parseId(body.target_id);
  if (!targetId) {
    return NextResponse.json({ ok: false, error: "无效的举报对象" }, { status: 400 });
  }
  try {
    const id = createModerationReport(
      {
        target_type: String(body.target_type ?? ""),
        target_id: targetId,
        reason: String(body.reason ?? ""),
        detail: String(body.detail ?? ""),
      },
      user.id,
    );
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "举报失败") },
      { status: 400 },
    );
  }
}
