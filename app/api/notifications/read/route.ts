import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { markNotificationsRead } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guarded = await guardWrite(request);
  if (guarded.error) return guarded.error;
  const { user, body } = guarded;
  const raw = Number(body.id);
  const id = Number.isInteger(raw) && raw > 0 ? raw : undefined;
  markNotificationsRead(user.id, id);
  return NextResponse.json({ ok: true });
}
