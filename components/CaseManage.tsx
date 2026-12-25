"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BRANCH_STATUSES,
  MODERATION_REASONS,
  REPORT_CONCLUSIONS,
  formatDateTime,
  labelOf,
} from "@/lib/constants";
import type { ReportRevision } from "@/lib/types";

type BranchInfo = {
  id: number;
  name: string;
  goal: string;
  scope: string;
  method: string;
  expected_result: string;
  status: string;
  merged_into?: number | null;
};

type ReportInfo = {
  id: number;
  title: string;
  body: string;
  conclusion: string;
  version_no: number;
};

type EvidenceInfo = { id: number; name: string };

type Props = {
  caseId: number;
  isMember: boolean;
  subscribed: boolean;
  canManageCase: boolean;
  canManageBranchIds: number[];
  canEditReportIds: number[];
  canDeleteEvidenceIds: number[];
  hasResolution: boolean;
  branches: BranchInfo[];
  reports: ReportInfo[];
  evidences: EvidenceInfo[];
  revisions: Record<string, ReportRevision[]>;
};

async function sendJson(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (res.status === 401) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new Error("请先登录");
  }
  if (!res.ok || !data.ok) throw new Error(data.error || `操作失败（HTTP ${res.status}）`);
  return data;
}

function ModerationForm({
  targetType,
  targetId,
  targetLabel,
}: {
  targetType: string;
  targetId: number;
  targetLabel: string;
}) {
  const [reason, setReason] = useState("spam");
  const [detail, setDetail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await sendJson("/api/moderation", "POST", {
        target_type: targetType,
        target_id: targetId,
        reason,
        detail,
      });
      setMessage("举报已提交，管理员会进行审核。");
      setDetail("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "举报失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="panel">
      <summary>举报{targetLabel}</summary>
      <div className="panel-body">
        {error ? <div className="notice notice-error">{error}</div> : null}
        {message ? <div className="notice">{message}</div> : null}
        <form onSubmit={(e) => void submit(e)}>
          <label className="field">
            <span className="field-label">举报原因</span>
            <select className="input" value={reason} onChange={(e) => setReason(e.target.value)}>
              {MODERATION_REASONS.map((r) => (
                <option key={r.value} value={r.value}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field-label">补充说明</span>
            <textarea
              className="input"
              value={detail}
              onChange={(e) => setDetail(e.target.value)}
              maxLength={1000}
              placeholder="说明问题所在，便于管理员处理"
            />
          </label>
          <div className="form-actions">
            <button type="submit" className="btn" disabled={busy}>
              {busy ? "提交中…" : "提交举报"}
            </button>
          </div>
        </form>
      </div>
    </details>
  );
}

export default function CaseManage(props: Props) {
  const router = useRouter();
  const { caseId, branches, reports, evidences, canManageCase } = props;
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");

  // 订阅 / 加入项目
  async function toggleSubscribe() {
    if (busy) return;
    setBusy("subscribe");
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/subscribe`, "POST", {
        action: props.subscribed ? "unsubscribe" : "subscribe",
      });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy("");
    }
  }

  async function join() {
    if (busy) return;
    setBusy("join");
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/join`, "POST");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "加入失败");
    } finally {
      setBusy("");
    }
  }

  async function removeCase() {
    if (!window.confirm("确定要删除这个项目及其所有分支、报告、证据吗？此操作不可恢复。")) return;
    if (busy) return;
    setBusy("delete-case");
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}`, "DELETE");
      router.push("/cases");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
      setBusy("");
    }
  }

  return (
    <div>
      {error ? <div className="notice notice-error">{error}</div> : null}
      <div className="button-row">
        <button type="button" className="btn btn-small" onClick={() => void toggleSubscribe()} disabled={busy === "subscribe"}>
          {props.subscribed ? "取消订阅" : "订阅该项目"}
        </button>
        {!props.isMember ? (
          <button type="button" className="btn btn-small" onClick={() => void join()} disabled={busy === "join"}>
            加入项目
          </button>
        ) : (
          <span className="faint" style={{ fontSize: 12 }}>
            已是项目成员
          </span>
        )}
        {canManageCase ? (
          <>
            <Link href={`/cases/${caseId}/edit`} className="btn btn-small">
              编辑项目
            </Link>
            <button type="button" className="btn btn-small" onClick={() => void removeCase()} disabled={busy === "delete-case"}>
              删除项目
            </button>
          </>
        ) : null}
      </div>

      {canManageCase && !props.hasResolution ? (
        <ResolutionForm caseId={caseId} onDone={() => router.refresh()} />
      ) : null}

      {branches
        .filter((b) => props.canManageBranchIds.includes(b.id))
        .map((b) => (
          <BranchManage
            key={b.id}
            caseId={caseId}
            branch={b}
            branches={branches}
            onDone={() => router.refresh()}
          />
        ))}

      {reports
        .filter((r) => props.canEditReportIds.includes(r.id))
        .map((r) => (
          <ReportEdit
            key={r.id}
            caseId={caseId}
            report={r}
            revisions={props.revisions[String(r.id)] ?? []}
            onDone={() => router.refresh()}
          />
        ))}

      {evidences
        .filter((ev) => props.canDeleteEvidenceIds.includes(ev.id))
        .map((ev) => (
          <EvidenceDelete key={ev.id} caseId={caseId} evidence={ev} onDone={() => router.refresh()} />
        ))}

      <ModerationForm targetType="case" targetId={caseId} targetLabel="此项目" />

      {reports.map((r) => (
        <ModerationForm key={`mod-report-${r.id}`} targetType="report" targetId={r.id} targetLabel={`报告「${r.title}」`} />
      ))}
      {evidences.map((ev) => (
        <ModerationForm key={`mod-ev-${ev.id}`} targetType="evidence" targetId={ev.id} targetLabel={`证据「${ev.name}」`} />
      ))}
    </div>
  );
}

function ResolutionForm({ caseId, onDone }: { caseId: number; onDone: () => void }) {
  const [form, setForm] = useState({
    found_at: "",
    finder: "",
    channel: "",
    completeness: "",
    format_info: "",
    versions_note: "",
    digitized: false,
    public_access: "",
    notes: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/resolution`, "POST", form);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "登记失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="panel">
      <summary>登记寻回结果</summary>
      <div className="panel-body">
        {error ? <div className="notice notice-error">{error}</div> : null}
        <form onSubmit={(e) => void submit(e)}>
          <div className="field-row">
            <label className="field">
              <span className="field-label">寻回时间</span>
              <input className="input" value={form.found_at} onChange={(e) => setForm({ ...form, found_at: e.target.value })} placeholder="例如：2026-12" maxLength={40} />
            </label>
            <label className="field">
              <span className="field-label">发现者</span>
              <input className="input" value={form.finder} onChange={(e) => setForm({ ...form, finder: e.target.value })} maxLength={120} />
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span className="field-label">寻回渠道</span>
              <input className="input" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} maxLength={300} />
            </label>
            <label className="field">
              <span className="field-label">完整程度</span>
              <input className="input" value={form.completeness} onChange={(e) => setForm({ ...form, completeness: e.target.value })} maxLength={500} />
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span className="field-label">格式与载体</span>
              <input className="input" value={form.format_info} onChange={(e) => setForm({ ...form, format_info: e.target.value })} maxLength={500} />
            </label>
            <label className="field">
              <span className="field-label">公开访问</span>
              <input className="input" value={form.public_access} onChange={(e) => setForm({ ...form, public_access: e.target.value })} maxLength={500} />
            </label>
          </div>
          <label className="field">
            <span className="field-label">版本说明</span>
            <input className="input" value={form.versions_note} onChange={(e) => setForm({ ...form, versions_note: e.target.value })} maxLength={500} />
          </label>
          <label className="field">
            <span className="field-label">备注</span>
            <textarea className="input" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} maxLength={2000} />
          </label>
          <label className="check">
            <input type="checkbox" checked={form.digitized} onChange={(e) => setForm({ ...form, digitized: e.target.checked })} />
            <span>已完成数字化</span>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "提交中…" : "登记寻回结果"}
            </button>
          </div>
        </form>
      </div>
    </details>
  );
}

