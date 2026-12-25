import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "登录" };

type PageProps = { searchParams: Promise<{ next?: string }> };

function safeNext(raw: string | undefined): string {
  if (!raw) return "/workspace";
  if (!raw.startsWith("/") || raw.startsWith("//") || raw.startsWith("/\\")) return "/workspace";
  return raw;
}

export default async function LoginPage({ searchParams }: PageProps) {
  const sp = await searchParams;
  const next = safeNext(typeof sp.next === "string" ? sp.next : undefined);
  const user = await getSessionUser();
  if (user) redirect(next);
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>登录</h1>
          <p>登录后可以创建调查项目、分支、报告与证据。</p>
        </div>
      </div>
      <AuthForm mode="login" next={next} />
    </div>
  );
}
