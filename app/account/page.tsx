import type { Metadata } from "next";
import Link from "next/link";
import AccountClient from "@/components/AccountClient";
import { getSessionUser } from "@/lib/auth";
import { listAgentTokens } from "@/lib/agentAuth";
import { isMailConfigured } from "@/lib/mail";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "账号设置" };

export default async function AccountPage() {
  const user = await getSessionUser();
  if (!user) {
    return (
      <div className="container page-body">
        <div className="page-head">
          <div>
            <h1>账号设置</h1>
            <p>你还没有登录。</p>
          </div>
        </div>
        <div className="notice">
          <Link href="/login?next=%2Faccount">登录</Link> 或{" "}
          <Link href="/register?next=%2Faccount">注册</Link> 后管理邮箱与密码。
        </div>
      </div>
    );
  }
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>账号设置</h1>
          <p>
            当前用户：{user.display_name}（{user.username}）· 角色：{user.role}
          </p>
        </div>
      </div>
      <AccountClient
        email={user.email ?? ""}
        emailVerified={Boolean(user.email_verified)}
        mailConfigured={isMailConfigured()}
        tokens={listAgentTokens(user.id)}
      />
    </div>
  );
}
