"use client";

import type { OnlineSummary } from "./types";

let fallbackId = "";

export function getVisitorId(): string {
  try {
    const existing = window.localStorage.getItem("lm_visitor");
    if (existing && /^[A-Za-z0-9_-]{8,64}$/.test(existing)) return existing;
    const created = crypto.randomUUID().replace(/-/g, "");
    window.localStorage.setItem("lm_visitor", created);
    return created;
  } catch {
    if (!fallbackId) {
      fallbackId = crypto.randomUUID().replace(/-/g, "");
    }
    return fallbackId;
  }
}

/** 向服务端发送心跳并取回在线概况；失败时返回 null，不影响页面。 */
export async function pingPresence(): Promise<OnlineSummary | null> {
  try {
    const res = await fetch("/api/presence", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ visitor_id: getVisitorId() }),
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    if (!data?.ok) return null;
    return {
      total: Number(data.total ?? 0),
      members: Array.isArray(data.members) ? data.members : [],
      guests: Number(data.guests ?? 0),
      updated_at: String(data.updated_at ?? ""),
    };
  } catch {
    return null;
  }
}
