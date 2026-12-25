"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BRANCH_STATUSES,
  EVIDENCE_STATUSES,
  EVIDENCE_TYPES,
  EVIDENCE_VISIBILITIES,
  REPORT_CONCLUSIONS,
} from "@/lib/constants";

type Option = { id: number; name: string };

type Props = {
  caseId: number;
  branches: Option[];
  evidences: Option[];
};

async function postJson(url: string, body: unknown): Promise<{ id: number }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; id?: number; error?: string };
  if (res.status === 401) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
    throw new Error("请先登录");
  }
  if (!res.ok || !data.ok) throw new Error(data.error || `提交失败（HTTP ${res.status}）`);
  return { id: Number(data.id) };
}

function emptyBranch() {
  return { name: "", goal: "", scope: "", method: "", expected_result: "", status: "planned" };
}

function emptyReport() {
  return { title: "", body: "", conclusion: "lead", branch_id: "", evidence_ids: [] as number[] };
}

function emptyEvidence() {
  return {
    name: "",
    evidence_type: "primary",
    source_url: "",
    archive_url: "",
    attachment_url: "",
    captured_at: "",
    description: "",
    evidence_status: "unverified",
    visibility: "public",
    branch_id: "",
    report_id: "",
  };
}

export default function CaseActions({ caseId, branches, evidences }: Props) {
  const router = useRouter();

  // 调查分支
  const [branch, setBranch] = useState(emptyBranch);
  const [branchBusy, setBranchBusy] = useState(false);
  const [branchError, setBranchError] = useState("");

  async function submitBranch(e: React.FormEvent) {
    e.preventDefault();
    if (branchBusy) return;
    setBranchBusy(true);
    setBranchError("");
    try {
      await postJson(`/api/cases/${caseId}/branches`, branch);
      setBranch(emptyBranch());
      router.refresh();
    } catch (err) {
      setBranchError(err instanceof Error ? err.message : "创建分支失败");
    } finally {
      setBranchBusy(false);
    }
  }

  // 调查报告
  const [report, setReport] = useState(emptyReport);
  const [reportBusy, setReportBusy] = useState(false);
  const [reportError, setReportError] = useState("");
  const bodyLen = Array.from(report.body).length;

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (reportBusy) return;
    setReportBusy(true);
    setReportError("");
    try {
      await postJson(`/api/cases/${caseId}/reports`, report);
      setReport(emptyReport());
      router.refresh();
    } catch (err) {
      setReportError(err instanceof Error ? err.message : "发布报告失败");
    } finally {
      setReportBusy(false);
    }
  }

  // 证据
  const [evidence, setEvidence] = useState(emptyEvidence);
  const [evidenceBusy, setEvidenceBusy] = useState(false);
  const [evidenceError, setEvidenceError] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadName, setUploadName] = useState("");

  async function uploadFile(file: File) {
    if (uploadBusy) return;
    setUploadBusy(true);
    setEvidenceError("");
    setUploadName("");
    try {
      const data = new FormData();
      data.append("file", file);
      const res = await fetch("/api/uploads", { method: "POST", body: data });
      const body = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; name?: string; error?: string };
      if (res.status === 401) {
        window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
        throw new Error("请先登录");
      }
      if (!res.ok || !body.ok || !body.url) throw new Error(body.error || `上传失败（HTTP ${res.status}）`);
      setEvidence((prev) => ({ ...prev, attachment_url: body.url as string }));
      setUploadName(body.name || file.name);
    } catch (err) {
      setEvidenceError(err instanceof Error ? err.message : "上传失败");
    } finally {
      setUploadBusy(false);
    }
  }

  async function submitEvidence(e: React.FormEvent) {
    e.preventDefault();
    if (evidenceBusy) return;
    setEvidenceBusy(true);
    setEvidenceError("");
    try {
      await postJson(`/api/cases/${caseId}/evidence`, evidence);
      setEvidence(emptyEvidence());
      setUploadName("");
      router.refresh();
    } catch (err) {
      setEvidenceError(err instanceof Error ? err.message : "上传证据失败");
    } finally {
      setEvidenceBusy(false);
    }
  }

  return (
    <div>
      <details className="panel">
        <summary>新建调查分支</summary>
        <div className="panel-body">
          {branchError ? <div className="notice notice-error">{branchError}</div> : null}
          <form onSubmit={(e) => void submitBranch(e)}>
            <label className="field">
              <span className="field-label">
                分支名称<span className="req">*</span>
              </span>
              <input
                className="input"
                value={branch.name}
                onChange={(e) => setBranch({ ...branch, name: e.target.value })}
                placeholder="例如：1998 年地方电视节目单排查"
                maxLength={120}
                required
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">调查目标</span>
                <input
                  className="input"
                  value={branch.goal}
                  onChange={(e) => setBranch({ ...branch, goal: e.target.value })}
                  maxLength={500}
                />
              </label>
              <label className="field">
                <span className="field-label">调查范围</span>
                <input
                  className="input"
                  value={branch.scope}
                  onChange={(e) => setBranch({ ...branch, scope: e.target.value })}
                  maxLength={500}
                />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span className="field-label">调查方法</span>
                <input
                  className="input"
                  value={branch.method}
                  onChange={(e) => setBranch({ ...branch, method: e.target.value })}
                  maxLength={500}
                />
              </label>
              <label className="field">
                <span className="field-label">预期结果</span>
                <input
                  className="input"
                  value={branch.expected_result}
                  onChange={(e) => setBranch({ ...branch, expected_result: e.target.value })}
                  maxLength={500}
                />
              </label>
            </div>
            <label className="field">
              <span className="field-label">分支状态</span>
              <select
                className="input"
                value={branch.status}
                onChange={(e) => setBranch({ ...branch, status: e.target.value })}
              >
                {BRANCH_STATUSES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={branchBusy}>
                {branchBusy ? "提交中…" : "创建分支"}
              </button>
            </div>
          </form>
        </div>
      </details>

      <details className="panel">
        <summary>发布调查报告</summary>
        <div className="panel-body">
          {reportError ? <div className="notice notice-error">{reportError}</div> : null}
          <form onSubmit={(e) => void submitReport(e)}>
            <label className="field">
              <span className="field-label">
                报告标题<span className="req">*</span>
              </span>
              <input
                className="input"
                value={report.title}
                onChange={(e) => setReport({ ...report, title: e.target.value })}
                maxLength={200}
                required
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">调查结论</span>
                <select
                  className="input"
                  value={report.conclusion}
                  onChange={(e) => setReport({ ...report, conclusion: e.target.value })}
                >
                  {REPORT_CONCLUSIONS.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">所属分支</span>
                <select
                  className="input"
                  value={report.branch_id}
                  onChange={(e) => setReport({ ...report, branch_id: e.target.value })}
                >
                  <option value="">不关联分支</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span className="field-label">
                报告正文<span className="req">*</span>
              </span>
              <textarea
                className="input"
                value={report.body}
                onChange={(e) => setReport({ ...report, body: e.target.value })}
                placeholder="说明调查方法、已找到的线索、证据、验证过程与结论。正式报告至少 50 字。"
                required
              />
              <span className="field-hint">
                {bodyLen} / 至少 50 字 · 正式报告需区分「已核实内容」「推测」「未找到内容」
              </span>
            </label>
            {evidences.length ? (
              <div className="field">
                <span className="field-label">关联证据</span>
                <div className="checks">
                  {evidences.map((ev) => (
                    <label key={ev.id}>
                      <input
                        type="checkbox"
                        checked={report.evidence_ids.includes(ev.id)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...report.evidence_ids, ev.id]
                            : report.evidence_ids.filter((id) => id !== ev.id);
                          setReport({ ...report, evidence_ids: next });
                        }}
                      />
                      <span>{ev.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={reportBusy}>
                {reportBusy ? "提交中…" : "发布报告"}
              </button>
            </div>
          </form>
        </div>
      </details>

      <details className="panel">
        <summary>上传证据</summary>
        <div className="panel-body">
          {evidenceError ? <div className="notice notice-error">{evidenceError}</div> : null}
          <form onSubmit={(e) => void submitEvidence(e)}>
            <div className="field-row">
              <label className="field">
                <span className="field-label">
                  证据名称<span className="req">*</span>
                </span>
                <input
                  className="input"
                  value={evidence.name}
                  onChange={(e) => setEvidence({ ...evidence, name: e.target.value })}
                  placeholder="例如：1998 年地方报纸节目预告剪报"
                  maxLength={200}
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">
                  证据类型<span className="req">*</span>
                </span>
                <select
                  className="input"
                  value={evidence.evidence_type}
                  onChange={(e) => setEvidence({ ...evidence, evidence_type: e.target.value })}
                >
                  {EVIDENCE_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label} — {t.description}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span className="field-label">来源链接</span>
                <input
                  className="input"
                  value={evidence.source_url}
                  onChange={(e) => setEvidence({ ...evidence, source_url: e.target.value })}
                  placeholder="https://…"
                  maxLength={1000}
                />
              </label>
              <label className="field">
                <span className="field-label">存档链接</span>
                <input
                  className="input"
                  value={evidence.archive_url}
                  onChange={(e) => setEvidence({ ...evidence, archive_url: e.target.value })}
                  placeholder="archive.org / 网页存档链接"
                  maxLength={1000}
                />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span className="field-label">附件链接</span>
                <input
                  className="input"
                  value={evidence.attachment_url}
                  onChange={(e) => setEvidence({ ...evidence, attachment_url: e.target.value })}
                  placeholder="网盘 / 对象存储链接，或下方上传附件后自动填入"
                  maxLength={1000}
                />
              </label>
              <label className="field">
                <span className="field-label">证据日期</span>
                <input
                  className="input"
                  value={evidence.captured_at}
                  onChange={(e) => setEvidence({ ...evidence, captured_at: e.target.value })}
                  placeholder="例如：1998-07"
                  maxLength={40}
                />
              </label>
            </div>
            <label className="field">
              <span className="field-label">上传附件（可选）</span>
              <input
                className="input"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif,application/pdf"
                disabled={uploadBusy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void uploadFile(file);
                }}
              />
              <span className="field-hint">
                支持 PNG、JPEG、WebP、GIF、PDF，单个文件不超过 5 MB。
                {uploadBusy ? " 上传中…" : uploadName ? ` 已上传：${uploadName}` : ""}
              </span>
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field-label">证据状态</span>
                <select
                  className="input"
                  value={evidence.evidence_status}
                  onChange={(e) => setEvidence({ ...evidence, evidence_status: e.target.value })}
                >
                  {EVIDENCE_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label} — {s.description}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">关联分支</span>
                <select
                  className="input"
                  value={evidence.branch_id}
                  onChange={(e) => setEvidence({ ...evidence, branch_id: e.target.value })}
                >
                  <option value="">不关联分支</option>
                  {branches.map((b) => (
                    <option key={b.id} value={String(b.id)}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="field">
              <span className="field-label">可见范围</span>
              <select
                className="input"
                value={evidence.visibility}
                onChange={(e) => setEvidence({ ...evidence, visibility: e.target.value })}
              >
                {EVIDENCE_VISIBILITIES.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label} — {v.description}
                  </option>
                ))}
              </select>
              <span className="field-hint">
                受限证据仅项目成员与管理员可见；私密证据仅上传者与管理员可见。
              </span>
            </label>
            <label className="field">
              <span className="field-label">证据说明</span>
              <textarea
                className="input"
                value={evidence.description}
                onChange={(e) => setEvidence({ ...evidence, description: e.target.value })}
                placeholder="说明证据获取方式、缺失内容、已知问题。证据的存在不等于它证明了结论，请注明证据支持的判断与局限。"
              />
            </label>
            <div className="form-actions">
              <button type="submit" className="btn btn-primary" disabled={evidenceBusy}>
                {evidenceBusy ? "提交中…" : "上传证据"}
              </button>
            </div>
          </form>
        </div>
      </details>
    </div>
  );
}
