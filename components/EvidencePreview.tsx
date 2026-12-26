import { getFileRecord } from "@/lib/repo";
import { safeLinkUrl } from "@/lib/validation";

type Props = {
  url: string;
  name?: string;
};

export default function EvidencePreview({ url, name }: Props) {
  const href = safeLinkUrl(url);
  if (!href) return null;
  const match = /^\/api\/files\/(\d+)$/.exec(href);
  const file = match ? getFileRecord(Number(match[1])) : undefined;

  if (file && file.mime.startsWith("image/")) {
    return (
      <div className="evidence-preview">
        <a href={href} target="_blank" rel="noreferrer noopener" title={file.original_name}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="evidence-thumb"
            src={href}
            alt={name ? `${name} 的附件` : file.original_name}
            loading="lazy"
          />
        </a>
        <span className="evidence-preview-name">{file.original_name}</span>
      </div>
    );
  }

  if (file && file.mime === "application/pdf") {
    return (
      <a className="link-out" href={href} target="_blank" rel="noreferrer noopener">
        打开 PDF 附件（{file.original_name}）
      </a>
    );
  }

  const external = !href.startsWith("/");
  return (
    <a
      className="link-out"
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer nofollow" } : {})}
    >
      附件链接
    </a>
  );
}
