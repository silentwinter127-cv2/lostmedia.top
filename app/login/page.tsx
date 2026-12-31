import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import OAuthButtons from "@/components/OAuthButtons";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "登录" };

type PageProps = {
  searchParams: Promise<{
    next?: string;
    oauth?: string;
    oauth_error?: string;
    provider?: string;
  }>;
};

function safeNext(raw: string | undefined): string {
  if (!raw) return "/workspace";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/workspace";
  return raw;
}

function oauthErrorText(code: string, providerText: string): string {
  switch (code) {
    case "state":
      return "授权请求已过期，请重新发起扫码登录。";
    case "exchange":
      return "微信/QQ 授权失败，请稍后再试。";
    case "denied":
      return "已取消授权。";
    case "not_configured":
      return `${providerText}扫码登录暂未开放。`;
    case "provider":
      return "不支持的登录方式。";
    case "session":
      return "站点登录状态已失效，请先登录后再绑定。";
    case "bound_other":
      return `该${providerText}账号已绑定其他站点账号。`;
    default:
      return "";
  }
}

export default async function LoginPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  const user = await getSessionUser();
  if (user) redirect(next);

  const oauth = typeof sp.oauth === "string" ? sp.oauth : "";
  const oauthError = typeof sp.oauth_error === "string" ? sp.oauth_error : "";
  const provider = typeof sp.provider === "string" ? sp.provider : "";
  const providerText = provider === "wechat" ? "微信" : provider === "qq" ? "QQ" : "第三方";
  const errorText = oauthErrorText(oauthError, providerText);

  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>登录</h1>
          <p>登录后可以创建调查项目、分支、报告与证据。</p>
        </div>
      </div>
      {oauth === "bind" ? (
        <div className="notice auth-notice">
          <p>
            该{providerText}账号尚未绑定站点账号。请先用下方表单登录已有账号完成绑定，或先
            <Link href={`/register?next=${encodeURIComponent(next)}`}>注册新账号</Link>
            后再使用{providerText}扫码登录。
          </p>
        </div>
      ) : null}
      {errorText ? (
        <div className="notice notice-error auth-notice">
          <p>{errorText}</p>
        </div>
      ) : null}
      <AuthForm mode="login" next={next} />
      <OAuthButtons next={next} mode="login" />
    </div>
  );
}
