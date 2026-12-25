"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  mode: "login" | "register";
  next: string;
};

export default function AuthForm({ mode, next }: Props) {
  const router = useRouter();
  const isRegister = mode === "register";
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError("");
    try {
      const body = isRegister
        ? { username, display_name: displayName, email, password }
        : { username, password };
      const res = await fetch(`/api/auth/${isRegister ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `操作失败（HTTP ${res.status}）`);
      }
      router.push(next);
      router.refresh();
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
        <label className="field">
          <span className="field-label">
            用户名<span className="req">*</span>
          </span>
          <input
            className="input"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            maxLength={24}
            required
          />
          {isRegister ? (
            <span className="field-hint">3–24 位字母、数字或下划线。</span>
          ) : null}
        </label>
        {isRegister ? (
          <label className="field">
            <span className="field-label">
              显示名称<span className="req">*</span>
            </span>
            <input
              className="input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={32}
              required
            />
          </label>
        ) : null}
        {isRegister ? (
          <label className="field">
            <span className="field-label">邮箱</span>
            <input
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              maxLength={254}
              placeholder="用于找回密码与验证邮箱，可稍后填写"
            />
            <span className="field-hint">可选。填写后可以在账号页验证邮箱并用于找回密码。</span>
          </label>
        ) : null}
        <label className="field">
          <span className="field-label">
            密码<span className="req">*</span>
          </span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={isRegister ? "new-password" : "current-password"}
            minLength={isRegister ? 8 : undefined}
            maxLength={128}
            required
          />
          {isRegister ? <span className="field-hint">至少 8 个字符。</span> : null}
        </label>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={loading}>
            {loading ? "提交中…" : isRegister ? "注册" : "登录"}
          </button>
        </div>
      </form>
      <p className="auth-alt">
        {isRegister ? (
          <>
            已有账号？<Link href={`/login?next=${encodeURIComponent(next)}`}>去登录</Link>
          </>
        ) : (
          <>
            还没有账号？<Link href={`/register?next=${encodeURIComponent(next)}`}>注册</Link>
            {" · "}
            <Link href="/forgot-password">忘记密码？</Link>
          </>
        )}
      </p>
    </div>
  );
}
