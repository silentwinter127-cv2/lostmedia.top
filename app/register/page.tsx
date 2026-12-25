import type { Metadata } from "next";
import { redirect } from "next/navigation";
import AuthForm from "@/components/AuthForm";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "注册" };

type PageProps = { searchParams: Promise<{ next?: string }> };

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
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>注册</h1>
          <p>注册后可参与调查。请勿填写真实隐私信息。</p>
        </div>
      </div>
      <AuthForm mode="register" next={next} />
    </div>
  );
}
