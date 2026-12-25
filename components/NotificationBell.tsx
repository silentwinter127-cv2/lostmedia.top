"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type UnreadResponse = {
  ok?: boolean;
  unread?: number;
  latestId?: number;
  items?: Array<{ id: number; type: string; text: string; url: string; created_at: string }>;
};

const SEEN_KEY = "lm_notify_seen_id";

export default function NotificationBell() {
  const [unread, setUnread] = useState(0);

  const poll = useCallback(async () => {
    try {
      const res = await fetch("/api/notifications/unread", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as UnreadResponse;
      if (!data.ok) return;
      setUnread(Number(data.unread ?? 0));
      const latestId = Number(data.latestId ?? 0);
      if (!latestId) return;
      let lastSeen = 0;
      try {
        lastSeen = Number(window.localStorage.getItem(SEEN_KEY) ?? "0");
      } catch {
        lastSeen = 0;
      }
      if (lastSeen === 0 || latestId <= lastSeen) {
        if (lastSeen === 0) {
          try {
            window.localStorage.setItem(SEEN_KEY, String(latestId));
          } catch {
            // ignore
          }
        }
        return;
      }
      const fresh = (data.items ?? []).filter((item) => item.id > lastSeen && item.text).slice(0, 3);
      if (
        typeof window !== "undefined" &&
        "Notification" in window &&
        window.Notification.permission === "granted"
      ) {
        for (const item of fresh) {
          try {
            const n = new window.Notification("lostmedia.top", {
              body: item.text,
              tag: `lm-${item.id}`,
            });
            n.onclick = () => {
              n.close();
              if (item.url) window.location.href = item.url;
            };
          } catch {
            // ignore
          }
        }
      }
      try {
        window.localStorage.setItem(SEEN_KEY, String(latestId));
      } catch {
        // ignore
      }
    } catch {
      // 网络波动时静默重试
    }
  }, []);

  useEffect(() => {
    void poll();
    const timer = window.setInterval(() => void poll(), 30_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [poll]);

  return (
    <Link href="/notifications" className="nav-link">
      通知{unread > 0 ? ` (${unread})` : ""}
    </Link>
  );
}