function BranchManage({
  caseId,
  branch,
  branches,
  onDone,
}: {
  caseId: number;
  branch: BranchInfo;
  branches: BranchInfo[];
  onDone: () => void;
}) {
  const [form, setForm] = useState({
    name: branch.name,
    goal: branch.goal,
    scope: branch.scope,
    method: branch.method,
    expected_result: branch.expected_result,
    status: branch.status === "merged" ? "done" : branch.status,
  });
  const [targetId, setTargetId] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const targets = branches.filter((b) => b.id !== branch.id && b.status !== "merged");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/branches/${branch.id}`, "PATCH", form);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "更新分支失败");
    } finally {
      setBusy(false);
    }
  }

  async function merge(e: React.FormEvent) {
    e.preventDefault();
    if (busy || !targetId) return;
    if (branch.status === "merged") {
      setError("该分支已经合并过");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/branches/${branch.id}/merge`, "POST", {
        targetBranchId: Number(targetId),
        note,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "合并分支失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="panel">
      <summary>管理分支「{branch.name}」</summary>
      <div className="panel-body">
        {error ? <div className="notice notice-error">{error}</div> : null}
        <form onSubmit={(e) => void save(e)}>
          <div className="field-row">
            <label className="field">
              <span className="field-label">分支名称</span>
              <input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={120} />
            </label>
            <label className="field">
              <span className="field-label">分支状态</span>
              <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {BRANCH_STATUSES.filter((s) => s.value !== "merged").map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span className="field-label">调查目标</span>
              <input className="input" value={form.goal} onChange={(e) => setForm({ ...form, goal: e.target.value })} maxLength={500} />
            </label>
            <label className="field">
              <span className="field-label">调查范围</span>
              <input className="input" value={form.scope} onChange={(e) => setForm({ ...form, scope: e.target.value })} maxLength={500} />
            </label>
          </div>
          <div className="field-row">
            <label className="field">
              <span className="field-label">调查方法</span>
              <input className="input" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} maxLength={500} />
            </label>
            <label className="field">
              <span className="field-label">预期结果</span>
              <input className="input" value={form.expected_result} onChange={(e) => setForm({ ...form, expected_result: e.target.value })} maxLength={500} />
            </label>
          </div>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "保存中…" : "保存分支"}
            </button>
          </div>
        </form>

        <div className="subpanel">
          <p className="field-hint">合并后，该分支下的报告与证据会转移到目标分支，原分支标记为「已合并」。</p>
          {branch.status === "merged" ? (
            <p className="faint">该分支已合并。</p>
          ) : targets.length ? (
            <form onSubmit={(e) => void merge(e)}>
              <div className="field-row">
                <label className="field">
                  <span className="field-label">目标分支</span>
                  <select className="input" value={targetId} onChange={(e) => setTargetId(e.target.value)}>
                    <option value="">请选择</option>
                    {targets.map((b) => (
                      <option key={b.id} value={String(b.id)}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  <span className="field-label">合并说明</span>
                  <input className="input" value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />
                </label>
              </div>
              <div className="form-actions">
                <button type="submit" className="btn" disabled={busy || !targetId}>
                  合并分支
                </button>
              </div>
            </form>
          ) : (
            <p className="faint">没有可合并到的目标分支。</p>
          )}
        </div>
      </div>
    </details>
  );
}

function ReportEdit({
  caseId,
  report,
  revisions,
  onDone,
}: {
  caseId: number;
  report: ReportInfo;
  revisions: ReportRevision[];
  onDone: () => void;
}) {
  const [form, setForm] = useState({
    title: report.title,
    body: report.body,
    conclusion: report.conclusion,
    reason: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/reports/${report.id}`, "PATCH", form);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "修订失败");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm("确定要删除这份报告吗？")) return;
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/reports/${report.id}`, "DELETE");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <details className="panel">
      <summary>修订报告「{report.title}」（当前第 {report.version_no} 版）</summary>
      <div className="panel-body">
        {error ? <div className="notice notice-error">{error}</div> : null}
        <form onSubmit={(e) => void save(e)}>
          <label className="field">
            <span className="field-label">报告标题</span>
            <input className="input" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={200} />
          </label>
          <div className="field-row">
            <label className="field">
              <span className="field-label">调查结论</span>
              <select className="input" value={form.conclusion} onChange={(e) => setForm({ ...form, conclusion: e.target.value })}>
                {REPORT_CONCLUSIONS.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">修订原因</span>
              <input className="input" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} maxLength={300} />
            </label>
          </div>
          <label className="field">
            <span className="field-label">报告正文（至少 50 字）</span>
            <textarea className="input" value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
            <span className="field-hint">{Array.from(form.body).length} 字</span>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? "保存中…" : "保存为新版本"}
            </button>
            <button type="button" className="btn" onClick={() => void remove()} disabled={busy}>
              删除报告
            </button>
          </div>
        </form>
        {revisions.length ? (
          <div className="subpanel">
            <p className="field-label">版本历史</p>
            <ul className="row-list">
              {revisions.map((rev) => (
                <li key={rev.id} className="row">
                  <span className="row-date">{formatDateTime(rev.created_at)}</span>
                  <div className="row-main">
                    <div className="row-title">
                      第 {rev.version_no} 版 · {labelOf(REPORT_CONCLUSIONS, rev.conclusion)}
                    </div>
                    <div className="row-meta">
                      {rev.editor_name ?? "系统"} · {rev.reason || "修订报告"}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </details>
  );
}

function EvidenceDelete({
  caseId,
  evidence,
  onDone,
}: {
  caseId: number;
  evidence: EvidenceInfo;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function remove() {
    if (!window.confirm("确定要删除这条证据吗？")) return;
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await sendJson(`/api/cases/${caseId}/evidence/${evidence.id}`, "DELETE");
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "删除失败");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="button-row">
      <span className="faint" style={{ fontSize: 12 }}>
        证据「{evidence.name}」
      </span>
      <button type="button" className="btn btn-small" onClick={() => void remove()} disabled={busy}>
        {busy ? "删除中…" : "删除证据"}
      </button>
      {error ? <span className="notice notice-error">{error}</span> : null}
    </div>
  );
}
