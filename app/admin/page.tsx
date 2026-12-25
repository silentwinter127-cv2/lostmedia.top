import Link from "next/link";
import AdminPanel from "@/components/AdminPanel";
import { getSessionUser } from "@/lib/auth";
import {
  listAdminReportsPage,
  listAdminUsersPage,
  listAppealsPage,
  listCasesPaged,
  listModerationPage,
} from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "管理后台",
  description: "平台管理员使用：用户角色、封禁与申诉、报告审核、举报处理与项目管理。",
};

type SearchParams = Record<string, string | string[] | undefined>;

function num(sp: SearchParams, key: string): number {
  return Number(typeof sp[key] === "string" ? sp[key] : "") || 1;
}

export default async function AdminPage(props: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await props.searchParams;
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="container page-body">
        <h1>管理后台</h1>
        <div className="notice">
          <p>
            <Link href="/login?next=%2Fadmin">登录</Link> 后查看管理后台。
          </p>
        </div>
      </div>
    );
  }
  if (user.role !== "admin") {
    return (
      <div className="container page-body">
        <h1>管理后台</h1>
        <div className="notice">
          <p>需要平台管理员权限。</p>
        </div>
      </div>
    );
  }

  const users = listAdminUsersPage(num(sp, "upage"));
  const reports = listAdminReportsPage(num(sp, "rpage"));
  const moderation = listModerationPage(undefined, num(sp, "mpage"));
  const appeals = listAppealsPage({ page: num(sp, "apage") });
  const cases = listCasesPaged({ page: num(sp, "cpage"), pageSize: 20 });

  return (
    <div className="container page-body">
      <h1>管理后台</h1>
      <p className="field-hint">
        用于处理用户角色与封禁、申诉、报告隐藏/恢复、举报处理与项目删除。
      </p>
      <AdminPanel
        users={users.items}
        reports={reports.items}
        moderation={moderation.items}
        appeals={appeals.items}
        cases={cases.items}
        pages={{
          users: { page: users.page, totalPages: users.totalPages, total: users.total },
          reports: { page: reports.page, totalPages: reports.totalPages, total: reports.total },
          moderation: {
            page: moderation.page,
            totalPages: moderation.totalPages,
            total: moderation.total,
          },
          appeals: { page: appeals.page, totalPages: appeals.totalPages, total: appeals.total },
          cases: { page: cases.page, totalPages: cases.totalPages, total: cases.total },
        }}
      />
    </div>
  );
}
