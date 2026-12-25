import type { Metadata } from "next";
import Link from "next/link";
import CaseItem from "@/components/CaseItem";
import Pagination from "@/components/Pagination";
import Tag from "@/components/Tag";
import { BRANCH_STATUSES, labelOf } from "@/lib/constants";
import { getSessionUser } from "@/lib/auth";
import { myBranchesPage, myCasesPage } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "协作中心" };

type SearchParams = Record<string, string | string[] | undefined>;

export default async function WorkspacePage(props: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await props.searchParams;
  const pageNo = Number(typeof sp.page === "string" ? sp.page : "") || 1;
  const branchPageNo = Number(typeof sp.bpage === "string" ? sp.bpage : "") || 1;
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="container page-body">
        <div className="page-head">
          <div>
            <h1>协作中心</h1>
            <p>登录后可以查看你负责或参与的项目、分支与工作台。</p>
          </div>
        </div>
        <div className="notice">
          <p>
            你还没有登录。
            <Link href="/login?next=%2Fworkspace">登录</Link> 或{" "}
            <Link href="/register?next=%2Fworkspace">注册</Link>
            后即可参与调查。
          </p>
        </div>
      </div>
    );
  }
  const casesPage = myCasesPage(user.id, pageNo);
  const branchesPage = myBranchesPage(user.id, branchPageNo);
  const cases = casesPage.items;
  const branches = branchesPage.items;

  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>协作中心</h1>
          <p>当前用户：{user.display_name}（{user.username}）· 角色：{user.role}</p>
        </div>
        <Link href="/cases/new" className="btn btn-primary">
          创建调查项目
        </Link>
      </div>

      <div className="notice">
        <p>
          协作中心用于承接登录后的个人工作台：我负责的项目、我参与的分支、我的通知与报告。当前版本已接入注册、登录、基础权限、通知、文件上传、举报审核与在线人数。
        </p>
        <p className="faint">协作原则：同一媒体物品可以有多个分支；不同分支共享证据，不做无依据的强行整合。</p>
      </div>

      <section className="section">
        <div className="section-head">
          <h2>我负责或参与的项目（{casesPage.total}）</h2>
        </div>
        {cases.length ? (
          <ul className="case-list">
            {cases.map((c) => (
              <CaseItem key={c.id} item={c} />
            ))}
          </ul>
        ) : (
          <p className="section-empty">还没有参与任何项目。</p>
        )}
        <Pagination
          page={casesPage.page}
          totalPages={casesPage.totalPages}
          basePath="/workspace"
          pageParam="page"
          query={{ bpage: branchPageNo > 1 ? String(branchPageNo) : undefined }}
        />
      </section>

      <section className="section">
        <div className="section-head">
          <h2>我参与的分支（{branchesPage.total}）</h2>
        </div>
        {branches.length ? (
          <ul className="row-list">
            {branches.map((b) => (
              <li key={b.id} className="row">
                <span className="row-date">
                  <Tag variant={b.status === "done" || b.status === "merged" ? "strong" : "plain"}>
                    {labelOf(BRANCH_STATUSES, b.status)}
                  </Tag>
                </span>
                <div className="row-main">
                  <Link className="row-title" href={`/cases/${b.case_id}/branches/${b.id}`}>
                    {b.name}
                  </Link>
                  <div className="row-meta">
                    项目：{b.case_title} · 负责人 {b.lead_name}
                    {b.goal ? ` · ${b.goal}` : ""}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="section-empty">还没有参与任何调查分支。</p>
        )}
        <Pagination
          page={branchesPage.page}
          totalPages={branchesPage.totalPages}
          basePath="/workspace"
          pageParam="bpage"
          query={{ page: pageNo > 1 ? String(pageNo) : undefined }}
        />
      </section>
    </div>
  );
}
