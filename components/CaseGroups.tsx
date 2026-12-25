"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { GROUP_PLATFORMS, formatDate, labelOf } from "@/lib/constants";

export type CaseGroupItem = {
  id: number;
  platform: string;
  name: string;
  identifier: string;
  link: string;
  description: string;
  creator_name: string;
  created_at: string;
};

type Props = {
  caseId: number;
  groups: CaseGroupItem[];
  deletableIds: number[];
  canAdd: boolean;
};

function emptyGroup() {
  return { platform: "qq", name: "", identifier: "", link: "", description: "" };
}

export default function CaseGroups({ caseId, groups, deletableIds, canAdd }: Props) {
  const router = useRouter();
  const [group, setGroup] = useState(emptyGroup);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deletingId, setDeletingId] = useState<number | null>(null);

  async function submitGroup(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/cases/${caseId}/groups`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(group),
      });
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `提交失败（HTTP ${res.status}）`);
      setGroup(emptyGroup());
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "登记调查群组失败");
    } finally {
      setBusy(false);
    }
  }

  async function removeGroup(groupId: number) {
    if (deletingId) return;
    setDeletingId(groupId);
    setError("");
    try {
      const res = await fetch(`/api/cases/${caseId}/groups/${groupId}`, { method: "DELETE" });
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) throw new Error(data.error || `删除失败（HTTP ${res.status}）`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除调查群组失败");
    } finally {
      setDeletingId(null);
    }
  }

  const platformHint = GROUP_PLATFORMS.find((p) => p.value === group.platform)?.description ?? "";

  return (
    <div id="groups">
      {groups.length ? (
        <ul className="group-list">
          {groups.map((g) => (
            <li key={g.id} className="group-item">
              <div className="group-head">
                <span className="badge">{labelOf(GROUP_PLATFORMS, g.platform)}</span>
                <span className="group-name">{g.name}</span>
                {g.identifier ? <code className="group-identifier">{g.identifier}</code> : null}
              </div>
              {g.description ? <p className="group-desc">{g.description}</p> : null}
              <div className="group-meta">
                <span>登记人：{g.creator_name || "—"}</span>
                <span>{formatDate(g.created_at)}</span>
                {g.link ? (
                  <a className="link-out" href={g.link} target="_blank" rel="noreferrer noopener">
                    加入群组 ↗
                  </a>
                ) : null}
                {deletableIds.includes(g.id) ? (
                  <button
                    type="button"
                    className="btn btn-small"
                    onClick={() => removeGroup(g.id)}
                    disabled={deletingId === g.id}
                  >
                    {deletingId === g.id ? "删除中…" : "删除"}
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">还没有登记调查群组。</p>
      )}

      {error ? <p className="notice-error">{error}</p> : null}

      {canAdd ? (
        <details className="panel">
          <summary>登记调查群组</summary>
          <div className="panel-body">
            <form onSubmit={submitGroup}>
              <div className="field-row">
                <label className="field">
                  <span className="field-label">平台</span>
                  <select
                    className="input"
                    value={group.platform}
                    onChange={(e) => setGroup({ ...group, platform: e.target.value })}
                  >
                    {GROUP_PLATFORMS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <span className="field-hint">{platformHint}</span>
                </label>
                <label className="field">
                  <span className="field-label">群组名称</span>
                  <input
                    className="input"
                    required
                    value={group.name}
                    onChange={(e) => setGroup({ ...group, name: e.target.value })}
                    placeholder="例如：广告の小曲调查群"
                  />
                </label>
              </div>
              <div className="field-row">
                <label className="field">
                  <span className="field-label">群组编号 / ID</span>
                  <input
                    className="input"
                    value={group.identifier}
                    onChange={(e) => setGroup({ ...group, identifier: e.target.value })}
                    placeholder="QQ 群号、Discord 服务器 ID、@Telegram 用户名等"
                  />
                  <span className="field-hint">编号与加入链接至少填写一项。</span>
                </label>
                <label className="field">
                  <span className="field-label">加入链接</span>
                  <input
                    className="input"
                    value={group.link}
                    onChange={(e) => setGroup({ ...group, link: e.target.value })}
                    placeholder="https://..."
                  />
                </label>
              </div>
              <label className="field">
                <span className="field-label">说明</span>
                <textarea
                  className="input"
                  rows={2}
                  value={group.description}
                  onChange={(e) => setGroup({ ...group, description: e.target.value })}
                  placeholder="群组用途、加入要求或活跃时间等（可选）"
                />
              </label>
              <div className="form-actions">
                <button className="btn btn-primary" type="submit" disabled={busy}>
                  {busy ? "提交中…" : "登记群组"}
                </button>
              </div>
            </form>
          </div>
        </details>
      ) : (
        <p className="section-note">登录后可以登记调查群组（不限于 QQ，Discord、Telegram、贴吧等均可）。</p>
      )}
    </div>
  );
}
