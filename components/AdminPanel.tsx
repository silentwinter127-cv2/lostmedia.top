"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Pagination from "@/components/Pagination";
import {
  APPEAL_STATUSES,
  MODERATION_REASONS,
  MODERATION_STATUSES,
  MODERATION_TARGET_TYPES,
  USER_ROLES,
  formatDate,
  labelOf,
} from "@/lib/constants";
import type {
  AdminReportRow,
  AdminUserRow,
  AppealItem,
  MediaCase,
  ModerationItem,
} from "@/lib/types";

type PageInfo = { page: number; totalPages: number; total: number };

type Props = {
  users: AdminUserRow[];
  reports: AdminReportRow[];
  moderation: ModerationItem[];
  appeals: AppealItem[];
  cases: MediaCase[];
  pages: {
    users: PageInfo;
    reports: PageInfo;
    moderation: PageInfo;
    appeals: PageInfo;
    cases: PageInfo;
  };
};

async function postJson(url: string, method: string, body?: unknown) {
  const res = await fetch(url, {
    method,
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) throw new Error(data.error || `操作失败（HTTP ${res.status}）`);
}

function paginationQuery(pages: Props["pages"]): Record<string, string | undefined> {
  return {
    upage: pages.users.page > 1 ? String(pages.users.page) : undefined,
    rpage: pages.reports.page > 1 ? String(pages.reports.page) : undefined,
    mpage: pages.moderation.page > 1 ? String(pages.moderation.page) : undefined,
    apage: pages.appeals.page > 1 ? String(pages.appeals.page) : undefined,
    cpage: pages.cases.page > 1 ? String(pages.cases.page) : undefined,
  };
}

export default function AdminPanel({ users, reports, moderation, appeals, cases, pages }: Props) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [notes, setNotes] = useState<Record<number, string>>({});
  const [banReason, setBanReason] = useState<Record<number, string>>({});
  const [banDays, setBanDays] = useState<Record<number, string>>({});
  const [appealNotes, setAppealNotes] = useState<Record<number, string>>({});

  async function run(key: string, fn: () => Promise<void>) {
    if (busy) return;
    setBusy(key);
    setError("");
    try {
      await fn();
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "操作失败");
    } finally {
      setBusy("");
    }
  }

  return (
    <div>
      {error ? <div className="notice notice-error">{error}</div> : null}

      <section className="block">
        <div className="block-head">
          <h2>用户与角色（{pages.users.total}）</h2>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th>用户名</th>
              <th>显示名</th>
              <th>项目数</th>
              <th>注册时间</th>
              <th>角色</th>
              <th>状态</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.username}</td>
                <td>{u.display_name}</td>
                <td>{u.case_count}</td>
                <td>{formatDate(u.created_at)}</td>
                <td>{labelOf(USER_ROLES, u.role)}</td>
                <td>
                  {u.banned_until && u.banned_until > new Date().toISOString() ? (
                    <span>
                      封禁中（至 {u.banned_until.slice(0, 10)}
                      {u.banned_reason ? `，原因：${u.banned_reason}` : ""}）
                    </span>
                  ) : (
                    <span className="faint">正常</span>
                  )}
                </td>
                <td>
                  <div className="button-row">
                    <select
                      className="input"
                      style={{ width: "auto", display: "inline-block" }}
                      value={u.role}
                      disabled={Boolean(busy)}
                      onChange={(e) =>
                        void run(`role-${u.id}`, () =>
                          postJson(`/api/admin/users/${u.id}/role`, "POST", { role: e.target.value }),
                        )
                      }
                    >
                      {USER_ROLES.map((r) => (
                        <option key={r.value} value={r.value}>
                          {r.label}
                        </option>
                      ))}
                    </select>
                    {u.banned_until && u.banned_until > new Date().toISOString() ? (
                      <button
                        type="button"
                        className="btn btn-small"
                        disabled={Boolean(busy)}
                        onClick={() =>
                          void run(`unban-${u.id}`, () =>
                            postJson(`/api/admin/users/${u.id}/ban`, "DELETE"),
                          )
                        }
                      >
                        解封
                      </button>
                    ) : (
                      <>
                        <select
                          className="input"
                          style={{ width: "auto", display: "inline-block" }}
                          value={banDays[u.id] ?? "7"}
                          onChange={(e) => setBanDays({ ...banDays, [u.id]: e.target.value })}
                        >
                          <option value="1">封禁 1 天</option>
                          <option value="7">封禁 7 天</option>
                          <option value="30">封禁 30 天</option>
                          <option value="0">永久封禁</option>
                        </select>
                        <input
                          className="input"
                          style={{ width: "110px", display: "inline-block" }}
                          placeholder="封禁原因"
                          value={banReason[u.id] ?? ""}
                          onChange={(e) => setBanReason({ ...banReason, [u.id]: e.target.value })}
                        />
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={Boolean(busy)}
                          onClick={() => {
                            if (!window.confirm(`确定要封禁用户「${u.username}」吗？`)) return;
                            void run(`ban-${u.id}`, () =>
                              postJson(`/api/admin/users/${u.id}/ban`, "POST", {
                                days: Number(banDays[u.id] ?? "7"),
                                reason: banReason[u.id] ?? "",
                              }),
                            );
                          }}
                        >
                          封禁
                        </button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination
          page={pages.users.page}
          totalPages={pages.users.totalPages}
          basePath="/admin"
          pageParam="upage"
          query={paginationQuery(pages)}
        />
        <p className="field-hint">修改角色后立即生效，至少需要保留一名平台管理员。</p>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>报告审核（{pages.reports.total}）</h2>
        </div>
        {reports.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>报告</th>
                <th>项目</th>
                <th>作者</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>
                    <Link href={`/cases/${r.case_id}#report-${r.id}`}>{r.title}</Link>
                  </td>
                  <td>
                    <Link href={`/cases/${r.case_id}`}>{r.case_title}</Link>
                  </td>
                  <td>{r.author_name}</td>
                  <td>{r.status === "published" ? "公开" : "隐藏"}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={Boolean(busy)}
                      onClick={() =>
                        void run(`report-${r.id}`, () =>
                          postJson(`/api/admin/reports/${r.id}`, "POST", {
                            status: r.status === "published" ? "hidden" : "published",
                          }),
                        )
                      }
                    >
                      {r.status === "published" ? "隐藏报告" : "恢复公开"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="empty">暂无报告。</p>
        )}
        <Pagination
          page={pages.reports.page}
          totalPages={pages.reports.totalPages}
          basePath="/admin"
          pageParam="rpage"
          query={paginationQuery(pages)}
        />
      </section>

      <section className="block">
        <div className="block-head">
          <h2>举报与内容审核（{pages.moderation.total}）</h2>
        </div>
        {moderation.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>对象</th>
                <th>原因</th>
                <th>举报人</th>
                <th>说明</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {moderation.map((m) => (
                <tr key={m.id}>
                  <td>{formatDate(m.created_at)}</td>
                  <td>
                    {labelOf(MODERATION_TARGET_TYPES, m.target_type)} #{m.target_id}
                    {m.target_title ? `「${m.target_title}」` : ""}
                  </td>
                  <td>{labelOf(MODERATION_REASONS, m.reason)}</td>
                  <td>{m.reporter_name}</td>
                  <td>{m.detail || "—"}</td>
                  <td>{m.status}</td>
                  <td>
                    {m.status === "open" ? (
                      <div>
                        <input
                          className="input"
                          style={{ width: "auto", display: "inline-block" }}
                          placeholder="处理备注"
                          value={notes[m.id] ?? ""}
                          onChange={(e) => setNotes({ ...notes, [m.id]: e.target.value })}
                        />
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            void run(`mod-${m.id}`, () =>
                              postJson(`/api/admin/moderation/${m.id}`, "POST", {
                                status: "resolved",
                                note: notes[m.id] ?? "",
                              }),
                            )
                          }
                        >
                          已处理
                        </button>{" "}
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            void run(`mod-${m.id}`, () =>
                              postJson(`/api/admin/moderation/${m.id}`, "POST", {
                                status: "dismissed",
                                note: notes[m.id] ?? "",
                              }),
                            )
                          }
                        >
                          驳回
                        </button>
                      </div>
                    ) : (
                      <span>{m.resolution_note || "—"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="empty">暂无举报。</p>
        )}
        <Pagination
          page={pages.moderation.page}
          totalPages={pages.moderation.totalPages}
          basePath="/admin"
          pageParam="mpage"
          query={paginationQuery(pages)}
        />
        <p className="field-hint">
          状态：{MODERATION_STATUSES.map((s) => s.label).join(" / ")}
        </p>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>申诉（{pages.appeals.total}）</h2>
        </div>
        {appeals.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>时间</th>
                <th>用户</th>
                <th>申诉内容</th>
                <th>状态</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {appeals.map((a) => (
                <tr key={a.id}>
                  <td>{formatDate(a.created_at)}</td>
                  <td>
                    {a.display_name}（{a.username}）
                  </td>
                  <td>{a.content}</td>
                  <td>{labelOf(APPEAL_STATUSES, a.status)}</td>
                  <td>
                    {a.status === "open" ? (
                      <div>
                        <input
                          className="input"
                          style={{ width: "auto", display: "inline-block" }}
                          placeholder="处理备注"
                          value={appealNotes[a.id] ?? ""}
                          onChange={(e) => setAppealNotes({ ...appealNotes, [a.id]: e.target.value })}
                        />
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            void run(`appeal-${a.id}`, () =>
                              postJson(`/api/admin/appeals/${a.id}`, "POST", {
                                status: "resolved",
                                note: appealNotes[a.id] ?? "",
                              }),
                            )
                          }
                        >
                          已处理
                        </button>{" "}
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={Boolean(busy)}
                          onClick={() =>
                            void run(`appeal-${a.id}`, () =>
                              postJson(`/api/admin/appeals/${a.id}`, "POST", {
                                status: "dismissed",
                                note: appealNotes[a.id] ?? "",
                              }),
                            )
                          }
                        >
                          驳回
                        </button>
                      </div>
                    ) : (
                      <span>{a.resolution_note || "—"}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="empty">暂无申诉。</p>
        )}
        <Pagination
          page={pages.appeals.page}
          totalPages={pages.appeals.totalPages}
          basePath="/admin"
          pageParam="apage"
          query={paginationQuery(pages)}
        />
      </section>

      <section className="block">
        <div className="block-head">
          <h2>项目列表（{pages.cases.total}）</h2>
        </div>
        {cases.length ? (
          <table className="data-table">
            <thead>
              <tr>
                <th>项目</th>
                <th>负责人</th>
                <th>最近更新</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id}>
                  <td>
                    <Link href={`/cases/${c.id}`}>{c.title}</Link>
                  </td>
                  <td>{c.owner_name}</td>
                  <td>{formatDate(c.updated_at)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-small"
                      disabled={Boolean(busy)}
                      onClick={() => {
                        if (!window.confirm(`确定要删除项目「${c.title}」及其全部内容吗？`)) return;
                        void run(`case-${c.id}`, () => postJson(`/api/admin/cases/${c.id}`, "DELETE"));
                      }}
                    >
                      删除项目
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="empty">暂无项目。</p>
        )}
        <Pagination
          page={pages.cases.page}
          totalPages={pages.cases.totalPages}
          basePath="/admin"
          pageParam="cpage"
          query={paginationQuery(pages)}
        />
      </section>
    </div>
  );
}
