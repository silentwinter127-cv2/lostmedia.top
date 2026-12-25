import type { Metadata } from "next";
import Link from "next/link";
import Pagination from "@/components/Pagination";
import { formatDateTime } from "@/lib/constants";
import { listActivityPage } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "调查动态" };

type SearchParams = Record<string, string | string[] | undefined>;

export default async function ActivityPage(props: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await props.searchParams;
  const pageNo = Number(typeof sp.page === "string" ? sp.page : "") || 1;
  const result = listActivityPage(pageNo);
  const items = result.items;

  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>调查动态</h1>
          <p>最新调查记录、线索、报告、证据与寻回结果。每条动态都关联到具体的调查项目或分支。</p>
        </div>
        <Link href="/cases" className="btn">
          项目库
        </Link>
      </div>

      <p className="result-count">共 {result.total} 条动态</p>

      {items.length ? (
        <ul className="row-list">
          {items.map((item) => (
            <li key={item.id} className="row">
              <span className="row-date">{formatDateTime(item.created_at)}</span>
              <div className="row-main">
                <div className="row-title">
                  {item.actor_name ? `${item.actor_name} ` : ""}
                  {item.action}
                </div>
                <div className="row-meta">
                  {item.case_id && item.case_title ? (
                    <Link href={`/cases/${item.case_id}`}>{item.case_title}</Link>
                  ) : (
                    "未关联项目"
                  )}
                  {item.branch_name ? ` · 分支：${item.branch_name}` : ""}
                </div>
                {item.summary ? <div className="row-meta">{item.summary}</div> : null}
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">暂无动态。</p>
      )}

      <Pagination page={result.page} totalPages={result.totalPages} basePath="/activity" />
    </div>
  );
}
