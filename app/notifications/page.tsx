import Link from "next/link";
import NotificationsClient from "@/components/NotificationsClient";
import Pagination from "@/components/Pagination";
import PushToggle from "@/components/PushToggle";
import { getSessionUser } from "@/lib/auth";
import { listNotificationsPage, unreadNotificationCount } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "通知",
  description: "你订阅的调查项目的最新动态。",
};

type SearchParams = Record<string, string | string[] | undefined>;

export default async function NotificationsPage(props: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await props.searchParams;
  const pageNo = Number(typeof sp.page === "string" ? sp.page : "") || 1;
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="container page-body">
        <h1>通知</h1>
        <div className="notice">
          <p>
            <Link href="/login?next=%2Fnotifications">登录</Link> 后查看通知。
          </p>
        </div>
      </div>
    );
  }
  const result = listNotificationsPage(user.id, pageNo);
  const unread = unreadNotificationCount(user.id);
  return (
    <div className="container page-body">
      <h1>通知</h1>
      <p className="field-hint">
        共 {result.total} 条通知，其中 {unread} 条未读。
      </p>
      <div className="block">
        <PushToggle />
      </div>
      <NotificationsClient items={result.items} />
      <Pagination page={result.page} totalPages={result.totalPages} basePath="/notifications" />
    </div>
  );
}
