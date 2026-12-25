"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { USER_ROLES, labelOf } from "@/lib/constants";
import { pingPresence } from "@/lib/presence-client";
import type { OnlineSummary } from "@/lib/types";

export default function OnlineBoard({ initial }: { initial: OnlineSummary }) {
  const [summary, setSummary] = useState<OnlineSummary>(initial);
  const [error, setError] = useState(false);

  useEffect(() => {
    let alive = true;
    async function tick() {
      const next = await pingPresence();
      if (!alive) return;
      if (next) {
        setSummary(next);
        setError(false);
      } else {
        setError(true);
      }
    }
    tick();
    const timer = window.setInterval(tick, 10000);
    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, []);

  return (
    <section className="block">
      <div className="block-head">
        <h2>当前在线 {summary.total} 人</h2>
        <span className="result-count">
          登录成员 {summary.members.length} · 访客 {summary.guests}
        </span>
      </div>
      <p className="section-note">
        在线状态根据最近 90 秒内有过页面活动的心跳统计，每 10 秒自动更新。访客不显示身份信息。
        {error ? "（网络波动，显示的是上次结果）" : ""}
      </p>

      <h3 className="online-subhead">登录成员</h3>
      {summary.members.length ? (
        <ul className="online-list">
          {summary.members.map((m) => (
            <li key={m.user_id} className="online-item">
              <span className="online-name">{m.display_name}</span>
              <span className="online-role">{labelOf(USER_ROLES, m.role)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">当前没有登录成员在线。</p>
      )}

      <h3 className="online-subhead">访客</h3>
      {summary.guests > 0 ? (
        <p className="online-guests">{summary.guests} 位未登录访客正在浏览</p>
      ) : (
        <p className="empty">当前没有访客在线。</p>
      )}

      <p className="section-note">
        想把自己显示在成员列表里？<Link href="/login">登录</Link>或<Link href="/register">注册</Link>后会自动统计。
      </p>
    </section>
  );
}
