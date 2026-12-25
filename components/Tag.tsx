import type { ReactNode } from "react";

type TagProps = {
  children: ReactNode;
  variant?: "solid" | "strong" | "muted" | "plain";
};

export default function Tag({ children, variant = "plain" }: TagProps) {
  const cls = variant === "plain" ? "badge" : `badge badge-${variant}`;
  return <span className={cls}>{children}</span>;
}
