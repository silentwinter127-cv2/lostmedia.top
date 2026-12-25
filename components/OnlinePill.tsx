"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { pingPresence } from "@/lib/presence-client";
import type { OnlineSummary } from "@/lib/types";

export default function OnlinePill() {
  const [summary, setSummary] = useState<OnlineSummary | null>(null);

  useEffect(() => {
    let alive = true;
    async function tick() {
      const next = await pingPresence();
      if (alive && next) setSummary(next);
    }
    tick();
    const timer = window.setInterval(tick, 25000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <Link href="/online" className="online-pill" title="查看当前在线成员">
      <span className="online-dot" aria-hidden="true" />
      <span>在线 {summary ? summary.total : "…"} 人</span>
    </Link>
  );
}
