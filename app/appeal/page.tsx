import type { Metadata } from "next";
import Link from "next/link";
import AppealForm from "@/components/AppealForm";
import { APPEAL_STATUSES, labelOf } from "@/lib/constants";
import { getSessionUser, isActiveBan } from "@/lib/auth";
import { listAppealsPage } from "@/lib/repo";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "账号申诉" };

export default async function AppealPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="container page-body">
        <h1>账号申诉</h1>
        <div className="notice">
          <p>
            <Link href="/login?next=%2Fappeal">登录</Link> 后提交申诉。
          </p>
        </div>
      </div>
    );
  }
  const result = listAppealsPage({ userId: user.id, page: 1, pageSize: 20 });
  const banned = isActiveBan(user.banned_until);
  const hasOpen = result.items.some((item) => item.status === "open");

  return (
    <div className="container page-body">
      <h1>账号申诉</h1>
      <p className="field-hint">当前用户：{user.display_name}（{user.username}）</p>
      {banned ? (
        <div className="notice notice-error">
          <p>
            你的账号已被封禁{user.banned_reason ? `，原因：${user.banned_reason}` : ""}。
          </p>
        </div>
      ) : (
        <div className="notice">
          <p>你的账号当前未被封禁。如果你对管理处理有疑问，仍可以在此提交申诉。</p>
        </div>
      )}

      <section className="block">
        <div className="block-head">
          <h2>提交申诉</h2>
        </div>
        {hasOpen ? (
          <p className="notice">你已有一条待处理的申诉，请等待管理员处理后再提交新的申诉。</p>
        ) : (
          <AppealForm />
        )}
      </section>

      <section className="block">
        <div className="block-head">
          <h2>我的申诉（{result.total}）</h2>
        </div>
        {result.items.length ? (
          <ul className="row-list">
            {result.items.map((a) => (
              <li key={a.id} className="row">
                <span className="row-date">{labelOf(APPEAL_STATUSES, a.status)}</span>
                <div className="row-main">
                  <div className="row-title">{a.content}</div>
                  <div className="row-meta">
                    {a.created_at.slice(0, 10)}
                    {a.resolution_note ? ` · 处理备注：${a.resolution_note}` : ""}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">还没有提交过申诉。</p>
        )}
      </section>
    </div>
  );
}
