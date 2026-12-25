import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import SiteHeader from "@/components/SiteHeader";
import { getSessionUser, isActiveBan } from "@/lib/auth";

export const metadata: Metadata = {
  title: {
    default: "lostmedia.top",
    template: "%s · lostmedia.top",
  },
  description: "An Open Lost Media Research Platform — 开放的 Lost Media 协作调查与资料归档平台。",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getSessionUser();
  return (
    <html lang="zh-CN">
      <body>
        <SiteHeader user={user} />
        {user && isActiveBan(user.banned_until) ? (
          <div className="container">
            <div className="notice notice-error ban-banner">
              <p>
                你的账号已被封禁{user.banned_until && user.banned_until < "9999-12-31" ? `至 ${user.banned_until.slice(0, 10)}` : ""}
                {user.banned_reason ? `，原因：${user.banned_reason}` : ""}。封禁期间无法创建或修改内容，但可以查看页面并提交申诉。
                <Link href="/appeal"> 前往申诉</Link>
              </p>
            </div>
          </div>
        ) : null}
        <main className="page">{children}</main>
        <footer className="site-footer">
          <div className="container footer-inner">
            <span>lostmedia.top — An Open Lost Media Research Platform</span>
            <span>公开测试版本 · 基础结构</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
