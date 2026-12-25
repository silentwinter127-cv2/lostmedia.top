import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { latestNotificationId, listUnreadNotifications, unreadNotificationCount } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "请先登录" }, { status: 401 });
  }
  const items = listUnreadNotifications(user.id, 5).map((item) => {
    let text = "";
    let url = "";
    try {
      const payload = JSON.parse(item.payload) as { text?: string; url?: string };
      text = String(payload.text ?? "");
      url = String(payload.url ?? "");
    } catch {
      text = "";
    }
    return { id: item.id, type: item.type, text, url, created_at: item.created_at };
  });
  return NextResponse.json({
    ok: true,
    unread: unreadNotificationCount(user.id),
    latestId: latestNotificationId(user.id),
    items,
  });
}
