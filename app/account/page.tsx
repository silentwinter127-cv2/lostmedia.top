import type { Metadata } from "next";
import Link from "next/link";
import AccountClient from "@/components/AccountClient";
import OAuthAccounts from "@/components/OAuthAccounts";
import { getSessionUser } from "@/lib/auth";
import { listAgentTokens } from "@/lib/agentAuth";
import { isMailConfigured } from "@/lib/mail";
import { listOAuthAccounts, oauthStatusList } from "@/lib/oauth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "账号设置" };

type PageProps = {
  searchParams: Promise<{ oauth?: string; oauth_error?: string; provider?: string }>;
};

export default async function AccountPage({ searchParams }: PageProps) {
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

  const sp = await searchParams;
  const provider = typeof sp.provider === "string" ? sp.provider : "";
  const providerText = provider === "wechat" ? "微信" : provider === "qq" ? "QQ" : "第三方";
  const oauthError = typeof sp.oauth_error === "string" ? sp.oauth_error : "";
  const errorText =
    oauthError === "bound_other"
      ? `该${providerText}账号已绑定其他站点账号。`
      : oauthError === "session"
        ? "登录状态已失效，请重新登录后再绑定。"
        : "";

  const accounts = listOAuthAccounts(user.id).map((item) => ({
    provider: item.provider,
    nickname: item.nickname,
    created_at: item.created_at,
  }));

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
      {sp.oauth === "bound" ? (
        <div className="notice">
          <p>{providerText}账号绑定成功。</p>
        </div>
      ) : null}
      {errorText ? (
        <div className="notice notice-error">
          <p>{errorText}</p>
        </div>
      ) : null}
      <AccountClient
        email={user.email ?? ""}
        emailVerified={Boolean(user.email_verified)}
        mailConfigured={isMailConfigured()}
        tokens={listAgentTokens(user.id)}
      />
      <OAuthAccounts accounts={accounts} providers={oauthStatusList()} />
    </div>
  );
}
