"use client";

import Link from "next/link";
import { useState } from "react";

export default function ResetForm({ token }: { token: string }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setError("");
    if (password !== confirm) {
      setError("两次输入的密码不一致");
      return;
    }
    setLoading(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `操作失败（HTTP ${res.status}）`);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="notice notice-error">
        重置链接缺少令牌，请从邮件中打开完整链接。 <Link href="/forgot-password">重新发送</Link>
      </div>
    );
  }

  if (done) {
    return (
      <div className="notice">
        密码已重置，所有旧登录已失效。<Link href="/login">前往登录</Link>
      </div>
    );
  }

  return (
    <div className="auth-wrap">
      <form className="form-section" onSubmit={onSubmit}>
        {error ? <div className="notice notice-error">{error}</div> : null}
        <label className="field">
          <span className="field-label">
            新密码<span className="req">*</span>
          </span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
          <span className="field-hint">至少 8 个字符。</span>
        </label>
        <label className="field">
          <span className="field-label">
            确认新密码<span className="req">*</span>
          </span>
          <input
            className="input"
            type="password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
          />
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "提交中…" : "重置密码"}
          </button>
        </div>
      </form>
      <p className="auth-alt">
        <Link href="/login">返回登录</Link>
      </p>
    </div>
  );
}
