import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { rateLimit, readJsonBody, sameOrigin } from "@/lib/rateLimit";
import { createAppeal, listAppealsPage } from "@/lib/repo";
import { toErrorMessage } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 });
  }
  const result = listAppealsPage({ userId: user.id, page: 1, pageSize: 20 });
  return NextResponse.json({ ok: true, ...result });
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ ok: false, error: "请求来源不被允许" }, { status: 403 });
  }
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 });
  }
  const limit = rateLimit(`appeal:user:${user.id}`, 3, 60 * 60 * 1000);
  if (!limit.ok) {
    return NextResponse.json(
      { ok: false, error: "申诉提交过于频繁，请稍后再试" },
      { status: 429, headers: { "Retry-After": String(limit.retryAfterSec) } },
    );
  }
  const body = await readJsonBody(request, 8 * 1024);
  if (!body) {
    return NextResponse.json({ ok: false, error: "请求格式错误" }, { status: 400 });
  }
  try {
    const id = createAppeal(user.id, String(body.content ?? ""));
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { ok: false, error: toErrorMessage(error, "提交申诉失败") },
      { status: 400 },
    );
  }
}
