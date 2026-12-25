"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import OnlinePill from "@/components/OnlinePill";
import NotificationBell from "@/components/NotificationBell";
import type { User } from "@/lib/types";

const NAV_ITEMS = [
  { href: "/", label: "首页" },
  { href: "/cases", label: "项目库" },
  { href: "/activity", label: "调查动态" },
  { href: "/workspace", label: "协作中心" },
  { href: "/guide", label: "使用指南与规范" },
  { href: "/method", label: "调查方法" },
  { href: "/agent", label: "Agent 接口" },
];

export default function SiteHeader({ user }: { user: User | null }) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  function isActive(href: string): boolean {
    if (href === "/") return pathname === "/";
    if (href === "/cases") {
      return pathname === "/cases" || pathname.startsWith("/cases/") || pathname.startsWith("/case/");
    }
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  async function logout() {
    if (busy) return;
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/");
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          <span className="brand-name">lostmedia.top</span>
          <span className="brand-tag">An Open Lost Media Research Platform</span>
        </Link>
        <nav className="nav" aria-label="主导航">
          {NAV_ITEMS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`nav-link${isActive(item.href) ? " active" : ""}`}
              aria-current={isActive(item.href) ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
        <OnlinePill />
        <div className="header-auth">
          {user ? (
            <>
              <NotificationBell />
              {user.role === "admin" ? (
                <Link href="/admin" className="nav-link">
                  管理后台
                </Link>
              ) : null}
              {user.banned_until && user.banned_until > new Date().toISOString() ? (
                <Link href="/appeal" className="nav-link nav-banned">
                  已封禁 · 申诉
                </Link>
              ) : null}
              <Link href="/account" className="header-user">
                {user.display_name}
              </Link>
              <button type="button" className="header-logout" onClick={logout} disabled={busy}>
                {busy ? "退出中…" : "退出"}
              </button>
            </>
          ) : (
            <>
              <Link href="/login" className="nav-link">
                登录
              </Link>
              <Link href="/register" className="btn btn-small">
                注册
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
