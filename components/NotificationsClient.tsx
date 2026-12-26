"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatDateTime } from "@/lib/constants";
import { safeLinkUrl } from "@/lib/validation";
import type { NotificationItem } from "@/lib/types";

function parsePayload(payload: string): { text?: string; url?: string } {
  try {
    const data = JSON.parse(payload) as { text?: unknown; url?: unknown };
    return {
      text: typeof data.text === "string" ? data.text : undefined,
      url: typeof data.url === "string" ? data.url : undefined,
    };
  } catch {
    return {};
  }
}

export default function NotificationsClient({ items }: { items: NotificationItem[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState<number | "all" | null>(null);
  const [error, setError] = useState("");

  async function markRead(id?: number) {
    if (busy) return;
    setBusy(id ?? "all");
    setError("");
    try {
      const res = await fetch("/api/notifications/read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(id ? { id } : {}),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.status === 401) {
        router.push("/login?next=%2Fnotifications");
        return;
      }
      if (!res.ok || !data.ok) throw new Error(data.error || "操作失败");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy(null);
    }
  }

  if (!items.length) {
    return <p className="empty">还没有通知。订阅项目后，项目有新的报告、证据或寻回结果时会在这里提醒你。</p>;
  }

  return (
    <div>
      {error ? <div className="notice notice-error">{error}</div> : null}
      <div className="button-row">
        <button type="button" className="btn btn-small" onClick={() => void markRead()} disabled={busy !== null}>
          {busy === "all" ? "处理中…" : "全部标为已读"}
        </button>
      </div>
      <ul className="row-list">
        {items.map((n) => {
          const payload = parsePayload(n.payload);
          const targetUrl = (() => {
            const candidate = safeLinkUrl(payload.url);
            return candidate && candidate.startsWith("/") ? candidate : null;
          })();
          const unread = !n.read_at;
          return (
            <li key={n.id} className="row">
              <span className="row-date">{formatDateTime(n.created_at)}</span>
              <div className="row-main">
                <div className="row-title">
                  {payload.text || "项目有新动态"}{" "}
                  {unread ? <span className="badge badge-solid">未读</span> : null}
                </div>
                <div className="row-meta">
                  {targetUrl ? <Link href={targetUrl}>{targetUrl}</Link> : null}
                  {unread ? (
                    <>
                      {" "}
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => void markRead(n.id)}
                        disabled={busy !== null}
                      >
                        标为已读
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
