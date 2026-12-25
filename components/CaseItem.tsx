import Link from "next/link";
import Tag from "./Tag";
import type { MediaCase } from "@/lib/types";
import {
  INVESTIGATION_STATUSES,
  LOSS_STATUSES,
  MEDIA_TYPES,
  formatDate,
  labelOf,
} from "@/lib/constants";

function excerpt(text: string, max = 140): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max)}…` : flat;
}

function lossVariant(lossStatus: string): "solid" | "strong" | "muted" | "plain" {
  if (lossStatus === "found") return "solid";
  if (lossStatus === "partially_found" || lossStatus === "partially_lost") return "strong";
  if (lossStatus === "nonexistent" || lossStatus === "existence_unconfirmed") return "muted";
  return "plain";
}

export default function CaseItem({ item }: { item: MediaCase }) {
  return (
    <li className="case-item">
      <div className="case-title-line">
        <Link href={`/cases/${item.id}`} className="case-title">
          {item.title}
        </Link>
        {item.original_title ? <span className="case-original">{item.original_title}</span> : null}
        <span className="badges">
          <Tag>{labelOf(MEDIA_TYPES, item.media_type)}</Tag>
          <Tag variant={lossVariant(item.loss_status)}>{labelOf(LOSS_STATUSES, item.loss_status)}</Tag>
          <Tag variant="muted">{labelOf(INVESTIGATION_STATUSES, item.investigation_status)}</Tag>
        </span>
      </div>
      <div className="case-meta">
        {item.release_info ? <span>{item.release_info}</span> : null}
        {item.origin_region ? <span>{item.origin_region}</span> : null}
        <span>负责人 {item.owner_name}</span>
        <span>{item.branch_count} 个分支</span>
        <span>{item.report_count} 份报告</span>
        <span>{item.evidence_count} 条证据</span>
        <span>更新于 {formatDate(item.updated_at)}</span>
      </div>
      <p className="case-desc">{excerpt(item.description)}</p>
    </li>
  );
}
