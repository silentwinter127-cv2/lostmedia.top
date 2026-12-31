import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import OAuthButtons from "@/components/OAuthButtons";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "注册" };

type PageProps = {
  searchParams: Promise<{
    next?: string;
    oauth?: string;
    provider?: string;
  }>;
};

function safeNext(raw: string | undefined): string {
  if (!raw) return "/workspace";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/workspace";
  return raw;
}

export default async function RegisterPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  const user = await getSessionUser();
  if (user) redirect(next);

  const oauth = typeof sp.oauth === "string" ? sp.oauth : "";
  const provider = typeof sp.provider === "string" ? sp.provider : "";
  const providerText = provider === "wechat" ? "微信" : provider === "qq" ? "QQ" : "第三方";

  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>注册</h1>
          <p>注册后可参与调查。请勿填写真实隐私信息。</p>
        </div>
      </div>
      {oauth === "bind" ? (
        <div className="notice auth-notice">
          <p>
            注册完成后会自动绑定你的{providerText}账号。也可以先
            <Link href={`/login?next=${encodeURIComponent(next)}`}>登录已有账号</Link>
            完成绑定。
          </p>
        </div>
      ) : null}
      <AuthForm mode="register" next={next} />
      <OAuthButtons next={next} mode="register" />
    </div>
  );
}
