"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

type State = "loading" | "ok" | "error";

export default function VerifyEmailClient({ token }: { token: string }) {
  const [state, setState] = useState<State>("loading");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    if (!token) {
      setState("error");
      setMessage("缺少验证令牌，请从邮件中打开完整链接。");
      return;
    }
    fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`, { cache: "no-store" })
      .then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        if (!res.ok || !data.ok) throw new Error(data.error || `验证失败（HTTP ${res.status}）`);
        setState("ok");
        setMessage("邮箱验证成功，可以关闭此页面。");
      })
      .catch((err: unknown) => {
        setState("error");
        setMessage(err instanceof Error ? err.message : "验证失败");
      });
  }, [token]);

  if (state === "loading") return <div className="notice">正在验证邮箱…</div>;
  if (state === "ok") {
    return (
      <div className="notice">
        {message} <Link href="/account">前往账号页</Link>
      </div>
    );
  }
  return (
    <div className="notice notice-error">
      {message} <Link href="/account">返回账号页</Link>
    </div>
  );
}
