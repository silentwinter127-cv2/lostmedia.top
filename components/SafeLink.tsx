import type { ReactNode } from "react";
import { safeLinkUrl } from "@/lib/validation";

type Props = {
  url: string | null | undefined;
  className?: string;
  children: ReactNode;
};

/** 外链统一出口：只渲染 http(s) 地址，拒绝 javascript:/data: 等危险协议。 */
export default function SafeLink({ url, className, children }: Props) {
  const href = safeLinkUrl(url);
  if (!href) return null;
  const external = !href.startsWith("/");
  return (
    <a
      className={className}
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
    >
      {children}
    </a>
  );
}
