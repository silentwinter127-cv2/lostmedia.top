import type { Metadata } from "next";
import ResetForm from "@/components/ResetForm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "重置密码" };

type Props = { searchParams: Promise<{ token?: string }> };

export default async function ResetPasswordPage({ searchParams }: Props) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>重置密码</h1>
          <p>设置一个新的登录密码。重置后所有旧登录会失效。</p>
        </div>
      </div>
      <ResetForm token={token} />
    </div>
  );
}
