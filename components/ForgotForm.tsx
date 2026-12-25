"use client";

import Link from "next/link";
import { useState } from "react";

export default function ForgotForm() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.ok) throw new Error(data.error || `操作失败（HTTP ${res.status}）`);
      setMessage(data.message || "如果该邮箱已注册，我们已发送重置邮件");
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="auth-wrap">
      <form className="form-section" onSubmit={onSubmit}>
        {error ? <div className="notice notice-error">{error}</div> : null}
        {message ? <div className="notice">{message}</div> : null}
        <label className="field">
          <span className="field-label">
            注册邮箱<span className="req">*</span>
          </span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            maxLength={254}
            required
          />
          <span className="field-hint">重置链接 1 小时内有效。</span>
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "发送中…" : "发送重置邮件"}
          </button>
        </div>
      </form>
      <p className="auth-alt">
        <Link href="/login">返回登录</Link>
      </p>
    </div>
  );
}
