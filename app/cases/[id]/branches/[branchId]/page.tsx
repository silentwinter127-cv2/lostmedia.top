import Link from "next/link";
import { notFound } from "next/navigation";
import EvidencePreview from "@/components/EvidencePreview";
import Tag from "@/components/Tag";
import {
  BRANCH_STATUSES,
  EVIDENCE_STATUSES,
  EVIDENCE_TYPES,
  EVIDENCE_VISIBILITIES,
  REPORT_CONCLUSIONS,
  formatDate,
  formatDateTime,
  labelOf,
} from "@/lib/constants";
import { getBranch, getCaseById, listBranches, listEvidence, listReports, listTimeline } from "@/lib/repo";
import { getSessionUser } from "@/lib/auth";
import type { Branch } from "@/lib/types";

export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ id: string; branchId: string }>;
};

/**
 * 把同一项目内通过「合并」关系连在一起的分支排成一条链：
 * 从最上游的分支开始，沿着 merged_into 走到最终目标分支。
 */
function orderChain(branches: Branch[], branchId: number): Branch[] {
  const byId = new Map(branches.map((b) => [b.id, b]));
  const adj = new Map<number, Set<number>>();
  for (const b of branches) {
    if (b.merged_into && byId.has(b.merged_into)) {
      if (!adj.has(b.id)) adj.set(b.id, new Set());
      if (!adj.has(b.merged_into)) adj.set(b.merged_into, new Set());
      adj.get(b.id)!.add(b.merged_into);
      adj.get(b.merged_into)!.add(b.id);
    }
  }
  const comp = new Set<number>();
  const queue = [branchId];
  while (queue.length) {
    const id = queue.shift()!;
    if (comp.has(id)) continue;
    comp.add(id);
    for (const next of adj.get(id) ?? []) queue.push(next);
  }
  const leaves = [...comp]
    .filter((id) => ![...comp].some((x) => x !== id && byId.get(x)!.merged_into === id))
    .sort((a, b) => a - b);
  const ordered: Branch[] = [];
  for (const leaf of leaves) {
    let cur: number | null = leaf;
    const seen = new Set<number>();
    while (cur != null && comp.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      ordered.push(byId.get(cur)!);
      cur = byId.get(cur)!.merged_into ?? null;
    }
  }
  for (const id of [...comp].sort((a, b) => a - b)) {
    if (!ordered.some((b) => b.id === id)) ordered.push(byId.get(id)!);
  }
  return ordered;
}

