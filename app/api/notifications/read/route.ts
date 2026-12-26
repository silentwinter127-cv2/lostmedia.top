import { NextResponse } from "next/server";
import { guardWrite } from "@/lib/http";
import { markNotificationsRead } from "@/lib/repo";
import { parseId } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const guarded = await guardWrite(request);
  if (guarded.error) return guarded.error;
  const { user, body } = guarded;
  const id = parseId(body.id) ?? undefined;
  markNotificationsRead(user.id, id);
  return NextResponse.json({ ok: true });
}
