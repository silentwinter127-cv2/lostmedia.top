import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import CaseActions from "@/components/CaseActions";
import CaseGroups from "@/components/CaseGroups";
import CaseManage from "@/components/CaseManage";
import EvidencePreview from "@/components/EvidencePreview";
import Tag from "@/components/Tag";
import {
  BRANCH_STATUSES,
  EVIDENCE_STATUSES,
  EVIDENCE_TYPES,
  EVIDENCE_VISIBILITIES,
  EXISTENCE_STATUSES,
  INVESTIGATION_STATUSES,
  LOSS_STATUSES,
  MEDIA_TYPES,
  RELATION_TYPES,
  REPORT_CONCLUSIONS,
  formatDate,
  formatDateTime,
  labelOf,
} from "@/lib/constants";
import {
  getCaseById,
  getResolution,
  isSubscribed,
  listBranches,
  listCaseGroups,
  listEvidence,
  listRelations,
  listReportRevisions,
  listReports,
  listTimeline,
} from "@/lib/repo";
import { getSessionUser } from "@/lib/auth";
import {
  canDeleteCaseGroup,
  canDeleteEvidence,
  canEditReport,
  canManageBranch,
  canManageCase,
  isCaseMember,
} from "@/lib/permissions";
import type { ReportRevision } from "@/lib/types";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const { id } = await props.params;
  const item = getCaseById(Number(id));
  return { title: item ? item.title : "项目不存在" };
}

function TextOrDash({ value }: { value: string | null | undefined }) {
  return <span>{value && value.trim() ? value : "—"}</span>;
}

