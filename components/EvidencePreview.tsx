import { getFileRecord } from "@/lib/repo";

type Props = {
  url: string;
  name?: string;
};

export default function EvidencePreview({ url, name }: Props) {
  const match = /^\/api\/files\/(\d+)$/.exec(url);
  const file = match ? getFileRecord(Number(match[1])) : undefined;

  if (file && file.mime.startsWith("image/")) {
    return (
      <div className="evidence-preview">
        <a href={url} target="_blank" rel="noreferrer noopener" title={file.original_name}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="evidence-thumb"
            src={url}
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
      <a className="link-out" href={url} target="_blank" rel="noreferrer noopener">
        打开 PDF 附件（{file.original_name}）
      </a>
    );
  }

  return (
    <a className="link-out" href={url} target="_blank" rel="noreferrer noopener">
      附件链接
    </a>
  );
}
