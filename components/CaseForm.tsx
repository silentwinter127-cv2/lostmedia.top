"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  EXISTENCE_STATUSES,
  INVESTIGATION_STATUSES,
  LOSS_STATUSES,
  MEDIA_TYPES,
  labelOf,
} from "@/lib/constants";
import type { SimilarCase } from "@/lib/types";

type FormState = {
  title: string;
  original_title: string;
  media_type: string;
  release_info: string;
  origin_region: string;
  description: string;
  loss_status: string;
  existence_status: string;
  investigation_status: string;
};

const INITIAL: FormState = {
  title: "",
  original_title: "",
  media_type: "film",
  release_info: "",
  origin_region: "",
  description: "",
  loss_status: "lost",
  existence_status: "confirmed",
  investigation_status: "investigating",
};

type Props = {
  mode?: "create" | "edit";
  caseId?: number;
  initial?: FormState;
};

export default function CaseForm({ mode = "create", caseId, initial }: Props) {
  const router = useRouter();
  const [form, setForm] = useState<FormState>(initial ?? INITIAL);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [similar, setSimilar] = useState<SimilarCase[]>([]);
  const editing = mode === "edit";

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function submit(force: boolean) {
    if (loading) return;
    setLoading(true);
    setError("");
    if (!force) setSimilar([]);
    try {
      const res = editing
        ? await fetch(`/api/cases/${caseId}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(form),
          })
        : await fetch("/api/cases", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...form, force }),
          });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: number;
        error?: string;
        similar?: SimilarCase[];
      };
      if (res.status === 409 && Array.isArray(data.similar)) {
        setSimilar(data.similar);
        return;
      }
      if (res.status === 401) {
        router.push(`/login?next=${encodeURIComponent(editing ? `/cases/${caseId}/edit` : "/cases/new")}`);
        router.refresh();
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.error || `${editing ? "保存" : "创建"}失败（HTTP ${res.status}）`);
      }
      if (editing) {
        router.push(`/cases/${caseId}`);
        router.refresh();
        return;
      }
      if (!data.id) {
        throw new Error("创建失败，未返回项目编号");
      }
      router.push(`/cases/${data.id}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "创建失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form
      className="form-section"
      onSubmit={(e) => {
        e.preventDefault();
        void submit(false);
      }}
    >
      {error ? <div className="notice notice-error">{error}</div> : null}

      {similar.length ? (
        <div className="notice notice-strong">
          <p>平台上已有相似的调查项目，请先确认是否重复。若确认是不同的媒体，可以继续创建。</p>
          <ul className="similar-list">
            {similar.map((s) => (
              <li key={s.item.id} className="similar-item">
                <Link href={`/cases/${s.item.id}`} className="similar-title">
                  {s.item.title}
                </Link>
                <div className="similar-reason">
                  {labelOf(MEDIA_TYPES, s.item.media_type)}
                  {s.item.original_title ? ` · ${s.item.original_title}` : ""} ·{" "}
                  {labelOf(LOSS_STATUSES, s.item.loss_status)} · 相似度{" "}
                  {Math.round(s.score * 100)}% · {s.reason}
                </div>
              </li>
            ))}
          </ul>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={loading}
              onClick={() => void submit(true)}
            >
              仍要创建新项目
            </button>
            <Link href="/cases" className="btn btn-small">
              返回项目库
            </Link>
          </div>
        </div>
      ) : null}

      <label className="field">
        <span className="field-label">
          媒体名称<span className="req">*</span>
        </span>
        <input
          className="input"
          value={form.title}
          onChange={(e) => update("title", e.target.value)}
          placeholder="例如：《夜之图书馆》1998 年电视动画片头"
          maxLength={160}
          required
        />
      </label>

      <div className="field-row">
        <label className="field">
          <span className="field-label">原文名称 / 别名</span>
          <input
            className="input"
            value={form.original_title}
            onChange={(e) => update("original_title", e.target.value)}
            placeholder="可选，用于相似项目检测"
            maxLength={160}
          />
        </label>
        <label className="field">
          <span className="field-label">
            媒体类型<span className="req">*</span>
          </span>
          <select
            className="input"
            value={form.media_type}
            onChange={(e) => update("media_type", e.target.value)}
          >
            {MEDIA_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label} — {t.description}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="field-row">
        <label className="field">
          <span className="field-label">发布时间 / 年份</span>
          <input
            className="input"
            value={form.release_info}
            onChange={(e) => update("release_info", e.target.value)}
            placeholder="例如：1998 年"
            maxLength={80}
          />
        </label>
        <label className="field">
          <span className="field-label">来源地区</span>
          <input
            className="input"
            value={form.origin_region}
            onChange={(e) => update("origin_region", e.target.value)}
            placeholder="例如：日本"
            maxLength={80}
          />
        </label>
      </div>

      <label className="field">
        <span className="field-label">
          媒体信息<span className="req">*</span>
        </span>
        <textarea
          className="input"
          value={form.description}
          onChange={(e) => update("description", e.target.value)}
          placeholder="说明这是什么媒体、已知的内容、来源线索与缺失情况。创建项目只证明该条目在讨论，不要求先证明它存在。"
          required
        />
        <span className="field-hint">
          不必先判断它是否真实存在。若目前只有未证实线索，请将存在性选择为「存在性未确认」。
        </span>
      </label>

      <div className="field-row">
        <label className="field">
          <span className="field-label">
            寻回状态<span className="req">*</span>
          </span>
          <select
            className="input"
            value={form.loss_status}
            onChange={(e) => update("loss_status", e.target.value)}
          >
            {LOSS_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label} — {s.description}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field-label">
            存在性状态<span className="req">*</span>
          </span>
          <select
            className="input"
            value={form.existence_status}
            onChange={(e) => update("existence_status", e.target.value)}
          >
            {EXISTENCE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label} — {s.description}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="field">
        <span className="field-label">
          调查状态<span className="req">*</span>
        </span>
        <select
          className="input"
          value={form.investigation_status}
          onChange={(e) => update("investigation_status", e.target.value)}
        >
          {INVESTIGATION_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label} — {s.description}
            </option>
          ))}
        </select>
        <span className="field-hint">寻回状态、存在性状态与调查状态分开记录，不要把「调查暂停」当作「媒体已失传」。</span>
      </label>

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={loading}>
          {loading ? (editing ? "保存中…" : "创建中…") : editing ? "保存修改" : "创建调查项目"}
        </button>
        <Link href={editing && caseId ? `/cases/${caseId}` : "/cases"} className="btn">
          取消
        </Link>
      </div>
    </form>
  );
}
