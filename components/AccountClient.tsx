"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { AgentTokenInfo } from "@/lib/agentAuth";

type Props = {
  email: string;
  emailVerified: boolean;
  mailConfigured: boolean;
  tokens: AgentTokenInfo[];
};

async function post(url: string, body: unknown): Promise<{ ok?: boolean; error?: string; note?: string; token?: string }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; note?: string; token?: string };
  if (!res.ok || !data.ok) throw new Error(data.error || `操作失败（HTTP ${res.status}）`);
  return data;
}

export default function AccountClient({ email, emailVerified, mailConfigured, tokens }: Props) {
  const router = useRouter();
  const [emailValue, setEmailValue] = useState(email);
  const [emailMsg, setEmailMsg] = useState("");
  const [emailErr, setEmailErr] = useState("");
  const [emailBusy, setEmailBusy] = useState(false);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [pwBusy, setPwBusy] = useState(false);

  const [tokenName, setTokenName] = useState("");
  const [tokenMsg, setTokenMsg] = useState("");
  const [tokenErr, setTokenErr] = useState("");
  const [tokenBusy, setTokenBusy] = useState(false);
  const [createdToken, setCreatedToken] = useState("");

  async function saveEmail(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emailBusy) return;
    setEmailBusy(true);
    setEmailErr("");
    setEmailMsg("");
    try {
      const data = await post("/api/account/email", { email: emailValue });
      setEmailMsg(data.note || (emailValue.trim() ? "邮箱已保存，请查收验证邮件。" : "已清除邮箱。"));
      router.refresh();
    } catch (err) {
      setEmailErr(err instanceof Error ? err.message : "操作失败");
    } finally {
      setEmailBusy(false);
    }
  }

  async function resend(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (emailBusy) return;
    setEmailBusy(true);
    setEmailErr("");
    setEmailMsg("");
    try {
      await post("/api/account/verify/send", {});
      setEmailMsg("验证邮件已发送，请查收。");
    } catch (err) {
      setEmailErr(err instanceof Error ? err.message : "操作失败");
    } finally {
      setEmailBusy(false);
    }
  }

  async function changePassword(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pwBusy) return;
    setPwBusy(true);
    setPwErr("");
    setPwMsg("");
    try {
      await post("/api/account/password", { current_password: currentPw, new_password: newPw });
      setPwMsg("密码已修改，其他设备上的登录已失效。");
      setCurrentPw("");
      setNewPw("");
    } catch (err) {
      setPwErr(err instanceof Error ? err.message : "操作失败");
    } finally {
      setPwBusy(false);
    }
  }

  async function createToken(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (tokenBusy) return;
    setTokenBusy(true);
    setTokenErr("");
    setTokenMsg("");
    setCreatedToken("");
    try {
      const data = await post("/api/account/agent-tokens", { name: tokenName });
      setCreatedToken(data.token ?? "");
      setTokenName("");
      setTokenMsg("令牌已创建。请立即复制保存，之后页面不会再显示完整令牌。");
      router.refresh();
    } catch (err) {
      setTokenErr(err instanceof Error ? err.message : "操作失败");
    } finally {
      setTokenBusy(false);
    }
  }

  async function revokeToken(id: number) {
    if (tokenBusy) return;
    setTokenBusy(true);
    setTokenErr("");
    setTokenMsg("");
    try {
      const res = await fetch(`/api/account/agent-tokens/${id}`, { method: "DELETE" });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `操作失败（HTTP ${res.status}）`);
      setTokenMsg("令牌已吊销。");
      router.refresh();
    } catch (err) {
      setTokenErr(err instanceof Error ? err.message : "操作失败");
    } finally {
      setTokenBusy(false);
    }
  }

  return (
    <div>
      <section className="section">
        <div className="section-head">
          <h2>邮箱</h2>
        </div>
        <p className="muted">
          当前邮箱：{email || "未填写"}
          {email ? (emailVerified ? "（已验证）" : "（未验证）") : ""}
        </p>
        {!mailConfigured ? (
          <div className="notice">站点邮件服务尚未配置，暂时无法发送验证或找回密码邮件。</div>
        ) : null}
        <form className="form-section" onSubmit={saveEmail}>
          {emailErr ? <div className="notice notice-error">{emailErr}</div> : null}
          {emailMsg ? <div className="notice">{emailMsg}</div> : null}
          <label className="field">
            <span className="field-label">邮箱地址</span>
            <input
              className="input"
              type="email"
              value={emailValue}
              onChange={(e) => setEmailValue(e.target.value)}
              placeholder="name@example.com"
              maxLength={254}
            />
            <span className="field-hint">保存后若更换了邮箱，需要重新验证。留空保存可清除邮箱。</span>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={emailBusy}>
              {emailBusy ? "保存中…" : "保存邮箱"}
            </button>
          </div>
        </form>
        {email && !emailVerified ? (
          <form className="form-section" onSubmit={resend}>
            <div className="form-actions">
              <button type="submit" className="btn btn-small" disabled={emailBusy}>
                重新发送验证邮件
              </button>
            </div>
          </form>
        ) : null}
      </section>

      <section className="section">
        <div className="section-head">
          <h2>修改密码</h2>
        </div>
        <form className="form-section" onSubmit={changePassword}>
          {pwErr ? <div className="notice notice-error">{pwErr}</div> : null}
          {pwMsg ? <div className="notice">{pwMsg}</div> : null}
          <label className="field">
            <span className="field-label">
              当前密码<span className="req">*</span>
            </span>
            <input
              className="input"
              type="password"
              value={currentPw}
              onChange={(e) => setCurrentPw(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <label className="field">
            <span className="field-label">
              新密码<span className="req">*</span>
            </span>
            <input
              className="input"
              type="password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
            />
            <span className="field-hint">至少 8 个字符。修改后其他设备上的登录与 Agent 令牌会失效。</span>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={pwBusy}>
              {pwBusy ? "提交中…" : "修改密码"}
            </button>
          </div>
        </form>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Agent 访问令牌</h2>
        </div>
        <p className="muted">
          用于让 AI Agent 代表你在 {""}
          <Link href="/agent">公开 Agent 提交接口</Link>{" "}
          提交项目、分支、报告、证据；规范见 <Link href="/api/agent/v1/spec">/api/agent/v1/spec</Link>，调查方法 skill 见{" "}
          <Link href="/skill.md">/skill.md</Link>。令牌一年有效，可随时吊销。
        </p>
        <form className="form-section" onSubmit={createToken}>
          {tokenErr ? <div className="notice notice-error">{tokenErr}</div> : null}
          {tokenMsg ? <div className="notice">{tokenMsg}</div> : null}
          {createdToken ? (
            <div className="notice">
              <p>新令牌（只显示一次）：</p>
              <code className="token-value">{createdToken}</code>
            </div>
          ) : null}
          <label className="field">
            <span className="field-label">令牌名称</span>
            <input
              className="input"
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder="例如：my-research-agent"
              maxLength={60}
            />
            <span className="field-hint">用来区分不同 AI 或自动化脚本，可留空。</span>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={tokenBusy}>
              {tokenBusy ? "创建中…" : "创建令牌"}
            </button>
          </div>
        </form>
        {tokens.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>名称</th>
                <th>创建时间</th>
                <th>最近使用</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {tokens.map((t) => (
                <tr key={t.id}>
                  <td>{t.name || "agent"}</td>
                  <td>{t.created_at.slice(0, 16).replace("T", " ")}</td>
                  <td>{t.last_used_at ? t.last_used_at.slice(0, 16).replace("T", " ") : "未使用"}</td>
                  <td>
                    {t.revoked_at
                      ? "已吊销"
                      : t.expires_at <= new Date().toISOString()
                        ? "已过期"
                        : `有效（至 ${t.expires_at.slice(0, 10)}）`}
                  </td>
                  <td>
                    {t.revoked_at ? (
                      "—"
                    ) : (
                      <button
                        type="button"
                        className="btn btn-small"
                        onClick={() => revokeToken(t.id)}
                        disabled={tokenBusy}
                      >
                        吊销
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="muted">还没有创建令牌。</p>
        )}
      </section>
    </div>
  );
}