export default async function BranchPage({ params }: Props) {
  const { id, branchId } = await params;
  const caseId = Number(id);
  const bId = Number(branchId);
  if (!Number.isInteger(caseId) || !Number.isInteger(bId)) notFound();

  const item = getCaseById(caseId);
  if (!item) notFound();
  const branch = getBranch(caseId, bId);
  if (!branch) notFound();

  const user = await getSessionUser();
  const branches = listBranches(caseId);
  const chain = orderChain(branches, branch.id);
  const mergeTarget = branch.merged_into ? branches.find((x) => x.id === branch.merged_into) : undefined;
  const mergedFrom = branches.filter((b) => b.merged_into === branch.id);
  const timeline = listTimeline(caseId, user).filter((t) => t.branch_id === branch.id);
  const reports = listReports(caseId).filter((r) => r.branch_id === branch.id);
  const evidence = listEvidence(caseId, user).filter((ev) => ev.branch_id === branch.id);

  return (
    <div className="container page-body">
      <Link href={`/cases/${item.id}`} className="back-link">
        ← 返回项目「{item.title}」
      </Link>

      <header className="case-header">
        <h1>{branch.name}</h1>
        <div className="badges">
          <Tag variant={branch.status === "done" || branch.status === "merged" ? "strong" : "plain"}>
            {labelOf(BRANCH_STATUSES, branch.status)}
          </Tag>
          <Link className="faint" style={{ fontSize: 12 }} href={`/cases/${item.id}`}>
            {item.title}
          </Link>
        </div>
        <dl className="meta-list">
          <div>
            <dt>所属项目</dt>
            <dd>
              <Link href={`/cases/${item.id}`}>{item.title}</Link>
            </dd>
          </div>
          <div>
            <dt>分支负责人</dt>
            <dd>{branch.lead_name}</dd>
          </div>
          <div>
            <dt>创建时间</dt>
            <dd>{formatDate(branch.created_at)}</dd>
          </div>
          <div>
            <dt>最近更新</dt>
            <dd>{formatDate(branch.updated_at)}</dd>
          </div>
          <div>
            <dt>分支状态</dt>
            <dd>{labelOf(BRANCH_STATUSES, branch.status)}</dd>
          </div>
          <div>
            <dt>合并去向</dt>
            <dd>
              {mergeTarget ? (
                <Link href={`/cases/${item.id}/branches/${mergeTarget.id}`}>「{mergeTarget.name}」</Link>
              ) : (
                "—"
              )}
            </dd>
          </div>
        </dl>
      </header>

      <section className="block">
        <div className="block-head">
          <h2>分支目标</h2>
        </div>
        {branch.goal ? (
          <p className="branch-field">
            <b>目标</b>
            {branch.goal}
          </p>
        ) : (
          <p className="empty">未填写目标。</p>
        )}
        {branch.scope ? (
          <p className="branch-field">
            <b>范围</b>
            {branch.scope}
          </p>
        ) : null}
        {branch.method ? (
          <p className="branch-field">
            <b>方法</b>
            {branch.method}
          </p>
        ) : null}
        {branch.expected_result ? (
          <p className="branch-field">
            <b>预期结果</b>
            {branch.expected_result}
          </p>
        ) : null}
        {mergedFrom.length ? (
          <p className="branch-field">
            <b>已并入本分支</b>
            {mergedFrom.map((b, i) => (
              <span key={b.id}>
                {i > 0 ? "、" : ""}
                <Link href={`/cases/${item.id}/branches/${b.id}`}>{b.name}</Link>
              </span>
            ))}
          </p>
        ) : null}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>完整分支链（{chain.length}）</h2>
        </div>
        <div className="branch-chain">
          {chain.map((b, index) => {
            const target = b.merged_into ? branches.find((x) => x.id === b.merged_into) : undefined;
            return (
              <article
                key={b.id}
                className={`branch${b.status === "merged" ? " branch-merged" : ""}${b.id === branch.id ? " branch-current" : ""}`}
              >
                <span className="branch-node" aria-hidden="true">
                  {index + 1}
                </span>
                <div className="branch-owner">
                  <span className="branch-owner-name">{b.lead_name}</span>
                  <span className="branch-owner-role">分支负责人</span>
                  {b.id === branch.id ? <span className="branch-current-label">当前分支</span> : null}
                </div>
                <div className="branch-head">
                  <Link className="branch-name" href={`/cases/${item.id}/branches/${b.id}`}>
                    {b.name}
                  </Link>
                  <Tag variant={b.status === "done" || b.status === "merged" ? "strong" : "plain"}>
                    {labelOf(BRANCH_STATUSES, b.status)}
                  </Tag>
                </div>
                <div className="branch-meta">
                  <span>创建于 {formatDate(b.created_at)}</span>
                  {target ? (
                    <span>
                      已合并至
                      <Link href={`/cases/${item.id}/branches/${target.id}`}>「{target.name}」</Link>
                    </span>
                  ) : null}
                </div>
                {b.goal ? (
                  <p className="branch-field">
                    <b>目标</b>
                    {b.goal}
                  </p>
                ) : null}
              </article>
            );
          })}
        </div>
      </section>

      <section className="block">
        <div className="block-head">
          <h2>本分支调查记录（{timeline.length}）</h2>
        </div>
        {timeline.length ? (
          <ol className="timeline">
            {timeline.map((t) => (
              <li key={t.id} className="timeline-item">
                <div className="timeline-date">{formatDateTime(t.created_at)}</div>
                <div className="timeline-text">
                  {t.actor_name ? `${t.actor_name} ` : ""}
                  {t.action}
                  {t.summary ? `：${t.summary}` : ""}
                </div>
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty">该分支还没有调查记录。</p>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>本分支报告（{reports.length}）</h2>
        </div>
        {reports.length ? (
          reports.map((r) => (
            <article key={r.id} className="report">
              <div className="report-head">
                <Link className="report-title" href={`/cases/${item.id}#report-${r.id}`}>
                  {r.title}
                </Link>
                <Tag variant={r.conclusion === "confirmed" ? "solid" : "strong"}>
                  {labelOf(REPORT_CONCLUSIONS, r.conclusion)}
                </Tag>
              </div>
              <div className="report-meta">
                <span>{r.author_name}</span>
                <span>{formatDate(r.created_at)}</span>
              </div>
              <p className="report-body">{r.body}</p>
              {r.evidence_count > 0 ? <p className="report-evidence">关联证据：{r.evidence_names}</p> : null}
            </article>
          ))
        ) : (
          <p className="empty">该分支还没有公开报告。</p>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>本分支证据（{evidence.length}）</h2>
        </div>
        {evidence.length ? (
          evidence.map((ev) => (
            <article key={ev.id} className="evidence">
              <div className="evidence-head">
                <span className="evidence-name">{ev.name}</span>
                <span className="badges">
                  <Tag>{labelOf(EVIDENCE_TYPES, ev.evidence_type)}</Tag>
                  <Tag variant={ev.evidence_status === "verified" ? "strong" : "muted"}>
                    {labelOf(EVIDENCE_STATUSES, ev.evidence_status)}
                  </Tag>
                  {ev.visibility && ev.visibility !== "public" ? (
                    <Tag variant="muted">{labelOf(EVIDENCE_VISIBILITIES, ev.visibility)}</Tag>
                  ) : null}
                </span>
              </div>
              <div className="evidence-meta">
                <span>{ev.uploader_name}</span>
                {ev.captured_at ? <span>日期：{ev.captured_at}</span> : null}
                <span>上传于 {formatDate(ev.created_at)}</span>
              </div>
              {ev.description ? <p className="evidence-desc">{ev.description}</p> : null}
              {ev.source_url || ev.archive_url || ev.attachment_url ? (
                <div className="evidence-links">
                  {ev.source_url ? (
                    <a className="link-out" href={ev.source_url} target="_blank" rel="noreferrer noopener">
                      来源链接
                    </a>
                  ) : null}
                  {ev.archive_url ? (
                    <a className="link-out" href={ev.archive_url} target="_blank" rel="noreferrer noopener">
                      存档链接
                    </a>
                  ) : null}
                  {ev.attachment_url ? (
                    <EvidencePreview url={ev.attachment_url} name={ev.name} />
                  ) : null}
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <p className="empty">该分支还没有上传证据。</p>
        )}
      </section>
    </div>
  );
}
