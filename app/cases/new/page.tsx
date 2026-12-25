import type { Metadata } from "next";
import Link from "next/link";
import CaseForm from "@/components/CaseForm";
import { getSessionUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "创建调查项目" };

export default async function NewCasePage() {
  const user = await getSessionUser();
  return (
    <div className="container page-body">
      <Link href="/cases" className="back-link">
        ← 返回项目库
      </Link>
      <div className="page-head">
        <div>
          <h1>创建调查项目</h1>
          <p>
            一个项目只讨论一个具体的 Lost Media 条目。创建前系统会自动检查是否已有相似调查；同一媒体不应重复建项目。
          </p>
        </div>
      </div>
      {user ? (
        <CaseForm />
      ) : (
        <div className="notice">
          <p>
            创建调查项目需要登录。<Link href="/login?next=%2Fcases%2Fnew">登录</Link> 或{" "}
            <Link href="/register?next=%2Fcases%2Fnew">注册</Link> 后再来创建。
          </p>
        </div>
      )}
    </div>
  );
}
