import type { Metadata } from "next";
import VerifyEmailClient from "@/components/VerifyEmailClient";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "验证邮箱" };

type Props = { searchParams: Promise<{ token?: string }> };

export default async function VerifyEmailPage({ searchParams }: Props) {
  const sp = await searchParams;
  const token = typeof sp.token === "string" ? sp.token : "";
  return (
    <div className="container page-body">
      <div className="page-head">
        <div>
          <h1>验证邮箱</h1>
          <p>验证你的邮箱地址，以便接收找回密码与通知邮件。</p>
        </div>
      </div>
      <VerifyEmailClient token={token} />
    </div>
  );
}
