"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export default function AppealForm() {
  const router = useRouter();
  const [content, setContent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/appeals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setError(data.error || `提交失败（HTTP ${res.status}）`);
        return;
      }
      setContent("");
      router.refresh();
    } catch {
      setError("提交失败，请检查网络后重试");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="form">
      <div className="field">
        <label className="field-label" htmlFor="appeal-content">
          申诉说明
        </label>
        <textarea
          id="appeal-content"
          className="input"
          rows={6}
          maxLength={1500}
          placeholder="请说明你认为封禁有误的原因，或你愿意对内容做出的修正（10 到 1500 字）"
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
        <p className="field-hint">已提交 {Array.from(content).length} 字。相同时间只能有一条待处理的申诉。</p>
      </div>
      {error ? <div className="notice notice-error">{error}</div> : null}
      <div className="form-actions">
        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? "提交中…" : "提交申诉"}
        </button>
      </div>
    </form>
  );
}