export default async function CaseDetailPage(props: PageProps) {
  const { id } = await props.params;
  const caseId = Number(id);
  if (!Number.isInteger(caseId)) notFound();
  const item = getCaseById(caseId);
  if (!item) notFound();
  const user = await getSessionUser();

  const branches = listBranches(caseId);
  const reports = listReports(caseId);
  const evidence = listEvidence(caseId, user);
  const resolution = getResolution(caseId);
  const relations = listRelations(caseId);
  const groups = listCaseGroups(caseId);
  const timeline = listTimeline(caseId, user);
  const code = `LM-${String(item.id).padStart(4, "0")}`;

  const manageableBranchIds = user
    ? branches.filter((b) => canManageBranch(user, b.id)).map((b) => b.id)
    : [];
  const editableReportIds = user
    ? reports.filter((r) => canEditReport(user, r.id)).map((r) => r.id)
    : [];
  const deletableEvidenceIds = user
    ? evidence.filter((ev) => canDeleteEvidence(user, ev.id)).map((ev) => ev.id)
    : [];
  const deletableGroupIds = user
    ? groups.filter((g) => canDeleteCaseGroup(user, g.id)).map((g) => g.id)
    : [];
  const revisions: Record<string, ReportRevision[]> = {};
  for (const r of reports) {
    if (editableReportIds.includes(r.id)) revisions[String(r.id)] = listReportRevisions(r.id);
  }
  const subscribed = user ? isSubscribed(item.id, user.id) : false;
  const member = user ? isCaseMember(user.id, item.id) : false;
  const canManage = user ? canManageCase(user, item.id) : false;

  return (
    <div className="container page-body">
      <Link href="/cases" className="back-link">
        ← 返回项目库
      </Link>

      <header className="case-header">
        <h1>{item.title}</h1>
        {item.original_title ? <div className="original">{item.original_title}</div> : null}
        <div className="badges">
          <Tag>{labelOf(MEDIA_TYPES, item.media_type)}</Tag>
          <Tag variant={item.loss_status === "found" ? "solid" : "strong"}>
            {labelOf(LOSS_STATUSES, item.loss_status)}
          </Tag>
          <Tag variant="muted">{labelOf(INVESTIGATION_STATUSES, item.investigation_status)}</Tag>
          <span className="faint" style={{ fontSize: 12 }}>
            {code}
          </span>
        </div>
        <dl className="meta-list">
          <div>
            <dt>媒体类型</dt>
            <dd>{labelOf(MEDIA_TYPES, item.media_type)}</dd>
          </div>
          <div>
            <dt>发布时间 / 年份</dt>
            <dd>
              <TextOrDash value={item.release_info} />
            </dd>
          </div>
          <div>
            <dt>来源地区</dt>
            <dd>
              <TextOrDash value={item.origin_region} />
            </dd>
          </div>
          <div>
            <dt>寻回状态</dt>
            <dd>{labelOf(LOSS_STATUSES, item.loss_status)}</dd>
          </div>
          <div>
            <dt>存在性状态</dt>
            <dd>{labelOf(EXISTENCE_STATUSES, item.existence_status)}</dd>
          </div>
          <div>
            <dt>调查状态</dt>
            <dd>{labelOf(INVESTIGATION_STATUSES, item.investigation_status)}</dd>
          </div>
          <div>
            <dt>项目负责人</dt>
            <dd>{item.owner_name}</dd>
          </div>
          <div>
            <dt>创建时间</dt>
            <dd>{formatDate(item.created_at)}</dd>
          </div>
          <div>
            <dt>最近更新</dt>
            <dd>{formatDate(item.updated_at)}</dd>
          </div>
        </dl>
      </header>

      <section className="block">
        <div className="block-head">
          <h2>调查群组（{groups.length}）</h2>
          <span className="block-link">QQ 群、Discord、Telegram、贴吧等均可登记</span>
        </div>
        <p className="section-note">
          加入调查群组与其他调查者一起寻找线索；群组信息由社区成员登记，请自行核实来源。
        </p>
        <CaseGroups
          caseId={item.id}
          canAdd={!!user}
          deletableIds={deletableGroupIds}
          groups={groups.map((g) => ({
            id: g.id,
            platform: g.platform,
            name: g.name,
            identifier: g.identifier,
            link: g.link,
            description: g.description,
            creator_name: g.creator_name,
            created_at: g.created_at,
          }))}
        />
      </section>

      <section className="block">
        <div className="block-head">
          <h2>媒体信息</h2>
        </div>
        <p className="desc-block">{item.description}</p>
        <p className="field-hint">
          寻回状态、存在性状态与调查状态分别记录：存在性未确认的项目也可以进行调查，调查暂停不等于媒体已失传。
        </p>
      </section>

      {resolution ? (
        <section className="block">
          <div className="block-head">
            <h2>寻回结果</h2>
            <Tag variant="solid">Found</Tag>
          </div>
          <dl className="meta-list" style={{ marginTop: 0 }}>
            <div>
              <dt>寻回时间</dt>
              <dd>
                <TextOrDash value={resolution.found_at} />
              </dd>
            </div>
            <div>
              <dt>发现者</dt>
              <dd>
                <TextOrDash value={resolution.finder} />
              </dd>
            </div>
            <div>
              <dt>寻回渠道</dt>
              <dd>
                <TextOrDash value={resolution.channel} />
              </dd>
            </div>
            <div>
              <dt>完整程度</dt>
              <dd>
                <TextOrDash value={resolution.completeness} />
              </dd>
            </div>
            <div>
              <dt>格式与载体</dt>
              <dd>
                <TextOrDash value={resolution.format_info} />
              </dd>
            </div>
            <div>
              <dt>数字化</dt>
              <dd>{resolution.digitized ? "已完成" : "未完成"}</dd>
            </div>
            <div>
              <dt>公开访问</dt>
              <dd>
                <TextOrDash value={resolution.public_access} />
              </dd>
            </div>
          </dl>
          {resolution.versions_note ? (
            <p className="branch-field">
              <b>版本说明</b>
              {resolution.versions_note}
            </p>
          ) : null}
          {resolution.notes ? (
            <p className="branch-field">
              <b>备注</b>
              {resolution.notes}
            </p>
          ) : null}
        </section>
      ) : null}

      <section className="block">
        <div className="block-head">
          <h2>调查分支（{branches.length}）</h2>
          {branches.length ? (
            <Link className="block-link" href={`/cases/${item.id}/branches/${branches[0].id}`}>
              查看完整分支链 →
            </Link>
          ) : null}
        </div>
        {branches.length ? (
          <div className="branch-chain">
            {branches.map((b, index) => {
              const mergeTarget = b.merged_into ? branches.find((x) => x.id === b.merged_into) : undefined;
              return (
                <article key={b.id} className={`branch${b.status === "merged" ? " branch-merged" : ""}`}>
                  <span className="branch-node" aria-hidden="true">
                    {index + 1}
                  </span>
                  <div className="branch-owner">
                    <span className="branch-owner-name">{b.lead_name}</span>
                    <span className="branch-owner-role">分支负责人</span>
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
                    {mergeTarget ? <span>已合并至「{mergeTarget.name}」</span> : null}
                  </div>
                  {b.goal ? (
                    <p className="branch-field">
                      <b>目标</b>
                      {b.goal}
                    </p>
                  ) : null}
                  {b.scope ? (
                    <p className="branch-field">
                      <b>范围</b>
                      {b.scope}
                    </p>
                  ) : null}
                  {b.method ? (
                    <p className="branch-field">
                      <b>方法</b>
                      {b.method}
                    </p>
                  ) : null}
                  {b.expected_result ? (
                    <p className="branch-field">
                      <b>预期结果</b>
                      {b.expected_result}
                    </p>
                  ) : null}
                </article>
              );
            })}
          </div>
        ) : (
          <p className="empty">还没有调查分支。</p>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>调查报告（{reports.length}）</h2>
        </div>
        {reports.length ? (
          reports.map((r) => (
            <article key={r.id} id={`report-${r.id}`} className="report">
              <div className="report-head">
                <span className="report-title">{r.title}</span>
                <Tag variant={r.conclusion === "confirmed" ? "solid" : "strong"}>
                  {labelOf(REPORT_CONCLUSIONS, r.conclusion)}
                </Tag>
              </div>
              <div className="report-meta">
                <span>{r.author_name}</span>
                <span>{r.branch_name ? `分支：${r.branch_name}` : "未关联分支"}</span>
                <span>{formatDate(r.created_at)}</span>
              </div>
              <p className="report-body">{r.body}</p>
              {r.evidence_count > 0 ? (
                <p className="report-evidence">关联证据：{r.evidence_names}</p>
              ) : null}
            </article>
          ))
        ) : (
          <p className="empty">还没有公开调查报告。</p>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>证据（{evidence.length}）</h2>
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
                {ev.branch_name ? <span>分支：{ev.branch_name}</span> : null}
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
          <p className="empty">还没有上传证据。</p>
        )}
      </section>

      {relations.length ? (
        <section className="block">
          <div className="block-head">
            <h2>关联项目（{relations.length}）</h2>
          </div>
          <ul className="row-list">
            {relations.map((rel) => {
              const otherId = rel.from_case_id === caseId ? rel.to_case_id : rel.from_case_id;
              const otherTitle =
                rel.from_case_id === caseId
                  ? rel.to_title ?? `#${rel.to_case_id}`
                  : rel.from_title ?? `#${rel.from_case_id}`;
              return (
                <li key={rel.id} className="row">
                  <span className="row-date">{formatDate(rel.created_at)}</span>
                  <div className="row-main">
                    <Link className="row-title" href={`/cases/${otherId}`}>
                      {otherTitle}
                    </Link>
                    <div className="row-meta">
                      关系：{labelOf(RELATION_TYPES, rel.relation_type)}
                      {rel.note ? ` · ${rel.note}` : ""}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="block">
        <div className="block-head">
          <h2>调查时间线（{timeline.length}）</h2>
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
                {t.branch_name ? <div className="timeline-extra">分支：{t.branch_name}</div> : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="empty">还没有调查记录。</p>
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>参与调查</h2>
          {user ? (
            <span className="faint" style={{ fontSize: 12 }}>
              以 {user.display_name}（{user.username}）身份提交
            </span>
          ) : null}
        </div>
        {user ? (
          <>
            <CaseManage
              caseId={item.id}
              isMember={member}
              subscribed={subscribed}
              canManageCase={canManage}
              canManageBranchIds={manageableBranchIds}
              canEditReportIds={editableReportIds}
              canDeleteEvidenceIds={deletableEvidenceIds}
              hasResolution={!!resolution}
              branches={branches.map((b) => ({
                id: b.id,
                name: b.name,
                goal: b.goal,
                scope: b.scope,
                method: b.method,
                expected_result: b.expected_result,
                status: b.status,
                merged_into: b.merged_into ?? null,
              }))}
              reports={reports.map((r) => ({
                id: r.id,
                title: r.title,
                body: r.body,
                conclusion: r.conclusion,
                version_no: r.version_no,
              }))}
              evidences={evidence.map((ev) => ({ id: ev.id, name: ev.name }))}
              revisions={revisions}
            />
            <CaseActions
              caseId={item.id}
              branches={branches.map((b) => ({ id: b.id, name: b.name }))}
              evidences={evidence.map((ev) => ({ id: ev.id, name: ev.name }))}
            />
          </>
        ) : (
          <div className="notice">
            <p>
              <Link href={`/login?next=${encodeURIComponent(`/cases/${item.id}`)}`}>登录</Link> 或{" "}
              <Link href={`/register?next=${encodeURIComponent(`/cases/${item.id}`)}`}>注册</Link>{" "}
              后可以添加分支、发布报告与上传证据。
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
